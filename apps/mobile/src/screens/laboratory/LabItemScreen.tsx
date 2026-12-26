import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { format } from 'date-fns';
import { AdjustLabStockSchema, type LabInventoryItem } from '@optiworld/shared';

import { AppHeader, SkeletonCard } from '../../components/shared';
import { adjustLabStock } from '../../services/feature-api';
import { loadMobileLabInventory } from '../../services/mobile-directory';
import { colors } from '../../theme/colors';
import { nextFieldProps } from '../../utils/next-field';
import { RevealScrollView, RevealSection } from '../../utils/reveal-section';

export function LabItemScreen({
  itemId,
  onBack,
}: {
  itemId: string;
  onBack: () => void;
}): React.ReactElement {
  const [item, setItem] = useState<LabInventoryItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('');
  const [kind, setKind] = useState<'RECEIVED' | 'USAGE'>('RECEIVED');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const quantityRef = useRef<TextInput>(null);
  const unitCostRef = useRef<TextInput>(null);

  const refresh = useCallback(async (): Promise<void> => {
    const rows = await loadMobileLabInventory();
    const next = rows.find((row) => row.id === itemId) ?? null;
    setItem(next);
    setError(next ? null : 'This item could not be loaded');
  }, [itemId]);

  useEffect(() => {
    void refresh().catch((caught: unknown) =>
      setError(caught instanceof Error ? caught.message : 'This item could not be loaded'),
    );
  }, [refresh]);

  if (!item && !error) {
    return (
      <View style={styles.screen}>
        <AppHeader title="Stock" onBack={onBack} />
        <View style={styles.pad}>
          <SkeletonCard />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <AppHeader title={item?.name ?? 'Stock'} onBack={onBack} icon="inventory" />
      <RevealScrollView contentContainerStyle={styles.content}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {item ? (
          <>
            <Text style={styles.meta}>
              {item.category} · {item.quantity} {item.unit}
              {item.unitCost ? ` · cost ₨ ${item.unitCost}` : ''}
            </Text>
            <Text style={styles.meta}>Reorder when stock reaches {item.reorderLevel}</Text>
            <View style={styles.row}>
              {(['RECEIVED', 'USAGE'] as const).map((value) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  onPress={() => setKind(value)}
                  style={[styles.chip, kind === value ? styles.chipOn : null]}
                >
                  <Text style={styles.chipText}>{value === 'RECEIVED' ? 'Received' : 'Used'}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              ref={quantityRef}
              keyboardType="decimal-pad"
              onChangeText={setQuantity}
              placeholder="Quantity"
              placeholderTextColor={colors.ink3}
              style={styles.input}
              value={quantity}
              {...nextFieldProps(unitCostRef)}
            />
            <RevealSection open={kind === 'RECEIVED'}>
              <TextInput
                ref={unitCostRef}
                keyboardType="decimal-pad"
                onChangeText={setUnitCost}
                placeholder="Unit cost"
                placeholderTextColor={colors.ink3}
                style={styles.input}
                value={unitCost}
                {...nextFieldProps()}
              />
            </RevealSection>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              style={styles.button}
              onPress={() => {
                const today = format(new Date(), 'yyyy-MM-dd');
                const input =
                  kind === 'RECEIVED'
                    ? {
                        kind: 'RECEIVED' as const,
                        quantity,
                        occurredOn: today,
                        unitCost: unitCost.trim(),
                      }
                    : { kind: 'USAGE' as const, quantity };
                const parsed = AdjustLabStockSchema.safeParse(input);
                if (!parsed.success) {
                  setNotice(parsed.error.issues[0]?.message ?? 'Enter a quantity');
                  return;
                }
                setBusy(true);
                void adjustLabStock(item.id, parsed.data)
                  .then((next) => {
                    setItem(next);
                    setNotice('Stock updated.');
                  })
                  .catch((caught: unknown) =>
                    setNotice(
                      caught instanceof Error ? caught.message : 'Stock could not be updated',
                    ),
                  )
                  .finally(() => setBusy(false));
              }}
            >
              <Text style={styles.buttonText}>Save stock</Text>
            </Pressable>
            {notice ? <Text style={styles.meta}>{notice}</Text> : null}
          </>
        ) : null}
      </RevealScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: 'transparent', flex: 1 },
  pad: { padding: 12 },
  content: { gap: 12, padding: 12, paddingBottom: 32 },
  meta: { color: colors.ink2, fontSize: 15 },
  error: { color: colors.red, fontSize: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  chipOn: { backgroundColor: colors.blueSoft, borderColor: colors.blue },
  chipText: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  button: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
  },
  buttonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
});
