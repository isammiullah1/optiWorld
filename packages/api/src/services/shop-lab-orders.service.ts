import { prisma } from '@optiworld/db';
import {
  centsToMoney,
  isShopLabOrderMoveBack,
  isShopLabOrderStatusMove,
  moneyToCents,
  type AuthSessionUser,
  type SaveLabServiceRequest,
  type ShopLabOrderDetail,
  type ShopLabOrderList,
  type ShopLabOrderStatus,
  type ShopLabService,
  type UpdateShopLabOrderRequest,
} from '@optiworld/shared';

import { AppError } from '../lib/errors.js';
import { requiredShopOrgId } from '../lib/shop-org.js';

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const DEFAULT_SHOP_SERVICES = [
  'Cutting',
  'Fitting',
  'Edging',
  'Drilling',
  'Tint',
  'Coating',
  'Mounting',
] as const;

const SERVICE_PRICE = /^\d{1,10}(\.\d{1,2})?$/;

export type ShopLabServicePick = {
  labServiceIds?: readonly string[];
  labServicePrices?: readonly { serviceId: string; price: string }[];
};

export async function openShopLabOrder(
  tx: Tx,
  input: { orgId: string; invoiceId: string; userId: string },
): Promise<string> {
  const existing = await tx.shopLabOrder.findUnique({
    where: { invoiceId: input.invoiceId },
    select: { id: true },
  });
  if (existing) {
    return existing.id;
  }
  const created = await tx.shopLabOrder.create({
    data: {
      orgId: input.orgId,
      invoiceId: input.invoiceId,
      status: 'NEW',
      events: {
        create: {
          status: 'NEW',
          note: 'Order created at the shop',
          changedByUserId: input.userId,
        },
      },
    },
    select: { id: true },
  });
  return created.id;
}

export async function ensureShopLabServices(orgId: string): Promise<void> {
  const count = await prisma.shopLabService.count({ where: { orgId } });
  if (count > 0) {
    return;
  }
  await prisma.shopLabService.createMany({
    data: DEFAULT_SHOP_SERVICES.map((name, index) => ({
      orgId,
      name,
      price: '0.00',
      isActive: true,
      sortOrder: index,
    })),
  });
}

