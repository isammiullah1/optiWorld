import ExcelJS from 'exceljs';
import { prisma } from '@optiworld/db';
import {
  centsToMoney,
  DEFAULT_REMINDER_NOTE,
  isDialedPhoneQuery,
  moneyToCents,
  paymentReminderMessage,
  phoneNumberMatches,
  type AuthSessionUser,
  type KhaataListQuery,
  type KhaataRow,
  type KhaataStatement,
  type KhaataSummary,
  type KhaataUnopenedCustomer,
  type KhaataUnopenedQuery,
  type OpenKhaataRequest,
  type RecordKhaataDueRequest,
  type RecordKhaataPaymentRequest,
  type RecordKhaataPaymentResult,
  type ReminderSendResult,
} from '@optiworld/shared';

import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { styleSheet } from '../lib/sheet-table.js';
import { isShopOwner, requiredShopOrgId } from '../lib/shop-org.js';
import { renderTablePdf } from '../lib/text-pdf.js';
import {
  ensureKhaataAccount,
  khaataBalanceCents,
  khaataPendingDays,
  unpaidDebits,
} from './khaata-book.service.js';

type EntryRow = {
  id: string;
  kind: 'OPENING' | 'CREDIT_SALE' | 'MANUAL_DUE' | 'PAYMENT' | 'SALE_REVERSAL';
  given: { toFixed: (digits: number) => string };
  received: { toFixed: (digits: number) => string };
  detail: string;
  note: string | null;
  recordedAt: Date;
  invoiceId: string | null;
};

export async function listKhaata(
  auth: AuthSessionUser,
  query: KhaataListQuery,
  now = new Date(),
): Promise<KhaataSummary> {
  const orgId = requireKhaataOwner(auth);
  const org = await loadOrg(orgId);
  const accounts = await prisma.khaataAccount.findMany({
    where: { orgId, customer: { deletedAt: null } },
    select: {
      openedAt: true,
      customer: { select: { id: true, name: true, phone: true } },
      entries: {
        orderBy: { recordedAt: 'asc' },
        select: {
          id: true,
          kind: true,
          given: true,
          received: true,
          detail: true,
          note: true,
          recordedAt: true,
          invoiceId: true,
        },
      },
    },
  });
  const rows = accounts
    .map((account) => toRow(account.customer, account.entries, org, now))
    .filter((row) => matchesQuery(row, query.q))
    .filter((row) => matchesFilter(row, query.filter));
  rows.sort(
    (a, b) =>
      moneyToCents(b.balance) - moneyToCents(a.balance) ||
      a.customerName.localeCompare(b.customerName),
  );
  const sentAt = await reminderTimes(
    orgId,
    rows.map((row) => row.customerId),
  );
  const withReminders = rows.map((row) => ({
    ...row,
    remindersSentAt: sentAt.get(row.customerId) ?? [],
  }));
  const allRows = accounts.map((account) => toRow(account.customer, account.entries, org, now));
  const outstanding = allRows.reduce((sum, row) => sum + Math.max(0, moneyToCents(row.balance)), 0);
  return {
    totalOutstanding: centsToMoney(outstanding),
    customersWithDues: allRows.filter((row) => moneyToCents(row.balance) > 0).length,
    overdue30Plus: allRows.filter((row) => moneyToCents(row.balance) > 0 && row.pendingDays > 30)
      .length,
    overdue60Plus: allRows.filter((row) => moneyToCents(row.balance) > 0 && row.pendingDays > 60)
      .length,
    rows: withReminders,
  };
}

