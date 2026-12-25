import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppIcon, type AppIconName } from '../components/shared/AppIcon';
import { colors } from '../theme/colors';
import { glass } from '../theme/glass';

const TAB_TONE: Partial<Record<AppIconName, { solid: string; soft: string }>> = {
  dashboard: { solid: colors.navy, soft: '#D6E4EC' },
  billing: { solid: colors.blue, soft: colors.blueSoft },
  billPad: { solid: colors.blue, soft: colors.blueSoft },
  customers: { solid: colors.teal, soft: colors.tealSoft },
  inventory: { solid: colors.amber, soft: colors.amberSoft },
  catalog: { solid: colors.teal, soft: colors.tealSoft },
  more: { solid: colors.purp, soft: colors.purpSoft },
  orders: { solid: colors.blue, soft: colors.blueSoft },
  jobs: { solid: colors.navy, soft: '#D6E4EC' },
  labJobs: { solid: colors.blue, soft: colors.blueSoft },
  retailers: { solid: colors.amber, soft: colors.amberSoft },
  reports: { solid: colors.teal, soft: colors.tealSoft },
  sales: { solid: colors.teal, soft: colors.tealSoft },
};

export const tabScreenOptions = {
  headerShown: false,
  tabBarActiveTintColor: colors.navy,
  tabBarInactiveTintColor: colors.ink2,
  tabBarStyle: {
    backgroundColor: glass.header,
    borderTopColor: glass.edgeSoft,
    borderTopWidth: 1,
    minHeight: 72,
    paddingBottom: 6,
    paddingTop: 6,
  },
  tabBarLabelStyle: { fontSize: 11, fontWeight: '700' as const, marginTop: 2 },
  tabBarItemStyle: { minHeight: 56 },
} satisfies BottomTabNavigationOptions;

export function tabTone(name: AppIconName): { solid: string; soft: string } {
  return TAB_TONE[name] ?? { solid: colors.blue, soft: colors.blueSoft };
}

export function TabIcon({
  name,
  focused = false,
}: {
  name: AppIconName;
  focused?: boolean;
}): ReactElement {
  const tone = tabTone(name);
  return (
    <View style={[styles.mark, { backgroundColor: focused ? tone.solid : tone.soft }]}>
      <AppIcon color={focused ? colors.white : tone.solid} name={name} size={18} />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    alignItems: 'center',
    borderRadius: 12,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
});
