'use client';

import {
  CreditReportSchema,
  CustomerReportSchema,
  InventoryReportSchema,
  SalesReportSchema,
  type CreditReport,
  type CustomerReport,
  type InventoryReport,
  type ReportType,
  type SalesReport,
} from '@optiworld/shared';
import { z } from 'zod';

import { shopApiPath } from '@/lib/shop-scope';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const SalesResponseSchema = z.object({ success: z.literal(true), data: SalesReportSchema });
const InventoryResponseSchema = z.object({ success: z.literal(true), data: InventoryReportSchema });
const CreditResponseSchema = z.object({ success: z.literal(true), data: CreditReportSchema });
const CustomerResponseSchema = z.object({ success: z.literal(true), data: CustomerReportSchema });

export function defaultReportRange(now = new Date()): { from: string; to: string } {
  const to = now.toISOString().slice(0, 10);
  const start = new Date(Date.parse(`${to}T00:00:00.000Z`) - 29 * 86_400_000);
  return { from: start.toISOString().slice(0, 10), to };
}

export async function loadSalesReport(
  accessToken: string,
  from: string,
  to: string,
  options: { q?: string; includeOpenHandover?: boolean } = {},
): Promise<SalesReport> {
  const params = new URLSearchParams({ from, to });
  if (options.includeOpenHandover) {
    params.set('includeOpenHandover', 'true');
  }
  const query = options.q?.trim() ?? '';
  if (query.length > 0) {
    params.set('q', query);
  }
  const response = await getJson(
    `/api/v1/retailer/reports/sales?${params.toString()}`,
    accessToken,
    SalesResponseSchema,
  );
  return response.data;
}

export async function loadInventoryReport(
  accessToken: string,
  from: string,
  to: string,
  quietDays = 60,
): Promise<InventoryReport> {
  const response = await getJson(
    `/api/v1/retailer/reports/inventory?from=${from}&to=${to}&quietDays=${quietDays}`,
    accessToken,
    InventoryResponseSchema,
  );
  return response.data;
}

export async function loadCustomerReport(
  accessToken: string,
  from: string,
  to: string,
): Promise<CustomerReport> {
  const response = await getJson(
    `/api/v1/retailer/reports/customers?from=${from}&to=${to}`,
    accessToken,
    CustomerResponseSchema,
  );
  return response.data;
}

export async function loadCreditReport(accessToken: string): Promise<CreditReport> {
  const response = await getJson(
    '/api/v1/retailer/reports/credit',
    accessToken,
    CreditResponseSchema,
  );
  return response.data;
}

export async function clearInvoiceCredit(
  accessToken: string,
  invoiceId: string,
  amount: string,
): Promise<void> {
  await sendJson(`/api/v1/retailer/invoices/${invoiceId}/clear-credit`, accessToken, 'POST', {
    amount,
  });
}

export async function removeSale(
  accessToken: string,
  invoiceId: string,
  reason: string,
): Promise<void> {
  await sendJson(`/api/v1/retailer/invoices/${invoiceId}`, accessToken, 'DELETE', { reason });
}

export async function downloadReport(
  accessToken: string,
  reportType: ReportType,
  from: string,
  to: string,
  format: 'xlsx' | 'pdf',
  quietDays?: number,
): Promise<void> {
  const response = await fetch(`${API_BASE}${shopApiPath('/api/v1/retailer/reports/export')}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      reportType,
      dateRange: { from, to },
      format,
      ...(quietDays === undefined ? {} : { quietDays }),
    }),
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    throw new Error(readMessage(payload));
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${reportType.toLowerCase()}-report.${format}`;
  link.click();
  URL.revokeObjectURL(url);
}

async function sendJson(
  path: string,
  accessToken: string,
  method: 'POST' | 'DELETE',
  body?: unknown,
): Promise<void> {
  const response = await fetch(`${API_BASE}${shopApiPath(path)}`, {
    method,
    headers: {
      authorization: `Bearer ${accessToken}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(readMessage(payload));
  }
}

async function getJson<T>(path: string, accessToken: string, schema: z.ZodType<T>): Promise<T> {
  const response = await fetch(`${API_BASE}${shopApiPath(path)}`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = schema.safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new Error(readMessage(payload));
  }
  return parsed.data;
}

function readMessage(payload: unknown): string {
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const error = payload.error;
    if (
      error &&
      typeof error === 'object' &&
      'message' in error &&
      typeof error.message === 'string'
    ) {
      return error.message;
    }
  }
  return 'The report could not be loaded';
}
