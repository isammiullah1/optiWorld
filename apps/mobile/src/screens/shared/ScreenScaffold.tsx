import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '../../components/shared';
import type { AppIconName } from '../../components/shared/AppIcon';
import { PastelWash } from '../../components/shared/PastelGlass';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';
import { RevealScrollView } from '../../utils/reveal-section';

export function ScreenScaffold({
  title,
  onBack,
  icon,
  glassLook = true,
  children,
}: {
  title: string;
  onBack?: () => void;
  icon?: AppIconName | null;
  glassLook?: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  const body = (
    <>
      <AppHeader title={title} onBack={onBack} icon={icon} glassLook={glassLook} />
      <RevealScrollView
        contentContainerStyle={styles.content}
        style={glassLook ? styles.scrollGlass : null}
      >
        {children}
      </RevealScrollView>
    </>
  );
  if (glassLook) {
    return <PastelWash>{body}</PastelWash>;
  }
  return <View style={styles.screen}>{body}</View>;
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
  screen: { backgroundColor: 'transparent', flex: 1 },
  scrollGlass: { backgroundColor: 'transparent' },
  content: { gap: 10, padding: 12, paddingBottom: 32 },
  tile: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radiusInner,
    borderWidth: 1,
    flexGrow: 1,
    flexBasis: '46%',
    minHeight: 72,
    padding: 12,
  },
  value: { color: colors.navy, fontSize: 20, fontWeight: '700' },
  label: { color: colors.ink2, fontSize: 13, marginTop: 4 },
  card: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
  cardTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  line: { color: colors.ink2, fontSize: 14 },
});
