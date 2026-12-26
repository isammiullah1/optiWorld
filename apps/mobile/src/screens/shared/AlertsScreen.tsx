import { useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { OrgType, RetailerAlert } from '@optiworld/shared';

import { AppHeader, EmptyState, SkeletonCard } from '../../components/shared';
import { AppIcon } from '../../components/shared/AppIcon';
import { useSignedInUser } from '../../navigation/session';
import { loadOrgAlerts, markAllOrgAlertsRead } from '../../services/alerts';
import { colors } from '../../theme/colors';
import {
  noticeCategories,
  noticeCategoryId,
  noticeCategoryLook,
  noticeNeedsReply,
  type NoticeCategory,
} from './alert-category-look';

type AlertsScreenProps = {
  onAction?: (alert: RetailerAlert) => void;
  onBack?: () => void;
};

export function AlertsScreen({ onAction, onBack }: AlertsScreenProps): React.ReactElement {
  const navigation = useNavigation();
  const user = useSignedInUser();
  const orgType = user.orgType ?? 'RETAILER';
  const categories = noticeCategories(orgType);
  const [tab, setTab] = useState('ALL');
  const [alerts, setAlerts] = useState<RetailerAlert[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setAlerts(await loadOrgAlerts());
      setError(null);
    } catch (caught) {
      setAlerts([]);
      setError(caught instanceof Error ? caught.message : 'Alerts could not be loaded');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const visible =
    alerts?.filter((alert) => tab === 'ALL' || noticeCategoryId(orgType, alert) === tab) ?? [];
  const unread = alerts?.some((alert) => !alert.isRead) ?? false;
  const activeCategory = categories.find((category) => category.id === tab);

  return (
    <View style={styles.screen}>
      <AppHeader
        title="Alerts"
        onBack={onBack ?? (() => navigation.goBack())}
        right={
          <Pressable
            accessibilityRole="button"
            disabled={!unread}
            onPress={() => {
              void markAllOrgAlertsRead()
                .then(() => refresh())
                .catch((caught: unknown) => {
                  setError(
                    caught instanceof Error ? caught.message : 'Alerts could not be updated',
                  );
                });
            }}
            style={styles.mark}
          >
            <Text style={[styles.markText, !unread && styles.markOff]}>Mark all read</Text>
          </Pressable>
        }
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
        style={styles.tabBar}
      >
        <CategoryTab label="All" selected={tab === 'ALL'} onPress={() => setTab('ALL')} />
        {categories.map((category) => (
          <CategoryTab
            key={category.id}
            label={category.label}
            selected={tab === category.id}
            onPress={() => setTab(category.id)}
          />
        ))}
      </ScrollView>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void refresh().finally(() => setRefreshing(false));
            }}
          />
        }
        style={styles.screen}
      >
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {alerts === null ? <SkeletonCard /> : null}
        {alerts && tab === 'ALL'
          ? categories.map((category) => (
              <CategoryBoard
                key={category.id}
                alerts={alerts.filter((alert) => noticeCategoryId(orgType, alert) === category.id)}
                category={category}
                onAction={onAction}
                orgType={orgType}
              />
            ))
          : null}
        {alerts && tab !== 'ALL' && visible.length === 0 ? (
          <EmptyState
            description={activeCategory?.empty ?? 'Shop notices show up here.'}
            title={`No ${(activeCategory?.label ?? 'alerts').toLowerCase()}`}
          />
        ) : null}
        {tab === 'ALL'
          ? null
          : visible.map((alert) => (
              <AlertTile
                key={alert.id}
                alert={alert}
                look={noticeCategoryLook(orgType, alert)}
                orgType={orgType}
                onAction={onAction}
              />
            ))}
      </ScrollView>
    </View>
  );
}

function CategoryTab({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}): React.ReactElement {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.tab, selected && styles.tabOn]}
    >
      <Text style={[styles.tabText, selected && styles.tabTextOn]}>{label}</Text>
    </Pressable>
  );
}

function CategoryBoard({
  alerts,
  category,
  onAction,
  orgType,
}: {
  alerts: readonly RetailerAlert[];
  category: NoticeCategory;
  onAction?: (alert: RetailerAlert) => void;
  orgType: OrgType;
}): React.ReactElement {
  const unread = alerts.filter((alert) => !alert.isRead).length;
  return (
    <View
      style={[
        styles.board,
        { backgroundColor: category.look.fill, borderColor: category.look.edge },
      ]}
    >
      <View style={styles.boardHead}>
        <View style={[styles.boardMark, { backgroundColor: colors.white }]}>
          <AppIcon color={category.look.edge} name={category.look.icon} size={18} />
        </View>
        <Text style={styles.boardTitle}>{category.label}</Text>
        <View style={styles.count}>
          <Text style={styles.countText}>
            {unread > 0 ? `${unread} new` : String(alerts.length)}
          </Text>
        </View>
      </View>
      {alerts.length === 0 ? <Text style={styles.boardEmpty}>{category.empty}</Text> : null}
      {alerts.map((alert) => (
        <AlertTile
          key={alert.id}
          alert={alert}
          look={noticeCategoryLook(orgType, alert)}
          orgType={orgType}
          onAction={onAction}
          nested
        />
      ))}
    </View>
  );
}

