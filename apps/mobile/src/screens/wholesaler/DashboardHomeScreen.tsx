import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { WholesalerDashboard } from '@optiworld/shared';

import { EmptyState, ShopIdentity, SkeletonCard, StatusBadge } from '../../components/shared';
import { AppIcon } from '../../components/shared/AppIcon';
import { PastelWash } from '../../components/shared/PastelGlass';
import { loadWholesalerDashboard } from '../../services/mobile-directory';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';

type DashboardHomeScreenProps = {
  onOpenOrder: (orderId: string) => void;
  onNewOrder: () => void;
  onNewSale: () => void;
  onOpenPendingOrders: () => void;
  canOpenPendingOrders: boolean;
};

export function DashboardHomeScreen({
  onOpenOrder,
  onNewOrder,
  onNewSale,
  onOpenPendingOrders,
  canOpenPendingOrders,
}: DashboardHomeScreenProps): React.ReactElement {
  const [data, setData] = useState<WholesalerDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setData(await loadWholesalerDashboard());
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The dashboard could not be loaded');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!data && !error) {
    return (
      <PastelWash>
        <View style={styles.screen}>
          <SkeletonCard />
        </View>
      </PastelWash>
    );
  }

  return (
    <PastelWash>
      <ScrollView contentContainerStyle={styles.content} style={styles.screen}>
        <ShopIdentity glassLook />
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={onNewOrder}
            style={[styles.action, styles.orderAction]}
          >
            <AppIcon color={colors.white} name="orders" size={20} />
            <Text style={styles.actionText}>New order</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={onNewSale}
            style={[styles.action, styles.saleAction]}
          >
            <AppIcon color={colors.white} name="billing" size={20} />
            <Text style={styles.actionText}>New sale</Text>
          </Pressable>
        </View>
        {canOpenPendingOrders ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Pending orders"
            onPress={onOpenPendingOrders}
            style={styles.pendingOrders}
          >
            <View style={styles.pendingMark}>
              <AppIcon color={colors.amber} name="orders" size={20} />
            </View>
            <View style={styles.pendingCopy}>
              <Text style={styles.pendingTitle}>Pending orders</Text>
              <Text style={styles.pendingDetail}>Shop bills waiting to be handed over</Text>
            </View>
          </Pressable>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {data ? (
          <View style={styles.grid}>
            <Count
              label="Pending"
              tone={colors.amberSoft}
              mark={colors.amber}
              value={data.pipeline.PENDING}
              delta={data.pipelineDelta.PENDING}
            />
            <Count
              label="Confirmed"
              tone={colors.blueSoft}
              mark={colors.blue}
              value={data.pipeline.CONFIRMED}
              delta={data.pipelineDelta.CONFIRMED}
            />
            <Count
              label="Dispatched"
              tone={colors.tealSoft}
              mark={colors.teal}
              value={data.pipeline.DISPATCHED}
              delta={data.pipelineDelta.DISPATCHED}
            />
            <Count
              label="Delivered"
              tone={colors.tealSoft}
              mark={colors.navy}
              value={data.pipeline.DELIVERED}
              delta={data.pipelineDelta.DELIVERED}
            />
            <Count
              label="Retailers"
              tone={colors.blueSoft}
              mark={colors.blue}
              value={data.activeConnections}
            />
            <Count
              label="Catalog"
              tone={colors.canvas}
              mark={colors.navy}
              value={data.catalogProducts}
            />
            <Count
              label="Today"
              tone={colors.amberSoft}
              mark={colors.amber}
              value={data.ordersToday}
              delta={data.ordersTodayDelta}
            />
          </View>
        ) : null}
        {data && data.notices.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Notifications</Text>
            {data.notices.map((notice) => (
              <View key={notice.id} style={styles.card}>
                <Text style={styles.title}>{notice.title}</Text>
                <Text style={styles.detail}>{notice.body}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {data && data.stockNotes.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Stock</Text>
            {data.stockNotes.map((note) => (
              <View key={`${note.kind}-${note.id}`} style={styles.card}>
                <Text style={styles.title}>{note.productName}</Text>
                <Text style={styles.detail}>
                  {note.kind === 'LOW'
                    ? `${note.stockQty} left · threshold ${note.lowStockThreshold}`
                    : `Added · ${note.stockQty} in stock`}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {data && data.recentOrders.length === 0 ? (
          <EmptyState description="New retailer orders show up here." title="No recent orders" />
        ) : null}
        {data?.recentOrders.map((order) => (
          <Pressable
            key={order.id}
            accessibilityRole="button"
            onPress={() => onOpenOrder(order.id)}
            style={styles.card}
          >
            <View style={styles.row}>
              <Text style={styles.title}>#{order.reference}</Text>
              <StatusBadge status={order.status} />
            </View>
            <Text style={styles.detail}>
              {order.retailerName} · {order.itemCount} items
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </PastelWash>
  );
}

function Count({
  label,
  value,
  delta,
  tone,
  mark,
}: {
  label: string;
  value: number;
  delta?: number;
  tone: string;
  mark: string;
}): React.ReactElement {
  const change =
    delta === undefined || delta === 0 ? '' : delta > 0 ? ` ↑ ${delta}` : ` ↓ ${Math.abs(delta)}`;
  return (
    <View style={[styles.count, { borderLeftColor: mark }]}>
      <View style={[styles.countMark, { backgroundColor: tone }]}>
        <Text style={[styles.value, { color: mark }]}>{value}</Text>
      </View>
      <Text style={styles.label}>
        {label}
        {change}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: 'transparent', flex: 1 },
  content: { gap: 10, padding: 12, paddingBottom: 32 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: {
    alignItems: 'center',
    borderRadius: 18,
    flexDirection: 'row',
    flexGrow: 1,
    gap: 8,
    justifyContent: 'center',
    minHeight: 64,
    paddingHorizontal: 18,
  },
  orderAction: { backgroundColor: colors.amber },
  saleAction: { backgroundColor: colors.navy },
  actionText: { color: colors.white, fontSize: 18, fontWeight: '600' },
  pendingOrders: {
    alignItems: 'center',
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  pendingMark: {
    alignItems: 'center',
    backgroundColor: colors.amberSoft,
    borderRadius: 12,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  pendingCopy: { flex: 1, minWidth: 0 },
  pendingTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  pendingDetail: { color: glass.muted, fontSize: 13, marginTop: 2 },
  error: { color: colors.red, fontSize: 14 },
  section: { gap: 8 },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  count: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderLeftWidth: 4,
    borderRadius: glass.radius,
    borderWidth: 1,
    flexBasis: '46%',
    flexGrow: 1,
    maxWidth: '100%',
    minWidth: 0,
    overflow: 'hidden',
    padding: 12,
  },
  countMark: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  value: { color: colors.ink, fontSize: 24, fontWeight: '600' },
  label: { color: colors.ink2, fontSize: 13, marginTop: 4 },
  card: {
    backgroundColor: glass.card,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    padding: 12,
  },
  row: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  title: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  detail: { color: colors.ink2, fontSize: 14, marginTop: 4 },
});
