import { prisma } from '@optiworld/db';
import {
  billHoldsHandover,
  centsToMoney,
  moneyToCents,
  type AuthSessionUser,
  type CreatePosInvoiceRequest,
  type HandOverPendingOrderRequest,
  type HandOverPendingOrderResult,
  type OfflineInvoice,
  type PendingOrderHold,
  type PendingOrderList,
  type PendingOrderRow,
} from '@optiworld/shared';

import { AppError } from '../lib/errors.js';
import { requiredShopOrgId } from '../lib/shop-org.js';

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const OPEN_LAB = new Set(['CANCELLED', 'OUTSOURCED', 'READY', 'DISPATCHED']);

export function invoiceHoldsHandover(input: CreatePosInvoiceRequest | OfflineInvoice): boolean {
  return billHoldsHandover(input);
}

export async function markInvoiceHandover(
  tx: Tx,
  invoiceId: string,
  pending: boolean,
): Promise<void> {
  await tx.invoice.update({
    where: { id: invoiceId },
    data: pending
      ? { handoverPending: true, handedOverAt: null }
      : { handoverPending: false, handedOverAt: new Date() },
  });
}

export async function clearInvoiceHandover(tx: Tx, invoiceId: string): Promise<void> {
  await tx.invoice.updateMany({
    where: { id: invoiceId, handoverPending: true },
    data: { handoverPending: false, handedOverAt: new Date() },
  });
}

export async function listPendingOrders(auth: AuthSessionUser): Promise<PendingOrderList> {
  const orgId = requiredShopOrgId(auth);
  const rows = await prisma.invoice.findMany({
    where: { orgId, handoverPending: true, cancelledAt: null },
    orderBy: { issuedAt: 'asc' },
    select: pendingSelect,
  });
  const orders = rows.map(toRow);
  const creditDue = orders.reduce((sum, row) => sum + moneyToCents(row.outstanding), 0);
  return { orders, total: orders.length, creditDue: centsToMoney(creditDue) };
}

export async function handOverPendingOrder(
  auth: AuthSessionUser,
  invoiceId: string,
  input: HandOverPendingOrderRequest,
): Promise<HandOverPendingOrderResult> {
  const orgId = requiredShopOrgId(auth);
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findFirst({
      where: { id: invoiceId, orgId },
      select: pendingSelect,
    });
    if (!invoice) {
      throw new AppError(404, 'NOT_FOUND', 'This bill was not found');
    }
    if (invoice.cancelledAt) {
      throw new AppError(409, 'ORDER_LOCKED', 'This bill is cancelled');
    }
    if (!invoice.handoverPending) {
      throw new AppError(409, 'ORDER_LOCKED', 'This bill is already handed over');
    }
    const hold = holdState(invoice);
    if (!hold.canHandOver) {
      throw new AppError(
        409,
        'ORDER_LOCKED',
        hold.blockedReason ?? 'This order is still in process',
      );
    }
    const due = outstandingCents(invoice);
    if (input.amountReceived !== undefined) {
      const requested = moneyToCents(input.amountReceived);
      if (requested > 0) {
        if (due <= 0) {
          throw new AppError(422, 'VALIDATION_ERROR', 'This bill has no credit due');
        }
        if (requested > due) {
          throw new AppError(422, 'VALIDATION_ERROR', 'Enter an amount up to the balance');
        }
        const left = due - requested;
        await tx.payment.create({
          data: {
            customerId: invoice.customerId,
            invoiceId: invoice.id,
            orgId,
            amount: centsToMoney(requested),
            method: 'CASH',
            notes: 'Amount received',
          },
        });
        if (left === 0 && invoice.status === 'CREDIT') {
          await tx.invoice.update({
            where: { id: invoice.id },
            data: { status: 'PAID' },
          });
        }
      }
    }
    const handedOverAt = new Date();
    await tx.invoice.update({
      where: { id: invoice.id },
      data: { handoverPending: false, handedOverAt },
    });
    await tx.auditLog.create({
      data: {
        orgId,
        userId: auth.userId,
        action: 'INVOICE_HANDED_OVER',
        entityType: 'Invoice',
        entityId: invoice.id,
        metadata: { invoiceNumber: invoice.invoiceNumber },
      },
    });
    const paidAfter =
      invoice.payments.reduce((sum, payment) => sum + moneyToCents(payment.amount.toFixed(2)), 0) +
      (input.amountReceived ? moneyToCents(input.amountReceived) : 0);
    const left = Math.max(0, moneyToCents(invoice.total.toFixed(2)) - paidAfter);
    return {
      id: invoice.id,
      handedOverAt: handedOverAt.toISOString(),
      outstanding: centsToMoney(left),
    };
  });
}

