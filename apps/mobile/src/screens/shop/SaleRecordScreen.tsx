import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  centsToMoney,
  moneyToCents,
  titledReceiptPrescriptionText,
  type InventorySearchHit,
  type PosReceipt,
  type RecordActivity,
} from '@optiworld/shared';

import { safeSameSaleDay, saleDateLabel, saleDateTimeLabel } from '../../services/sale-day';

import { ActionNotice, AppHeader, SkeletonCard } from '../../components/shared';
import {
  cancelMobileSale,
  clearMobileCredit,
  editMobileSale,
  loadMobileReceipt,
  removeMobileSale,
  searchMobileInventory,
  sendMobileReceipt,
} from '../../services/pos-billing';
import { colors } from '../../theme/colors';
import { MONEY } from '../../utils/field-issues';
import { RevealScrollView, RevealSection } from '../../utils/reveal-section';
import { printSaleReceipt } from './print-sale-receipt';
import { SaleLabPanel } from './SaleLabPanel';
import type { SaleOpenIntent } from './SalesBrowser';
import { mappedFieldRef, nextFieldProps, type FieldRef } from '../../utils/next-field';

type DraftLine = {
  itemId: string;
  name: string;
  priceCode: string;
  quantity: string;
  original: number;
  unitPrice: string;
};

type Addition = {
  key: string;
  batchId: string;
  name: string;
  quantity: string;
  unitPrice: string;
};

const HISTORY_VERB = {
  PREPARED: 'Prepared',
  UPDATED: 'Updated',
  CANCELLED: 'Cancelled',
  DELETED: 'Deleted',
} as const;

