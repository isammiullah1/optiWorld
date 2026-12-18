import { prisma } from '@optiworld/db';
import {
  centsToMoney,
  moneyToCents,
  type AddWholesalerBookChargeRequest,
  type AuthSessionUser,
  type CreateWholesalerBookAccountRequest,
  type CreateWholesalerOrderRequest,
  type ReceiveRetailerCreditRequest,
  type WholesalerLedger,
  type WholesalerLedgerRow,
} from '@optiworld/shared';

import { AppError } from '../lib/errors.js';

export async function createWholesalerOrder(
  auth: AuthSessionUser,
  input: CreateWholesalerOrderRequest,
): Promise<{ id: string }> {
  const wholesalerOrgId = requireWholesaler(auth);
  const connection = await prisma.retailerConnection.findFirst({
    where: {
      wholesalerOrgId,
      retailerOrgId: input.retailerOrgId,
      status: 'APPROVED',
    },
    include: {
      retailer: { select: { name: true } },
      wholesaler: { select: { name: true } },
    },
  });
  if (!connection) {
    throw new AppError(403, 'CONNECTION_REQUIRED', 'Choose a retailer with an approved connection');
  }

  const products = await prisma.catalogProduct.findMany({
    where: {
      orgId: wholesalerOrgId,
      deletedAt: null,
      id: { in: input.items.map((item) => item.catalogProductId) },
    },
  });
  if (products.length !== input.items.length) {
    throw new AppError(422, 'VALIDATION_ERROR', 'A product is not in your catalog');
  }
  const productById = new Map(products.map((product) => [product.id, product]));
  const lines = input.items.map((item) => {
    const product = productById.get(item.catalogProductId);
    if (!product) {
      throw new AppError(422, 'VALIDATION_ERROR', 'A product is not in your catalog');
    }
    if (product.isPriceOnRequest || !product.listedPrice) {
      throw new AppError(
        422,
        'VALIDATION_ERROR',
        `${product.name} needs a listed price before it can go on an order`,
      );
    }
    return {
      catalogProductId: product.id,
      productName: product.name,
      quantity: item.quantity,
      agreedPrice: product.listedPrice.toFixed(2),
    };
  });
  const totalCents = lines.reduce(
    (sum, line) => sum + moneyToCents(line.agreedPrice) * line.quantity,
    0,
  );
  const totalValue = centsToMoney(totalCents);
  const received = input.settlement === 'CASH' ? totalValue : '0.00';

  const order = await prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        wholesalerOrgId,
        retailerOrgId: connection.retailerOrgId,
        connectionId: connection.id,
        status: 'PENDING',
        totalValue,
        settlement: input.settlement,
        amountReceived: received,
        notes: input.notes && input.notes.length > 0 ? input.notes : null,
        items: { create: lines },
      },
    });
    if (input.settlement === 'CASH') {
      await tx.orderReceipt.create({
        data: {
          orderId: created.id,
          wholesalerOrgId,
          retailerOrgId: connection.retailerOrgId,
          amount: totalValue,
          notes: 'Cash taken when the order was opened',
          recordedByUserId: auth.userId,
        },
      });
    }
    const thread = await tx.chatThread.create({ data: { orderId: created.id } });
    await tx.chatMessage.create({
      data: {
        threadId: thread.id,
        senderOrgId: wholesalerOrgId,
        senderUserId: auth.userId,
        content: `${connection.wholesaler.name} opened this order for ${connection.retailer.name}. Settlement is ${input.settlement === 'CASH' ? 'cash' : 'credit'}.`,
        messageType: 'SYSTEM',
      },
    });
    await tx.alert.create({
      data: {
        orgId: connection.retailerOrgId,
        type: 'ORDER_PLACED',
        title: 'New order',
        body: `${connection.wholesaler.name} opened an order for your shop.`,
        relatedEntityId: created.id,
        relatedEntityType: 'Order',
      },
    });
    return created;
  });

  return { id: order.id };
}

const CONNECTED_PAYMENT_DAYS = 30;

type BucketCents = {
  current: number;
  days31to60: number;
  days61to90: number;
  days90plus: number;
};

