'use client';

import {
  billPrescriptionSlotCount,
  centsToMoney,
  moneyToCents,
  nextOpenPrescriptionSlot,
  REPEAT_PRESCRIPTION_AND_LAB_LABEL,
  type ConnectedLab,
  type InventorySearchHit,
} from '@optiworld/shared';
import { Fragment, useEffect, useRef, type ReactElement } from 'react';
import { EyeOff, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import Link from 'next/link';

import { shopPagePath } from '@/lib/shop-scope';

import { formatRupee, formatShortDate } from './dashboard-format';
import { hasFilledPrescription, needsPrescription, prescriptionLabel } from './item-prescription';
import { LabServiceChecks, type LabServiceOption } from './LabServiceChecks';
import { BillSettlement } from './BillSettlement';
import { ShopMark } from './ShopMark';
import type { CartLine } from './SaleCart';
import { QuantityField } from './quantity-field';

export function BillingPad({
  stacked = false,
  dense = false,
  shopName,
  billHeading,
  billTagline,
  billTerms,
  billLogoUrl,
  headerContact,
  customer,
  lines,
  labs,
  query,
  products,
  discountMode,
  discountInput,
  subtotal,
  discount,
  total,
  paymentType,
  amountReceived,
  makeDelivery,
  deliveryAddress,
  deliveryCharge,
  handoverPending,
  handoverLocked,
  assignAllToLab,
  billLabId,
  busy,
  canComplete,
  prescriptionLineId,
  prescriptionSlot = 0,
  prescriptionPanel,
  onQuery,
  onAdd,
  onQuantity,
  maxQuantityForLine,
  onQuantityOverMax,
  onPrice,
  onRemove,
  onLinePrescription,
  onRepeatPrescription,
  onDiscountMode,
  onDiscountInput,
  onPayment,
  onAmountReceived,
  onMakeDelivery,
  onDeliveryAddress,
  onDeliveryCharge,
  onHandoverPending,
  onAssignAll,
  onBillLab,
  ownLab = false,
  ownLabChecked = false,
  ownLabReady = false,
  onOwnLab,
  onComplete,
  servicesByLab,
  onToggleLabService,
  shopServices = [],
  onToggleShopService,
  onShopServicePrice,
}: {
  shopName: string;
  billHeading: string;
  billTagline: string;
  billTerms: string;
  billLogoUrl: string | null;
  headerContact: string | null;
  customer: React.ReactNode;
  lines: readonly CartLine[];
  labs: readonly ConnectedLab[];
  query: string;
  products: readonly InventorySearchHit[];
  discountMode: 'AMOUNT' | 'PERCENT';
  discountInput: string;
  subtotal: string;
  discount: string;
  total: string;
  paymentType: 'CASH' | 'CREDIT';
  amountReceived: string;
  makeDelivery: boolean;
  deliveryAddress: string;
  deliveryCharge: string;
  handoverPending: boolean;
  handoverLocked: boolean;
  assignAllToLab: boolean;
  billLabId: string;
  busy: boolean;
  canComplete: boolean;
  prescriptionLineId: string | null;
  prescriptionSlot?: number;
  prescriptionPanel: React.ReactNode;
  onQuery: (value: string) => void;
  onAdd: (product: InventorySearchHit) => void;
  onQuantity: (id: string, quantity: number) => void;
  maxQuantityForLine?: (line: CartLine) => number;
  onQuantityOverMax?: (line: CartLine) => void;
  onPrice: (id: string, unitPrice: string) => void;
  onRemove: (id: string) => void;
  onLinePrescription: (id: string | null, slot?: number) => void;
  onRepeatPrescription: (id: string, repeat: boolean) => void;
  onDiscountMode: (mode: 'AMOUNT' | 'PERCENT') => void;
  onDiscountInput: (value: string) => void;
  onPayment: (paymentType: 'CASH' | 'CREDIT') => void;
  onAmountReceived: (value: string) => void;
  onMakeDelivery: (value: boolean) => void;
  onDeliveryAddress: (value: string) => void;
  onDeliveryCharge: (value: string) => void;
  onHandoverPending: (value: boolean) => void;
  onAssignAll: (value: boolean) => void;
  onBillLab: (labOrgId: string) => void;
  ownLab?: boolean;
  ownLabChecked?: boolean;
  ownLabReady?: boolean;
  onOwnLab?: (value: boolean) => void;
  onComplete: () => void;
  servicesByLab: Readonly<Record<string, readonly LabServiceOption[]>>;
  onToggleLabService: (lineId: string, slot: number, serviceId: string) => void;
  shopServices?: readonly LabServiceOption[];
  onToggleShopService?: (lineId: string, slot: number, serviceId: string) => void;
  onShopServicePrice?: (lineId: string, slot: number, serviceId: string, price: string) => void;
  stacked?: boolean;
  dense?: boolean;
}): React.ReactElement {
  const heading = billHeading.trim() || shopName || 'Shop';
  const deliveryAddressRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!makeDelivery) {
      return;
    }
    deliveryAddressRef.current?.focus();
  }, [makeDelivery]);
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? products.filter(
        (product) =>
          product.productName.toLowerCase().includes(needle) ||
          product.priceCode.toLowerCase().includes(needle),
      )
    : [];
  const showResults = needle.length > 0;
  const labLines = lines.filter((line) =>
    needsPrescription(line.category, line.productName, line.prescriptionRequired),
  );
  const receivedText = amountReceived.trim();
  const receivedCents = /^\d{1,10}(\.\d{1,2})?$/.test(receivedText)
    ? moneyToCents(receivedText)
    : null;
  const totalCents = /^\d{1,10}(\.\d{1,2})?$/.test(total) ? moneyToCents(total) : 0;
  const receivedOk = receivedCents !== null && receivedCents <= totalCents;
  const previewPaid =
    paymentType === 'CREDIT' && receivedOk && receivedCents !== null ? receivedCents : 0;
  const previewBalance = Math.max(0, totalCents - previewPaid);
  return (
    <article
      className={`w-full min-w-0 max-w-full rounded-2xl border border-navy bg-action-soft ${dense ? 'p-1.5' : 'p-2'}`}
    >
      <div className="min-w-0 overflow-hidden rounded-xl border border-action-soft bg-white">
        <header
          className={`flex items-start justify-between gap-3 border-b border-action-soft bg-action-soft ${dense ? 'px-3 py-2.5' : 'gap-4 px-4 py-4 sm:px-5'}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <ShopMark name={heading} logoUrl={billLogoUrl} size={dense ? 'sm' : 'lg'} />
            <div className="min-w-0">
              <h2 className={`truncate font-semibold text-navy ${dense ? 'text-md' : 'text-xl'}`}>
                {heading}
              </h2>
              <p className="truncate text-sm italic text-ink2">
                {billTagline.trim() || 'Optical bill'}
              </p>
              {headerContact ? (
                <p className="truncate text-xs text-action">{headerContact}</p>
              ) : null}
            </div>
          </div>
          <p className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-right text-sm text-navy">
            <span className="block text-xs font-medium uppercase tracking-wide text-action">
              Date
            </span>
            {formatShortDate(new Date().toISOString())}
          </p>
        </header>

        {dense ? <div className="border-b border-action-soft px-3 py-3">{customer}</div> : null}
        <div
          className={`grid min-w-0 items-start ${dense ? 'gap-3 p-3' : 'gap-4 p-4'} ${stacked ? '' : 'lg:grid-cols-[minmax(0,1fr)_18rem]'} ${stacked || dense ? '' : 'lg:p-5'}`}
        >
          <div className="grid min-w-0 gap-4">
            {dense ? null : customer}

            <div className="min-w-0 overflow-hidden rounded-lg border border-action-soft">
              <table className="w-full table-fixed border-collapse">
                <thead>
                  <tr className="border-b border-action-soft bg-action-soft text-left">
                    {(
                      [
                        ['No.', 'w-8'],
                        ['Item', ''],
                        ['Qty', 'w-11 sm:w-16'],
                        ['Rate', 'w-[3.75rem] sm:w-24'],
                        ['Amount', 'w-[4.5rem] sm:w-28'],
                      ] as const
                    ).map(([headingCell, width]) => (
                      <th
                        key={headingCell}
                        className={`${width} px-1 py-1.5 text-[10px] font-medium uppercase tracking-tight text-ink3 sm:px-3 sm:py-2 sm:text-xs sm:tracking-wide`}
                      >
                        {headingCell}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line, index) => (
                    <Fragment key={line.lineId}>
                      <tr className="border-b border-action-soft align-top">
                        <td className="px-1 py-1.5 text-[12px] text-ink2 sm:px-3 sm:py-2 sm:text-sm">
                          {index + 1}
                        </td>
                        <td className="min-w-0 px-1 py-1.5 sm:px-3 sm:py-2">
                          <p className="break-words text-[13px] leading-snug text-ink sm:text-sm">
                            {line.productName} {line.priceCode}
                          </p>
                          {line.prescriptions.map((reading, slot) =>
                            reading && hasFilledPrescription(reading) ? (
                              <p
                                key={slot}
                                className="mt-1 whitespace-pre-line break-words text-[11px] leading-snug text-ink2 sm:text-xs"
                              >
                                {lineSlotCount(line) > 1 ? `Prescription ${slot + 1}: ` : ''}
                                {prescriptionLabel(reading)}
                              </p>
                            ) : null,
                          )}
                          {lineShowsRepeat(line) ? (
                            <label className="mt-2 flex min-h-11 items-start gap-2 text-[12px] text-ink sm:text-sm">
                              <input
                                type="checkbox"
                                checked={line.repeatPrescriptionAndLab === true}
                                onChange={(event) =>
                                  onRepeatPrescription(line.lineId, event.target.checked)
                                }
                                className="mt-1 h-4 w-4 shrink-0 accent-action"
                              />
                              <span>{REPEAT_PRESCRIPTION_AND_LAB_LABEL}</span>
                            </label>
                          ) : null}
                          {lineLabId(line, assignAllToLab, billLabId) ? (
                            <span className="block text-xs text-ink3">
                              Lab:{' '}
                              {labs.find(
                                (lab) => lab.id === lineLabId(line, assignAllToLab, billLabId),
                              )?.name ?? 'Selected lab'}
                            </span>
                          ) : null}
                          {lineHasLabJobs(
                            line,
                            ownLab && ownLabChecked && Boolean(onToggleShopService),
                            assignAllToLab,
                            billLabId,
                          ) ? null : (
                            <LineActions
                              line={line}
                              prescriptionLineId={prescriptionLineId}
                              prescriptionSlot={prescriptionSlot}
                              onLinePrescription={onLinePrescription}
                              onRemove={onRemove}
                            />
                          )}
                        </td>
                        <td className="px-1 py-1.5 align-top sm:px-3 sm:py-2">
                          <QuantityField
                            label={`Quantity for ${line.productName}`}
                            quantity={line.quantity}
                            maxQuantity={maxQuantityForLine?.(line)}
                            onOverMax={() => onQuantityOverMax?.(line)}
                            onChange={(quantity) => onQuantity(line.lineId, quantity)}
                            inputClassName="w-full min-w-0 min-h-11 rounded-md px-0.5 text-center text-[13px] text-ink sm:min-h-[44px] sm:rounded-lg sm:px-2 sm:text-sm"
                          />
                        </td>
                        <td className="px-1 py-1.5 sm:px-3 sm:py-2">
                          <input
                            aria-label={`Rate for ${line.productName}`}
                            value={line.unitPrice}
                            onChange={(event) => onPrice(line.lineId, event.target.value)}
                            className="w-full min-w-0 min-h-11 rounded-md border border-line px-0.5 text-center text-[12px] text-ink outline-none focus:border-action sm:min-h-[44px] sm:rounded-lg sm:px-2 sm:text-sm"
                          />
                        </td>
                        <td className="break-words px-1 py-1.5 text-[11px] leading-tight text-ink sm:px-3 sm:py-2 sm:text-sm">
                          {formatRupee(lineTotal(line.unitPrice, line.quantity))}
                        </td>
                      </tr>
                      {ownLab && ownLabChecked && onToggleShopService
                        ? line.prescriptions.map((reading, slot) =>
                            reading && hasFilledPrescription(reading) ? (
                              <tr
                                key={`${line.lineId}-jobs-${slot}`}
                                className="border-b border-action-soft"
                              >
                                <td colSpan={5} className="px-2 pb-2 sm:px-3">
                                  <LabServiceChecks
                                    services={shopServices}
                                    selected={reading.labServiceIds ?? []}
                                    prices={shopPriceMap(reading, shopServices)}
                                    title={
                                      lineSlotCount(line) > 1
                                        ? `Prescription ${slot + 1} jobs`
                                        : 'Lab jobs'
                                    }
                                    chargeLabel="Lab expense"
                                    note="Recorded as lab expense. Not added to this bill."
                                    emptyMessage="Lab jobs are still loading."
                                    collapsible
                                    onToggle={(serviceId) =>
                                      onToggleShopService(line.lineId, slot, serviceId)
                                    }
                                    onPriceChange={
                                      onShopServicePrice
                                        ? (serviceId, price) =>
                                            onShopServicePrice(line.lineId, slot, serviceId, price)
                                        : undefined
                                    }
                                  />
                                </td>
                              </tr>
                            ) : null,
                          )
                        : null}
                      {lineLabId(line, assignAllToLab, billLabId)
                        ? line.prescriptions.map((reading, slot) =>
                            reading && hasFilledPrescription(reading) ? (
                              <tr
                                key={`${line.lineId}-connected-jobs-${slot}`}
                                className="border-b border-action-soft"
                              >
                                <td colSpan={5} className="px-2 pb-2 sm:px-3">
                                  <LabServiceChecks
                                    services={
                                      servicesByLab[
                                        lineLabId(line, assignAllToLab, billLabId) ?? ''
                                      ] ?? []
                                    }
                                    selected={reading.labServiceIds ?? []}
                                    showPrices={false}
                                    collapsible
                                    title={
                                      lineSlotCount(line) > 1
                                        ? `Prescription ${slot + 1} jobs`
                                        : 'Lab services'
                                    }
                                    onToggle={(serviceId) =>
                                      onToggleLabService(line.lineId, slot, serviceId)
                                    }
                                  />
                                </td>
                              </tr>
                            ) : null,
                          )
                        : null}
                      {lineHasLabJobs(
                        line,
                        ownLab && ownLabChecked && Boolean(onToggleShopService),
                        assignAllToLab,
                        billLabId,
                      ) ? (
                        <tr className="border-b border-action-soft">
                          <td colSpan={5} className="px-2 pb-2 sm:px-3">
                            <LineActions
                              line={line}
                              prescriptionLineId={prescriptionLineId}
                              prescriptionSlot={prescriptionSlot}
                              onLinePrescription={onLinePrescription}
                              onRemove={onRemove}
                            />
                          </td>
                        </tr>
                      ) : null}
                      {prescriptionLineId === line.lineId ? (
                        <tr className="border-b border-action-soft">
                          <td colSpan={5} className="px-3 pb-3">
                            {prescriptionPanel}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                  <tr className="border-t border-action bg-action-soft">
                    <td className="px-1 py-2 sm:px-3 sm:py-3">
                      <span
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-action text-white sm:h-8 sm:w-8"
                        aria-hidden="true"
                      >
                        <Plus size={14} />
                      </span>
                    </td>
                    <td className="min-w-0 px-1 py-2 sm:px-3 sm:py-3" colSpan={4}>
                      <label className="grid gap-1">
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-action">
                          <Search size={14} aria-hidden="true" />
                          Add an item
                        </span>
                        <input
                          aria-label="Add an item by name or code"
                          value={query}
                          placeholder="Name or code"
                          onChange={(event) => onQuery(event.target.value)}
                          className="w-full min-h-[44px] rounded-lg border border-action bg-white px-3 text-sm text-ink outline-none focus:border-action"
                        />
                      </label>
                      {showResults ? (
                        <ul className="mt-1 max-h-56 overflow-y-auto rounded-lg border border-line bg-white">
                          {matches.length === 0 ? (
                            <li className="px-3 py-2 text-sm text-ink3">
                              No item matches that name or code.
                            </li>
                          ) : (
                            matches.map((product) => (
                              <li key={product.id}>
                                <button
                                  type="button"
                                  onClick={() => onAdd(product)}
                                  className="flex min-h-[44px] w-full items-center justify-between gap-3 px-3 text-left text-sm hover:bg-action-soft"
                                >
                                  <span className="inline-flex min-w-0 items-center gap-2 text-ink">
                                    <Plus
                                      size={16}
                                      className="shrink-0 text-action"
                                      aria-hidden="true"
                                    />
                                    {product.productName} {product.priceCode}
                                  </span>
                                  <span className="shrink-0 text-ink2">
                                    {formatRupee(product.salePrice)} · {product.stockQty}
                                  </span>
                                </button>
                              </li>
                            ))
                          )}
                        </ul>
                      ) : null}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div
            className={`grid min-w-0 content-start rounded-lg border border-action-soft bg-action-soft ${dense ? 'gap-2 p-3' : 'gap-3 p-4'}`}
          >
            <div className="grid gap-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-ink2">Subtotal</span>
                <span className="text-ink">{formatRupee(subtotal)}</span>
              </div>
              <div className="grid gap-2 text-ink2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{discountMode === 'AMOUNT' ? 'Discount Amount' : 'Discount %'}</span>
                  <button
                    type="button"
                    onClick={() => onDiscountMode(discountMode === 'AMOUNT' ? 'PERCENT' : 'AMOUNT')}
                    aria-label={
                      discountMode === 'AMOUNT'
                        ? 'Switch discount to percent'
                        : 'Switch discount to amount'
                    }
                    className="rounded-full bg-white px-2 py-1 text-xs text-action"
                  >
                    {discountMode === 'AMOUNT' ? '%' : 'Amount'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    aria-label={discountMode === 'AMOUNT' ? 'Discount Amount' : 'Discount percent'}
                    value={discountInput}
                    onChange={(event) => onDiscountInput(event.target.value)}
                    className="min-h-11 min-w-0 w-20 flex-1 rounded-lg border border-ink3 bg-white px-2 py-1 text-sm text-ink outline-none focus:border-action"
                  />
                  <span className="text-ink">{formatRupee(discount)}</span>
                </div>
              </div>
              {makeDelivery ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-ink2">Delivery</span>
                  <span className="text-ink">
                    {formatRupee(
                      /^\d{1,10}(\.\d{1,2})?$/.test(deliveryCharge.trim())
                        ? deliveryCharge.trim()
                        : '0.00',
                    )}
                  </span>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-3 border-t border-action-soft pt-3">
                <span className="font-semibold text-ink">Total</span>
                <span className="font-semibold text-ink">{formatRupee(total)}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onPayment('CASH')}
                className={`min-h-[44px] rounded-lg border text-sm font-medium ${
                  paymentType === 'CASH'
                    ? 'border-action bg-action text-white'
                    : 'border-line text-ink2'
                }`}
              >
                Cash
              </button>
              <button
                type="button"
                onClick={() => onPayment('CREDIT')}
                className={`min-h-[44px] rounded-lg border text-sm font-medium ${
                  paymentType === 'CREDIT'
                    ? 'border-amber bg-amber text-white'
                    : 'border-line text-ink2'
                }`}
              >
                On Credit
              </button>
            </div>
            {paymentType === 'CREDIT' ? (
              <div className="grid gap-2">
                <label className="grid gap-1 text-xs text-ink2">
                  Amount received
                  <input
                    aria-label="Amount received"
                    inputMode="decimal"
                    value={amountReceived}
                    onChange={(event) => onAmountReceived(event.target.value)}
                    className="h-11 rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-action"
                  />
                </label>
                {receivedOk ? (
                  <BillSettlement
                    paymentType="CREDIT"
                    amountPaid={centsToMoney(previewPaid)}
                    outstanding={centsToMoney(previewBalance)}
                  />
                ) : (
                  <p className="text-xs text-danger">
                    Enter an amount from zero up to the bill total.
                  </p>
                )}
              </div>
            ) : null}
            {ownLab ? (
              ownLabReady ? (
                <>
                  <label className="flex min-h-[44px] items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={ownLabChecked}
                      onChange={(event) => onOwnLab?.(event.target.checked)}
                      className="h-4 w-4 accent-action"
                    />
                    Send Prescription to Lab
                  </label>
                  {ownLabChecked ? (
                    <p className="text-xs text-ink2">
                      Every prescription on this bill needs at least one lab job. The price is kept
                      as lab expense and stays off the customer total.
                    </p>
                  ) : null}
                </>
              ) : null
            ) : dense && labLines.length === 0 ? null : (
              <label
                className={`flex min-h-[44px] items-center gap-2 text-sm ${labLines.length > 0 ? 'text-ink' : 'text-ink3'}`}
              >
                <input
                  type="checkbox"
                  checked={labLines.length > 0 && assignAllToLab}
                  disabled={labLines.length === 0}
                  onChange={(event) => onAssignAll(event.target.checked)}
                  className="h-4 w-4 accent-action disabled:accent-ink3"
                />
                Send every prescription on this bill to one lab
              </label>
            )}
            {ownLab ? null : labLines.length > 0 && assignAllToLab ? (
              <label className="grid gap-1 text-xs text-ink3">
                Laboratory
                <select
                  aria-label="Laboratory for this bill"
                  value={billLabId}
                  onChange={(event) => onBillLab(event.target.value)}
                  className="min-h-[44px] rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-action"
                >
                  <option value="">Choose a laboratory</option>
                  {labs.map((lab) => (
                    <option key={lab.id} value={lab.id}>
                      {lab.name}
                    </option>
                  ))}
                </select>
                <span>This laboratory receives every prescription on the bill.</span>
              </label>
            ) : dense && labLines.length === 0 ? null : (
              <p className="text-xs text-ink3">
                Each prescription keeps the laboratory chosen on that line.
              </p>
            )}
            <div className="grid gap-2">
              <label className="flex min-h-[44px] items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={handoverPending}
                  disabled={handoverLocked}
                  onChange={(event) => onHandoverPending(event.target.checked)}
                  className="h-4 w-4 accent-action disabled:accent-ink3"
                />
                Not handed over yet
              </label>
              <p className="text-xs text-ink3">
                Keep this bill in Pending orders until the customer collects it or the shop delivers
                it.
              </p>
              <label className="flex min-h-[44px] items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={makeDelivery}
                  onChange={(event) => onMakeDelivery(event.target.checked)}
                  className="h-4 w-4 accent-action"
                />
                Make Delivery
              </label>
              {makeDelivery ? (
                <div className="grid gap-2">
                  <label className="grid gap-1 text-xs text-ink2">
                    Address
                    <input
                      ref={deliveryAddressRef}
                      aria-label="Delivery address"
                      value={deliveryAddress}
                      maxLength={300}
                      onChange={(event) => onDeliveryAddress(event.target.value)}
                      className="h-11 rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-action"
                    />
                  </label>
                  <label className="grid gap-1 text-xs text-ink2">
                    Delivery charges
                    <input
                      aria-label="Delivery charges"
                      aria-required="true"
                      required
                      inputMode="decimal"
                      value={deliveryCharge}
                      onChange={(event) => onDeliveryCharge(event.target.value)}
                      className="h-11 rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-action"
                    />
                    {/^\d{1,10}(\.\d{1,2})?$/.test(deliveryCharge.trim()) ? null : (
                      <span className="text-danger">Enter the delivery charges.</span>
                    )}
                  </label>
                </div>
              ) : null}
            </div>
            {dense ? (
              <p className="text-xs text-ink3">
                {billTerms.trim() ? (
                  'Terms print on the receipt.'
                ) : (
                  <>
                    No terms yet.{' '}
                    <Link href={shopPagePath('/retailer/bill-pad')} className="text-action">
                      Set them on the bill pad
                    </Link>
                    .
                  </>
                )}
              </p>
            ) : (
              <section className="rounded-lg border border-action-soft bg-white px-3 py-3">
                <h3 className="text-sm italic text-ink">Terms & Conditions</h3>
                {billTerms.trim() ? (
                  <p className="mt-1 whitespace-pre-wrap text-xs text-ink2">{billTerms}</p>
                ) : (
                  <p className="mt-1 text-xs text-ink3">
                    No terms yet.{' '}
                    <Link href={shopPagePath('/retailer/bill-pad')} className="text-action">
                      Set them on the bill pad
                    </Link>
                    . They are added to every printed bill and WhatsApp receipt.
                  </p>
                )}
              </section>
            )}
            <button
              type="button"
              onClick={onComplete}
              disabled={busy || lines.length === 0 || !canComplete}
              className="flex min-h-11 w-full flex-col items-center justify-center rounded-lg bg-action px-3 py-2 text-sm font-medium leading-tight text-white disabled:opacity-50"
            >
              <span>{busy ? 'Saving…' : 'Complete sale'}</span>
              {busy ? null : <span>{formatRupee(total)}</span>}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function lineSlotCount(line: CartLine): number {
  return billPrescriptionSlotCount(line.quantity, line.repeatPrescriptionAndLab === true);
}

function lineShowsRepeat(line: CartLine): boolean {
  if (line.quantity <= 1) {
    return false;
  }
  return needsPrescription(line.category, line.productName, line.prescriptionRequired);
}

function lineHasLabJobs(
  line: CartLine,
  ownLabJobs: boolean,
  assignAll: boolean,
  billLabId: string,
): boolean {
  if (
    ownLabJobs &&
    line.prescriptions.some((reading) => reading && hasFilledPrescription(reading))
  ) {
    return true;
  }
  return Boolean(lineLabId(line, assignAll, billLabId));
}

function LineActions({
  line,
  prescriptionLineId,
  prescriptionSlot,
  onLinePrescription,
  onRemove,
}: {
  line: CartLine;
  prescriptionLineId: string | null;
  prescriptionSlot: number;
  onLinePrescription: (id: string | null, slot?: number) => void;
  onRemove: (id: string) => void;
}): ReactElement {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      {needsPrescription(line.category, line.productName, line.prescriptionRequired) ? (
        <PrescriptionActions
          addSlot={nextOpenPrescriptionSlot(
            line.prescriptions,
            lineSlotCount(line),
            hasFilledPrescription,
          )}
          line={line}
          openSlot={prescriptionLineId === line.lineId ? prescriptionSlot : null}
          onToggle={(slot) => {
            const open = prescriptionLineId === line.lineId && prescriptionSlot === slot;
            onLinePrescription(open ? null : line.lineId, slot);
          }}
        />
      ) : null}
      <button
        type="button"
        aria-label={`Remove ${line.productName}`}
        onClick={() => onRemove(line.lineId)}
        className="inline-flex min-h-8 items-center gap-1 rounded-lg px-1 text-[12px] font-medium text-danger sm:text-xs"
      >
        <Trash2 size={14} aria-hidden="true" />
        Remove
      </button>
    </div>
  );
}

function PrescriptionActions({
  line,
  addSlot,
  openSlot,
  onToggle,
}: {
  line: CartLine;
  addSlot: number | null;
  openSlot: number | null;
  onToggle: (slot: number) => void;
}): ReactElement {
  const filled = line.prescriptions.flatMap((reading, slot) =>
    reading && hasFilledPrescription(reading) ? [slot] : [],
  );
  return (
    <>
      {filled.map((slot) => {
        const open = openSlot === slot;
        const label =
          lineSlotCount(line) > 1
            ? open
              ? `Hide ${slot + 1}`
              : `Prescription ${slot + 1}`
            : open
              ? 'Hide'
              : 'Edit prescription';
        return (
          <button
            key={slot}
            type="button"
            aria-expanded={open}
            onClick={() => onToggle(slot)}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-[12px] font-medium text-action sm:text-xs"
          >
            {open ? (
              <EyeOff size={14} aria-hidden="true" />
            ) : (
              <Pencil size={14} aria-hidden="true" />
            )}
            {label}
          </button>
        );
      })}
      {addSlot === null ? null : (
        <button
          type="button"
          aria-expanded={openSlot === addSlot}
          onClick={() => onToggle(addSlot)}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-[12px] font-medium text-action sm:text-xs"
        >
          {openSlot === addSlot ? (
            <EyeOff size={14} aria-hidden="true" />
          ) : (
            <Plus size={14} aria-hidden="true" />
          )}
          {openSlot === addSlot
            ? 'Hide'
            : filled.length === 0
              ? 'Add prescription'
              : 'Add Another Prescription'}
        </button>
      )}
    </>
  );
}

function shopPriceMap(
  reading: { labServicePrices?: readonly { serviceId: string; price: string }[] },
  services: readonly LabServiceOption[],
): Record<string, string> {
  const prices: Record<string, string> = {};
  for (const service of services) {
    const override = reading.labServicePrices?.find((row) => row.serviceId === service.id)?.price;
    prices[service.id] =
      override !== undefined ? override : moneyToCents(service.price) === 0 ? '' : service.price;
  }
  return prices;
}

function lineLabId(line: CartLine, assignAll: boolean, billLabId: string): string | null {
  if (!needsPrescription(line.category, line.productName, line.prescriptionRequired)) {
    return null;
  }
  const reading = line.prescriptions.find((slot) => slot?.labOrgId) ?? line.prescriptions[0];
  if (!reading) {
    return null;
  }
  if (assignAll) {
    return billLabId.length > 0 ? billLabId : null;
  }
  return reading.labOrgId ?? null;
}

function lineTotal(unitPrice: string, quantity: number): string {
  const amount = Number(unitPrice);
  if (!Number.isFinite(amount)) {
    return '0.00';
  }
  return (amount * quantity).toFixed(2);
}
