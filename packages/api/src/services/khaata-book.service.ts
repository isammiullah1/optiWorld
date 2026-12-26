import { prisma } from '@optiworld/db';
import { centsToMoney, moneyToCents, type KhaataOpeningKind } from '@optiworld/shared';

type KhaataTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const DAY_MS = 24 * 60 * 60 * 1000;

export type KhaataMoneyRow = {
  id: string;
  kind: 'OPENING' | 'CREDIT_SALE' | 'MANUAL_DUE' | 'PAYMENT' | 'SALE_REVERSAL';
  given: { toFixed: (digits: number) => string };
  received: { toFixed: (digits: number) => string };
  recordedAt: Date;
  invoiceId: string | null;
};

export function khaataBalanceCents(entries: readonly KhaataMoneyRow[]): number {
  return entries.reduce(
    (sum, entry) =>
      sum + moneyToCents(entry.given.toFixed(2)) - moneyToCents(entry.received.toFixed(2)),
    0,
  );
}

export function khaataPendingDays(entries: readonly KhaataMoneyRow[], now = new Date()): number {
  const remaining = unpaidDebits(entries);
  let pending = 0;
  for (const debit of remaining) {
    if (debit.left <= 0) {
      continue;
    }
    pending = Math.max(pending, ageDays(debit.recordedAt, now));
  }
  return pending;
}

