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

import { getAccessToken } from './auth-service';
import { downloadKhaataExport } from './download-file';
import { shopApi } from './shop-scope';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';

export function loadKhaataSummary(query: Partial<KhaataListQuery> = {}): Promise<KhaataSummary> {
  return getData(`${shopApi('/khaata')}${queryString(query)}`, KhaataSummarySchema);
}

export function loadUnopenedKhaataCustomers(q: string): Promise<KhaataUnopenedCustomer[]> {
  const suffix = q ? `?q=${encodeURIComponent(q)}` : '';
  return getData(`${shopApi('/khaata/unopened')}${suffix}`, z.array(KhaataUnopenedCustomerSchema));
}

export function openShopKhaata(input: OpenKhaataRequest): Promise<KhaataStatement> {
  return send(shopApi('/khaata'), input, KhaataStatementSchema);
}

export function loadKhaataStatement(customerId: string): Promise<KhaataStatement> {
  return getData(shopApi(`/khaata/${customerId}`), KhaataStatementSchema);
}

export function recordShopKhaataDue(
  customerId: string,
  input: RecordKhaataDueRequest,
): Promise<KhaataStatement> {
  return send(shopApi(`/khaata/${customerId}/dues`), input, KhaataStatementSchema);
}

export function recordShopKhaataPayment(
  customerId: string,
  input: RecordKhaataPaymentRequest,
): Promise<RecordKhaataPaymentResult> {
  return send(shopApi(`/khaata/${customerId}/payments`), input, RecordKhaataPaymentResultSchema);
}

export function sendKhaataReminders(
  customerIds: string[],
  note?: string,
): Promise<ReminderSendResult> {
  return send(shopApi('/khaata/reminders'), { customerIds, note }, ReminderSendResultSchema);
}

export function downloadKhaataFile(
  format: 'xlsx' | 'pdf',
  query: Partial<KhaataListQuery> = {},
): Promise<void> {
  return downloadKhaataExport(format, queryString(query));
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

async function getData<Schema extends z.ZodTypeAny>(
  path: string,
  schema: Schema,
): Promise<z.output<Schema>> {
  const token = await requiredToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = z.object({ success: z.literal(true), data: schema }).safeParse(payload);
  if (!response.ok || !parsed.success || parsed.data.data === undefined) {
    throw new Error(readMessage(payload));
  }
  return parsed.data.data;
}

async function send<Schema extends z.ZodTypeAny>(
  path: string,
  body: unknown,
  schema: Schema,
): Promise<z.output<Schema>> {
  const token = await requiredToken();
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = z.object({ success: z.literal(true), data: schema }).safeParse(payload);
  if (!response.ok || !parsed.success || parsed.data.data === undefined) {
    throw new Error(readMessage(payload));
  }
  return parsed.data.data;
}

async function requiredToken(): Promise<string> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Sign in is required');
  }
  return token;
}

function readMessage(payload: unknown): string {
  const parsed = z.object({ error: z.object({ message: z.string() }) }).safeParse(payload);
  return parsed.success ? parsed.data.error.message : 'The khaata request could not be completed';
}
