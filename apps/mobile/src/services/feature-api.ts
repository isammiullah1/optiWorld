import {
  AgingReportSchema,
  CreditReportSchema,
  CustomerReportSchema,
  DeliveryListSchema,
  HandOverPendingOrderResultSchema,
  PendingOrderListSchema,
  AdjustLabStockSchema,
  AdjustStockSchema,
  CreateInventorySchema,
  InventoryBatchSchema,
  InventoryCategoryRuleSchema,
  InventoryDetailSchema,
  LabInventoryItemSchema,
  SaveLabInventorySchema,
  LabBillSchema,
  LabBoardSchema,
  LabIncomeSchema,
  LabServiceSchema,
  LabSessionProfileSchema,
  LedgerSummarySchema,
  ReminderSendResultSchema,
  SendPaymentReminderSchema,
  QuoteRequestSchema,
  RetailerSessionProfileSchema,
  RetailerSettingsSchema,
  ShopLogoResultSchema,
  UpdateRetailerShopProfileSchema,
  SalesReportSchema,
  ShopLabOrderDetailSchema,
  ShopLabOrderListSchema,
  ShopLabServiceSchema,
  UpdateShopLabOrderNotesSchema,
  UpdateInventorySchema,
  UpdateWholesalerListingProfileSchema,
  AddWholesalerBookChargeSchema,
  ReceiveRetailerCreditSchema,
  WholesalerAccessSchema,
  WholesalerLedgerSchema,
  WholesalerListingProfileSchema,
  type AgingReport,
  type CreditReport,
  type CustomerReport,
  type DeliveryList,
  type HandOverPendingOrderRequest,
  type HandOverPendingOrderResult,
  type PendingOrderList,
  type AdjustStockRequest,
  type CreateInventoryRequest,
  type InventoryBatchRecord,
  type InventoryCategoryRule,
  type InventoryDetail,
  type AdjustLabStockRequest,
  type LabInventoryItem,
  type SaveLabInventoryRequest,
  type LabBill,
  type LabIncome,
  type LabServiceRow,
  type SaveLabServiceRequest,
  type LedgerSummary,
  type ReminderSendResult,
  type SendPaymentReminderRequest,
  type QuoteRequest,
  type RetailerSessionProfile,
  type RetailerSettings,
  type ShopLogoResult,
  type UpdateRetailerSettingsRequest,
  type UpdateRetailerShopProfileRequest,
  type SalesReport,
  type ShopLabOrderDetail,
  type ShopLabOrderList,
  type ShopLabService,
  type UpdateShopLabOrderNotesRequest,
  type UpdateShopLabOrderRequest,
  type UpdateInventoryRequest,
  type UpdateWholesalerListingProfileRequest,
  type AddWholesalerBookChargeRequest,
  type ReceiveRetailerCreditRequest,
  type WholesalerLedger,
  type WholesalerListingProfile,
} from '@optiworld/shared';
import { z } from 'zod';

import { getAccessToken } from './auth-service';
import { loadWholesalerShell } from './mobile-directory';
import { mobileOrgType, shopApi } from './shop-scope';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';

const StaffRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  role: z.string(),
  isActive: z.boolean(),
  features: z.array(z.string()),
});

export type StaffRow = z.infer<typeof StaffRowSchema>;

export function loadShopLabServices(): Promise<ShopLabService[]> {
  return getData(shopApi('/shop-lab-services'), z.array(ShopLabServiceSchema));
}

export function saveShopLabService(
  serviceId: string | null,
  body: SaveLabServiceRequest,
): Promise<ShopLabService> {
  return send(
    serviceId ? shopApi(`/shop-lab-services/${serviceId}`) : shopApi('/shop-lab-services'),
    serviceId ? 'PATCH' : 'POST',
    body,
    ShopLabServiceSchema,
  );
}

export function loadShopLabOrders(): Promise<ShopLabOrderList> {
  return getData(shopApi('/lab-orders'), ShopLabOrderListSchema);
}

export function loadShopLabOrder(orderId: string): Promise<ShopLabOrderDetail> {
  return getData(shopApi(`/lab-orders/${orderId}`), ShopLabOrderDetailSchema);
}

export function updateShopLabOrder(
  orderId: string,
  body: UpdateShopLabOrderRequest,
): Promise<ShopLabOrderDetail> {
  return send(shopApi(`/lab-orders/${orderId}/status`), 'POST', body, ShopLabOrderDetailSchema);
}

