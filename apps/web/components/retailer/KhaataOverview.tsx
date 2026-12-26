'use client';

import {
  isShopPhone,
  KHAATA_CUSTOMER_NAME_MAX,
  KHAATA_REFERRED_BY_MAX,
  khaataOpeningAsMoney,
  khaataOpeningNeedsKind,
  keepKhaataOpeningDigits,
  shopPhoneMessage,
  type CustomerGender,
  type KhaataOpeningKind,
  type KhaataRow,
  type KhaataStatement,
  type KhaataStatementLine,
  type KhaataSummary,
  type KhaataUnopenedCustomer,
} from '@optiworld/shared';
import {
  AlarmClock,
  Bell,
  BookOpen,
  Clock,
  Download,
  Plus,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useSession } from 'next-auth/react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { PageHeading } from '@/components/PageHeading';

import { CustomerPhoneField } from './CustomerPhoneField';
import { formatRupee } from './dashboard-format';
import {
  downloadKhaataPdf,
  downloadKhaataWorkbook,
  loadKhaataStatement,
  loadKhaataSummary,
  loadUnopenedKhaataCustomers,
  openKhaata,
  recordKhaataDue,
  recordKhaataPayment,
  sendKhaataReminders,
} from './khaata-api';

type Filter = 'ALL' | 'DUE' | 'SETTLED';
type KhaataGender = CustomerGender | '';

const KHAATA_GENDERS: ReadonlyArray<{
  id: CustomerGender;
  label: string;
  selected: string;
}> = [
  { id: 'MALE', label: 'Male', selected: 'border-action bg-action-soft text-action' },
  { id: 'FEMALE', label: 'Female', selected: 'border-danger bg-danger-soft text-danger' },
  { id: 'OTHER', label: 'Other', selected: 'border-teal bg-teal-soft text-teal' },
];

function khaataGenderLabel(gender: CustomerGender | null): string | null {
  if (gender === 'MALE') {
    return 'Male';
  }
  if (gender === 'FEMALE') {
    return 'Female';
  }
  if (gender === 'OTHER') {
    return 'Other';
  }
  return null;
}

function khaataRecordLine(customer: KhaataUnopenedCustomer): string | null {
  const parts = [khaataGenderLabel(customer.gender), customer.referredBy?.trim() || null].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length > 0 ? parts.join(' · ') : null;
}

function formatKhaataBalance(balance: string): string {
  const amount = Number(balance);
  if (Number.isFinite(amount) && amount < 0) {
    return `Credit ${formatRupee(String(Math.abs(amount)))}`;
  }
  return formatRupee(balance);
}

function khaataEntryTone(detail: string): 'payment' | 'udhaar' | null {
  if (detail === 'Payment received') {
    return 'payment';
  }
  if (detail === 'Udhaar given') {
    return 'udhaar';
  }
  return null;
}

function khaataEntryToneClass(detail: string): string {
  const tone = khaataEntryTone(detail);
  if (tone === 'payment') {
    return 'font-bold text-teal';
  }
  if (tone === 'udhaar') {
    return 'font-bold text-danger';
  }
  return 'text-ink';
}

function khaataGivenClass(line: KhaataStatementLine): string {
  return khaataEntryTone(line.detail) === 'udhaar' ? 'font-bold text-danger' : 'text-ink';
}

function khaataReceivedClass(line: KhaataStatementLine): string {
  return khaataEntryTone(line.detail) === 'payment' ? 'font-bold text-teal' : 'text-ink';
}