export async function listShopLabServices(auth: AuthSessionUser): Promise<ShopLabService[]> {
  const orgId = requiredShopOrgId(auth);
  await ensureShopLabServices(orgId);
  const rows = await prisma.shopLabService.findMany({
    where: { orgId },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  return rows.map(toShopService);
}

export async function saveShopLabService(
  auth: AuthSessionUser,
  serviceId: string | null,
  input: SaveLabServiceRequest,
): Promise<ShopLabService> {
  const orgId = requiredShopOrgId(auth);
  if (!canEditShopServices(auth)) {
    throw new AppError(403, 'FORBIDDEN', 'Only the shop owner can edit lab jobs.');
  }
  await ensureShopLabServices(orgId);
  const name = input.name.trim();
  const clash = await prisma.shopLabService.findFirst({
    where: {
      orgId,
      name: { equals: name, mode: 'insensitive' },
      ...(serviceId ? { NOT: { id: serviceId } } : {}),
    },
    select: { id: true },
  });
  if (clash) {
    throw new AppError(409, 'VALIDATION_ERROR', 'That lab job is already on the list.');
  }
  const price = centsToMoney(moneyToCents(input.price));
  if (serviceId) {
    const existing = await prisma.shopLabService.findFirst({
      where: { id: serviceId, orgId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'That lab job was not found.');
    }
    const saved = await prisma.shopLabService.update({
      where: { id: serviceId },
      data: { name, price, isActive: input.isActive },
    });
    return toShopService(saved);
  }
  const count = await prisma.shopLabService.count({ where: { orgId } });
  const saved = await prisma.shopLabService.create({
    data: { orgId, name, price, isActive: input.isActive, sortOrder: count },
  });
  return toShopService(saved);
}

function toShopService(row: {
  id: string;
  name: string;
  price: { toFixed(digits: number): string };
  isActive: boolean;
}): ShopLabService {
  return {
    id: row.id,
    name: row.name,
    price: row.price.toFixed(2),
    isActive: row.isActive,
  };
}

function canEditShopServices(auth: AuthSessionUser): boolean {
  if (auth.orgType === 'WHOLESALER') {
    return auth.role === 'ADMIN';
  }
  return auth.role === 'OWNER';
}

export async function recordShopLabExpenses(
  tx: Tx,
  input: {
    orgId: string;
    invoiceId: string;
    orderId: string;
    readings: readonly (ShopLabServicePick | null | undefined)[];
  },
): Promise<void> {
  const already = await tx.shopLabExpense.count({ where: { orderId: input.orderId } });
  if (already > 0) {
    return;
  }
  const filled = input.readings.filter((reading): reading is ShopLabServicePick => reading != null);
  if (filled.length === 0) {
    throw new AppError(
      422,
      'VALIDATION_ERROR',
      'Add a prescription before sending this bill to a lab.',
    );
  }
  const catalog = await tx.shopLabService.findMany({
    where: { orgId: input.orgId, isActive: true },
  });
  const byId = new Map(catalog.map((service) => [service.id, service]));
  const rows: Array<{ serviceName: string; amount: string }> = [];
  const priceUpdates = new Map<string, string>();
  for (const reading of filled) {
    const ids = [...new Set(reading.labServiceIds ?? [])];
    if (ids.length === 0) {
      throw new AppError(
        422,
        'VALIDATION_ERROR',
        'Choose at least one lab service for each prescription.',
      );
    }
    const quoted = new Map(
      (reading.labServicePrices ?? []).map((row) => [row.serviceId, row.price]),
    );
    for (const id of ids) {
      const service = byId.get(id);
      if (!service) {
        throw new AppError(422, 'VALIDATION_ERROR', 'Choose a lab service from this shop.');
      }
      const raw = (quoted.get(id) ?? service.price.toFixed(2)).trim();
      if (!SERVICE_PRICE.test(raw) || moneyToCents(raw) <= 0) {
        throw new AppError(
          422,
          'VALIDATION_ERROR',
          'Enter a price above zero for each lab service.',
        );
      }
      const amount = centsToMoney(moneyToCents(raw));
      rows.push({ serviceName: service.name, amount });
      if (amount !== service.price.toFixed(2)) {
        priceUpdates.set(id, amount);
      }
    }
  }
  await tx.shopLabExpense.createMany({
    data: rows.map((row) => ({
      orgId: input.orgId,
      invoiceId: input.invoiceId,
      orderId: input.orderId,
      serviceName: row.serviceName,
      amount: row.amount,
    })),
  });
  for (const [id, price] of priceUpdates) {
    await tx.shopLabService.update({ where: { id }, data: { price } });
  }
}

export async function ensureShopLabOrder(
  orgId: string,
  invoiceId: string,
  userId: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findFirst({
      where: { id: invoiceId, orgId },
      select: { id: true },
    });
    if (!invoice) {
      return;
    }
    await openShopLabOrder(tx, { orgId, invoiceId, userId });
  });
}

export async function listShopLabOrders(auth: AuthSessionUser): Promise<ShopLabOrderList> {
  const orgId = requiredShopOrgId(auth);
  const rows = await prisma.shopLabOrder.findMany({
    where: { orgId },
    orderBy: { sentAt: 'desc' },
    include: {
      expenses: { select: { serviceName: true, amount: true }, orderBy: { createdAt: 'asc' } },
      invoice: {
        select: {
          id: true,
          invoiceNumber: true,
          status: true,
          paymentType: true,
          total: true,
          cancelledAt: true,
          customer: { select: { name: true } },
          payments: { select: { amount: true } },
        },
      },
    },
  });
  const today = karachiDayKey(new Date());
  let creditCents = 0;
  let newOrders = 0;
  let inLab = 0;
  let received = 0;
  let deliveredToday = 0;
  const orders = rows.map((row) => {
    const due = outstandingCents(row.invoice.total.toFixed(2), row.invoice.payments);
    if (!row.invoice.cancelledAt && due > 0) {
      creditCents += due;
    }
    if (row.status === 'NEW') {
      newOrders += 1;
    }
    if (row.status === 'IN_LAB') {
      inLab += 1;
    }
    if (row.status === 'RECEIVED') {
      received += 1;
    }
    if (row.status === 'DELIVERED' && row.deliveredAt && karachiDayKey(row.deliveredAt) === today) {
      deliveredToday += 1;
    }
    const expense = summarizeExpenses(row.expenses);
    return {
      id: row.id,
      invoiceId: row.invoice.id,
      invoiceNumber: row.invoice.invoiceNumber,
      customerName: row.invoice.customer.name,
      status: row.status,
      sentAt: row.sentAt.toISOString(),
      total: row.invoice.total.toFixed(2),
      outstanding: centsToMoney(due),
      paymentType: billPayment(row.invoice.paymentType),
      services: expense.services,
      labExpense: expense.labExpense,
      notes: row.notes,
    };
  });
  return {
    summary: {
      creditDue: centsToMoney(creditCents),
      newOrders,
      inLab,
      received,
      deliveredToday,
    },
    orders,
  };
}

export async function getShopLabOrder(
  auth: AuthSessionUser,
  orderId: string,
): Promise<ShopLabOrderDetail> {
  const orgId = requiredShopOrgId(auth);
  const row = await loadOrder(orgId, orderId);
  return toDetail(row);
}

export async function updateShopLabOrder(
  auth: AuthSessionUser,
  orderId: string,
  input: UpdateShopLabOrderRequest,
): Promise<ShopLabOrderDetail> {
  const orgId = requiredShopOrgId(auth);
  if (input.status !== 'DELIVERED' && input.amountReceived !== undefined) {
    throw new AppError(
      422,
      'VALIDATION_ERROR',
      'A payment is recorded when the order is delivered',
    );
  }
  return prisma.$transaction(async (tx) => {
    const row = await tx.shopLabOrder.findFirst({
      where: { id: orderId, orgId },
      include: orderInclude,
    });
    if (!row) {
      throw new AppError(404, 'NOT_FOUND', 'This lab order was not found');
    }
    if (row.invoice.cancelledAt) {
      throw new AppError(409, 'ORDER_LOCKED', 'This bill is cancelled');
    }
    if (!isShopLabOrderStatusMove(row.status, input.status)) {
      throw new AppError(422, 'VALIDATION_ERROR', nextStatusMessage(row.status));
    }
    const movingBack = isShopLabOrderMoveBack(row.status, input.status);
    const due = outstandingCents(row.invoice.total.toFixed(2), row.invoice.payments);
    let note = movingBack ? undoNote(input.status) : statusNote(input.status);
    if (input.status === 'DELIVERED' && input.amountReceived !== undefined) {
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
            customerId: row.invoice.customerId,
            invoiceId: row.invoice.id,
            orgId,
            amount: centsToMoney(requested),
            method: 'CASH',
            notes: 'Amount received',
          },
        });
        if (left === 0 && row.invoice.status === 'CREDIT') {
          await tx.invoice.update({
            where: { id: row.invoice.id },
            data: { status: 'PAID' },
          });
        }
        note = `Handed to the customer. Received ${centsToMoney(requested)}. Balance left ${centsToMoney(left)}.`;
      }
    }
    const now = new Date();
    await tx.shopLabOrder.update({
      where: { id: row.id },
      data: {
        status: input.status,
        ...(!movingBack && input.status === 'IN_LAB' ? { sentAt: now } : {}),
        ...(!movingBack && input.status === 'RECEIVED' ? { receivedAt: now } : {}),
        ...(!movingBack && input.status === 'DELIVERED' ? { deliveredAt: now } : {}),
        ...(movingBack && (input.status === 'NEW' || input.status === 'IN_LAB')
          ? { receivedAt: null }
          : {}),
        ...(movingBack ? { deliveredAt: null } : {}),
        events: {
          create: {
            status: input.status,
            note,
            changedByUserId: auth.userId,
          },
        },
      },
    });
    if (!movingBack && input.status === 'DELIVERED') {
      await tx.invoice.update({
        where: { id: row.invoice.id },
        data: { handoverPending: false, handedOverAt: now },
      });
    }
    if (movingBack && row.status === 'DELIVERED') {
      await tx.invoice.update({
        where: { id: row.invoice.id },
        data: { handoverPending: true, handedOverAt: null },
      });
    }
    await tx.auditLog.create({
      data: {
        orgId,
        userId: auth.userId,
        action: 'SHOP_LAB_ORDER_STATUS',
        entityType: 'ShopLabOrder',
        entityId: row.id,
        metadata: { status: input.status, invoiceId: row.invoice.id },
      },
    });
    const next = await tx.shopLabOrder.findFirst({
      where: { id: row.id, orgId },
      include: orderInclude,
    });
    if (!next) {
      throw new AppError(404, 'NOT_FOUND', 'This lab order was not found');
    }
    return toDetail(next);
  });
}