export function saveShopLabOrderNotes(
  orderId: string,
  notes: string,
): Promise<{ notes: string | null }> {
  const body: UpdateShopLabOrderNotesRequest = UpdateShopLabOrderNotesSchema.parse({ notes });
  return send(
    shopApi(`/lab-orders/${orderId}/notes`),
    'PATCH',
    body,
    z.object({ notes: z.string().nullable() }),
  );
}

export function loadShopSales(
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
  return getData(shopApi(`/reports/sales?${params.toString()}`), SalesReportSchema);
}

export function loadShopLedger(): Promise<LedgerSummary> {
  return getData(shopApi('/ledger/summary'), LedgerSummarySchema);
}

export function loadShopAging(): Promise<AgingReport> {
  return getData(shopApi('/ledger/aging'), AgingReportSchema);
}

export function sendPaymentReminders(customerIds: string[]): Promise<void> {
  return sendOk(shopApi('/reminders/send'), 'POST', { customerIds });
}

export function sendShopPaymentReminders(
  customerIds: string[],
  note?: string,
): Promise<ReminderSendResult> {
  const body: SendPaymentReminderRequest = SendPaymentReminderSchema.parse({
    customerIds,
    ...(note?.trim() ? { note: note.trim() } : {}),
  });
  return send('/api/v1/whatsapp/send-payment-reminder', 'POST', body, ReminderSendResultSchema);
}

