import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useConnectivityStore } from '../../store/connectivity.store';
import { colors } from '../../theme/colors';

type AppHeaderProps = {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
};

export function AppHeader({ title, onBack, right }: AppHeaderProps): React.ReactElement {
  const online = useConnectivityStore((state) => state.isOnline);
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: online ? Math.max(insets.top, 8) : 8 }]}>
      <View style={styles.row}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={onBack}
            style={styles.back}
          >
            <Text style={styles.chevron}>‹</Text>
            <Text style={styles.backText}>Back</Text>
          </Pressable>
        ) : (
          <View style={styles.backSpacer} />
        )}
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.blueSoft,
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    gap: 6,
    paddingBottom: 12,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  back: {
    alignItems: 'center',
    backgroundColor: colors.navy,
    borderRadius: 8,
    flexDirection: 'row',
    gap: 2,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  backSpacer: { minWidth: 44 },
  chevron: {
    color: colors.white,
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 24,
    marginTop: -2,
  },
  backText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  right: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    minHeight: 44,
  },
  title: {
    color: colors.navy,
    fontSize: 20,
    fontWeight: '700',
  },
});