const pendingSelect = {
  id: true,
  invoiceNumber: true,
  issuedAt: true,
  cancelledAt: true,
  handoverPending: true,
  status: true,
  total: true,
  paymentType: true,
  customerId: true,
  customer: { select: { name: true } },
  payments: { select: { amount: true } },
  delivery: { select: { status: true } },
  shopLabOrder: { select: { status: true } },
  labJobs: { select: { status: true } },
} as const;

function toRow(invoice: PendingInvoice): PendingOrderRow {
  const hold = holdState(invoice);
  const paid = invoice.payments.reduce(
    (sum, payment) => sum + moneyToCents(payment.amount.toFixed(2)),
    0,
  );
  const total = moneyToCents(invoice.total.toFixed(2));
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    customerName: invoice.customer.name,
    issuedAt: invoice.issuedAt.toISOString(),
    total: centsToMoney(total),
    amountPaid: centsToMoney(paid),
    outstanding: centsToMoney(Math.max(0, total - paid)),
    paymentType: invoice.paymentType === 'CREDIT' ? 'CREDIT' : 'CASH',
    hold: hold.hold,
    holdLabel: hold.holdLabel,
    canHandOver: hold.canHandOver,
    blockedReason: hold.blockedReason,
  };
}

function holdState(invoice: PendingInvoice): {
  hold: PendingOrderHold;
  holdLabel: string;
  canHandOver: boolean;
  blockedReason: string | null;
} {
  if (invoice.delivery && invoice.delivery.status !== 'DELIVERED') {
    return {
      hold: 'DELIVERY',
      holdLabel: 'Home delivery',
      canHandOver: false,
      blockedReason: 'Mark this order delivered on Deliveries.',
    };
  }
  if (invoice.shopLabOrder && invoice.shopLabOrder.status !== 'DELIVERED') {
    return {
      hold: 'LAB',
      holdLabel: 'Shop lab',
      canHandOver: false,
      blockedReason: 'Finish this order on Orders in Lab, then hand it over there.',
    };
  }
  const openLab = invoice.labJobs.filter((job) => !OPEN_LAB.has(job.status));
  if (openLab.length > 0) {
    return {
      hold: 'LAB',
      holdLabel: 'Laboratory',
      canHandOver: false,
      blockedReason: 'Wait until the laboratory job is ready.',
    };
  }
  return {
    hold: invoice.labJobs.length > 0 ? 'LAB' : 'SHOP',
    holdLabel: invoice.labJobs.length > 0 ? 'Ready for collection' : 'In queue',
    canHandOver: true,
    blockedReason: null,
  };
}

function outstandingCents(invoice: PendingInvoice): number {
  const paid = invoice.payments.reduce(
    (sum, payment) => sum + moneyToCents(payment.amount.toFixed(2)),
    0,
  );
  return Math.max(0, moneyToCents(invoice.total.toFixed(2)) - paid);
}

type PendingInvoice = {
  id: string;
  invoiceNumber: number;
  issuedAt: Date;
  cancelledAt: Date | null;
  handoverPending: boolean;
  status: 'PAID' | 'CREDIT';
  total: { toFixed: (digits: number) => string };
  paymentType: string;
  customerId: string;
  customer: { name: string };
  payments: readonly { amount: { toFixed: (digits: number) => string } }[];
  delivery: { status: string } | null;
  shopLabOrder: { status: string } | null;
  labJobs: readonly { status: string }[];
};