export function loadCustomerReport(from: string, to: string): Promise<CustomerReport> {
  return getData(
    shopApi(`/reports/customers?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    CustomerReportSchema,
  );
}

export function loadCreditReport(): Promise<CreditReport> {
  return getData(shopApi('/reports/credit'), CreditReportSchema);
}

export async function loadShopStock(): Promise<{ rows: InventoryBatchRecord[] }> {
  const page = await loadInventoryPage({
    q: '',
    category: '',
    lowStock: false,
    bestSelling: false,
    mostProfitable: false,
    archived: false,
    sort: 'NAME',
    page: 1,
  });
  return { rows: page.rows };
}

const InventoryPageSchema = z.object({
  rows: z.array(InventoryBatchSchema),
  categories: z.array(z.string()),
  categoryRules: z.array(InventoryCategoryRuleSchema),
  stockOnHand: z.number().int().nonnegative().nullable().optional(),
});

export async function loadInventoryPage(input: {
  q: string;
  category: string;
  lowStock: boolean;
  bestSelling: boolean;
  mostProfitable: boolean;
  archived: boolean;
  sort: 'NAME' | 'STOCK' | 'PRICE';
  page: number;
  minPrice?: string;
  maxPrice?: string;
  minStock?: number;
  maxStock?: number;
}): Promise<{
  rows: InventoryBatchRecord[];
  categories: string[];
  categoryRules: InventoryCategoryRule[];
  total: number;
}> {
  const params = new URLSearchParams({
    q: input.q,
    category: input.category,
    sort: input.sort,
    page: String(input.page),
    limit: '20',
  });
  if (input.lowStock) {
    params.set('lowStock', 'true');
  }
  if (input.bestSelling) {
    params.set('bestSelling', 'true');
  }
  if (input.mostProfitable) {
    params.set('mostProfitable', 'true');
  }
  if (input.archived) {
    params.set('archived', 'true');
  }
  if (input.minPrice) {
    params.set('minPrice', input.minPrice);
  }
  if (input.maxPrice) {
    params.set('maxPrice', input.maxPrice);
  }
  if (input.minStock !== undefined) {
    params.set('minStock', String(input.minStock));
  }
  if (input.maxStock !== undefined) {
    params.set('maxStock', String(input.maxStock));
  }
  const token = await requiredToken();
  const response = await fetch(`${API_BASE}${shopApi('/inventory')}?${params.toString()}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = z
    .object({
      success: z.literal(true),
      data: InventoryPageSchema,
      meta: z.object({ total: z.number().int().nonnegative() }).optional(),
    })
    .safeParse(payload);
  if (!response.ok || !parsed.success) {
    const detail =
      response.ok && !parsed.success
        ? parsed.error.issues.map((issue) => issue.message).join(' ')
        : readMessage(payload);
    throw new Error(detail);
  }
  return {
    rows: parsed.data.data.rows,
    categories: parsed.data.data.categories,
    categoryRules: parsed.data.data.categoryRules,
    total: parsed.data.meta?.total ?? parsed.data.data.rows.length,
  };
}

export function createShopBatch(input: {
  prefix: string;
  pricePart: string;
  priceCode?: string;
  manualPriceCode?: boolean;
  productName: string;
  brand?: string;
  category: string;
  salePrice: string;
  stockQty: number;
  costPrice?: string;
  lowStockThreshold?: number;
}): Promise<InventoryBatchRecord> {
  const body: CreateInventoryRequest = CreateInventorySchema.parse(input);
  return send(shopApi('/inventory'), 'POST', body, InventoryBatchSchema);
}

export function loadInventoryDetail(batchId: string): Promise<InventoryDetail> {
  return getData(shopApi(`/inventory/${batchId}`), InventoryDetailSchema);
}

export function adjustShopStock(
  batchId: string,
  input: AdjustStockRequest,
): Promise<InventoryDetail> {
  return send(
    shopApi(`/inventory/${batchId}/adjust`),
    'POST',
    AdjustStockSchema.parse(input),
    InventoryDetailSchema,
  );
}

export function updateShopBatch(
  batchId: string,
  input: UpdateInventoryRequest,
): Promise<InventoryBatchRecord> {
  return send(
    shopApi(`/inventory/${batchId}`),
    'PATCH',
    UpdateInventorySchema.parse(input),
    InventoryBatchSchema,
  );
}

export function restoreShopBatch(batchId: string, reason: string): Promise<InventoryBatchRecord> {
  return send(shopApi(`/inventory/${batchId}/restore`), 'POST', { reason }, InventoryBatchSchema);
}

export type OrgIdentity = {
  name: string;
  phone: string | null;
  city: string | null;
  address: string | null;
  about: string | null;
  logoUrl: string | null;
};

export function saveLabInventory(
  input: SaveLabInventoryRequest,
  itemId?: string,
): Promise<LabInventoryItem> {
  const body = SaveLabInventorySchema.parse(input);
  return send(
    itemId ? `/api/v1/lab/inventory/${itemId}` : '/api/v1/lab/inventory',
    itemId ? 'PATCH' : 'POST',
    body,
    LabInventoryItemSchema,
  );
}

export function adjustLabStock(
  itemId: string,
  input: AdjustLabStockRequest,
): Promise<LabInventoryItem> {
  return send(
    `/api/v1/lab/inventory/${itemId}/adjust`,
    'POST',
    AdjustLabStockSchema.parse(input),
    LabInventoryItemSchema,
  );
}

export function loadOrgIdentity(): Promise<OrgIdentity> {
  const org = mobileOrgType();
  if (org === 'WHOLESALER') {
    return loadListingProfile()
      .then((profile) => ({
        name: profile.businessName,
        phone: profile.phone,
        city: profile.city,
        address: null,
        about: profile.listingProfileNotes,
        logoUrl: profile.logoUrl,
      }))
      .catch(async () => {
        const shell = await loadWholesalerShell();
        return {
          name: shell.orgName,
          phone: null,
          city: null,
          address: null,
          about: null,
          logoUrl: shell.logoUrl,
        };
      });
  }
  if (org === 'LABORATORY') {
    return getData('/api/v1/lab/profile', LabSessionProfileSchema).then((profile) => ({
      name: profile.laboratory.name,
      phone: profile.laboratory.phone,
      city: profile.laboratory.city,
      address: profile.laboratory.address,
      about: profile.laboratory.about,
      logoUrl: null,
    }));
  }
  return getData(shopApi('/profile'), RetailerSessionProfileSchema).then((profile) => ({
    name: profile.shop.name,
    phone: profile.shop.phone,
    city: profile.shop.city,
    address: profile.shop.address,
    about: profile.shop.about,
    logoUrl: profile.shop.logoUrl,
  }));
}

export function loadRetailerSession(): Promise<RetailerSessionProfile> {
  return getData(shopApi('/profile'), RetailerSessionProfileSchema);
}

export function saveRetailerShop(
  input: UpdateRetailerShopProfileRequest,
): Promise<RetailerSessionProfile> {
  return send(
    shopApi('/profile'),
    'PATCH',
    UpdateRetailerShopProfileSchema.parse(input),
    RetailerSessionProfileSchema,
  );
}

function shopLogoPath(): string {
  return shopApi('/shop-logo');
}

export function uploadShopLogo(image: string, useForBillPad: boolean): Promise<ShopLogoResult> {
  return send(shopLogoPath(), 'POST', { image, useForBillPad }, ShopLogoResultSchema);
}

export async function removeShopLogo(): Promise<ShopLogoResult> {
  const token = await requiredToken();
  const response = await fetch(`${API_BASE}${shopLogoPath()}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${token}` },
  });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = z
    .object({ success: z.literal(true), data: ShopLogoResultSchema })
    .safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new Error(readMessage(payload));
  }
  return parsed.data.data;
}

