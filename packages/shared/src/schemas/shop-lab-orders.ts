import { z } from 'zod';

const money = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
const uuid = z.string().uuid();

export const SHOP_LAB_ORDER_STATUSES = ['IN_LAB', 'RECEIVED', 'DELIVERED'] as const;

export type ShopLabOrderStatus = (typeof SHOP_LAB_ORDER_STATUSES)[number];

export const ShopLabOrderSummarySchema = z.object({
  creditDue: money,
  inLab: z.number().int().nonnegative(),
  received: z.number().int().nonnegative(),
  deliveredToday: z.number().int().nonnegative(),
});

export const ShopLabServiceSchema = z.object({
  id: uuid,
  name: z.string(),
  price: money,
  isActive: z.boolean(),
});

export type ShopLabService = z.infer<typeof ShopLabServiceSchema>;

export const ShopLabOrderRowSchema = z.object({
  id: uuid,
  invoiceId: uuid,
  invoiceNumber: z.number().int(),
  customerName: z.string(),
  status: z.enum(SHOP_LAB_ORDER_STATUSES),
  sentAt: z.string().datetime(),
  total: money,
  outstanding: money,
  paymentType: z.enum(['CASH', 'CREDIT']),
  services: z.array(z.string()),
  labExpense: money,
});

export const ShopLabOrderListSchema = z.object({
  summary: ShopLabOrderSummarySchema,
  orders: z.array(ShopLabOrderRowSchema),
});

export type ShopLabOrderList = z.infer<typeof ShopLabOrderListSchema>;

export const ShopLabOrderEventSchema = z.object({
  status: z.enum(SHOP_LAB_ORDER_STATUSES),
  note: z.string(),
  changedAt: z.string().datetime(),
});

export const ShopLabOrderItemSchema = z.object({
  id: uuid,
  productName: z.string(),
  quantity: z.number().int(),
  lineTotal: money,
  prescriptions: z.array(z.string()),
});

export const ShopLabOrderDetailSchema = ShopLabOrderRowSchema.extend({
  receivedAt: z.string().datetime().nullable(),
  deliveredAt: z.string().datetime().nullable(),
  issuedAt: z.string().datetime(),
  paid: money,
  timeline: z.array(ShopLabOrderEventSchema),
  items: z.array(ShopLabOrderItemSchema),
});

export type ShopLabOrderDetail = z.infer<typeof ShopLabOrderDetailSchema>;

export const UpdateShopLabOrderSchema = z.object({
  status: z.enum(['RECEIVED', 'DELIVERED']),
  amountReceived: money.optional(),
});

export type UpdateShopLabOrderRequest = z.infer<typeof UpdateShopLabOrderSchema>;
