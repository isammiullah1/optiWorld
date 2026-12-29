import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { DashboardStats, RetailerAlert, RetailerInvoiceRow } from '@optiworld/shared';
import { format, formatDistanceToNow } from 'date-fns';

import { ShopIdentity } from '../../components/shared';
import { AppIcon, type AppIconName } from '../../components/shared/AppIcon';
import { retailerAlertCategoryLook } from '../shared/alert-category-look';
import { PastelWash } from '../../components/shared/PastelGlass';
import { loadMobileDashboard } from '../../services/retailer-dashboard';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';

export type DashboardTarget =
  | 'new-invoice'
  | 'customers'
  | 'inventory'
  | 'alerts'
  | 'reports'
  | 'khaata'
  | 'deliveries'
  | 'ledger'
  | 'sales'
  | 'pending-orders'
  | { invoiceId: string };

type DashboardScreenProps = {
  userName: string;
  isOwner: boolean;
  canOpenDeliveries: boolean;
  canOpenPendingOrders: boolean;
  onOpen: (target: DashboardTarget) => void;
};

export function DashboardScreen({
  userName,
  isOwner,
  canOpenDeliveries,
  canOpenPendingOrders,
  onOpen,
}: DashboardScreenProps): React.ReactElement {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [invoices, setInvoices] = useState<RetailerInvoiceRow[]>([]);
  const [alerts, setAlerts] = useState<RetailerAlert[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const shortcuts = PHONE_SHORTCUTS.filter((item) => {
    if (item.target === 'ledger' || item.target === 'khaata') {
      return isOwner;
    }
    if (item.target === 'deliveries') {
      return canOpenDeliveries;
    }
    return true;
  });
  const phoneShortcutTones = shortcutToneIndexes(shortcuts.length, [1, 2]);

  const load = useCallback(async (): Promise<void> => {
    const next = await loadMobileDashboard();
    setStats(next.stats);
    setInvoices(next.invoices);
    setAlerts(next.alerts);
    setUnread(next.unreadAlertCount);
    setError(null);
  }, []);

  useEffect(() => {
    void load().catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : 'The dashboard could not be loaded.');
    });
  }, [load]);

  return (
    <PastelWash>
      <SafeAreaView style={styles.safe}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.navy}
              onRefresh={() => {
                setRefreshing(true);
                void load()
                  .catch((reason: unknown) => {
                    setError(
                      reason instanceof Error
                        ? reason.message
                        : 'The dashboard could not be loaded.',
                    );
                  })
                  .finally(() => setRefreshing(false));
              }}
            />
          }
        >
          {error ? (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <ShopIdentity glassLook />
          <View style={styles.hero}>
            <View pointerEvents="none" style={styles.heroSheen} />
            <Text style={styles.greeting}>
              {greeting(new Date())}, {firstName(userName)}
            </Text>
            <View style={styles.heroRow}>
              <HeroStat label="Today's sales" value={stats ? formatMoney(stats.todaySales) : '—'} />
              <HeroStat
                label="Outstanding"
                value={stats ? formatMoney(stats.outstandingDues) : '—'}
              />
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            style={styles.primary}
            onPress={() => onOpen('new-invoice')}
          >
            <AppIcon color={colors.white} name="billing" size={20} />
            <Text style={styles.primaryText}>New bill</Text>
          </Pressable>
          {canOpenPendingOrders ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Pending orders"
              style={styles.pendingOrders}
              onPress={() => onOpen('pending-orders')}
            >
              <View style={styles.pendingMark}>
                <AppIcon color={colors.amber} name="orders" size={20} />
              </View>
              <View style={styles.pendingCopy}>
                <Text style={styles.pendingTitle}>Pending orders</Text>
                <Text style={styles.pendingDetail}>Bills waiting to be handed over</Text>
              </View>
            </Pressable>
          ) : null}
          <View style={styles.shortcutSection}>
            <DashboardSectionHeading icon="more" title="Shortcuts" inset />
            <View style={styles.grid}>
              {shortcuts.map((item, index) => (
                <QuickAction
                  key={item.label}
                  icon={item.icon}
                  label={item.label}
                  tone={phoneShortcutTones[index] ?? 0}
                  badge={item.target === 'alerts' ? unread : 0}
                  onPress={() => onOpen(item.target)}
                />
              ))}
            </View>
          </View>
          <View style={styles.alertSection}>
            <DashboardSectionHeading icon="alerts" title="Recent alerts" />
            {alerts.length === 0 ? <Text style={styles.muted}>No unread alerts.</Text> : null}
            {alerts.map((alert) => {
              const look = retailerAlertCategoryLook(alert.type);
              return (
                <View
                  key={alert.id}
                  style={[
                    styles.card,
                    styles.alertCard,
                    { borderLeftColor: look.edge, borderLeftWidth: 4 },
                  ]}
                >
                  <View style={styles.alertRow}>
                    <View style={[styles.alertIcon, { backgroundColor: look.fill }]}>
                      <AppIcon color={look.edge} name={look.icon} size={18} />
                    </View>
                    <View style={styles.alertCopy}>
                      <Text style={styles.body}>{alert.title}</Text>
                      <Text style={styles.muted}>
                        {formatDistanceToNow(new Date(alert.createdAt), { addSuffix: true })}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
          <View style={styles.invoiceSection}>
            <DashboardSectionHeading icon="billing" title="Recent invoices" />
            {invoices.length === 0 ? <Text style={styles.muted}>No invoices yet.</Text> : null}
            {invoices.map((invoice) => {
              const look = invoiceCategoryLook(invoice);
              return (
                <Pressable
                  key={invoice.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${look.label} invoice ${invoice.invoiceNumber}, ${invoice.customerName}`}
                  style={[
                    styles.card,
                    styles.invoiceRow,
                    {
                      borderLeftColor: look.edge,
                      borderLeftWidth: 4,
                    },
                  ]}
                  onPress={() => onOpen({ invoiceId: invoice.id })}
                >
                  <View style={styles.invoiceLead}>
                    <View style={[styles.invoiceIcon, { backgroundColor: look.fill }]}>
                      <AppIcon color={look.edge} name={look.icon} size={18} />
                    </View>
                    <View style={styles.alertCopy}>
                      <Text style={styles.body} numberOfLines={1}>
                        {invoice.customerName}
                      </Text>
                      <Text style={styles.muted} numberOfLines={1}>
                        #{invoice.invoiceNumber} ·{' '}
                        {format(new Date(invoice.issuedAt), 'd MMM yyyy')}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.invoiceAmount}>{formatMoney(invoice.amount)}</Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </SafeAreaView>
    </PastelWash>
  );
}

function DashboardSectionHeading({
  icon,
  title,
  inset = false,
}: {
  icon: AppIconName;
  title: string;
  inset?: boolean;
}): React.ReactElement {
  return (
    <View
      accessibilityRole="header"
      style={[styles.sectionHeading, inset ? styles.sectionHeadingInset : null]}
    >
      <AppIcon color={colors.ink} name={icon} size={18} />
      <Text style={styles.sectionHeadingText}>{title}</Text>
    </View>
  );
}

function HeroStat({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <View style={styles.heroStat}>
      <Text style={styles.heroLabel}>{label}</Text>
      <Text style={styles.heroValue}>{value}</Text>
    </View>
  );
}

const PHONE_SHORTCUTS: readonly {
  icon: AppIconName;
  label: string;
  target: Exclude<DashboardTarget, { invoiceId: string }>;
}[] = [
  { icon: 'customers', label: 'Customers', target: 'customers' },
  { icon: 'sales', label: 'Sales', target: 'sales' },
  { icon: 'inventory', label: 'Inventory', target: 'inventory' },
  { icon: 'ledger', label: 'Ledger', target: 'ledger' },
  { icon: 'alerts', label: 'Alerts', target: 'alerts' },
  { icon: 'reports', label: 'Reports', target: 'reports' },
  { icon: 'ledger', label: 'Khaata', target: 'khaata' },
  { icon: 'deliveries', label: 'Deliveries', target: 'deliveries' },
];

function shortcutToneIndexes(count: number, columnSets: readonly number[]): number[] {
  const neighbors = Array.from({ length: count }, () => new Set<number>());
  for (const columns of columnSets) {
    for (let index = 0; index < count; index += 1) {
      const column = index % columns;
      if (column + 1 < columns && index + 1 < count) {
        neighbors[index]?.add(index + 1);
        neighbors[index + 1]?.add(index);
      }
      if (index + columns < count) {
        neighbors[index]?.add(index + columns);
        neighbors[index + columns]?.add(index);
      }
    }
  }
  const assigned = Array.from({ length: count }, () => -1);
  for (let index = 0; index < count; index += 1) {
    const used = new Set(
      [...(neighbors[index] ?? [])]
        .map((neighbor) => assigned[neighbor] ?? -1)
        .filter((tone) => tone >= 0),
    );
    let tone = 0;
    while (used.has(tone)) {
      tone += 1;
    }
    assigned[index] = tone;
  }
  return assigned;
}

const SHORTCUT_TONES = [
  { fill: colors.blueSoft, edge: colors.blue },
  { fill: colors.amberSoft, edge: colors.amber },
  { fill: colors.workSoft, edge: colors.work },
  { fill: colors.sentSoft, edge: colors.sent },
] as const;

function QuickAction({
  icon,
  label,
  tone,
  badge = 0,
  onPress,
}: {
  icon: AppIconName;
  label: string;
  tone: number;
  badge?: number;
  onPress: () => void;
}): React.ReactElement {
  const look = SHORTCUT_TONES[tone % SHORTCUT_TONES.length] ?? SHORTCUT_TONES[0];
  const wash = look.fill;
  const ink = look.edge;
  return (
    <Pressable
      accessibilityRole="button"
      style={[styles.action, { borderColor: glass.edge }]}
      onPress={onPress}
    >
      <View style={[styles.actionMark, { backgroundColor: wash }]}>
        <AppIcon color={ink} name={icon} size={20} />
      </View>
      <Text style={styles.body} numberOfLines={2}>
        {label}
      </Text>
      {badge > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 99 ? '99+' : String(badge)}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function formatMoney(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) {
    return 'Good morning';
  }
  if (hour < 17) {
    return 'Good afternoon';
  }
  return 'Good evening';
}

function firstName(name: string): string {
  const [first] = name.trim().split(/\s+/);
  return first && first.length > 0 ? first : 'there';
}

const INVOICE_CATEGORY_LOOK: Record<
  'PAID' | 'CREDIT' | 'CANCELLED',
  { fill: string; edge: string; icon: AppIconName; label: string }
> = {
  PAID: { fill: colors.tealSoft, edge: colors.teal, icon: 'sales', label: 'Paid' },
  CREDIT: { fill: colors.blueSoft, edge: colors.blue, icon: 'ledger', label: 'Credit' },
  CANCELLED: { fill: colors.redSoft, edge: colors.red, icon: 'alerts', label: 'Cancelled' },
};

function invoiceCategory(invoice: RetailerInvoiceRow): 'PAID' | 'CREDIT' | 'CANCELLED' {
  if (invoice.cancelled) {
    return 'CANCELLED';
  }
  return invoice.status;
}

function invoiceCategoryLook(invoice: RetailerInvoiceRow): {
  fill: string;
  edge: string;
  icon: AppIconName;
  label: string;
} {
  return INVOICE_CATEGORY_LOOK[invoiceCategory(invoice)];
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, gap: 14 },
  hero: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 16,
  },
  heroSheen: {
    backgroundColor: glass.sheen,
    height: '48%',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  greeting: { color: glass.muted, fontSize: 16 },
  heroRow: { flexDirection: 'row', marginTop: 12 },
  heroStat: { flex: 1 },
  heroLabel: { color: glass.muted, fontSize: 13, textTransform: 'uppercase' },
  heroValue: { color: colors.ink, fontSize: 24, fontWeight: '600', marginTop: 4 },
  primary: {
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  primaryText: { color: colors.white, fontSize: 16, fontWeight: '600' },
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
  shortcutSection: {
    backgroundColor: glass.card,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  action: {
    flexBasis: '46%',
    flexGrow: 1,
    maxWidth: '100%',
    minHeight: 88,
    minWidth: 0,
    overflow: 'hidden',
    borderRadius: glass.radiusInner,
    borderWidth: 1,
    borderColor: glass.edge,
    backgroundColor: glass.chip,
    padding: 12,
    justifyContent: 'center',
    gap: 8,
  },
  actionMark: {
    alignItems: 'center',
    backgroundColor: colors.blueSoft,
    borderRadius: 12,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  badge: {
    position: 'absolute',
    top: 10,
    right: 10,
    maxWidth: '46%',
    backgroundColor: colors.blue,
    borderRadius: 99,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: { color: colors.white, fontSize: 12, fontWeight: '600' },
  section: { color: colors.ink, fontSize: 18, fontWeight: '600', marginTop: 4 },
  sectionInCard: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  sectionHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    minWidth: 0,
  },
  sectionHeadingInset: { marginTop: 4 },
  sectionHeadingText: {
    color: colors.ink,
    flexShrink: 1,
    fontSize: 18,
    fontWeight: '600',
    minWidth: 0,
  },
  alertSection: {
    backgroundColor: glass.card,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  invoiceSection: {
    backgroundColor: glass.card,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  card: {
    backgroundColor: glass.cardStrong,
    borderRadius: glass.radiusInner,
    borderWidth: 1,
    borderColor: glass.edge,
    padding: 12,
    gap: 10,
  },
  alertCard: { overflow: 'hidden' },
  alertRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 10 },
  alertIcon: {
    alignItems: 'center',
    borderRadius: 12,
    height: 32,
    justifyContent: 'center',
    marginTop: 2,
    width: 32,
  },
  alertCopy: { flex: 1, minWidth: 0 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  invoiceRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    overflow: 'hidden',
  },
  invoiceLead: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  invoiceIcon: {
    alignItems: 'center',
    borderRadius: 12,
    height: 32,
    justifyContent: 'center',
    marginTop: 2,
    width: 32,
  },
  invoiceAmount: { color: colors.ink, fontSize: 15, fontWeight: '600', flexShrink: 0 },
  body: { color: colors.ink, fontSize: 15 },
  muted: { color: glass.muted, fontSize: 14, marginTop: 2 },
  error: { color: colors.red, fontSize: 15 },
});
