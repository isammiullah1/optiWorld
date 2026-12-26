'use client';

import {
  moneyToCents,
  receiptContactNumber,
  receiptPrescriptionLines,
  titledReceiptPrescriptionFallback,
  titledReceiptPrescriptionSummaries,
  type PosReceipt,
} from '@optiworld/shared';
import { Printer } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useEffect, useRef } from 'react';

import { shopPagePath } from '@/lib/shop-scope';

import { clearCheckoutReceipt } from './BackNav';

import { WhatsAppMark } from '@/components/WhatsAppMark';
import { BillSettlement } from './BillSettlement';
import { formatRupee, formatShortDate } from './dashboard-format';
import { resolveBillLogoUrl, ShopMark } from './ShopMark';

export function ReceiptView({
  receipt,
  pending,
  notice,
  noticeError = false,
  sending,
  onWhatsApp,
  onPrint,
}: {
  receipt: PosReceipt;
  pending: boolean;
  notice: string | null;
  noticeError?: boolean;
  sending: boolean;
  onWhatsApp: () => void;
  onPrint: () => void;
}): React.ReactElement {
  const noticeRef = useRef<HTMLParagraphElement | null>(null);
  const paid = receipt.status === 'PAID';
  const heading = receipt.billHeading.trim() || receipt.businessName;
  const contact = [receipt.businessPhone, receipt.businessAddress].filter(
    (part) => part && part.length > 0,
  );
  const customerContact = receiptContactNumber(receipt.customerPhone, receipt.customerWhatsapp);
  const preparedBy = receipt.preparedByName?.trim() || null;
  const showSettlement = receipt.paymentType === 'CREDIT' || moneyToCents(receipt.outstanding) > 0;
  const amountRows = receipt.deliveryAddress ? 4 : 3;
  useEffect(() => {
    if (!notice) {
      return;
    }
    noticeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [notice]);
  return (
    <article className="grid w-full min-w-0 gap-4 overflow-hidden rounded-xl border border-line bg-white p-4 print:overflow-visible print:border-0 print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact] [&>*]:min-w-0">
      <header className="-mx-4 -mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-t-xl bg-action-soft px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="rounded-full bg-white p-0.5">
            <ShopMark name={heading} logoUrl={resolveBillLogoUrl(receipt.billLogoUrl)} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold text-navy">{heading}</p>
            {receipt.billTagline.trim() ? (
              <p className="truncate text-sm italic text-ink2">{receipt.billTagline}</p>
            ) : null}
            {contact.length > 0 ? (
              <p className="truncate text-xs text-action">{contact.join(' · ')}</p>
            ) : null}
          </div>
        </div>
        <div className="shrink-0 rounded-lg bg-white px-3 py-2 text-right">
          <p className="text-sm font-semibold text-navy">
            <span className="uppercase tracking-wide text-action">Invoice</span>{' '}
            {receipt.invoiceNumber > 0 ? `#${receipt.invoiceNumber}` : 'Draft'}
          </p>
          <p className="text-xs text-ink2">{formatShortDate(receipt.issuedAt)}</p>
          {preparedBy ? (
            <p className="mt-1 text-xs text-ink">Bill Prepared By: {preparedBy}</p>
          ) : null}
        </div>
      </header>
      <div className="grid gap-1 rounded-lg bg-action-soft px-3 py-3 print:bg-action-soft">
        <p className="text-xs font-medium uppercase tracking-wide text-ink3">Customer Name</p>
        <p className="break-words text-sm text-ink">{receipt.customerName}</p>
        <p className="text-xs font-medium uppercase tracking-wide text-ink3">Contact</p>
        <p className="text-sm text-ink2">{customerContact}</p>
        <span
          className={`mt-1 w-fit rounded-full px-2 py-0.5 text-xs font-medium ${
            paid ? 'bg-teal-soft text-teal' : 'bg-amber-soft text-amber'
          }`}
        >
          {paid ? 'PAID' : 'ON CREDIT'}
        </span>
      </div>
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr className="border-b border-line text-left">
            <th className="w-[46%] py-2 text-xs font-medium uppercase tracking-wide text-ink3">
              Item
            </th>
            <th className="w-[12%] py-2 text-xs font-medium uppercase tracking-wide text-ink3">
              Qty
            </th>
            <th className="w-[21%] py-2 text-right text-xs font-medium uppercase tracking-wide text-ink3">
              Price
            </th>
            <th className="w-[21%] py-2 text-right text-xs font-medium uppercase tracking-wide text-ink3">
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {receipt.items.map((item, itemIndex) => {
            const readings = prescriptionRows(item);
            const shade =
              itemIndex % 2 === 0 ? '!bg-canvas print:!bg-canvas' : '!bg-white print:!bg-white';
            return (
              <Fragment key={item.id}>
                <tr className={`border-b border-line ${shade}`}>
                  <td className="break-words px-2 py-2 pr-2 text-sm text-ink">
                    {item.productName}
                    <span className="block break-all text-xs text-action">{item.priceCode}</span>
                  </td>
                  <td className="py-2 text-sm text-ink2">{item.quantity}</td>
                  <td className="py-2 text-right text-sm text-ink2">
                    {formatRupee(item.unitPrice)}
                  </td>
                  <td className="px-2 py-2 text-right text-sm text-ink">
                    {formatRupee(item.lineTotal)}
                  </td>
                </tr>
                {readings.map((line, index) => (
                  <tr key={`${item.id}-rx-${index}`} className={`border-b border-line ${shade}`}>
                    <td
                      colSpan={4}
                      className="whitespace-normal break-words px-2 py-1 text-xs text-ink2"
                    >
                      {line}
                    </td>
                  </tr>
                ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <dl className="grid overflow-hidden rounded-lg text-sm print:overflow-visible">
        <div className="flex justify-between gap-3 bg-canvas px-2 py-1.5 text-ink2 print:bg-canvas">
          <dt>Subtotal</dt>
          <dd className="shrink-0">{formatRupee(receipt.subtotal)}</dd>
        </div>
        <div className="flex justify-between gap-3 bg-white px-2 py-1.5 text-ink2 print:bg-white">
          <dt>Discount</dt>
          <dd className="shrink-0">{formatRupee(receipt.discount)}</dd>
        </div>
        {receipt.deliveryAddress ? (
          <div className="flex justify-between gap-3 bg-canvas px-2 py-1.5 text-ink2 print:bg-canvas">
            <dt>Delivery</dt>
            <dd className="shrink-0">{formatRupee(receipt.deliveryCharge)}</dd>
          </div>
        ) : null}
        <div
          className={`flex justify-between gap-3 px-2 py-1.5 font-semibold text-ink ${
            receipt.deliveryAddress ? 'bg-white print:bg-white' : 'bg-canvas print:bg-canvas'
          }`}
        >
          <dt>Total</dt>
          <dd className="shrink-0">{formatRupee(receipt.total)}</dd>
        </div>
        {showSettlement ? (
          <BillSettlement
            paymentType={receipt.paymentType}
            amountPaid={receipt.amountPaid}
            outstanding={receipt.outstanding}
            payments={receipt.payments}
            shaded
            startIndex={amountRows}
          />
        ) : null}
      </dl>
      {receipt.deliveryAddress ? (
        <p className="text-sm text-ink2">
          Delivery Destination: <span className="underline">{receipt.deliveryAddress}</span>
        </p>
      ) : null}
      {receipt.labReference ? (
        <p className="text-sm text-ink2">Lab reference {receipt.labReference}</p>
      ) : null}
      <section className="border-t border-line pt-3">
        <h2 className="text-sm italic text-ink">Terms & Conditions</h2>
        <p className="mt-1 whitespace-pre-wrap break-words text-xs text-ink2">
          {receipt.billTerms.trim() || 'No terms have been set for this shop.'}
        </p>
      </section>
      <p className="text-right text-sm text-ink2">Signature</p>
      {pending ? (
        <p className="rounded-lg bg-amber-soft px-3 py-2 text-sm text-amber" role="status">
          Receipt will sync and WhatsApp when back online
        </p>
      ) : null}
      <div className="grid min-w-0 gap-2 print:hidden sm:grid-cols-3">
        <button
          type="button"
          onClick={onWhatsApp}
          disabled={pending || sending}
          className="inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-lg bg-[#128C7E] px-3 py-2 text-sm font-medium leading-tight text-white disabled:opacity-50"
        >
          <WhatsAppMark size={18} className="shrink-0 overflow-hidden rounded-full" />
          <span className="min-w-0 text-balance">{sending ? 'Sending…' : 'Send via WhatsApp'}</span>
        </button>
        <button
          type="button"
          onClick={onPrint}
          className="inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg bg-amber px-3 text-sm font-medium text-white"
        >
          <Printer size={18} className="shrink-0" aria-hidden="true" />
          Print
        </button>
        <Link
          href={shopPagePath('/retailer/billing/new')}
          onClick={() => clearCheckoutReceipt()}
          className="inline-flex min-h-[44px] min-w-0 items-center justify-center rounded-lg bg-action px-3 text-center text-sm font-medium text-white"
        >
          New Invoice
        </Link>
      </div>
      {notice ? (
        <p
          className={`break-words text-sm font-semibold print:hidden ${
            noticeError ? 'text-danger' : 'text-teal'
          }`}
          ref={noticeRef}
          role={noticeError ? 'alert' : 'status'}
        >
          {notice}
        </p>
      ) : null}
    </article>
  );
}

function prescriptionRows(item: PosReceipt['items'][number]): string[] {
  return receiptPrescriptionLines(
    titledReceiptPrescriptionSummaries(item),
    item.prescriptionLabJobs,
    titledReceiptPrescriptionFallback(item),
  );
}