export async function updateShopLabOrderNotes(
  auth: AuthSessionUser,
  orderId: string,
  notes: string,
): Promise<{ notes: string | null }> {
  const orgId = requiredShopOrgId(auth);
  const row = await prisma.shopLabOrder.findFirst({
    where: { id: orderId, orgId },
    select: {
      id: true,
      invoice: { select: { cancelledAt: true } },
    },
  });
  if (!row) {
    throw new AppError(404, 'NOT_FOUND', 'This lab order was not found');
  }
  if (row.invoice.cancelledAt) {
    throw new AppError(409, 'ORDER_LOCKED', 'This bill is cancelled');
  }
  const saved = notes.trim().length > 0 ? notes.trim() : null;
  await prisma.shopLabOrder.update({
    where: { id: row.id },
    data: { notes: saved },
  });
  await prisma.auditLog.create({
    data: {
      orgId,
      userId: auth.userId,
      action: 'SHOP_LAB_ORDER_NOTES',
      entityType: 'ShopLabOrder',
      entityId: row.id,
      metadata: { notes: saved },
    },
  });
  return { notes: saved };
}

type OrderRow = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

const orderInclude = {
  events: { orderBy: { changedAt: 'asc' as const } },
  expenses: { select: { serviceName: true, amount: true }, orderBy: { createdAt: 'asc' as const } },
  invoice: {
    select: {
      id: true,
      customerId: true,
      invoiceNumber: true,
      status: true,
      paymentType: true,
      total: true,
      issuedAt: true,
      cancelledAt: true,
      customer: { select: { name: true } },
      payments: { select: { amount: true } },
      items: {
        select: {
          id: true,
          productName: true,
          quantity: true,
          salePrice: true,
          prescription: true,
        },
      },
    },
  },
} as const;

