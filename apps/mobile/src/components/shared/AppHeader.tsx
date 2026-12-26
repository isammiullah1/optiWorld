import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useConnectivityStore } from '../../store/connectivity.store';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';
import { AppIcon, type AppIconName } from './AppIcon';
import { BrandMark } from './BrandMark';
import { headingIconForTitle } from './heading-icon';

type AppHeaderProps = {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
  showBrandMark?: boolean;
  icon?: AppIconName | null;
  glassLook?: boolean;
};

export function AppHeader({
  title,
  onBack,
  right,
  showBrandMark = false,
  icon,
  glassLook = true,
}: AppHeaderProps): React.ReactElement {
  const online = useConnectivityStore((state) => state.isOnline);
  const insets = useSafeAreaInsets();
  const headingIcon = icon === undefined ? headingIconForTitle(title) : icon;
  return (
    <View
      style={[
        styles.bar,
        glassLook ? styles.barGlass : null,
        { paddingTop: online ? Math.max(insets.top, 8) : 8 },
      ]}
    >
      <View style={styles.row}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={onBack}
            style={[styles.back, glassLook ? styles.backGlass : null]}
          >
            <Text style={[styles.chevron, glassLook ? styles.backGlassText : null]}>‹</Text>
            <Text style={[styles.backText, glassLook ? styles.backGlassText : null]}>Back</Text>
          </Pressable>
        ) : (
          <View style={styles.backSpacer} />
        )}
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      <View style={styles.titleRow}>
        {showBrandMark ? <BrandMark /> : null}
        {!showBrandMark && headingIcon ? (
          <AppIcon color={colors.navy} name={headingIcon} size={22} />
        ) : null}
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={[styles.title, glassLook ? styles.titleGlass : null]}
        >
          {title}
        </Text>
      </View>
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
  barGlass: {
    backgroundColor: glass.header,
    borderBottomColor: glass.edgeSoft,
  },
  backGlass: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
  },
  backGlassText: {
    color: colors.ink,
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
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  title: {
    color: colors.navy,
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
  },
  titleGlass: {
    color: colors.ink,
  },
});
