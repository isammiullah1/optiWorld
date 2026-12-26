import {
  moneyToCents,
  receiptContactNumber,
  receiptPrescriptionLines,
  titledReceiptPrescriptionFallback,
  titledReceiptPrescriptionSummaries,
  type PosReceipt,
} from '@optiworld/shared';
import * as Print from 'expo-print';

import { saleDateLabel } from '../../services/sale-day';

function rupee(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return `₨ ${value}`;
  }
  return `₨ ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function saleReceiptHtml(receipt: PosReceipt): string {
  const heading = receipt.billHeading.trim() || receipt.businessName;
  const contact = [receipt.businessPhone, receipt.businessAddress]
    .filter((part): part is string => Boolean(part && part.length > 0))
    .join(' · ');
  const rows = receipt.items
    .map((item, itemIndex) => {
      const shade = itemIndex % 2 === 0 ? '#F5F7FB' : '#FFFFFF';
      const readings = receiptPrescriptionLines(
        titledReceiptPrescriptionSummaries(item),
        item.prescriptionLabJobs,
        titledReceiptPrescriptionFallback(item),
      )
        .map(
          (line) =>
            `<div style="color:#4A5068;font-size:12px;line-height:16px;white-space:normal;overflow-wrap:anywhere;">${escapeHtml(line)}</div>`,
        )
        .join('');
      return `<tr style="background:${shade};">
        <td style="padding:4px 8px;">${escapeHtml(item.productName)}${item.priceCode ? `<span style="color:#016795;"> ${escapeHtml(item.priceCode)}</span>` : ''}${readings}</td>
        <td style="padding:4px 8px;text-align:center;">${item.quantity}</td>
        <td style="padding:4px 8px;text-align:right;white-space:nowrap;">${escapeHtml(rupee(item.unitPrice))}</td>
        <td style="padding:4px 8px;text-align:right;white-space:nowrap;">${escapeHtml(rupee(item.lineTotal))}</td>
      </tr>`;
    })
    .join('');
  const paid = receipt.status === 'PAID';
  const showSettlement = receipt.paymentType === 'CREDIT' || moneyToCents(receipt.outstanding) > 0;
  const delivery = receipt.deliveryAddress
    ? `<p style="margin:4px 0;">Delivery Destination: <span style="text-decoration:underline;">${escapeHtml(receipt.deliveryAddress)}</span></p>`
    : '';
  const charge = receipt.deliveryAddress
    ? `<div class="line" style="background:#F5F7FB;"><span>Delivery</span><span>${escapeHtml(rupee(receipt.deliveryCharge))}</span></div>`
    : '';
  const settlement = showSettlement
    ? `<div class="line"><span>Amount paid</span><span>${escapeHtml(rupee(receipt.amountPaid))}</span></div>
       <div class="line"><span>Balance</span><span>${
         moneyToCents(receipt.outstanding) > 0
           ? `−${escapeHtml(rupee(receipt.outstanding))}`
           : escapeHtml(rupee('0.00'))
       }</span></div>`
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
      <h1>${escapeHtml(heading)}</h1>
      ${receipt.billTagline.trim() ? `<p class="muted"><em>${escapeHtml(receipt.billTagline.trim())}</em></p>` : ''}
      ${contact ? `<p class="muted" style="color:#016795;">${escapeHtml(contact)}</p>` : ''}
    </div>
    <div class="invoice">
      <div style="font-size:16px;font-weight:700;"><span style="color:#016795;letter-spacing:0.6px;">INVOICE</span> <span style="color:#003153;">#${receipt.invoiceNumber}</span></div>
      <div class="muted">${escapeHtml(saleDateLabel(receipt.issuedAt))}</div>
      ${receipt.preparedByName?.trim() ? `<div style="color:#1A1E2E;font-size:12px;margin-top:4px;">Bill Prepared By: ${escapeHtml(receipt.preparedByName.trim())}</div>` : ''}
    </div>
  </div>
  <div class="row" style="margin:8px 0;background:#E5F2F7;border-radius:8px;padding:12px;">
    <div>
      <div style="color:#8892A4;font-size:11px;font-weight:700;">Customer Name</div>
      <div>${escapeHtml(receipt.customerName)}</div>
      <div style="color:#8892A4;font-size:11px;font-weight:700;margin-top:4px;">Contact</div>
      <div class="muted">${escapeHtml(receiptContactNumber(receipt.customerPhone, receipt.customerWhatsapp))}</div>
    </div>
    <div style="background:${paid ? '#E7F3F4' : '#FEF3E2'};border-radius:99px;color:${paid ? '#367588' : '#D97C10'};font-weight:700;padding:4px 10px;">${paid ? 'PAID' : 'ON CREDIT'}</div>
  </div>
  <table>
    <thead><tr><th>Item</th><th style="text-align:center;">Qty</th><th style="text-align:right;">Price</th><th style="text-align:right;">Total</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="foot">
    <div style="flex:1;min-width:0;">
      ${delivery}
      ${receipt.labReference ? `<p style="margin:4px 0;">Lab ${escapeHtml(receipt.labReference)}</p>` : ''}
      <div style="font-style:italic;margin-top:6px;">Terms &amp; Conditions</div>
      <p class="muted">${escapeHtml(receipt.billTerms.trim() || 'No terms have been set for this shop.')}</p>
    </div>
    <div class="totals">
      <div class="line" style="background:#F5F7FB;"><span>Subtotal</span><span>${escapeHtml(rupee(receipt.subtotal))}</span></div>
      <div class="line" style="background:#FFFFFF;"><span>Discount</span><span>${escapeHtml(rupee(receipt.discount))}</span></div>
      ${charge}
      <div class="line"><strong>Total</strong><strong>${escapeHtml(rupee(receipt.total))}</strong></div>
      ${settlement}
      <div class="muted" style="margin-top:12px;text-align:right;">Signature</div>
    </div>
  </div>
</body>
</html>`;
}

export async function printSaleReceipt(receipt: PosReceipt): Promise<void> {
  await Print.printAsync({
    html: saleReceiptHtml(receipt),
    width: 1000,
    height: 640,
  });
}
