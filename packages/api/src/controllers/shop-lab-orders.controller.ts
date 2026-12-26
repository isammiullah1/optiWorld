import type { Request, Response } from 'express';

import {
  SaveLabServiceSchema,
  UpdateShopLabOrderNotesSchema,
  UpdateShopLabOrderSchema,
} from '@optiworld/shared';

import { asyncHandler } from '../lib/async-handler.js';
import { AppError } from '../lib/errors.js';
import {
  getShopLabOrder,
  listShopLabOrders,
  listShopLabServices,
  saveShopLabService,
  updateShopLabOrder,
  updateShopLabOrderNotes,
} from '../services/shop-lab-orders.service.js';

export function createShopLabOrdersController() {
  return {
    list: asyncHandler(async (req: Request, res: Response) => {
      const data = await listShopLabOrders(requireSession(req));
      res.status(200).json({ success: true, data });
    }),
    services: asyncHandler(async (req: Request, res: Response) => {
      const data = await listShopLabServices(requireSession(req));
      res.status(200).json({ success: true, data });
    }),
    saveService: asyncHandler(async (req: Request, res: Response) => {
      const input = SaveLabServiceSchema.parse(req.body ?? {});
      const serviceId = req.params.serviceId === undefined ? null : readParam(req.params.serviceId);
      const data = await saveShopLabService(requireSession(req), serviceId, input);
      res.status(serviceId ? 200 : 201).json({ success: true, data });
    }),
    detail: asyncHandler(async (req: Request, res: Response) => {
      const data = await getShopLabOrder(requireSession(req), readParam(req.params.orderId));
      res.status(200).json({ success: true, data });
    }),
    update: asyncHandler(async (req: Request, res: Response) => {
      const input = UpdateShopLabOrderSchema.parse(req.body ?? {});
      const data = await updateShopLabOrder(
        requireSession(req),
        readParam(req.params.orderId),
        input,
      );
      res.status(200).json({ success: true, data });
    }),
    notes: asyncHandler(async (req: Request, res: Response) => {
      const input = UpdateShopLabOrderNotesSchema.parse(req.body ?? {});
      const data = await updateShopLabOrderNotes(
        requireSession(req),
        readParam(req.params.orderId),
        input.notes,
      );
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

function readParam(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Order id is required');
  }
  return raw;
}
