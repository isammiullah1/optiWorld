import {
  CancelInvoiceSchema,
  ConnectedLabSchema,
  CustomerSearchHitSchema,
  EditInvoiceSaleSchema,
  InventorySearchHitSchema,
  InvoiceNoticeSchema,
  PosReceiptSchema,
  RemoveInvoiceSchema,
  SendReceiptResultSchema,
  type ConnectedLab,
  type CreatePosInvoiceRequest,
  type CustomerSearchHit,
  type EditInvoiceSaleRequest,
  type InventorySearchHit,
  type InvoiceNotice,
  type PosReceipt,
  type SendReceiptResult,
} from '@optiworld/shared';
import { z } from 'zod';

import { getAccessToken } from './auth-service';
import { shopApi } from './shop-scope';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';

export async function searchMobileInventory(query: string): Promise<InventorySearchHit[]> {
  return getList(
    `${shopApi('/inventory/search')}?q=${encodeURIComponent(query)}`,
    z.array(InventorySearchHitSchema),
  );
}

export async function searchMobileCustomers(query: string): Promise<CustomerSearchHit[]> {
  return getList(
    `${shopApi('/customers/search')}?q=${encodeURIComponent(query)}`,
    z.array(CustomerSearchHitSchema),
  );
}

export async function loadMobileLabs(): Promise<ConnectedLab[]> {
  return getList('/api/v1/retailer/laboratories', z.array(ConnectedLabSchema));
}

export async function createMobileInvoice(input: CreatePosInvoiceRequest): Promise<PosReceipt> {
  return send(shopApi('/invoices'), input, PosReceiptSchema);
}

export async function loadMobileReceipt(invoiceId: string): Promise<PosReceipt> {
  try {
    return await getList(`${shopApi('/invoices')}/${invoiceId}/receipt`, PosReceiptSchema);
  } catch (caught) {
    const issues =
      typeof caught === 'object' && caught !== null && 'issues' in caught
        ? (caught as { issues?: unknown }).issues
        : null;
    if (Array.isArray(issues) && issues.length > 0) {
      const first = issues[0];
      const path =
        typeof first === 'object' && first !== null && 'path' in first && Array.isArray(first.path)
          ? first.path.join('.')
          : 'receipt';
      throw new Error(`This sale could not be opened (${path || 'receipt'}).`, { cause: caught });
    }
    throw caught;
  }
}

export async function sendMobileReceipt(invoiceId: string): Promise<SendReceiptResult> {
  return send('/api/v1/whatsapp/send-receipt', { invoiceId }, SendReceiptResultSchema);
}

export async function editMobileSale(
  invoiceId: string,
  input: EditInvoiceSaleRequest,
): Promise<InvoiceNotice> {
  return send(
    `${shopApi('/invoices')}/${invoiceId}/edit`,
    EditInvoiceSaleSchema.parse(input),
    InvoiceNoticeSchema,
  );
}

export async function removeMobileSale(invoiceId: string, reason: string): Promise<void> {
  await write(
    'DELETE',
    `${shopApi('/invoices')}/${invoiceId}`,
    RemoveInvoiceSchema.parse({ reason }),
    z.object({ id: z.string() }),
  );
}

export async function cancelMobileSale(invoiceId: string, reason: string): Promise<InvoiceNotice> {
  return write(
    'POST',
    `${shopApi('/invoices')}/${invoiceId}/cancel`,
    CancelInvoiceSchema.parse({ reason }),
    InvoiceNoticeSchema,
  );
}

async function getList<Schema extends z.ZodTypeAny>(
  path: string,
  schema: Schema,
): Promise<z.output<Schema>> {
  const token = await requiredToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  return read(response, schema);
}

async function send<Schema extends z.ZodTypeAny>(
  path: string,
  body: unknown,
  schema: Schema,
): Promise<z.output<Schema>> {
  return write('POST', path, body, schema);
}

async function write<Schema extends z.ZodTypeAny>(
  method: 'POST' | 'DELETE',
  path: string,
  body: unknown,
  schema: Schema,
): Promise<z.output<Schema>> {
  const token = await requiredToken();
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return read(response, schema);
}

async function read<Schema extends z.ZodTypeAny>(
  response: Response,
  schema: Schema,
): Promise<z.output<Schema>> {
  const payload: unknown = await response.json();
  const envelope = z.object({ success: z.literal(true), data: z.unknown() }).safeParse(payload);
  if (!response.ok || !envelope.success) {
    const message = z.object({ error: z.object({ message: z.string() }) }).safeParse(payload);
    throw new Error(
      message.success ? message.data.error.message : 'The sale could not be completed.',
    );
  }
  return schema.parse(envelope.data.data);
}

async function requiredToken(): Promise<string> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Sign in is required');
  }
  return token;
}