export function unpaidDebits(
  entries: readonly KhaataMoneyRow[],
): Array<{ id: string; invoiceId: string | null; recordedAt: Date; left: number; given: number }> {
  const ordered = [...entries].sort(
    (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime() || a.id.localeCompare(b.id),
  );
  const debits = ordered
    .filter((entry) => moneyToCents(entry.given.toFixed(2)) > 0)
    .map((entry) => ({
      id: entry.id,
      invoiceId: entry.invoiceId,
      recordedAt: entry.recordedAt,
      given: moneyToCents(entry.given.toFixed(2)),
      left: moneyToCents(entry.given.toFixed(2)),
    }));
  let received = ordered.reduce((sum, entry) => sum + moneyToCents(entry.received.toFixed(2)), 0);
  for (const debit of debits) {
    const take = Math.min(debit.left, received);
    debit.left -= take;
    received -= take;
  }
  return debits;
}

export async function ensureKhaataAccount(
  tx: KhaataTx,
  orgId: string,
  customerId: string,
  openingCents: number,
  openedAt = new Date(),
  openingKind: KhaataOpeningKind = 'UDHAAR',
): Promise<{ id: string; created: boolean }> {
  const existing = await tx.khaataAccount.findFirst({
    where: { orgId, customerId },
    select: { id: true },
  });
  if (existing) {
    return { id: existing.id, created: false };
  }
  const account = await tx.khaataAccount.create({
    data: { orgId, customerId, openedAt },
    select: { id: true },
  });
  if (openingCents > 0) {
    const paymentReceived = openingKind === 'PAYMENT_RECEIVED';
    await tx.khaataEntry.create({
      data: {
        orgId,
        accountId: account.id,
        customerId,
        kind: 'OPENING',
        given: paymentReceived ? '0.00' : centsToMoney(openingCents),
        received: paymentReceived ? centsToMoney(openingCents) : '0.00',
        detail: paymentReceived ? 'Opening payment received' : 'Opening balance',
        recordedAt: openedAt,
      },
    });
  }
  await backfillCustomerInvoices(tx, orgId, account.id, customerId);
  return { id: account.id, created: true };
}

export async function syncInvoiceToKhaata(
  tx: KhaataTx,
  orgId: string,
  invoiceId: string,
): Promise<void> {
  const invoice = await tx.invoice.findFirst({
    where: { id: invoiceId, orgId },
    select: {
      id: true,
      customerId: true,
      invoiceNumber: true,
      status: true,
      paymentType: true,
      total: true,
      issuedAt: true,
      cancelledAt: true,
      payments: { select: { id: true, amount: true, recordedAt: true, notes: true } },
    },
  });
  if (!invoice) {
    return;
  }
  const paid = invoice.payments.reduce(
    (sum, payment) => sum + moneyToCents(payment.amount.toFixed(2)),
    0,
  );
  const remaining = Math.max(0, moneyToCents(invoice.total.toFixed(2)) - paid);
  const creditSale =
    invoice.paymentType === 'CREDIT' || invoice.status === 'CREDIT' || remaining > 0;
  const account = await tx.khaataAccount.findFirst({
    where: { orgId, customerId: invoice.customerId },
    select: { id: true },
  });
  if (!account) {
    if (!creditSale || invoice.cancelledAt || remaining <= 0) {
      return;
    }
    await ensureKhaataAccount(tx, orgId, invoice.customerId, 0, invoice.issuedAt);
    return;
  }
  await postInvoiceEntries(tx, orgId, account.id, invoice);
}

export async function syncCustomerPaymentsToKhaata(
  tx: KhaataTx,
  orgId: string,
  customerId: string,
): Promise<void> {
  const account = await tx.khaataAccount.findFirst({
    where: { orgId, customerId },
    select: { id: true },
  });
  if (!account) {
    return;
  }
  await backfillCustomerInvoices(tx, orgId, account.id, customerId);
}

async function backfillCustomerInvoices(
  tx: KhaataTx,
  orgId: string,
  accountId: string,
  customerId: string,
): Promise<void> {
  const invoices = await tx.invoice.findMany({
    where: {
      orgId,
      customerId,
      OR: [{ paymentType: 'CREDIT' }, { status: 'CREDIT' }],
    },
    orderBy: { issuedAt: 'asc' },
    select: {
      id: true,
      customerId: true,
      invoiceNumber: true,
      status: true,
      paymentType: true,
      total: true,
      issuedAt: true,
      cancelledAt: true,
      payments: { select: { id: true, amount: true, recordedAt: true, notes: true } },
    },
  });
  for (const invoice of invoices) {
    await postInvoiceEntries(tx, orgId, accountId, invoice);
  }
}

async function postInvoiceEntries(
  tx: KhaataTx,
  orgId: string,
  accountId: string,
  invoice: {
    id: string;
    customerId: string;
    invoiceNumber: number;
    total: { toFixed: (digits: number) => string };
    issuedAt: Date;
    cancelledAt: Date | null;
    payments: readonly {
      id: string;
      amount: { toFixed: (digits: number) => string };
      recordedAt: Date;
      notes: string | null;
    }[];
  },
): Promise<void> {
  const sale = await tx.khaataEntry.findFirst({
    where: { accountId, invoiceId: invoice.id, kind: 'CREDIT_SALE' },
    select: { id: true, given: true },
  });
  const total = invoice.total.toFixed(2);
  if (!sale) {
    await tx.khaataEntry.create({
      data: {
        orgId,
        accountId,
        customerId: invoice.customerId,
        kind: 'CREDIT_SALE',
        given: total,
        received: '0.00',
        detail: `Credit sale · Invoice #${invoice.invoiceNumber}`,
        invoiceId: invoice.id,
        recordedAt: invoice.issuedAt,
      },
    });
  } else if (sale.given.toFixed(2) !== total) {
    await tx.khaataEntry.update({
      where: { id: sale.id },
      data: { given: total },
    });
  }
  for (const payment of invoice.payments) {
    const existing = await tx.khaataEntry.findFirst({
      where: { paymentId: payment.id },
      select: { id: true },
    });
    if (existing) {
      continue;
    }
    await tx.khaataEntry.create({
      data: {
        orgId,
        accountId,
        customerId: invoice.customerId,
        kind: 'PAYMENT',
        given: '0.00',
        received: payment.amount.toFixed(2),
        detail: 'Payment received',
        note: payment.notes,
        invoiceId: invoice.id,
        paymentId: payment.id,
        recordedAt: payment.recordedAt,
      },
    });
  }
  if (!invoice.cancelledAt) {
    return;
  }
  const reversal = await tx.khaataEntry.findFirst({
    where: { accountId, invoiceId: invoice.id, kind: 'SALE_REVERSAL' },
    select: { id: true },
  });
  if (reversal) {
    return;
  }
  const paid = invoice.payments.reduce(
    (sum, payment) => sum + moneyToCents(payment.amount.toFixed(2)),
    0,
  );
  const unpaid = Math.max(0, moneyToCents(invoice.total.toFixed(2)) - paid);
  if (unpaid <= 0) {
    return;
  }
  await tx.khaataEntry.create({
    data: {
      orgId,
      accountId,
      customerId: invoice.customerId,
      kind: 'SALE_REVERSAL',
      given: '0.00',
      received: centsToMoney(unpaid),
      detail: `Cancelled · Invoice #${invoice.invoiceNumber}`,
      invoiceId: invoice.id,
      recordedAt: invoice.cancelledAt,
    },
  });
}

function ageDays(issuedAt: Date, now: Date): number {
  return Math.max(0, Math.round((utcDay(now) - utcDay(issuedAt)) / DAY_MS));
}

function utcDay(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}
