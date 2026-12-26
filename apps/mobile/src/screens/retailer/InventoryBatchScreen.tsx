import { useCallback, useEffect, useRef, useState } from 'react';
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
import { format, parseISO } from 'date-fns';
import {
  AdjustStockSchema,
  STOCK_ADJUST_REASONS,
  UpdateInventorySchema,
  type AdjustStockRequest,
  type CostReceipt,
  type DamagedEntry,
  type InventoryDetail,
} from '@optiworld/shared';

import { AppHeader, AppIcon, SkeletonCard } from '../../components/shared';
import {
  adjustShopStock,
  loadInventoryDetail,
  restoreShopBatch,
  updateShopBatch,
} from '../../services/feature-api';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';
import { issuesFromZod, MONEY, WHOLE } from '../../utils/field-issues';
import { nextFieldProps } from '../../utils/next-field';
import { RevealScrollView, RevealSection } from '../../utils/reveal-section';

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

const MOVE_TILE_BACKGROUNDS = [glass.tileAmber, glass.tileWork, glass.tileNavy] as const;
const LIST_TILE_BACKGROUNDS = MOVE_TILE_BACKGROUNDS;

export function InventoryBatchScreen({
  batchId,
  isOwner,
  onBack,
}: {
  batchId: string;
  isOwner: boolean;
  onBack: () => void;
}): React.ReactElement {
  const screen = useWindowDimensions();
  const promptMaxHeight = Math.max(320, screen.height - 48);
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
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [priceOpen, setPriceOpen] = useState(false);
  const [stockOpen, setStockOpen] = useState(false);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const [damagedOpen, setDamagedOpen] = useState(false);
  const salePriceRef = useRef<TextInput>(null);
  const thresholdRef = useRef<TextInput>(null);
  const quantityRef = useRef<TextInput>(null);
  const costPriceRef = useRef<TextInput>(null);
  const noteRef = useRef<TextInput>(null);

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

  function openPricePrompt(): void {
    if (detail) {
      setSalePrice(detail.batch.salePrice);
      setThreshold(String(detail.batch.lowStockThreshold));
    }
    setFieldError(null);
    setPriceOpen(true);
  }

  function closePricePrompt(): void {
    if (detail) {
      setSalePrice(detail.batch.salePrice);
      setThreshold(String(detail.batch.lowStockThreshold));
    }
    setFieldError(null);
    setPriceOpen(false);
  }

  function openStockPrompt(): void {
    setReason('RECEIVED');
    setDirection('ADD');
    setQuantity('1');
    setCostPrice('');
    setNote('');
    setFieldError(null);
    setStockOpen(true);
  }

  function closeStockPrompt(): void {
    setReason('RECEIVED');
    setDirection('ADD');
    setQuantity('1');
    setCostPrice('');
    setNote('');
    setFieldError(null);
    setStockOpen(false);
  }

  function saveStock(batch: InventoryDetail['batch']): void {
    const amount = Number(quantity);
    if (!WHOLE.test(quantity.trim()) || !Number.isInteger(amount) || amount < 1) {
      setFieldError('Enter a quantity greater than zero');
      return;
    }
    if (amount > 1_000_000) {
      setFieldError('Enter a quantity greater than zero');
      return;
    }
    if (reason === 'RECEIVED' && isOwner && !MONEY.test(costPrice.trim())) {
      setFieldError('Enter the cost price for the stock received');
      return;
    }
    const input: AdjustStockRequest = {
      reason,
      quantity: amount,
      ...(reason === 'CORRECTION' ? { direction } : {}),
      ...(reason === 'RECEIVED' && isOwner ? { costPrice: costPrice.trim() } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    const parsed = AdjustStockSchema.safeParse(input);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Check the stock details.');
      return;
    }
    setFieldError(null);
    setBusy(true);
    void adjustShopStock(batch.id, parsed.data)
      .then((next) => {
        setDetail(next);
        setQuantity('1');
        setNote('');
        setCostPrice('');
        setStockOpen(false);
        setNotice('Stock updated.');
      })
      .catch((caught: unknown) =>
        setNotice(caught instanceof Error ? caught.message : 'Stock could not be updated'),
      )
      .finally(() => setBusy(false));
  }

  function savePrice(batch: InventoryDetail['batch']): void {
    const parsed = UpdateInventorySchema.safeParse({
      salePrice: salePrice.trim(),
      lowStockThreshold: Number(threshold),
    });
    if (!MONEY.test(salePrice.trim())) {
      setFieldError('Enter a sale price');
      return;
    }
    if (!WHOLE.test(threshold.trim())) {
      setFieldError('Enter a threshold');
      return;
    }
    if (!parsed.success) {
      const first = issuesFromZod(parsed.error);
      setFieldError(first.salePrice ?? first.lowStockThreshold ?? 'Enter a sale price');
      return;
    }
    setFieldError(null);
    setBusy(true);
    void updateShopBatch(batch.id, parsed.data)
      .then(() => refresh())
      .then(() => {
        setPriceOpen(false);
        setNotice('Sale price saved.');
      })
      .catch((caught: unknown) =>
        setNotice(caught instanceof Error ? caught.message : 'The price could not be saved'),
      )
      .finally(() => setBusy(false));
  }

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
      <AppHeader title={batch?.productName ?? 'Stock'} onBack={onBack} icon="inventory" />
      <RevealScrollView contentContainerStyle={styles.content}>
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
              <Tile
                label="Damaged"
                value={String(detail?.damagedQty ?? 0)}
                tone={colors.redSoft}
                action={{
                  label: 'View Damaged Stock Records',
                  tone: 'red',
                  onPress: () => setDamagedOpen(true),
                }}
              />
              <Tile label="Sold" value={String(detail?.soldQty ?? 0)} tone={colors.tealSoft} />
              <Tile label="Sale price" value={rupee(batch.salePrice)} tone={colors.tealSoft} />
              <Tile label="Low stock at" value={String(batch.lowStockThreshold)} />
              {isOwner && batch.costPrice ? (
                <Tile
                  label="Average cost"
                  value={rupee(batch.costPrice)}
                  hint={
                    detail?.lastCostPrice
                      ? `Last cost price ${rupee(detail.lastCostPrice)}`
                      : undefined
                  }
                  action={{
                    label: 'View receipts',
                    tone: 'navy',
                    onPress: () => setReceiptsOpen(true),
                  }}
                />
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
            {!archived ? (
              <View style={styles.adjustRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Adjust sale price"
                  onPress={openPricePrompt}
                  style={styles.priceButton}
                >
                  <View style={styles.priceMark}>
                    <Text style={styles.priceMarkText}>₨</Text>
                  </View>
                  <Text style={styles.adjustButtonText}>Adjust sale price</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Adjust stock"
                  onPress={openStockPrompt}
                  style={styles.stockButton}
                >
                  <AppIcon color={colors.white} name="inventory" size={18} />
                  <Text style={styles.adjustButtonText}>Adjust stock</Text>
                </Pressable>
              </View>
            ) : null}
            {isOwner && detail ? (
              <View style={styles.moveList}>
                <View style={styles.moveHeading}>
                  <AppIcon color={colors.white} name="inventory" size={18} />
                  <Text accessibilityRole="header" style={styles.moveHeadingText}>
                    Stock movement
                  </Text>
                </View>
                {detail.movements.length === 0 ? (
                  <Text style={styles.moveEmpty}>No stock movements yet.</Text>
                ) : (
                  detail.movements.map((movement, index) => {
                    const typeLabel =
                      movement.quantityChange === 0 && movement.note
                        ? 'Price update'
                        : MOVEMENT[movement.type];
                    const qtyLabel =
                      movement.quantityChange > 0
                        ? `+${movement.quantityChange}`
                        : String(movement.quantityChange);
                    return (
                      <View
                        key={movement.id}
                        style={[
                          styles.moveTile,
                          {
                            backgroundColor:
                              MOVE_TILE_BACKGROUNDS[index % MOVE_TILE_BACKGROUNDS.length],
                          },
                        ]}
                      >
                        <Text style={styles.body}>{typeLabel}</Text>
                        <View style={styles.moveMeta}>
                          <MoveValue
                            label="Date"
                            value={format(parseISO(movement.occurredAt), 'd MMM yyyy')}
                          />
                          <MoveValue label="Type" value={typeLabel} />
                          <MoveValue label="Changed by" value={movement.changedBy ?? '—'} />
                          <MoveValue
                            label="Qty change"
                            value={qtyLabel}
                            tone={movement.quantityChange < 0 ? colors.red : colors.teal}
                          />
                          <MoveValue label="Running balance" value={String(movement.balance)} />
                        </View>
                        {movement.note ? <Text style={styles.meta}>{movement.note}</Text> : null}
                      </View>
                    );
                  })
                )}
              </View>
            ) : null}
            {archived ? (
              <View style={styles.card}>
                <Text style={styles.section}>Restock</Text>
                <TextInput
                  maxLength={500}
                  onChangeText={setRestockReason}
                  placeholder="Reason"
                  placeholderTextColor={colors.ink3}
                  style={styles.input}
                  value={restockReason}
                  {...nextFieldProps()}
                />
                {fieldError ? <Text style={styles.error}>{fieldError}</Text> : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  style={styles.teal}
                  onPress={() => {
                    if (restockReason.trim().length === 0) {
                      setFieldError('Enter the reason.');
                      setNotice(null);
                      return;
                    }
                    if (restockReason.trim().length > 500) {
                      setFieldError('Enter the reason.');
                      return;
                    }
                    setFieldError(null);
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
            ) : null}
            {notice ? <Text style={styles.meta}>{notice}</Text> : null}
          </>
        ) : null}
      </RevealScrollView>
      <Modal animationType="fade" onRequestClose={closePricePrompt} transparent visible={priceOpen}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.promptFill}
        >
          <Pressable
            accessibilityLabel="Close adjust sale price"
            onPress={closePricePrompt}
            style={styles.promptBackdrop}
          />
          <View
            accessibilityViewIsModal
            style={[styles.promptCard, { maxHeight: promptMaxHeight }]}
          >
            <Text style={styles.promptTitle}>Adjust sale price</Text>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.promptBody}
            >
              <TextInput
                ref={salePriceRef}
                accessibilityLabel="Sale price"
                keyboardType="decimal-pad"
                onChangeText={setSalePrice}
                placeholder="Sale price"
                placeholderTextColor={colors.ink3}
                style={styles.input}
                value={salePrice}
                {...nextFieldProps(thresholdRef)}
              />
              <TextInput
                ref={thresholdRef}
                accessibilityLabel="Low stock threshold"
                keyboardType="number-pad"
                onChangeText={setThreshold}
                placeholder="Low stock threshold"
                placeholderTextColor={colors.ink3}
                style={styles.input}
                value={threshold}
                {...nextFieldProps()}
              />
              {fieldError ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {fieldError}
                </Text>
              ) : null}
              <View style={styles.promptActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={closePricePrompt}
                  style={styles.closePrompt}
                >
                  <Text style={styles.closePromptText}>Close</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy || !batch}
                  style={styles.savePrompt}
                  onPress={() => {
                    if (batch) {
                      savePrice(batch);
                    }
                  }}
                >
                  <Text style={styles.buttonText}>Save price</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <Modal animationType="fade" onRequestClose={closeStockPrompt} transparent visible={stockOpen}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.promptFill}
        >
          <Pressable
            accessibilityLabel="Close adjust stock"
            onPress={closeStockPrompt}
            style={styles.promptBackdrop}
          />
          <View
            accessibilityViewIsModal
            style={[styles.promptCard, { maxHeight: promptMaxHeight }]}
          >
            <Text style={styles.promptTitle}>Adjust stock</Text>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.promptBody}
            >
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
              <RevealSection open={reason === 'CORRECTION'}>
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
              </RevealSection>
              <TextInput
                ref={quantityRef}
                accessibilityLabel="Quantity"
                keyboardType="number-pad"
                onChangeText={setQuantity}
                placeholder="Quantity"
                placeholderTextColor={colors.ink3}
                style={[styles.input, fieldError ? styles.inputBad : null]}
                value={quantity}
                {...nextFieldProps([costPriceRef, noteRef])}
              />
              <RevealSection open={reason === 'RECEIVED' && isOwner}>
                <TextInput
                  ref={costPriceRef}
                  accessibilityLabel="Cost price"
                  keyboardType="decimal-pad"
                  onChangeText={setCostPrice}
                  placeholder="Cost price"
                  placeholderTextColor={colors.ink3}
                  style={styles.input}
                  value={costPrice}
                  {...nextFieldProps(noteRef)}
                />
              </RevealSection>
              <TextInput
                ref={noteRef}
                accessibilityLabel="Note"
                maxLength={240}
                onChangeText={setNote}
                placeholder="Note"
                placeholderTextColor={colors.ink3}
                style={styles.input}
                value={note}
                {...nextFieldProps()}
              />
              {fieldError ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {fieldError}
                </Text>
              ) : null}
              <View style={styles.promptActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={closeStockPrompt}
                  style={styles.closePrompt}
                >
                  <Text style={styles.closePromptText}>Close</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy || !batch}
                  style={styles.saveStockPrompt}
                  onPress={() => {
                    if (batch) {
                      saveStock(batch);
                    }
                  }}
                >
                  <Text style={styles.buttonText}>Save stock</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        animationType="fade"
        onRequestClose={() => setReceiptsOpen(false)}
        transparent
        visible={isOwner && receiptsOpen}
      >
        <View style={styles.promptFill}>
          <Pressable
            accessibilityLabel="Close cost receipts"
            onPress={() => setReceiptsOpen(false)}
            style={styles.promptBackdrop}
          />
          <View
            accessibilityViewIsModal
            style={[styles.promptCard, { maxHeight: promptMaxHeight }]}
          >
            <View style={styles.promptHeader}>
              <Text accessibilityRole="header" style={styles.promptHeaderTitle}>
                Cost receipts
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close cost receipts"
                onPress={() => setReceiptsOpen(false)}
                style={styles.promptClose}
              >
                <Text style={styles.promptCloseMark}>×</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.promptBody}>
              {batch ? <Text style={styles.meta}>{batch.productName}</Text> : null}
              {(detail?.costReceipts.length ?? 0) === 0 ? (
                <Text style={styles.listEmpty}>
                  No acquisition cost has been recorded for this product.
                </Text>
              ) : (
                detail?.costReceipts.map((receipt, index) => (
                  <ReceiptTile
                    key={receipt.id}
                    receipt={receipt}
                    background={
                      LIST_TILE_BACKGROUNDS[index % LIST_TILE_BACKGROUNDS.length] ??
                      colors.amberSoft
                    }
                  />
                ))
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close cost receipts"
                onPress={() => setReceiptsOpen(false)}
                style={styles.closeListPrompt}
              >
                <Text style={styles.closeListPromptText}>Close</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal
        animationType="fade"
        onRequestClose={() => setDamagedOpen(false)}
        transparent
        visible={damagedOpen}
      >
        <View style={styles.promptFill}>
          <Pressable
            accessibilityLabel="Close damaged stock records"
            onPress={() => setDamagedOpen(false)}
            style={styles.promptBackdrop}
          />
          <View
            accessibilityViewIsModal
            style={[styles.promptCard, { maxHeight: promptMaxHeight }]}
          >
            <View style={styles.promptHeader}>
              <Text accessibilityRole="header" style={styles.promptHeaderTitle}>
                Damaged stock records
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close damaged stock records"
                onPress={() => setDamagedOpen(false)}
                style={styles.promptClose}
              >
                <Text style={styles.promptCloseMark}>×</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.promptBody}>
              {batch ? <Text style={styles.meta}>{batch.productName}</Text> : null}
              {(detail?.damagedEntries.length ?? 0) === 0 ? (
                <Text style={styles.listEmpty}>
                  No damaged stock has been recorded for this product.
                </Text>
              ) : (
                detail?.damagedEntries.map((entry, index) => (
                  <DamagedTile
                    key={entry.id}
                    entry={entry}
                    background={
                      LIST_TILE_BACKGROUNDS[index % LIST_TILE_BACKGROUNDS.length] ??
                      colors.amberSoft
                    }
                  />
                ))
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close damaged stock records"
                onPress={() => setDamagedOpen(false)}
                style={styles.closeListPrompt}
              >
                <Text style={styles.closeListPromptText}>Close</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Tile({
  label,
  value,
  hint,
  tone,
  action,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
  action?: { label: string; tone: 'navy' | 'red'; onPress: () => void };
}): React.ReactElement {
  return (
    <View style={[styles.tile, tone ? { backgroundColor: tone } : null]}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.meta}>{label}</Text>
      {hint ? <Text style={styles.tileHint}>{hint}</Text> : null}
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={[
            styles.tagAction,
            action.tone === 'red' ? styles.tagActionRed : styles.tagActionNavy,
          ]}
        >
          <Text style={styles.tagActionText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ReceiptTile({
  receipt,
  background,
}: {
  receipt: CostReceipt;
  background: string;
}): React.ReactElement {
  const qty = signedReceiptQty(receipt);
  return (
    <View style={[styles.listTile, { backgroundColor: background }]}>
      <Text style={styles.body}>{receiptLabel(receipt)}</Text>
      <View style={styles.moveMeta}>
        <MoveValue label="Date" value={format(parseISO(receipt.occurredAt), 'd MMM yyyy')} />
        <MoveValue
          label="Quantity"
          value={qty < 0 ? `-${receipt.quantity}` : String(receipt.quantity)}
        />
        <MoveValue label="Cost price" value={receipt.unitCost ? rupee(receipt.unitCost) : '—'} />
        <MoveValue label="Amount" value={receipt.lineCost ? rupee(receipt.lineCost) : '—'} />
      </View>
    </View>
  );
}

function DamagedTile({
  entry,
  background,
}: {
  entry: DamagedEntry;
  background: string;
}): React.ReactElement {
  return (
    <View style={[styles.listTile, { backgroundColor: background }]}>
      <Text style={styles.body}>Damaged · {entry.quantity}</Text>
      <View style={styles.moveMeta}>
        <MoveValue label="Date" value={format(parseISO(entry.occurredAt), 'd MMM yyyy')} />
        <MoveValue label="Entered by" value={entry.enteredBy ?? '—'} />
        <MoveValue label="Quantity" value={String(entry.quantity)} />
        <MoveValue label="Reason" value={entry.reason ?? '—'} />
      </View>
    </View>
  );
}

function signedReceiptQty(receipt: CostReceipt): number {
  return receipt.kind === 'CORRECTION' && receipt.lineCost?.startsWith('-')
    ? -receipt.quantity
    : receipt.quantity;
}

function receiptLabel(receipt: CostReceipt): string {
  if (receipt.kind === 'OPENING') {
    return 'Opening stock';
  }
  if (receipt.kind === 'CORRECTION') {
    return receipt.lineCost?.startsWith('-') ? 'Correction removed' : 'Correction added';
  }
  return 'Received';
}

function MoveValue({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}): React.ReactElement {
  return (
    <View style={styles.moveValue}>
      <Text style={styles.moveLabel}>{label}</Text>
      <Text style={[styles.moveValueText, tone ? { color: tone } : null]}>{value}</Text>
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
  screen: { backgroundColor: 'transparent', flex: 1 },
  pad: { padding: 12 },
  content: { gap: 12, padding: 12, paddingBottom: 32 },
  meta: { color: colors.ink2, fontSize: 14 },
  body: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  error: { color: colors.red, fontSize: 14 },
  banner: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    color: colors.ink,
    padding: 12,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radiusInner,
    borderWidth: 1,
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 72,
    padding: 12,
  },
  tileValue: { color: colors.navy, fontSize: 18, fontWeight: '700' },
  tileHint: { color: colors.ink2, fontSize: 12, fontWeight: '600', marginTop: 2 },
  tagAction: {
    alignItems: 'center',
    borderRadius: 8,
    justifyContent: 'center',
    marginTop: 8,
    minHeight: 44,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  tagActionNavy: { backgroundColor: colors.navy },
  tagActionRed: { backgroundColor: colors.red },
  tagActionText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  listTile: {
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  listEmpty: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink2,
    fontSize: 14,
    padding: 12,
  },
  adjustRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  priceButton: {
    alignItems: 'center',
    backgroundColor: colors.teal,
    borderRadius: 12,
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 48,
    minWidth: 148,
    paddingHorizontal: 12,
  },
  stockButton: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 12,
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 48,
    minWidth: 148,
    paddingHorizontal: 12,
  },
  priceMark: {
    alignItems: 'center',
    borderColor: colors.white,
    borderRadius: 10,
    borderWidth: 1.5,
    height: 20,
    justifyContent: 'center',
    width: 20,
  },
  priceMarkText: { color: colors.white, fontSize: 12, fontWeight: '700', lineHeight: 14 },
  adjustButtonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  card: {
    backgroundColor: glass.cardStrong,
    borderColor: glass.edge,
    borderRadius: glass.radius,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  section: { color: colors.navy, fontSize: 16, fontWeight: '700' },
  moveList: { gap: 8 },
  moveHeading: {
    alignItems: 'center',
    backgroundColor: colors.navy,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  moveHeadingText: { color: colors.white, flexShrink: 1, fontSize: 16, fontWeight: '600' },
  moveEmpty: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink2,
    fontSize: 14,
    padding: 12,
  },
  moveTile: {
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  moveMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moveValue: { flexBasis: '46%', flexGrow: 1, gap: 2, minWidth: 92 },
  moveLabel: { color: colors.ink3, fontSize: 11, textTransform: 'uppercase' },
  moveValueText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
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
  inputBad: { borderColor: colors.red },
  teal: {
    alignItems: 'center',
    backgroundColor: colors.teal,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
  },
  buttonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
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
  closeListPrompt: {
    alignItems: 'center',
    backgroundColor: colors.red,
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
  },
  closeListPromptText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  savePrompt: {
    alignItems: 'center',
    backgroundColor: colors.teal,
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  saveStockPrompt: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
});
