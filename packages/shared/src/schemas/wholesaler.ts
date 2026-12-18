import { z } from 'zod';

import { RecordActivitySchema } from './record-activity.js';

import {
  ALERT_TYPES,
  CONNECTION_STATUSES,
  ORDER_STATUSES,
  VISIBILITY_MODES,
} from '../enums/index.js';
import { OrderAmendmentLineSchema } from './chat.js';

const uuid = z.string().uuid();
const money = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
const availability = z.enum(['AVAILABLE', 'OUT_OF_STOCK']);

export const WholesalerShellSchema = z.object({
  orgName: z.string(),
  logoUrl: z.string().nullable(),
  pendingOrderCount: z.number().int().nonnegative(),
});

export type WholesalerShell = z.infer<typeof WholesalerShellSchema>;

export const WholesalerOrderRowSchema = z.object({
  id: uuid,
  reference: z.string(),
  retailerOrgId: uuid,
  retailerName: z.string(),
  itemCount: z.number().int().nonnegative(),
  itemsSummary: z.string(),
  totalValue: money.nullable(),
  status: z.enum(ORDER_STATUSES),
  settlement: z.enum(['CASH', 'CREDIT']).nullable(),
  createdAt: z.string().datetime(),
  isNew: z.boolean(),
  hasUnread: z.boolean(),
});

export type WholesalerOrderRow = z.infer<typeof WholesalerOrderRowSchema>;

export const WholesalerDashboardSchema = z.object({
  pendingOrders: z.number().int().nonnegative(),
  activeConnections: z.number().int().nonnegative(),
  catalogProducts: z.number().int().nonnegative(),
  outOfStockProducts: z.number().int().nonnegative(),
  ordersToday: z.number().int().nonnegative(),
  pipeline: z.object({
    PENDING: z.number().int().nonnegative(),
    CONFIRMED: z.number().int().nonnegative(),
    DISPATCHED: z.number().int().nonnegative(),
    DELIVERED: z.number().int().nonnegative(),
  }),
  pipelineDelta: z.object({
    PENDING: z.number().int(),
    CONFIRMED: z.number().int(),
    DISPATCHED: z.number().int(),
    DELIVERED: z.number().int(),
  }),
  ordersTodayDelta: z.number().int(),
  notices: z.array(
    z.object({
      id: uuid,
      type: z.enum(ALERT_TYPES),
      title: z.string(),
      body: z.string(),
      createdAt: z.string().datetime(),
    }),
  ),
  stockNotes: z.array(
    z.object({
      id: uuid,
      productName: z.string(),
      priceCode: z.string(),
      stockQty: z.number().int(),
      lowStockThreshold: z.number().int().nonnegative(),
      kind: z.enum(['LOW', 'NEW']),
    }),
  ),
  recentOrders: z.array(WholesalerOrderRowSchema),
});

export type WholesalerDashboard = z.infer<typeof WholesalerDashboardSchema>;

export const WholesalerOrderListQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  retailerOrgId: z.string().uuid().optional(),
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(25),
});

export const OrderStageSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  reachedAt: z.string().datetime().nullable(),
});

export const WholesalerOrderDetailSchema = z.object({
  id: uuid,
  reference: z.string(),
  status: z.enum(ORDER_STATUSES),
  openedByWholesaler: z.boolean(),
  lockedAt: z.string().datetime().nullable(),
  notes: z.string().nullable(),
  createdAt: z.string().datetime(),
  activity: z.array(RecordActivitySchema).optional(),
  totalValue: money.nullable(),
  openAmendment: z
    .array(
      OrderAmendmentLineSchema.extend({
        catalogProductId: uuid.nullable(),
      }),
    )
    .optional(),
  retailer: z.object({
    name: z.string(),
    city: z.string().nullable(),
    phone: z.string().nullable(),
    connectedSince: z.string().datetime().nullable(),
  }),
  items: z.array(
    z.object({
      id: uuid,
      catalogProductId: uuid.nullable().optional(),
      productName: z.string(),
      quantity: z.number().int().positive(),
      agreedPrice: money.nullable(),
      lineTotal: money.nullable(),
    }),
  ),
  stages: z.array(OrderStageSchema),
  messages: z.array(
    z.object({
      id: uuid,
      senderName: z.string(),
      senderOrgId: uuid,
      content: z.string(),
      messageType: z.enum(['TEXT', 'SYSTEM', 'CHANGE_REQUEST']),
      createdAt: z.string().datetime(),
    }),
  ),
});

