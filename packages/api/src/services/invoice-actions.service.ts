import { prisma } from '@optiworld/db';
import { centsToMoney, moneyToCents, type AuthSessionUser } from '@optiworld/shared';

import { AppError } from '../lib/errors.js';
import { requiredShopOrgId } from '../lib/shop-org.js';
import { returnMovementNote } from './inventory.service.js';
import { syncInvoiceToKhaata } from './khaata-book.service.js';

export async function clearInvoiceCredit(
  auth: AuthSessionUser,
  invoiceId: string,
  amount?: string,
): Promise<{ id: string; status: 'PAID' | 'CREDIT'; outstanding: string }> {
  const orgId = requiredRetailerOrgId(auth);
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findFirst({
      where: { id: invoiceId, orgId },
      select: {
        id: true,
        customerId: true,
        status: true,
        cancelledAt: true,
        total: true,
        payments: { select: { amount: true } },
      },
    });
    if (!invoice) {
      throw new AppError(404, 'NOT_FOUND', 'Invoice was not found');
    }
    const paid = invoice.payments.reduce(
      (sum, payment) => sum + moneyToCents(payment.amount.toFixed(2)),
      0,
    );
    const due = Math.max(0, moneyToCents(invoice.total.toFixed(2)) - paid);
    if (invoice.cancelledAt) {
      throw new AppError(409, 'ORDER_LOCKED', 'This bill is cancelled');
    }
    if (invoice.status !== 'CREDIT' || due <= 0) {
      throw new AppError(422, 'VALIDATION_ERROR', 'This sale has no outstanding credit');
    }
    const requested = amount === undefined ? due : moneyToCents(amount);
    if (requested <= 0 || requested > due) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Enter an amount up to the balance');
    }
    const left = due - requested;
    const status = left === 0 ? 'PAID' : 'CREDIT';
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
    if (status === 'PAID') {
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: 'PAID' },
      });
    }
    await tx.auditLog.create({
      data: {
        orgId,
        userId: auth.userId,
        action: 'INVOICE_CREDIT_CLEARED',
        entityType: 'Invoice',
        entityId: invoice.id,
        metadata: { amount: centsToMoney(requested), outstanding: centsToMoney(left) },
      },
    });
    await syncInvoiceToKhaata(tx, orgId, invoice.id);
    return { id: invoice.id, status, outstanding: centsToMoney(left) };
  });
}

export async function removeInvoice(
  auth: AuthSessionUser,
  invoiceId: string,
  reason: string,
): Promise<{ id: string }> {
  const orgId = requiredRetailerOrgId(auth);
  const savedReason = reason.trim();
  if (savedReason.length === 0) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Enter the reason.');
  }
  await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findFirst({
      where: { id: invoiceId, orgId },
      select: {
        id: true,
        invoiceNumber: true,
        cancelledAt: true,
        items: {
          select: {
            inventoryBatchId: true,
            productName: true,
            quantity: true,
            stockShortfall: true,
          },
        },
        labJobs: { select: { id: true, status: true } },
        labBills: { select: { status: true } },
      },
    });
    if (!invoice) {
      throw new AppError(404, 'NOT_FOUND', 'Invoice was not found');
    }
    if (invoice.cancelledAt) {
      throw new AppError(409, 'ORDER_LOCKED', 'This bill is already removed');
    }
    if (invoice.labBills.some((bill) => bill.status !== 'VOID')) {
      throw new AppError(
        422,
        'VALIDATION_ERROR',
        'This sale has a lab bill that is still open or paid',
      );
    }
    if (invoice.labJobs.some((job) => job.status !== 'CANCELLED' && job.status !== 'REJECTED')) {
      throw new AppError(
        422,
        'VALIDATION_ERROR',
        'This sale is linked to a lab job and cannot be removed',
      );
    }
    for (const item of invoice.items) {
      const restore = Math.max(0, item.quantity - item.stockShortfall);
      if (!item.inventoryBatchId || restore === 0) {
        continue;
      }
      const batch = await tx.inventoryBatch.findFirst({
        where: { id: item.inventoryBatchId, orgId },
        select: { id: true, stockQty: true },
      });
      if (!batch) {
        continue;
      }
      const balanceAfter = batch.stockQty + restore;
      await tx.inventoryBatch.update({
        where: { id: batch.id },
        data: { stockQty: balanceAfter },
      });
      await tx.stockMovement.create({
        data: {
          orgId,
          batchId: batch.id,
          type: 'CORRECTION',
          quantityChange: restore,
          balanceAfter,
          note: returnMovementNote(restore, item.productName, invoice.invoiceNumber, auth.name),
          createdByUserId: auth.userId,
        },
      });
    }
    await tx.invoice.update({
      where: { id: invoice.id },
      data: { cancelledAt: new Date(), handoverPending: false },
    });
    await tx.auditLog.create({
      data: {
        orgId,
        userId: auth.userId,
        action: 'INVOICE_REMOVED',
        entityType: 'Invoice',
        entityId: invoice.id,
        metadata: { invoiceNumber: invoice.invoiceNumber, reason: savedReason },
      },
    });
    await syncInvoiceToKhaata(tx, orgId, invoice.id);
  });
  return { id: invoiceId };
}

function requiredRetailerOrgId(auth: AuthSessionUser): string {
  return requiredShopOrgId(auth);
}
