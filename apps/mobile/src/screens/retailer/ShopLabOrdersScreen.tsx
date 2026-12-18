import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ShopLabOrderDetail, ShopLabOrderList, ShopLabOrderStatus } from '@optiworld/shared';

import { AppHeader } from '../../components/shared';
import {
  loadShopLabOrder,
  loadShopLabOrders,
  updateShopLabOrder,
} from '../../services/feature-api';
import { colors } from '../../theme/colors';

const STATUS_LABEL: Record<ShopLabOrderStatus, string> = {
  IN_LAB: 'In Lab',
  RECEIVED: 'Received',
  DELIVERED: 'Delivered',
};

const STAGES: readonly ShopLabOrderStatus[] = ['IN_LAB', 'RECEIVED', 'DELIVERED'];

const TONE: Record<ShopLabOrderStatus, { color: string; soft: string }> = {
  IN_LAB: { color: colors.amber, soft: colors.amberSoft },
  RECEIVED: { color: colors.blue, soft: colors.blueSoft },
  DELIVERED: { color: colors.teal, soft: colors.tealSoft },
};

type OrderRow = ShopLabOrderList['orders'][number];
type StatusFilter = ShopLabOrderStatus | 'ALL';

export function ShopLabOrdersScreen({
  canEdit,
  onBack,
  onEdit,
}: {
  canEdit: boolean;
  onBack: () => void;
  onEdit: (invoiceId: string) => void;
}): ReactElement {
  const [list, setList] = useState<ShopLabOrderList | null>(null);
  const [detail, setDetail] = useState<ShopLabOrderDetail | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deliverId, setDeliverId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');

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
      if (filter !== 'ALL' && order.status !== filter) {
        return false;
      }
      if (needle.length === 0) {
        return true;
      }
      return `${order.invoiceNumber} ${order.customerName}`.toLowerCase().includes(needle);
    });
  }, [filter, list, query]);

  async function move(order: OrderRow): Promise<void> {
    setBusyId(order.id);
    setError(null);
    try {
      await updateShopLabOrder(order.id, { status: 'RECEIVED' });
      setOpenId(order.id);
      await refresh(order.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The order could not be moved.');
    } finally {
      setBusyId(null);
    }
  }

  async function deliver(order: OrderRow): Promise<void> {
    const due = order.outstanding !== '0.00';
    setBusyId(order.id);
    setError(null);
    try {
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

  return (
    <View style={styles.screen}>
      <AppHeader title="Orders in Lab" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.body}>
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
        />
        <View style={styles.chips}>
          <Chip
            label="All"
            active={filter === 'ALL'}
            color={colors.ink2}
            soft={colors.white}
            onPress={() => setFilter('ALL')}
          />
          {STAGES.map((stage) => (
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
          const orders = visible.filter((order) => order.status === stage);
          const tone = TONE[stage];
          return (
            <View
              key={stage}
              style={[styles.column, { borderColor: tone.color, backgroundColor: tone.soft }]}
            >
              <View style={styles.columnHead}>
                <Text style={[styles.columnTitle, { color: tone.color }]}>
                  {STATUS_LABEL[stage]}
                </Text>
                <Text style={styles.count}>{orders.length}</Text>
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
                      {order.services.length > 0 ? (
                        <View style={styles.serviceRow}>
                          {order.services.map((service) => (
                            <ServiceMark key={service} name={service} />
                          ))}
                        </View>
                      ) : null}
                    </Pressable>
                    {order.status === 'IN_LAB' ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={busyId === order.id ? 'Saving' : 'Move to Received'}
                        disabled={busyId === order.id}
                        onPress={() => void move(order)}
                        style={styles.arrow}
                      >
                        <Text style={styles.arrowText}>→</Text>
                      </Pressable>
                    ) : null}
                    {order.status === 'RECEIVED' && deliverId !== order.id ? (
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
                  {openId === order.id ? (
                    <View style={styles.detail}>
                      <Text style={styles.meta}>Sent {stamp(order.sentAt)}</Text>
                      {order.outstanding !== '0.00' ? (
                        <Text style={styles.meta}>Due {rupee(order.outstanding)}</Text>
                      ) : null}
                      {order.labExpense !== '0.00' ? (
                        <Text style={styles.expense}>Lab expense {rupee(order.labExpense)}</Text>
                      ) : null}
                      <Progress status={order.status} />
                      {deliverId === order.id ? (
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
                      ) : null}
                      {detail && detail.id === order.id ? (
                        <>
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
                      {canEdit ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => onEdit(order.invoiceId)}
                          style={styles.secondary}
                        >
                          <Text style={styles.secondaryText}>Edit bill</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          );
        })}
      </ScrollView>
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
  const current = STAGES.indexOf(status);
  return (
    <View style={styles.progress}>
      {STAGES.map((stage, index) => (
        <View key={stage} style={styles.progressStep}>
          <View
            style={[styles.bar, { backgroundColor: index <= current ? colors.blue : colors.line }]}
          />
          <Text style={index === current ? styles.stepOn : styles.step}>{STATUS_LABEL[stage]}</Text>
        </View>
      ))}
    </View>
  );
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
  screen: { flex: 1, backgroundColor: colors.canvas },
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
  columnHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  columnTitle: { fontSize: 15, fontWeight: '600' },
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
});
