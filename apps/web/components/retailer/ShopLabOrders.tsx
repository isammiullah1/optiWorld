'use client';

import {
  SHOP_LAB_ORDER_NEXT_STATUS,
  SHOP_LAB_ORDER_PREV_STATUS,
  ShopLabOrderDetailSchema,
  ShopLabOrderListSchema,
  type ShopLabOrderDetail,
  type ShopLabOrderList,
  type ShopLabOrderStatus,
} from '@optiworld/shared';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardPlus,
  Inbox,
  Layers,
  Search,
  Send,
  Clock,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { z } from 'zod';
import { useSession } from 'next-auth/react';
import { useEffect, useMemo, useState } from 'react';

import { shopApiPath } from '@/lib/shop-scope';
import { PageHeading } from '@/components/PageHeading';
import { useCloseOnEscape } from '../laboratory/use-close-on-escape';
import { labServiceLook } from '../laboratory/service-look';
import { formatRupee, formatShortDate } from './dashboard-format';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const STATUS_LABEL: Record<ShopLabOrderStatus, string> = {
  NEW: 'New Order',
  IN_LAB: 'In Lab',
  RECEIVED: 'Received',
  COMPLETED: 'Completed',
  DELIVERED: 'Delivered',
};

const STAGES = ['NEW', 'IN_LAB', 'RECEIVED', 'DONE'] as const;
type StageId = (typeof STAGES)[number];

const STAGE_LABEL: Record<StageId, string> = {
  NEW: 'New Order',
  IN_LAB: 'In Lab',
  RECEIVED: 'Received',
  DONE: 'Delivered/Completed',
};

const FILTERS = ['NEW', 'IN_LAB', 'RECEIVED', 'COMPLETED', 'DELIVERED'] as const;

const LOOK: Record<
  ShopLabOrderStatus,
  {
    idle: string;
    active: string;
    column: string;
    icon: LucideIcon;
  }
> = {
  NEW: {
    idle: 'border border-amber bg-amber-soft text-amber',
    active: 'border border-amber bg-amber text-white',
    column: 'border-amber bg-amber-soft text-amber',
    icon: ClipboardPlus,
  },
  IN_LAB: {
    idle: 'border border-action bg-action-soft text-action',
    active: 'border border-action bg-action text-white',
    column: 'border-action bg-action-soft text-action',
    icon: Send,
  },
  RECEIVED: {
    idle: 'border border-action bg-action-soft text-action',
    active: 'border border-action bg-action text-white',
    column: 'border-action bg-action-soft text-action',
    icon: Inbox,
  },
  COMPLETED: {
    idle: 'border border-teal bg-teal-soft text-teal',
    active: 'border border-teal bg-teal text-white',
    column: 'border-teal bg-teal-soft text-teal',
    icon: CheckCircle2,
  },
  DELIVERED: {
    idle: 'border border-teal bg-teal-soft text-teal',
    active: 'border border-teal bg-teal text-white',
    column: 'border-teal bg-teal-soft text-teal',
    icon: Truck,
  },
};