export function loadBillPad(): Promise<RetailerSettings> {
  return getData(shopApi('/settings'), RetailerSettingsSchema);
}

export function saveBillTerms(billTerms: string): Promise<RetailerSettings> {
  return send(shopApi('/settings'), 'PATCH', { billTerms }, RetailerSettingsSchema);
}

export function saveShopSettings(input: UpdateRetailerSettingsRequest): Promise<RetailerSettings> {
  return send(shopApi('/settings'), 'PATCH', input, RetailerSettingsSchema);
}

export function uploadBillLogo(image: string): Promise<RetailerSettings> {
  return send(shopApi('/bill-logo'), 'POST', { image }, RetailerSettingsSchema);
}

export async function removeBillLogo(): Promise<RetailerSettings> {
  const token = await requiredToken();
  const response = await fetch(`${API_BASE}${shopApi('/bill-logo')}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${token}` },
  });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = z
    .object({ success: z.literal(true), data: RetailerSettingsSchema })
    .safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new Error(readMessage(payload));
  }
  return parsed.data.data;
}

export function loadDeliveries(): Promise<DeliveryList> {
  return getData(shopApi('/deliveries'), DeliveryListSchema);
}

export function loadPendingOrders(): Promise<PendingOrderList> {
  return getData(shopApi('/pending-orders'), PendingOrderListSchema);
}

export function handOverPendingOrder(
  invoiceId: string,
  body: HandOverPendingOrderRequest,
): Promise<HandOverPendingOrderResult> {
  return send(
    shopApi(`/pending-orders/${invoiceId}/hand-over`),
    'POST',
    body,
    HandOverPendingOrderResultSchema,
  );
}

export function markDelivered(deliveryId: string): Promise<void> {
  return sendOk(shopApi(`/deliveries/${deliveryId}/deliver`), 'POST', {});
}

export function loadRetailerLabBills(range?: { from?: string; to?: string }): Promise<LabBill[]> {
  return getData(`${shopApi('/lab-bills')}${billQuery(range)}`, z.array(LabBillSchema));
}

export function loadLabBills(range?: { from?: string; to?: string }): Promise<LabBill[]> {
  return getData(`/api/v1/lab/bills${billQuery(range)}`, z.array(LabBillSchema));
}

function billQuery(range?: { from?: string; to?: string }): string {
  const params = new URLSearchParams();
  if (range?.from) {
    params.set('from', range.from);
  }
  if (range?.to) {
    params.set('to', range.to);
  }
  const query = params.toString();
  return query.length > 0 ? `?${query}` : '';
}

export function loadLabServices(): Promise<LabServiceRow[]> {
  return getData('/api/v1/lab/services', z.array(LabServiceSchema));
}

export function saveLabService(
  serviceId: string | null,
  body: SaveLabServiceRequest,
): Promise<LabServiceRow> {
  return send(
    serviceId ? `/api/v1/lab/services/${serviceId}` : '/api/v1/lab/services',
    serviceId ? 'PATCH' : 'POST',
    body,
    LabServiceSchema,
  );
}

export function loadLabIncome(from: string, to: string): Promise<LabIncome> {
  return getData(`/api/v1/lab/income?from=${from}&to=${to}`, LabIncomeSchema);
}

export function loadLabBoard(): Promise<{ pending: number; active: number; ready: number }> {
  return getData('/api/v1/lab/jobs', LabBoardSchema).then((board) => ({
    pending: board.jobs.filter((job) => job.status === 'SUBMITTED').length,
    active: board.jobs.filter(
      (job) =>
        job.status !== 'SUBMITTED' &&
        job.status !== 'READY' &&
        job.status !== 'DISPATCHED' &&
        job.status !== 'CANCELLED' &&
        job.status !== 'REJECTED',
    ).length,
    ready: board.jobs.filter((job) => job.status === 'READY' || job.status === 'DISPATCHED').length,
  }));
}

