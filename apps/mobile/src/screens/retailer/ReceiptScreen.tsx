import { useEffect, useState, type ReactElement } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { format } from 'date-fns';
import { moneyToCents, type ItemPrescription, type PosReceipt } from '@optiworld/shared';

import { AppHeader } from '../../components/shared';
import { loadMobileReceipt, sendMobileReceipt } from '../../services/pos-billing';
import { readLocalReceipt } from '../../services/syncService';
import { useConnectivityStore } from '../../store/connectivity.store';
import { colors } from '../../theme/colors';
import { prescriptionLabel } from './BillPrescription';

type ReceiptScreenProps = {
  invoiceId?: string;
  localId?: string;
  localRef?: string;
  onNewInvoice: () => void;
  onBack: () => void;
};

type ReceiptLine = {
  id: string;
  productName: string;
  priceCode: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  prescriptionSummary: string | null;
};

type ReceiptPayment = {
  amount: string;
  recordedAt: string;
  notes: string | null;
};

type ReceiptSheet = {
  heading: string;
  tagline: string;
  contact: string;
  invoiceLabel: string;
  dateLabel: string;
  customerName: string;
  customerPhone: string;
  paid: boolean;
  items: ReceiptLine[];
  subtotal: string;
  discount: string;
  deliveryCharge: string | null;
  deliveryAddress: string | null;
  total: string;
  paymentType: 'CASH' | 'CREDIT';
  amountPaid: string;
  outstanding: string;
  payments: ReceiptPayment[];
  labReference: string | null;
  terms: string;
  logoUrl: string | null;
};

const OFFLINE_NOTICE = 'Receipt will sync and WhatsApp when back online';
const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';