const STAGE_LOOK: Record<StageId, (typeof LOOK)[ShopLabOrderStatus]> = {
  NEW: LOOK.NEW,
  IN_LAB: LOOK.IN_LAB,
  RECEIVED: LOOK.RECEIVED,
  DONE: LOOK.DELIVERED,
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
type StatusFilter = (typeof FILTERS)[number] | 'ALL';
type OrderRow = ShopLabOrderList['orders'][number];
type NotePrompt = { orderId: string; invoiceNumber: number; note: string };

const inputClass =
  'h-9 w-full rounded-lg border border-line bg-white px-2 text-sm text-ink outline-none focus:border-action';

export function ShopLabOrders(): React.ReactElement {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const canMove = Boolean(token);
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
  const [undoOrder, setUndoOrder] = useState<OrderRow | null>(null);
  const [amount, setAmount] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noteBusy, setNoteBusy] = useState(false);
  const [notePrompt, setNotePrompt] = useState<NotePrompt | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setLoading(false);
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
    const next = SHOP_LAB_ORDER_NEXT_STATUS[order.status];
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

  async function moveBack(order: OrderRow): Promise<void> {
    const previous = SHOP_LAB_ORDER_PREV_STATUS[order.status];
    if (!token || !previous) {
      return;
    }
    setBusyId(order.id);
    setError(null);
    try {
      await postStatus(token, order.id, { status: previous });
      setUndoOrder(null);
      setOpenId(order.id);
      await reload(order.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The order could not be moved back.');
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

  async function saveNote(): Promise<void> {
    if (!token || !notePrompt) {
      return;
    }
    setNoteBusy(true);
    setError(null);
    try {
      await patchNotes(token, notePrompt.orderId, notePrompt.note);
      setNotePrompt(null);
      await reload(notePrompt.orderId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The note could not be saved.');
    } finally {
      setNoteBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      <PageHeading
        icon={Clock}
        title="Orders in Lab"
        subtitle={
          <>
            Bills this shop sent on. Move each order one step at a time. Credit to receive{' '}
            {list ? formatRupee(list.summary.creditDue) : '—'}.
          </>
        }
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Order status">
        <FilterChip
          active={status === 'ALL'}
          label="All"
          icon={Layers}
          tone={status === 'ALL' ? ALL_LOOK.active : ALL_LOOK.idle}
          onClick={() => setStatus('ALL')}
        />
        {FILTERS.map((value) => (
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
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-4">
          {STAGES.map((stage) => (
            <div
              key={stage}
              className="h-40 animate-pulse rounded-xl border border-line bg-white"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-4">
          {STAGES.map((stage) => {
            const orders = visible.filter((order) => orderInStage(order.status, stage));
            const Icon = STAGE_LOOK[stage].icon;
            const countNote = stageNote(stage, list);
            return (
              <section
                key={stage}
                className={`min-w-0 overflow-hidden rounded-xl border-2 ${STAGE_LOOK[stage].column}`}
              >
                <header className="flex items-center gap-2 px-3 py-2">
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <h2 className="text-sm font-medium">{STAGE_LABEL[stage]}</h2>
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
                        canMove={canMove}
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
                        onAskMoveBack={() => setUndoOrder(order)}
                        onMove={() => void move(order)}
                        onDeliver={() => void deliver(order)}
                        onCancelDeliver={() => setDeliverId(null)}
                        onNote={() =>
                          setNotePrompt({
                            orderId: order.id,
                            invoiceNumber: order.invoiceNumber,
                            note: order.notes ?? '',
                          })
                        }
                      />
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {undoOrder ? (
        <MoveBackDialog
          order={undoOrder}
          busy={busyId === undoOrder.id}
          onCancel={() => setUndoOrder(null)}
          onConfirm={() => void moveBack(undoOrder)}
        />
      ) : null}
      {notePrompt ? (
        <NoteDialog
          prompt={notePrompt}
          busy={noteBusy}
          onChange={(note) => setNotePrompt({ ...notePrompt, note })}
          onClose={() => {
            if (!noteBusy) {
              setNotePrompt(null);
            }
          }}
          onConfirm={() => {
            void saveNote();
          }}
        />
      ) : null}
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
  canMove,
  onToggle,
  onAmount,
  onAskDeliver,
  onAskMoveBack,
  onMove,
  onDeliver,
  onCancelDeliver,
  onNote,
}: {
  order: OrderRow;
  open: boolean;
  detail: ShopLabOrderDetail | null;
  delivering: boolean;
  amount: string;
  busy: boolean;
  canMove: boolean;
  onToggle: () => void;
  onAmount: (value: string) => void;
  onAskDeliver: () => void;
  onAskMoveBack: () => void;
  onMove: () => void;
  onDeliver: () => void;
  onCancelDeliver: () => void;
  onNote: () => void;
}): React.ReactElement {
  const next = SHOP_LAB_ORDER_NEXT_STATUS[order.status];
  const previous = SHOP_LAB_ORDER_PREV_STATUS[order.status];
  const moveLabel =
    next === 'IN_LAB'
      ? 'Send to lab'
      : next === 'RECEIVED'
        ? 'Move to Received'
        : next === 'COMPLETED'
          ? 'Mark completed'
          : 'Move to Delivered';
  const backLabel = previous ? `Move back to ${statusBoardLabel(previous)}` : 'Move back';
  const showForward = canMove && next && !(next === 'DELIVERED' && delivering);
  const showBack = canMove && previous;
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
            {order.notes ? (
              <span className="block truncate text-xs text-ink2">Note: {order.notes}</span>
            ) : null}
            {order.services.length > 0 ? (
              <span className="mt-0.5 flex flex-wrap gap-0.5">
                {order.services.map((service) => (
                  <ServiceMark key={service} name={service} />
                ))}
              </span>
            ) : null}
          </span>
        </button>
        {showBack || showForward ? (
          <div className="flex shrink-0 items-center gap-1 pr-2">
            {showBack ? (
              <button
                type="button"
                disabled={busy}
                aria-label={backLabel}
                title={backLabel}
                onClick={onAskMoveBack}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-amber bg-amber-soft text-amber disabled:opacity-60"
              >
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
            ) : null}
            {showForward ? (
              <button
                type="button"
                disabled={busy}
                aria-label={busy ? 'Saving' : moveLabel}
                title={moveLabel}
                onClick={next === 'DELIVERED' ? onAskDeliver : onMove}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-lg text-white disabled:opacity-60 ${
                  next === 'DELIVERED' || next === 'COMPLETED' ? 'bg-teal' : 'bg-action'
                }`}
              >
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {open ? (
        <div className="grid gap-3 border-t border-line px-3 py-3">
          <div>
            <p className="truncate text-xs text-ink3">
              {order.status === 'NEW' ? 'Created' : 'Sent'} {formatShortDate(order.sentAt)}
            </p>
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
                #{order.invoiceNumber} is completed. Adjust the credit, then mark it delivered.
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
              {detail.notes ? (
                <div className="rounded-lg border-2 border-amber bg-amber-soft px-2 py-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-amber">Note</p>
                  <p className="whitespace-pre-wrap text-sm text-ink">{detail.notes}</p>
                </div>
              ) : null}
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
          <button
            type="button"
            className="inline-flex min-h-11 w-fit items-center rounded-lg border border-line bg-white px-3 text-xs font-semibold text-ink2"
            onClick={onNote}
          >
            {order.notes ? 'Edit note' : 'Add note'}
          </button>
        </div>
      ) : null}
    </article>
  );
}

function OrderProgress({ status }: { status: ShopLabOrderStatus }): React.ReactElement {
  const current = progressIndex(status);
  return (
    <ol className="grid grid-cols-4 gap-1">
      {STAGES.map((stage, index) => (
        <li key={stage} className="grid gap-1">
          <span className={`h-1.5 rounded-full ${index <= current ? 'bg-action' : 'bg-line'}`} />
          <span className={`text-xs ${index === current ? 'font-medium text-ink' : 'text-ink3'}`}>
            {STAGE_LABEL[stage]}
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
    if (status !== 'ALL' && !orderMatchesFilter(order.status, status)) {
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

async function patchNotes(token: string, orderId: string, notes: string): Promise<string | null> {
  const response = await fetch(
    `${API_BASE}${shopApiPath(`/api/v1/retailer/lab-orders/${orderId}/notes`)}`,
    {
      method: 'PATCH',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ notes }),
    },
  );
  const payload: unknown = await response.json().catch(() => null);
  const parsed = z
    .object({
      success: z.literal(true),
      data: z.object({ notes: z.string().nullable() }),
    })
    .safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new Error(readMessage(payload));
  }
  return parsed.data.data.notes;
}

async function postStatus(
  token: string,
  orderId: string,
  body: { status: ShopLabOrderStatus; amountReceived?: string },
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

function stageNote(stage: StageId, list: ShopLabOrderList | null): string {
  if (stage === 'NEW') {
    return 'Waiting to send';
  }
  if (stage === 'IN_LAB') {
    return 'Sent, waiting';
  }
  if (stage === 'RECEIVED') {
    return 'Back at the shop';
  }
  return list ? `${list.summary.deliveredToday} today` : 'Handed to customer';
}

function statusBoardLabel(status: ShopLabOrderStatus): string {
  if (status === 'COMPLETED' || status === 'DELIVERED') {
    return 'Delivered/Completed';
  }
  return STATUS_LABEL[status];
}

function MoveBackDialog({
  order,
  busy,
  onCancel,
  onConfirm,
}: {
  order: OrderRow;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}): React.ReactElement {
  const previous = SHOP_LAB_ORDER_PREV_STATUS[order.status];
  const fromLabel = statusBoardLabel(order.status);
  const toLabel = previous ? statusBoardLabel(previous) : 'the previous step';
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-3 sm:items-center"
      role="presentation"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-back-title"
        aria-describedby="move-back-copy"
        className="grid w-full max-w-md gap-3 rounded-xl border-2 border-amber bg-white p-4"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="move-back-title" className="text-lg font-semibold text-ink">
          Move this order back?
        </h2>
        <p id="move-back-copy" className="text-sm text-ink2">
          #{order.invoiceNumber} is marked {fromLabel}. Move it back to {toLabel}?
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-11 flex-1 rounded-lg border border-line bg-white px-4 text-sm text-ink2"
          >
            Keep {fromLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="min-h-11 flex-1 rounded-lg bg-amber px-4 text-sm font-medium text-white disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Move back'}
          </button>
        </div>
      </div>
    </div>
  );
}

function orderInStage(status: ShopLabOrderStatus, stage: StageId): boolean {
  if (stage === 'DONE') {
    return status === 'COMPLETED' || status === 'DELIVERED';
  }
  return status === stage;
}

function orderMatchesFilter(status: ShopLabOrderStatus, filter: StatusFilter): boolean {
  if (filter === 'ALL') {
    return true;
  }
  if (filter === 'COMPLETED') {
    return status === 'COMPLETED' || status === 'DELIVERED';
  }
  return status === filter;
}

function progressIndex(status: ShopLabOrderStatus): number {
  if (status === 'NEW') {
    return 0;
  }
  if (status === 'IN_LAB') {
    return 1;
  }
  if (status === 'RECEIVED') {
    return 2;
  }
  return 3;
}

function NoteDialog({
  prompt,
  busy,
  onChange,
  onClose,
  onConfirm,
}: {
  prompt: NotePrompt;
  busy: boolean;
  onChange: (note: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}): React.ReactElement {
  useCloseOnEscape(onClose, !busy);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 px-4 py-6 sm:items-center"
      role="presentation"
    >
      <button
        type="button"
        className="absolute inset-0"
        aria-label="Close note"
        onClick={onClose}
      />
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="shop-lab-note-title"
        className="relative grid w-full max-w-md gap-3 overflow-hidden rounded-xl border-2 border-navy bg-white"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm();
        }}
      >
        <div className="bg-navy px-4 py-3 text-white">
          <h2 id="shop-lab-note-title" className="text-lg font-semibold">
            Stage note
          </h2>
          <p className="mt-1 text-sm text-white/80">
            This note stays with #{prompt.invoiceNumber}.
          </p>
        </div>
        <label className="grid gap-1 px-4 text-xs text-ink2">
          Note for this step
          <textarea
            value={prompt.note}
            onChange={(event) => onChange(event.target.value)}
            rows={3}
            maxLength={500}
            className="rounded-lg border-2 border-navy bg-white px-3 py-2 text-sm text-ink outline-none focus:border-action"
          />
        </label>
        <div className="grid gap-2 px-4 pb-4 sm:grid-cols-2">
          <button
            type="button"
            disabled={busy}
            className="min-h-12 rounded-xl border-2 border-navy bg-white px-4 text-sm font-semibold text-navy"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-12 rounded-xl bg-action px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Save note'}
          </button>
        </div>
      </form>
    </div>
  );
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
