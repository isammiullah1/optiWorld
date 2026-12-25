'use client';

import {
  moneyToCents,
  type CustomerLedger,
  type CustomerProfile as CustomerProfileData,
} from '@optiworld/shared';
import { Banknote, Clock, Receipt, Users, Wallet } from 'lucide-react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { shopPagePath, isShopOwnerRole } from '@/lib/shop-scope';

import { WhatsAppLabel } from '@/components/WhatsAppMark';
import { CustomerVision } from './CustomerVision';
import { loadCustomerLedger, loadCustomerProfile, recordCustomerPayment } from './customers-api';
import {
  formatDateTime,
  formatRupee,
  formatShortDate,
  invoiceStatusLabel,
} from './dashboard-format';
import { PaymentDialog } from './PaymentDialog';

const TABS = ['Overview', 'Invoices', 'Ledger', 'Activity'] as const;
type Tab = (typeof TABS)[number];

export function CustomerProfile({ customerId }: { customerId: string }): React.ReactElement {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const isOwner = isShopOwnerRole(session?.user.role);
  const [profile, setProfile] = useState<CustomerProfileData | null>(null);
  const [ledger, setLedger] = useState<CustomerLedger | null>(null);
  const [tab, setTab] = useState<Tab>('Overview');
  const [error, setError] = useState<string | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [noBalanceOpen, setNoBalanceOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    void loadCustomerProfile(token, customerId)
      .then((next) => {
        if (active) {
          setProfile(next);
          setError(null);
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'Customer was not found');
        }
      });
    if (isOwner) {
      void loadCustomerLedger(token, customerId)
        .then((next) => {
          if (active) {
            setLedger(next);
          }
        })
        .catch(() => {
          if (active) {
            setLedger(null);
          }
        });
    }
    return () => {
      active = false;
    };
  }, [token, customerId, isOwner]);

  const visibleTabs = isOwner ? TABS : TABS.filter((item) => item !== 'Ledger');

  if (error) {
    return (
      <section className="rounded-xl border border-line bg-white p-4" role="alert">
        <h1 className="text-lg font-semibold text-ink">Customer unavailable</h1>
        <p className="mt-1 text-sm text-ink2">{error}</p>
      </section>
    );
  }
  if (!profile) {
    return <div className="h-40 animate-pulse rounded-xl border border-line bg-white" />;
  }

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex min-w-0 items-center gap-2">
            <Users size={22} className="shrink-0 text-navy" aria-hidden="true" />
            <h1 className="text-xl font-semibold text-ink">{profile.name}</h1>
          </div>
          <p className="text-sm text-ink2">{profile.phone ?? 'No phone'}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink2">
            {profile.whatsappNumber ? (
              <WhatsAppLabel>{profile.whatsappNumber}</WhatsAppLabel>
            ) : null}
            <span>
              {[
                profile.gender === 'MALE'
                  ? 'Male'
                  : profile.gender === 'FEMALE'
                    ? 'Female'
                    : profile.gender === 'OTHER'
                      ? 'Other'
                      : null,
                profile.dateOfBirth ? `Born ${profile.dateOfBirth}` : null,
                profile.referredBy ? `Referred by ${profile.referredBy}` : null,
              ]
                .filter((part) => part !== null)
                .join(' · ') || (profile.whatsappNumber ? '' : 'No extra details yet')}
            </span>
          </p>
        </div>
        <Link
          href={shopPagePath(`/retailer/billing/new?customer=${profile.id}`)}
          className="min-h-[44px] rounded-lg bg-action px-4 py-2 text-sm font-medium text-white"
        >
          New invoice
        </Link>
      </div>
      <div className="flex gap-2 overflow-x-auto" role="tablist">
        {visibleTabs.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            onClick={() => setTab(item)}
            className={`min-h-[44px] rounded-lg px-3 text-sm ${tab === item ? 'bg-action text-white' : 'border border-line bg-white text-ink2'}`}
          >
            {item}
          </button>
        ))}
      </div>
      {tab === 'Overview' ? <Overview profile={profile} /> : null}
      {tab === 'Invoices' ? <Invoices profile={profile} /> : null}
      {tab === 'Ledger' && isOwner ? (
        <Ledger
          ledger={ledger}
          onPay={() => {
            const outstanding = ledger?.outstanding ?? profile.outstanding;
            if (moneyToCents(outstanding) <= 0) {
              setPaymentOpen(false);
              setNoBalanceOpen(true);
              return;
            }
            setPaymentError(null);
            setPaymentOpen(true);
          }}
        />
      ) : null}
      {tab === 'Activity' ? <Activity profile={profile} /> : null}
      <NoOutstandingBalancePrompt open={noBalanceOpen} onClose={() => setNoBalanceOpen(false)} />
      <PaymentDialog
        open={paymentOpen}
        outstanding={profile.outstanding}
        saving={saving}
        error={paymentError}
        onClose={() => setPaymentOpen(false)}
        onSave={async (input) => {
          if (!token) {
            return;
          }
          setSaving(true);
          setPaymentError(null);
          try {
            await recordCustomerPayment(token, customerId, input);
            const [nextProfile, nextLedger] = await Promise.all([
              loadCustomerProfile(token, customerId),
              loadCustomerLedger(token, customerId),
            ]);
            setProfile(nextProfile);
            setLedger(nextLedger);
            setPaymentOpen(false);
          } catch (reason) {
            setPaymentError(
              reason instanceof Error ? reason.message : 'The payment could not be saved',
            );
          } finally {
            setSaving(false);
          }
        }}
      />
    </section>
  );
}