async function loadOrder(orgId: string, orderId: string) {
  const row = await prisma.shopLabOrder.findFirst({
    where: { id: orderId, orgId },
    include: orderInclude,
  });
  if (!row) {
    throw new AppError(404, 'NOT_FOUND', 'This lab order was not found');
  }
  return row;
}

function toDetail(row: OrderRow): ShopLabOrderDetail {
  const paid = row.invoice.payments.reduce(
    (sum, payment) => sum + moneyToCents(payment.amount.toFixed(2)),
    0,
  );
  const total = moneyToCents(row.invoice.total.toFixed(2));
  const due = Math.max(0, total - paid);
  const expense = summarizeExpenses(row.expenses);
  return {
    id: row.id,
    invoiceId: row.invoice.id,
    invoiceNumber: row.invoice.invoiceNumber,
    customerName: row.invoice.customer.name,
    status: row.status,
    sentAt: row.sentAt.toISOString(),
    receivedAt: row.receivedAt ? row.receivedAt.toISOString() : null,
    deliveredAt: row.deliveredAt ? row.deliveredAt.toISOString() : null,
    issuedAt: row.invoice.issuedAt.toISOString(),
    total: centsToMoney(total),
    paid: centsToMoney(paid),
    outstanding: centsToMoney(due),
    paymentType: billPayment(row.invoice.paymentType),
    services: expense.services,
    labExpense: expense.labExpense,
    notes: row.notes,
    timeline: row.events.map((event) => ({
      status: event.status,
      note: event.note,
      changedAt: event.changedAt.toISOString(),
    })),
    items: row.invoice.items.map((item) => ({
      id: item.id,
      productName: item.productName,
      quantity: item.quantity,
      lineTotal: centsToMoney(moneyToCents(item.salePrice.toFixed(2)) * item.quantity),
      prescriptions: prescriptionLines(item.prescription),
    })),
  };
}

