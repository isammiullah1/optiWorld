import { useCallback, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { InventoryBatchRecord } from '@optiworld/shared';

import { AppHeader, RecordCard, ShopIdentity, SkeletonCard } from '../../components/shared';
import { createShopBatch, loadInventoryPage } from '../../services/feature-api';
import { readLocalCatalog } from '../../services/pos-sync';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';
import { MONEY, WHOLE } from '../../utils/field-issues';
import { nextFieldProps, type FieldRef, type NextFieldTarget } from '../../utils/next-field';
import { RevealScrollView, RevealSection } from '../../utils/reveal-section';

const QUICK = [
  'Frames',
  'Lenses',
  'Single Vision',
  'Contact Lenses',
  'Sunglasses',
  'Other',
] as const;

type Sort = 'NAME' | 'STOCK' | 'PRICE';

type PromptFilters = {
  category: string;
  lowStock: boolean;
  bestSelling: boolean;
  mostProfitable: boolean;
  archived: boolean;
  minPrice: string;
  maxPrice: string;
  minStock: string;
  maxStock: string;
  sort: Sort;
};

const EMPTY_PROMPT: PromptFilters = {
  category: '',
  lowStock: false,
  bestSelling: false,
  mostProfitable: false,
  archived: false,
  minPrice: '',
  maxPrice: '',
  minStock: '',
  maxStock: '',
  sort: 'NAME',
};

const SORTS: ReadonlyArray<{ id: Sort; label: string }> = [
  { id: 'NAME', label: 'Name' },
  { id: 'STOCK', label: 'Stock' },
  { id: 'PRICE', label: 'Price' },
];

const VISIBLE_TAGS = [
  { id: 'all', label: 'All' },
  { id: 'low', label: 'Low stock' },
  { id: 'best', label: 'Best selling' },
] as const;

const MORE_CATEGORY_LIMIT = 4;

type BatchFieldTone = 'identity' | 'code' | 'pricing' | 'stock' | 'category';

export function InventoryScreen({
  onOpen,
  canEdit,
}: {
  onOpen: (batchId: string) => void;
  canEdit: boolean;
}): React.ReactElement {
  const [query, setQuery] = useState('');
  const [applied, setApplied] = useState<PromptFilters>(EMPTY_PROMPT);
  const [draft, setDraft] = useState<PromptFilters>(EMPTY_PROMPT);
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
  const [brand, setBrand] = useState('');
  const [manualCode, setManualCode] = useState(false);
  const [priceCode, setPriceCode] = useState('');
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState('0');
  const [threshold, setThreshold] = useState('5');
  const [cost, setCost] = useState('');
  const [issues, setIssues] = useState<Record<string, string>>({});
  const nameRef = useRef<TextInput>(null);
  const prefixRef = useRef<TextInput>(null);
  const suffixRef = useRef<TextInput>(null);
  const priceCodeRef = useRef<TextInput>(null);
  const brandRef = useRef<TextInput>(null);
  const categoryRef = useRef<TextInput>(null);
  const priceRef = useRef<TextInput>(null);
  const qtyRef = useRef<TextInput>(null);
  const thresholdRef = useRef<TextInput>(null);
  const costRef = useRef<TextInput>(null);
  const minPriceRef = useRef<TextInput>(null);
  const maxPriceRef = useRef<TextInput>(null);
  const minStockRef = useRef<TextInput>(null);
  const maxStockRef = useRef<TextInput>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const screen = useWindowDimensions();
  const promptMaxHeight = Math.max(320, screen.height - 48);

  function inventoryIssues(): Record<string, string> {
    const next: Record<string, string> = {};
    if (!manualCode) {
      if (prefix.trim().length === 0) {
        next.prefix = 'Enter a prefix';
      } else if (prefix.trim().length > 12) {
        next.prefix = 'Prefix must be 12 characters or fewer.';
      }
    } else if (prefix.trim().length > 12) {
      next.prefix = 'Prefix must be 12 characters or fewer.';
    }
    if (manualCode) {
      if (priceCode.trim().length === 0) {
        next.priceCode = 'Enter a product code';
      } else if (priceCode.trim().length > 40) {
        next.priceCode = 'Product code must be 40 characters or fewer.';
      }
    } else if (suffix.trim().length === 0) {
      next.pricePart = 'Enter the price part of the code';
    } else if (suffix.trim().length > 24) {
      next.pricePart = 'Suffix code must be 24 characters or fewer.';
    }
    if (name.trim().length === 0) {
      next.productName = 'Enter a product name';
    } else if (name.trim().length > 160) {
      next.productName = 'Product name must be 160 characters or fewer.';
    }
    if (brand.trim().length > 80) {
      next.brand = 'Brand must be 80 characters or fewer.';
    }
    if (newCategory.trim().length === 0) {
      next.category = 'Enter a category';
    } else if (newCategory.trim().length > 40) {
      next.category = 'Category must be 40 characters or fewer.';
    }
    if (!MONEY.test(price.trim())) {
      next.salePrice = 'Enter a sale price';
    }
    if (cost.trim().length > 0 && !MONEY.test(cost.trim())) {
      next.costPrice = 'Enter a cost price';
    }
    if (!WHOLE.test(qty.trim())) {
      next.stockQty = 'Enter the opening quantity';
    } else if (Number(qty) > 1_000_000) {
      next.stockQty = 'Enter the opening quantity';
    }
    if (!WHOLE.test(threshold.trim())) {
      next.lowStockThreshold = 'Enter a threshold';
    } else if (Number(threshold) > 1_000_000) {
      next.lowStockThreshold = 'Enter a threshold';
    }
    return next;
  }

  const refresh = useCallback(async (): Promise<void> => {
    const minPrice = moneyOrUndefined(applied.minPrice);
    const maxPrice = moneyOrUndefined(applied.maxPrice);
    const minStock = numberOrUndefined(applied.minStock);
    const maxStock = numberOrUndefined(applied.maxStock);
    const result = await loadInventoryPage({
      q: query.trim(),
      category: applied.category,
      lowStock: applied.lowStock,
      bestSelling: applied.bestSelling,
      mostProfitable: applied.mostProfitable,
      archived: applied.archived,
      sort: applied.sort,
      page,
      ...(minPrice ? { minPrice } : {}),
      ...(maxPrice ? { maxPrice } : {}),
      ...(minStock !== undefined ? { minStock } : {}),
      ...(maxStock !== undefined ? { maxStock } : {}),
    });
    setRows(result.rows);
    setCategories(result.categories);
    setTotal(result.total);
    setError(null);
  }, [applied, page, query]);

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
  const visibleCategories = moreOpen ? categories : categories.slice(0, MORE_CATEGORY_LIMIT);
  const hiddenCategories = categories.slice(MORE_CATEGORY_LIMIT);
  const selectedHidden = hiddenCategories.includes(draft.category);
  const shownCategories =
    selectedHidden && !moreOpen ? [...visibleCategories, draft.category] : visibleCategories;

  function openFilters(): void {
    setDraft(applied);
    setMoreOpen(false);
    setFiltersOpen(true);
  }

  function closeFilters(): void {
    setDraft(applied);
    setMoreOpen(false);
    setFiltersOpen(false);
  }

  function applyDraft(): void {
    setPage(1);
    setApplied(draft);
    setFiltersOpen(false);
  }

  function applyVisibleTag(id: (typeof VISIBLE_TAGS)[number]['id']): void {
    const next: PromptFilters = {
      ...applied,
      category: '',
      lowStock: id === 'low',
      bestSelling: id === 'best',
      mostProfitable: false,
      archived: false,
    };
    setApplied(next);
    setDraft(next);
    setPage(1);
  }

  function selectPromptTag(next: Partial<PromptFilters>): void {
    setDraft((current) => ({
      ...current,
      category: '',
      lowStock: false,
      bestSelling: false,
      mostProfitable: false,
      archived: false,
      ...next,
    }));
  }

  const allOn =
    !applied.lowStock &&
    !applied.bestSelling &&
    !applied.mostProfitable &&
    !applied.archived &&
    applied.category === '';

  return (
    <View style={styles.screen}>
      <AppHeader title="Inventory" />
      <RevealScrollView contentContainerStyle={styles.content}>
        <ShopIdentity />
        <TextInput
          accessibilityLabel="Search inventory"
          onChangeText={(value) => {
            setQuery(value);
            setPage(1);
          }}
          placeholder="Name, product code, or brand"
          placeholderTextColor={colors.ink3}
          style={styles.input}
          value={query}
          {...nextFieldProps()}
        />
        <View style={styles.tagLine}>
          <View style={styles.tagGroup}>
            {VISIBLE_TAGS.map((item) => {
              const on =
                (item.id === 'all' && allOn) ||
                (item.id === 'low' && applied.lowStock) ||
                (item.id === 'best' && applied.bestSelling);
              return (
                <Pressable
                  key={item.label}
                  accessibilityRole="button"
                  onPress={() => applyVisibleTag(item.id)}
                  style={[styles.chip, on ? styles.chipOn : null]}
                >
                  <Text style={on ? styles.chipOnText : styles.chipText}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filters"
            onPress={openFilters}
            style={styles.filtersButton}
          >
            <View style={styles.hamburger}>
              <View style={styles.hamburgerLine} />
              <View style={styles.hamburgerLine} />
              <View style={styles.hamburgerLine} />
            </View>
            <Text style={styles.filtersButtonText}>Filters</Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => setAdding(true)}
          style={styles.primary}
        >
          <Text style={styles.primaryText}>Add product</Text>
        </Pressable>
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
      </RevealScrollView>
      <Modal
        animationType="fade"
        onRequestClose={() => setAdding(false)}
        transparent
        visible={adding}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.promptFill}
        >
          <Pressable
            accessibilityLabel="Close add batch prompt"
            onPress={() => setAdding(false)}
            style={styles.promptBackdrop}
          />
          <View
            accessibilityViewIsModal
            style={[styles.promptCard, styles.addBatchCard, { maxHeight: promptMaxHeight }]}
          >
            <View style={styles.promptHeader}>
              <Text accessibilityRole="header" style={styles.promptHeaderTitle}>
                ADD BATCH
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close add batch"
                onPress={() => setAdding(false)}
                style={styles.promptClose}
              >
                <Text style={styles.promptCloseMark}>×</Text>
              </Pressable>
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.promptBody}
            >
              <Field
                label="Product name"
                tone="identity"
                value={name}
                error={issues.productName}
                maxLength={160}
                inputRef={nameRef}
                nextField={[prefixRef, priceCodeRef, brandRef]}
                onChange={setName}
              />
              <View style={styles.row}>
                <View style={styles.grow}>
                  <Field
                    label="Prefix"
                    required={!manualCode}
                    tone="code"
                    value={prefix}
                    error={issues.prefix}
                    maxLength={12}
                    inputRef={prefixRef}
                    nextField={suffixRef}
                    onChange={setPrefix}
                  />
                </View>
                <View style={styles.grow}>
                  <Field
                    label="Suffix code"
                    required={!manualCode}
                    tone="code"
                    value={suffix}
                    error={issues.pricePart}
                    maxLength={24}
                    inputRef={suffixRef}
                    nextField={brandRef}
                    onChange={setSuffix}
                  />
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => setManualCode((current) => !current)}
                style={styles.batchCheck}
              >
                <Text style={styles.batchCheckText}>
                  {manualCode ? '☑' : '☐'} Set the product code manually
                </Text>
              </Pressable>
              <RevealSection open={manualCode}>
                <Field
                  label="Product code"
                  required
                  tone="code"
                  value={priceCode}
                  error={issues.priceCode}
                  maxLength={40}
                  inputRef={priceCodeRef}
                  nextField={brandRef}
                  onChange={setPriceCode}
                />
              </RevealSection>
              {manualCode ? null : (
                <Text style={styles.batchCodePreview}>
                  Product code:{' '}
                  {prefix.trim() || suffix.trim() ? `${prefix.trim()}${suffix.trim()}` : '—'}
                </Text>
              )}
              <Field
                label="Brand"
                tone="identity"
                value={brand}
                error={issues.brand}
                maxLength={80}
                inputRef={brandRef}
                nextField={categoryRef}
                onChange={setBrand}
              />
              <View style={styles.row}>
                {QUICK.map((item) => (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    onPress={() => setNewCategory(item)}
                    style={[styles.batchChip, newCategory === item ? styles.batchChipOn : null]}
                  >
                    <Text
                      style={newCategory === item ? styles.batchChipOnText : styles.batchChipText}
                    >
                      {item}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Field
                label="Category"
                tone="category"
                value={newCategory}
                error={issues.category}
                maxLength={40}
                inputRef={categoryRef}
                nextField={priceRef}
                onChange={setNewCategory}
              />
              <Field
                label="Sale price"
                tone="pricing"
                value={price}
                error={issues.salePrice}
                keyboard="decimal-pad"
                inputRef={priceRef}
                nextField={qtyRef}
                onChange={setPrice}
              />
              <Field
                label="Initial stock qty"
                tone="stock"
                value={qty}
                error={issues.stockQty}
                keyboard="number-pad"
                inputRef={qtyRef}
                nextField={thresholdRef}
                onChange={setQty}
              />
              <Field
                label="Low stock threshold"
                tone="stock"
                value={threshold}
                error={issues.lowStockThreshold}
                keyboard="number-pad"
                inputRef={thresholdRef}
                nextField={costRef}
                onChange={setThreshold}
              />
              {canEdit ? (
                <Field
                  label="Cost price"
                  tone="pricing"
                  value={cost}
                  error={issues.costPrice}
                  keyboard="decimal-pad"
                  inputRef={costRef}
                  onChange={setCost}
                />
              ) : null}
              <View style={styles.promptActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setAdding(false)}
                  style={styles.closePrompt}
                >
                  <Text style={styles.closePromptText}>Close</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  style={styles.teal}
                  onPress={() => {
                    const next = inventoryIssues();
                    setIssues(next);
                    if (Object.keys(next).length > 0) {
                      return;
                    }
                    void createShopBatch({
                      prefix: prefix.trim(),
                      pricePart: suffix.trim(),
                      priceCode: manualCode ? priceCode.trim() : `${prefix.trim()}${suffix.trim()}`,
                      manualPriceCode: manualCode,
                      productName: name.trim(),
                      brand: brand.trim(),
                      category: newCategory.trim(),
                      salePrice: price.trim(),
                      stockQty: Number(qty),
                      lowStockThreshold: Number(threshold),
                      ...(canEdit && cost.trim() ? { costPrice: cost.trim() } : {}),
                    })
                      .then(async () => {
                        setName('');
                        setPrefix('');
                        setSuffix('');
                        setPriceCode('');
                        setBrand('');
                        setPrice('');
                        setQty('0');
                        setCost('');
                        setIssues({});
                        setAdding(false);
                        setNotice('Product added.');
                        await refresh();
                      })
                      .catch((caught: unknown) =>
                        setNotice(
                          caught instanceof Error
                            ? caught.message
                            : 'The product could not be added',
                        ),
                      );
                  }}
                >
                  <Text style={styles.primaryText}>Add batch</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <Modal animationType="fade" onRequestClose={closeFilters} transparent visible={filtersOpen}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.promptFill}
        >
          <Pressable
            accessibilityLabel="Close filters"
            onPress={closeFilters}
            style={styles.promptBackdrop}
          />
          <View
            accessibilityViewIsModal
            style={[styles.promptCard, { maxHeight: promptMaxHeight }]}
          >
            <Text style={styles.promptTitle}>Filters</Text>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.promptBody}
            >
              <View style={styles.pair}>
                <View style={styles.grow}>
                  <Field
                    label="Price from"
                    value={draft.minPrice}
                    keyboard="decimal-pad"
                    inputRef={minPriceRef}
                    nextField={maxPriceRef}
                    onChange={(minPrice) => setDraft((current) => ({ ...current, minPrice }))}
                  />
                </View>
                <View style={styles.grow}>
                  <Field
                    label="Price up to"
                    value={draft.maxPrice}
                    keyboard="decimal-pad"
                    inputRef={maxPriceRef}
                    nextField={minStockRef}
                    onChange={(maxPrice) => setDraft((current) => ({ ...current, maxPrice }))}
                  />
                </View>
              </View>
              <View style={styles.pair}>
                <View style={styles.grow}>
                  <Field
                    label="Stock from"
                    value={draft.minStock}
                    keyboard="number-pad"
                    inputRef={minStockRef}
                    nextField={maxStockRef}
                    onChange={(minStock) =>
                      setDraft((current) => ({
                        ...current,
                        minStock: minStock.replace(/\D/g, '').slice(0, 7),
                      }))
                    }
                  />
                </View>
                <View style={styles.grow}>
                  <Field
                    label="Stock up to"
                    value={draft.maxStock}
                    keyboard="number-pad"
                    inputRef={maxStockRef}
                    onChange={(maxStock) =>
                      setDraft((current) => ({
                        ...current,
                        maxStock: maxStock.replace(/\D/g, '').slice(0, 7),
                      }))
                    }
                  />
                </View>
              </View>
              <Text style={styles.label}>Sort</Text>
              <View style={styles.row}>
                {SORTS.map((option) => (
                  <Pressable
                    key={option.id}
                    accessibilityRole="button"
                    onPress={() => setDraft((current) => ({ ...current, sort: option.id }))}
                    style={[styles.chip, draft.sort === option.id ? styles.chipOn : null]}
                  >
                    <Text style={draft.sort === option.id ? styles.chipOnText : styles.chipText}>
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.label}>Tags</Text>
              <View style={styles.row}>
                {canEdit ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => selectPromptTag({ mostProfitable: true })}
                    style={[styles.chip, draft.mostProfitable ? styles.chipOn : null]}
                  >
                    <Text style={draft.mostProfitable ? styles.chipOnText : styles.chipText}>
                      Most profitable
                    </Text>
                  </Pressable>
                ) : null}
                {shownCategories.map((name) => (
                  <Pressable
                    key={name}
                    accessibilityRole="button"
                    onPress={() => selectPromptTag({ category: name })}
                    style={[styles.chip, draft.category === name ? styles.chipOn : null]}
                  >
                    <Text style={draft.category === name ? styles.chipOnText : styles.chipText}>
                      {name}
                    </Text>
                  </Pressable>
                ))}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => selectPromptTag({ archived: true })}
                  style={[styles.chip, draft.archived ? styles.chipOn : null]}
                >
                  <Text style={draft.archived ? styles.chipOnText : styles.chipText}>Archived</Text>
                </Pressable>
                {hiddenCategories.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setMoreOpen((current) => !current)}
                    style={[styles.chip, selectedHidden || moreOpen ? styles.chipOn : null]}
                  >
                    <Text style={selectedHidden || moreOpen ? styles.chipOnText : styles.chipText}>
                      More
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <View style={styles.promptActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={closeFilters}
                  style={styles.closeFilters}
                >
                  <Text style={styles.closeFiltersText}>Close</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={applyDraft}
                  style={styles.applyFilters}
                >
                  <Text style={styles.applyFiltersText}>Apply filters</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function Field({
  label,
  value,
  error,
  maxLength,
  keyboard,
  required = false,
  tone,
  inputRef,
  nextField,
  onChange,
}: {
  label: string;
  value: string;
  error?: string;
  maxLength?: number;
  keyboard?: 'decimal-pad' | 'number-pad';
  required?: boolean;
  tone?: BatchFieldTone;
  inputRef?: FieldRef;
  nextField?: NextFieldTarget;
  onChange: (value: string) => void;
}): React.ReactElement {
  const shown = required ? `${label} *` : label;
  const look = tone ? batchFieldLook(tone) : null;
  return (
    <View style={{ gap: 4 }}>
      <Text style={look ? look.label : styles.meta}>{shown}</Text>
      <TextInput
        ref={inputRef}
        accessibilityLabel={required ? `${label}, required` : label}
        keyboardType={keyboard}
        maxLength={maxLength}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={colors.ink3}
        style={[look ? look.input : styles.input, error ? styles.inputBad : null]}
        value={value}
        {...nextFieldProps(nextField)}
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function numberOrUndefined(value: string): number | undefined {
  if (value.trim().length === 0) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : undefined;
}

function moneyOrUndefined(value: string): string | undefined {
  const trimmed = value.trim();
  return MONEY.test(trimmed) ? trimmed : undefined;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: 'transparent', flex: 1 },
  content: { gap: 10, padding: 12, paddingBottom: 32 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flex: 1, minWidth: 120 },
  tagLine: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  tagGroup: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filtersButton: {
    alignItems: 'center',
    backgroundColor: glass.chip,
    borderColor: glass.edge,
    borderRadius: glass.radiusInner,
    borderWidth: 1,
    flexDirection: 'row',
    flexShrink: 0,
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  hamburger: { gap: 3, justifyContent: 'center', width: 18 },
  hamburgerLine: { backgroundColor: colors.navy, borderRadius: 1, height: 2 },
  filtersButtonText: { color: colors.navy, fontSize: 16, fontWeight: '600' },
  label: { color: colors.ink2, fontSize: 12, fontWeight: '600' },
  promptFill: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  promptBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(26, 30, 46, 0.4)',
  },
  promptCard: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  addBatchCard: {
    backgroundColor: colors.white,
  },
  promptTitle: {
    backgroundColor: colors.navy,
    color: colors.white,
    fontSize: 18,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  promptHeader: {
    alignItems: 'center',
    backgroundColor: colors.navy,
    flexDirection: 'row',
    minHeight: 44,
    paddingLeft: 16,
    paddingRight: 4,
  },
  promptHeaderTitle: {
    color: colors.white,
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    paddingVertical: 12,
  },
  promptClose: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  promptCloseMark: {
    color: colors.white,
    fontSize: 26,
    fontWeight: '600',
    lineHeight: 28,
  },
  promptBody: { gap: 8, padding: 16, paddingBottom: 20 },
  promptActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  closePrompt: {
    alignItems: 'center',
    backgroundColor: colors.red,
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  closePromptText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  closeFilters: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  closeFiltersText: { color: colors.ink2, fontSize: 14, fontWeight: '600' },
  applyFilters: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  applyFiltersText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  batchCheck: {
    backgroundColor: colors.blueSoft,
    borderColor: colors.blue,
    borderRadius: 8,
    borderWidth: 1.5,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  batchCheckText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  batchCodePreview: {
    backgroundColor: colors.blueSoft,
    borderColor: colors.blue,
    borderRadius: 8,
    borderWidth: 1.5,
    color: colors.ink,
    fontSize: 14,
    fontWeight: '500',
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  batchInput: {
    backgroundColor: colors.white,
    borderRadius: 8,
    borderWidth: 1.5,
    color: colors.ink,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  batchInputIdentity: {
    backgroundColor: colors.navySoft,
    borderColor: colors.navy,
  },
  batchInputCode: {
    backgroundColor: colors.blueSoft,
    borderColor: colors.blue,
  },
  batchInputPricing: {
    backgroundColor: colors.tealSoft,
    borderColor: colors.teal,
  },
  batchInputStock: {
    backgroundColor: colors.amberSoft,
    borderColor: colors.amber,
  },
  batchInputCategory: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderWidth: 2,
  },
  batchLabelIdentity: { color: colors.navy, fontSize: 14, fontWeight: '600' },
  batchLabelCode: { color: colors.blue, fontSize: 14, fontWeight: '600' },
  batchLabelPricing: { color: colors.teal, fontSize: 14, fontWeight: '600' },
  batchLabelStock: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  batchLabelCategory: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  batchChip: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 2,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  batchChipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  batchChipText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  batchChipOnText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  input: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radiusInner,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  inputBad: { borderColor: colors.red },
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
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  meta: { color: colors.ink2, fontSize: 14 },
  error: { color: colors.red, fontSize: 14 },
});

function batchFieldLook(tone: BatchFieldTone): {
  input: Array<(typeof styles)[keyof typeof styles]>;
  label: (typeof styles)[keyof typeof styles];
} {
  switch (tone) {
    case 'identity':
      return {
        input: [styles.batchInput, styles.batchInputIdentity],
        label: styles.batchLabelIdentity,
      };
    case 'code':
      return {
        input: [styles.batchInput, styles.batchInputCode],
        label: styles.batchLabelCode,
      };
    case 'pricing':
      return {
        input: [styles.batchInput, styles.batchInputPricing],
        label: styles.batchLabelPricing,
      };
    case 'stock':
      return {
        input: [styles.batchInput, styles.batchInputStock],
        label: styles.batchLabelStock,
      };
    case 'category':
      return {
        input: [styles.batchInput, styles.batchInputCategory],
        label: styles.batchLabelCategory,
      };
  }
}
