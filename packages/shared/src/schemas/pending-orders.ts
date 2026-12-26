import { z } from 'zod';

const money = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
const uuid = z.string().uuid();

export const PENDING_ORDER_HOLDS = ['SHOP', 'LAB', 'DELIVERY'] as const;

export type PendingOrderHold = (typeof PENDING_ORDER_HOLDS)[number];

export const PendingOrderRowSchema = z.object({
  id: uuid,
  invoiceNumber: z.number().int().positive(),
  customerName: z.string(),
  issuedAt: z.string().datetime(),
  total: money,
  amountPaid: money,
  outstanding: money,
  paymentType: z.enum(['CASH', 'CREDIT']),
  hold: z.enum(PENDING_ORDER_HOLDS),
  holdLabel: z.string(),
  canHandOver: z.boolean(),
  blockedReason: z.string().nullable(),
});

export type PendingOrderRow = z.infer<typeof PendingOrderRowSchema>;

export const PendingOrderListSchema = z.object({
  orders: z.array(PendingOrderRowSchema),
  total: z.number().int().nonnegative(),
  creditDue: money,
});

export type PendingOrderList = z.infer<typeof PendingOrderListSchema>;

export const HandOverPendingOrderSchema = z.object({
  amountReceived: money.optional(),
});

export type HandOverPendingOrderRequest = z.infer<typeof HandOverPendingOrderSchema>;

export const HandOverPendingOrderResultSchema = z.object({
  id: uuid,
  handedOverAt: z.string().datetime(),
  outstanding: money,
});

export type HandOverPendingOrderResult = z.infer<typeof HandOverPendingOrderResultSchema>;

export function billHoldsHandover(input: {
  handoverPending?: boolean;
  sendPrescriptionToLab?: boolean;
  assignAllToLab?: boolean;
  deliveryAddress?: string;
  items?: ReadonlyArray<{
    prescription?: { labOrgId?: string } | null;
    prescriptions?: ReadonlyArray<{ labOrgId?: string } | null> | null;
  }>;
}): boolean {
  if (input.handoverPending === true) {
    return true;
  }
  if (input.sendPrescriptionToLab === true || input.assignAllToLab === true) {
    return true;
  }
  if ((input.deliveryAddress?.trim() ?? '').length > 0) {
    return true;
  }
  return (input.items ?? []).some((item) => {
    if (item.prescription?.labOrgId) {
      return true;
    }
    return (item.prescriptions ?? []).some((reading) => Boolean(reading?.labOrgId));
  });
}
