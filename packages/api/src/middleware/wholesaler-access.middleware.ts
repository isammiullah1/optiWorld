import type { NextFunction, Request, Response } from 'express';
import type { WholesalerFeature } from '@optiworld/shared';

import { AppError } from '../lib/errors.js';
import {
  assertWholesalerAnyFeature,
  assertWholesalerFeature,
} from '../services/wholesaler-account.service.js';

export function requireWholesalerFeature(feature: WholesalerFeature) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Sign in is required'));
      return;
    }
    void assertWholesalerFeature(req.auth, feature)
      .then(() => next())
      .catch(next);
  };
}

export function requireWholesalerAnyFeature(features: readonly WholesalerFeature[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Sign in is required'));
      return;
    }
    void assertWholesalerAnyFeature(req.auth, features)
      .then(() => next())
      .catch(next);
  };
}
