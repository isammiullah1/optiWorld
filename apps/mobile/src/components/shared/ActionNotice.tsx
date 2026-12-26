import type { ReactElement } from 'react';
import { StyleSheet, Text } from 'react-native';

import { colors } from '../../theme/colors';
import { RevealSection } from '../../utils/reveal-section';

export function ActionNotice({
  message,
  error,
  revision,
}: {
  message: string | null;
  error: boolean;
  revision?: string | number;
}): ReactElement {
  const open = Boolean(message);
  return (
    <RevealSection open={open} revision={revision ?? message ?? ''}>
      {message ? (
        <Text
          accessibilityRole={error ? 'alert' : 'text'}
          style={[styles.notice, error ? styles.error : styles.ok]}
        >
          {message}
        </Text>
      ) : null}
    </RevealSection>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  error: { color: colors.red },
  ok: { color: colors.teal },
});
