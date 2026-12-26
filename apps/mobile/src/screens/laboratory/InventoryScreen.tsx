import { useCallback, useRef, useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LAB_INVENTORY_CATEGORIES, SaveLabInventorySchema } from '@optiworld/shared';

import { ShopIdentity } from '../../components/shared';
import { DirectoryScreen } from '../shared/DirectoryScreen';
import { saveLabInventory } from '../../services/feature-api';
import { loadMobileLabInventory } from '../../services/mobile-directory';
import { colors } from '../../theme/colors';
import { issuesFromZod } from '../../utils/field-issues';
import { nextFieldProps } from '../../utils/next-field';
import { RevealSection } from '../../utils/reveal-section';

export function InventoryScreen({ onOpen }: { onOpen: (itemId: string) => void }): ReactElement {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<(typeof LAB_INVENTORY_CATEGORIES)[number]>('Lens blank');
  const [quantity, setQuantity] = useState('0');
  const [unit, setUnit] = useState('pcs');
  const [reorderLevel, setReorderLevel] = useState('0');
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const nameRef = useRef<TextInput>(null);
  const quantityRef = useRef<TextInput>(null);
  const unitRef = useRef<TextInput>(null);
  const reorderRef = useRef<TextInput>(null);

  const load = useCallback(async () => {
    const items = await loadMobileLabInventory();
    return items.map((item) => ({
      id: item.id,
      title: item.name,
      detail: `${item.category} · ${item.quantity} ${item.unit}${item.unitCost ? ` · ₨ ${item.unitCost}` : ''}`,
      status: item.lowStock ? 'LOW_STOCK' : 'AVAILABLE',
    }));
  }, [tick]);

  return (
    <DirectoryScreen
      emptyDescription="Lens blanks and materials you stock show up here."
      emptyTitle="No lab inventory"
      header={
        <View style={styles.header}>
          <ShopIdentity />
          <Pressable
            accessibilityRole="button"
            onPress={() => setAdding((current) => !current)}
            style={styles.button}
          >
            <Text style={styles.buttonText}>{adding ? 'Close form' : 'Add item'}</Text>
          </Pressable>
          <RevealSection open={adding}>
            <View style={styles.card}>
              <TextInput
                ref={nameRef}
                maxLength={120}
                onChangeText={setName}
                placeholder="Item name"
                placeholderTextColor={colors.ink3}
                style={[styles.input, issues.name ? styles.inputBad : null]}
                value={name}
                {...nextFieldProps(quantityRef)}
              />
              {issues.name ? <Text style={styles.error}>{issues.name}</Text> : null}
              <View style={styles.row}>
                {LAB_INVENTORY_CATEGORIES.map((option) => (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    onPress={() => setCategory(option)}
                    style={[styles.chip, category === option ? styles.chipOn : null]}
                  >
                    <Text style={styles.chipText}>{option}</Text>
                  </Pressable>
                ))}
              </View>
              {issues.category ? <Text style={styles.error}>{issues.category}</Text> : null}
              <TextInput
                ref={quantityRef}
                keyboardType="decimal-pad"
                onChangeText={setQuantity}
                placeholder="Quantity"
                placeholderTextColor={colors.ink3}
                style={[styles.input, issues.quantity ? styles.inputBad : null]}
                value={quantity}
                {...nextFieldProps(unitRef)}
              />
              {issues.quantity ? <Text style={styles.error}>{issues.quantity}</Text> : null}
              <TextInput
                ref={unitRef}
                maxLength={20}
                onChangeText={setUnit}
                placeholder="Unit"
                placeholderTextColor={colors.ink3}
                style={[styles.input, issues.unit ? styles.inputBad : null]}
                value={unit}
                {...nextFieldProps(reorderRef)}
              />
              {issues.unit ? <Text style={styles.error}>{issues.unit}</Text> : null}
              <TextInput
                ref={reorderRef}
                keyboardType="decimal-pad"
                onChangeText={setReorderLevel}
                placeholder="Reorder level"
                placeholderTextColor={colors.ink3}
                style={[styles.input, issues.reorderLevel ? styles.inputBad : null]}
                value={reorderLevel}
                {...nextFieldProps()}
              />
              {issues.reorderLevel ? <Text style={styles.error}>{issues.reorderLevel}</Text> : null}
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Pressable
                accessibilityRole="button"
                style={styles.button}
                onPress={() => {
                  const parsed = SaveLabInventorySchema.safeParse({
                    name,
                    category,
                    quantity,
                    unit,
                    reorderLevel,
                  });
                  if (!parsed.success) {
                    setIssues(issuesFromZod(parsed.error));
                    return;
                  }
                  setIssues({});
                  void saveLabInventory(parsed.data)
                    .then(() => {
                      setName('');
                      setQuantity('0');
                      setReorderLevel('0');
                      setAdding(false);
                      setTick((current) => current + 1);
                    })
                    .catch((caught: unknown) =>
                      setError(
                        caught instanceof Error ? caught.message : 'The item could not be saved',
                      ),
                    );
                }}
              >
                <Text style={styles.buttonText}>Save item</Text>
              </Pressable>
            </View>
          </RevealSection>
        </View>
      }
      load={load}
      onOpen={onOpen}
      title="Inventory"
    />
  );
}

const styles = StyleSheet.create({
  header: { gap: 10 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  inputBad: { borderColor: colors.red },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  chipOn: { backgroundColor: colors.blueSoft, borderColor: colors.blue },
  chipText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  button: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
  },
  buttonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  error: { color: colors.red, fontSize: 14 },
});