export function SaleRecordScreen({
  invoiceId,
  canEdit,
  intent = 'view',
  onBack,
  onChanged,
  onOpenReceipt,
  onOpenEdit,
}: {
  invoiceId: string;
  canEdit: boolean;
  intent?: SaleOpenIntent;
  onBack: () => void;
  onChanged: () => void;
  onOpenReceipt: (invoiceId: string) => void;
  onOpenEdit?: () => void;
}): React.ReactElement {
  const [receipt, setReceipt] = useState<PosReceipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const editing = intent === 'edit';
  const [paying, setPaying] = useState(intent === 'pay');
  const [cancelling, setCancelling] = useState(intent === 'cancel');
  const [removing, setRemoving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [additions, setAdditions] = useState<Addition[]>([]);
  const [discount, setDiscount] = useState('0.00');
  const [payment, setPayment] = useState<'CASH' | 'CREDIT'>('CASH');
  const [received, setReceived] = useState('');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<InventorySearchHit[]>([]);
  const [reason, setReason] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payIssue, setPayIssue] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionNoticeError, setActionNoticeError] = useState(false);
  const [actionNoticeTick, setActionNoticeTick] = useState(0);
  const fieldRefs = useRef<Record<string, FieldRef>>({});
  const queryRef = useRef<TextInput>(null);
  const discountRef = useRef<TextInput>(null);
  const receivedRef = useRef<TextInput>(null);

  function showActionNotice(message: string, error: boolean): void {
    setActionNotice(message);
    setActionNoticeError(error);
    setActionNoticeTick((current) => current + 1);
  }

  const refresh = useCallback(async (): Promise<void> => {
    const next = await loadMobileReceipt(invoiceId);
    setReceipt(next);
    setLines(
      next.items.map((item) => ({
        itemId: item.id,
        name: item.productName,
        priceCode: item.priceCode,
        quantity: String(item.quantity),
        original: item.quantity,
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

  useFocusEffect(
    useCallback(() => {
      void refresh().catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'This sale could not be opened'),
      );
    }, [refresh]),
  );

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
  const live = Boolean(receipt && !receipt.cancelledAt);
  const editable = canEdit && live;
  const owed = receipt ? Number(receipt.outstanding) > 0 : false;
  const showSettlement = Boolean(
    receipt && (receipt.paymentType === 'CREDIT' || moneyToCents(receipt.outstanding) > 0),
  );

  function saveEdit(): void {
    const items = lines
      .map((line) => ({
        itemId: line.itemId,
        quantity: Number(line.quantity),
        unitPrice: line.unitPrice.trim(),
        original: line.original,
      }))
      .filter((line) => line.quantity > 0);
    if (!sameDay && items.some((line) => line.quantity > line.original)) {
      setNotice('A quantity can only go down on an earlier bill.');
      return;
    }
    const extra = additions.map((line) => ({
      inventoryBatchId: line.batchId,
      quantity: Number(line.quantity) || 1,
      unitPrice: line.unitPrice.trim(),
    }));
    if (
      items.some(
        (line) =>
          !Number.isInteger(line.quantity) ||
          line.quantity < 1 ||
          line.quantity > 999 ||
          !MONEY.test(line.unitPrice),
      ) ||
      extra.some(
        (line) =>
          !Number.isInteger(line.quantity) ||
          line.quantity < 1 ||
          line.quantity > 99 ||
          !MONEY.test(line.unitPrice),
      )
    ) {
      setNotice('Enter a quantity and a rate for each item.');
      return;
    }
    if (discount.trim().length > 0 && !MONEY.test(discount.trim())) {
      setNotice('Enter the discount as an amount.');
      return;
    }
    if (payment === 'CREDIT' && received.trim().length > 0 && !MONEY.test(received.trim())) {
      setNotice('Enter an amount from zero up to the bill total.');
      return;
    }
    if (items.length + extra.length === 0) {
      setNotice('Keep at least one item, or cancel the bill.');
      return;
    }
    setBusy(true);
    void editMobileSale(invoiceId, {
      items: items.map(({ itemId, quantity, unitPrice }) => ({
        itemId,
        quantity,
        unitPrice,
      })),
      additions: sameDay ? extra : [],
      discount: discount.trim() || '0.00',
      paymentType: payment,
      ...(payment === 'CREDIT' && received.trim() ? { amountReceived: received.trim() } : {}),
    })
      .then(async (result) => {
        setNotice(result.message);
        setAdditions([]);
        await refresh();
        onChanged();
        onBack();
      })
      .catch((caught: unknown) =>
        setNotice(caught instanceof Error ? caught.message : 'The sale could not be saved'),
      )
      .finally(() => setBusy(false));
  }

  return (
    <View style={styles.screen}>
      <AppHeader
        title={
          receipt
            ? editing
              ? `Edit bill #${receipt.invoiceNumber}`
              : `Sale #${receipt.invoiceNumber}`
            : editing
              ? 'Edit bill'
              : 'Sale'
        }
        onBack={onBack}
      />
      <RevealScrollView contentContainerStyle={styles.content}>
        {!receipt && !error ? <SkeletonCard /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {receipt && editing ? (
          <>
            <View style={styles.panel}>
              <Text style={styles.section}>Edit bill</Text>
              <Text style={styles.hint}>
                {sameDay
                  ? 'This bill is from today. Change a rate, the discount, cash or credit, or the items.'
                  : 'This bill is from an earlier day. Change a rate, the discount, or cash and credit. A quantity can only go down.'}
              </Text>
              {lines.map((line, index) => {
                const qtyRef = mappedFieldRef(fieldRefs, `line-${line.itemId}-qty`);
                const rateRef = mappedFieldRef(fieldRefs, `line-${line.itemId}-rate`);
                const nextLine = lines[index + 1];
                const nextAfterRate = nextLine
                  ? mappedFieldRef(fieldRefs, `line-${nextLine.itemId}-qty`)
                  : additions[0]
                    ? mappedFieldRef(fieldRefs, `add-${additions[0].key}-qty`)
                    : sameDay
                      ? queryRef
                      : discountRef;
                return (
                  <View key={line.itemId} style={styles.block}>
                    <Text style={styles.body}>
                      {line.name} {line.priceCode}
                    </Text>
                    <View style={styles.row}>
                      <TextInput
                        ref={qtyRef}
                        keyboardType="number-pad"
                        maxLength={3}
                        onChangeText={(value) =>
                          setLines((current) =>
                            current.map((item) =>
                              item.itemId === line.itemId
                                ? { ...item, quantity: value.replace(/\D/g, '').slice(0, 3) }
                                : item,
                            ),
                          )
                        }
                        placeholder="Qty"
                        placeholderTextColor={colors.ink3}
                        style={styles.input}
                        value={line.quantity}
                        {...nextFieldProps(rateRef)}
                      />
                      <TextInput
                        ref={rateRef}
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
                        {...nextFieldProps(nextAfterRate)}
                      />
                    </View>
                    <Text style={styles.hint}>
                      Set quantity to 0 to take the line off the bill.
                    </Text>
                  </View>
                );
              })}
              {additions.map((line, index) => {
                const qtyRef = mappedFieldRef(fieldRefs, `add-${line.key}-qty`);
                const rateRef = mappedFieldRef(fieldRefs, `add-${line.key}-rate`);
                const nextLine = additions[index + 1];
                const nextAfterRate = nextLine
                  ? mappedFieldRef(fieldRefs, `add-${nextLine.key}-qty`)
                  : sameDay
                    ? queryRef
                    : discountRef;
                return (
                  <View key={line.key} style={styles.block}>
                    <Text style={styles.body}>{line.name}</Text>
                    <View style={styles.row}>
                      <TextInput
                        ref={qtyRef}
                        keyboardType="number-pad"
                        maxLength={2}
                        onChangeText={(value) =>
                          setAdditions((current) =>
                            current.map((item) =>
                              item.key === line.key
                                ? { ...item, quantity: value.replace(/\D/g, '').slice(0, 2) }
                                : item,
                            ),
                          )
                        }
                        style={styles.input}
                        value={line.quantity}
                        {...nextFieldProps(rateRef)}
                      />
                      <TextInput
                        ref={rateRef}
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
                        {...nextFieldProps(nextAfterRate)}
                      />
                    </View>
                  </View>
                );
              })}
              {sameDay ? (
                <>
                  <TextInput
                    ref={queryRef}
                    onChangeText={setQuery}
                    placeholder="Add a product"
                    placeholderTextColor={colors.ink3}
                    style={styles.input}
                    value={query}
                    {...nextFieldProps(discountRef)}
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
                </>
              ) : null}
              <TextInput
                ref={discountRef}
                keyboardType="decimal-pad"
                onChangeText={setDiscount}
                placeholder="Discount amount"
                placeholderTextColor={colors.ink3}
                style={styles.input}
                value={discount}
                {...nextFieldProps(payment === 'CREDIT' ? receivedRef : undefined)}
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
              <RevealSection open={payment === 'CREDIT'}>
                <TextInput
                  ref={receivedRef}
                  keyboardType="decimal-pad"
                  onChangeText={setReceived}
                  placeholder="Amount received"
                  placeholderTextColor={colors.ink3}
                  style={styles.input}
                  value={received}
                  {...nextFieldProps()}
                />
              </RevealSection>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                style={styles.primary}
                onPress={saveEdit}
              >
                <Text style={styles.primaryText}>Save bill</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={onBack} style={styles.closeEdit}>
                <Text style={styles.closeEditText}>Close edit</Text>
              </Pressable>
            </View>
            {notice ? <Text style={styles.hint}>{notice}</Text> : null}
          </>
        ) : null}
        {receipt && !editing ? (
          <>
            <View style={styles.bill}>
              <View style={styles.billHead}>
                <View style={styles.billHeadCopy}>
                  <Text style={styles.shopName}>
                    {receipt.billHeading.trim() || receipt.businessName}
                  </Text>
                  <Text style={styles.tagline}>{receipt.billTagline.trim() || 'Optical bill'}</Text>
                  {[receipt.businessPhone, receipt.businessAddress].filter(
                    (part) => part && part.length > 0,
                  ).length > 0 ? (
                    <Text style={styles.meta}>
                      {[receipt.businessPhone, receipt.businessAddress]
                        .filter((part) => part && part.length > 0)
                        .join(' · ')}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.invoiceBox}>
                  <Text style={styles.invoiceKicker}>Invoice #{receipt.invoiceNumber}</Text>
                  <Text style={styles.meta}>{saleDateLabel(receipt.issuedAt)}</Text>
                </View>
              </View>
              <View style={styles.detailGrid}>
                <Detail label="Name" value={receipt.customerName} />
                <Detail label="WhatsApp" value={receipt.customerWhatsapp ?? '—'} />
                <Detail label="Contact" value={receipt.customerPhone ?? '—'} />
                <Detail label="Gender" value={genderLabel(receipt.customerGender)} />
                <Detail
                  label="Date of birth"
                  value={
                    receipt.customerDateOfBirth ? saleDateLabel(receipt.customerDateOfBirth) : '—'
                  }
                />
              </View>
              <View style={styles.tableHead}>
                <View style={styles.itemRow}>
                  <Text style={[styles.head, styles.colNo]}>No.</Text>
                  <Text style={[styles.head, styles.colItem]}>Item</Text>
                </View>
                <View style={styles.itemMeta}>
                  <Text style={styles.head}>Qty</Text>
                  <Text style={styles.head}>Rate</Text>
                  <Text style={styles.head}>Amount</Text>
                </View>
              </View>
              {receipt.items.map((item, index) => (
                <View key={item.id} style={styles.itemBlock}>
                  <View style={styles.itemRow}>
                    <Text style={[styles.cell, styles.colNo]}>{index + 1}</Text>
                    <Text style={[styles.itemName, styles.colItem]}>
                      {item.productName} {item.priceCode}
                    </Text>
                  </View>
                  <View style={styles.itemMeta}>
                    <Text style={styles.metaCell}>Qty {item.quantity}</Text>
                    <Text style={styles.metaCell}>Rate {rupee(item.unitPrice)}</Text>
                    <Text style={styles.metaStrong}>Amount {rupee(item.lineTotal)}</Text>
                  </View>
                  {titledReceiptPrescriptionText(item) ? (
                    <Text style={styles.rx}>{titledReceiptPrescriptionText(item)}</Text>
                  ) : null}
                </View>
              ))}
              <View style={styles.summary}>
                <AmountRow label="Subtotal" value={rupee(receipt.subtotal)} />
                <AmountRow label="Discount" value={rupee(receipt.discount)} />
                {receipt.deliveryAddress ? (
                  <AmountRow label="Delivery" value={rupee(receipt.deliveryCharge)} />
                ) : null}
                {receipt.handoverPending ? (
                  <Text style={styles.hint}>
                    This bill is still in Pending orders until the shop hands it over.
                  </Text>
                ) : null}
                {receipt.deliveryAddress ? (
                  <Text style={styles.hint}>Deliver to {receipt.deliveryAddress}</Text>
                ) : null}
                <AmountRow bold label="Total" value={rupee(receipt.total)} />
                <Text
                  style={[
                    styles.badge,
                    receipt.cancelledAt
                      ? styles.badgeCancel
                      : receipt.status === 'PAID'
                        ? styles.badgePaid
                        : styles.badgeCredit,
                  ]}
                >
                  {receipt.cancelledAt
                    ? 'Cancelled'
                    : receipt.status === 'PAID'
                      ? 'Paid'
                      : 'On credit'}
                </Text>
                {showSettlement ? (
                  <>
                    <AmountRow
                      bold
                      label="Amount paid"
                      value={rupee(receipt.amountPaid)}
                      valueColor={colors.blue}
                    />
                    <AmountRow
                      bold
                      label="Balance"
                      value={owed ? `−${rupee(receipt.outstanding)}` : rupee('0.00')}
                      valueColor={owed ? colors.red : colors.teal}
                    />
                    {receipt.payments.map((entry, index) => (
                      <Text key={`${entry.recordedAt}-${index}`} style={styles.hint}>
                        {saleDateLabel(entry.recordedAt)} · {rupee(entry.amount)}
                        {entry.notes ? ` · ${entry.notes}` : ''}
                      </Text>
                    ))}
                  </>
                ) : null}
              </View>
            </View>
            {receipt.activity && receipt.activity.length > 0 ? (
              <View style={styles.panel}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setHistoryOpen((current) => !current)}
                  style={styles.historyToggle}
                >
                  <Text style={styles.historyToggleText}>Order history</Text>
                  <Text style={styles.historyToggleText}>{historyOpen ? 'Hide' : 'Show'}</Text>
                </Pressable>
                {historyOpen
                  ? receipt.activity.map((entry, index) => (
                      <HistoryRow key={`${entry.kind}-${entry.at}-${index}`} entry={entry} />
                    ))
                  : null}
              </View>
            ) : null}
            {receipt.costing ? <CostingSummary costing={receipt.costing} /> : null}
            {receipt.labReference ? (
              <Text style={styles.hint}>Lab {receipt.labReference}</Text>
            ) : null}
            {editable ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (onOpenEdit) {
                    onOpenEdit();
                    return;
                  }
                }}
                style={styles.editBill}
              >
                <Text style={styles.editBillText}>Edit bill</Text>
              </Pressable>
            ) : null}
            {canEdit && live && owed ? (
              <View style={styles.panel}>
                <Text style={styles.section}>Amount received</Text>
                <Text style={styles.hint}>
                  Record a payment up to the balance. It stays in the history below.
                </Text>
                <RevealSection open={paying || intent === 'pay'}>
                  <TextInput
                    keyboardType="decimal-pad"
                    onChangeText={(value) => {
                      setPayAmount(value);
                      setPayIssue(paymentFieldIssue(value, receipt.outstanding, false));
                    }}
                    placeholder="Amount received"
                    placeholderTextColor={colors.ink3}
                    style={styles.input}
                    value={payAmount}
                    {...nextFieldProps()}
                  />
                  {payIssue ? (
                    <Text accessibilityRole="alert" style={styles.fieldError}>
                      {payIssue}
                    </Text>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    style={styles.amber}
                    onPress={() => {
                      const issue = paymentFieldIssue(payAmount, receipt.outstanding, true);
                      if (issue) {
                        setPayIssue(issue);
                        return;
                      }
                      setBusy(true);
                      void clearMobileCredit(invoiceId, payAmount.trim())
                        .then(async () => {
                          setNotice('Amount received was saved.');
                          setPayAmount('');
                          setPayIssue(null);
                          setPaying(false);
                          await refresh();
                          onChanged();
                        })
                        .catch((caught: unknown) => {
                          const message =
                            caught instanceof Error
                              ? caught.message
                              : 'The credit could not be cleared';
                          setPayIssue(
                            message === 'Enter an amount up to the balance'
                              ? amountWithinLimit(receipt.outstanding)
                              : message,
                          );
                        })
                        .finally(() => setBusy(false));
                    }}
                  >
                    <Text style={styles.primaryText}>{busy ? 'Saving…' : 'Record payment'}</Text>
                  </Pressable>
                </RevealSection>
                {paying || intent === 'pay' ? null : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setPaying(true)}
                    style={styles.amber}
                  >
                    <Text style={styles.primaryText}>Record payment</Text>
                  </Pressable>
                )}
              </View>
            ) : null}
            {canEdit && live && owed === false && intent === 'pay' ? (
              <Text style={styles.paidHint}>This bill has no pending balance.</Text>
            ) : null}
            <View style={styles.panel}>
              <Text style={styles.termsTitle}>Terms & Conditions</Text>
              <Text style={styles.hint}>
                {receipt.billTerms.trim() || 'No terms have been set for this shop.'}
              </Text>
            </View>
            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => onOpenReceipt(receipt.id)}
                style={[styles.actionBtn, styles.receiptBtn]}
              >
                <Text
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  numberOfLines={1}
                  style={styles.actionText}
                >
                  Receipt
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={printing}
                onPress={() => {
                  setActionNotice(null);
                  setPrinting(true);
                  void printSaleReceipt(receipt)
                    .catch((reason: unknown) => {
                      const message = reason instanceof Error ? reason.message : '';
                      if (!/cancel|did not complete/i.test(message)) {
                        showActionNotice('The receipt could not be printed.', true);
                      }
                    })
                    .finally(() => setPrinting(false));
                }}
                style={[styles.actionBtn, styles.printBtn]}
              >
                <Text
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  numberOfLines={1}
                  style={styles.actionText}
                >
                  {printing ? 'Printing…' : 'Print'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={sending}
                onPress={() => {
                  setActionNotice(null);
                  setSending(true);
                  void sendMobileReceipt(receipt.id)
                    .then((result) => showActionNotice(result.message, !result.sent))
                    .catch(() => showActionNotice('The WhatsApp receipt could not be sent.', true))
                    .finally(() => setSending(false));
                }}
                style={[styles.actionBtn, styles.whatsappBtn, sending ? styles.disabled : null]}
              >
                <Text
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  numberOfLines={1}
                  style={styles.actionText}
                >
                  {sending ? 'Sending…' : 'WhatsApp'}
                </Text>
              </Pressable>
            </View>
            <ActionNotice
              error={actionNoticeError}
              message={actionNotice}
              revision={actionNoticeTick}
            />
            <SaleLabPanel
              canEdit={canEdit}
              onChanged={refresh}
              onError={(message) => setError(message || null)}
              onNotice={setNotice}
              receipt={receipt}
            />
            {canEdit && live ? (
              <>
                <RevealSection open={cancelling || removing}>
                  {cancelling ? (
                    <View style={styles.panel}>
                      <TextInput
                        onChangeText={setReason}
                        placeholder="Why is this bill being cancelled?"
                        placeholderTextColor={colors.ink3}
                        style={styles.input}
                        value={reason}
                        {...nextFieldProps()}
                      />
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy || reason.trim().length === 0}
                        style={styles.danger}
                        onPress={() => {
                          setBusy(true);
                          void cancelMobileSale(invoiceId, reason.trim())
                            .then(async (result) => {
                              setNotice(result.message);
                              setCancelling(false);
                              setReason('');
                              await refresh();
                              onChanged();
                            })
                            .catch((caught: unknown) =>
                              setNotice(
                                caught instanceof Error
                                  ? caught.message
                                  : 'The bill could not be cancelled',
                              ),
                            )
                            .finally(() => setBusy(false));
                        }}
                      >
                        <Text style={styles.primaryText}>Cancel bill</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          setCancelling(false);
                          setReason('');
                        }}
                        style={styles.closeEdit}
                      >
                        <Text style={styles.closeEditText}>Keep</Text>
                      </Pressable>
                    </View>
                  ) : null}
                  {removing ? (
                    <View style={styles.panel}>
                      <TextInput
                        onChangeText={setReason}
                        placeholder="Reason"
                        placeholderTextColor={colors.ink3}
                        style={styles.input}
                        value={reason}
                        {...nextFieldProps()}
                      />
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        style={styles.removeBtn}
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
                    </View>
                  ) : null}
                </RevealSection>
                {cancelling || removing ? null : (
                  <View style={styles.actionRow}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setRemoving(false);
                        setCancelling(true);
                        setReason('');
                      }}
                      style={[styles.actionBtn, styles.cancelBillBtn]}
                    >
                      <Text
                        adjustsFontSizeToFit
                        minimumFontScale={0.8}
                        numberOfLines={1}
                        style={styles.actionText}
                      >
                        Cancel bill
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setCancelling(false);
                        setRemoving(true);
                        setReason('');
                      }}
                      style={[styles.actionBtn, styles.removeSaleBtn]}
                    >
                      <Text
                        adjustsFontSizeToFit
                        minimumFontScale={0.8}
                        numberOfLines={1}
                        style={styles.actionText}
                      >
                        Remove sale
                      </Text>
                    </Pressable>
                  </View>
                )}
              </>
            ) : null}
            {notice ? <Text style={styles.hint}>{notice}</Text> : null}
          </>
        ) : null}
      </RevealScrollView>
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function AmountRow({
  label,
  value,
  bold = false,
  valueColor,
}: {
  label: string;
  value: string;
  bold?: boolean;
  valueColor?: string;
}): React.ReactElement {
  return (
    <View style={styles.amountRow}>
      <Text style={bold ? styles.amountBold : styles.amountLabel}>{label}</Text>
      <Text
        style={[
          bold ? styles.amountBold : styles.amountValue,
          valueColor ? { color: valueColor } : null,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

function CostingSummary({
  costing,
}: {
  costing: NonNullable<PosReceipt['costing']>;
}): React.ReactElement {
  const profit = moneyToCents(costing.profit);
  const totalCost = centsToMoney(
    moneyToCents(costing.inventoryCost) + moneyToCents(costing.labCost),
  );
  return (
    <View style={styles.costing}>
      <Text style={styles.costingTitle}>Costing summary</Text>
      {costing.lines.length > 0 ? (
        costing.lines.map((line, index) => (
          <View key={`${line.priceCode}-${line.productName}-${index}`} style={styles.amountRow}>
            <Text style={styles.amountLabel}>{costLineLabel(line)}</Text>
            <Text style={[styles.costValue, line.cost ? null : styles.costMissing]}>
              {line.cost ? rupee(line.cost) : 'No cost'}
            </Text>
          </View>
        ))
      ) : (
        <AmountRow label="Inventory cost" value={rupee(costing.inventoryCost)} />
      )}
      {costing.lines.length > 1 ? (
        <AmountRow label="Inventory cost" value={rupee(costing.inventoryCost)} />
      ) : null}
      <AmountRow label="Lab cost" value={rupee(costing.labCost)} />
      <AmountRow bold label="Total cost" value={rupee(totalCost)} />
      <AmountRow
        bold
        label="Profit"
        value={rupee(costing.profit)}
        valueColor={profit < 0 ? colors.red : colors.teal}
      />
      {costing.inventoryCostMissing ? (
        <Text style={styles.costMissing}>
          A line has no cost price, so that cost is not included.
        </Text>
      ) : null}
    </View>
  );
}

function HistoryRow({ entry }: { entry: RecordActivity }): React.ReactElement {
  const verb = HISTORY_VERB[entry.kind] ?? entry.kind;
  const details = entry.details ?? [];
  return (
    <View style={styles.historyRow}>
      <Text style={styles.hint}>
        {verb}
        {entry.userName ? ` by ${entry.userName}` : ''} · {saleDateTimeLabel(entry.at)}
      </Text>
      {details.map((detail, index) => (
        <Text key={`${detail.text}-${index}`} style={styles.body}>
          {detail.text}
        </Text>
      ))}
    </View>
  );
}

function costLineLabel(line: { productName: string; priceCode: string; quantity: number }): string {
  const name = line.productName.trim() || line.priceCode;
  return line.quantity > 1 ? `${name} × ${line.quantity}` : name;
}

function genderLabel(gender: PosReceipt['customerGender']): string {
  if (gender === 'MALE') {
    return 'Male';
  }
  if (gender === 'FEMALE') {
    return 'Female';
  }
  if (gender === 'OTHER') {
    return 'Other';
  }
  return '—';
}

function amountWithinLimit(outstanding: string): string {
  return `Enter amount within ${rupee(outstanding)}.`;
}

function paymentFieldIssue(
  amount: string,
  outstanding: string,
  requireAmount: boolean,
): string | null {
  const value = amount.trim();
  if (value.length === 0) {
    return requireAmount ? 'Enter the amount received.' : null;
  }
  if (!MONEY.test(value) || moneyToCents(value) <= 0) {
    return 'Enter the amount received.';
  }
  if (moneyToCents(value) > moneyToCents(outstanding)) {
    return amountWithinLimit(outstanding);
  }
  return null;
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
  content: { gap: 10, padding: 12, paddingBottom: 32 },
  bill: {
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  billHead: {
    backgroundColor: colors.blueSoft,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    padding: 12,
  },
  billHeadCopy: { flex: 1, minWidth: 0 },
  shopName: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  tagline: { color: colors.ink2, fontSize: 13, fontStyle: 'italic' },
  meta: { color: colors.ink3, fontSize: 12 },
  invoiceBox: {
    alignItems: 'flex-end',
    backgroundColor: colors.white,
    borderColor: colors.blueSoft,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  invoiceKicker: {
    color: colors.ink3,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  detailGrid: { gap: 8, padding: 12 },
  detail: { gap: 2 },
  detailLabel: {
    color: colors.ink3,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  detailValue: { color: colors.ink, fontSize: 14 },
  tableHead: {
    backgroundColor: colors.blueSoft,
    borderTopColor: colors.blueSoft,
    borderTopWidth: 1,
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  head: { color: colors.ink3, fontSize: 11, fontWeight: '600', textTransform: 'uppercase' },
  itemBlock: { borderBottomColor: colors.blueSoft, borderBottomWidth: 1, paddingVertical: 8 },
  itemRow: { flexDirection: 'row', paddingHorizontal: 8 },
  itemMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 8,
    paddingLeft: 36,
    paddingTop: 4,
  },
  colNo: { width: 28 },
  colItem: { flex: 1, minWidth: 0, paddingRight: 4 },
  cell: { color: colors.ink, fontSize: 13 },
  itemName: { color: colors.ink, flex: 1, fontSize: 13 },
  metaCell: { color: colors.ink2, fontSize: 12 },
  metaStrong: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  rx: { color: colors.ink3, fontSize: 12, paddingHorizontal: 8, paddingTop: 4 },
  summary: { gap: 6, padding: 12 },
  amountRow: { flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  amountLabel: { color: colors.ink2, flex: 1, fontSize: 14 },
  amountValue: { color: colors.ink, fontSize: 14 },
  amountBold: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: '600',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgePaid: { backgroundColor: colors.tealSoft, color: colors.teal },
  badgeCredit: { backgroundColor: colors.amberSoft, color: colors.amber },
  badgeCancel: { backgroundColor: colors.redSoft, color: colors.red },
  costing: {
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderRadius: 12,
    borderWidth: 2,
    gap: 6,
    padding: 12,
  },
  costingTitle: { color: colors.navy, fontSize: 14, fontWeight: '700' },
  costValue: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  costMissing: { color: colors.amber, fontSize: 12 },
  panel: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  section: { color: colors.navy, fontSize: 16, fontWeight: '700' },
  termsTitle: { color: colors.ink, fontSize: 14, fontStyle: 'italic' },
  body: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  hint: { color: colors.ink2, fontSize: 13 },
  paidHint: { color: colors.teal, fontSize: 13 },
  error: { color: colors.red, fontSize: 14 },
  fieldError: { color: colors.red, fontSize: 13 },
  block: { gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.ink,
    flex: 1,
    minWidth: 96,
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
  closeEdit: {
    alignItems: 'center',
    borderColor: colors.blue,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  closeEditText: { color: colors.blue, fontSize: 15, fontWeight: '600' },
  editBill: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.blue,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  editBillText: { color: colors.blue, fontSize: 15, fontWeight: '600' },
  amber: {
    alignItems: 'center',
    backgroundColor: colors.amber,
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
  removeBtn: {
    alignItems: 'center',
    backgroundColor: colors.navy,
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
  },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    alignItems: 'center',
    borderRadius: 12,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 6,
  },
  actionText: { color: colors.white, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  receiptBtn: { backgroundColor: colors.blue },
  printBtn: { backgroundColor: colors.amber },
  whatsappBtn: { backgroundColor: colors.teal },
  cancelBillBtn: { backgroundColor: colors.red },
  removeSaleBtn: { backgroundColor: colors.navy },
  disabled: { opacity: 0.5 },
  historyToggle: {
    alignItems: 'center',
    backgroundColor: colors.blueSoft,
    borderColor: colors.blue,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  historyToggleText: { color: colors.blue, fontSize: 14, fontWeight: '600' },
  historyRow: { gap: 4, paddingTop: 8 },
});