export type WholesalerOrderDetail = z.infer<typeof WholesalerOrderDetailSchema>;

export const CatalogListQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  availability: availability.optional(),
  priceOnRequest: z.enum(['true', 'false']).optional(),
});

export const WholesalerCatalogItemSchema = z.object({
  id: uuid,
  name: z.string(),
  category: z.string(),
  description: z.string().nullable(),
  productCode: z.string(),
  listedPrice: money.nullable(),
  isPriceOnRequest: z.boolean(),
  availabilityStatus: availability,
});

export type WholesalerCatalogItem = z.infer<typeof WholesalerCatalogItemSchema>;

export const SaveCatalogProductSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    category: z.string().trim().min(1).max(80),
    description: z.string().trim().max(2000).optional(),
    listedPrice: money.nullable().optional(),
    isPriceOnRequest: z.boolean(),
    availabilityStatus: availability,
    productCode: z.string().trim().max(40).optional(),
  })
  .refine((input) => input.isPriceOnRequest || Boolean(input.listedPrice), {
    message: 'Enter a listed price, or mark the price on request',
    path: ['listedPrice'],
  });

export type SaveCatalogProductRequest = z.infer<typeof SaveCatalogProductSchema>;

export const BulkAvailabilitySchema = z.object({
  ids: z.array(uuid).min(1).max(100),
  availabilityStatus: availability,
});

export const CatalogCategorySchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export const WholesalerRetailerConnectionSchema = z.object({
  id: uuid,
  retailerOrgId: uuid,
  retailerName: z.string(),
  username: z.string().nullable(),
  phone: z.string().nullable(),
  city: z.string().nullable(),
  address: z.string().nullable(),
  about: z.string().nullable(),
  status: z.enum(CONNECTION_STATUSES),
  visibilityMode: z.enum(VISIBILITY_MODES),
  requestedAt: z.string().datetime(),
  approvedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
  orderCount: z.number().int().nonnegative(),
  lastOrderAt: z.string().datetime().nullable(),
});

export type WholesalerRetailerConnection = z.infer<typeof WholesalerRetailerConnectionSchema>;

export const WholesalerConnectionListsSchema = z.object({
  connected: z.array(WholesalerRetailerConnectionSchema),
  pending: z.array(WholesalerRetailerConnectionSchema),
  outgoing: z.array(WholesalerRetailerConnectionSchema),
  declined: z.array(WholesalerRetailerConnectionSchema),
});

export type WholesalerConnectionLists = z.infer<typeof WholesalerConnectionListsSchema>;

export const ConnectionVisibilitySchema = z.object({
  visibilityMode: z.enum(VISIBILITY_MODES),
});

export type ConnectionVisibilityRequest = z.infer<typeof ConnectionVisibilitySchema>;

export const QuoteRequestSchema = z.object({
  id: uuid,
  orderId: uuid,
  retailerName: z.string(),
  productName: z.string(),
  quantity: z.number().int().positive(),
  requestedAt: z.string().datetime(),
});

export type QuoteRequest = z.infer<typeof QuoteRequestSchema>;

const optionalListingText = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal(''));

export const WholesalerListingProfileSchema = z.object({
  id: uuid,
  username: z.string().nullable(),
  businessName: z.string(),
  city: z.string().nullable(),
  phone: z.string().nullable(),
  whatsappNumber: z.string().nullable(),
  listingProfileNotes: z.string().nullable(),
  logoUrl: z.string().nullable(),
});

export type WholesalerListingProfile = z.infer<typeof WholesalerListingProfileSchema>;

export const UpdateWholesalerListingProfileSchema = z.object({
  businessName: z.string().trim().min(1, 'Enter the business name.').max(160),
  city: z.string().trim().min(1, 'Enter the city.').max(80),
  phone: z.string().trim().min(1, 'Enter a phone number.').max(30),
  whatsappNumber: optionalListingText(30),
  listingProfileNotes: optionalListingText(1000),
});

export type UpdateWholesalerListingProfileRequest = z.infer<
  typeof UpdateWholesalerListingProfileSchema
>;

