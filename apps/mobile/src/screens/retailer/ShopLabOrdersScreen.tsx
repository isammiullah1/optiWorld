import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  SHOP_LAB_ORDER_NEXT_STATUS,
  SHOP_LAB_ORDER_PREV_STATUS,
  type ShopLabOrderDetail,
  type ShopLabOrderList,
  type ShopLabOrderStatus,
} from '@optiworld/shared';

import { AppHeader } from '../../components/shared';
import {
  loadShopLabOrder,
  loadShopLabOrders,
  saveShopLabOrderNotes,
  updateShopLabOrder,
} from '../../services/feature-api';
import { colors } from '../../theme/colors';
import { RevealScrollView, RevealSection } from '../../utils/reveal-section';
import { nextFieldProps } from '../../utils/next-field';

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

const FILTERS: readonly ShopLabOrderStatus[] = [
  'NEW',
  'IN_LAB',
  'RECEIVED',
  'COMPLETED',
  'DELIVERED',
];

const TONE: Record<ShopLabOrderStatus, { color: string; soft: string }> = {
  NEW: { color: colors.amber, soft: colors.amberSoft },
  IN_LAB: { color: colors.blue, soft: colors.blueSoft },
  RECEIVED: { color: colors.blue, soft: colors.blueSoft },
  COMPLETED: { color: colors.teal, soft: colors.tealSoft },
  DELIVERED: { color: colors.teal, soft: colors.tealSoft },
};

const STAGE_TONE: Record<StageId, { color: string; soft: string }> = {
  NEW: TONE.NEW,
  IN_LAB: TONE.IN_LAB,
  RECEIVED: TONE.RECEIVED,
  DONE: TONE.DELIVERED,
};

type OrderRow = ShopLabOrderList['orders'][number];
type StatusFilter = ShopLabOrderStatus | 'ALL';

