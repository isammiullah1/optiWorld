import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';

export type RecordTone = 'blue' | 'teal' | 'amber' | 'red' | 'navy';

const TONE: Record<RecordTone, { bar: string; wash: string }> = {
  blue: { bar: colors.blue, wash: 'rgba(229, 242, 247, 0.82)' },
  teal: { bar: colors.teal, wash: 'rgba(231, 243, 244, 0.82)' },
  amber: { bar: colors.amber, wash: 'rgba(254, 243, 226, 0.84)' },
  red: { bar: colors.red, wash: 'rgba(253, 234, 234, 0.84)' },
  navy: { bar: colors.navy, wash: glass.tileNavy },
};

export function RecordCard({
  title,
  lines,
  tone = 'blue',
  badge,
  onPress,
  children,
}: {
  title: string;
  lines?: string[];
  tone?: RecordTone;
  badge?: string;
  onPress?: () => void;
  children?: ReactNode;
}): React.ReactElement {
  const look = TONE[tone];
  const body = (
    <View style={[styles.card, { backgroundColor: look.wash, borderColor: look.bar }]}>
      <View style={[styles.bar, { backgroundColor: look.bar }]} />
      <View style={styles.copy}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{title}</Text>
          {badge ? (
            <View style={[styles.badge, { borderColor: look.bar }]}>
              <Text style={[styles.badgeText, { color: look.bar }]}>{badge}</Text>
            </View>
          ) : null}
        </View>
        {lines?.map((line, index) => (
          <Text key={`${index}-${line}`} style={styles.line}>
            {line}
          </Text>
        ))}
        {children}
      </View>
    </View>
  );
  if (!onPress) {
    return body;
  }
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: glass.radiusInner,
    borderWidth: 1,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  bar: { width: 5 },
  copy: { flex: 1, gap: 4, padding: 12 },
  titleRow: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  title: { color: colors.ink, flex: 1, fontSize: 16, fontWeight: '700' },
  line: { color: colors.ink2, fontSize: 14 },
  badge: {
    backgroundColor: glass.cardStrong,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: { fontSize: 12, fontWeight: '700' },
});
