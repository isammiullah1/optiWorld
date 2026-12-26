import {
  CustomerCreditBillsSchema,
  CustomerLedgerSchema,
  CustomerListItemSchema,
  CustomerProfileSchema,
  CustomerRecordSchema,
  PageMetaSchema,
  SavedPrescriptionSchema,
  RecordPaymentResultSchema,
  type CreateCustomerRequest,
  type CustomerCreditBills,
  type CustomerLedger,
  type UpdateCustomerRequest,
  type CustomerListItem,
  type CustomerListQuery,
  type CustomerProfile,
  type CustomerRecord,
  type ItemPrescription,
  type RecordPaymentRequest,
  type SavedPrescription,
  type RecordPaymentResult,
} from '@optiworld/shared';
import { z } from 'zod';

import { getAccessToken } from './auth-service';
import { shopApi } from './shop-scope';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';

const customerPageSchema = z.object({
  success: z.literal(true),
  data: z.array(CustomerListItemSchema),
  meta: PageMetaSchema,
});

export async function loadMobileCustomers(query: CustomerListQuery): Promise<CustomerListItem[]> {
  const response = await getJson(customerPagePath(query), customerPageSchema);
  return response.data;
}

export async function loadMobileCustomerPage(
  query: CustomerListQuery,
): Promise<{ rows: CustomerListItem[]; total: number }> {
  const response = await getJson(customerPagePath(query), customerPageSchema);
  return { rows: response.data, total: response.meta.total };
}

export async function loadAllMobileCustomers(
  query: CustomerListQuery,
): Promise<CustomerListItem[]> {
  const rows: CustomerListItem[] = [];
  let page = 1;
  let total = Number.POSITIVE_INFINITY;
  while (rows.length < total && page <= 50) {
    const response = await getJson(
      customerPagePath({ ...query, page, limit: 100 }),
      customerPageSchema,
    );
    total = response.meta.total;
    rows.push(...response.data);
    if (response.data.length === 0) {
      break;
    }
    page += 1;
  }
  return rows;
}

function customerPagePath(query: CustomerListQuery): string {
  const params = new URLSearchParams({
    q: query.q,
    dues: query.dues,
    sort: query.sort,
    page: String(query.page),
    limit: String(query.limit),
  });
  if (query.gender) {
    params.set('gender', query.gender);
  }
  if (query.minAge !== undefined) {
    params.set('minAge', String(query.minAge));
  }
  if (query.maxAge !== undefined) {
    params.set('maxAge', String(query.maxAge));
  }
  if (query.minOutstanding) {
    params.set('minOutstanding', query.minOutstanding);
  }
  if (query.maxOutstanding) {
    params.set('maxOutstanding', query.maxOutstanding);
  }
  return `${shopApi('/customers')}?${params.toString()}`;
}

export async function createMobileCustomer(input: CreateCustomerRequest): Promise<CustomerRecord> {
  const response = await send(
    shopApi('/customers'),
    'POST',
    input,
    z.object({ success: z.literal(true), data: CustomerRecordSchema }),
  );
  return response.data;
}

export async function updateMobileCustomer(
  customerId: string,
  input: UpdateCustomerRequest,
): Promise<CustomerRecord> {
  const response = await send(
    `${shopApi('/customers')}/${customerId}`,
    'PATCH',
    input,
    z.object({ success: z.literal(true), data: CustomerRecordSchema }),
  );
  return response.data;
}

export async function loadMobileCustomer(customerId: string): Promise<CustomerProfile> {
  const response = await getJson(
    `${shopApi('/customers')}/${customerId}`,
    z.object({ success: z.literal(true), data: CustomerProfileSchema }),
  );
  return response.data;
}

export async function loadMobileLedger(customerId: string): Promise<CustomerLedger> {
  const response = await getJson(
    `${shopApi('/customers')}/${customerId}/ledger`,
    z.object({ success: z.literal(true), data: CustomerLedgerSchema }),
  );
  return response.data;
}

export async function loadMobileCreditBills(customerId: string): Promise<CustomerCreditBills> {
  const response = await getJson(
    `${shopApi('/customers')}/${customerId}/credit-bills`,
    z.object({ success: z.literal(true), data: CustomerCreditBillsSchema }),
  );
  return response.data;
}

export async function loadMobilePrescriptions(customerId: string): Promise<SavedPrescription[]> {
  const response = await getJson(
    `${shopApi('/customers')}/${customerId}/prescriptions`,
    z.object({ success: z.literal(true), data: z.array(SavedPrescriptionSchema) }),
  );
  return response.data;
}

export async function saveMobilePrescription(
  customerId: string,
  input: ItemPrescription,
): Promise<SavedPrescription> {
  const response = await send(
    `${shopApi('/customers')}/${customerId}/prescriptions`,
    'POST',
    input,
    z.object({ success: z.literal(true), data: SavedPrescriptionSchema }),
  );
  return response.data;
}

export async function updateMobilePrescription(
  customerId: string,
  prescriptionId: string,
  input: ItemPrescription,
): Promise<SavedPrescription> {
  const response = await send(
    `${shopApi('/customers')}/${customerId}/prescriptions/${prescriptionId}`,
    'PATCH',
    input,
    z.object({ success: z.literal(true), data: SavedPrescriptionSchema }),
  );
  return response.data;
}

export async function recordMobilePayment(
  customerId: string,
  input: RecordPaymentRequest,
): Promise<RecordPaymentResult> {
  const response = await send(
    `${shopApi('/customers')}/${customerId}/payments`,
    'POST',
    input,
    z.object({ success: z.literal(true), data: RecordPaymentResultSchema }),
  );
  return response.data;
}

export async function deleteMobileCustomer(customerId: string): Promise<void> {
  const token = await requiredToken();
  const response = await fetch(`${API_BASE}${shopApi('/customers')}/${customerId}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${token}` },
  });
  const payload: unknown = await response.json();
  const parsed = z.object({ success: z.literal(true) }).safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new Error('The customer could not be deleted.');
  }
}

async function getJson<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const token = await requiredToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  return read(response, schema);
}

async function send<T>(
  path: string,
  method: 'POST' | 'PATCH',
  body: unknown,
  schema: z.ZodType<T>,
): Promise<T> {
  const token = await requiredToken();
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return read(response, schema);
}

async function read<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  const payload: unknown = await response.json();
  const parsed = schema.safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new Error('The customer request could not be completed.');
  }
  return parsed.data;
}

async function requiredToken(): Promise<string> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Sign in is required');
  }
  return token;
}
