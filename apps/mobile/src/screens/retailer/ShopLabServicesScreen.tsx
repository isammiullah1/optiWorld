import { useCallback, useRef, useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { ShopLabService } from '@optiworld/shared';

import { AppHeader } from '../../components/shared';
import { loadShopLabServices, saveShopLabService } from '../../services/feature-api';
import { colors } from '../../theme/colors';
import { nextFieldProps } from '../../utils/next-field';
import { RevealScrollView } from '../../utils/reveal-section';

export function ShopLabServicesScreen({
  canEdit,
  onBack,
}: {
  canEdit: boolean;
  onBack: () => void;
}): ReactElement {
  const [rows, setRows] = useState<ShopLabService[] | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const nameRef = useRef<TextInput>(null);
  const priceRef = useRef<TextInput>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    void loadShopLabServices()
      .then((next) => {
        setRows(next);
        setError(null);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : 'Lab services could not be loaded.');
      });
  }, []);

  useFocusEffect(reload);

  return (
    <View style={styles.screen}>
      <AppHeader title="Lab services" onBack={onBack} />
      <RevealScrollView contentContainerStyle={styles.body}>
        <Text style={styles.intro}>
          These jobs and prices are filled in on the bill. You can still change the price on that
          bill. The amount is lab expense, not part of the customer total.
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {(rows ?? []).map((row) => (
          <ServiceRow
            key={row.id}
            row={row}
            canEdit={canEdit}
            onSave={async (next) => {
              await saveShopLabService(row.id, next);
              reload();
            }}
          />
        ))}
        {canEdit ? (
          <View style={styles.add}>
            <Text style={styles.label}>New job</Text>
            <TextInput
              ref={nameRef}
              accessibilityLabel="New lab job"
              value={name}
              onChangeText={(value) => {
                setName(value);
                setNameError(null);
              }}
              style={[styles.input, nameError ? styles.inputBad : null]}
              {...nextFieldProps(priceRef)}
            />
            {nameError ? <Text style={styles.fieldError}>{nameError}</Text> : null}
            <Text style={styles.label}>Price</Text>
            <TextInput
              ref={priceRef}
              accessibilityLabel="New lab job price"
              value={price}
              onChangeText={(value) => {
                setPrice(value);
                setPriceError(null);
              }}
              keyboardType="decimal-pad"
              style={[styles.input, priceError ? styles.inputBad : null]}
              {...nextFieldProps()}
            />
            {priceError ? <Text style={styles.fieldError}>{priceError}</Text> : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (name.trim().length === 0 || !/^\d{1,10}(\.\d{1,2})?$/.test(price.trim())) {
                  setNameError(name.trim().length === 0 ? 'Enter a job name and a price.' : null);
                  setPriceError(
                    !/^\d{1,10}(\.\d{1,2})?$/.test(price.trim())
                      ? 'Enter a job name and a price.'
                      : null,
                  );
                  setError('Enter a job name and a price.');
                  return;
                }
                void saveShopLabService(null, {
                  name: name.trim(),
                  price: price.trim(),
                  isActive: true,
                })
                  .then(() => {
                    setName('');
                    setPrice('');
                    reload();
                  })
                  .catch((caught: unknown) => {
                    setError(
                      caught instanceof Error ? caught.message : 'The lab job could not be added.',
                    );
                  });
              }}
              style={styles.addButton}
            >
              <Text style={styles.addText}>Add job</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.intro}>The shop owner edits these prices.</Text>
        )}
      </RevealScrollView>
    </View>
  );
}

function ServiceRow({
  row,
  canEdit,
  onSave,
}: {
  row: ShopLabService;
  canEdit: boolean;
  onSave: (input: { name: string; price: string; isActive: boolean }) => Promise<void>;
}): ReactElement {
  const [price, setPrice] = useState(row.price);
  const [priceError, setPriceError] = useState<string | null>(null);
  return (
    <View style={styles.card}>
      <Text style={styles.name}>{row.name}</Text>
      <TextInput
        accessibilityLabel={`${row.name} price`}
        editable={canEdit}
        value={price}
        {...nextFieldProps()}
        onChangeText={(value) => {
          setPrice(value);
          setPriceError(null);
        }}
        onBlur={() => {
          if (!canEdit || price === row.price) {
            return;
          }
          if (!/^\d{1,10}(\.\d{1,2})?$/.test(price.trim())) {
            setPriceError('Enter a job name and a price.');
            return;
          }
          setPriceError(null);
          void onSave({ name: row.name, price: price.trim(), isActive: row.isActive }).catch(() =>
            setPrice(row.price),
          );
        }}
        keyboardType="decimal-pad"
        style={[styles.input, priceError ? styles.inputBad : null]}
      />
      {priceError ? <Text style={styles.fieldError}>{priceError}</Text> : null}
      <View style={styles.switchRow}>
        <Text style={styles.label}>Shown on the bill</Text>
        <Switch
          accessibilityLabel={`${row.name} shown on the bill`}
          disabled={!canEdit}
          value={row.isActive}
          onValueChange={(next) => {
            void onSave({ name: row.name, price, isActive: next }).catch(() => undefined);
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  body: { padding: 12, gap: 12, paddingBottom: 32 },
  intro: { color: colors.ink2, fontSize: 14 },
  error: { color: colors.red, backgroundColor: colors.redSoft, padding: 10, borderRadius: 8 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  name: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  label: { color: colors.ink2, fontSize: 13 },
  input: {
    minHeight: 44,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: colors.white,
    color: colors.ink,
    paddingHorizontal: 12,
  },
  inputBad: { borderColor: colors.red },
  fieldError: { color: colors.red, fontSize: 14 },
  switchRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  add: {
    backgroundColor: colors.blueSoft,
    borderColor: colors.blue,
    borderRadius: 12,
    borderWidth: 2,
    gap: 8,
    padding: 12,
  },
  addButton: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 8,
    minHeight: 44,
    justifyContent: 'center',
  },
  addText: { color: colors.white, fontWeight: '600' },
});