export function ShopLabOrdersScreen({ onBack }: { onBack: () => void }): ReactElement {
  const [list, setList] = useState<ShopLabOrderList | null>(null);
  const [detail, setDetail] = useState<ShopLabOrderDetail | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deliverId, setDeliverId] = useState<string | null>(null);
  const [undoOrder, setUndoOrder] = useState<OrderRow | null>(null);
  const [amount, setAmount] = useState('');
  const [noteOrder, setNoteOrder] = useState<OrderRow | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  const refresh = useCallback(async (orderId?: string): Promise<void> => {
    const next = await loadShopLabOrders();
    setList(next);
    if (orderId) {
      setDetail(await loadShopLabOrder(orderId));
    }
  }, []);

  useEffect(() => {
    void refresh().catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : 'Orders in Lab could not be loaded.');
    });
  }, [refresh]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (list?.orders ?? []).filter((order) => {
      if (filter !== 'ALL' && !orderMatchesFilter(order.status, filter)) {
        return false;
      }
      if (needle.length === 0) {
        return true;
      }
      return `${order.invoiceNumber} ${order.customerName}`.toLowerCase().includes(needle);
    });
  }, [filter, list, query]);

  async function move(order: OrderRow): Promise<void> {
    const next = SHOP_LAB_ORDER_NEXT_STATUS[order.status];
    if (!next || next === 'DELIVERED') {
      return;
    }
    setBusyId(order.id);
    setError(null);
    try {
      await updateShopLabOrder(order.id, { status: next });
      setOpenId(order.id);
      await refresh(order.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The order could not be moved.');
    } finally {
      setBusyId(null);
    }
  }

  async function moveBack(order: OrderRow): Promise<void> {
    const previous = SHOP_LAB_ORDER_PREV_STATUS[order.status];
    if (!previous) {
      return;
    }
    setBusyId(order.id);
    setError(null);
    try {
      await updateShopLabOrder(order.id, { status: previous });
      setUndoOrder(null);
      setOpenId(order.id);
      await refresh(order.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The order could not be moved back.');
    } finally {
      setBusyId(null);
    }
  }

  async function deliver(order: OrderRow): Promise<void> {
    const due = order.outstanding !== '0.00';
    setBusyId(order.id);
    setError(null);
    try {
      if (due && amount.trim().length > 0 && !/^\d{1,10}(\.\d{1,2})?$/.test(amount.trim())) {
        setError('Enter the amount received.');
        setBusyId(null);
        return;
      }
      await updateShopLabOrder(order.id, {
        status: 'DELIVERED',
        ...(due && amount.trim().length > 0 ? { amountReceived: amount.trim() } : {}),
      });
      setDeliverId(null);
      setOpenId(order.id);
      await refresh(order.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The order could not be delivered.');
    } finally {
      setBusyId(null);
    }
  }

  async function saveNote(): Promise<void> {
    if (!noteOrder) {
      return;
    }
    setNoteBusy(true);
    setError(null);
    try {
      await saveShopLabOrderNotes(noteOrder.id, noteDraft);
      const orderId = noteOrder.id;
      setNoteOrder(null);
      await refresh(orderId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The note could not be saved.');
    } finally {
      setNoteBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <AppHeader title="Orders in Lab" onBack={onBack} />
      <RevealScrollView contentContainerStyle={styles.body}>
        <Text style={styles.intro}>
          Move each order one step at a time. Credit to receive{' '}
          {list ? rupee(list.summary.creditDue) : '—'}.
        </Text>
        <TextInput
          accessibilityLabel="Search orders"
          value={query}
          onChangeText={setQuery}
          placeholder="Invoice number or customer"
          placeholderTextColor={colors.ink3}
          style={styles.search}
          {...nextFieldProps()}
        />
        <View style={styles.chips}>
          <Chip
            label="All"
            active={filter === 'ALL'}
            color={colors.ink2}
            soft={colors.white}
            onPress={() => setFilter('ALL')}
          />
          {FILTERS.map((stage) => (
            <Chip
              key={stage}
              label={STATUS_LABEL[stage]}
              active={filter === stage}
              color={TONE[stage].color}
              soft={TONE[stage].soft}
              onPress={() => setFilter(stage)}
            />
          ))}
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {STAGES.map((stage) => {
          const orders = visible.filter((order) => orderInStage(order.status, stage));
          const tone = STAGE_TONE[stage];
          return (
            <View
              key={stage}
              style={[styles.column, { borderColor: tone.color, backgroundColor: tone.soft }]}
            >
              <View style={styles.columnHead}>
                <Text style={[styles.columnTitle, { color: tone.color }]}>
                  {STAGE_LABEL[stage]}
                </Text>
                <Text style={styles.count}>{orders.length}</Text>
                <Text style={[styles.columnNote, { color: tone.color }]}>
                  {stageNote(stage, list)}
                </Text>
              </View>
              {orders.length === 0 ? <Text style={styles.empty}>No orders</Text> : null}
              {orders.map((order) => (
                <View key={order.id} style={styles.card}>
                  <View style={styles.cardRow}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setDeliverId(null);
                        setOpenId((current) => (current === order.id ? null : order.id));
                      }}
                      style={styles.cardHit}
                    >
                      <Text style={styles.ref}>#{order.invoiceNumber}</Text>
                      <Text style={styles.name}>{order.customerName}</Text>
                      {order.notes ? (
                        <Text style={styles.meta} numberOfLines={1}>
                          Note: {order.notes}
                        </Text>
                      ) : null}
                      {order.services.length > 0 ? (
                        <View style={styles.serviceRow}>
                          {order.services.map((service) => (
                            <ServiceMark key={service} name={service} />
                          ))}
                        </View>
                      ) : null}
                    </Pressable>
                    {SHOP_LAB_ORDER_PREV_STATUS[order.status] ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Move back to ${statusBoardLabel(SHOP_LAB_ORDER_PREV_STATUS[order.status] ?? 'NEW')}`}
                        disabled={busyId === order.id}
                        onPress={() => setUndoOrder(order)}
                        style={styles.arrowBack}
                      >
                        <Text style={styles.arrowBackText}>←</Text>
                      </Pressable>
                    ) : null}
                    {order.status === 'NEW' ||
                    order.status === 'IN_LAB' ||
                    order.status === 'RECEIVED' ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          busyId === order.id
                            ? 'Saving'
                            : order.status === 'NEW'
                              ? 'Send to lab'
                              : order.status === 'IN_LAB'
                                ? 'Move to Received'
                                : 'Mark completed'
                        }
                        disabled={busyId === order.id}
                        onPress={() => void move(order)}
                        style={[
                          styles.arrow,
                          order.status === 'RECEIVED' ? styles.arrowTeal : null,
                        ]}
                      >
                        <Text style={styles.arrowText}>→</Text>
                      </Pressable>
                    ) : null}
                    {order.status === 'COMPLETED' && deliverId !== order.id ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Move to Delivered"
                        onPress={() => {
                          setOpenId(order.id);
                          setAmount(order.outstanding === '0.00' ? '' : order.outstanding);
                          setDeliverId(order.id);
                        }}
                        style={[styles.arrow, styles.arrowTeal]}
                      >
                        <Text style={styles.arrowText}>→</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <RevealSection open={openId === order.id}>
                    <View style={styles.detail}>
                      <Text style={styles.meta}>
                        {order.status === 'NEW' ? 'Created' : 'Sent'} {stamp(order.sentAt)}
                      </Text>
                      {order.outstanding !== '0.00' ? (
                        <Text style={styles.meta}>Due {rupee(order.outstanding)}</Text>
                      ) : null}
                      {order.labExpense !== '0.00' ? (
                        <Text style={styles.expense}>Lab expense {rupee(order.labExpense)}</Text>
                      ) : null}
                      <Progress status={order.status} />
                      <RevealSection open={deliverId === order.id}>
                        <View style={styles.adjust}>
                          <Text style={styles.name}>
                            Adjust the credit, then mark it delivered.
                          </Text>
                          {order.outstanding === '0.00' ? (
                            <Text style={styles.meta}>This bill has no credit due.</Text>
                          ) : (
                            <TextInput
                              accessibilityLabel="Amount received now"
                              value={amount}
                              onChangeText={setAmount}
                              keyboardType="decimal-pad"
                              style={styles.input}
                              {...nextFieldProps()}
                            />
                          )}
                          <Pressable
                            accessibilityRole="button"
                            disabled={busyId === order.id}
                            onPress={() => void deliver(order)}
                            style={styles.moveTeal}
                          >
                            <Text style={styles.moveText}>
                              {busyId === order.id ? 'Saving…' : 'Mark delivered'}
                            </Text>
                          </Pressable>
                        </View>
                      </RevealSection>
                      {detail && detail.id === order.id ? (
                        <>
                          {detail.notes ? (
                            <View style={styles.noteBox}>
                              <Text style={styles.noteLabel}>Note</Text>
                              <Text style={styles.noteText}>{detail.notes}</Text>
                            </View>
                          ) : null}
                          {order.services.length > 0 ? (
                            <Text style={styles.meta}>
                              Services: {order.services.join(', ')}. Lab expense stays off the
                              customer bill.
                            </Text>
                          ) : null}
                          {detail.timeline.map((event) => (
                            <Text key={`${event.status}-${event.changedAt}`} style={styles.meta}>
                              {STATUS_LABEL[event.status]} · {event.note}
                            </Text>
                          ))}
                          {detail.items.map((item) => (
                            <Text key={item.id} style={styles.meta}>
                              {item.productName} × {item.quantity} · {rupee(item.lineTotal)}
                            </Text>
                          ))}
                          <Text style={styles.name}>
                            Total {rupee(detail.total)} · Due {rupee(detail.outstanding)}
                          </Text>
                        </>
                      ) : null}
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          setNoteDraft(order.notes ?? '');
                          setNoteOrder(order);
                        }}
                        style={styles.secondary}
                      >
                        <Text style={styles.secondaryText}>
                          {order.notes ? 'Edit note' : 'Add note'}
                        </Text>
                      </Pressable>
                    </View>
                  </RevealSection>
                </View>
              ))}
            </View>
          );
        })}
      </RevealScrollView>
      {noteOrder ? (
        <View style={styles.promptBackdrop}>
          <View accessibilityRole="alert" accessibilityLabel="Stage note" style={styles.notePrompt}>
            <Text style={styles.promptTitle}>Stage note</Text>
            <Text style={styles.promptCopy}>This note stays with #{noteOrder.invoiceNumber}.</Text>
            <TextInput
              accessibilityLabel="Note for this step"
              value={noteDraft}
              onChangeText={setNoteDraft}
              multiline
              maxLength={500}
              placeholder="Note for this step"
              placeholderTextColor={colors.ink3}
              style={styles.noteInput}
              {...nextFieldProps()}
            />
            <View style={styles.promptActions}>
              <Pressable
                accessibilityRole="button"
                disabled={noteBusy}
                onPress={() => setNoteOrder(null)}
                style={styles.promptCancel}
              >
                <Text style={styles.promptCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={noteBusy}
                onPress={() => void saveNote()}
                style={styles.noteSave}
              >
                <Text style={styles.promptConfirmText}>{noteBusy ? 'Saving…' : 'Save note'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
      {undoOrder ? (
        <View style={styles.promptBackdrop}>
          <View
            accessibilityRole="alert"
            accessibilityLabel="Move this order back?"
            style={styles.prompt}
          >
            <Text style={styles.promptTitle}>Move this order back?</Text>
            <Text style={styles.promptCopy}>
              #{undoOrder.invoiceNumber} is marked {statusBoardLabel(undoOrder.status)}. Move it
              back to {statusBoardLabel(SHOP_LAB_ORDER_PREV_STATUS[undoOrder.status] ?? 'NEW')}?
            </Text>
            <View style={styles.promptActions}>
              <Pressable
                accessibilityRole="button"
                disabled={busyId === undoOrder.id}
                onPress={() => setUndoOrder(null)}
                style={styles.promptCancel}
              >
                <Text style={styles.promptCancelText}>
                  Keep {statusBoardLabel(undoOrder.status)}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busyId === undoOrder.id}
                onPress={() => void moveBack(undoOrder)}
                style={styles.promptConfirm}
              >
                <Text style={styles.promptConfirmText}>
                  {busyId === undoOrder.id ? 'Saving…' : 'Move back'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Chip({
  label,
  active,
  color,
  soft,
  onPress,
}: {
  label: string;
  active: boolean;
  color: string;
  soft: string;
  onPress: () => void;
}): ReactElement {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.chip, { borderColor: color, backgroundColor: active ? color : soft }]}
    >
      <Text style={{ color: active ? colors.white : color, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function Progress({ status }: { status: ShopLabOrderStatus }): ReactElement {
  const current = progressIndex(status);
  return (
    <View style={styles.progress}>
      {STAGES.map((stage, index) => (
        <View key={stage} style={styles.progressStep}>
          <View
            style={[styles.bar, { backgroundColor: index <= current ? colors.blue : colors.line }]}
          />
          <Text style={index === current ? styles.stepOn : styles.step}>{STAGE_LABEL[stage]}</Text>
        </View>
      ))}
    </View>
  );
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

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function ServiceMark({ name }: { name: string }): ReactElement {
  const tone = serviceTone(name);
  return (
    <View
      accessibilityLabel={name}
      style={[styles.serviceMark, { borderColor: tone.color, backgroundColor: tone.soft }]}
    >
      <Text style={[styles.serviceMarkText, { color: tone.color }]}>{serviceAbbrev(name)}</Text>
    </View>
  );
}

function serviceAbbrev(name: string): string {
  return name.trim().slice(0, 1).toUpperCase();
}

function serviceTone(name: string): { color: string; soft: string } {
  const value = name.toLowerCase();
  if (value.includes('cut')) {
    return { color: colors.blue, soft: colors.blueSoft };
  }
  if (value.includes('edg')) {
    return { color: '#2c6b45', soft: '#e3f2e8' };
  }
  if (value.includes('drill')) {
    return { color: colors.navy, soft: '#d9e4ec' };
  }
  if (value.includes('tint') || value.includes('photo')) {
    return { color: colors.amber, soft: colors.amberSoft };
  }
  if (value.includes('coat')) {
    return { color: '#5a4336', soft: '#f6efe8' };
  }
  if (value.includes('mount')) {
    return { color: colors.red, soft: colors.redSoft };
  }
  if (value.includes('fit') || value.includes('lens') || value.includes('vision')) {
    return { color: colors.teal, soft: colors.tealSoft };
  }
  return { color: colors.ink2, soft: colors.canvas };
}

function stamp(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    day: 'numeric',
    month: 'short',
  }).format(new Date(value));
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  body: { padding: 12, gap: 12, paddingBottom: 32 },
  intro: { color: colors.ink2, fontSize: 14 },
  search: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    color: colors.ink,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { color: colors.red, backgroundColor: colors.redSoft, padding: 10, borderRadius: 8 },
  column: { borderWidth: 2, borderRadius: 12, padding: 8, gap: 8 },
  columnHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
  },
  columnTitle: { fontSize: 15, fontWeight: '600' },
  columnNote: { marginLeft: 'auto', fontSize: 12 },
  count: {
    backgroundColor: colors.white,
    color: colors.ink,
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 8,
    fontWeight: '600',
  },
  empty: { color: colors.ink3, fontSize: 13, padding: 8 },
  card: {
    backgroundColor: colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  cardHit: { flex: 1, paddingHorizontal: 12, paddingVertical: 8, minHeight: 44 },
  arrow: {
    width: 44,
    height: 44,
    marginRight: 8,
    borderRadius: 8,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowBack: {
    width: 44,
    height: 44,
    marginRight: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.amber,
    backgroundColor: colors.amberSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowBackText: { color: colors.amber, fontSize: 18, fontWeight: '700' },
  arrowTeal: { backgroundColor: colors.teal },
  arrowText: { color: colors.white, fontSize: 18, fontWeight: '700' },
  ref: { color: colors.blue, fontSize: 15, fontWeight: '700' },
  name: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  serviceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  serviceMark: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceMarkText: { fontSize: 11, fontWeight: '700' },
  expense: { color: colors.amber, fontSize: 12, fontWeight: '600', marginTop: 4 },
  meta: { color: colors.ink2, fontSize: 13, marginTop: 2 },
  progress: { flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingBottom: 12 },
  progressStep: { flex: 1, gap: 4 },
  bar: { height: 6, borderRadius: 99 },
  step: { color: colors.ink3, fontSize: 11 },
  stepOn: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  detail: { gap: 8, borderTopWidth: 1, borderTopColor: colors.line, padding: 12 },
  cardAction: { marginHorizontal: 12, marginBottom: 12 },
  move: {
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: colors.blue,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moveTeal: {
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: colors.teal,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moveText: { color: colors.white, fontWeight: '700' },
  secondary: {
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { color: colors.ink2, fontWeight: '600' },
  noteBox: {
    borderWidth: 2,
    borderColor: colors.amber,
    backgroundColor: colors.amberSoft,
    borderRadius: 8,
    padding: 8,
    gap: 4,
  },
  noteLabel: { color: colors.amber, fontSize: 11, fontWeight: '600', textTransform: 'uppercase' },
  noteText: { color: colors.ink, fontSize: 14 },
  noteInput: {
    minHeight: 88,
    borderWidth: 2,
    borderColor: colors.navy,
    borderRadius: 8,
    padding: 12,
    color: colors.ink,
    backgroundColor: colors.white,
    textAlignVertical: 'top',
  },
  notePrompt: {
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderRadius: 12,
    borderWidth: 2,
    gap: 12,
    padding: 16,
  },
  noteSave: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 8,
    flexGrow: 1,
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 120,
    paddingHorizontal: 12,
  },
  adjust: { gap: 8, backgroundColor: colors.amberSoft, borderRadius: 8, padding: 10 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.white,
    color: colors.ink,
  },
  promptBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(26, 30, 46, 0.4)',
    justifyContent: 'center',
    padding: 16,
    zIndex: 20,
  },
  prompt: {
    backgroundColor: colors.white,
    borderColor: colors.amber,
    borderRadius: 12,
    borderWidth: 2,
    gap: 12,
    padding: 16,
  },
  promptTitle: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  promptCopy: { color: colors.ink2, fontSize: 14 },
  promptActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  promptCancel: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    flexGrow: 1,
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 120,
    paddingHorizontal: 12,
  },
  promptCancelText: { color: colors.ink2, fontWeight: '600' },
  promptConfirm: {
    alignItems: 'center',
    backgroundColor: colors.amber,
    borderRadius: 8,
    flexGrow: 1,
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 120,
    paddingHorizontal: 12,
  },
  promptConfirmText: { color: colors.white, fontWeight: '700' },
});
