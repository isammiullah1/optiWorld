import type { ReactElement, ReactNode } from 'react';
import {
  Image,
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

import { glass } from '../../theme/glass';
import { PASTEL_WASH_URI } from '../../theme/pastel-wash';

export function PastelWash({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}): ReactElement {
  return (
    <View style={[styles.wash, style]}>
      <View pointerEvents="none" style={styles.washImage}>
        <Image
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          resizeMode="cover"
          source={{ uri: PASTEL_WASH_URI }}
          style={styles.washImageFill}
        />
      </View>
      {children}
    </View>
  );
}

export function GlassCard({
  children,
  style,
  strong = false,
  ...rest
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  strong?: boolean;
} & Omit<ViewProps, 'style' | 'children'>): ReactElement {
  return (
    <View {...rest} style={[styles.card, strong ? styles.cardStrong : null, style]}>
      <View pointerEvents="none" style={styles.sheen} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wash: {
    backgroundColor: glass.wash,
    flex: 1,
    overflow: 'hidden',
  },
  washImage: {
    ...StyleSheet.absoluteFillObject,
  },
  washImageFill: {
    height: '100%',
    width: '100%',
  },
  card: {
    backgroundColor: glass.card,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardStrong: {
    backgroundColor: glass.cardStrong,
  },
  sheen: {
    backgroundColor: glass.sheen,
    height: '46%',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 0,
  },
});