export function KhaataOverview(): React.ReactElement {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const [summary, setSummary] = useState<KhaataSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [openForm, setOpenForm] = useState(false);
  const [statement, setStatement] = useState<KhaataStatement | null>(null);
  const [openCustomerId, setOpenCustomerId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const statementLoadId = useRef(0);

  const refresh = useCallback(async (): Promise<void> => {
    if (!token) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setSummary(await loadKhaataSummary(token, { q: query, filter }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The khaata could not be loaded');
    } finally {
      setLoading(false);
    }
  }, [token, query, filter]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const rows = summary?.rows ?? [];
  const dueIds = rows.filter((row) => row.status === 'DUE').map((row) => row.customerId);

  const closeStatement = (): void => {
    statementLoadId.current += 1;
    setOpenCustomerId(null);
    setStatement(null);
  };

  const showStatement = (customerId: string): void => {
    if (!token) {
      return;
    }
    const loadId = statementLoadId.current + 1;
    statementLoadId.current = loadId;
    setOpenCustomerId(customerId);
    void loadKhaataStatement(token, customerId)
      .then((next) => {
        if (statementLoadId.current !== loadId) {
          return;
        }
        setStatement(next);
      })
      .catch((caught: unknown) => {
        if (statementLoadId.current !== loadId) {
          return;
        }
        setOpenCustomerId(null);
        setStatement(null);
        setError(caught instanceof Error ? caught.message : 'The statement could not be loaded');
      });
  };

  const toggleStatement = (customerId: string): void => {
    if (openCustomerId === customerId) {
      closeStatement();
      return;
    }
    showStatement(customerId);
  };

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeading
          icon={BookOpen}
          title="Khaata"
          subtitle="Customer account books for this shop. Ledger stays separate."
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink2 hover:border-action hover:text-action"
            onClick={() => {
              if (!token) {
                return;
              }
              void downloadKhaataWorkbook(token, { q: query, filter }).catch((caught: unknown) => {
                setError(
                  caught instanceof Error ? caught.message : 'The export could not be downloaded',
                );
              });
            }}
          >
            <Download size={16} aria-hidden="true" />
            Export Excel
          </button>
          <button
            type="button"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink2 hover:border-action hover:text-action"
            onClick={() => {
              if (!token) {
                return;
              }
              void downloadKhaataPdf(token, { q: query, filter }).catch((caught: unknown) => {
                setError(
                  caught instanceof Error ? caught.message : 'The PDF could not be downloaded',
                );
              });
            }}
          >
            <Download size={16} aria-hidden="true" />
            Export PDF
          </button>
          <button
            type="button"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink2"
            onClick={() => {
              if (!token || dueIds.length === 0) {
                setError('Remind only customers who still owe money.');
                return;
              }
              void sendKhaataReminders(token, dueIds)
                .then((result) => {
                  const sent = result.results.filter((item) => item.sent).length;
                  setNotice(
                    sent === 0
                      ? (result.results[0]?.message ?? 'No reminders were sent.')
                      : `${sent} reminders sent.`,
                  );
                })
                .catch((caught: unknown) => {
                  setError(
                    caught instanceof Error ? caught.message : 'Reminders could not be sent',
                  );
                });
            }}
          >
            <Bell size={16} aria-hidden="true" />
            Send all reminders
          </button>
          <button
            type="button"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-action px-4 text-sm font-medium text-white"
            onClick={() => setOpenForm(true)}
          >
            <Plus size={16} aria-hidden="true" />
            New khaata
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name or phone"
          className="min-h-[44px] min-w-[220px] flex-1 rounded-lg border border-line px-3 text-sm text-ink"
        />
        {(['ALL', 'DUE', 'SETTLED'] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={`min-h-[44px] rounded-lg border px-4 text-sm font-medium ${
              filter === value
                ? 'border-action bg-action-soft text-action'
                : 'border-line bg-white text-ink2'
            }`}
            onClick={() => setFilter(value)}
          >
            {value === 'ALL' ? 'All' : value === 'DUE' ? 'Balance due' : 'Settled'}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
          <div className="h-14 animate-pulse rounded-xl border border-line bg-white" />
          <div className="h-14 animate-pulse rounded-xl border border-line bg-white" />
          <div className="h-14 animate-pulse rounded-xl border border-line bg-white" />
          <div className="h-14 animate-pulse rounded-xl border border-line bg-white" />
        </div>
      ) : error ? (
        <p role="alert" className="rounded-xl border border-line bg-white p-4 text-sm text-danger">
          {error}
        </p>
      ) : summary ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total outstanding"
              value={formatRupee(summary.totalOutstanding)}
              icon={Wallet}
            />
            <StatCard
              label="Customers with dues"
              value={String(summary.customersWithDues)}
              icon={Users}
            />
            <StatCard label="Overdue 30+" value={String(summary.overdue30Plus)} icon={Clock} />
            <StatCard label="Overdue 60+" value={String(summary.overdue60Plus)} icon={AlarmClock} />
          </div>
          {notice ? <p className="text-sm text-teal">{notice}</p> : null}
          {rows.length === 0 ? (
            <div className="rounded-xl border border-line bg-white p-6 text-center">
              <h2 className="text-md font-semibold text-ink">No khaatas yet</h2>
              <p className="text-sm text-ink2">
                Open a khaata for a customer. A new book starts at Rs 0.00.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line bg-white">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-navy text-left">
                    <th className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">
                      Customer
                    </th>
                    <th className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">
                      Phone
                    </th>
                    <th className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">
                      Balance
                    </th>
                    <th className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">
                      Pending days
                    </th>
                    <th className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">
                      Status
                    </th>
                    <th className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">
                      Last entry
                    </th>
                    <th className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">
                      {' '}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <KhaataTableRow
                      key={row.customerId}
                      row={row}
                      open={openCustomerId === row.customerId}
                      onToggle={() => toggleStatement(row.customerId)}
                      onUpdate={() => showStatement(row.customerId)}
                      onRemind={() => {
                        if (!token || row.status !== 'DUE') {
                          return;
                        }
                        void sendKhaataReminders(token, [row.customerId]).then((result) => {
                          setNotice(result.results[0]?.message ?? 'Reminder attempted.');
                        });
                      }}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}
      {openForm && token ? (
        <OpenKhaataForm
          token={token}
          busy={busy}
          onClose={() => setOpenForm(false)}
          onOpened={async (opened) => {
            setOpenForm(false);
            setOpenCustomerId(opened.customerId);
            setStatement(opened);
            setNotice('Khaata opened.');
            await refresh();
          }}
          onBusy={setBusy}
          onError={setError}
        />
      ) : null}
      {statement && token ? (
        <StatementPanel
          key={statement.customerId}
          token={token}
          statement={statement}
          busy={busy}
          onClose={closeStatement}
          onChanged={async (next) => {
            setOpenCustomerId(next.customerId);
            setStatement(next);
            await refresh();
          }}
          onBusy={setBusy}
          onError={setError}
        />
      ) : null}
    </section>
  );
}

function KhaataTableRow({
  row,
  open,
  onToggle,
  onRemind,
  onUpdate,
}: {
  row: KhaataRow;
  open: boolean;
  onToggle: () => void;
  onRemind: () => void;
  onUpdate: () => void;
}): React.ReactElement {
  return (
    <tr
      className={`cursor-pointer border-t border-line text-sm text-ink ${
        open ? 'bg-action-soft' : 'hover:bg-canvas'
      }`}
      aria-expanded={open}
      onClick={onToggle}
    >
      <td className="px-3 py-2">
        <button
          type="button"
          className="min-h-[44px] text-left font-medium text-action"
          aria-expanded={open}
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
        >
          {row.customerName}
        </button>
      </td>
      <td className="px-3 py-2 text-ink2">{row.phone ?? '—'}</td>
      <td className="px-3 py-2">{formatKhaataBalance(row.balance)}</td>
      <td className="px-3 py-2">{row.pendingDays}</td>
      <td className={`px-3 py-2 font-medium ${row.status === 'DUE' ? 'text-danger' : 'text-teal'}`}>
        {row.status === 'DUE' ? 'Balance due' : 'Settled'}
      </td>
      <td className="px-3 py-2 text-ink2">{row.lastEntryDetail ?? '—'}</td>
      <td className="px-3 py-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="min-h-[44px] rounded-lg border-2 border-amber bg-amber px-3 text-sm font-medium text-white"
            onClick={(event) => {
              event.stopPropagation();
              onRemind();
            }}
          >
            Remind
          </button>
          <button
            type="button"
            className="min-h-[44px] rounded-lg border-2 border-action bg-action px-3 text-sm font-medium text-white"
            onClick={(event) => {
              event.stopPropagation();
              onUpdate();
            }}
          >
            Update
          </button>
        </div>
      </td>
    </tr>
  );
}

function OpenKhaataForm({
  token,
  busy,
  onClose,
  onOpened,
  onBusy,
  onError,
}: {
  token: string;
  busy: boolean;
  onClose: () => void;
  onOpened: (statement: KhaataStatement) => Promise<void>;
  onBusy: (busy: boolean) => void;
  onError: (message: string) => void;
}): React.ReactElement {
  const [mode, setMode] = useState<'NEW' | 'EXISTING'>('NEW');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<KhaataGender>('');
  const [referredBy, setReferredBy] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [genderError, setGenderError] = useState<string | null>(null);
  const [referredByError, setReferredByError] = useState<string | null>(null);
  const [customerError, setCustomerError] = useState<string | null>(null);
  const [opening, setOpening] = useState('0');
  const [openingError, setOpeningError] = useState<string | null>(null);
  const [openingKind, setOpeningKind] = useState<KhaataOpeningKind | ''>('');
  const [openingKindError, setOpeningKindError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [matches, setMatches] = useState<KhaataUnopenedCustomer[]>([]);
  const [customerId, setCustomerId] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'EXISTING') {
      return;
    }
    void loadUnopenedKhaataCustomers(token, search)
      .then(setMatches)
      .catch((caught: unknown) => {
        onError(caught instanceof Error ? caught.message : 'Customers could not be loaded');
      });
  }, [mode, search, token, onError]);

  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-md font-semibold text-ink">Open a khaata</h2>
        <button type="button" className="min-h-[44px] text-sm text-ink2" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={`min-h-[44px] rounded-lg border px-4 text-sm ${
            mode === 'NEW' ? 'border-action text-action' : 'border-line text-ink2'
          }`}
          onClick={() => setMode('NEW')}
        >
          New customer
        </button>
        <button
          type="button"
          className={`min-h-[44px] rounded-lg border px-4 text-sm ${
            mode === 'EXISTING' ? 'border-action text-action' : 'border-line text-ink2'
          }`}
          onClick={() => setMode('EXISTING')}
        >
          Existing customer
        </button>
      </div>
      {mode === 'NEW' ? (
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm text-ink2">
              Name
              <input
                value={name}
                maxLength={KHAATA_CUSTOMER_NAME_MAX}
                onChange={(event) => {
                  const nextName = event.target.value.slice(0, KHAATA_CUSTOMER_NAME_MAX);
                  setName(nextName);
                  if (nextName.trim().length > 0) {
                    setNameError(null);
                  }
                }}
                className={`min-h-[44px] rounded-lg border px-3 text-ink ${
                  nameError ? 'border-danger' : 'border-line'
                }`}
              />
              {nameError ? (
                <span className="text-xs text-danger" role="alert">
                  {nameError}
                </span>
              ) : null}
            </label>
            <CustomerPhoneField
              label="Phone"
              inputLabel="Customer phone"
              required
              value={phone}
              error={phoneError ?? undefined}
              onChange={(value) => {
                setPhone(value);
                setPhoneError((current) =>
                  value.trim().length > 0 && isShopPhone(value) ? null : current,
                );
              }}
              onBlur={() => {
                if (phone.trim().length === 0) {
                  return;
                }
                setPhoneError(isShopPhone(phone) ? null : shopPhoneMessage(phone));
              }}
            />
          </div>
          <div className="grid gap-1">
            <span className="text-sm text-ink2">
              Gender <span className="text-danger">*</span>
            </span>
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Gender"
              aria-required="true"
            >
              {KHAATA_GENDERS.map((option) => {
                const selected = gender === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setGender(option.id);
                      setGenderError(null);
                    }}
                    className={`inline-flex h-8 items-center rounded-full border px-2.5 text-xs font-medium ${
                      selected ? option.selected : 'border-line bg-white text-ink2'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {genderError ? (
              <span className="text-xs text-danger" role="alert">
                {genderError}
              </span>
            ) : null}
          </div>
          <label className="grid gap-1 text-sm text-ink2">
            Shop / reference
            <input
              value={referredBy}
              maxLength={KHAATA_REFERRED_BY_MAX}
              placeholder="Where this customer belongs"
              onChange={(event) => {
                setReferredBy(event.target.value.slice(0, KHAATA_REFERRED_BY_MAX));
                setReferredByError(null);
              }}
              className={`min-h-[44px] rounded-lg border px-3 text-ink ${
                referredByError ? 'border-danger' : 'border-line'
              }`}
            />
            {referredByError ? (
              <span className="text-xs text-danger" role="alert">
                {referredByError}
              </span>
            ) : null}
          </label>
        </div>
      ) : (
        <div className="grid gap-2">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search existing customers"
            className="min-h-[44px] rounded-lg border border-line px-3 text-sm"
          />
          <div className="max-h-72 overflow-y-auto rounded-lg border-2 border-ink3 bg-white">
            {matches.length === 0 ? (
              <p className="px-3 py-4 text-sm text-ink3">
                No existing customer matches this search.
              </p>
            ) : (
              matches.map((customer, index) => {
                const selected = customerId === customer.id;
                const record = khaataRecordLine(customer);
                return (
                  <button
                    key={customer.id}
                    type="button"
                    aria-pressed={selected}
                    className={`flex min-h-[44px] w-full flex-col items-start gap-0.5 border-b border-ink3 px-3 py-2 text-left last:border-b-0 ${
                      selected
                        ? 'bg-action-soft'
                        : `${index % 2 === 0 ? 'bg-white' : 'bg-action-soft'} hover:bg-canvas`
                    }`}
                    onClick={() => {
                      setCustomerId(customer.id);
                      setCustomerError(null);
                    }}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span
                        className={`text-sm font-medium ${selected ? 'text-action' : 'text-ink'}`}
                      >
                        {customer.name}
                      </span>
                      {selected ? (
                        <span className="text-xs font-medium text-action">Selected</span>
                      ) : null}
                    </span>
                    <span className="text-xs text-ink3">{customer.phone ?? 'No phone'}</span>
                    {record ? <span className="text-xs text-ink2">{record}</span> : null}
                  </button>
                );
              })
            )}
          </div>
          {customerError ? (
            <span className="text-xs text-danger" role="alert">
              {customerError}
            </span>
          ) : null}
        </div>
      )}
      <label className="mt-3 grid gap-1 text-sm text-ink2">
        Opening balance
        <input
          value={opening}
          inputMode="numeric"
          onChange={(event) => {
            const nextOpening = keepKhaataOpeningDigits(event.target.value);
            setOpening(nextOpening);
            setOpeningError(null);
            if (!khaataOpeningNeedsKind(nextOpening)) {
              setOpeningKind('');
              setOpeningKindError(null);
            }
          }}
          className={`min-h-[44px] rounded-lg border px-3 text-ink ${
            openingError ? 'border-danger' : 'border-line'
          }`}
        />
        {openingError ? (
          <span className="text-xs text-danger" role="alert">
            {openingError}
          </span>
        ) : null}
      </label>
      {khaataOpeningNeedsKind(opening) ? (
        <div className="mt-3 grid gap-2">
          <p className="text-sm text-ink2">Is this opening balance udhaar or payment received?</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Opening balance kind">
            <button
              type="button"
              aria-pressed={openingKind === 'UDHAAR'}
              className={`min-h-[44px] rounded-lg border-2 px-4 text-sm font-medium ${
                openingKind === 'UDHAAR'
                  ? 'border-action bg-action-soft text-action'
                  : 'border-ink3 bg-white text-ink'
              }`}
              onClick={() => {
                setOpeningKind('UDHAAR');
                setOpeningKindError(null);
              }}
            >
              Udhaar
            </button>
            <button
              type="button"
              aria-pressed={openingKind === 'PAYMENT_RECEIVED'}
              className={`min-h-[44px] rounded-lg border-2 px-4 text-sm font-medium ${
                openingKind === 'PAYMENT_RECEIVED'
                  ? 'border-action bg-action-soft text-action'
                  : 'border-ink3 bg-white text-ink'
              }`}
              onClick={() => {
                setOpeningKind('PAYMENT_RECEIVED');
                setOpeningKindError(null);
              }}
            >
              Payment received
            </button>
          </div>
          {openingKindError ? (
            <span className="text-xs text-danger" role="alert">
              {openingKindError}
            </span>
          ) : null}
        </div>
      ) : null}
      <button
        type="button"
        disabled={busy}
        className="mt-3 inline-flex min-h-[44px] items-center rounded-lg bg-action px-4 text-sm font-medium text-white"
        onClick={() => {
          const openingMoney = khaataOpeningAsMoney(opening);
          const nextOpeningError = openingMoney
            ? null
            : 'Enter the opening balance as a whole number.';
          const nextOpeningKindError =
            khaataOpeningNeedsKind(opening) && !openingKind
              ? 'Choose whether this opening balance is udhaar or payment received.'
              : null;
          setOpeningError(nextOpeningError);
          setOpeningKindError(nextOpeningKindError);
          if (mode === 'NEW') {
            const nextNameError =
              name.trim().length === 0
                ? 'Enter the customer name.'
                : name.trim().length > KHAATA_CUSTOMER_NAME_MAX
                  ? 'Name must be 35 characters or fewer.'
                  : null;
            const trimmedPhone = phone.trim();
            const nextPhoneError =
              trimmedPhone.length === 0
                ? 'Enter a phone number.'
                : isShopPhone(trimmedPhone)
                  ? null
                  : shopPhoneMessage(trimmedPhone);
            const nextGenderError = gender ? null : 'Choose the customer gender.';
            const trimmedReferredBy = referredBy.trim();
            const nextReferredByError =
              trimmedReferredBy.length > KHAATA_REFERRED_BY_MAX
                ? 'Shop / reference must be 120 characters or fewer.'
                : null;
            setNameError(nextNameError);
            setPhoneError(nextPhoneError);
            setGenderError(nextGenderError);
            setReferredByError(nextReferredByError);
            if (
              nextNameError ||
              nextPhoneError ||
              nextGenderError ||
              nextReferredByError ||
              nextOpeningError ||
              nextOpeningKindError
            ) {
              return;
            }
          } else {
            const nextCustomerError = customerId ? null : 'Choose a customer.';
            setCustomerError(nextCustomerError);
            if (nextCustomerError || nextOpeningError || nextOpeningKindError) {
              return;
            }
          }
          if (!openingMoney) {
            return;
          }
          onBusy(true);
          if (mode === 'NEW') {
            if (!gender) {
              onBusy(false);
              return;
            }
            void openKhaata(token, {
              name,
              phone,
              gender,
              referredBy: referredBy.trim() || undefined,
              openingBalance: openingMoney,
              openingBalanceKind: openingKind || undefined,
            })
              .then(onOpened)
              .catch((caught: unknown) => {
                onError(
                  caught instanceof Error ? caught.message : 'The khaata could not be opened',
                );
              })
              .finally(() => onBusy(false));
            return;
          }
          void openKhaata(token, {
            customerId: customerId ?? undefined,
            openingBalance: openingMoney,
            openingBalanceKind: openingKind || undefined,
          })
            .then(onOpened)
            .catch((caught: unknown) => {
              onError(caught instanceof Error ? caught.message : 'The khaata could not be opened');
            })
            .finally(() => onBusy(false));
        }}
      >
        Open khaata
      </button>
    </div>
  );
}

function StatementPanel({
  token,
  statement,
  busy,
  onClose,
  onChanged,
  onBusy,
  onError,
}: {
  token: string;
  statement: KhaataStatement;
  busy: boolean;
  onClose: () => void;
  onChanged: (statement: KhaataStatement) => Promise<void>;
  onBusy: (busy: boolean) => void;
  onError: (message: string) => void;
}): React.ReactElement {
  const [dueAmount, setDueAmount] = useState('');
  const [dueNote, setDueNote] = useState('');
  const [payAmount, setPayAmount] = useState('');

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const fieldClass =
    'box-border min-h-[44px] w-full min-w-0 rounded-lg border-2 border-line bg-white px-3 text-sm text-ink';

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="false"
        aria-labelledby="khaata-statement-title"
        className="pointer-events-auto flex max-h-[min(92vh,920px)] w-full min-w-0 max-w-5xl flex-col overflow-hidden rounded-xl border-2 border-navy bg-white"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 id="khaata-statement-title" className="text-md font-semibold text-ink">
              {statement.customerName}
            </h2>
            <p className="text-sm text-ink2">
              Balance {formatKhaataBalance(statement.balance)} · {statement.pendingDays} pending
              days
            </p>
          </div>
          <button
            type="button"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-lg border-2 border-navy bg-white px-4 text-sm font-semibold text-navy"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
            Close
          </button>
        </div>
        <div className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4">
          {statement.lines.length === 0 ? (
            <p className="rounded-xl border border-line px-3 py-3 text-sm text-ink2">
              No entries yet. This khaata starts at Rs 0.00.
            </p>
          ) : (
            <>
              <div className="grid gap-2 md:hidden">
                {statement.lines.map((line, index) => (
                  <article
                    key={line.id}
                    className={`grid gap-2 rounded-xl border border-line p-3 ${
                      index % 2 === 0 ? 'bg-white' : 'bg-action-soft'
                    }`}
                  >
                    <p className="whitespace-nowrap text-sm font-medium text-ink">
                      {line.recordedAt.slice(0, 10)}
                    </p>
                    <div>
                      <p className="text-[10px] font-medium uppercase tracking-wide text-ink3">
                        Detail
                      </p>
                      <p className={`break-words text-sm ${khaataEntryToneClass(line.detail)}`}>
                        {line.detail}
                      </p>
                      {line.note ? (
                        <p className="break-words text-sm text-ink3">{line.note}</p>
                      ) : null}
                    </div>
                    <dl className="grid gap-2">
                      <div>
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-ink3">
                          Given
                        </dt>
                        <dd className={`break-words text-sm ${khaataGivenClass(line)}`}>
                          {line.given}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-ink3">
                          Received
                        </dt>
                        <dd className={`break-words text-sm ${khaataReceivedClass(line)}`}>
                          {line.received}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-ink3">
                          Balance
                        </dt>
                        <dd className="break-words text-sm text-ink">
                          {formatKhaataBalance(line.balance)}
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
              <div className="hidden min-w-0 overflow-hidden rounded-xl border border-line md:block">
                <table className="w-full table-fixed border-collapse">
                  <colgroup>
                    <col className="w-[7.75rem]" />
                    <col />
                    <col className="w-[7.25rem]" />
                    <col className="w-[7.25rem]" />
                    <col className="w-[8.5rem]" />
                  </colgroup>
                  <thead>
                    <tr className="bg-navy text-left">
                      <th className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">
                        Date
                      </th>
                      <th className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">
                        Detail
                      </th>
                      <th className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">
                        Given
                      </th>
                      <th className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">
                        Received
                      </th>
                      <th className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">
                        Balance
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {statement.lines.map((line, index) => (
                      <tr
                        key={line.id}
                        className={`border-t border-line text-sm ${
                          index % 2 === 0 ? 'bg-white' : 'bg-action-soft'
                        }`}
                      >
                        <td className="whitespace-nowrap px-3 py-2 align-top text-ink">
                          {line.recordedAt.slice(0, 10)}
                        </td>
                        <td className="break-words px-3 py-2 align-top">
                          <span className={khaataEntryToneClass(line.detail)}>{line.detail}</span>
                          {line.note ? (
                            <span className="mt-1 block break-words text-ink3">{line.note}</span>
                          ) : null}
                        </td>
                        <td className={`break-words px-3 py-2 align-top ${khaataGivenClass(line)}`}>
                          {line.given}
                        </td>
                        <td
                          className={`break-words px-3 py-2 align-top ${khaataReceivedClass(line)}`}
                        >
                          {line.received}
                        </td>
                        <td className="break-words px-3 py-2 align-top text-ink">
                          {formatKhaataBalance(line.balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="grid min-w-0 gap-2 rounded-lg border border-line p-3">
              <p className="text-sm font-medium text-ink">Record udhaar given</p>
              <label className="grid gap-1 text-sm text-ink2">
                Amount
                <input
                  value={dueAmount}
                  onChange={(event) => setDueAmount(event.target.value)}
                  placeholder="Amount"
                  className={fieldClass}
                />
              </label>
              <label className="grid gap-1 text-sm text-ink2">
                Note
                <input
                  value={dueNote}
                  onChange={(event) => setDueNote(event.target.value)}
                  placeholder="Note"
                  className={fieldClass}
                />
              </label>
              <button
                type="button"
                disabled={busy}
                className="min-h-[44px] w-full rounded-lg border-2 border-action bg-action px-4 text-sm font-medium text-white"
                onClick={() => {
                  onBusy(true);
                  void recordKhaataDue(token, statement.customerId, {
                    amount: dueAmount,
                    note: dueNote,
                  })
                    .then(onChanged)
                    .catch((caught: unknown) => {
                      onError(
                        caught instanceof Error ? caught.message : 'The udhaar could not be saved',
                      );
                    })
                    .finally(() => onBusy(false));
                }}
              >
                Save udhaar
              </button>
            </div>
            <div className="grid min-w-0 gap-2 rounded-lg border border-line p-3">
              <p className="text-sm font-medium text-ink">Record payment received</p>
              <label className="grid gap-1 text-sm text-ink2">
                Amount
                <input
                  value={payAmount}
                  onChange={(event) => setPayAmount(event.target.value)}
                  placeholder="Amount"
                  className={fieldClass}
                />
              </label>
              <button
                type="button"
                disabled={busy}
                className="min-h-[44px] w-full rounded-lg border-2 border-action bg-action px-4 text-sm font-medium text-white"
                onClick={() => {
                  onBusy(true);
                  void recordKhaataPayment(token, statement.customerId, {
                    amount: payAmount,
                    method: 'CASH',
                  })
                    .then(() => loadKhaataStatement(token, statement.customerId))
                    .then(onChanged)
                    .catch((caught: unknown) => {
                      onError(
                        caught instanceof Error ? caught.message : 'The payment could not be saved',
                      );
                    })
                    .finally(() => onBusy(false));
                }}
              >
                Save payment
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
}): React.ReactElement {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-line bg-white px-3 py-2">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-action-soft text-action">
        <Icon size={15} aria-hidden="true" />
      </span>
      <span>
        <span className="block text-xs font-medium uppercase tracking-wide text-ink3">{label}</span>
        <span className="block text-md font-semibold leading-tight text-ink">{value}</span>
      </span>
    </div>
  );
}
