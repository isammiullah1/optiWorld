'use client';

import { moneyToCents, type PendingOrderRow } from '@optiworld/shared';
import { ClipboardList } from 'lucide-react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { shopPagePath } from '@/lib/shop-scope';
import { PageHeading } from '@/components/PageHeading';

import { formatRupee, formatShortDate } from './dashboard-format';
import { handOverPendingOrder, loadPendingOrders } from './pending-orders-api';

export function PendingOrders(): React.ReactElement {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const [orders, setOrders] = useState<PendingOrderRow[]>([]);
  const [creditDue, setCreditDue] = useState('0.00');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [handedOver, setHandedOver] = useState<string | null>(null);

  async function reload(): Promise<void> {
    if (!token) {
      return;
    }
    const list = await loadPendingOrders(token);
    setOrders(list.orders);
    setCreditDue(list.creditDue);
  }

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    setLoading(true);
    void loadPendingOrders(token)
      .then((list) => {
        if (!active) {
          return;
        }
        setOrders(list.orders);
        setCreditDue(list.creditDue);
        setError(null);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(
            reason instanceof Error ? reason.message : 'Pending orders could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function handOver(order: PendingOrderRow): Promise<void> {
    if (!token) {
      return;
    }
    const due = order.outstanding !== '0.00';
    setBusyId(order.id);
    setError(null);
    try {
      await handOverPendingOrder(token, order.id, {
        ...(due && amount.trim().length > 0 ? { amountReceived: amount.trim() } : {}),
      });
      setOpenId(null);
      setAmount('');
      setHandedOver(
        `Invoice #${order.invoiceNumber} is in Sales. It was issued on ${formatShortDate(order.issuedAt)}. Search Sales by that invoice number.`,
      );
      await reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The order could not be handed over.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-4">
      <PageHeading
        icon={ClipboardList}
        title="Pending orders"
        subtitle={
          <>
            Bills that are not handed over yet. Each one is already a sale. Collect any remaining
            balance on the bill, then mark the order handed over. After handover, find it in Sales
            by invoice number. Credit still due {formatRupee(creditDue)}.
          </>
        }
      />
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-line bg-white px-4 py-3 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}
      {handedOver ? (
        <p className="rounded-xl border border-line bg-white px-4 py-3 text-sm text-ink">
          {handedOver}
        </p>
      ) : null}
      {loading ? (
        <div className="grid gap-3">
          <div className="h-24 rounded-xl border border-line bg-white" />
          <div className="h-24 rounded-xl border border-line bg-white" />
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-xl border border-line bg-white px-4 py-8 text-center">
          <ClipboardList className="mx-auto text-ink3" size={28} aria-hidden="true" />
          <p className="mt-2 text-base font-medium text-ink">No pending orders</p>
          <p className="mt-1 text-sm text-ink2">
            Tick Not handed over yet on a bill to keep it in this queue.
          </p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {orders.map((order) => {
            const open = openId === order.id;
            const busy = busyId === order.id;
            return (
              <li key={order.id} className="rounded-xl border border-line bg-white">
                <button
                  type="button"
                  onClick={() => {
                    setOpenId(open ? null : order.id);
                    setAmount(order.outstanding === '0.00' ? '' : order.outstanding);
                  }}
                  className="flex min-h-11 w-full items-start justify-between gap-3 px-4 py-3 text-left"
                >
                  <span>
                    <span className="block text-sm font-medium text-ink">
                      #{order.invoiceNumber} {order.customerName}
                    </span>
                    <span className="block text-xs text-ink3">
                      {formatShortDate(order.issuedAt)} · {order.holdLabel}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-sm text-ink">{formatRupee(order.total)}</span>
                    {order.outstanding !== '0.00' ? (
                      <span className="block text-xs font-medium text-amber">
                        Due {formatRupee(order.outstanding)}
                      </span>
                    ) : (
                      <span className="block text-xs text-teal">Paid</span>
                    )}
                  </span>
                </button>
                {open ? (
                  <div className="grid gap-3 border-t border-line px-4 py-3">
                    {order.blockedReason ? (
                      <p className="text-sm text-ink2">{order.blockedReason}</p>
                    ) : (
                      <p className="text-sm text-ink2">
                        Hand over when the customer collects the order. A remaining balance can stay
                        on the existing credit ledger.
                      </p>
                    )}
                    {order.canHandOver && order.outstanding !== '0.00' ? (
                      <label className="grid gap-1 text-xs text-ink2">
                        Amount received now. Due {formatRupee(order.outstanding)}. Leave blank to
                        keep the balance on credit.
                        <input
                          aria-label="Amount received now"
                          inputMode="decimal"
                          value={amount}
                          onChange={(event) => setAmount(event.target.value)}
                          className="h-11 rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-action"
                        />
                      </label>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={shopPagePath(`/retailer/billing/${order.id}`)}
                        className="inline-flex min-h-11 items-center rounded-lg border border-line bg-white px-4 text-sm text-ink2"
                      >
                        Open bill
                      </Link>
                      {order.outstanding !== '0.00' ? (
                        <Link
                          href={shopPagePath(`/retailer/billing/${order.id}?edit=credit`)}
                          className="inline-flex min-h-11 items-center rounded-lg border border-line bg-white px-4 text-sm text-ink2"
                        >
                          Collect balance
                        </Link>
                      ) : null}
                      {order.canHandOver ? (
                        <button
                          type="button"
                          disabled={busy || !validAmount(amount, order.outstanding)}
                          onClick={() => {
                            void handOver(order);
                          }}
                          className="min-h-11 rounded-lg bg-teal px-4 text-sm font-medium text-white disabled:opacity-60"
                        >
                          {busy ? 'Saving…' : 'Mark handed over'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function validAmount(amount: string, outstanding: string): boolean {
  const value = amount.trim();
  if (value.length === 0) {
    return true;
  }
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) {
    return false;
  }
  return moneyToCents(value) <= moneyToCents(outstanding);
}
