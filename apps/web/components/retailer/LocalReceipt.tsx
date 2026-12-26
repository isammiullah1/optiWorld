'use client';

import {
  centsToMoney,
  labJobNamesForIds,
  moneyToCents,
  withReceiptPrescriptionTitle,
  type LinePrescriptionInput,
  type PosReceipt,
} from '@optiworld/shared';
import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';

import { readPosMeta, readPosSnapshot } from '@/lib/offline/pos-db';

import { prescriptionLabel } from './item-prescription';
import { loadLabRateCard, loadShopLabServices } from './lab-api';
import { loadShopExpenseServices } from './pos-api';
import { ReceiptView } from './ReceiptView';

export function LocalReceipt({ localId }: { localId: string }): React.ReactElement {
  const { data: session } = useSession();
  const [receipt, setReceipt] = useState<PosReceipt | null>(null);
  const [missing, setMissing] = useState(false);
  const preparedByName = session?.user.name?.trim() || null;
  const accessToken = session?.accessToken ?? null;

  useEffect(() => {
    void Promise.all([
      readPosSnapshot(),
      readPosMeta('orgName'),
      readPosMeta('billPad'),
      loadLocalLabJobNames(accessToken),
    ]).then(([snapshot, orgName, billPad, jobNames]) => {
      const invoice = snapshot.invoices.find((entry) => entry.localId === localId);
      const customer = snapshot.customers.find((entry) => entry.id === invoice?.customerId);
      if (!invoice) {
        setMissing(true);
        return;
      }
      const subtotalCents = invoice.items.reduce(
        (sum, item) => sum + Number(item.unitPrice) * item.quantity,
        0,
      );
      const pad = readBillPad(billPad);
      const totalCents = moneyToCents(invoice.total);
      const receivedCents =
        invoice.amountReceived !== undefined
          ? moneyToCents(invoice.amountReceived)
          : invoice.status === 'CREDIT'
            ? 0
            : totalCents;
      const outstandingCents =
        invoice.status === 'CREDIT' ? Math.max(0, totalCents - receivedCents) : 0;
      setReceipt({
        id: invoice.localId,
        invoiceNumber: invoice.invoiceNumber ?? 0,
        issuedAt: invoice.issuedAt,
        businessName: orgName ?? (pad.shopName || 'Shop'),
        billHeading: pad.heading,
        billTagline: pad.tagline,
        billTerms: pad.terms,
        billLogoUrl: pad.logoUrl,
        businessPhone: pad.phone,
        businessAddress: pad.address,
        customerName: customer?.name ?? 'Customer',
        customerPhone: customer?.phone ?? null,
        customerWhatsapp: null,
        preparedByName,
        customerGender: null,
        customerDateOfBirth: null,
        paymentType: invoice.paymentType,
        outstanding: centsToMoney(outstandingCents),
        amountPaid: centsToMoney(receivedCents),
        payments:
          receivedCents > 0
            ? [
                {
                  amount: centsToMoney(receivedCents),
                  recordedAt: invoice.issuedAt,
                  notes: invoice.paymentType === 'CREDIT' ? 'Amount received' : null,
                },
              ]
            : [],
        status: invoice.status,
        subtotal: subtotalCents.toFixed(2),
        discount: invoice.discount,
        deliveryCharge: invoice.deliveryCharge ?? '0.00',
        deliveryAddress: invoice.deliveryAddress ?? null,
        handoverPending: invoice.handoverPending === true,
        handedOverAt: null,
        total: invoice.total,
        labReference: invoice.labJob?.referenceNumber ?? null,
        cancelledAt: null,
        labJobs: [],
        items: invoice.items.map((item) => ({
          id: item.localItemId,
          productName: item.productName,
          priceCode: item.priceCode,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: (Number(item.unitPrice) * item.quantity).toFixed(2),
          prescriptionSummary: localPrescriptionSummary(item),
          prescriptionSummaries: localPrescriptionLines(item),
          prescriptionLabJobs: localPrescriptionLabJobs(item, jobNames),
          prescription: item.prescription
            ? {
                right: item.prescription.right,
                left: item.prescription.left,
                add: item.prescription.add,
                pd: item.prescription.pd,
                title: item.prescription.title ?? '',
                notes: item.prescription.notes,
              }
            : null,
        })),
        costing: null,
      });
    });
  }, [accessToken, localId, preparedByName]);

  if (missing) {
    return <p className="text-sm text-ink2">This receipt is not on this device.</p>;
  }
  if (!receipt) {
    return <div className="h-40 animate-pulse rounded-xl border border-line bg-white" />;
  }
  return (
    <ReceiptView
      receipt={{ ...receipt, invoiceNumber: receipt.invoiceNumber || 0 }}
      pending
      notice={null}
      sending={false}
      onWhatsApp={() => undefined}
      onPrint={() => window.print()}
    />
  );
}