export const WholesalerOrderActivitySchema = z.object({
  from: z.string(),
  to: z.string(),
  counts: z.object({
    received: z.number().int().nonnegative(),
    confirmed: z.number().int().nonnegative(),
    dispatched: z.number().int().nonnegative(),
    delivered: z.number().int().nonnegative(),
  }),
  orders: z.array(
    z.object({
      id: uuid,
      reference: z.string(),
      retailerName: z.string(),
      itemsSummary: z.string(),
      status: z.enum(ORDER_STATUSES),
      submittedAt: z.string().datetime(),
      confirmedAt: z.string().datetime().nullable(),
      dispatchedAt: z.string().datetime().nullable(),
      deliveredAt: z.string().datetime().nullable(),
    }),
  ),
  months: z.array(z.string()),
  byRetailer: z.array(
    z.object({
      retailerName: z.string(),
      counts: z.array(z.number().int().nonnegative()),
    }),
  ),
  responseTime: z.object({
    averageMinutes: z.number().int().nonnegative().nullable(),
    sampleSize: z.number().int().nonnegative(),
  }),
});

export type WholesalerOrderActivity = z.infer<typeof WholesalerOrderActivitySchema>;

export const WholesalerCatalogActivitySchema = z.object({
  from: z.string(),
  to: z.string(),
  products: z.array(
    z.object({
      productName: z.string(),
      orderLines: z.number().int().nonnegative(),
    }),
  ),
});

export type WholesalerCatalogActivity = z.infer<typeof WholesalerCatalogActivitySchema>;

export const CreateWholesalerOrderSchema = z
  .object({
    retailerOrgId: uuid,
    settlement: z.enum(['CASH', 'CREDIT']),
    notes: z.string().trim().max(2_000).optional(),
    items: z
      .array(
        z.object({
          catalogProductId: uuid,
          quantity: z.number().int().positive().max(10_000),
        }),
      )
      .min(1)
      .max(50),
  })
  .refine(
    (input) =>
      new Set(input.items.map((item) => item.catalogProductId)).size === input.items.length,
    { message: 'Each product can only be added once', path: ['items'] },
  );

export type CreateWholesalerOrderRequest = z.infer<typeof CreateWholesalerOrderSchema>;

export const WholesalerLedgerRowSchema = z.object({
  id: uuid,
  source: z.enum(['CONNECTED', 'MANUAL']),
  retailerOrgId: uuid.nullable(),
  accountId: uuid.nullable(),
  retailerName: z.string(),
  city: z.string().nullable(),
  phone: z.string().nullable(),
  paymentDays: z.number().int().positive(),
  cashReceived: money,
  creditOutstanding: money,
  openCreditOrders: z.number().int().nonnegative(),
  current: money,
  days31to60: money,
  days61to90: money,
  days90plus: money,
  status: z.enum(['CURRENT', 'DAYS_31_60', 'OVERDUE']),
});

export const WholesalerLedgerSchema = z.object({
  cashReceived: money,
  creditOutstanding: money,
  retailersWithDues: z.number().int().nonnegative(),
  overdue30Plus: z.number().int().nonnegative(),
  overdue60Plus: z.number().int().nonnegative(),
  rows: z.array(WholesalerLedgerRowSchema),
});

export type WholesalerLedger = z.infer<typeof WholesalerLedgerSchema>;
export type WholesalerLedgerRow = z.infer<typeof WholesalerLedgerRowSchema>;

const optionalBookText = (max: number) => z.string().trim().max(max).optional().or(z.literal(''));

export const CreateWholesalerBookAccountSchema = z.object({
  name: z.string().trim().min(1, 'Enter the retailer name.').max(160),
  phone: optionalBookText(30),
  city: optionalBookText(80),
  paymentDays: z.coerce.number().int().min(1).max(365).default(30),
  openingBalance: money.default('0.00'),
  notes: optionalBookText(500),
});

export type CreateWholesalerBookAccountRequest = z.infer<typeof CreateWholesalerBookAccountSchema>;

export const AddWholesalerBookChargeSchema = z.object({
  amount: money.refine((value) => Number(value) > 0, 'Enter an amount greater than zero'),
  note: z.string().trim().max(500).optional(),
});

export type AddWholesalerBookChargeRequest = z.infer<typeof AddWholesalerBookChargeSchema>;

export const ReceiveRetailerCreditSchema = z
  .object({
    retailerOrgId: uuid.optional(),
    accountId: uuid.optional(),
    amount: money.refine((value) => Number(value) > 0, 'Enter an amount greater than zero'),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((value) => Boolean(value.retailerOrgId) !== Boolean(value.accountId), {
    message: 'Choose one retailer',
  });

export type ReceiveRetailerCreditRequest = z.infer<typeof ReceiveRetailerCreditSchema>;
