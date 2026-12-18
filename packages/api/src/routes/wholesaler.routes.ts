import { Router } from 'express';

import { createWholesalerAccountController } from '../controllers/wholesaler-account.controller.js';
import { createWholesalerController } from '../controllers/wholesaler.controller.js';
import { requireActiveOrg } from '../middleware/require-active-org.middleware.js';
import { requireAuth } from '../middleware/require-auth.middleware.js';
import { requireOrgType } from '../middleware/require-org-type.middleware.js';
import { requireRole } from '../middleware/require-role.middleware.js';
import {
  requireWholesalerAnyFeature,
  requireWholesalerFeature,
} from '../middleware/wholesaler-access.middleware.js';

const chain = [
  requireAuth,
  requireActiveOrg,
  requireOrgType('WHOLESALER'),
  requireRole('ADMIN', 'ORDER_HANDLER'),
] as const;

export function createWholesalerRouter(): Router {
  const router = Router();
  const controller = createWholesalerController();
  const account = createWholesalerAccountController();
  const admin = [...chain, requireRole('ADMIN')] as const;
  const orders = requireWholesalerFeature('orders');
  const ledger = requireWholesalerFeature('ledger');
  const retailers = requireWholesalerFeature('retailers');
  const priceControl = requireWholesalerFeature('priceControl');
  const catalog = requireWholesalerFeature('catalog');
  const reports = requireWholesalerFeature('reports');
  const connectionRead = requireWholesalerAnyFeature(['orders', 'retailers', 'priceControl']);

  router.get('/account', ...chain, account.access);
  router.get('/staff', ...admin, account.staff);
  router.post('/staff', ...admin, account.createStaff);
  router.patch('/staff/:userId', ...admin, account.updateStaff);
  router.delete('/staff/:userId', ...admin, account.deleteStaff);
  router.get('/profile', ...chain, controller.profile);
  router.patch('/profile', ...chain, controller.updateProfile);
  router.post('/shop-logo', ...admin, controller.uploadShopLogo);
  router.delete('/shop-logo', ...admin, controller.removeShopLogo);
  router.get('/reports/order-activity/export', ...chain, reports, controller.exportOrderHistory);
  router.get('/reports/order-activity', ...chain, reports, controller.orderActivity);
  router.get('/reports/catalog-activity', ...chain, reports, controller.catalogActivity);
  router.get('/shell', ...chain, controller.shell);
  router.get('/dashboard', ...chain, controller.dashboard);
  router.get('/orders', ...chain, orders, controller.orders);
  router.post('/orders', ...chain, orders, controller.createOrder);
  router.get('/ledger', ...chain, ledger, controller.ledger);
  router.post('/ledger/accounts', ...chain, ledger, controller.createBookAccount);
  router.post('/ledger/accounts/:accountId/charges', ...chain, ledger, controller.addBookCharge);
  router.post('/ledger/payments', ...chain, ledger, controller.receiveCredit);
  router.get('/retailers/search', ...chain, retailers, controller.searchRetailers);
  router.post('/retailers/connect', ...chain, retailers, controller.connectRetailer);
  router.get('/connections', ...chain, connectionRead, controller.connections);
  router.get('/quote-requests', ...chain, priceControl, controller.quoteRequests);
  router.patch(
    '/connections/:connectionId/approve',
    ...chain,
    retailers,
    controller.approveConnection,
  );
  router.patch(
    '/connections/:connectionId/decline',
    ...chain,
    retailers,
    controller.declineConnection,
  );
  router.patch(
    '/connections/:connectionId/cancel',
    ...chain,
    retailers,
    controller.cancelConnection,
  );
  router.patch(
    '/connections/:connectionId/visibility',
    ...chain,
    priceControl,
    controller.updateVisibility,
  );
  router.get('/catalog/categories', ...chain, catalog, controller.categories);
  router.post('/catalog/categories', ...chain, catalog, controller.createCategory);
  router.patch('/catalog/availability', ...chain, catalog, controller.setAvailability);
  router.get('/catalog', ...chain, catalog, controller.listCatalog);
  router.post('/catalog', ...chain, catalog, controller.createProduct);
  router.patch('/catalog/:productId', ...chain, catalog, controller.updateProduct);
  router.delete('/catalog/:productId', ...chain, catalog, controller.deleteProduct);

  return router;
}
