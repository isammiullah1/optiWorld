import type { ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';

export function ExportButtons({
  busy,
  onExport,
}: {
  busy: boolean;
  onExport: (format: 'xlsx' | 'pdf') => void;
}): ReactElement {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => onExport('xlsx')}
        style={[styles.primary, busy ? styles.disabled : null]}
      >
        <Text style={styles.primaryText}>{busy ? 'Saving…' : 'Excel'}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => onExport('pdf')}
        style={[styles.secondary, busy ? styles.disabled : null]}
      >
        <Text style={styles.secondaryText}>PDF</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primary: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  secondary: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  secondaryText: { color: colors.ink2, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.6 },
});