export function ReceiptScreen({
  invoiceId,
  localId,
  localRef,
  onNewInvoice,
  onBack,
}: ReceiptScreenProps): ReactElement {
  const isOnline = useConnectivityStore((state) => state.isOnline);
  const [receipt, setReceipt] = useState<PosReceipt | null>(null);
  const [local, setLocal] = useState<Awaited<ReturnType<typeof readLocalReceipt>>>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const pending = Boolean(localId) && !invoiceId;

  useEffect(() => {
    if (invoiceId) {
      void loadMobileReceipt(invoiceId)
        .then(setReceipt)
        .catch(() => setNotice('The receipt could not be loaded.'));
      return;
    }
    if (localId) {
      setNotice(OFFLINE_NOTICE);
      void readLocalReceipt(localId).then(setLocal);
    }
  }, [invoiceId, localId]);

  const sheet = receipt
    ? sheetFromReceipt(receipt)
    : local
      ? sheetFromLocal(local, localRef)
      : null;
  const logoUrl = sheet?.logoUrl && !logoFailed ? resolveLogo(sheet.logoUrl) : null;
  const showSettlement =
    sheet !== null && (sheet.paymentType === 'CREDIT' || moneyToCents(sheet.outstanding) > 0);

  return (
    <View style={styles.screen}>
      <AppHeader title="Receipt" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content} style={styles.screen}>
        {sheet ? (
          <View style={styles.card}>
            <View style={styles.header}>
              <View style={styles.shop}>
                {logoUrl ? (
                  <Image
                    accessibilityLabel={sheet.heading}
                    onError={() => setLogoFailed(true)}
                    source={{ uri: logoUrl }}
                    style={styles.logo}
                  />
                ) : (
                  <View style={styles.mark}>
                    <Text style={styles.markText}>{initials(sheet.heading)}</Text>
                  </View>
                )}
                <View style={styles.shopCopy}>
                  <Text numberOfLines={1} style={styles.shopName}>
                    {sheet.heading}
                  </Text>
                  {sheet.tagline ? (
                    <Text numberOfLines={1} style={styles.tagline}>
                      {sheet.tagline}
                    </Text>
                  ) : null}
                  {sheet.contact ? (
                    <Text numberOfLines={2} style={styles.shopContact}>
                      {sheet.contact}
                    </Text>
                  ) : null}
                </View>
              </View>
              <View style={styles.invoiceBox}>
                <Text style={styles.invoiceLabel}>INVOICE</Text>
                <Text style={styles.invoiceNo}>{sheet.invoiceLabel}</Text>
                <Text style={styles.invoiceDate}>{sheet.dateLabel}</Text>
              </View>
            </View>

            <View style={styles.customer}>
              <Text style={styles.kicker}>NAME</Text>
              <Text style={styles.customerName}>{sheet.customerName}</Text>
              <Text style={styles.kicker}>CONTACT</Text>
              <Text style={styles.customerPhone}>{sheet.customerPhone}</Text>
              <Text style={[styles.badge, sheet.paid ? styles.paid : styles.credit]}>
                {sheet.paid ? 'PAID' : 'ON CREDIT'}
              </Text>
            </View>

            <View style={styles.tableHead}>
              <Text style={[styles.head, styles.colItem]}>ITEM</Text>
              <Text style={[styles.head, styles.colQty]}>QTY</Text>
              <Text style={[styles.head, styles.colMoney]}>PRICE</Text>
              <Text style={[styles.head, styles.colMoney]}>TOTAL</Text>
            </View>
            {sheet.items.map((item) => (
              <View key={item.id} style={styles.itemGroup}>
                <View style={[styles.row, item.prescriptionSummary ? styles.rowTight : null]}>
                  <View style={styles.colItem}>
                    <Text style={styles.itemName}>{item.productName}</Text>
                    {item.priceCode ? <Text style={styles.itemCode}>{item.priceCode}</Text> : null}
                  </View>
                  <Text style={[styles.cell, styles.colQty]}>{item.quantity}</Text>
                  <Text style={[styles.cell, styles.colMoney]}>{rupee(item.unitPrice)}</Text>
                  <Text style={[styles.cellStrong, styles.colMoney]}>{rupee(item.lineTotal)}</Text>
                </View>
                {prescriptionRows(item.prescriptionSummary).length > 0 ? (
                  <View style={styles.rxList}>
                    {prescriptionRows(item.prescriptionSummary).map((line, index) => (
                      <Text key={`${item.id}-rx-${index}`} numberOfLines={1} style={styles.itemRx}>
                        {line}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>
            ))}

            <View style={styles.totals}>
              <TotalRow label="Subtotal" value={rupee(sheet.subtotal)} />
              <TotalRow label="Discount" value={rupee(sheet.discount)} />
              {sheet.deliveryAddress ? (
                <TotalRow label="Delivery" value={rupee(sheet.deliveryCharge ?? '0.00')} />
              ) : null}
              <TotalRow label="Total" strong value={rupee(sheet.total)} />
              {showSettlement ? (
                <View style={styles.settlement}>
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Amount paid</Text>
                    <Text style={styles.paidValue}>{rupee(sheet.amountPaid)}</Text>
                  </View>
                  <View style={styles.totalRow}>
                    <Text style={styles.strongLabel}>Balance</Text>
                    <Text
                      style={
                        moneyToCents(sheet.outstanding) > 0 ? styles.dueValue : styles.clearValue
                      }
                    >
                      {moneyToCents(sheet.outstanding) > 0
                        ? `−${rupee(sheet.outstanding)}`
                        : rupee('0.00')}
                    </Text>
                  </View>
                  {sheet.payments.map((payment, index) => (
                    <Text key={`${payment.recordedAt}-${index}`} style={styles.payment}>
                      {shortDate(payment.recordedAt)} · {rupee(payment.amount)}
                      {payment.notes ? ` · ${payment.notes}` : ''}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>

            {sheet.deliveryAddress ? (
              <Text style={styles.note}>Deliver to {sheet.deliveryAddress}</Text>
            ) : null}
            {sheet.labReference ? (
              <Text style={styles.note}>Lab reference {sheet.labReference}</Text>
            ) : null}
            <View style={styles.terms}>
              <Text style={styles.termsTitle}>Terms & Conditions</Text>
              <Text style={styles.termsBody}>
                {sheet.terms.trim() || 'No terms have been set for this shop.'}
              </Text>
            </View>
            <Text style={styles.signature}>Signature</Text>
          </View>
        ) : (
          <Text style={styles.note}>
            {pending ? (localRef ?? 'Saved on this device') : 'Loading receipt'}
          </Text>
        )}
        {pending ? <Text style={styles.banner}>{OFFLINE_NOTICE}</Text> : null}
        {notice && notice !== OFFLINE_NOTICE ? <Text style={styles.note}>{notice}</Text> : null}
        <View style={styles.actions}>
          {isOnline && invoiceId ? (
            <Pressable
              accessibilityRole="button"
              disabled={sending}
              onPress={() => {
                setSending(true);
                void sendMobileReceipt(invoiceId)
                  .then((result) => setNotice(result.message))
                  .catch(() => setNotice('The WhatsApp receipt could not be sent.'))
                  .finally(() => setSending(false));
              }}
              style={[styles.whatsapp, sending ? styles.disabled : null]}
            >
              <Text style={styles.whatsappText}>{sending ? 'Sending…' : 'Send via WhatsApp'}</Text>
            </Pressable>
          ) : null}
          {sheet ? (
            <Pressable
              accessibilityRole="button"
              disabled={printing}
              onPress={() => {
                setPrinting(true);
                void import('expo-print')
                  .then((printer) =>
                    printer.printAsync({
                      html: receiptDocument(sheet),
                      width: 1000,
                      height: 640,
                    }),
                  )
                  .catch((reason: unknown) => {
                    const message = reason instanceof Error ? reason.message : '';
                    if (!/cancel|did not complete/i.test(message)) {
                      setNotice('The receipt could not be printed.');
                    }
                  })
                  .finally(() => setPrinting(false));
              }}
              style={[styles.print, printing ? styles.disabled : null]}
            >
              <Text style={styles.printText}>{printing ? 'Printing…' : 'Print'}</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={onNewInvoice} style={styles.primary}>
            <Text style={styles.primaryText}>New Invoice</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function TotalRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}): ReactElement {
  return (
    <View style={styles.totalRow}>
      <Text style={strong ? styles.strongLabel : styles.totalLabel}>{label}</Text>
      <Text style={strong ? styles.strongLabel : styles.totalValue}>{value}</Text>
    </View>
  );
}

function sheetFromReceipt(receipt: PosReceipt): ReceiptSheet {
  const heading = receipt.billHeading.trim() || receipt.businessName;
  const contact = [receipt.businessPhone, receipt.businessAddress].filter((part): part is string =>
    Boolean(part && part.length > 0),
  );
  return {
    heading,
    tagline: receipt.billTagline.trim(),
    contact: contact.join(' · '),
    invoiceLabel: receipt.invoiceNumber > 0 ? `#${receipt.invoiceNumber}` : 'Draft',
    dateLabel: shortDate(receipt.issuedAt),
    customerName: receipt.customerName,
    customerPhone: receipt.customerPhone ?? '—',
    paid: receipt.status === 'PAID',
    items: receipt.items.map((item) => ({
      id: item.id,
      productName: item.productName,
      priceCode: item.priceCode,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      prescriptionSummary: readingLine(item.prescriptionSummary, item.prescription),
    })),
    subtotal: receipt.subtotal,
    discount: receipt.discount,
    deliveryCharge: receipt.deliveryAddress ? receipt.deliveryCharge : null,
    deliveryAddress: receipt.deliveryAddress,
    total: receipt.total,
    paymentType: receipt.paymentType === 'CREDIT' ? 'CREDIT' : 'CASH',
    amountPaid: receipt.amountPaid,
    outstanding: receipt.outstanding,
    payments: receipt.payments,
    labReference: receipt.labReference,
    terms: receipt.billTerms,
    logoUrl: receipt.billLogoUrl,
  };
}

function sheetFromLocal(
  local: NonNullable<Awaited<ReturnType<typeof readLocalReceipt>>>,
  localRef: string | undefined,
): ReceiptSheet {
  return {
    heading: 'Shop',
    tagline: '',
    contact: '',
    invoiceLabel: localRef ?? 'Draft',
    dateLabel: format(new Date(), 'd MMM yyyy'),
    customerName: local.customerName,
    customerPhone: local.customerPhone ?? '—',
    paid: local.status === 'PAID',
    items: local.items.map((item) => ({
      id: item.id,
      productName: item.productName,
      priceCode: item.priceCode,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      prescriptionSummary: localLineSummary(item),
    })),
    subtotal: local.subtotal,
    discount: local.discount,
    deliveryCharge: local.deliveryCharge,
    deliveryAddress: local.deliveryAddress,
    total: local.total,
    paymentType: local.paymentType,
    amountPaid: local.status === 'PAID' ? local.total : '0.00',
    outstanding: local.status === 'PAID' ? '0.00' : local.total,
    payments: [],
    labReference: null,
    terms: '',
    logoUrl: null,
  };
}

function prescriptionRows(summary: string | null): string[] {
  if (!summary) {
    return [];
  }
  return summary
    .split('\n')
    .flatMap((block) => {
      const labeled = /^(Prescription \d+:)\s*(.*)$/.exec(block.trim());
      const heading = labeled?.[1] ?? '';
      const body = (labeled ? (labeled[2] ?? '') : block).trim();
      const parts = body
        .split(' · ')
        .map((part) => part.trim())
        .filter((part) => part.length > 0);
      if (heading && parts.length > 0) {
        return [heading, ...parts];
      }
      return parts;
    })
    .filter((line) => line.length > 0);
}

function localLineSummary(item: {
  prescription?: ItemPrescription | null;
  prescriptions?: Array<ItemPrescription | null> | null;
}): string | null {
  const slots =
    item.prescriptions && item.prescriptions.length > 0
      ? item.prescriptions
      : item.prescription
        ? [item.prescription]
        : [];
  const lines = slots.flatMap((slot, index) => {
    const text = prescriptionLabel(slot ?? null);
    if (!text) {
      return [];
    }
    const titled = slot?.title ? `${slot.title} · ${text}` : text;
    return [slots.length > 1 ? `Prescription ${index + 1}: ${titled}` : titled];
  });
  return lines.length > 0 ? lines.join('\n') : null;
}

function readingLine(summary: string | null, prescription: ItemPrescription | null): string | null {
  if (summary && summary.includes('\n')) {
    return summary;
  }
  if (!prescription) {
    return summary;
  }
  const eyes = prescriptionLabel(prescription);
  const title = prescription.title?.trim() ?? '';
  const named = title && eyes ? `(${title}) ${eyes}` : title || eyes;
  const pd = prescription.pd.trim();
  const notes = prescription.notes.trim();
  const parts = [named, pd ? `PD ${pd}` : null, notes || null].filter((part): part is string =>
    Boolean(part && part.length > 0),
  );
  return parts.join(' · ') || summary;
}

function resolveLogo(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  return `${API_BASE}${path}`;
}

function initials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  const letters = parts.slice(0, 2).map((part) => part.slice(0, 1).toUpperCase());
  return letters.join('') || 'S';
}

function receiptDocument(sheet: ReceiptSheet): string {
  const rows = sheet.items
    .map((item) => {
      const readings = prescriptionRows(item.prescriptionSummary)
        .map(
          (line) =>
            `<div style="color:#4A5068;font-size:12px;line-height:16px;white-space:nowrap;">${escapeHtml(line)}</div>`,
        )
        .join('');
      return `<tr>
        <td style="padding:4px 8px 4px 0;">${escapeHtml(item.productName)}${item.priceCode ? `<span style="color:#016795;"> ${escapeHtml(item.priceCode)}</span>` : ''}${readings}</td>
        <td style="padding:4px 8px;text-align:center;">${item.quantity}</td>
        <td style="padding:4px 8px;text-align:right;white-space:nowrap;">${escapeHtml(rupee(item.unitPrice))}</td>
        <td style="padding:4px 0 4px 8px;text-align:right;white-space:nowrap;">${escapeHtml(rupee(item.lineTotal))}</td>
      </tr>`;
    })
    .join('');
  const delivery = sheet.deliveryAddress
    ? `<p style="margin:4px 0;">Deliver to ${escapeHtml(sheet.deliveryAddress)}</p>`
    : '';
  const lab = sheet.labReference
    ? `<p style="margin:4px 0;">Lab reference ${escapeHtml(sheet.labReference)}</p>`
    : '';
  const charge =
    sheet.deliveryCharge !== null
      ? `<div class="line"><span>Delivery</span><span>${escapeHtml(rupee(sheet.deliveryCharge))}</span></div>`
      : '';
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: 1000px 640px; margin: 12px; }
  body { box-sizing: border-box; color: #1A1E2E; font-family: sans-serif; font-size: 13px; margin: 0; padding: 12px 16px; width: 1000px; }
  h1 { color: #003153; font-size: 22px; margin: 0; }
  table { border-collapse: collapse; width: 100%; }
  th { color: #8892A4; font-size: 11px; letter-spacing: 0.4px; text-align: left; }
  td { border-bottom: 1px solid #E4E8F0; vertical-align: top; }
  .row { align-items: flex-start; display: flex; justify-content: space-between; gap: 24px; }
  .shop { flex: 1; min-width: 0; }
  .invoice { background: #E5F2F7; border-radius: 8px; padding: 8px 12px; text-align: right; }
  .muted { color: #4A5068; margin: 2px 0; }
  .totals { margin-left: auto; width: 280px; }
  .line { display: flex; justify-content: space-between; gap: 16px; padding: 2px 0; }
  .foot { align-items: flex-end; display: flex; justify-content: space-between; gap: 24px; margin-top: 8px; }
</style>
</head>
<body>
  <div class="row">
    <div class="shop">
      <h1>${escapeHtml(sheet.heading)}</h1>
      ${sheet.tagline ? `<p class="muted"><em>${escapeHtml(sheet.tagline)}</em></p>` : ''}
      ${sheet.contact ? `<p class="muted" style="color:#016795;">${escapeHtml(sheet.contact)}</p>` : ''}
    </div>
    <div class="invoice">
      <div style="color:#016795;font-size:11px;font-weight:700;letter-spacing:0.6px;">INVOICE</div>
      <div style="color:#003153;font-size:18px;font-weight:700;">${escapeHtml(sheet.invoiceLabel)}</div>
      <div class="muted">${escapeHtml(sheet.dateLabel)}</div>
    </div>
  </div>
  <div class="row" style="margin:8px 0;">
    <div>
      <div style="color:#8892A4;font-size:11px;font-weight:700;">NAME</div>
      <div>${escapeHtml(sheet.customerName)}</div>
      <div class="muted">${escapeHtml(sheet.customerPhone)}</div>
    </div>
    <div style="background:${sheet.paid ? '#E7F3F4' : '#FEF3E2'};border-radius:99px;color:${sheet.paid ? '#367588' : '#D97C10'};font-weight:700;padding:4px 10px;">${sheet.paid ? 'PAID' : 'ON CREDIT'}</div>
  </div>
  <table>
    <thead><tr><th>Item</th><th style="text-align:center;">Qty</th><th style="text-align:right;">Price</th><th style="text-align:right;">Total</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="foot">
    <div style="flex:1;min-width:0;">
      ${delivery}
      ${lab}
      <div style="font-style:italic;margin-top:6px;">Terms &amp; Conditions</div>
      <p class="muted">${escapeHtml(sheet.terms.trim() || 'No terms have been set for this shop.')}</p>
    </div>
    <div class="totals">
      <div class="line"><span>Subtotal</span><span>${escapeHtml(rupee(sheet.subtotal))}</span></div>
      <div class="line"><span>Discount</span><span>${escapeHtml(rupee(sheet.discount))}</span></div>
      ${charge}
      <div class="line"><strong>Total</strong><strong>${escapeHtml(rupee(sheet.total))}</strong></div>
      <div class="muted" style="margin-top:12px;text-align:right;">Signature</div>
    </div>
  </div>
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return `₨ ${value}`;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function shortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return format(date, 'd MMM yyyy');
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.canvas, flex: 1 },
  content: { gap: 12, padding: 16 },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    alignItems: 'center',
    backgroundColor: colors.blueSoft,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  shop: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 10, minWidth: 0 },
  mark: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.navy,
    borderRadius: 24,
    borderWidth: 1,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  markText: { color: colors.navy, fontSize: 14, fontWeight: '700' },
  logo: { borderRadius: 24, height: 48, width: 48 },
  shopCopy: { flex: 1, minWidth: 0 },
  shopName: { color: colors.navy, fontSize: 18, fontWeight: '700' },
  tagline: { color: colors.ink2, fontSize: 13, fontStyle: 'italic' },
  shopContact: { color: colors.blue, fontSize: 12 },
  invoiceBox: {
    alignItems: 'flex-end',
    backgroundColor: colors.white,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  invoiceLabel: { color: colors.blue, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  invoiceNo: { color: colors.navy, fontSize: 16, fontWeight: '700' },
  invoiceDate: { color: colors.ink2, fontSize: 12 },
  customer: { borderBottomColor: colors.line, borderBottomWidth: 1, gap: 2, padding: 12 },
  kicker: { color: colors.ink3, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  customerName: { color: colors.ink, fontSize: 15 },
  customerPhone: { color: colors.ink2, fontSize: 14 },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 99,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  paid: { backgroundColor: colors.tealSoft, color: colors.teal },
  credit: { backgroundColor: colors.amberSoft, color: colors.amber },
  tableHead: {
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  head: { color: colors.ink3, fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  itemGroup: { borderBottomColor: colors.line, borderBottomWidth: 1 },
  row: {
    flexDirection: 'row',
    paddingBottom: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  rowTight: { paddingBottom: 0 },
  colItem: { flex: 1, minWidth: 0, paddingRight: 6 },
  colQty: { textAlign: 'center', width: 36 },
  colMoney: { textAlign: 'right', width: 78 },
  itemName: { color: colors.ink, fontSize: 14 },
  itemCode: { color: colors.blue, fontSize: 12 },
  rxList: { gap: 2, paddingBottom: 8, paddingTop: 2 },
  itemRx: {
    color: colors.ink2,
    fontSize: 13,
    lineHeight: 20,
    paddingHorizontal: 12,
  },
  cell: { color: colors.ink2, fontSize: 13 },
  cellStrong: { color: colors.ink, fontSize: 13 },
  totals: { gap: 6, padding: 12 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  totalLabel: { color: colors.ink2, fontSize: 14 },
  totalValue: { color: colors.ink2, fontSize: 14 },
  strongLabel: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  settlement: {
    borderTopColor: colors.blueSoft,
    borderTopWidth: 1,
    gap: 6,
    marginTop: 4,
    paddingTop: 10,
  },
  paidValue: { color: colors.blue, fontSize: 14, fontWeight: '600' },
  dueValue: { color: colors.red, fontSize: 14, fontWeight: '600' },
  clearValue: { color: colors.teal, fontSize: 14, fontWeight: '600' },
  payment: { color: colors.ink2, fontSize: 12 },
  note: { color: colors.ink2, fontSize: 14, paddingHorizontal: 12 },
  terms: { borderTopColor: colors.line, borderTopWidth: 1, gap: 4, marginTop: 4, padding: 12 },
  termsTitle: { color: colors.ink, fontSize: 14, fontStyle: 'italic' },
  termsBody: { color: colors.ink2, fontSize: 12 },
  signature: {
    color: colors.ink2,
    fontSize: 14,
    paddingBottom: 16,
    paddingHorizontal: 12,
    textAlign: 'right',
  },
  banner: {
    backgroundColor: colors.amberSoft,
    borderRadius: 8,
    color: colors.amber,
    fontSize: 14,
    padding: 12,
  },
  actions: { gap: 8 },
  whatsapp: {
    alignItems: 'center',
    backgroundColor: '#128C7E',
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
  },
  whatsappText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  print: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
  },
  printText: { color: colors.ink2, fontSize: 15, fontWeight: '600' },
  primary: {
    alignItems: 'center',
    backgroundColor: colors.blue,
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
  },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});
