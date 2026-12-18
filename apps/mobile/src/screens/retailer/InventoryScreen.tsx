import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { InventoryBatchRecord } from '@optiworld/shared';

import { AppHeader, RecordCard, ShopIdentity, SkeletonCard } from '../../components/shared';
import { createShopBatch, loadInventoryPage } from '../../services/feature-api';
import { readLocalCatalog } from '../../services/pos-sync';
import { colors } from '../../theme/colors';

const QUICK = [
  'Frames',
  'Lenses',
  'Single Vision',
  'Contact Lenses',
  'Sunglasses',
  'Other',
] as const;

type Sort = 'NAME' | 'STOCK' | 'PRICE';

export function InventoryScreen({
  onOpen,
  canEdit,
}: {
  onOpen: (batchId: string) => void;
  canEdit: boolean;
}): React.ReactElement {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<Sort>('NAME');
  const [lowStock, setLowStock] = useState(false);
  const [bestSelling, setBestSelling] = useState(false);
  const [mostProfitable, setMostProfitable] = useState(false);
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<InventoryBatchRecord[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [newCategory, setNewCategory] = useState<string>('Frames');
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState('1');
  const [threshold, setThreshold] = useState('5');
  const [cost, setCost] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    const result = await loadInventoryPage({
      q: query.trim(),
      category,
      lowStock,
      bestSelling,
      mostProfitable,
      archived,
      sort,
      page,
    });
    setRows(result.rows);
    setCategories(result.categories);
    setTotal(result.total);
    setError(null);
  }, [archived, bestSelling, category, lowStock, mostProfitable, page, query, sort]);

  useFocusEffect(
    useCallback(() => {
      void refresh().catch((caught: unknown) => {
        void readLocalCatalog()
          .then((catalog) => {
            if (catalog.batches.length === 0) {
              setRows([]);
              setError(caught instanceof Error ? caught.message : 'Inventory could not be loaded');
              return;
            }
            setRows(
              catalog.batches.map((batch) => ({
                id: batch.id,
                priceCode: batch.priceCode,
                prefix: batch.prefix,
                productName: batch.productName,
                brand: null,
                category: batch.category,
                salePrice: batch.salePrice,
                costPrice: null,
                stockQty: batch.stockQty,
                lowStockThreshold: batch.lowStockThreshold,
                lowStock: batch.stockQty <= batch.lowStockThreshold,
                outOfStock: batch.stockQty <= 0,
                prescriptionRequired: batch.prescriptionRequired ?? null,
                unitsSold: 0,
                profit: null,
                archivedAt: null,
                archiveReason: null,
                archivedBy: null,
              })),
            );
            setTotal(catalog.batches.length);
            setError(null);
          })
          .catch(() => {
            setRows([]);
            setError(caught instanceof Error ? caught.message : 'Inventory could not be loaded');
          });
      });
    }, [refresh]),
  );

  const pageCount = Math.max(1, Math.ceil(total / 20));

  return (
    <View style={styles.screen}>
      <AppHeader title="Inventory" />
      <ScrollView contentContainerStyle={styles.content}>
        <ShopIdentity />
        <TextInput
          onChangeText={(value) => {
            setQuery(value);
            setPage(1);
          }}
          placeholder="Name or code"
          placeholderTextColor={colors.ink3}
          style={styles.input}
          value={query}
        />
        <View style={styles.row}>
          {filters(canEdit).map((item) => {
            const id = item.id;
            const label = item.label;
            const on =
              (id === '' && !lowStock && !bestSelling && !mostProfitable && !archived) ||
              (id === 'low' && lowStock) ||
              (id === 'best' && bestSelling) ||
              (id === 'profit' && mostProfitable) ||
              (id === 'archived' && archived);
            return (
              <Pressable
                key={label}
                accessibilityRole="button"
                onPress={() => {
                  setLowStock(id === 'low');
                  setBestSelling(id === 'best');
                  setMostProfitable(id === 'profit');
                  setArchived(id === 'archived');
                  setPage(1);
                }}
                style={[styles.chip, on ? styles.chipOn : null]}
              >
                <Text style={on ? styles.chipOnText : styles.chipText}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.row}>
          {(['NAME', 'STOCK', 'PRICE'] as const).map((id) => (
            <Pressable
              key={id}
              accessibilityRole="button"
              onPress={() => {
                setSort(id);
                setPage(1);
              }}
              style={[styles.chip, sort === id ? styles.chipOn : null]}
            >
              <Text style={sort === id ? styles.chipOnText : styles.chipText}>
                {id === 'NAME' ? 'Name' : id === 'STOCK' ? 'Stock' : 'Price'}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setCategory('');
              setPage(1);
            }}
            style={[styles.chip, category === '' ? styles.chipOn : null]}
          >
            <Text style={category === '' ? styles.chipOnText : styles.chipText}>
              All categories
            </Text>
          </Pressable>
          {categories.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              onPress={() => {
                setCategory(name);
                setPage(1);
              }}
              style={[styles.chip, category === name ? styles.chipOn : null]}
            >
              <Text style={category === name ? styles.chipOnText : styles.chipText}>{name}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => setAdding((current) => !current)}
          style={styles.primary}
        >
          <Text style={styles.primaryText}>{adding ? 'Close form' : 'Add product'}</Text>
        </Pressable>
        {adding ? (
          <View style={styles.panel}>
            <TextInput
              onChangeText={setName}
              placeholder="Product name"
              placeholderTextColor={colors.ink3}
              style={styles.input}
              value={name}
            />
            <View style={styles.row}>
              <TextInput
                onChangeText={setPrefix}
                placeholder="Prefix"
                placeholderTextColor={colors.ink3}
                style={[styles.input, styles.grow]}
                value={prefix}
              />
              <TextInput
                onChangeText={setSuffix}
                placeholder="Suffix code"
                placeholderTextColor={colors.ink3}
                style={[styles.input, styles.grow]}
                value={suffix}
              />
            </View>
            <View style={styles.row}>
              {QUICK.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  onPress={() => setNewCategory(item)}
                  style={[styles.chip, newCategory === item ? styles.chipOn : null]}
                >
                  <Text style={newCategory === item ? styles.chipOnText : styles.chipText}>
                    {item}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              keyboardType="decimal-pad"
              onChangeText={setPrice}
              placeholder="Sale price"
              placeholderTextColor={colors.ink3}
              style={styles.input}
              value={price}
            />
            <TextInput
              keyboardType="number-pad"
              onChangeText={setQty}
              placeholder="Opening quantity"
              placeholderTextColor={colors.ink3}
              style={styles.input}
              value={qty}
            />
            <TextInput
              keyboardType="number-pad"
              onChangeText={setThreshold}
              placeholder="Low stock threshold"
              placeholderTextColor={colors.ink3}
              style={styles.input}
              value={threshold}
            />
            {canEdit ? (
              <TextInput
                keyboardType="decimal-pad"
                onChangeText={setCost}
                placeholder="Cost price"
                placeholderTextColor={colors.ink3}
                style={styles.input}
                value={cost}
              />
            ) : null}
            <Pressable
              accessibilityRole="button"
              style={styles.teal}
              onPress={() => {
                void createShopBatch({
                  prefix: prefix.trim(),
                  pricePart: suffix.trim(),
                  productName: name.trim(),
                  category: newCategory,
                  salePrice: price.trim(),
                  stockQty: Number(qty) || 0,
                  lowStockThreshold: Number(threshold) || 0,
                  ...(canEdit && cost.trim() ? { costPrice: cost.trim() } : {}),
                })
                  .then(async () => {
                    setName('');
                    setPrefix('');
                    setSuffix('');
                    setPrice('');
                    setQty('1');
                    setCost('');
                    setAdding(false);
                    setNotice('Product added.');
                    await refresh();
                  })
                  .catch((caught: unknown) =>
                    setNotice(
                      caught instanceof Error ? caught.message : 'The product could not be added',
                    ),
                  );
              }}
            >
              <Text style={styles.primaryText}>Save product</Text>
            </Pressable>
          </View>
        ) : null}
        {notice ? <Text style={styles.meta}>{notice}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {rows === null ? <SkeletonCard /> : null}
        {rows?.map((row) => (
          <RecordCard
            key={row.id}
            badge={
              row.outOfStock ? 'Out of stock' : row.lowStock ? 'Low' : `${row.stockQty} in stock`
            }
            lines={[
              `${row.priceCode} · ${row.category}`,
              `Sale ${rupee(row.salePrice)}`,
              ...(row.outOfStock ? [`Stock ${row.stockQty}`] : []),
            ]}
            onPress={() => onOpen(row.id)}
            title={row.productName}
            tone={row.outOfStock ? 'red' : row.lowStock ? 'amber' : 'teal'}
          />
        ))}
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            disabled={page <= 1}
            onPress={() => setPage(page - 1)}
            style={styles.chip}
          >
            <Text style={styles.chipText}>Previous</Text>
          </Pressable>
          <Text style={styles.meta}>
            Page {Math.min(page, pageCount)} · {total} products
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={page >= pageCount}
            onPress={() => setPage(page + 1)}
            style={styles.chip}
          >
            <Text style={styles.chipText}>Next</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function filters(canEdit: boolean): Array<{ id: string; label: string }> {
  const items = [
    { id: '', label: 'All' },
    { id: 'low', label: 'Low stock' },
    { id: 'best', label: 'Best selling' },
    { id: 'profit', label: 'Most profitable' },
    { id: 'archived', label: 'Archived' },
  ];
  return canEdit ? items : items.filter((item) => item.id !== 'profit');
}

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.canvas, flex: 1 },
  content: { gap: 10, padding: 12, paddingBottom: 32 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flex: 1, minWidth: 120 },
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
  chip: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { color: colors.ink2, fontSize: 14, fontWeight: '600' },
  chipOnText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  primary: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
  },
  teal: {
    alignItems: 'center',
    backgroundColor: colors.teal,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
  },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  panel: {
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  meta: { color: colors.ink2, fontSize: 14 },
  error: { color: colors.red, fontSize: 14 },
});