export function loadWholesalerLedger(): Promise<WholesalerLedger> {
  return getData('/api/v1/wholesaler/ledger', WholesalerLedgerSchema);
}

export function createWholesalerBookAccount(input: {
  name: string;
  phone?: string;
  city?: string;
  paymentDays: number;
  openingBalance: string;
}): Promise<WholesalerLedger> {
  return send('/api/v1/wholesaler/ledger/accounts', 'POST', input, WholesalerLedgerSchema);
}

export function receiveRetailerCredit(
  input: ReceiveRetailerCreditRequest,
): Promise<WholesalerLedger> {
  const body = ReceiveRetailerCreditSchema.parse(input);
  return send('/api/v1/wholesaler/ledger/payments', 'POST', body, WholesalerLedgerSchema);
}

export function addWholesalerBookCharge(
  accountId: string,
  input: AddWholesalerBookChargeRequest,
): Promise<WholesalerLedger> {
  const body = AddWholesalerBookChargeSchema.parse(input);
  return send(
    `/api/v1/wholesaler/ledger/accounts/${accountId}/charges`,
    'POST',
    body,
    WholesalerLedgerSchema,
  );
}

export function loadQuoteRequests(): Promise<QuoteRequest[]> {
  return getData('/api/v1/wholesaler/quote-requests', z.array(QuoteRequestSchema));
}

export function setConnectionVisibility(
  connectionId: string,
  visibilityMode: 'FULL' | 'PRICES_HIDDEN' | 'CATALOG_HIDDEN',
): Promise<void> {
  return sendOk(`/api/v1/wholesaler/connections/${connectionId}/visibility`, 'PATCH', {
    visibilityMode,
  });
}

export function loadStaff(kind: 'retailer' | 'wholesaler' | 'lab'): Promise<StaffRow[]> {
  const path =
    kind === 'wholesaler'
      ? '/api/v1/wholesaler/staff'
      : kind === 'lab'
        ? '/api/v1/lab/staff'
        : '/api/v1/retailer/staff';
  return getData(path, z.array(StaffRowSchema));
}

export function createStaff(
  kind: 'retailer' | 'wholesaler' | 'lab',
  input: { name: string; email: string; password: string; features: string[] },
): Promise<StaffRow> {
  if (kind === 'wholesaler') {
    return send(
      '/api/v1/wholesaler/staff',
      'POST',
      { ...input, role: 'ORDER_HANDLER' },
      StaffRowSchema,
    );
  }
  if (kind === 'lab') {
    return send('/api/v1/lab/staff', 'POST', { ...input, role: 'TECHNICIAN' }, StaffRowSchema);
  }
  return send('/api/v1/retailer/staff', 'POST', { ...input, role: 'STAFF' }, StaffRowSchema);
}

export function loadAllowedFeatures(): Promise<string[]> {
  const org = mobileOrgType();
  if (org === 'WHOLESALER') {
    return getData('/api/v1/wholesaler/account', WholesalerAccessSchema).then(
      (access) => access.features,
    );
  }
  if (org === 'LABORATORY') {
    return getData('/api/v1/lab/profile', LabSessionProfileSchema).then(
      (profile) => profile.features,
    );
  }
  return getData('/api/v1/retailer/profile', RetailerSessionProfileSchema).then(
    (profile) => profile.features,
  );
}

export function loadListingProfile(): Promise<WholesalerListingProfile> {
  return getData('/api/v1/wholesaler/profile', WholesalerListingProfileSchema);
}

export function saveListingProfile(
  input: UpdateWholesalerListingProfileRequest,
): Promise<WholesalerListingProfile> {
  const body = UpdateWholesalerListingProfileSchema.parse(input);
  return send('/api/v1/wholesaler/profile', 'PATCH', body, WholesalerListingProfileSchema);
}

export async function confirmRetailerOrder(orderId: string): Promise<void> {
  await sendOk(`/api/v1/orders/${orderId}/confirm`, 'POST', {});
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
  method: 'POST' | 'PATCH',
  body: unknown,
  schema: Schema,
): Promise<z.output<Schema>> {
  const token = await requiredToken();
  const response = await fetch(`${API_BASE}${path}`, {
    method,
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

async function sendOk(path: string, method: 'POST' | 'PATCH', body: unknown): Promise<void> {
  const token = await requiredToken();
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    throw new Error(readMessage(payload));
  }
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
  return parsed.success ? parsed.data.error.message : 'The request could not be completed';
}