type LocalReading =
  (Parameters<typeof prescriptionLabel>[0] & Partial<LinePrescriptionInput>) | null;

function localSlots(item: {
  prescription?: LocalReading;
  prescriptions?: LocalReading[];
}): LocalReading[] {
  return item.prescriptions && item.prescriptions.length > 0
    ? item.prescriptions
    : item.prescription
      ? [item.prescription]
      : [];
}

function localPrescriptionLines(item: {
  prescription?: LocalReading;
  prescriptions?: LocalReading[];
}): string[] {
  return localSlots(item).flatMap((slot) => {
    const text = prescriptionLabel(slot ?? null);
    const titled = text ? withReceiptPrescriptionTitle(slot?.title, text) : null;
    return titled ? [titled] : [];
  });
}

function localPrescriptionLabJobs(
  item: {
    prescription?: LocalReading;
    prescriptions?: LocalReading[];
  },
  namesById: ReadonlyMap<string, string>,
): string[][] {
  return localSlots(item).flatMap((slot) => {
    const text = prescriptionLabel(slot ?? null);
    return text ? [labJobNamesForIds(slot?.labServiceIds, namesById)] : [];
  });
}

async function loadLocalLabJobNames(accessToken: string | null): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  if (!accessToken) {
    return names;
  }
  try {
    const [shop, connected] = await Promise.all([
      loadShopExpenseServices(accessToken),
      loadShopLabServices(accessToken),
    ]);
    for (const service of shop) {
      names.set(service.id, service.name);
    }
    for (const group of connected) {
      for (const service of group.services) {
        names.set(service.id, service.name);
      }
      if (group.services.length === 0) {
        const rateCard = await loadLabRateCard(accessToken, group.labOrgId);
        for (const service of rateCard) {
          names.set(service.id, service.name);
        }
      }
    }
  } catch {
    return names;
  }
  return names;
}

function localPrescriptionSummary(item: {
  prescription?: LocalReading;
  prescriptions?: LocalReading[];
}): string | null {
  const lines = localPrescriptionLines(item);
  if (lines.length === 0) {
    return null;
  }
  if (lines.length === 1) {
    return lines[0] ?? null;
  }
  return lines.map((line, index) => `Prescription ${index + 1}: ${line}`).join('\n');
}

function readBillPad(raw: string | null): {
  heading: string;
  tagline: string;
  terms: string;
  logoUrl: string | null;
  phone: string | null;
  address: string | null;
  shopName: string;
} {
  const empty = {
    heading: '',
    tagline: '',
    terms: '',
    logoUrl: null,
    phone: null,
    address: null,
    shopName: '',
  };
  if (!raw) {
    return empty;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return empty;
    }
    const record = parsed as Record<string, unknown>;
    return {
      heading: typeof record.heading === 'string' ? record.heading : '',
      tagline: typeof record.tagline === 'string' ? record.tagline : '',
      terms: typeof record.terms === 'string' ? record.terms : '',
      logoUrl: typeof record.logoUrl === 'string' ? record.logoUrl : null,
      phone: typeof record.phone === 'string' ? record.phone : null,
      address: typeof record.address === 'string' ? record.address : null,
      shopName: typeof record.shopName === 'string' ? record.shopName : '',
    };
  } catch {
    return empty;
  }
}