export async function getWholesalerLedger(auth: AuthSessionUser): Promise<WholesalerLedger> {
  const wholesalerOrgId = requireWholesaler(auth);
  const [connections, orders, accounts] = await Promise.all([
    prisma.retailerConnection.findMany({
      where: { wholesalerOrgId, status: 'APPROVED' },
      include: { retailer: { select: { name: true, city: true, phone: true } } },
      orderBy: { retailer: { name: 'asc' } },
    }),
    prisma.order.findMany({
      where: {
        wholesalerOrgId,
        settlement: { not: null },
        status: { not: 'CANCELLED' },
      },
      select: {
        retailerOrgId: true,
        settlement: true,
        totalValue: true,
        amountReceived: true,
        createdAt: true,
      },
    }),
    prisma.wholesalerBookAccount.findMany({
      where: { wholesalerOrgId },
      include: { entries: { orderBy: { recordedAt: 'asc' } } },
      orderBy: { name: 'asc' },
    }),
  ]);

  const byRetailer = new Map<
    string,
    { cashCents: number; openCreditOrders: number; buckets: BucketCents }
  >();
  for (const order of orders) {
    const current = byRetailer.get(order.retailerOrgId) ?? {
      cashCents: 0,
      openCreditOrders: 0,
      buckets: emptyBuckets(),
    };
    const received = moneyToCents(order.amountReceived.toFixed(2));
    current.cashCents += received;
    if (order.settlement === 'CREDIT' && order.totalValue) {
      const due = moneyToCents(order.totalValue.toFixed(2)) - received;
      if (due > 0) {
        current.openCreditOrders += 1;
        addAge(current.buckets, ageDays(order.createdAt), due);
      }
    }
    byRetailer.set(order.retailerOrgId, current);
  }

  const connected: WholesalerLedgerRow[] = connections.map((connection) => {
    const totals = byRetailer.get(connection.retailerOrgId) ?? {
      cashCents: 0,
      openCreditOrders: 0,
      buckets: emptyBuckets(),
    };
    return ledgerRow({
      id: connection.id,
      source: 'CONNECTED',
      retailerOrgId: connection.retailerOrgId,
      accountId: null,
      retailerName: connection.retailer.name,
      city: connection.retailer.city,
      phone: connection.retailer.phone,
      paymentDays: CONNECTED_PAYMENT_DAYS,
      cashCents: totals.cashCents,
      openCreditOrders: totals.openCreditOrders,
      buckets: totals.buckets,
    });
  });

  const manual: WholesalerLedgerRow[] = accounts.map((account) => {
    const settled = settleBook(account.entries);
    return ledgerRow({
      id: account.id,
      source: 'MANUAL',
      retailerOrgId: null,
      accountId: account.id,
      retailerName: account.name,
      city: account.city,
      phone: account.phone,
      paymentDays: account.paymentDays,
      cashCents: settled.cashCents,
      openCreditOrders: settled.openCharges,
      buckets: settled.buckets,
    });
  });

  const rows = [...connected, ...manual].sort((left, right) =>
    left.retailerName.localeCompare(right.retailerName),
  );
  return {
    cashReceived: centsToMoney(rows.reduce((sum, row) => sum + moneyToCents(row.cashReceived), 0)),
    creditOutstanding: centsToMoney(
      rows.reduce((sum, row) => sum + moneyToCents(row.creditOutstanding), 0),
    ),
    retailersWithDues: rows.filter((row) => moneyToCents(row.creditOutstanding) > 0).length,
    overdue30Plus: rows.filter((row) => row.status !== 'CURRENT').length,
    overdue60Plus: rows.filter((row) => row.status === 'OVERDUE').length,
    rows,
  };
}

