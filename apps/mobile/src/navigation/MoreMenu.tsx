import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppHeader, ShopIdentity } from '../components/shared';
import { AppIcon, type AppIconName } from '../components/shared/AppIcon';
import { colors } from '../theme/colors';
import { glass } from '../theme/glass';

export type MoreItem = {
  label: string;
  icon: AppIconName;
  section: string;
  onPress: () => void;
};

export function MoreMenu({ items }: { items: MoreItem[] }): React.ReactElement {
  const sections: string[] = [];
  for (const item of items) {
    if (!sections.includes(item.section)) {
      sections.push(item.section);
    }
  }
  return (
    <View style={styles.screen}>
      <AppHeader title="More" />
      <ScrollView contentContainerStyle={styles.content}>
        <ShopIdentity />
        {sections.map((section) => (
          <View key={section} style={styles.block}>
            <Text style={styles.section}>{section}</Text>
            <View style={styles.card}>
              {items
                .filter((item) => item.section === section)
                .map((item, index, group) => (
                  <Pressable
                    key={item.label}
                    accessibilityRole="button"
                    onPress={item.onPress}
                    style={[styles.row, index < group.length - 1 ? styles.rowBorder : null]}
                  >
                    <View style={styles.mark}>
                      <AppIcon color={colors.blue} name={item.icon} size={20} />
                    </View>
                    <Text style={styles.label}>{item.label}</Text>
                    <AppIcon color={colors.ink3} name="chevron" size={18} />
                  </Pressable>
                ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: 'transparent', flex: 1 },
  content: { padding: 16, paddingBottom: 28, gap: 16 },
  block: { gap: 8 },
  section: {
    color: colors.ink3,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  card: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 12,
  },
  rowBorder: { borderBottomColor: colors.line, borderBottomWidth: 1 },
  mark: {
    alignItems: 'center',
    backgroundColor: colors.blueSoft,
    borderRadius: 10,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  label: { color: colors.ink, flex: 1, fontSize: 16, fontWeight: '600' },
});
