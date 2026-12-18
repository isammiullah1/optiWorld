'use client';

import type { OrderStatus, WholesalerOrderRow } from '@optiworld/shared';
import { Check, Eye } from 'lucide-react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useState } from 'react';

import { formatRelativeTime, formatRupee } from '@/components/retailer/dashboard-format';

import { WHOLESALER_ORDERS_CHANGED, confirmWholesalerOrder } from './wholesaler-api';

type OrderTableProps = {
  orders: readonly WholesalerOrderRow[];
  onChanged: () => void;
};

const LEDGER_LIMIT = 4;

const STATUS_BAR: Record<OrderStatus, string> = {
  PENDING: 'bg-amber',
  CONFIRMED: 'bg-action',
  DISPATCHED: 'bg-teal',
  DELIVERED: 'bg-navy',
  CANCELLED: 'bg-danger',
};

const STATUS_FILL: Record<OrderStatus, string> = {
  PENDING: 'bg-amber-soft',
  CONFIRMED: 'bg-action-soft',
  DISPATCHED: 'bg-teal-soft',
  DELIVERED: 'bg-[color-mix(in_srgb,var(--ow-navy)_7%,white)]',
  CANCELLED: 'bg-danger-soft',
};

export function OrderTable({ orders, onChanged }: OrderTableProps): React.ReactElement {
  const visible = orders.slice(0, LEDGER_LIMIT);

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white">
      <header className="flex items-center justify-between gap-3 border-b border-line px-3 py-2.5">
        <h2 className="text-sm font-semibold text-navy">Recent orders</h2>
        <Link href="/wholesaler/orders" className="text-xs font-medium text-action">
          All orders
        </Link>
      </header>
      {orders.length === 0 ? (
        <p className="px-3 py-6 text-sm text-ink2">
          Orders from connected retailers will show up here.
        </p>
      ) : (
        <ul className="grid gap-2 p-3">
          {visible.map((order) => (
            <li key={order.id} className="overflow-hidden rounded-xl border border-line">
              <OrderCard order={order} onChanged={onChanged} />
            </li>
          ))}
        </ul>
      )}
      {orders.length > LEDGER_LIMIT ? (
        <p className="border-t border-line px-3 py-2 text-xs text-ink3">
          {orders.length - LEDGER_LIMIT} more in the order book
        </p>
      ) : null}
    </section>
  );
}

function OrderCard({
  order,
  onChanged,
}: {
  order: WholesalerOrderRow;
  onChanged: () => void;
}): React.ReactElement {
  const { data: session } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm(): Promise<void> {
    const token = session?.accessToken;
    if (!token) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await confirmWholesalerOrder(token, order.id);
      window.dispatchEvent(new Event(WHOLESALER_ORDERS_CHANGED));
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not confirm this order');
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`grid grid-cols-[4px_minmax(0,1fr)] ${STATUS_FILL[order.status]}`}>
      <span className={STATUS_BAR[order.status]} aria-hidden="true" />
      <div className="grid gap-1 px-3 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <p className="inline-flex min-w-0 items-center gap-2 font-mono text-sm font-semibold text-navy">
            {order.hasUnread ? (
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full bg-action"
                aria-label="Unread chat"
              />
            ) : null}
            <span className="truncate">#{order.reference}</span>
            {order.isNew ? (
              <span className="rounded-full bg-action-soft px-1.5 py-0.5 font-sans text-xs font-medium text-action">
                NEW
              </span>
            ) : null}
          </p>
          <StatusPill status={order.status} />
        </div>
        <p className="truncate text-sm text-ink">{order.retailerName}</p>
        <p className="flex items-baseline justify-between gap-2 text-xs text-ink2">
          <span className="min-w-0 truncate">{order.itemsSummary}</span>
          <span className="shrink-0">{formatRelativeTime(order.createdAt)}</span>
        </p>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-teal">
            {order.totalValue ? formatRupee(order.totalValue) : 'On request'}
          </p>
          <div className="flex items-center gap-2">
            {order.status === 'PENDING' && order.settlement === null ? (
              <button
                type="button"
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-action px-2.5 text-xs font-medium text-white disabled:opacity-60"
                disabled={busy}
                onClick={() => void confirm()}
              >
                <Check size={14} aria-hidden="true" />
                {busy ? 'Confirming' : 'Confirm'}
              </button>
            ) : null}
            {order.status === 'PENDING' && order.settlement !== null ? (
              <span className="text-xs text-ink3">Retailer confirms</span>
            ) : null}
            <Link
              href={`/wholesaler/orders/${order.id}`}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-xs font-medium text-ink"
            >
              <Eye size={14} aria-hidden="true" />
              View
            </Link>
          </div>
        </div>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </article>
  );
}

function StatusPill({ status }: { status: OrderStatus }): React.ReactElement {
  const styles: Record<OrderStatus, string> = {
    PENDING: 'bg-amber-soft text-amber',
    CONFIRMED: 'bg-action-soft text-action',
    DISPATCHED: 'bg-teal-soft text-teal',
    DELIVERED: 'bg-canvas text-ink3',
    CANCELLED: 'bg-danger-soft text-danger',
  };
  const labels: Record<OrderStatus, string> = {
    PENDING: 'Pending',
    CONFIRMED: 'Confirmed',
    DISPATCHED: 'Dispatched',
    DELIVERED: 'Delivered',
    CANCELLED: 'Cancelled',
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}
