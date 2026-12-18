import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '../../components/shared';
import { colors } from '../../theme/colors';

export function ScreenScaffold({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack?: () => void;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <View style={styles.screen}>
      <AppHeader title={title} onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
    </View>
  );
}

export function StatTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}): React.ReactElement {
  return (
    <View style={[styles.tile, tone ? { backgroundColor: tone } : null]}>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

export function InfoCard({ title, lines }: { title: string; lines: string[] }): React.ReactElement {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {lines.map((line) => (
        <Text key={line} style={styles.line}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.canvas, flex: 1 },
  content: { gap: 10, padding: 12, paddingBottom: 32 },
  tile: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    flexGrow: 1,
    flexBasis: '46%',
    minHeight: 72,
    padding: 12,
  },
  value: { color: colors.navy, fontSize: 20, fontWeight: '700' },
  label: { color: colors.ink2, fontSize: 13, marginTop: 4 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
  cardTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  line: { color: colors.ink2, fontSize: 14 },
});
