import { z } from 'zod';

import { CUSTOMER_GENDERS } from '../enums/index.js';
import { isShopPhone, shopPhoneMessage } from '../phone/shop-phone.js';

const money = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
const signedMoney = z.string().regex(/^-?\d{1,10}(\.\d{1,2})?$/);
const uuid = z.string().uuid();

export const KHAATA_CUSTOMER_NAME_MAX = 35;
export const KHAATA_REFERRED_BY_MAX = 120;
export const KHAATA_OPENING_DIGITS_MAX = 10;

export const KHAATA_FILTERS = ['ALL', 'DUE', 'SETTLED'] as const;
export const KHAATA_OPENING_KINDS = ['UDHAAR', 'PAYMENT_RECEIVED'] as const;
export type KhaataOpeningKind = (typeof KHAATA_OPENING_KINDS)[number];

export function keepKhaataOpeningDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, KHAATA_OPENING_DIGITS_MAX);
}

export function khaataOpeningAsMoney(value: string): string | null {
  if (!/^\d{1,10}$/.test(value)) {
    return null;
  }
  return `${Number(value)}.00`;
}

export function khaataOpeningNeedsKind(opening: string): boolean {
  return /^\d{1,10}$/.test(opening) && Number(opening) > 0;
}

export const KHAATA_ENTRY_KINDS = [
  'OPENING',
  'CREDIT_SALE',
  'MANUAL_DUE',
  'PAYMENT',
  'SALE_REVERSAL',
] as const;
export const KHAATA_STATUSES = ['DUE', 'SETTLED'] as const;

const khaataPhone = z
  .string()
  .trim()
  .min(1, 'Enter a phone number.')
  .max(30, 'Phone must be 30 characters or fewer.')
  .superRefine((value, ctx) => {
    if (!isShopPhone(value)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: shopPhoneMessage(value) });
    }
  });

const optionalOpening = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : '0.00'))
  .refine((value) => /^\d{1,10}(\.\d{1,2})?$/.test(value), {
    message: 'Enter the opening balance as an amount.',
  });

export const KhaataListQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  filter: z.enum(KHAATA_FILTERS).optional().default('ALL'),
});

export type KhaataListQuery = z.infer<typeof KhaataListQuerySchema>;

export const OpenKhaataSchema = z
  .object({
    customerId: uuid.optional(),
    name: z
      .string()
      .trim()
      .min(1, 'Enter the customer name.')
      .max(KHAATA_CUSTOMER_NAME_MAX, 'Name must be 35 characters or fewer.')
      .optional(),
    phone: khaataPhone.optional(),
    gender: z.enum(CUSTOMER_GENDERS).optional(),
    referredBy: z
      .string()
      .trim()
      .max(KHAATA_REFERRED_BY_MAX, 'Shop / reference must be 120 characters or fewer.')
      .optional()
      .transform((value) => (value ? value : undefined)),
    openingBalance: optionalOpening,
    openingBalanceKind: z.enum(KHAATA_OPENING_KINDS).optional(),
  })
  .superRefine((value, ctx) => {
    if (Number(value.openingBalance) > 0 && !value.openingBalanceKind) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Choose whether this opening balance is udhaar or payment received.',
        path: ['openingBalanceKind'],
      });
    }
    if (value.customerId) {
      return;
    }
    if (!value.name) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter the customer name.',
        path: ['name'],
      });
    }
    if (!value.phone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a phone number.',
        path: ['phone'],
      });
    }
    if (!value.gender) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Choose the customer gender.',
        path: ['gender'],
      });
    }
  });

export type OpenKhaataRequest = z.infer<typeof OpenKhaataSchema>;

export const RecordKhaataDueSchema = z.object({
  amount: money.refine((value) => Number(value) > 0, 'Enter the udhaar amount.'),
  note: z.string().trim().min(1, 'Enter a note for this udhaar.').max(500),
  recordedAt: z.string().datetime().optional(),
});

export type RecordKhaataDueRequest = z.infer<typeof RecordKhaataDueSchema>;

export const RecordKhaataPaymentSchema = z.object({
  amount: money.refine((value) => Number(value) > 0, 'Enter a payment amount.'),
  recordedAt: z.string().datetime().optional(),
  method: z.enum(['CASH', 'BANK_TRANSFER', 'OTHER']).optional().default('CASH'),
  notes: z.string().trim().max(500).optional(),
});

export type RecordKhaataPaymentRequest = z.infer<typeof RecordKhaataPaymentSchema>;

export const KhaataUnopenedQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
});

export type KhaataUnopenedQuery = z.infer<typeof KhaataUnopenedQuerySchema>;

export const KhaataRowSchema = z.object({
  customerId: uuid,
  customerName: z.string(),
  phone: z.string().nullable(),
  balance: signedMoney,
  pendingDays: z.number().int().nonnegative(),
  status: z.enum(KHAATA_STATUSES),
  lastEntryAt: z.string().datetime().nullable(),
  lastEntryDetail: z.string().nullable(),
  preview: z.string(),
  remindersSentAt: z.array(z.string().datetime()),
});

export type KhaataRow = z.infer<typeof KhaataRowSchema>;

export const KhaataSummarySchema = z.object({
  totalOutstanding: money,
  customersWithDues: z.number().int(),
  overdue30Plus: z.number().int(),
  overdue60Plus: z.number().int(),
  rows: z.array(KhaataRowSchema),
});

export type KhaataSummary = z.infer<typeof KhaataSummarySchema>;

export const KhaataStatementLineSchema = z.object({
  id: uuid,
  recordedAt: z.string().datetime(),
  detail: z.string(),
  note: z.string().nullable(),
  given: money,
  received: money,
  balance: signedMoney,
  kind: z.enum(KHAATA_ENTRY_KINDS),
});

export type KhaataStatementLine = z.infer<typeof KhaataStatementLineSchema>;

export const KhaataStatementSchema = z.object({
  customerId: uuid,
  customerName: z.string(),
  phone: z.string().nullable(),
  balance: signedMoney,
  pendingDays: z.number().int().nonnegative(),
  status: z.enum(KHAATA_STATUSES),
  openedAt: z.string().datetime(),
  lines: z.array(KhaataStatementLineSchema),
});

export type KhaataStatement = z.infer<typeof KhaataStatementSchema>;

export const KhaataUnopenedCustomerSchema = z.object({
  id: uuid,
  name: z.string(),
  phone: z.string().nullable(),
  gender: z.enum(CUSTOMER_GENDERS).nullable(),
  referredBy: z.string().nullable(),
});

export type KhaataUnopenedCustomer = z.infer<typeof KhaataUnopenedCustomerSchema>;

export const RecordKhaataPaymentResultSchema = z.object({
  balance: signedMoney,
  paymentIds: z.array(uuid),
});

export type RecordKhaataPaymentResult = z.infer<typeof RecordKhaataPaymentResultSchema>;