export async function listUnopenedKhaataCustomers(
  auth: AuthSessionUser,
  query: KhaataUnopenedQuery,
): Promise<KhaataUnopenedCustomer[]> {
  const orgId = requireKhaataOwner(auth);
  const q = query.q.trim();
  const phoneQuery = isDialedPhoneQuery(q);
  const customers = await prisma.customer.findMany({
    where: {
      orgId,
      deletedAt: null,
      khaataAccount: null,
      ...(q && !phoneQuery
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: { name: 'asc' },
    take: phoneQuery ? undefined : 20,
    select: { id: true, name: true, phone: true, gender: true, referredBy: true },
  });
  const matched = phoneQuery
    ? customers.filter(
        (customer) =>
          customer.name.toLowerCase().includes(q.toLowerCase()) ||
          phoneNumberMatches(customer.phone, q),
      )
    : customers;
  return matched.slice(0, 20).map((customer) => ({
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    gender: customer.gender,
    referredBy: customer.referredBy,
  }));
}

export async function openKhaata(
  auth: AuthSessionUser,
  input: OpenKhaataRequest,
): Promise<KhaataStatement> {
  const orgId = requireKhaataOwner(auth);
  const openingCents = moneyToCents(input.openingBalance);
  const openingKind = input.openingBalanceKind ?? 'UDHAAR';
  const customerId = await prisma.$transaction(async (tx) => {
    let id = input.customerId;
    if (id) {
      const existing = await tx.customer.findFirst({
        where: { id, orgId, deletedAt: null },
        select: { id: true, khaataAccount: { select: { id: true } } },
      });
      if (!existing) {
        throw new AppError(404, 'NOT_FOUND', 'Customer was not found');
      }
      if (existing.khaataAccount) {
        throw new AppError(409, 'VALIDATION_ERROR', 'This customer already has a khaata');
      }
    } else {
      const created = await tx.customer.create({
        data: {
          orgId,
          name: input.name ?? '',
          phone: input.phone ?? null,
          whatsappNumber: input.phone ?? null,
          gender: input.gender ?? null,
          referredBy: input.referredBy ?? null,
          creditLimit: '0.00',
        },
        select: { id: true },
      });
      id = created.id;
    }
    await ensureKhaataAccount(tx, orgId, id, openingCents, new Date(), openingKind);
    await tx.auditLog.create({
      data: {
        orgId,
        userId: auth.userId,
        action: 'KHAATA_OPENED',
        entityType: 'Customer',
        entityId: id,
        metadata: {
          openingBalance: centsToMoney(openingCents),
          openingBalanceKind: openingCents > 0 ? openingKind : null,
        },
      },
    });
    return id;
  });
  return getKhaataStatement(auth, customerId);
}

export async function getKhaataStatement(
  auth: AuthSessionUser,
  customerId: string,
  now = new Date(),
): Promise<KhaataStatement> {
  const orgId = requireKhaataOwner(auth);
  const account = await prisma.khaataAccount.findFirst({
    where: { orgId, customerId, customer: { deletedAt: null } },
    select: {
      openedAt: true,
      customer: { select: { id: true, name: true, phone: true } },
      entries: {
        orderBy: [{ recordedAt: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          kind: true,
          given: true,
          received: true,
          detail: true,
          note: true,
          recordedAt: true,
          invoiceId: true,
        },
      },
    },
  });
  if (!account) {
    throw new AppError(404, 'NOT_FOUND', 'This khaata was not found');
  }
  return toStatement(account.customer, account.openedAt, account.entries, now);
}

export async function recordKhaataDue(
  auth: AuthSessionUser,
  customerId: string,
  input: RecordKhaataDueRequest,
): Promise<KhaataStatement> {
  const orgId = requireKhaataOwner(auth);
  const amount = moneyToCents(input.amount);
  await prisma.$transaction(async (tx) => {
    const account = await tx.khaataAccount.findFirst({
      where: { orgId, customerId, customer: { deletedAt: null } },
      select: { id: true },
    });
    if (!account) {
      throw new AppError(404, 'NOT_FOUND', 'This khaata was not found');
    }
    await tx.khaataEntry.create({
      data: {
        orgId,
        accountId: account.id,
        customerId,
        kind: 'MANUAL_DUE',
        given: centsToMoney(amount),
        received: '0.00',
        detail: 'Udhaar given',
        note: input.note,
        recordedAt: input.recordedAt ? new Date(input.recordedAt) : new Date(),
      },
    });
    await tx.auditLog.create({
      data: {
        orgId,
        userId: auth.userId,
        action: 'KHAATA_DUE_RECORDED',
        entityType: 'Customer',
        entityId: customerId,
        metadata: { amount: input.amount, note: input.note },
      },
    });
  });
  return getKhaataStatement(auth, customerId);
}

export async function recordKhaataPayment(
  auth: AuthSessionUser,
  customerId: string,
  input: RecordKhaataPaymentRequest,
): Promise<RecordKhaataPaymentResult> {
  const orgId = requireKhaataOwner(auth);
  const amount = moneyToCents(input.amount);
  const recordedAt = input.recordedAt ? new Date(input.recordedAt) : new Date();
  const paymentIds = await prisma.$transaction(async (tx) => {
    const account = await tx.khaataAccount.findFirst({
      where: { orgId, customerId, customer: { deletedAt: null } },
      select: {
        id: true,
        entries: {
          select: {
            id: true,
            kind: true,
            given: true,
            received: true,
            recordedAt: true,
            invoiceId: true,
          },
        },
      },
    });
    if (!account) {
      throw new AppError(404, 'NOT_FOUND', 'This khaata was not found');
    }
    const outstanding = Math.max(0, khaataBalanceCents(account.entries));
    if (amount > outstanding) {
      throw new AppError(
        422,
        'VALIDATION_ERROR',
        'The amount is larger than the outstanding balance',
      );
    }
    const debits = unpaidDebits(account.entries);
    let remaining = amount;
    let invoicePosted = 0;
    const ids: string[] = [];
    const note =
      input.notes && input.notes.trim().length > 0 ? input.notes.trim() : 'Amount received';
    for (const debit of debits) {
      if (remaining <= 0) {
        break;
      }
      const take = Math.min(debit.left, remaining);
      if (take <= 0) {
        continue;
      }
      remaining -= take;
      if (!debit.invoiceId) {
        continue;
      }
      const invoice = await tx.invoice.findFirst({
        where: { id: debit.invoiceId, orgId, customerId, cancelledAt: null },
        select: {
          id: true,
          total: true,
          status: true,
          payments: { select: { amount: true } },
        },
      });
      if (!invoice) {
        continue;
      }
      const paid = invoice.payments.reduce(
        (sum, payment) => sum + moneyToCents(payment.amount.toFixed(2)),
        0,
      );
      const due = Math.max(0, moneyToCents(invoice.total.toFixed(2)) - paid);
      const applied = Math.min(due, take);
      if (applied <= 0) {
        continue;
      }
      const created = await tx.payment.create({
        data: {
          customerId,
          invoiceId: invoice.id,
          orgId,
          amount: centsToMoney(applied),
          method: input.method,
          notes: note,
          recordedAt,
        },
        select: { id: true },
      });
      ids.push(created.id);
      invoicePosted += applied;
      await tx.khaataEntry.create({
        data: {
          orgId,
          accountId: account.id,
          customerId,
          kind: 'PAYMENT',
          given: '0.00',
          received: centsToMoney(applied),
          detail: 'Payment received',
          note,
          invoiceId: invoice.id,
          paymentId: created.id,
          recordedAt,
        },
      });
      if (applied === due) {
        await tx.invoice.update({ where: { id: invoice.id }, data: { status: 'PAID' } });
      }
    }
    const leftover = amount - invoicePosted;
    if (leftover > 0) {
      await tx.khaataEntry.create({
        data: {
          orgId,
          accountId: account.id,
          customerId,
          kind: 'PAYMENT',
          given: '0.00',
          received: centsToMoney(leftover),
          detail: 'Payment received',
          note,
          recordedAt,
        },
      });
    }
    await tx.auditLog.create({
      data: {
        orgId,
        userId: auth.userId,
        action: 'KHAATA_PAYMENT_RECORDED',
        entityType: 'Customer',
        entityId: customerId,
        metadata: { amount: input.amount, paymentIds: ids },
      },
    });
    return ids;
  });
  const statement = await getKhaataStatement(auth, customerId);
  return { balance: statement.balance, paymentIds };
}

export async function exportKhaataWorkbook(
  auth: AuthSessionUser,
  query: KhaataListQuery,
): Promise<Buffer> {
  const summary = await listKhaata(auth, { ...query, filter: query.filter });
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Khaata');
  sheet.columns = [
    { header: 'Customer', key: 'customer', width: 28 },
    { header: 'Phone', key: 'phone', width: 18 },
    { header: 'Balance', key: 'balance', width: 14 },
    { header: 'Pending days', key: 'pendingDays', width: 14 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Last entry', key: 'lastEntry', width: 32 },
  ];
  for (const row of summary.rows) {
    sheet.addRow({
      customer: row.customerName,
      phone: row.phone ?? '',
      balance: row.balance,
      pendingDays: row.pendingDays,
      status: row.status === 'DUE' ? 'Balance due' : 'Settled',
      lastEntry: row.lastEntryDetail ?? '',
    });
  }
  styleSheet(sheet);
  const lines = workbook.addWorksheet('Statements');
  lines.columns = [
    { header: 'Customer', key: 'customer', width: 28 },
    { header: 'Date', key: 'date', width: 22 },
    { header: 'Detail', key: 'detail', width: 36 },
    { header: 'Given', key: 'given', width: 14 },
    { header: 'Received', key: 'received', width: 14 },
    { header: 'Balance', key: 'balance', width: 14 },
  ];
  for (const row of summary.rows) {
    const statement = await getKhaataStatement(auth, row.customerId);
    for (const line of statement.lines) {
      lines.addRow({
        customer: row.customerName,
        date: line.recordedAt,
        detail: line.detail,
        given: line.given,
        received: line.received,
        balance: line.balance,
      });
    }
  }
  styleSheet(lines);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function exportKhaataPdf(
  auth: AuthSessionUser,
  query: KhaataListQuery,
): Promise<Buffer> {
  const summary = await listKhaata(auth, query);
  return renderTablePdf({
    title: 'OptiWorld khaata',
    landscape: true,
    tables: [
      {
        heading: 'Shop customer account book',
        columns: ['Customer', 'Phone', 'Balance', 'Pending days', 'Status', 'Last entry'],
        widths: [1.6, 1.2, 1, 1, 1, 1.8],
        empty: 'No khaatas yet.',
        rows: summary.rows.map((row) => [
          row.customerName,
          row.phone ?? '',
          row.balance,
          String(row.pendingDays),
          row.status === 'DUE' ? 'Balance due' : 'Settled',
          row.lastEntryDetail ?? '',
        ]),
      },
    ],
  });
}

export async function sendKhaataReminders(
  auth: AuthSessionUser,
  customerIds: readonly string[] | undefined,
  note?: string,
): Promise<ReminderSendResult> {
  const orgId = requireKhaataOwner(auth);
  const summary = await listKhaata(auth, { q: '', filter: 'DUE' });
  const due = summary.rows.filter((row) => moneyToCents(row.balance) > 0);
  const selected =
    customerIds && customerIds.length > 0
      ? due.filter((row) => customerIds.includes(row.customerId))
      : due;
  const missing = (customerIds ?? []).filter((id) => !due.some((row) => row.customerId === id));
  const results: ReminderSendResult['results'] = [];
  for (const id of missing) {
    results.push({
      customerId: id,
      customerName: 'Customer',
      sent: false,
      message: 'This customer has nothing due.',
    });
  }
  for (const row of selected) {
    results.push(await sendOneReminder(orgId, auth.userId, row, note));
  }
  return { results };
}

function toRow(
  customer: { id: string; name: string; phone: string | null },
  entries: readonly EntryRow[],
  org: { name: string; paymentTermDays: number },
  now: Date,
): KhaataRow {
  const balance = khaataBalanceCents(entries);
  const pendingDays = balance > 0 ? khaataPendingDays(entries, now) : 0;
  const last = entries[entries.length - 1];
  const dueOn = formatDay(addUtcDays(now, org.paymentTermDays));
  return {
    customerId: customer.id,
    customerName: customer.name,
    phone: customer.phone,
    balance: centsToMoney(balance),
    pendingDays,
    status: balance > 0 ? 'DUE' : 'SETTLED',
    lastEntryAt: last ? last.recordedAt.toISOString() : null,
    lastEntryDetail: last ? last.detail : null,
    preview: paymentReminderMessage({
      customerName: customer.name,
      businessName: org.name,
      outstanding: centsToMoney(Math.max(0, balance)),
      dueOn,
    }),
    remindersSentAt: [],
  };
}

function toStatement(
  customer: { id: string; name: string; phone: string | null },
  openedAt: Date,
  entries: readonly EntryRow[],
  now: Date,
): KhaataStatement {
  let running = 0;
  const lines = entries.map((entry) => {
    running += moneyToCents(entry.given.toFixed(2)) - moneyToCents(entry.received.toFixed(2));
    return {
      id: entry.id,
      recordedAt: entry.recordedAt.toISOString(),
      detail: entry.detail,
      note: entry.note,
      given: entry.given.toFixed(2),
      received: entry.received.toFixed(2),
      balance: centsToMoney(running),
      kind: entry.kind,
    };
  });
  const balance = running;
  return {
    customerId: customer.id,
    customerName: customer.name,
    phone: customer.phone,
    balance: centsToMoney(balance),
    pendingDays: balance > 0 ? khaataPendingDays(entries, now) : 0,
    status: balance > 0 ? 'DUE' : 'SETTLED',
    openedAt: openedAt.toISOString(),
    lines,
  };
}

function matchesQuery(row: KhaataRow, q: string): boolean {
  if (!q) {
    return true;
  }
  const needle = q.toLowerCase();
  return (
    row.customerName.toLowerCase().includes(needle) ||
    phoneNumberMatches(row.phone, q) ||
    (row.phone ?? '').toLowerCase().includes(needle)
  );
}

function matchesFilter(row: KhaataRow, filter: KhaataListQuery['filter']): boolean {
  if (filter === 'DUE') {
    return row.status === 'DUE';
  }
  if (filter === 'SETTLED') {
    return row.status === 'SETTLED';
  }
  return true;
}

async function loadOrg(orgId: string): Promise<{ name: string; paymentTermDays: number }> {
  const org = await prisma.organisation.findFirst({
    where: { id: orgId, deletedAt: null },
    select: { name: true, paymentTermDays: true },
  });
  if (!org) {
    throw new AppError(404, 'NOT_FOUND', 'This shop was not found');
  }
  return org;
}

async function sendOneReminder(
  orgId: string,
  userId: string,
  row: KhaataRow,
  note?: string,
): Promise<ReminderSendResult['results'][number]> {
  const phone = (row.phone ?? '').replace(/\D/g, '');
  if (!phone) {
    await logReminder(orgId, userId, row.customerId, false, 'Customer has no phone number');
    return {
      customerId: row.customerId,
      customerName: row.customerName,
      sent: false,
      message: 'This customer has no phone number on file.',
    };
  }
  const token = process.env.WHATSAPP_API_TOKEN ?? '';
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID ?? '';
  const closing = (note?.trim() || DEFAULT_REMINDER_NOTE).slice(0, 500);
  const message = `${row.preview}\n\n${closing}`.slice(0, 4096);
  if (!token || !phoneNumberId) {
    await logReminder(orgId, userId, row.customerId, false, 'WhatsApp is not configured');
    return {
      customerId: row.customerId,
      customerName: row.customerName,
      sent: false,
      message: 'WhatsApp is not configured yet.',
    };
  }
  try {
    const response = await fetch(`https://graph.facebook.com/v20.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: phone,
        type: 'text',
        text: { preview_url: false, body: message },
      }),
    });
    if (!response.ok) {
      await logReminder(
        orgId,
        userId,
        row.customerId,
        false,
        'WhatsApp could not send this reminder',
      );
      return {
        customerId: row.customerId,
        customerName: row.customerName,
        sent: false,
        message: 'WhatsApp could not send this reminder.',
      };
    }
    await logReminder(orgId, userId, row.customerId, true, message);
    return {
      customerId: row.customerId,
      customerName: row.customerName,
      sent: true,
      message: 'Reminder sent on WhatsApp.',
    };
  } catch (error) {
    logger.error('WhatsApp khaata reminder failed', {
      message: error instanceof Error ? error.message : 'Unknown error',
    });
    await logReminder(orgId, userId, row.customerId, false, 'WhatsApp request failed');
    return {
      customerId: row.customerId,
      customerName: row.customerName,
      sent: false,
      message: 'WhatsApp could not send this reminder.',
    };
  }
}

async function reminderTimes(
  orgId: string,
  customerIds: readonly string[],
): Promise<Map<string, string[]>> {
  const times = new Map<string, string[]>();
  if (customerIds.length === 0) {
    return times;
  }
  const logs = await prisma.auditLog.findMany({
    where: {
      orgId,
      action: 'WHATSAPP_REMINDER_SENT',
      entityType: 'Customer',
      entityId: { in: [...customerIds] },
    },
    select: { entityId: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  for (const log of logs) {
    const list = times.get(log.entityId) ?? [];
    list.push(log.createdAt.toISOString());
    times.set(log.entityId, list);
  }
  return times;
}

async function logReminder(
  orgId: string,
  userId: string,
  customerId: string,
  sent: boolean,
  detail: string,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      orgId,
      userId,
      action: sent ? 'WHATSAPP_REMINDER_SENT' : 'WHATSAPP_REMINDER_FAILED',
      entityType: 'Customer',
      entityId: customerId,
      metadata: { detail: detail.slice(0, 500) },
    },
  });
}

function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function formatDay(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function requireKhaataOwner(auth: AuthSessionUser): string {
  const orgId = requiredShopOrgId(auth);
  if (!isShopOwner(auth)) {
    throw new AppError(403, 'FORBIDDEN', 'Khaata is available to the shop owner');
  }
  return orgId;
}
