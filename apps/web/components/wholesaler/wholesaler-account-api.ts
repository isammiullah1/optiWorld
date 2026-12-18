'use client';

import {
  WholesalerAccessSchema,
  WholesalerStaffMemberSchema,
  type CreateWholesalerStaffRequest,
  type UpdateWholesalerStaffRequest,
  type WholesalerAccess,
  type WholesalerStaffMember,
} from '@optiworld/shared';
import { z } from 'zod';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const AccessResponseSchema = z.object({ success: z.literal(true), data: WholesalerAccessSchema });
const StaffListSchema = z.object({
  success: z.literal(true),
  data: z.array(WholesalerStaffMemberSchema),
});
const StaffResponseSchema = z.object({
  success: z.literal(true),
  data: WholesalerStaffMemberSchema,
});

export async function loadWholesalerAccess(token: string): Promise<WholesalerAccess> {
  return (await send(token, '/api/v1/wholesaler/account', 'GET', undefined, AccessResponseSchema))
    .data;
}

export async function loadWholesalerStaff(token: string): Promise<WholesalerStaffMember[]> {
  return (await send(token, '/api/v1/wholesaler/staff', 'GET', undefined, StaffListSchema)).data;
}

export async function createWholesalerStaffAccount(
  token: string,
  input: CreateWholesalerStaffRequest,
): Promise<WholesalerStaffMember> {
  return (await send(token, '/api/v1/wholesaler/staff', 'POST', input, StaffResponseSchema)).data;
}

export async function saveWholesalerStaffAccount(
  token: string,
  userId: string,
  input: UpdateWholesalerStaffRequest,
): Promise<WholesalerStaffMember> {
  return (
    await send(token, `/api/v1/wholesaler/staff/${userId}`, 'PATCH', input, StaffResponseSchema)
  ).data;
}

export async function deleteWholesalerStaffAccount(token: string, userId: string): Promise<void> {
  await send(
    token,
    `/api/v1/wholesaler/staff/${userId}`,
    'DELETE',
    undefined,
    z.object({ success: z.literal(true) }),
  );
}

async function send<T>(
  token: string,
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body: unknown,
  schema: z.ZodType<T>,
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = schema.safeParse(payload);
  if (!response.ok || !parsed.success) {
    const message = z.object({ error: z.object({ message: z.string() }) }).safeParse(payload);
    throw new Error(
      message.success ? message.data.error.message : 'The account could not be saved',
    );
  }
  return parsed.data;
}
