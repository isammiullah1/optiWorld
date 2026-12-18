import { Router } from 'express';

import { createAlertsController } from '../controllers/alerts.controller.js';
import { requireActiveOrg } from '../middleware/require-active-org.middleware.js';
import { requireAuth } from '../middleware/require-auth.middleware.js';
import { requireWholesalerFeature } from '../middleware/wholesaler-access.middleware.js';

export function createAlertsRouter(): Router {
  const router = Router();
  const alerts = createAlertsController();
  const chain = [requireAuth, requireActiveOrg] as const;
  const notices = requireWholesalerFeature('notifications');
  router.get('/', ...chain, notices, alerts.list);
  router.patch('/read-all', ...chain, notices, alerts.readAll);
  router.patch('/:id/read', ...chain, notices, alerts.readOne);
  return router;
}
