'use client';

import {
  ShopLabOrderDetailSchema,
  ShopLabOrderListSchema,
  type ShopLabOrderDetail,
  type ShopLabOrderList,
  type ShopLabOrderStatus,
} from '@optiworld/shared';
import { ArrowRight, Inbox, Layers, Search, Send, Truck, type LucideIcon } from 'lucide-react';
import { z } from 'zod';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useEffect, useMemo, useState } from 'react';

import { isShopOwnerRole, shopApiPath, shopPagePath } from '@/lib/shop-scope';
import { labServiceLook } from '../laboratory/service-look';
import { formatRupee, formatShortDate } from './dashboard-format';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const STATUS_LABEL: Record<ShopLabOrderStatus, string> = {
  IN_LAB: 'In Lab',
  RECEIVED: 'Received',
  DELIVERED: 'Delivered',
};

const STAGES = ['IN_LAB', 'RECEIVED', 'DELIVERED'] as const;

const LOOK: Record<
  ShopLabOrderStatus,
  {
    idle: string;
    active: string;
    column: string;
    icon: LucideIcon;
    next: 'RECEIVED' | 'DELIVERED' | null;
  }
> = {
  IN_LAB: {
    idle: 'border border-amber bg-amber-soft text-amber',
    active: 'border border-amber bg-amber text-white',
    column: 'border-amber bg-amber-soft text-amber',
    icon: Send,
    next: 'RECEIVED',
  },
  RECEIVED: {
    idle: 'border border-action bg-action-soft text-action',
    active: 'border border-action bg-action text-white',
    column: 'border-action bg-action-soft text-action',
    icon: Inbox,
    next: 'DELIVERED',
  },
  DELIVERED: {
    idle: 'border border-teal bg-teal-soft text-teal',
    active: 'border border-teal bg-teal text-white',
    column: 'border-teal bg-teal-soft text-teal',
    icon: Truck,
    next: null,
  },
};

const ALL_LOOK = {
  idle: 'border border-ink3 bg-[color-mix(in_srgb,var(--ow-ink3)_22%,white)] text-ink2',
  active: 'border border-ink2 bg-ink2 text-white',
};

const SORTS = [
  { id: 'RECENT', label: 'Recent' },
  { id: 'CUSTOMER', label: 'Customer' },
  { id: 'INVOICE', label: 'Invoice' },
] as const;

type SortId = (typeof SORTS)[number]['id'];
type StatusFilter = ShopLabOrderStatus | 'ALL';
type OrderRow = ShopLabOrderList['orders'][number];

const inputClass =
  'h-9 w-full rounded-lg border border-line bg-white px-2 text-sm text-ink outline-none focus:border-action';