export async function createWholesalerBookAccount(
  auth: AuthSessionUser,
  input: CreateWholesalerBookAccountRequest,
): Promise<WholesalerLedger> {
  const wholesalerOrgId = requireWholesaler(auth);
  const opening = moneyToCents(input.openingBalance);
  await prisma.$transaction(async (tx) => {
    const account = await tx.wholesalerBookAccount.create({
      data: {
        wholesalerOrgId,
        name: input.name.trim(),
        phone: emptyToNull(input.phone),
        city: emptyToNull(input.city),
        paymentDays: input.paymentDays,
        notes: emptyToNull(input.notes),
      },
    });
    if (opening > 0) {
      await tx.wholesalerBookEntry.create({
        data: {
          accountId: account.id,
          wholesalerOrgId,
          kind: 'CHARGE',
          amount: centsToMoney(opening),
          note: 'Opening balance',
          recordedByUserId: auth.userId,
        },
      });
    }
  });
  return getWholesalerLedger(auth);
}

export async function addWholesalerBookCharge(
  auth: AuthSessionUser,
  accountId: string,
  input: AddWholesalerBookChargeRequest,
): Promise<WholesalerLedger> {
  const wholesalerOrgId = requireWholesaler(auth);
  const account = await prisma.wholesalerBookAccount.findFirst({
    where: { id: accountId, wholesalerOrgId },
    select: { id: true },
  });
  if (!account) {
    throw new AppError(404, 'NOT_FOUND', 'That retailer is not in this ledger');
  }
  await prisma.wholesalerBookEntry.create({
    data: {
      accountId,
      wholesalerOrgId,
      kind: 'CHARGE',
      amount: input.amount,
      note: input.note && input.note.length > 0 ? input.note : null,
      recordedByUserId: auth.userId,
    },
  });
  return getWholesalerLedger(auth);
}

export async function receiveRetailerCredit(
  auth: AuthSessionUser,
  input: ReceiveRetailerCreditRequest,
): Promise<WholesalerLedger> {
  const wholesalerOrgId = requireWholesaler(auth);
  if (input.accountId) {
    await receiveBookPayment(auth, wholesalerOrgId, input.accountId, input.amount, input.notes);
    return getWholesalerLedger(auth);
  }
  const retailerOrgId = input.retailerOrgId;
  if (!retailerOrgId) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Choose one retailer');
  }
  const connection = await prisma.retailerConnection.findFirst({
    where: {
      wholesalerOrgId,
      retailerOrgId,
      status: 'APPROVED',
    },
    select: { id: true },
  });
  if (!connection) {
    throw new AppError(403, 'CONNECTION_REQUIRED', 'This retailer is not connected');
  }

  const paymentCents = moneyToCents(input.amount);
  await prisma.$transaction(async (tx) => {
    const orders = await tx.order.findMany({
      where: {
        wholesalerOrgId,
        retailerOrgId,
        settlement: 'CREDIT',
        status: { not: 'CANCELLED' },
      },
      orderBy: { createdAt: 'asc' },
    });
    let remaining = paymentCents;
    for (const order of orders) {
      if (!order.totalValue || remaining === 0) {
        continue;
      }
      const due =
        moneyToCents(order.totalValue.toFixed(2)) - moneyToCents(order.amountReceived.toFixed(2));
      if (due <= 0) {
        continue;
      }
      const take = Math.min(due, remaining);
      await tx.order.update({
        where: { id: order.id },
        data: {
          amountReceived: centsToMoney(moneyToCents(order.amountReceived.toFixed(2)) + take),
        },
      });
      await tx.orderReceipt.create({
        data: {
          orderId: order.id,
          wholesalerOrgId,
          retailerOrgId,
          amount: centsToMoney(take),
          notes: input.notes && input.notes.length > 0 ? input.notes : null,
          recordedByUserId: auth.userId,
        },
      });
      remaining -= take;
    }
    if (remaining > 0) {
      throw new AppError(
        422,
        'VALIDATION_ERROR',
        'That amount is more than the credit still outstanding',
      );
    }
  });

  return getWholesalerLedger(auth);
}