function AlertTile({
  alert,
  look,
  nested = false,
  onAction,
  orgType,
}: {
  alert: RetailerAlert;
  look: ReturnType<typeof noticeCategoryLook>;
  nested?: boolean;
  onAction?: (alert: RetailerAlert) => void;
  orgType: OrgType;
}): React.ReactElement {
  const request = noticeNeedsReply(orgType, alert);
  const action = actionLabel(alert);
  return (
    <View
      style={[
        styles.card,
        nested && styles.cardNested,
        {
          backgroundColor: request ? colors.redSoft : nested ? colors.white : look.fill,
          borderColor: request ? colors.red : look.edge,
          borderLeftColor: request ? colors.red : look.edge,
        },
        alert.isRead && styles.read,
      ]}
    >
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: request ? colors.red : colors.white }]}>
          <AppIcon color={request ? colors.white : look.edge} name={look.icon} size={16} />
        </View>
        <View style={styles.copy}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{alert.title}</Text>
            {request ? (
              <View style={styles.reply}>
                <Text style={styles.replyText}>Reply</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.body}>{alert.body}</Text>
        </View>
      </View>
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={() => onAction(alert)} style={styles.action}>
          <Text style={styles.actionText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function actionLabel(alert: RetailerAlert): string | null {
  if (alert.type === 'LOW_STOCK') {
    return 'View inventory';
  }
  if (
    (alert.type === 'PAYMENT_DUE' || alert.type === 'PAYMENT_OVERDUE') &&
    alert.relatedEntityType === 'Customer'
  ) {
    return 'View customer';
  }
  if (alert.type.startsWith('LAB_') && alert.relatedEntityId) {
    return 'View job';
  }
  if (alert.type.startsWith('ORDER_') && alert.relatedEntityId) {
    return 'View order';
  }
  return null;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: 'transparent', flex: 1 },
  mark: { alignItems: 'flex-end', justifyContent: 'center', minHeight: 44 },
  markText: { color: colors.blue, fontSize: 14, fontWeight: '600' },
  markOff: { color: colors.ink3 },
  tabBar: { flexGrow: 0, backgroundColor: 'transparent' },
  tabs: { gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  tab: {
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: 12,
    backgroundColor: colors.white,
  },
  tabOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  tabText: { color: colors.ink2, fontSize: 15, fontWeight: '600' },
  tabTextOn: { color: colors.white },
  content: { gap: 8, paddingBottom: 16 },
  error: { color: colors.red, fontSize: 14, marginHorizontal: 12 },
  board: {
    borderRadius: 12,
    borderWidth: 2,
    gap: 8,
    marginHorizontal: 12,
    padding: 12,
  },
  boardHead: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  boardMark: {
    alignItems: 'center',
    borderRadius: 8,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  boardTitle: { color: colors.ink, flex: 1, fontSize: 16, fontWeight: '600' },
  count: {
    backgroundColor: colors.white,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countText: { color: colors.ink2, fontSize: 12, fontWeight: '500' },
  boardEmpty: {
    backgroundColor: colors.white,
    borderRadius: 8,
    color: colors.ink2,
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  card: {
    backgroundColor: colors.white,
    borderLeftWidth: 4,
    borderRadius: 12,
    borderWidth: 1,
    marginHorizontal: 12,
    padding: 12,
  },
  cardNested: { marginHorizontal: 0 },
  read: { opacity: 0.7 },
  row: { flexDirection: 'row', gap: 10 },
  icon: {
    alignItems: 'center',
    borderRadius: 14,
    height: 28,
    justifyContent: 'center',
    width: 28,
  },
  copy: { flex: 1 },
  titleRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  title: { color: colors.ink, flex: 1, fontSize: 16, fontWeight: '600' },
  reply: {
    backgroundColor: colors.red,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  replyText: { color: colors.white, fontSize: 11, fontWeight: '600' },
  body: { color: colors.ink2, fontSize: 14, marginTop: 4 },
  action: { alignSelf: 'flex-start', justifyContent: 'center', marginTop: 8, minHeight: 44 },
  actionText: { color: colors.blue, fontSize: 15, fontWeight: '600' },
});
