import type { Request, Response } from 'express';
import type { AuthSessionUser } from '@optiworld/shared';
import { CreateWholesalerStaffSchema, UpdateWholesalerStaffSchema } from '@optiworld/shared';
import { z } from 'zod';

import { asyncHandler } from '../lib/async-handler.js';
import { AppError } from '../lib/errors.js';
import {
  createWholesalerStaff,
  deleteWholesalerStaff,
  getWholesalerAccess,
  listWholesalerStaff,
  updateWholesalerStaff,
} from '../services/wholesaler-account.service.js';

const UserIdSchema = z.object({ userId: z.string().uuid() });

export function createWholesalerAccountController() {
  return {
    access: asyncHandler(async (req: Request, res: Response) => {
      const data = await getWholesalerAccess(session(req));
      res.status(200).json({ success: true, data });
    }),
    staff: asyncHandler(async (req: Request, res: Response) => {
      const data = await listWholesalerStaff(session(req));
      res.status(200).json({ success: true, data });
    }),
    createStaff: asyncHandler(async (req: Request, res: Response) => {
      const input = CreateWholesalerStaffSchema.parse(req.body);
      const data = await createWholesalerStaff(session(req), input);
      res.status(201).json({ success: true, data });
    }),
    updateStaff: asyncHandler(async (req: Request, res: Response) => {
      const params = UserIdSchema.parse(req.params);
      const input = UpdateWholesalerStaffSchema.parse(req.body);
      const data = await updateWholesalerStaff(session(req), params.userId, input);
      res.status(200).json({ success: true, data });
    }),
    deleteStaff: asyncHandler(async (req: Request, res: Response) => {
      const params = UserIdSchema.parse(req.params);
      const data = await deleteWholesalerStaff(session(req), params.userId);
      res.status(200).json({ success: true, data });
    }),
  };
}

function session(req: Request): AuthSessionUser {
  if (!req.auth) {
    throw new AppError(401, 'UNAUTHORIZED', 'Sign in is required');
  }
  return req.auth;
}
