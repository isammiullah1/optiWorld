import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { InventorySearchHit, PosReceipt } from '@optiworld/shared';

import { safeSameSaleDay, saleDateLabel } from '../../services/sale-day';

import { AppHeader, RecordCard, SkeletonCard } from '../../components/shared';
import {
  editMobileSale,
  loadMobileReceipt,
  removeMobileSale,
  searchMobileInventory,
} from '../../services/pos-billing';
import { colors } from '../../theme/colors';

type DraftLine = {
  itemId: string;
  name: string;
  priceCode: string;
  quantity: string;
  unitPrice: string;
};

type Addition = {
  key: string;
  batchId: string;
  name: string;
  quantity: string;
  unitPrice: string;
};

export function SaleRecordScreen({
  invoiceId,
  canEdit,
  onBack,
  onChanged,
}: {
  invoiceId: string;
  canEdit: boolean;
  onBack: () => void;
  onChanged: () => void;
}): React.ReactElement {
  const [receipt, setReceipt] = useState<PosReceipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [additions, setAdditions] = useState<Addition[]>([]);
  const [discount, setDiscount] = useState('0.00');
  const [payment, setPayment] = useState<'CASH' | 'CREDIT'>('CASH');
  const [received, setReceived] = useState('');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<InventorySearchHit[]>([]);
  const [reason, setReason] = useState('');
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    const next = await loadMobileReceipt(invoiceId);
    setReceipt(next);
    setLines(
      next.items.map((item) => ({
        itemId: item.id,
        name: item.productName,
        priceCode: item.priceCode,
        quantity: String(item.quantity),
        unitPrice: item.unitPrice,
      })),
    );
    setDiscount(next.discount);
    setPayment(next.paymentType === 'CREDIT' ? 'CREDIT' : 'CASH');
    setReceived(next.amountPaid);
    setError(null);
  }, [invoiceId]);

  useEffect(() => {
    void refresh().catch((caught: unknown) =>
      setError(caught instanceof Error ? caught.message : 'This sale could not be opened'),
    );
  }, [refresh]);

  useEffect(() => {
    if (query.trim().length < 1) {
      setHits([]);
      return;
    }
    const handle = setTimeout(() => {
      void searchMobileInventory(query.trim())
        .then((rows) => setHits(rows.slice(0, 6)))
        .catch(() => setHits([]));
    }, 250);
    return () => clearTimeout(handle);
  }, [query]);

  const sameDay = receipt ? safeSameSaleDay(receipt.issuedAt) : false;
  const editable = canEdit && sameDay && !receipt?.cancelledAt;

  return (
    <View style={styles.screen}>
      <AppHeader title={receipt ? `Sale #${receipt.invoiceNumber}` : 'Sale'} onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content}>
        {!receipt && !error ? <SkeletonCard /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {receipt ? (
          <>
            <RecordCard
              badge={receipt.cancelledAt ? 'Removed' : receipt.status}
              lines={[
                receipt.customerName,
                receipt.customerPhone ?? 'No phone',
                saleDateLabel(receipt.issuedAt),
                `${receipt.paymentType} · paid ${rupee(receipt.amountPaid)}`,
              ]}
              title={receipt.businessName}
              tone={receipt.paymentType === 'CREDIT' ? 'amber' : 'teal'}
            />
            {receipt.items.map((item) => (
              <RecordCard
                key={item.id}
                lines={[
                  `${item.priceCode} · ${item.quantity} × ${rupee(item.unitPrice)}`,
                  item.prescriptionSummary ?? 'No prescription',
                ]}
                title={item.productName}
                tone="navy"
              />
            ))}
            <RecordCard
              lines={[
                `Subtotal ${rupee(receipt.subtotal)}`,
                `Discount ${rupee(receipt.discount)}`,
                receipt.deliveryAddress
                  ? `Delivery ${rupee(receipt.deliveryCharge)}`
                  : 'No delivery',
                `Outstanding ${rupee(receipt.outstanding)}`,
              ]}
              title={`Total ${rupee(receipt.total)}`}
              tone="blue"
            />
            {receipt.status === 'CREDIT' || receipt.paymentType === 'CREDIT' ? (
              <RecordCard
                badge="Credit"
                lines={[
                  `Paid ${rupee(receipt.amountPaid)}`,
                  `Still due ${rupee(receipt.outstanding)}`,
                  ...receipt.payments.map(
                    (payment) =>
                      `${saleDateLabel(payment.recordedAt)} · ${rupee(payment.amount)}${payment.notes ? ` · ${payment.notes}` : ''}`,
                  ),
                ]}
                title="On credit"
                tone="amber"
              />
            ) : null}
            {receipt.costing ? (
              <RecordCard
                lines={[
                  `Stock cost ${rupee(receipt.costing.inventoryCost)}`,
                  `Lab cost ${rupee(receipt.costing.labCost)}`,
                  `Profit ${rupee(receipt.costing.profit)}`,
                ]}
                title="Costing"
                tone="teal"
              />
            ) : null}
            {editable && !editing ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setEditing(true)}
                style={styles.primary}
              >
                <Text style={styles.primaryText}>Edit sale</Text>
              </Pressable>
            ) : null}
            {editing ? (
              <View style={styles.panel}>
                <Text style={styles.section}>Edit this sale</Text>
                {lines.map((line) => (
                  <View key={line.itemId} style={styles.block}>
                    <Text style={styles.body}>
                      {line.name} {line.priceCode}
                    </Text>
                    <View style={styles.row}>
                      <TextInput
                        keyboardType="number-pad"
                        onChangeText={(value) =>
                          setLines((current) =>
                            current.map((item) =>
                              item.itemId === line.itemId ? { ...item, quantity: value } : item,
                            ),
                          )
                        }
                        placeholder="Qty"
                        placeholderTextColor={colors.ink3}
                        style={styles.input}
                        value={line.quantity}
                      />
                      <TextInput
                        keyboardType="decimal-pad"
                        onChangeText={(value) =>
                          setLines((current) =>
                            current.map((item) =>
                              item.itemId === line.itemId ? { ...item, unitPrice: value } : item,
                            ),
                          )
                        }
                        placeholder="Rate"
                        placeholderTextColor={colors.ink3}
                        style={styles.input}
                        value={line.unitPrice}
                      />
                    </View>
                    <Text style={styles.hint}>
                      Set quantity to 0 to take the line off the bill.
                    </Text>
                  </View>
                ))}
                {additions.map((line) => (
                  <View key={line.key} style={styles.block}>
                    <Text style={styles.body}>{line.name}</Text>
                    <View style={styles.row}>
                      <TextInput
                        keyboardType="number-pad"
                        onChangeText={(value) =>
                          setAdditions((current) =>
                            current.map((item) =>
                              item.key === line.key ? { ...item, quantity: value } : item,
                            ),
                          )
                        }
                        style={styles.input}
                        value={line.quantity}
                      />
                      <TextInput
                        keyboardType="decimal-pad"
                        onChangeText={(value) =>
                          setAdditions((current) =>
                            current.map((item) =>
                              item.key === line.key ? { ...item, unitPrice: value } : item,
                            ),
                          )
                        }
                        style={styles.input}
                        value={line.unitPrice}
                      />
                    </View>
                  </View>
                ))}
                <TextInput
                  onChangeText={setQuery}
                  placeholder="Add a product"
                  placeholderTextColor={colors.ink3}
                  style={styles.input}
                  value={query}
                />
                {hits.map((hit) => (
                  <Pressable
                    key={hit.id}
                    accessibilityRole="button"
                    style={styles.hit}
                    onPress={() => {
                      setAdditions((current) => [
                        ...current,
                        {
                          key: `${hit.id}-${current.length}`,
                          batchId: hit.id,
                          name: hit.productName,
                          quantity: '1',
                          unitPrice: hit.salePrice,
                        },
                      ]);
                      setQuery('');
                      setHits([]);
                    }}
                  >
                    <Text style={styles.body}>
                      {hit.productName} · {hit.priceCode} · {rupee(hit.salePrice)}
                    </Text>
                  </Pressable>
                ))}
                <TextInput
                  keyboardType="decimal-pad"
                  onChangeText={setDiscount}
                  placeholder="Discount amount"
                  placeholderTextColor={colors.ink3}
                  style={styles.input}
                  value={discount}
                />
                <View style={styles.row}>
                  {(['CASH', 'CREDIT'] as const).map((choice) => (
                    <Pressable
                      key={choice}
                      accessibilityRole="button"
                      onPress={() => setPayment(choice)}
                      style={[styles.chip, payment === choice ? styles.chipOn : null]}
                    >
                      <Text style={payment === choice ? styles.chipOnText : styles.chipText}>
                        {choice === 'CASH' ? 'Cash' : 'On credit'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {payment === 'CREDIT' ? (
                  <TextInput
                    keyboardType="decimal-pad"
                    onChangeText={setReceived}
                    placeholder="Amount received"
                    placeholderTextColor={colors.ink3}
                    style={styles.input}
                    value={received}
                  />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  style={styles.primary}
                  onPress={() => {
                    const items = lines
                      .map((line) => ({
                        itemId: line.itemId,
                        quantity: Number(line.quantity),
                        unitPrice: line.unitPrice.trim(),
                      }))
                      .filter((line) => line.quantity > 0);
                    const extra = additions.map((line) => ({
                      inventoryBatchId: line.batchId,
                      quantity: Number(line.quantity) || 1,
                      unitPrice: line.unitPrice.trim(),
                    }));
                    if (items.length + extra.length === 0) {
                      setNotice('Keep at least one item on the bill.');
                      return;
                    }
                    setBusy(true);
                    void editMobileSale(invoiceId, {
                      items,
                      additions: extra,
                      discount: discount.trim() || '0.00',
                      paymentType: payment,
                      ...(payment === 'CREDIT' && received.trim()
                        ? { amountReceived: received.trim() }
                        : {}),
                    })
                      .then(async (result) => {
                        setNotice(result.message);
                        setEditing(false);
                        setAdditions([]);
                        await refresh();
                        onChanged();
                      })
                      .catch((caught: unknown) =>
                        setNotice(
                          caught instanceof Error ? caught.message : 'The sale could not be saved',
                        ),
                      )
                      .finally(() => setBusy(false));
                  }}
                >
                  <Text style={styles.primaryText}>Save sale</Text>
                </Pressable>
              </View>
            ) : null}
            {canEdit && !receipt.cancelledAt ? (
              <View style={styles.panel}>
                <Text style={styles.section}>Remove sale</Text>
                {removing ? (
                  <>
                    <TextInput
                      onChangeText={setReason}
                      placeholder="Reason"
                      placeholderTextColor={colors.ink3}
                      style={styles.input}
                      value={reason}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      style={styles.danger}
                      onPress={() => {
                        if (reason.trim().length === 0) {
                          setNotice('Enter the reason.');
                          return;
                        }
                        setBusy(true);
                        void removeMobileSale(invoiceId, reason.trim())
                          .then(() => {
                            onChanged();
                            onBack();
                          })
                          .catch((caught: unknown) =>
                            setNotice(
                              caught instanceof Error
                                ? caught.message
                                : 'The sale could not be removed',
                            ),
                          )
                          .finally(() => setBusy(false));
                      }}
                    >
                      <Text style={styles.primaryText}>Confirm removal</Text>
                    </Pressable>
                  </>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setRemoving(true)}
                    style={styles.danger}
                  >
                    <Text style={styles.primaryText}>Remove sale</Text>
                  </Pressable>
                )}
              </View>
            ) : null}
            {notice ? <Text style={styles.hint}>{notice}</Text> : null}
          </>
        ) : null}
      </ScrollView>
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
  content: { gap: 10, padding: 12, paddingBottom: 32 },
  panel: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  section: { color: colors.navy, fontSize: 16, fontWeight: '700' },
  body: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  hint: { color: colors.ink2, fontSize: 13 },
  error: { color: colors.red, fontSize: 14 },
  block: { gap: 6 },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    flex: 1,
    fontSize: 16,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  hit: {
    backgroundColor: colors.blueSoft,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  chip: {
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { color: colors.ink2, fontWeight: '600' },
  chipOnText: { color: colors.white, fontWeight: '700' },
  primary: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
  },
  danger: {
    alignItems: 'center',
    backgroundColor: colors.red,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
  },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '700' },
});