function NoOutstandingBalancePrompt({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}): React.ReactElement | null {
  useEffect(() => {
    if (!open) {
      return;
    }
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) {
    return null;
  }
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center"
      role="presentation"
    >
      <button
        type="button"
        className="absolute inset-0"
        aria-label="Close no outstanding balance prompt"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="no-outstanding-balance-title"
        aria-describedby="no-outstanding-balance-copy"
        className="relative grid w-full max-w-md overflow-hidden rounded-t-xl border-2 border-solid border-navy bg-white sm:rounded-xl"
      >
        <h2
          id="no-outstanding-balance-title"
          className="bg-navy px-4 py-3 text-lg font-semibold text-white"
        >
          No Outstanding Balance
        </h2>
        <div className="grid gap-3 p-4">
          <p id="no-outstanding-balance-copy" className="text-sm text-ink2">
            This customer has nothing due, so a payment cannot be recorded.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg bg-action px-4 text-sm font-medium text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function Overview({ profile }: { profile: CustomerProfileData }): React.ReactElement {
  const stats = [
    {
      label: 'Total spent',
      value: formatRupee(profile.totalSpent),
      icon: Banknote,
      mark: 'bg-teal-soft text-teal',
      card: 'border-teal bg-teal-soft',
    },
    {
      label: 'Outstanding',
      value: formatRupee(profile.outstanding),
      icon: Clock,
      mark: 'bg-amber-soft text-amber',
      card: 'border-amber bg-amber-soft',
    },
    {
      label: 'Credit limit',
      value: formatRupee(profile.creditLimit),
      icon: Wallet,
      mark: 'bg-action-soft text-action',
      card: 'border-action bg-action-soft',
    },
    {
      label: 'Invoices',
      value: String(profile.invoiceCount),
      icon: Receipt,
      mark: 'bg-[color-mix(in_srgb,var(--ow-navy)_8%,white)] text-navy',
      card: 'border-navy bg-white',
    },
  ] as const;
  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <article
              key={stat.label}
              className={`flex items-center gap-3 rounded-xl border p-4 ${stat.card}`}
            >
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${stat.mark}`}>
                <Icon size={16} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <p className="text-xs uppercase tracking-wide text-ink3">{stat.label}</p>
                <p className="mt-0.5 text-lg font-semibold text-navy">{stat.value}</p>
              </span>
            </article>
          );
        })}
      </div>
      <article className="rounded-xl border border-line bg-white p-4">
        <h2 className="text-md font-semibold text-ink">Prescriptions</h2>
        <div className="mt-3">
          <CustomerVision customerId={profile.id} />
        </div>
      </article>
      <article className="rounded-xl border border-line bg-white p-4">
        <h2 className="text-md font-semibold text-ink">Notes</h2>
        <p className="mt-2 text-sm text-ink2">{profile.notes ?? 'No notes yet.'}</p>
      </article>
    </div>
  );
}

const INVOICE_ROW_BACKGROUNDS = [
  'var(--ow-glass-tile-amber)',
  'var(--ow-glass-tile-work)',
  'var(--ow-glass-tile-navy)',
] as const;

function Invoices({ profile }: { profile: CustomerProfileData }): React.ReactElement {
  if (profile.invoices.length === 0) {
    return (
      <p className="rounded-xl border border-line bg-white p-4 text-sm text-ink2">
        No invoices yet.
      </p>
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left">
          <thead>
            <tr className="bg-navy text-left">
              {['Invoice number', 'Date', 'Status', 'Total'].map((heading) => (
                <th
                  key={heading}
                  className="px-3 py-2 text-xs font-medium uppercase tracking-wide text-white"
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {profile.invoices.map((invoice, index) => (
              <tr
                key={invoice.id}
                className="border-b border-line last:border-0"
                style={{
                  backgroundColor: INVOICE_ROW_BACKGROUNDS[index % INVOICE_ROW_BACKGROUNDS.length],
                }}
              >
                <td className="px-3 py-3 text-sm">
                  <Link
                    href={shopPagePath(`/retailer/billing/${invoice.id}`)}
                    className="text-action"
                  >
                    #{invoice.invoiceNumber}
                  </Link>
                </td>
                <td className="px-3 py-3 text-sm text-ink2">{formatShortDate(invoice.issuedAt)}</td>
                <td className="px-3 py-3 text-sm">
                  <span
                    className={`rounded-full px-2 py-1 text-sm ${invoiceStatusClass(invoice.status)}`}
                  >
                    {invoiceStatusLabel(invoice.status)}
                  </span>
                </td>
                <td className="px-3 py-3 text-sm text-ink">{formatRupee(invoice.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Ledger({
  ledger,
  onPay,
}: {
  ledger: CustomerLedger | null;
  onPay: () => void;
}): React.ReactElement {
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink2">
          Outstanding {ledger ? formatRupee(ledger.outstanding) : '—'}
        </p>
        <button
          type="button"
          onClick={onPay}
          className="min-h-[44px] rounded-lg bg-action px-4 text-sm font-medium text-white"
        >
          Record payment
        </button>
      </div>
      {!ledger || ledger.entries.length === 0 ? (
        <p className="rounded-xl border border-line bg-white p-4 text-sm text-ink2">
          No ledger entries yet.
        </p>
      ) : (
        <div className="grid gap-3">
          {ledgerDays(ledger.entries).map((day) => (
            <section
              key={day.label}
              className="overflow-hidden rounded-xl border-2 border-navy bg-white"
            >
              <h3 className="bg-navy px-3 py-2 text-sm font-medium text-white">{day.label}</h3>
              <ul className="grid gap-2 p-2">
                {day.rows.map((entry, index) => {
                  const look = ledgerEntryLook(index);
                  return (
                    <li
                      key={entry.id}
                      className={`grid gap-1 rounded-lg border px-3 py-3 text-sm ${look.edge} ${look.fill}`}
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <span className="font-medium text-ink">{entry.label}</span>
                        <span className={entry.kind === 'DEBIT' ? 'text-amber' : 'text-teal'}>
                          {entry.kind === 'DEBIT' ? 'Debit' : 'Credit'} {formatRupee(entry.amount)}
                        </span>
                      </div>
                      <p className="text-ink2">
                        {formatDateTime(entry.at)} · Handled by {entry.handledBy ?? '—'}
                      </p>
                      <p className="text-ink2">Balance {formatRupee(entry.balance)}</p>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

const LEDGER_ENTRY_LOOK = [
  { fill: 'bg-action-soft', edge: 'border-action' },
  { fill: 'bg-teal-soft', edge: 'border-teal' },
  { fill: 'bg-amber-soft', edge: 'border-amber' },
  { fill: 'bg-[var(--ow-navy-soft)]', edge: 'border-navy' },
  { fill: 'bg-[var(--ow-work-soft)]', edge: 'border-[var(--ow-work)]' },
  { fill: 'bg-[var(--ow-sent-soft)]', edge: 'border-[var(--ow-sent)]' },
] as const;

function ledgerEntryLook(index: number): (typeof LEDGER_ENTRY_LOOK)[number] {
  return LEDGER_ENTRY_LOOK[index % LEDGER_ENTRY_LOOK.length] ?? LEDGER_ENTRY_LOOK[0];
}

function ledgerDays(
  entries: CustomerLedger['entries'],
): { label: string; rows: CustomerLedger['entries'] }[] {
  const days: { label: string; rows: CustomerLedger['entries'] }[] = [];
  for (const entry of entries) {
    const label = formatShortDate(entry.at);
    const last = days.at(-1);
    if (last && last.label === label) {
      last.rows.push(entry);
    } else {
      days.push({ label, rows: [entry] });
    }
  }
  return days;
}

function Activity({ profile }: { profile: CustomerProfileData }): React.ReactElement {
  if (profile.activity.length === 0) {
    return (
      <p className="rounded-xl border border-line bg-white p-4 text-sm text-ink2">
        No activity yet.
      </p>
    );
  }
  return (
    <ol className="grid gap-2">
      {profile.activity.map((event, index) => {
        const look = activityTileLook(index);
        return (
          <li key={event.id} className={`rounded-xl border px-3 py-3 ${look.edge} ${look.fill}`}>
            <p className="text-sm font-medium text-ink">{event.title}</p>
            <p className="text-xs text-ink2">
              {formatShortDate(event.at)} · {event.detail}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

const ACTIVITY_TILE_LOOK = [
  { fill: 'bg-action-soft', edge: 'border-action' },
  { fill: 'bg-teal-soft', edge: 'border-teal' },
  { fill: 'bg-amber-soft', edge: 'border-amber' },
  { fill: 'bg-[var(--ow-navy-soft)]', edge: 'border-navy' },
] as const;

function activityTileLook(index: number): (typeof ACTIVITY_TILE_LOOK)[number] {
  return ACTIVITY_TILE_LOOK[index % ACTIVITY_TILE_LOOK.length] ?? ACTIVITY_TILE_LOOK[0];
}

function invoiceStatusClass(status: CustomerProfileData['invoices'][number]['status']): string {
  if (status === 'PAID') {
    return 'bg-teal-soft text-teal';
  }
  if (status === 'CREDIT') {
    return 'bg-danger-soft text-danger';
  }
  return 'bg-amber-soft text-amber';
}