export function ShopLabOrders(): React.ReactElement {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const canEdit = isShopOwnerRole(session?.user.role);
  const [list, setList] = useState<ShopLabOrderList | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<{ from: string; to: string; sort: SortId }>({
    from: '',
    to: '',
    sort: 'RECENT',
  });
  const [applied, setApplied] = useState(draft);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ShopLabOrderDetail | null>(null);
  const [deliverId, setDeliverId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }
    setLoading(true);
    void loadList(token)
      .then((next) => {
        setList(next);
        setError(null);
      })
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : 'Orders in Lab could not be loaded.');
      })
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    if (!token || !openId) {
      setDetail(null);
      return;
    }
    void loadDetail(token, openId)
      .then((next) => {
        setDetail(next);
        setAmount(next.outstanding === '0.00' ? '' : next.outstanding);
      })
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : 'This order could not be loaded.');
      });
  }, [token, openId]);

  const visible = useMemo(
    () => filterOrders(list?.orders ?? [], status, query, applied),
    [list, status, query, applied],
  );

  async function reload(orderId: string | null): Promise<void> {
    if (!token) {
      return;
    }
    const next = await loadList(token);
    setList(next);
    if (orderId) {
      setDetail(await loadDetail(token, orderId));
    }
  }

  async function move(order: OrderRow): Promise<void> {
    const next = LOOK[order.status].next;
    if (!token || !next || next === 'DELIVERED') {
      return;
    }
    setBusyId(order.id);
    setError(null);
    try {
      await postStatus(token, order.id, { status: next });
      setOpenId(order.id);
      await reload(order.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The order could not be moved.');
    } finally {
      setBusyId(null);
    }
  }

  async function deliver(order: OrderRow): Promise<void> {
    if (!token) {
      return;
    }
    const due = order.outstanding !== '0.00';
    setBusyId(order.id);
    setError(null);
    try {
      await postStatus(token, order.id, {
        status: 'DELIVERED',
        ...(due && amount.trim().length > 0 ? { amountReceived: amount.trim() } : {}),
      });
      setDeliverId(null);
      setOpenId(order.id);
      await reload(order.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The order could not be delivered.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-xl font-semibold text-ink">Orders in Lab</h1>
        <p className="text-sm text-ink2">
          Bills this shop sent on. Move each order one step at a time. Credit to receive{' '}
          {list ? formatRupee(list.summary.creditDue) : '—'}.
        </p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Order status">
        <FilterChip
          active={status === 'ALL'}
          label="All"
          icon={Layers}
          tone={status === 'ALL' ? ALL_LOOK.active : ALL_LOOK.idle}
          onClick={() => setStatus('ALL')}
        />
        {STAGES.map((value) => (
          <FilterChip
            key={value}
            active={status === value}
            label={STATUS_LABEL[value]}
            icon={LOOK[value].icon}
            tone={status === value ? LOOK[value].active : LOOK[value].idle}
            onClick={() => setStatus(value)}
          />
        ))}
      </div>
      <form
        className="grid gap-3 rounded-xl border-2 border-action bg-action-soft p-4"
        onSubmit={(event) => {
          event.preventDefault();
          setApplied(draft);
        }}
      >
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid min-w-[240px] flex-1 gap-1 text-xs text-ink2">
            Search orders
            <span className="flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-3">
              <Search size={16} className="text-action" aria-hidden="true" />
              <input
                aria-label="Search orders"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Invoice number or customer"
                className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none"
              />
            </span>
          </label>
          <button
            type="submit"
            className="h-9 shrink-0 rounded-lg bg-action px-4 text-sm font-medium text-white"
          >
            Apply filters
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="grid gap-1 text-xs text-ink2">
            From
            <input
              aria-label="From"
              type="date"
              value={draft.from}
              onChange={(event) =>
                setDraft((current) => ({ ...current, from: event.target.value }))
              }
              className={inputClass}
            />
          </label>
          <label className="grid gap-1 text-xs text-ink2">
            To
            <input
              aria-label="To"
              type="date"
              value={draft.to}
              onChange={(event) => setDraft((current) => ({ ...current, to: event.target.value }))}
              className={inputClass}
            />
          </label>
          <label className="grid gap-1 text-xs text-ink2">
            Sort
            <select
              aria-label="Sort orders"
              value={draft.sort}
              onChange={(event) =>
                setDraft((current) => ({ ...current, sort: event.target.value as SortId }))
              }
              className={inputClass}
            >
              {SORTS.map((sort) => (
                <option key={sort.id} value={sort.id}>
                  {sort.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </form>
      {error ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {loading ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {STAGES.map((stage) => (
            <div
              key={stage}
              className="h-40 animate-pulse rounded-xl border border-line bg-white"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {STAGES.map((stage) => {
            const orders = visible.filter((order) => order.status === stage);
            const Icon = LOOK[stage].icon;
            const countNote =
              stage === 'DELIVERED' && list
                ? `${list.summary.deliveredToday} today`
                : stage === 'IN_LAB'
                  ? 'Sent, waiting'
                  : 'Back at the shop';
            return (
              <section
                key={stage}
                className={`min-w-0 overflow-hidden rounded-xl border-2 ${LOOK[stage].column}`}
              >
                <header className="flex items-center gap-2 px-3 py-2">
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <h2 className="text-sm font-medium">{STATUS_LABEL[stage]}</h2>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-ink">
                    {orders.length}
                  </span>
                  <span className="ml-auto text-xs">{countNote}</span>
                </header>
                <div className="grid min-h-24 gap-2 bg-white/70 p-2">
                  {orders.length === 0 ? (
                    <p className="px-1 py-3 text-xs text-ink3">No orders</p>
                  ) : (
                    orders.map((order) => (
                      <OrderCard
                        key={order.id}
                        order={order}
                        open={openId === order.id}
                        detail={openId === order.id ? detail : null}
                        delivering={deliverId === order.id}
                        amount={amount}
                        busy={busyId === order.id}
                        canEdit={canEdit}
                        onToggle={() => {
                          setDeliverId(null);
                          setOpenId((current) => (current === order.id ? null : order.id));
                        }}
                        onAmount={setAmount}
                        onAskDeliver={() => {
                          setOpenId(order.id);
                          setAmount(order.outstanding === '0.00' ? '' : order.outstanding);
                          setDeliverId(order.id);
                        }}
                        onMove={() => void move(order)}
                        onDeliver={() => void deliver(order)}
                        onCancelDeliver={() => setDeliverId(null)}
                      />
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ServiceMark({ name }: { name: string }): React.ReactElement {
  const look = labServiceLook(name);
  const Icon = look.icon;
  return (
    <span
      title={name}
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${look.tone}`}
    >
      <Icon size={12} aria-hidden="true" />
    </span>
  );
}

function OrderCard({
  order,
  open,
  detail,
  delivering,
  amount,
  busy,
  canEdit,
  onToggle,
  onAmount,
  onAskDeliver,
  onMove,
  onDeliver,
  onCancelDeliver,
}: {
  order: OrderRow;
  open: boolean;
  detail: ShopLabOrderDetail | null;
  delivering: boolean;
  amount: string;
  busy: boolean;
  canEdit: boolean;
  onToggle: () => void;
  onAmount: (value: string) => void;
  onAskDeliver: () => void;
  onMove: () => void;
  onDeliver: () => void;
  onCancelDeliver: () => void;
}): React.ReactElement {
  const next = LOOK[order.status].next;
  const moveLabel = next === 'RECEIVED' ? 'Move to Received' : 'Move to Delivered';
  return (
    <article className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="flex items-stretch">
        <button
          type="button"
          aria-expanded={open}
          aria-label={`#${order.invoiceNumber}, ${order.customerName}${
            order.services.length > 0 ? `, ${order.services.join(', ')}` : ''
          }`}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left hover:bg-canvas"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate font-mono text-sm font-semibold text-action">
              #{order.invoiceNumber}
            </span>
            <span className="block truncate text-sm text-ink">{order.customerName}</span>
            {order.services.length > 0 ? (
              <span className="mt-0.5 flex flex-wrap gap-0.5">
                {order.services.map((service) => (
                  <ServiceMark key={service} name={service} />
                ))}
              </span>
            ) : null}
          </span>
        </button>
        {next && !(next === 'DELIVERED' && delivering) ? (
          <div className="flex shrink-0 items-center pr-2">
            <button
              type="button"
              disabled={busy}
              aria-label={busy ? 'Saving' : moveLabel}
              title={moveLabel}
              onClick={next === 'RECEIVED' ? onMove : onAskDeliver}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-lg text-white disabled:opacity-60 ${
                next === 'RECEIVED' ? 'bg-action' : 'bg-teal'
              }`}
            >
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
      {open ? (
        <div className="grid gap-3 border-t border-line px-3 py-3">
          <div>
            <p className="truncate text-xs text-ink3">Sent {formatShortDate(order.sentAt)}</p>
            {order.outstanding !== '0.00' ? (
              <p className="truncate text-xs font-medium text-ink2">
                Due {formatRupee(order.outstanding)}
              </p>
            ) : null}
            {order.labExpense !== '0.00' ? (
              <p className="truncate text-xs font-semibold text-amber">
                Lab expense {formatRupee(order.labExpense)}
              </p>
            ) : null}
          </div>
          <OrderProgress status={order.status} />
          {delivering ? (
            <div className="grid gap-2 rounded-lg border border-amber-soft bg-amber-soft p-3">
              <p className="text-sm text-ink">
                #{order.invoiceNumber} is received. Adjust the credit, then mark it delivered.
              </p>
              {order.outstanding === '0.00' ? (
                <p className="text-sm text-ink2">This bill has no credit due.</p>
              ) : (
                <label className="grid gap-1 text-xs text-ink2">
                  Amount received now. Due {formatRupee(order.outstanding)}. Clear it to leave the
                  balance on credit.
                  <input
                    aria-label="Amount received now"
                    inputMode="decimal"
                    value={amount}
                    onChange={(event) => onAmount(event.target.value)}
                    className="h-11 rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-action"
                  />
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onCancelDeliver}
                  className="min-h-11 rounded-lg border border-line bg-white px-4 text-sm text-ink2"
                >
                  Keep received
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onDeliver}
                  className="min-h-11 rounded-lg bg-teal px-4 text-sm font-medium text-white disabled:opacity-60"
                >
                  {busy ? 'Saving…' : 'Mark delivered'}
                </button>
              </div>
            </div>
          ) : null}
          {detail && detail.id === order.id ? (
            <>
              {order.services.length > 0 ? (
                <div className="grid gap-1">
                  <p className="text-xs font-medium uppercase tracking-wide text-ink3">Services</p>
                  <ul className="flex flex-wrap gap-1">
                    {order.services.map((service) => (
                      <li
                        key={service}
                        className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line bg-white px-2 text-sm text-ink"
                      >
                        <ServiceMark name={service} />
                        {service}
                      </li>
                    ))}
                  </ul>
                  {order.labExpense !== '0.00' ? (
                    <p className="text-xs font-semibold text-amber">
                      Lab expense {formatRupee(order.labExpense)}. This is not part of the customer
                      bill.
                    </p>
                  ) : null}
                </div>
              ) : null}
              <div>
                <h3 className="text-xs font-medium uppercase text-ink3">Timeline</h3>
                <ol className="mt-2 grid gap-2">
                  {detail.timeline.map((event) => (
                    <li key={`${event.status}-${event.changedAt}`} className="text-sm text-ink">
                      <span className="font-medium">{STATUS_LABEL[event.status]}</span>
                      <span className="text-ink3"> · {formatShortDate(event.changedAt)}</span>
                      <span className="block text-ink2">{event.note}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="grid gap-2">
                {detail.items.map((item) => (
                  <div key={item.id} className="border-t border-line pt-2">
                    <p className="flex justify-between gap-3 text-sm text-ink">
                      <span>
                        {item.productName} × {item.quantity}
                      </span>
                      <span>{formatRupee(item.lineTotal)}</span>
                    </p>
                    {item.prescriptions.map((line) => (
                      <p key={line} className="truncate text-xs text-ink2" title={line}>
                        {line}
                      </p>
                    ))}
                  </div>
                ))}
                <p className="text-sm font-semibold text-ink">
                  Total {formatRupee(detail.total)}
                  <span className="ml-3 font-normal text-ink2">
                    Paid {formatRupee(detail.paid)} · Due {formatRupee(detail.outstanding)}
                  </span>
                </p>
              </div>
            </>
          ) : (
            <div className="h-16 animate-pulse rounded-lg bg-canvas" />
          )}
          {canEdit ? (
            <Link
              href={shopPagePath(`/retailer/billing/${order.invoiceId}`)}
              className="inline-flex min-h-11 w-fit items-center rounded-lg px-2 text-xs font-medium text-action"
            >
              Edit bill
            </Link>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function OrderProgress({ status }: { status: ShopLabOrderStatus }): React.ReactElement {
  const current = STAGES.indexOf(status);
  return (
    <ol className="grid grid-cols-3 gap-1">
      {STAGES.map((stage, index) => (
        <li key={stage} className="grid gap-1">
          <span className={`h-1.5 rounded-full ${index <= current ? 'bg-action' : 'bg-line'}`} />
          <span className={`text-xs ${index === current ? 'font-medium text-ink' : 'text-ink3'}`}>
            {STATUS_LABEL[stage]}
          </span>
        </li>
      ))}
    </ol>
  );
}

function FilterChip({
  active,
  label,
  icon: Icon,
  tone,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: LucideIcon;
  tone: string;
  onClick: () => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex min-h-12 items-center gap-2 rounded-full px-4 text-base font-medium ${tone}`}
    >
      <Icon size={16} aria-hidden="true" />
      {label}
    </button>
  );
}

function filterOrders(
  orders: readonly OrderRow[],
  status: StatusFilter,
  query: string,
  applied: { from: string; to: string; sort: SortId },
): OrderRow[] {
  const needle = query.trim().toLowerCase();
  const next = orders.filter((order) => {
    if (status !== 'ALL' && order.status !== status) {
      return false;
    }
    if (needle.length > 0) {
      const haystack = `${order.invoiceNumber} ${order.customerName}`.toLowerCase();
      if (!haystack.includes(needle)) {
        return false;
      }
    }
    const day = dayKey(order.sentAt);
    if (applied.from && day < applied.from) {
      return false;
    }
    if (applied.to && day > applied.to) {
      return false;
    }
    return true;
  });
  next.sort((left, right) => {
    if (applied.sort === 'CUSTOMER') {
      return left.customerName.localeCompare(right.customerName);
    }
    if (applied.sort === 'INVOICE') {
      return right.invoiceNumber - left.invoiceNumber;
    }
    return right.sentAt.localeCompare(left.sentAt);
  });
  return next;
}

function dayKey(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
}

async function loadList(token: string): Promise<ShopLabOrderList> {
  return read(token, '/api/v1/retailer/lab-orders', ShopLabOrderListSchema);
}

async function loadDetail(token: string, orderId: string): Promise<ShopLabOrderDetail> {
  return read(token, `/api/v1/retailer/lab-orders/${orderId}`, ShopLabOrderDetailSchema);
}

async function postStatus(
  token: string,
  orderId: string,
  body: { status: 'RECEIVED' | 'DELIVERED'; amountReceived?: string },
): Promise<ShopLabOrderDetail> {
  const response = await fetch(
    `${API_BASE}${shopApiPath(`/api/v1/retailer/lab-orders/${orderId}/status`)}`,
    {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  const payload: unknown = await response.json().catch(() => null);
  const parsed = z
    .object({ success: z.literal(true), data: ShopLabOrderDetailSchema })
    .safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new Error(readMessage(payload));
  }
  return parsed.data.data;
}

async function read<Schema extends z.ZodTypeAny>(
  token: string,
  path: string,
  schema: Schema,
): Promise<z.output<Schema>> {
  const response = await fetch(`${API_BASE}${shopApiPath(path)}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = z.object({ success: z.literal(true), data: schema }).safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new Error(readMessage(payload));
  }
  return parsed.data.data;
}

function readMessage(payload: unknown): string {
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const error = (payload as { error?: { message?: string } }).error;
    if (error?.message) {
      return error.message;
    }
  }
  return 'The request could not be completed.';
}
