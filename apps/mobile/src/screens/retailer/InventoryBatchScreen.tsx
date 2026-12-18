import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { format, parseISO } from 'date-fns';
import {
  STOCK_ADJUST_REASONS,
  type AdjustStockRequest,
  type InventoryDetail,
} from '@optiworld/shared';

import { AppHeader, SkeletonCard } from '../../components/shared';
import {
  adjustShopStock,
  loadInventoryDetail,
  restoreShopBatch,
  updateShopBatch,
} from '../../services/feature-api';
import { colors } from '../../theme/colors';

const REASONS: Record<(typeof STOCK_ADJUST_REASONS)[number], string> = {
  RECEIVED: 'Received',
  DAMAGED: 'Damaged',
  CORRECTION: 'Correction',
};

const MOVEMENT: Record<InventoryDetail['movements'][number]['type'], string> = {
  OPENING: 'Opening',
  SALE: 'Sale',
  RECEIVED: 'Received',
  DAMAGED: 'Damaged',
  LOST: 'Lost',
  CORRECTION: 'Correction',
};

export function InventoryBatchScreen({
  batchId,
  isOwner,
  onBack,
}: {
  batchId: string;
  isOwner: boolean;
  onBack: () => void;
}): React.ReactElement {
  const [detail, setDetail] = useState<InventoryDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<(typeof STOCK_ADJUST_REASONS)[number]>('RECEIVED');
  const [direction, setDirection] = useState<'ADD' | 'REMOVE'>('ADD');
  const [quantity, setQuantity] = useState('1');
  const [costPrice, setCostPrice] = useState('');
  const [note, setNote] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [threshold, setThreshold] = useState('');
  const [restockReason, setRestockReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    const next = await loadInventoryDetail(batchId);
    setDetail(next);
    setSalePrice(next.batch.salePrice);
    setThreshold(String(next.batch.lowStockThreshold));
    setError(null);
  }, [batchId]);

  useEffect(() => {
    void refresh().catch((caught: unknown) =>
      setError(caught instanceof Error ? caught.message : 'This product could not be loaded'),
    );
  }, [refresh]);

  if (!detail && !error) {
    return (
      <View style={styles.screen}>
        <AppHeader title="Stock" onBack={onBack} />
        <View style={styles.pad}>
          <SkeletonCard />
        </View>
      </View>
    );
  }

  const batch = detail?.batch;
  const archived = Boolean(batch?.archivedAt);

  return (
    <View style={styles.screen}>
      <AppHeader title={batch?.productName ?? 'Stock'} onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {batch ? (
          <>
            <Text style={styles.meta}>
              {batch.priceCode}
              {batch.brand ? ` · ${batch.brand}` : ''} · {batch.category}
            </Text>
            {archived ? (
              <Text style={styles.banner}>
                Archived{batch.archiveReason ? `: ${batch.archiveReason}` : ''}
                {batch.archivedBy ? ` · ${batch.archivedBy}` : ''}
              </Text>
            ) : null}
            <View style={styles.grid}>
              <Tile
                label="Current stock"
                value={
                  batch.outOfStock ? `${batch.stockQty} · Out of stock` : String(batch.stockQty)
                }
                tone={batch.outOfStock ? colors.redSoft : colors.blueSoft}
              />
              <Tile label="Stock acquired" value={String(detail?.acquiredQty ?? 0)} />
              <Tile label="Damaged" value={String(detail?.damagedQty ?? 0)} tone={colors.redSoft} />
              <Tile label="Sold" value={String(detail?.soldQty ?? 0)} tone={colors.tealSoft} />
              <Tile label="Sale price" value={rupee(batch.salePrice)} tone={colors.tealSoft} />
              <Tile label="Low stock at" value={String(batch.lowStockThreshold)} />
              {isOwner && batch.costPrice ? (
                <Tile label="Average cost" value={rupee(batch.costPrice)} />
              ) : null}
              <Tile
                label="Total sales"
                value={rupee(detail?.saleTotal ?? '0')}
                tone={colors.tealSoft}
              />
              {isOwner && detail?.soldProfit ? (
                <Tile label="Sold profit" value={rupee(detail.soldProfit)} />
              ) : null}
            </View>
            {detail && detail.wholesalers.length > 0 ? (
              <Text style={styles.meta}>
                Supplied with {detail.wholesalers.map((row) => row.name).join(', ')}
              </Text>
            ) : null}
            {detail && detail.damagedEntries.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.section}>Damaged stock</Text>
                {detail.damagedEntries.map((entry) => (
                  <Text key={entry.id} style={styles.meta}>
                    {format(parseISO(entry.occurredAt), 'd MMM yyyy')} · {entry.quantity}
                    {entry.enteredBy ? ` · ${entry.enteredBy}` : ''}
                    {entry.reason ? ` · ${entry.reason}` : ''}
                  </Text>
                ))}
              </View>
            ) : null}
            {isOwner && detail && detail.costReceipts.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.section}>Cost receipts</Text>
                {detail.costReceipts.map((receipt) => (
                  <Text key={receipt.id} style={styles.meta}>
                    {format(parseISO(receipt.occurredAt), 'd MMM yyyy')} · {receipt.kind} ·{' '}
                    {receipt.quantity}
                    {receipt.unitCost ? ` · ${rupee(receipt.unitCost)}` : ''}
                  </Text>
                ))}
              </View>
            ) : null}
            {isOwner && detail && detail.movements.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.section}>Stock movement</Text>
                {detail.movements.map((movement) => (
                  <View key={movement.id} style={styles.move}>
                    <Text style={styles.body}>
                      {movement.quantityChange === 0 && movement.note
                        ? 'Price update'
                        : MOVEMENT[movement.type]}
                      {' · '}
                      {format(parseISO(movement.occurredAt), 'd MMM yyyy')}
                    </Text>
                    <Text style={movement.quantityChange < 0 ? styles.down : styles.up}>
                      {movement.quantityChange > 0
                        ? `+${movement.quantityChange}`
                        : String(movement.quantityChange)}
                      {' · balance '}
                      {movement.balance}
                    </Text>
                    <Text style={styles.meta}>
                      {movement.changedBy ?? '—'}
                      {movement.note ? ` · ${movement.note}` : ''}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            {archived ? (
              <View style={styles.card}>
                <Text style={styles.section}>Restock</Text>
                <TextInput
                  onChangeText={setRestockReason}
                  placeholder="Reason"
                  placeholderTextColor={colors.ink3}
                  style={styles.input}
                  value={restockReason}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  style={styles.teal}
                  onPress={() => {
                    if (restockReason.trim().length === 0) {
                      setNotice('Enter the reason.');
                      return;
                    }
                    setBusy(true);
                    void restoreShopBatch(batch.id, restockReason.trim())
                      .then(() => refresh())
                      .then(() => {
                        setRestockReason('');
                        setNotice('The product is back on the live list.');
                      })
                      .catch((caught: unknown) =>
                        setNotice(caught instanceof Error ? caught.message : 'Restock failed'),
                      )
                      .finally(() => setBusy(false));
                  }}
                >
                  <Text style={styles.buttonText}>Restock</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.card}>
                  <Text style={styles.section}>Adjust stock</Text>
                  <View style={styles.row}>
                    {STOCK_ADJUST_REASONS.map((item) => (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        onPress={() => setReason(item)}
                        style={[styles.chip, reason === item ? styles.chipOn : null]}
                      >
                        <Text style={styles.chipText}>{REASONS[item]}</Text>
                      </Pressable>
                    ))}
                  </View>
                  {reason === 'CORRECTION' ? (
                    <View style={styles.row}>
                      {(['ADD', 'REMOVE'] as const).map((item) => (
                        <Pressable
                          key={item}
                          accessibilityRole="button"
                          onPress={() => setDirection(item)}
                          style={[styles.chip, direction === item ? styles.chipOn : null]}
                        >
                          <Text style={styles.chipText}>{item === 'ADD' ? 'Add' : 'Remove'}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  <TextInput
                    keyboardType="number-pad"
                    onChangeText={setQuantity}
                    placeholder="Quantity"
                    placeholderTextColor={colors.ink3}
                    style={styles.input}
                    value={quantity}
                  />
                  {reason === 'RECEIVED' && isOwner ? (
                    <TextInput
                      keyboardType="decimal-pad"
                      onChangeText={setCostPrice}
                      placeholder="Cost price"
                      placeholderTextColor={colors.ink3}
                      style={styles.input}
                      value={costPrice}
                    />
                  ) : null}
                  <TextInput
                    onChangeText={setNote}
                    placeholder="Note"
                    placeholderTextColor={colors.ink3}
                    style={styles.input}
                    value={note}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    style={styles.primary}
                    onPress={() => {
                      const amount = Number(quantity);
                      if (!Number.isInteger(amount) || amount < 1) {
                        setNotice('Enter a whole quantity.');
                        return;
                      }
                      const input: AdjustStockRequest = {
                        reason,
                        quantity: amount,
                        ...(reason === 'CORRECTION' ? { direction } : {}),
                        ...(reason === 'RECEIVED' && isOwner && costPrice.trim()
                          ? { costPrice: costPrice.trim() }
                          : {}),
                        ...(note.trim() ? { note: note.trim() } : {}),
                      };
                      setBusy(true);
                      void adjustShopStock(batch.id, input)
                        .then((next) => {
                          setDetail(next);
                          setQuantity('1');
                          setNote('');
                          setCostPrice('');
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
                </View>
                <View style={styles.card}>
                  <Text style={styles.section}>Sale price</Text>
                  <TextInput
                    keyboardType="decimal-pad"
                    onChangeText={setSalePrice}
                    placeholder="Sale price"
                    placeholderTextColor={colors.ink3}
                    style={styles.input}
                    value={salePrice}
                  />
                  <TextInput
                    keyboardType="number-pad"
                    onChangeText={setThreshold}
                    placeholder="Low stock threshold"
                    placeholderTextColor={colors.ink3}
                    style={styles.input}
                    value={threshold}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    style={styles.teal}
                    onPress={() => {
                      setBusy(true);
                      void updateShopBatch(batch.id, {
                        salePrice: salePrice.trim(),
                        lowStockThreshold: Number(threshold),
                      })
                        .then(() => refresh())
                        .then(() => setNotice('Sale price saved.'))
                        .catch((caught: unknown) =>
                          setNotice(
                            caught instanceof Error
                              ? caught.message
                              : 'The price could not be saved',
                          ),
                        )
                        .finally(() => setBusy(false));
                    }}
                  >
                    <Text style={styles.buttonText}>Save price</Text>
                  </Pressable>
                </View>
              </>
            )}
            {notice ? <Text style={styles.meta}>{notice}</Text> : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Tile({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}): React.ReactElement {
  return (
    <View style={[styles.tile, tone ? { backgroundColor: tone } : null]}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.meta}>{label}</Text>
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

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.canvas, flex: 1 },
  pad: { padding: 12 },
  content: { gap: 12, padding: 12, paddingBottom: 32 },
  meta: { color: colors.ink2, fontSize: 14 },
  body: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  error: { color: colors.red, fontSize: 14 },
  banner: {
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    padding: 12,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 72,
    padding: 12,
  },
  tileValue: { color: colors.navy, fontSize: 18, fontWeight: '700' },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  section: { color: colors.navy, fontSize: 16, fontWeight: '700' },
  move: { borderTopColor: colors.line, borderTopWidth: 1, gap: 2, paddingTop: 8 },
  up: { color: colors.teal, fontSize: 14, fontWeight: '600' },
  down: { color: colors.red, fontSize: 14, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  chipOn: { backgroundColor: colors.blueSoft, borderColor: colors.blue },
  chipText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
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
  buttonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
});