function summarizeExpenses(
  rows: readonly { serviceName: string; amount: { toFixed(digits: number): string } }[],
): { services: string[]; labExpense: string } {
  const services: string[] = [];
  let cents = 0;
  for (const row of rows) {
    if (!services.includes(row.serviceName)) {
      services.push(row.serviceName);
    }
    cents += moneyToCents(row.amount.toFixed(2));
  }
  return { services, labExpense: centsToMoney(cents) };
}

function billPayment(value: string): 'CASH' | 'CREDIT' {
  return value === 'CREDIT' ? 'CREDIT' : 'CASH';
}

function nextStatusMessage(status: ShopLabOrderStatus): string {
  if (status === 'NEW') {
    return 'Send this order to the lab first';
  }
  if (status === 'IN_LAB') {
    return 'Move this order to Received, or back to New Order';
  }
  if (status === 'RECEIVED') {
    return 'Mark this order completed, or move it back to In Lab';
  }
  if (status === 'COMPLETED') {
    return 'This order is completed and can be marked delivered or moved back to Received';
  }
  return 'This order is delivered and can only be moved back to Received';
}

function statusNote(status: ShopLabOrderStatus): string {
  if (status === 'NEW') {
    return 'Order created at the shop';
  }
  if (status === 'IN_LAB') {
    return 'Sent to the lab';
  }
  if (status === 'RECEIVED') {
    return 'Marked received at the shop';
  }
  if (status === 'COMPLETED') {
    return 'Marked completed';
  }
  return 'Handed to the customer';
}

function undoNote(status: ShopLabOrderStatus): string {
  if (status === 'NEW') {
    return 'Moved back to New Order';
  }
  if (status === 'IN_LAB') {
    return 'Moved back to In Lab';
  }
  return 'Moved back to Received';
}

function outstandingCents(
  total: string,
  payments: readonly { amount: { toFixed(digits: number): string } }[],
): number {
  const paid = payments.reduce((sum, payment) => sum + moneyToCents(payment.amount.toFixed(2)), 0);
  return Math.max(0, moneyToCents(total) - paid);
}

function karachiDayKey(value: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}

function prescriptionLines(value: unknown): string[] {
  const readings = readingValues(value);
  return readings.flatMap((reading, index) => {
    const text = readingText(reading);
    if (!text) {
      return [];
    }
    return readings.length === 1 ? [text] : [`Prescription ${index + 1}: ${text}`];
  });
}

function readingValues(value: unknown): unknown[] {
  if (!value || typeof value !== 'object') {
    return [];
  }
  if (Array.isArray(value)) {
    return value.filter((entry) => entry && typeof entry === 'object');
  }
  const record = value as Record<string, unknown>;
  if (Array.isArray(record.readings)) {
    return record.readings.filter((entry) => entry && typeof entry === 'object');
  }
  return [value];
}

function readingText(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.summary === 'string' && record.summary.trim().length > 0) {
    return record.summary.trim();
  }
  const right = eyeText(record.right);
  const left = eyeText(record.left);
  if (!right && !left) {
    return null;
  }
  const parts = [`R ${right ?? '—'} · L ${left ?? '—'}`];
  if (typeof record.add === 'string' && record.add.trim()) {
    parts.push(`Add ${record.add.trim()}`);
  }
  if (typeof record.pd === 'string' && record.pd.trim()) {
    parts.push(`PD ${record.pd.trim()}`);
  }
  if (typeof record.notes === 'string' && record.notes.trim()) {
    parts.push(record.notes.trim());
  }
  return parts.join(' · ');
}

function eyeText(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const eye = value as Record<string, unknown>;
  const sphere = typeof eye.sphere === 'string' ? eye.sphere : '';
  const cylinder = typeof eye.cylinder === 'string' ? eye.cylinder : '';
  const axis = typeof eye.axis === 'string' ? eye.axis : '';
  if (!sphere && !cylinder && !axis) {
    return null;
  }
  return `${sphere || '—'} / ${cylinder || '—'} × ${axis || '—'}`;
}
