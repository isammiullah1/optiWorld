import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  PanResponder,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { OrderStatus, WholesalerOrderRow } from '@optiworld/shared';

import {
  loadWholesalerOrderInbox,
  updateWholesalerOrderStatus,
} from '../../services/wholesaler-orders';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';
import { RevealScrollView, RevealSection } from '../../utils/reveal-section';
import { nextFieldProps } from '../../utils/next-field';

const STAGES = ['PENDING', 'CONFIRMED', 'DISPATCHED', 'DELIVERED'] as const;

export function OrdersScreen({
  onOpen,
}: {
  onOpen: (orderId: string) => void;
}): React.ReactElement {
  const [filter, setFilter] = useState<OrderStatus | ''>('');
  const [query, setQuery] = useState('');
  const [orders, setOrders] = useState<WholesalerOrderRow[]>([]);
  const [pipeline, setPipeline] = useState({
    PENDING: 0,
    CONFIRMED: 0,
    DISPATCHED: 0,
    DELIVERED: 0,
  });
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    setRefreshing(true);
    try {
      const result = await loadWholesalerOrderInbox({
        status: filter || undefined,
        q: query.trim() || undefined,
      });
      setOrders(result.orders);
      setPipeline(result.pipeline);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Orders could not be loaded');
    } finally {
      setRefreshing(false);
    }
  }, [filter, query]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <RevealScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <Text style={styles.title}>Orders</Text>
      <View style={styles.pipeline}>
        {STAGES.map((stage) => (
          <Pressable
            key={stage}
            onPress={() => setFilter((current) => (current === stage ? '' : stage))}
            style={[styles.stage, filter === stage && styles.stageOn]}
          >
            <Text style={styles.stageLabel}>{stage[0] + stage.slice(1).toLowerCase()}</Text>
            <Text style={styles.stageCount}>{pipeline[stage]}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Order # or retailer"
        placeholderTextColor={colors.ink3}
        style={styles.input}
        {...nextFieldProps()}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {STAGES.map((stage) => {
        const rows = orders.filter((order) => order.status === stage);
        if (filter && filter !== stage) {
          return null;
        }
        return (
          <View key={stage} style={styles.column}>
            <Text style={styles.columnTitle}>
              {stage[0] + stage.slice(1).toLowerCase()} · {rows.length}
            </Text>
            {rows.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                open={openId === order.id}
                onToggle={() => setOpenId((current) => (current === order.id ? null : order.id))}
                onOpen={() => onOpen(order.id)}
                onStatus={() => {
                  const next =
                    order.status === 'CONFIRMED'
                      ? 'DISPATCHED'
                      : order.status === 'DISPATCHED'
                        ? 'DELIVERED'
                        : null;
                  if (!next) {
                    return;
                  }
                  const label = next === 'DISPATCHED' ? 'dispatched' : 'delivered';
                  Alert.alert(
                    `Mark as ${label}`,
                    'This updates the order and notifies the retailer on WhatsApp.',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: `Mark ${label}`,
                        onPress: () => {
                          void updateWholesalerOrderStatus(order.id, next)
                            .then((message) => {
                              Alert.alert('Order updated', message);
                              return refresh();
                            })
                            .catch((caught: unknown) =>
                              Alert.alert(
                                'Order',
                                caught instanceof Error ? caught.message : 'Could not update',
                              ),
                            );
                        },
                      },
                    ],
                  );
                }}
              />
            ))}
          </View>
        );
      })}
    </RevealScrollView>
  );
}

function OrderCard({
  order,
  open,
  onToggle,
  onOpen,
  onStatus,
}: {
  order: WholesalerOrderRow;
  open: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onStatus: () => void;
}): React.ReactElement {
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) =>
      Math.abs(gesture.dx) > 24 && Math.abs(gesture.dy) < 20,
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dx > 60) {
        onOpen();
      } else if (gesture.dx < -60) {
        onStatus();
      }
    },
  });
  return (
    <View {...pan.panHandlers} style={styles.card}>
      <Pressable onPress={onToggle} style={styles.cardBody}>
        <Text style={styles.name}>
          {order.hasUnread ? '● ' : ''}#{order.reference}
        </Text>
        <Text style={styles.meta}>{order.retailerName}</Text>
      </Pressable>
      <RevealSection open={open}>
        <View style={styles.detail}>
          <Text style={styles.meta}>{order.itemsSummary}</Text>
          <Text style={styles.meta}>
            {order.totalValue ? `₨ ${order.totalValue}` : 'On request'} ·{' '}
            {order.settlement === 'CASH'
              ? 'Cash'
              : order.settlement === 'CREDIT'
                ? 'Credit'
                : 'From retailer'}
          </Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={onOpen} style={styles.action}>
              <Text style={styles.link}>View</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onStatus} style={styles.action}>
              <Text style={styles.link}>Next stage</Text>
            </Pressable>
          </View>
        </View>
      </RevealSection>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, gap: 12 },
  title: { color: colors.ink, fontSize: 20, fontWeight: '600' },
  pipeline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stage: {
    minWidth: 72,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: glass.cardStrong,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  stageOn: { borderColor: colors.blue, backgroundColor: colors.blueSoft },
  stageLabel: { color: colors.ink3, fontSize: 13 },
  stageCount: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: glass.edge,
    borderRadius: glass.radiusInner,
    backgroundColor: glass.cardStrong,
    paddingHorizontal: 12,
    color: colors.ink,
  },
  card: {
    backgroundColor: glass.cardStrong,
    borderRadius: glass.radius,
    borderWidth: 1,
    borderColor: glass.edge,
  },
  column: { gap: 8 },
  columnTitle: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  detail: { borderTopColor: colors.line, borderTopWidth: 1, gap: 8, padding: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: 10,
    borderWidth: 1,
    flexGrow: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  cardBody: { padding: 12, minHeight: 44 },
  name: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  meta: { color: colors.ink2, fontSize: 14, marginTop: 4 },
  link: { color: colors.blue, fontSize: 13, marginTop: 8 },
  error: { color: colors.red, fontSize: 15 },
});
