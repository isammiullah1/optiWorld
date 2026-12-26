'use client';

import {
  HandOverPendingOrderResultSchema,
  PendingOrderListSchema,
  type HandOverPendingOrderRequest,
  type HandOverPendingOrderResult,
  type PendingOrderList,
} from '@optiworld/shared';
import { z } from 'zod';

import { shopApiPath } from '@/lib/shop-scope';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const ListSchema = z.object({ success: z.literal(true), data: PendingOrderListSchema });
const HandOverSchema = z.object({
  success: z.literal(true),
  data: HandOverPendingOrderResultSchema,
});

export async function loadPendingOrders(accessToken: string): Promise<PendingOrderList> {
  const response = await fetch(`${API_BASE}${shopApiPath('/api/v1/retailer/pending-orders')}`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = ListSchema.safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new Error(readMessage(payload));
  }
  return parsed.data.data;
}

export async function handOverPendingOrder(
  accessToken: string,
  invoiceId: string,
  input: HandOverPendingOrderRequest,
): Promise<HandOverPendingOrderResult> {
  const response = await fetch(
    `${API_BASE}${shopApiPath(`/api/v1/retailer/pending-orders/${invoiceId}/hand-over`)}`,
    {
      method: 'POST',
      headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  const payload: unknown = await response.json().catch(() => null);
  const parsed = HandOverSchema.safeParse(payload);
  if (!response.ok || !parsed.success) {
    throw new Error(readMessage(payload));
  }
  return parsed.data.data;
}

function readMessage(payload: unknown): string {
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const error = payload.error;
    if (
      error &&
      typeof error === 'object' &&
      'message' in error &&
      typeof error.message === 'string'
    ) {
      return error.message;
    }
  }
  return 'The request could not be completed';
}
