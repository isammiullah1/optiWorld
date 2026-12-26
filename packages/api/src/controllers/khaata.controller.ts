import type { Request, Response } from 'express';
import { z } from 'zod';

import {
  KhaataListQuerySchema,
  KhaataUnopenedQuerySchema,
  OpenKhaataSchema,
  RecordKhaataDueSchema,
  RecordKhaataPaymentSchema,
  SendRemindersSchema,
} from '@optiworld/shared';

import { asyncHandler } from '../lib/async-handler.js';
import { AppError } from '../lib/errors.js';
import {
  exportKhaataPdf,
  exportKhaataWorkbook,
  getKhaataStatement,
  listKhaata,
  listUnopenedKhaataCustomers,
  openKhaata,
  recordKhaataDue,
  recordKhaataPayment,
  sendKhaataReminders,
} from '../services/khaata.service.js';

const CustomerParamsSchema = z.object({ customerId: z.string().uuid() });

export function createKhaataController() {
  return {
    list: asyncHandler(async (req: Request, res: Response) => {
      const query = KhaataListQuerySchema.parse(req.query);
      const data = await listKhaata(requireSession(req), query);
      res.status(200).json({ success: true, data });
    }),
    unopened: asyncHandler(async (req: Request, res: Response) => {
      const query = KhaataUnopenedQuerySchema.parse(req.query);
      const data = await listUnopenedKhaataCustomers(requireSession(req), query);
      res.status(200).json({ success: true, data });
    }),
    open: asyncHandler(async (req: Request, res: Response) => {
      const input = OpenKhaataSchema.parse(req.body);
      const data = await openKhaata(requireSession(req), input);
      res.status(201).json({ success: true, data });
    }),
    statement: asyncHandler(async (req: Request, res: Response) => {
      const params = CustomerParamsSchema.parse(req.params);
      const data = await getKhaataStatement(requireSession(req), params.customerId);
      res.status(200).json({ success: true, data });
    }),
    due: asyncHandler(async (req: Request, res: Response) => {
      const params = CustomerParamsSchema.parse(req.params);
      const input = RecordKhaataDueSchema.parse(req.body);
      const data = await recordKhaataDue(requireSession(req), params.customerId, input);
      res.status(201).json({ success: true, data });
    }),
    payment: asyncHandler(async (req: Request, res: Response) => {
      const params = CustomerParamsSchema.parse(req.params);
      const input = RecordKhaataPaymentSchema.parse(req.body);
      const data = await recordKhaataPayment(requireSession(req), params.customerId, input);
      res.status(201).json({ success: true, data });
    }),
    exportWorkbook: asyncHandler(async (req: Request, res: Response) => {
      const query = KhaataListQuerySchema.parse(req.query);
      const file = await exportKhaataWorkbook(requireSession(req), query);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', 'attachment; filename="khaata.xlsx"');
      res.status(200).send(file);
    }),
    exportPdf: asyncHandler(async (req: Request, res: Response) => {
      const query = KhaataListQuerySchema.parse(req.query);
      const file = await exportKhaataPdf(requireSession(req), query);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="khaata.pdf"');
      res.status(200).send(file);
    }),
    reminders: asyncHandler(async (req: Request, res: Response) => {
      const input = SendRemindersSchema.parse(req.body ?? {});
      const data = await sendKhaataReminders(requireSession(req), input.customerIds, input.note);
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
