import type { Request, Response } from 'express';
import { HandOverPendingOrderSchema } from '@optiworld/shared';
import { z } from 'zod';

import { asyncHandler } from '../lib/async-handler.js';
import { AppError } from '../lib/errors.js';
import { handOverPendingOrder, listPendingOrders } from '../services/pending-orders.service.js';

const InvoiceIdSchema = z.object({ invoiceId: z.string().uuid() });

export function createPendingOrdersController() {
  return {
    list: asyncHandler(async (req: Request, res: Response) => {
      const data = await listPendingOrders(requireSession(req));
      res.status(200).json({ success: true, data });
    }),
    handOver: asyncHandler(async (req: Request, res: Response) => {
      const params = InvoiceIdSchema.parse(req.params);
      const input = HandOverPendingOrderSchema.parse(req.body ?? {});
      const data = await handOverPendingOrder(requireSession(req), params.invoiceId, input);
      res.status(200).json({ success: true, data });
    }),
  };
}

function requireSession(req: Request) {
  if (!req.auth) {
    throw new AppError(401, 'UNAUTHORIZED', 'Sign in is required');
  }
  return req.auth;
}
