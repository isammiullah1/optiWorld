import { useEffect, useState, type ReactElement } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { format } from 'date-fns';
import * as Print from 'expo-print';
import {
  labJobNamesForIds,
  moneyToCents,
  receiptContactNumber,
  receiptPrescriptionLines,
  titledReceiptPrescriptionFallback,
  titledReceiptPrescriptionSummaries,
  withReceiptPrescriptionTitle,
  type ItemPrescription,
  type LinePrescriptionInput,
  type PosReceipt,
} from '@optiworld/shared';

import { ActionNotice, AppHeader } from '../../components/shared';
import { RevealScrollView } from '../../utils/reveal-section';
import { restoreSession } from '../../services/auth-service';
import { loadShopLabServices } from '../../services/feature-api';
import {
  loadMobileLabRateCard,
  loadMobileLabs,
  loadMobileReceipt,
  sendMobileReceipt,
} from '../../services/pos-billing';
import { readLocalReceipt } from '../../services/syncService';
import { useConnectivityStore } from '../../store/connectivity.store';
import { colors } from '../../theme/colors';
import { glass } from '../../theme/glass';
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
  prescriptionLines: string[];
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
  preparedByName: string | null;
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
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionNoticeError, setActionNoticeError] = useState(false);
  const [actionNoticeTick, setActionNoticeTick] = useState(0);
  const [sending, setSending] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [localPreparedBy, setLocalPreparedBy] = useState<string | null>(null);
  const [localJobNames, setLocalJobNames] = useState<Map<string, string>>(new Map());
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
      void restoreSession()
        .then((user) => setLocalPreparedBy(user.name))
        .catch(() => setLocalPreparedBy(null));
      void loadLocalLabJobNames().then(setLocalJobNames);
    }
  }, [invoiceId, localId]);

  const sheet = receipt
    ? sheetFromReceipt(receipt)
    : local
      ? sheetFromLocal(local, localRef, localPreparedBy, localJobNames)
      : null;
  const logoUrl = sheet?.logoUrl && !logoFailed ? resolveLogo(sheet.logoUrl) : null;
  const showSettlement =
    sheet !== null && (sheet.paymentType === 'CREDIT' || moneyToCents(sheet.outstanding) > 0);

  function showActionNotice(message: string, error: boolean): void {
    setActionNotice(message);
    setActionNoticeError(error);
    setActionNoticeTick((current) => current + 1);
  }

  return (
    <View style={styles.screen}>
      <AppHeader title="Receipt" onBack={onBack} />
      <RevealScrollView contentContainerStyle={styles.content} style={styles.screen}>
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
                <Text style={styles.invoiceLine}>
                  <Text style={styles.invoiceLabel}>INVOICE </Text>
                  <Text style={styles.invoiceNo}>{sheet.invoiceLabel}</Text>
                </Text>
                <Text style={styles.invoiceDate}>{sheet.dateLabel}</Text>
                {sheet.preparedByName ? (
                  <Text style={styles.preparedBy}>Bill Prepared By: {sheet.preparedByName}</Text>
                ) : null}
              </View>
            </View>

            <View style={styles.customer}>
              <Text style={styles.kicker}>Customer Name</Text>
              <Text style={styles.customerName}>{sheet.customerName}</Text>
              <Text style={styles.kicker}>Contact</Text>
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
            {sheet.items.map((item, itemIndex) => (
              <View
                key={item.id}
                style={[
                  styles.itemGroup,
                  itemIndex % 2 === 0 ? styles.shadeSoft : styles.shadePlain,
                ]}
              >
                <View
                  style={[styles.row, item.prescriptionLines.length > 0 ? styles.rowTight : null]}
                >
                  <View style={styles.colItem}>
                    <Text style={styles.itemName}>{item.productName}</Text>
                    {item.priceCode ? <Text style={styles.itemCode}>{item.priceCode}</Text> : null}
                  </View>
                  <Text style={[styles.cell, styles.colQty]}>{item.quantity}</Text>
                  <Text style={[styles.cell, styles.colMoney]}>{rupee(item.unitPrice)}</Text>
                  <Text style={[styles.cellStrong, styles.colMoney]}>{rupee(item.lineTotal)}</Text>
                </View>
                {item.prescriptionLines.length > 0 ? (
                  <View style={styles.rxList}>
                    {item.prescriptionLines.map((line, index) => (
                      <Text key={`${item.id}-rx-${index}`} style={styles.itemRx}>
                        {line}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>
            ))}

            <View style={styles.totals}>
              <TotalRow index={0} label="Subtotal" value={rupee(sheet.subtotal)} />
              <TotalRow index={1} label="Discount" value={rupee(sheet.discount)} />
              {sheet.deliveryAddress ? (
                <TotalRow
                  index={2}
                  label="Delivery"
                  value={rupee(sheet.deliveryCharge ?? '0.00')}
                />
              ) : null}
              <TotalRow
                index={sheet.deliveryAddress ? 3 : 2}
                label="Total"
                strong
                value={rupee(sheet.total)}
              />
              {showSettlement ? (
                <View>
                  <View
                    style={[
                      styles.totalRow,
                      (sheet.deliveryAddress ? 4 : 3) % 2 === 0
                        ? styles.shadeSoft
                        : styles.shadePlain,
                    ]}
                  >
                    <Text style={styles.totalLabel}>Amount paid</Text>
                    <Text style={styles.paidValue}>{rupee(sheet.amountPaid)}</Text>
                  </View>
                  <View
                    style={[
                      styles.totalRow,
                      (sheet.deliveryAddress ? 5 : 4) % 2 === 0
                        ? styles.shadeSoft
                        : styles.shadePlain,
                    ]}
                  >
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
                  {sheet.payments.map((payment, index) => {
                    const rowIndex = (sheet.deliveryAddress ? 6 : 5) + index;
                    return (
                      <Text
                        key={`${payment.recordedAt}-${index}`}
                        style={[
                          styles.payment,
                          rowIndex % 2 === 0 ? styles.shadeSoft : styles.shadePlain,
                        ]}
                      >
                        {shortDate(payment.recordedAt)} · {rupee(payment.amount)}
                        {payment.notes ? ` · ${payment.notes}` : ''}
                      </Text>
                    );
                  })}
                </View>
              ) : null}
            </View>

            {sheet.deliveryAddress ? (
              <Text style={styles.note}>
                Delivery Destination:{' '}
                <Text style={styles.deliveryAddress}>{sheet.deliveryAddress}</Text>
              </Text>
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
                setActionNotice(null);
                setSending(true);
                void sendMobileReceipt(invoiceId)
                  .then((result) => showActionNotice(result.message, !result.sent))
                  .catch(() => showActionNotice('The WhatsApp receipt could not be sent.', true))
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
                setActionNotice(null);
                setPrinting(true);
                void Print.printAsync({
                  html: receiptDocument(sheet),
                  width: 1000,
                  height: 640,
                })
                  .catch((reason: unknown) => {
                    const message = reason instanceof Error ? reason.message : '';
                    if (!/cancel|did not complete/i.test(message)) {
                      showActionNotice('The receipt could not be printed.', true);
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
        <ActionNotice
          error={actionNoticeError}
          message={actionNotice}
          revision={actionNoticeTick}
        />
      </RevealScrollView>
    </View>
  );
}

function TotalRow({
  label,
  value,
  index,
  strong = false,
}: {
  label: string;
  value: string;
  index: number;
  strong?: boolean;
}): ReactElement {
  return (
    <View style={[styles.totalRow, index % 2 === 0 ? styles.shadeSoft : styles.shadePlain]}>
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
    customerPhone: receiptContactNumber(receipt.customerPhone, receipt.customerWhatsapp),
    preparedByName: receipt.preparedByName?.trim() || null,
    paid: receipt.status === 'PAID',
    items: receipt.items.map((item) => ({
      id: item.id,
      productName: item.productName,
      priceCode: item.priceCode,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      prescriptionLines: receiptItemPrescriptionLines(item),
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
  preparedByName: string | null,
  jobNames: ReadonlyMap<string, string>,
): ReceiptSheet {
  return {
    heading: 'Shop',
    tagline: '',
    contact: '',
    invoiceLabel: localRef ?? 'Draft',
    dateLabel: format(new Date(), 'd MMM yyyy'),
    customerName: local.customerName,
    customerPhone: receiptContactNumber(local.customerPhone, null),
    preparedByName: preparedByName?.trim() || null,
    paid: local.status === 'PAID',
    items: local.items.map((item) => ({
      id: item.id,
      productName: item.productName,
      priceCode: item.priceCode,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      prescriptionLines: localReceiptLines(item, jobNames),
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

function receiptItemPrescriptionLines(item: PosReceipt['items'][number]): string[] {
  return receiptPrescriptionLines(
    titledReceiptPrescriptionSummaries(item),
    item.prescriptionLabJobs,
    titledReceiptPrescriptionFallback(item),
  );
}

type LocalReading = (ItemPrescription & Partial<LinePrescriptionInput>) | null;

function localSlots(item: {
  prescription?: LocalReading;
  prescriptions?: Array<LocalReading> | null;
}): LocalReading[] {
  return item.prescriptions && item.prescriptions.length > 0
    ? item.prescriptions
    : item.prescription
      ? [item.prescription]
      : [];
}

function localReceiptLines(
  item: {
    prescription?: LocalReading;
    prescriptions?: Array<LocalReading> | null;
  },
  jobNames: ReadonlyMap<string, string>,
): string[] {
  const slots = localSlots(item);
  const filled = slots.flatMap((slot) => {
    const text = prescriptionLabel(slot ?? null);
    if (!text) {
      return [];
    }
    const titled = withReceiptPrescriptionTitle(slot?.title, text) ?? text;
    return [{ text: titled, jobs: labJobNamesForIds(slot?.labServiceIds, jobNames) }];
  });
  return receiptPrescriptionLines(
    filled.map((line) => line.text),
    filled.map((line) => line.jobs),
  );
}

async function loadLocalLabJobNames(): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  try {
    const [shop, labs] = await Promise.all([loadShopLabServices(), loadMobileLabs()]);
    for (const service of shop) {
      names.set(service.id, service.name);
    }
    const cards = await Promise.all(labs.map((lab) => loadMobileLabRateCard(lab.id)));
    for (const card of cards) {
      for (const service of card) {
        names.set(service.id, service.name);
      }
    }
  } catch {
    return names;
  }
  return names;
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
    .map((item, itemIndex) => {
      const shade = itemIndex % 2 === 0 ? '#F5F7FB' : '#FFFFFF';
      const readings = item.prescriptionLines
        .map(
          (line) =>
            `<div style="color:#4A5068;font-size:12px;line-height:16px;white-space:normal;overflow-wrap:anywhere;">${escapeHtml(line)}</div>`,
        )
        .join('');
      return `<tr style="background:${shade};">
        <td style="padding:4px 8px 4px 8px;">${escapeHtml(item.productName)}${item.priceCode ? `<span style="color:#016795;"> ${escapeHtml(item.priceCode)}</span>` : ''}${readings}</td>
        <td style="padding:4px 8px;text-align:center;">${item.quantity}</td>
        <td style="padding:4px 8px;text-align:right;white-space:nowrap;">${escapeHtml(rupee(item.unitPrice))}</td>
        <td style="padding:4px 8px 4px 8px;text-align:right;white-space:nowrap;">${escapeHtml(rupee(item.lineTotal))}</td>
      </tr>`;
    })
    .join('');
  const delivery = sheet.deliveryAddress
    ? `<p style="margin:4px 0;">Delivery Destination: <span style="text-decoration:underline;">${escapeHtml(sheet.deliveryAddress)}</span></p>`
    : '';
  const lab = sheet.labReference
    ? `<p style="margin:4px 0;">Lab reference ${escapeHtml(sheet.labReference)}</p>`
    : '';
  const charge =
    sheet.deliveryCharge !== null
      ? `<div class="line" style="background:#F5F7FB;"><span>Delivery</span><span>${escapeHtml(rupee(sheet.deliveryCharge))}</span></div>`
      : '';
  const totalShade = sheet.deliveryCharge !== null ? '#FFFFFF' : '#F5F7FB';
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
      <div style="font-size:16px;font-weight:700;"><span style="color:#016795;letter-spacing:0.6px;">INVOICE</span> <span style="color:#003153;">${escapeHtml(sheet.invoiceLabel)}</span></div>
      <div class="muted">${escapeHtml(sheet.dateLabel)}</div>
      ${sheet.preparedByName ? `<div style="color:#1A1E2E;font-size:12px;margin-top:4px;">Bill Prepared By: ${escapeHtml(sheet.preparedByName)}</div>` : ''}
    </div>
  </div>
  <div class="row" style="margin:8px 0;background:#E5F2F7;border-radius:8px;padding:12px;">
    <div>
      <div style="color:#8892A4;font-size:11px;font-weight:700;">Customer Name</div>
      <div>${escapeHtml(sheet.customerName)}</div>
      <div style="color:#8892A4;font-size:11px;font-weight:700;margin-top:4px;">Contact</div>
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
      <div class="line" style="background:#F5F7FB;"><span>Subtotal</span><span>${escapeHtml(rupee(sheet.subtotal))}</span></div>
      <div class="line" style="background:#FFFFFF;"><span>Discount</span><span>${escapeHtml(rupee(sheet.discount))}</span></div>
      ${charge}
      <div class="line" style="background:${totalShade};"><strong>Total</strong><strong>${escapeHtml(rupee(sheet.total))}</strong></div>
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
  screen: { backgroundColor: 'transparent', flex: 1 },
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
    maxWidth: 200,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  invoiceLine: { textAlign: 'right' },
  invoiceLabel: { color: colors.blue, fontSize: 13, fontWeight: '700', letterSpacing: 0.6 },
  invoiceNo: { color: colors.navy, fontSize: 15, fontWeight: '700' },
  invoiceDate: { color: colors.ink2, fontSize: 12 },
  customer: {
    backgroundColor: colors.blueSoft,
    borderRadius: 8,
    gap: 2,
    marginHorizontal: 12,
    marginVertical: 12,
    padding: 12,
  },
  kicker: { color: colors.ink3, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  customerName: { color: colors.ink, fontSize: 15 },
  customerPhone: { color: colors.ink2, fontSize: 14 },
  preparedBy: {
    color: colors.ink,
    fontSize: 11,
    marginTop: 4,
    textAlign: 'right',
  },
  shadeSoft: { backgroundColor: glass.rowEven },
  shadePlain: { backgroundColor: glass.rowOdd },
  deliveryAddress: { color: colors.ink, textDecorationLine: 'underline' },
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
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 20,
    paddingHorizontal: 12,
  },
  cell: { color: colors.ink2, fontSize: 13 },
  cellStrong: { color: colors.ink, fontSize: 13 },
  totals: { paddingVertical: 8 },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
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
  payment: { color: colors.ink2, fontSize: 12, paddingHorizontal: 12, paddingVertical: 4 },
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
    backgroundColor: colors.amber,
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
  },
  printText: { color: colors.white, fontSize: 15, fontWeight: '600' },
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
