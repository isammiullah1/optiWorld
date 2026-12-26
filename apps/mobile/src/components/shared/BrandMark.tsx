import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '../../theme/colors';

export function BrandMark({ size = 28 }: { size?: number }): ReactElement {
  const ring = Math.round(size * 0.42);
  const pupil = Math.max(4, Math.round(size * 0.16));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.mark, { width: size, height: size, borderRadius: Math.max(6, size / 5) }]}
    >
      <View
        style={[
          styles.ring,
          {
            width: ring,
            height: ring,
            borderRadius: ring / 2,
          },
        ]}
      >
        <View
          style={[
            styles.pupil,
            {
              width: pupil,
              height: pupil,
              borderRadius: pupil / 2,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    alignItems: 'center',
    backgroundColor: colors.navy,
    justifyContent: 'center',
  },
  ring: {
    alignItems: 'center',
    borderColor: colors.white,
    borderWidth: 2,
    justifyContent: 'center',
  },
  pupil: {
    backgroundColor: colors.white,
  },
});
