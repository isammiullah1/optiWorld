import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';

export type SaleMenuAction = {
  id: string;
  label: string;
  tone?: 'default' | 'danger' | 'amber';
  disabled?: boolean;
};

export function SaleMenuButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}): React.ReactElement {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={8}
      onPress={onPress}
      style={styles.dots}
    >
      <View style={styles.dot} />
      <View style={styles.dot} />
      <View style={styles.dot} />
    </Pressable>
  );
}

export function SaleMenuSheet({
  title,
  actions,
  visible,
  onClose,
  onChoose,
}: {
  title: string;
  actions: readonly SaleMenuAction[];
  visible: boolean;
  onClose: () => void;
  onChoose: (id: string) => void;
}): React.ReactElement {
  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={visible}>
      <Pressable accessibilityLabel="Close sale menu" onPress={onClose} style={styles.backdrop}>
        <Pressable onPress={() => undefined} style={styles.sheet}>
          <Text style={styles.title}>{title}</Text>
          {actions.map((action) => (
            <Pressable
              key={action.id}
              accessibilityRole="button"
              disabled={action.disabled}
              onPress={() => {
                if (!action.disabled) {
                  onChoose(action.id);
                }
              }}
              style={[styles.row, action.disabled ? styles.rowOff : null]}
            >
              <Text
                style={[
                  styles.rowText,
                  action.tone === 'danger' ? styles.danger : null,
                  action.tone === 'amber' ? styles.amber : null,
                  action.disabled ? styles.off : null,
                ]}
              >
                {action.label}
              </Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.cancel}>
            <Text style={styles.cancelText}>Close</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dots: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  dot: {
    backgroundColor: colors.ink2,
    borderRadius: 2,
    height: 4,
    marginVertical: 2,
    width: 4,
  },
  backdrop: {
    backgroundColor: 'rgba(26, 30, 46, 0.4)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderColor: glass.edge,
    borderTopLeftRadius: glass.radius,
    borderTopRightRadius: glass.radius,
    borderWidth: 1,
    gap: 4,
    padding: 16,
    paddingBottom: 28,
  },
  title: { color: colors.ink, fontSize: 16, fontWeight: '700', marginBottom: 8 },
  row: {
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 8,
  },
  rowOff: { opacity: 0.45 },
  rowText: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  danger: { color: colors.red },
  amber: { color: colors.amber },
  off: { color: colors.ink3 },
  cancel: {
    alignItems: 'center',
    backgroundColor: glass.chip,
    borderColor: glass.edge,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'center',
    marginTop: 8,
    minHeight: 44,
  },
  cancelText: { color: colors.ink2, fontSize: 15, fontWeight: '600' },
});