async function receiveBookPayment(
  auth: AuthSessionUser,
  wholesalerOrgId: string,
  accountId: string,
  amount: string,
  notes: string | undefined,
): Promise<void> {
  const account = await prisma.wholesalerBookAccount.findFirst({
    where: { id: accountId, wholesalerOrgId },
    include: { entries: true },
  });
  if (!account) {
    throw new AppError(404, 'NOT_FOUND', 'That retailer is not in this ledger');
  }
  const outstanding = settleBook(account.entries).buckets;
  const due =
    outstanding.current + outstanding.days31to60 + outstanding.days61to90 + outstanding.days90plus;
  if (moneyToCents(amount) > due) {
    throw new AppError(
      422,
      'VALIDATION_ERROR',
      'That amount is more than the credit still outstanding',
    );
  }
  await prisma.wholesalerBookEntry.create({
    data: {
      accountId,
      wholesalerOrgId,
      kind: 'PAYMENT',
      amount,
      note: notes && notes.length > 0 ? notes : null,
      recordedByUserId: auth.userId,
    },
  });
}

function settleBook(
  entries: Array<{
    kind: 'CHARGE' | 'PAYMENT';
    amount: { toFixed: (digits: number) => string };
    recordedAt: Date;
  }>,
): { cashCents: number; openCharges: number; buckets: BucketCents } {
  const charges = entries.filter((entry) => entry.kind === 'CHARGE');
  const payments = entries.filter((entry) => entry.kind === 'PAYMENT');
  let remaining = payments.reduce((sum, entry) => sum + moneyToCents(entry.amount.toFixed(2)), 0);
  const buckets = emptyBuckets();
  let openCharges = 0;
  for (const charge of charges) {
    let open = moneyToCents(charge.amount.toFixed(2));
    const take = Math.min(open, remaining);
    open -= take;
    remaining -= take;
    if (open > 0) {
      openCharges += 1;
      addAge(buckets, ageDays(charge.recordedAt), open);
    }
  }
  return {
    cashCents: payments.reduce((sum, entry) => sum + moneyToCents(entry.amount.toFixed(2)), 0),
    openCharges,
    buckets,
  };
}

function ledgerRow(input: {
  id: string;
  source: 'CONNECTED' | 'MANUAL';
  retailerOrgId: string | null;
  accountId: string | null;
  retailerName: string;
  city: string | null;
  phone: string | null;
  paymentDays: number;
  cashCents: number;
  openCreditOrders: number;
  buckets: BucketCents;
}): WholesalerLedgerRow {
  const due =
    input.buckets.current +
    input.buckets.days31to60 +
    input.buckets.days61to90 +
    input.buckets.days90plus;
  return {
    id: input.id,
    source: input.source,
    retailerOrgId: input.retailerOrgId,
    accountId: input.accountId,
    retailerName: input.retailerName,
    city: input.city,
    phone: input.phone,
    paymentDays: input.paymentDays,
    cashReceived: centsToMoney(input.cashCents),
    creditOutstanding: centsToMoney(due),
    openCreditOrders: input.openCreditOrders,
    current: centsToMoney(input.buckets.current),
    days31to60: centsToMoney(input.buckets.days31to60),
    days61to90: centsToMoney(input.buckets.days61to90),
    days90plus: centsToMoney(input.buckets.days90plus),
    status: statusFor(input.buckets),
  };
}

function emptyBuckets(): BucketCents {
  return { current: 0, days31to60: 0, days61to90: 0, days90plus: 0 };
}

function addAge(buckets: BucketCents, age: number, cents: number): void {
  if (age <= 30) {
    buckets.current += cents;
    return;
  }
  if (age <= 60) {
    buckets.days31to60 += cents;
    return;
  }
  if (age <= 90) {
    buckets.days61to90 += cents;
    return;
  }
  buckets.days90plus += cents;
}

function statusFor(buckets: BucketCents): WholesalerLedgerRow['status'] {
  if (buckets.days61to90 > 0 || buckets.days90plus > 0) {
    return 'OVERDUE';
  }
  if (buckets.days31to60 > 0) {
    return 'DAYS_31_60';
  }
  return 'CURRENT';
}

function ageDays(from: Date): number {
  return Math.max(0, Math.floor((Date.now() - from.getTime()) / 86_400_000));
}

function emptyToNull(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length === 0 ? null : trimmed;
}

function requireWholesaler(auth: AuthSessionUser): string {
  if (auth.orgType !== 'WHOLESALER' || !auth.orgId) {
    throw new AppError(403, 'FORBIDDEN', 'A wholesaler account is required');
  }
  return auth.orgId;
}
