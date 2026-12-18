'use client';

import type { WholesalerLedger as LedgerData, WholesalerLedgerRow } from '@optiworld/shared';
import { AlarmClock, BookOpen, Clock, Plus, Users, Wallet } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { useCallback, useEffect, useState } from 'react';

import { formatRupee } from '@/components/retailer/dashboard-format';

import {
  addWholesalerBookCharge,
  createWholesalerBookAccount,
  loadWholesalerLedger,
  receiveRetailerCredit,
} from './wholesaler-api';
import {
  AMBER_CARD,
  BLUE_CARD,
  DANGER_CARD,
  fieldClass,
  headCellClass,
  headRowClass,
  MetricCard,
  NAVY_CARD,
} from './wholesaler-surface';

export function WholesalerLedger(): React.ReactElement {
  const { data: session, status } = useSession();
  const [ledger, setLedger] = useState<LedgerData | null>(null);
  const [error, setError] = useState('');
  const [focus, setFocus] = useState<'ALL' | 'DUES' | 'OVER_30' | 'OVER_60'>('ALL');
  const [paying, setPaying] = useState<WholesalerLedgerRow | null>(null);
  const [charging, setCharging] = useState<WholesalerLedgerRow | null>(null);
  const [adding, setAdding] = useState(false);

  const refresh = useCallback((): void => {
    const token = session?.accessToken;
    if (!token) {
      return;
    }
    void loadWholesalerLedger(token)
      .then((next) => {
        setLedger(next);
        setError('');
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : 'The ledger could not be loaded');
      });
  }, [session?.accessToken]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  if (status === 'loading' || (status === 'authenticated' && !ledger && !error)) {
    return (
      <div className="h-40 animate-pulse rounded-xl border border-line bg-white" aria-busy="true" />
    );
  }
  if (error || !ledger) {
    return (
      <div className="rounded-xl border border-line bg-white p-6" role="alert">
        <p className="text-md font-medium text-ink">Ledger unavailable</p>
        <p className="mt-1 text-sm text-ink2">{error || 'Try again in a moment.'}</p>
      </div>
    );
  }

  const rows = ledger.rows.filter((row) => {
    if (focus === 'OVER_60') {
      return row.status === 'OVERDUE';
    }
    if (focus === 'OVER_30') {
      return row.status !== 'CURRENT';
    }
    if (focus === 'DUES') {
      return Number(row.creditOutstanding) > 0;
    }
    return true;
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-ink2">
          Balances each retailer still owes, and how often they clear them. Shops that are not on
          OptiWorld can be kept in this book.
        </p>
        <button
          type="button"
          className="inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-navy bg-navy px-4 text-sm font-semibold text-white"
          onClick={() => setAdding(true)}
        >
          <Plus size={18} aria-hidden="true" />
          Add retailer
        </button>
      </div>
      <section className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Credit outstanding"
          value={formatRupee(ledger.creditOutstanding)}
          hint={`Cash received ${formatRupee(ledger.cashReceived)}`}
          card={NAVY_CARD}
          mark="bg-white text-navy"
          icon={Wallet}
          pressed={focus === 'ALL'}
          onClick={() => setFocus('ALL')}
        />
        <MetricCard
          label="Retailers with dues"
          value={String(ledger.retailersWithDues)}
          card={BLUE_CARD}
          mark="bg-action-soft text-action"
          icon={Users}
          pressed={focus === 'DUES'}
          onClick={() => setFocus('DUES')}
        />
        <MetricCard
          label="Overdue 30+"
          value={String(ledger.overdue30Plus)}
          card={AMBER_CARD}
          mark="bg-amber-soft text-amber"
          icon={Clock}
          pressed={focus === 'OVER_30'}
          onClick={() => setFocus((current) => (current === 'OVER_30' ? 'ALL' : 'OVER_30'))}
        />
        <MetricCard
          label="Overdue 60+"
          value={String(ledger.overdue60Plus)}
          card={DANGER_CARD}
          mark="bg-danger-soft text-danger"
          icon={AlarmClock}
          pressed={focus === 'OVER_60'}
          onClick={() => setFocus((current) => (current === 'OVER_60' ? 'ALL' : 'OVER_60'))}
        />
      </section>
      <section className="overflow-hidden rounded-xl border border-action-soft bg-white">
        {rows.length === 0 ? (
          <div className="p-6 text-center">
            <BookOpen className="mx-auto text-action" size={20} aria-hidden="true" />
            <p className="mt-2 text-md font-medium text-ink">No retailers in this view</p>
            <p className="mt-1 text-sm text-ink2">
              Connected shops appear here. Add a retailer who is not on OptiWorld to keep their
              balance.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className={headRowClass}>
                  {[
                    'Retailer',
                    'Pays every',
                    '0–30d',
                    '31–60d',
                    '61–90d',
                    '90+d',
                    'Due',
                    'Action',
                  ].map((heading) => (
                    <th key={heading} className={headCellClass}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className={`border-b border-line last:border-0 ${ROW_CLASS[row.status]}`}
                  >
                    <td className="px-3 py-2 text-sm text-ink">
                      <span className="block font-medium">{row.retailerName}</span>
                      <span className="text-ink2">
                        {row.source === 'MANUAL' ? 'In this book only' : 'On OptiWorld'}
                        {row.city || row.phone
                          ? ` · ${[row.city, row.phone].filter(Boolean).join(' · ')}`
                          : ''}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-sm text-ink2">{row.paymentDays} days</td>
                    <td className="px-3 py-2 text-sm text-ink">{formatRupee(row.current)}</td>
                    <td className="px-3 py-2 text-sm text-ink">{formatRupee(row.days31to60)}</td>
                    <td className="px-3 py-2 text-sm text-ink">{formatRupee(row.days61to90)}</td>
                    <td className="px-3 py-2 text-sm text-ink">{formatRupee(row.days90plus)}</td>
                    <td className="px-3 py-2 text-sm font-medium text-amber">
                      {formatRupee(row.creditOutstanding)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-2">
                        {row.source === 'MANUAL' && row.accountId ? (
                          <button
                            type="button"
                            className="inline-flex h-8 items-center rounded-lg border border-line bg-white px-2 text-xs font-medium text-ink"
                            onClick={() => setCharging(row)}
                          >
                            Add due
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={Number(row.creditOutstanding) <= 0}
                          className="inline-flex h-8 items-center rounded-lg bg-action px-2 text-xs font-medium text-white disabled:opacity-40"
                          onClick={() => setPaying(row)}
                        >
                          Receive
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {paying && session?.accessToken ? (
        <ReceiveDialog
          token={session.accessToken}
          row={paying}
          onClose={() => setPaying(null)}
          onSaved={(next) => {
            setLedger(next);
            setPaying(null);
          }}
        />
      ) : null}
      {charging && session?.accessToken && charging.accountId ? (
        <ChargeDialog
          token={session.accessToken}
          accountId={charging.accountId}
          retailerName={charging.retailerName}
          onClose={() => setCharging(null)}
          onSaved={(next) => {
            setLedger(next);
            setCharging(null);
          }}
        />
      ) : null}
      {adding && session?.accessToken ? (
        <AddRetailerDialog
          token={session.accessToken}
          onClose={() => setAdding(false)}
          onSaved={(next) => {
            setLedger(next);
            setAdding(false);
          }}
        />
      ) : null}
    </div>
  );
}

const ROW_CLASS = {
  CURRENT: 'border-l-4 border-l-teal bg-teal-soft/40',
  DAYS_31_60: 'border-l-4 border-l-amber bg-amber-soft/50',
  OVERDUE: 'border-l-4 border-l-danger bg-danger-soft/50',
} as const;

function ReceiveDialog({
  token,
  row,
  onClose,
  onSaved,
}: {
  token: string;
  row: WholesalerLedgerRow;
  onClose: () => void;
  onSaved: (ledger: LedgerData) => void;
}): React.ReactElement {
  const [amount, setAmount] = useState(row.creditOutstanding);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(): Promise<void> {
    setBusy(true);
    setError('');
    try {
      const next = await receiveRetailerCredit(token, {
        ...(row.source === 'MANUAL' && row.accountId
          ? { accountId: row.accountId }
          : { retailerOrgId: row.retailerOrgId ?? undefined }),
        amount,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      onSaved(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The payment could not be recorded');
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-navy/40 p-3" onClick={onClose}>
      <form
        role="dialog"
        aria-labelledby="receive-title"
        className="grid w-full max-w-md gap-3 rounded-xl border border-line bg-white p-4"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <h2 id="receive-title" className="text-lg font-semibold text-ink">
          Receive from {row.retailerName}
        </h2>
        <p className="text-sm text-ink2">
          Outstanding {formatRupee(row.creditOutstanding)}. This reduces the credit. They pay every{' '}
          {row.paymentDays} days.
        </p>
        <label className="grid gap-1 text-xs text-ink2">
          Amount
          <input
            aria-label="Amount received"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          Notes
          <input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className={fieldClass}
          />
        </label>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="min-h-11 rounded-lg border border-line px-4 text-sm"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded-lg bg-action px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Record payment'}
          </button>
        </div>
      </form>
    </div>
  );
}

function ChargeDialog({
  token,
  accountId,
  retailerName,
  onClose,
  onSaved,
}: {
  token: string;
  accountId: string;
  retailerName: string;
  onClose: () => void;
  onSaved: (ledger: LedgerData) => void;
}): React.ReactElement {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-navy/40 p-3" onClick={onClose}>
      <form
        role="dialog"
        aria-labelledby="charge-title"
        className="grid w-full max-w-md gap-3 rounded-xl border border-line bg-white p-4"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setError('');
          void addWholesalerBookCharge(token, accountId, {
            amount,
            ...(note.trim() ? { note: note.trim() } : {}),
          })
            .then(onSaved)
            .catch((caught: unknown) => {
              setError(caught instanceof Error ? caught.message : 'The amount could not be added');
              setBusy(false);
            });
        }}
      >
        <h2 id="charge-title" className="text-lg font-semibold text-ink">
          Add due for {retailerName}
        </h2>
        <p className="text-sm text-ink2">
          This is credit they still have to pay. It is not a sale on OptiWorld.
        </p>
        <label className="grid gap-1 text-xs text-ink2">
          Amount
          <input
            aria-label="Amount due"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          Note
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className={fieldClass}
          />
        </label>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="min-h-11 rounded-lg border border-line px-4 text-sm"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded-lg bg-navy px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Add due'}
          </button>
        </div>
      </form>
    </div>
  );
}

function AddRetailerDialog({
  token,
  onClose,
  onSaved,
}: {
  token: string;
  onClose: () => void;
  onSaved: (ledger: LedgerData) => void;
}): React.ReactElement {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [paymentDays, setPaymentDays] = useState('30');
  const [openingBalance, setOpeningBalance] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-navy/40 p-3" onClick={onClose}>
      <form
        role="dialog"
        aria-labelledby="add-retailer-title"
        className="grid w-full max-w-md gap-3 rounded-xl border border-line bg-white p-4"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setError('');
          void createWholesalerBookAccount(token, {
            name,
            phone,
            city,
            paymentDays: Number(paymentDays) || 30,
            openingBalance: openingBalance.trim() || '0.00',
          })
            .then(onSaved)
            .catch((caught: unknown) => {
              setError(
                caught instanceof Error ? caught.message : 'The retailer could not be added',
              );
              setBusy(false);
            });
        }}
      >
        <h2 id="add-retailer-title" className="text-lg font-semibold text-ink">
          Add a retailer
        </h2>
        <p className="text-sm text-ink2">
          Use this for a shop that is not on OptiWorld. Their balance stays in your ledger.
        </p>
        <label className="grid gap-1 text-xs text-ink2">
          Name
          <input
            aria-label="Retailer name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          Phone
          <input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          City
          <input
            value={city}
            onChange={(event) => setCity(event.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          Pays every (days)
          <input
            aria-label="Payment period in days"
            value={paymentDays}
            onChange={(event) => setPaymentDays(event.target.value)}
            inputMode="numeric"
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          Opening balance
          <input
            aria-label="Opening balance"
            value={openingBalance}
            onChange={(event) => setOpeningBalance(event.target.value)}
            inputMode="decimal"
            placeholder="0.00"
            className={fieldClass}
          />
        </label>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="min-h-11 rounded-lg border border-line px-4 text-sm"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded-lg bg-navy px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Add retailer'}
          </button>
        </div>
      </form>
    </div>
  );
}
