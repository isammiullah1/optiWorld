'use client';

import {
  KhaataStatementSchema,
  KhaataSummarySchema,
  KhaataUnopenedCustomerSchema,
  RecordKhaataPaymentResultSchema,
  ReminderSendResultSchema,
  type KhaataListQuery,
  type KhaataStatement,
  type KhaataSummary,
  type KhaataUnopenedCustomer,
  type OpenKhaataRequest,
  type RecordKhaataDueRequest,
  type RecordKhaataPaymentRequest,
  type RecordKhaataPaymentResult,
  type ReminderSendResult,
} from '@optiworld/shared';
import { z } from 'zod';

import { shopApiPath } from '@/lib/shop-scope';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const SummarySchema = z.object({ success: z.literal(true), data: KhaataSummarySchema });
const StatementSchema = z.object({ success: z.literal(true), data: KhaataStatementSchema });
const UnopenedSchema = z.object({
  success: z.literal(true),
  data: z.array(KhaataUnopenedCustomerSchema),
});
const PaymentSchema = z.object({ success: z.literal(true), data: RecordKhaataPaymentResultSchema });
const SendSchema = z.object({ success: z.literal(true), data: ReminderSendResultSchema });

export async function loadKhaataSummary(
  accessToken: string,
  query: Partial<KhaataListQuery> = {},
): Promise<KhaataSummary> {
  const params = new URLSearchParams();
  if (query.q) {
    params.set('q', query.q);
  }
  if (query.filter) {
    params.set('filter', query.filter);
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await getJson(`/api/v1/retailer/khaata${suffix}`, accessToken, SummarySchema);
  return response.data;
}

export async function loadUnopenedKhaataCustomers(
  accessToken: string,
  q: string,
): Promise<KhaataUnopenedCustomer[]> {
  const params = new URLSearchParams();
  if (q) {
    params.set('q', q);
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await getJson(
    `/api/v1/retailer/khaata/unopened${suffix}`,
    accessToken,
    UnopenedSchema,
  );
  return response.data;
}

export async function openKhaata(
  accessToken: string,
  input: OpenKhaataRequest,
): Promise<KhaataStatement> {
  const response = await sendJson('/api/v1/retailer/khaata', accessToken, input, StatementSchema);
  return response.data;
}

export async function loadKhaataStatement(
  accessToken: string,
  customerId: string,
): Promise<KhaataStatement> {
  const response = await getJson(
    `/api/v1/retailer/khaata/${customerId}`,
    accessToken,
    StatementSchema,
  );
  return response.data;
}

export async function recordKhaataDue(
  accessToken: string,
  customerId: string,
  input: RecordKhaataDueRequest,
): Promise<KhaataStatement> {
  const response = await sendJson(
    `/api/v1/retailer/khaata/${customerId}/dues`,
    accessToken,
    input,
    StatementSchema,
  );
  return response.data;
}

export async function recordKhaataPayment(
  accessToken: string,
  customerId: string,
  input: RecordKhaataPaymentRequest,
): Promise<RecordKhaataPaymentResult> {
  const response = await sendJson(
    `/api/v1/retailer/khaata/${customerId}/payments`,
    accessToken,
    input,
    PaymentSchema,
  );
  return response.data;
}

export async function sendKhaataReminders(
  accessToken: string,
  customerIds: string[],
  note?: string,
): Promise<ReminderSendResult> {
  const response = await sendJson(
    '/api/v1/retailer/khaata/reminders',
    accessToken,
    { customerIds, note },
    SendSchema,
  );
  return response.data;
}

export async function downloadKhaataWorkbook(
  accessToken: string,
  query: Partial<KhaataListQuery> = {},
): Promise<void> {
  await downloadFile(
    accessToken,
    `/api/v1/retailer/khaata/export${queryString(query)}`,
    'khaata.xlsx',
  );
}

export async function downloadKhaataPdf(
  accessToken: string,
  query: Partial<KhaataListQuery> = {},
): Promise<void> {
  await downloadFile(
    accessToken,
    `/api/v1/retailer/khaata/export-pdf${queryString(query)}`,
    'khaata.pdf',
  );
}

function queryString(query: Partial<KhaataListQuery>): string {
  const params = new URLSearchParams();
  if (query.q) {
    params.set('q', query.q);
  }
  if (query.filter) {
    params.set('filter', query.filter);
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

async function downloadFile(accessToken: string, path: string, filename: string): Promise<void> {
  const response = await fetch(`${API_BASE}${shopApiPath(path)}`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    throw new Error(readMessage(payload));
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function getJson<T>(path: string, accessToken: string, schema: z.ZodType<T>): Promise<T> {
  const response = await fetch(`${API_BASE}${shopApiPath(path)}`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  return read(response, schema);
}

async function sendJson<T>(
  path: string,
  accessToken: string,
  body: unknown,
  schema: z.ZodType<T>,
): Promise<T> {
  const response = await fetch(`${API_BASE}${shopApiPath(path)}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return read(response, schema);
}

async function read<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  const payload: unknown = await response.json();
  const parsed = schema.safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new Error(readMessage(payload));
  }
  return parsed.data;
}

function readMessage(payload: unknown): string {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload &&
    typeof payload.error === 'object' &&
    payload.error !== null &&
    'message' in payload.error &&
    typeof payload.error.message === 'string'
  ) {
    return payload.error.message;
  }
  return 'The khaata request could not be completed.';
}
