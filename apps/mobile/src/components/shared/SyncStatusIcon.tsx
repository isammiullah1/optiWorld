import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { TabIcon } from '../../navigation/tab-options';
import { useConnectivityStore } from '../../store/connectivity.store';
import { colors } from '../../theme/colors';

type SyncStatusIconProps = {
  focused?: boolean;
  pendingCount?: number;
};

export function SyncStatusIcon({
  focused = false,
  pendingCount,
}: SyncStatusIconProps): React.ReactElement {
  const stored = useConnectivityStore((state) => state.pendingSyncCount);
  const count = pendingCount ?? stored;
  return (
    <View accessibilityLabel={`Billing, ${count} waiting to sync`} style={styles.wrap}>
      <TabIcon focused={focused} name="billing" />
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 99 ? '99+' : String(count)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    backgroundColor: colors.amber,
    borderColor: colors.white,
    borderRadius: 8,
    borderWidth: 1,
    minWidth: 16,
    paddingHorizontal: 4,
    position: 'absolute',
    right: -6,
    top: -4,
  },
  badgeText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
});
