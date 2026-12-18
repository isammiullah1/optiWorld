import { z } from 'zod';

export const WHOLESALER_FEATURES = [
  'orders',
  'notifications',
  'billing',
  'sales',
  'ledger',
  'inventory',
  'customers',
  'billPad',
  'catalog',
  'retailers',
  'priceControl',
  'reports',
] as const;

export type WholesalerFeature = (typeof WHOLESALER_FEATURES)[number];

export const WHOLESALER_FEATURE_LABELS: Record<WholesalerFeature, string> = {
  orders: 'Orders',
  notifications: 'Notifications',
  billing: 'POS billing',
  sales: 'Sales',
  ledger: 'Ledger',
  inventory: 'Inventory',
  customers: 'Customers',
  billPad: 'Bill pad',
  catalog: 'Catalog',
  retailers: 'Retailers',
  priceControl: 'Price control',
  reports: 'Reports',
};

const uuid = z.string().uuid();
const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(''));

export const WholesalerAccessSchema = z.object({
  account: z.object({
    id: uuid,
    name: z.string(),
    email: z.string().email(),
    phone: z.string().nullable(),
    role: z.enum(['ADMIN', 'ORDER_HANDLER']),
  }),
  features: z.array(z.enum(WHOLESALER_FEATURES)),
});

export type WholesalerAccess = z.infer<typeof WholesalerAccessSchema>;

export const WholesalerStaffMemberSchema = z.object({
  id: uuid,
  name: z.string(),
  email: z.string().email(),
  phone: z.string().nullable(),
  role: z.enum(['ADMIN', 'ORDER_HANDLER']),
  isActive: z.boolean(),
  features: z.array(z.enum(WHOLESALER_FEATURES)),
});

export type WholesalerStaffMember = z.infer<typeof WholesalerStaffMemberSchema>;

export const CreateWholesalerStaffSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: optionalText(30),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  role: z.enum(['ADMIN', 'ORDER_HANDLER']),
  features: z.array(z.enum(WHOLESALER_FEATURES)).default([]),
});

export type CreateWholesalerStaffRequest = z.infer<typeof CreateWholesalerStaffSchema>;

export const UpdateWholesalerStaffSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120),
  phone: optionalText(30),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .optional()
    .or(z.literal('')),
  role: z.enum(['ADMIN', 'ORDER_HANDLER']),
  isActive: z.boolean(),
  features: z.array(z.enum(WHOLESALER_FEATURES)).default([]),
});

export type UpdateWholesalerStaffRequest = z.infer<typeof UpdateWholesalerStaffSchema>;

export function resolveWholesalerFeatures(role: string, raw: unknown): WholesalerFeature[] {
  if (role === 'ADMIN' || raw == null) {
    return [...WHOLESALER_FEATURES];
  }
  const parsed = z.array(z.enum(WHOLESALER_FEATURES)).safeParse(raw);
  if (!parsed.success) {
    return [...WHOLESALER_FEATURES];
  }
  return [...new Set(parsed.data)];
}
