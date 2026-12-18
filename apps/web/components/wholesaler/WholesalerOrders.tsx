'use client';

import type {
  OrderStatus,
  WholesalerOrderRow,
  WholesalerRetailerConnection,
} from '@optiworld/shared';
import {
  ArrowRight,
  Ban,
  Check,
  Clock,
  Eye,
  PackageCheck,
  Plus,
  Search,
  Truck,
} from 'lucide-react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useCallback, useEffect, useState } from 'react';

import { formatRelativeTime, formatRupee } from '@/components/retailer/dashboard-format';
import { ShopMark } from '@/components/retailer/ShopMark';

import { NewWholesalerOrderDialog } from './NewWholesalerOrderDialog';
import {
  WHOLESALER_ORDERS_CHANGED,
  confirmWholesalerOrder,
  loadConnections,
  loadWholesalerOrders,
  updateWholesalerOrderStatus,
} from './wholesaler-api';

const NEXT_STATUS: Partial<Record<OrderStatus, 'CONFIRMED' | 'DISPATCHED' | 'DELIVERED'>> = {
  PENDING: 'CONFIRMED',
  CONFIRMED: 'DISPATCHED',
  DISPATCHED: 'DELIVERED',
};

const COLUMNS: ReadonlyArray<{
  status: 'PENDING' | 'CONFIRMED' | 'DISPATCHED' | 'DELIVERED';
  label: string;
  icon: typeof Clock;
  tone: string;
}> = [
  {
    status: 'PENDING',
    label: 'Pending',
    icon: Clock,
    tone: 'border-amber bg-amber-soft text-amber',
  },
  {
    status: 'CONFIRMED',
    label: 'Confirmed',
    icon: Check,
    tone: 'border-action bg-action-soft text-action',
  },
  {
    status: 'DISPATCHED',
    label: 'Dispatched',
    icon: Truck,
    tone: 'border-teal bg-teal-soft text-teal',
  },
  {
    status: 'DELIVERED',
    label: 'Delivered',
    icon: PackageCheck,
    tone: 'border-navy bg-[color-mix(in_srgb,var(--ow-navy)_8%,white)] text-navy',
  },
];

type MoveRequest = {
  order: WholesalerOrderRow;
  to: 'CONFIRMED' | 'DISPATCHED' | 'DELIVERED';
};

const STAGE_FILTERS = [
  'ALL',
  'PENDING',
  'CONFIRMED',
  'DISPATCHED',
  'DELIVERED',
  'CANCELLED',
] as const;
type StageFilter = (typeof STAGE_FILTERS)[number];

const MOVE_BUTTON: Record<'CONFIRMED' | 'DISPATCHED' | 'DELIVERED', string> = {
  CONFIRMED: 'border-action bg-action text-white',
  DISPATCHED: 'border-teal bg-teal text-white',
  DELIVERED: 'border-navy bg-navy text-white',
};

type WholesalerOrdersProps = {
  initialStatus?: string;
  initialCreate?: boolean;
};

function initialStage(value: string | undefined): StageFilter {
  if (
    value === 'PENDING' ||
    value === 'CONFIRMED' ||
    value === 'DISPATCHED' ||
    value === 'DELIVERED' ||
    value === 'CANCELLED'
  ) {
    return value;
  }
  return 'ALL';
}

function saleDay(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date(iso));
}

export function WholesalerOrders({
  initialStatus,
  initialCreate = false,
}: WholesalerOrdersProps): React.ReactElement {
  const { data: session, status } = useSession();
  const [retailerOrgId, setRetailerOrgId] = useState('');
  const [query, setQuery] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [stage, setStage] = useState<StageFilter>(initialStage(initialStatus));
  const [orders, setOrders] = useState<WholesalerOrderRow[]>([]);
  const [retailers, setRetailers] = useState<WholesalerRetailerConnection[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [move, setMove] = useState<MoveRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(initialCreate);
  const [openCardId, setOpenCardId] = useState<string | null>(null);

  const refresh = useCallback((): void => {
    const token = session?.accessToken;
    if (!token) {
      return;
    }
    setLoading(true);
    void Promise.all([
      loadWholesalerOrders(token, {
        retailerOrgId: retailerOrgId || undefined,
        q: query.trim() || undefined,
      }),
      loadConnections(token),
    ])
      .then(([result, connections]) => {
        setOrders(result.orders);
        setRetailers(connections.connected);
        setError('');
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : 'Could not load orders');
      })
      .finally(() => setLoading(false));
  }, [query, retailerOrgId, session?.accessToken]);

  useEffect(() => {
    if (status === 'loading') {
      return;
    }
    const handle = window.setTimeout(refresh, 200);
    return () => window.clearTimeout(handle);
  }, [refresh, status]);

  function askMove(order: WholesalerOrderRow): void {
    const next = NEXT_STATUS[order.status];
    if (!next) {
      setError('This order is finished.');
      return;
    }
    if (order.status === 'PENDING' && order.settlement !== null) {
      setError('The retailer confirms an order you opened.');
      return;
    }
    setError('');
    setMove({ order, to: next });
  }

  function dropOn(column: (typeof COLUMNS)[number]['status'], orderId: string): void {
    const order = orders.find((row) => row.id === orderId);
    if (!order) {
      return;
    }
    const next = NEXT_STATUS[order.status];
    if (!next || next !== column) {
      setError(
        next ? `Move this order to ${stageLabel(next)} next.` : 'This order cannot move further.',
      );
      return;
    }
    askMove(order);
  }

  async function applyMove(): Promise<void> {
    const token = session?.accessToken;
    if (!token || !move) {
      return;
    }
    setBusy(true);
    try {
      if (move.to === 'CONFIRMED') {
        await confirmWholesalerOrder(token, move.order.id);
        setNotice(`Order #${move.order.reference} is confirmed.`);
      } else {
        const message = await updateWholesalerOrderStatus(token, move.order.id, move.to);
        setNotice(message);
      }
      setMove(null);
      window.dispatchEvent(new Event(WHOLESALER_ORDERS_CHANGED));
      refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update this order');
      setMove(null);
    } finally {
      setBusy(false);
    }
  }

  const ranged = orders.filter((order) => {
    const day = saleDay(order.createdAt);
    if (from && day < from) {
      return false;
    }
    if (to && day > to) {
      return false;
    }
    return true;
  });
  const openOrders = ranged.filter((order) => order.status !== 'CANCELLED');
  const cancelled = ranged.filter((order) => order.status === 'CANCELLED');
  const visibleColumns =
    stage === 'ALL' ? COLUMNS : COLUMNS.filter((column) => column.status === stage);
  const showCancelled = stage === 'ALL' || stage === 'CANCELLED';

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink2">
          Drag an order into the next stage, or use the move button on the card.
        </p>
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-action px-4 text-sm font-semibold text-white"
          onClick={() => setCreating(true)}
        >
          <Plus size={16} aria-hidden="true" />
          New order
        </button>
      </div>
      <form
        className="grid gap-3 rounded-xl border-2 border-action bg-action-soft p-3 md:grid-cols-4"
        onSubmit={(event) => event.preventDefault()}
      >
        <label className="grid gap-1 text-xs text-ink2">
          Search
          <span className="flex h-11 items-center gap-2 rounded-lg border border-line bg-white px-3">
            <Search size={16} className="text-action" aria-hidden="true" />
            <input
              aria-label="Search orders"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Order number or retailer"
              className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none"
            />
          </span>
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          Retailer
          <select
            aria-label="Retailer"
            value={retailerOrgId}
            onChange={(event) => setRetailerOrgId(event.target.value)}
            className="h-11 rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-action"
          >
            <option value="">All retailers</option>
            {retailers.map((retailer) => (
              <option key={retailer.retailerOrgId} value={retailer.retailerOrgId}>
                {retailer.retailerName}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          From
          <input
            type="date"
            aria-label="From"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className="h-11 rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-action"
          />
        </label>
        <label className="grid gap-1 text-xs text-ink2">
          To
          <input
            type="date"
            aria-label="To"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className="h-11 rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-action"
          />
        </label>
        <div className="flex flex-wrap gap-2 md:col-span-4" role="group" aria-label="Order stage">
          {STAGE_FILTERS.map((value) => {
            const count =
              value === 'ALL'
                ? ranged.length
                : ranged.filter((order) => order.status === value).length;
            const selected = stage === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => setStage(value)}
                className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm font-medium ${
                  selected ? 'border-navy bg-white text-navy' : 'border-white bg-white/70 text-ink2'
                }`}
              >
                {value === 'ALL' ? 'All stages' : stageLabel(value)}
                <span
                  className={`rounded-full px-1.5 text-xs ${selected ? 'bg-action-soft text-action' : 'bg-white text-ink3'}`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </form>
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}
      {notice ? <p className="text-sm text-ink2">{notice}</p> : null}
      {loading && orders.length === 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((column) => (
            <div
              key={column.status}
              className="h-40 animate-pulse rounded-xl border border-line bg-white"
            />
          ))}
        </div>
      ) : visibleColumns.length === 0 ? null : (
        <div
          className={`grid grid-cols-1 gap-3 ${stage === 'ALL' ? 'sm:grid-cols-2 xl:grid-cols-4' : ''}`}
        >
          {visibleColumns.map((column) => {
            const rows = openOrders.filter((order) => order.status === column.status);
            const Icon = column.icon;
            const focused = initialStatus === column.status;
            return (
              <section
                key={column.status}
                className={`min-w-0 overflow-hidden rounded-xl border-2 ${column.tone} ${focused ? 'ring-2 ring-navy' : ''}`}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  dropOn(column.status, event.dataTransfer.getData('text/plain'));
                }}
              >
                <header className="flex items-center gap-2 px-3 py-2">
                  <Icon className="h-6 w-6 shrink-0" aria-hidden="true" />
                  <h2 className="text-lg font-bold">{column.label}</h2>
                  <span className="rounded-full bg-white px-2 py-0.5 text-sm font-semibold text-ink">
                    {rows.length}
                  </span>
                </header>
                <div
                  className={`grid min-h-24 content-start gap-2 bg-white/70 p-2 ${
                    stage === 'ALL' ? '' : 'sm:grid-cols-2 xl:grid-cols-3'
                  }`}
                >
                  {rows.length === 0 ? (
                    <p className="px-1 py-3 text-xs text-ink3">No orders</p>
                  ) : null}
                  {rows.map((order) => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      open={openCardId === order.id}
                      onToggle={() =>
                        setOpenCardId((current) => (current === order.id ? null : order.id))
                      }
                      onMove={() => askMove(order)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {showCancelled ? (
        <section className="overflow-hidden rounded-xl border-2 border-ink2 bg-canvas text-ink2">
          <header className="flex items-center gap-2 px-3 py-2">
            <Ban className="h-6 w-6 shrink-0" aria-hidden="true" />
            <h2 className="text-lg font-bold">Cancelled</h2>
            <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-ink">
              {cancelled.length}
            </span>
          </header>
          <div className="grid gap-2 bg-white/70 p-2 sm:grid-cols-2 xl:grid-cols-4">
            {cancelled.length === 0 ? (
              <p className="px-1 py-3 text-xs text-ink3">No cancelled orders</p>
            ) : null}
            {cancelled.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                open={openCardId === order.id}
                onToggle={() =>
                  setOpenCardId((current) => (current === order.id ? null : order.id))
                }
                onMove={() => askMove(order)}
              />
            ))}
          </div>
        </section>
      ) : null}
      {move ? (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-t-xl border border-action bg-action-soft p-2 sm:rounded-xl">
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-action">
                {stageLabel(move.to)}
              </p>
              <h2 className="mt-1 text-lg font-semibold text-navy">
                Move #{move.order.reference} to {stageLabel(move.to)}?
              </h2>
              <p className="mt-1 text-sm text-ink2">
                {move.to === 'CONFIRMED'
                  ? 'Confirming locks the order. The lines stay as they are.'
                  : 'This updates the order and sends a WhatsApp notification to the retailer.'}
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  className="min-h-11 rounded-lg border border-line px-3 text-sm text-ink2"
                  onClick={() => setMove(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="min-h-11 rounded-lg bg-action px-4 text-sm font-medium text-white disabled:opacity-60"
                  onClick={() => void applyMove()}
                >
                  {busy ? 'Updating' : `Move to ${stageLabel(move.to)}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {creating && session?.accessToken ? (
        <NewWholesalerOrderDialog
          token={session.accessToken}
          retailers={retailers}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            setNotice('Order opened for the retailer.');
            window.dispatchEvent(new Event(WHOLESALER_ORDERS_CHANGED));
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function OrderCard({
  order,
  open,
  onToggle,
  onMove,
}: {
  order: WholesalerOrderRow;
  open: boolean;
  onToggle: () => void;
  onMove: () => void;
}): React.ReactElement {
  const next = NEXT_STATUS[order.status];
  const retailerConfirms = order.status === 'PENDING' && order.settlement !== null;
  const canDrag = Boolean(next) && !retailerConfirms;
  const settlement =
    order.settlement === 'CASH'
      ? 'Cash'
      : order.settlement === 'CREDIT'
        ? 'Credit'
        : 'From retailer';
  return (
    <article className="overflow-hidden rounded-xl border border-line bg-white">
      <div
        draggable={canDrag}
        onDragStart={(event) => {
          if (!canDrag) {
            event.preventDefault();
            return;
          }
          event.dataTransfer.setData('text/plain', order.id);
          event.dataTransfer.effectAllowed = 'move';
        }}
        className={canDrag ? 'cursor-grab' : undefined}
      >
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex w-full items-center gap-2.5 px-2.5 py-2 text-left hover:bg-canvas"
        >
          <ShopMark name={order.retailerName} logoUrl={null} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-mono text-sm font-semibold text-action">
              #{order.reference}
            </span>
            <span className="block truncate text-sm text-ink">{order.retailerName}</span>
          </span>
        </button>
      </div>
      {open ? (
        <div className="grid gap-2 border-t border-line bg-white/70 px-2.5 py-2.5">
          <p className="truncate text-xs text-ink2">{order.itemsSummary}</p>
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-teal">
            <span>{order.totalValue ? formatRupee(order.totalValue) : 'On request'}</span>
            <span className="whitespace-nowrap rounded-full bg-white px-1.5 py-0.5 text-xs font-normal text-ink2">
              {settlement}
            </span>
            <span className="text-xs font-normal text-ink3">
              {formatRelativeTime(order.createdAt)}
            </span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Link
              href={`/wholesaler/orders/${order.id}`}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-2 text-sm font-medium text-ink"
            >
              <Eye size={15} aria-hidden="true" />
              View
            </Link>
            {retailerConfirms ? (
              <span className="inline-flex min-h-10 items-center justify-center rounded-lg border border-amber bg-amber-soft px-2 text-center text-xs font-medium text-amber">
                Retailer confirms
              </span>
            ) : next ? (
              <button
                type="button"
                onClick={onMove}
                className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border px-2 text-sm font-medium ${MOVE_BUTTON[next]}`}
              >
                {stageLabel(next)}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            ) : (
              <span className="inline-flex min-h-10 items-center justify-center text-xs text-ink3">
                {stageLabel(order.status)}
              </span>
            )}
          </div>
        </div>
      ) : null}
    </article>
  );
}

function stageLabel(status: OrderStatus): string {
  if (status === 'PENDING') {
    return 'Pending';
  }
  if (status === 'CONFIRMED') {
    return 'Confirmed';
  }
  if (status === 'DISPATCHED') {
    return 'Dispatched';
  }
  if (status === 'CANCELLED') {
    return 'Cancelled';
  }
  return 'Delivered';
}
