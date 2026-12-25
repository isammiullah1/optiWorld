import { Router } from 'express';

import { createCustomersController } from '../controllers/customers.controller.js';
import { createInventoryController } from '../controllers/inventory.controller.js';
import { createPosBillingController } from '../controllers/pos-billing.controller.js';
import { createShopLabOrdersController } from '../controllers/shop-lab-orders.controller.js';
import { createReportsController } from '../controllers/reports.controller.js';
import { createRetailerDashboardController } from '../controllers/retailer-dashboard.controller.js';
import { requireActiveOrg } from '../middleware/require-active-org.middleware.js';
import { requireAuth } from '../middleware/require-auth.middleware.js';
import { requireOrgType } from '../middleware/require-org-type.middleware.js';
import { requireRole } from '../middleware/require-role.middleware.js';
import {
  requireWholesalerAnyFeature,
  requireWholesalerFeature,
} from '../middleware/wholesaler-access.middleware.js';

const shop = [
  requireAuth,
  requireActiveOrg,
  requireOrgType('WHOLESALER'),
  requireRole('ADMIN', 'ORDER_HANDLER'),
] as const;

const admin = [
  requireAuth,
  requireActiveOrg,
  requireOrgType('WHOLESALER'),
  requireRole('ADMIN'),
] as const;

export function createWholesalerCounterRouter(): Router {
  const router = Router();
  const pos = createPosBillingController();
  const shopLabs = createShopLabOrdersController();
  const customers = createCustomersController();
  const inventory = createInventoryController();
  const reports = createReportsController();
  const dashboard = createRetailerDashboardController();
  const inventoryFeature = requireWholesalerFeature('inventory');
  const customersFeature = requireWholesalerFeature('customers');
  const billing = requireWholesalerFeature('billing');
  const sales = requireWholesalerFeature('sales');
  const billPad = requireWholesalerAnyFeature(['billing', 'billPad']);

  router.get(
    '/inventory/search',
    ...shop,
    requireWholesalerAnyFeature(['billing', 'inventory']),
    pos.searchInventory,
  );
  router.get(
    '/customers/search',
    ...shop,
    requireWholesalerAnyFeature(['billing', 'customers']),
    pos.searchCustomers,
  );
  router.get('/inventory', ...shop, inventoryFeature, inventory.list);
  router.post('/inventory', ...shop, inventoryFeature, inventory.create);
  router.get('/settings', ...shop, billPad, inventory.settings);
  router.patch(
    '/settings',
    ...admin,
    requireWholesalerFeature('billPad'),
    inventory.updateSettings,
  );
  router.post('/bill-logo', ...admin, requireWholesalerFeature('billPad'), inventory.uploadLogo);
  router.delete('/bill-logo', ...admin, requireWholesalerFeature('billPad'), inventory.removeLogo);
  router.get('/inventory/:id/movements', ...admin, inventoryFeature, inventory.movements);
  router.post('/inventory/:id/adjust', ...shop, inventoryFeature, inventory.adjust);
  router.get('/inventory/:id', ...shop, inventoryFeature, inventory.detail);
  router.patch('/inventory/:id', ...shop, inventoryFeature, inventory.update);
  router.post('/inventory/:id/restore', ...shop, inventoryFeature, inventory.restore);
  router.delete('/inventory/:id', ...shop, inventoryFeature, inventory.remove);

  router.get('/customers', ...shop, customersFeature, customers.list);
  router.post('/customers', ...shop, customersFeature, customers.create);
  router.get('/customers/:id/prescriptions', ...shop, customersFeature, customers.prescriptions);
  router.post(
    '/customers/:id/prescriptions',
    ...shop,
    customersFeature,
    customers.createPrescription,
  );
  router.patch(
    '/customers/:id/prescriptions/:prescriptionId',
    ...shop,
    customersFeature,
    customers.updatePrescription,
  );
  router.get('/customers/:id/ledger', ...admin, customersFeature, customers.ledger);
  router.get('/customers/:id/credit-bills', ...admin, customersFeature, customers.creditBills);
  router.post('/customers/:id/payments', ...admin, customersFeature, customers.payment);
  router.get('/customers/:id', ...shop, customersFeature, customers.get);
  router.patch('/customers/:id', ...shop, customersFeature, customers.update);
  router.delete('/customers/:id', ...shop, customersFeature, customers.remove);

  router.get('/shop-lab-services', ...shop, billing, shopLabs.services);
  router.post('/shop-lab-services', ...shop, billing, shopLabs.saveService);
  router.patch('/shop-lab-services/:serviceId', ...shop, billing, shopLabs.saveService);
  router.get('/lab-orders', ...shop, billing, shopLabs.list);
  router.get('/lab-orders/:orderId', ...shop, billing, shopLabs.detail);
  router.post('/lab-orders/:orderId/status', ...shop, billing, shopLabs.update);
  router.patch('/lab-orders/:orderId/notes', ...shop, billing, shopLabs.notes);
  router.get('/invoices', ...shop, sales, dashboard.invoices);
  router.post('/invoices', ...shop, billing, pos.createInvoice);
  router.get('/invoices/:invoiceId/receipt', ...shop, billing, pos.receipt);
  router.post('/invoices/:invoiceId/clear-credit', ...admin, billing, pos.clearCredit);
  router.delete('/invoices/:invoiceId', ...admin, billing, pos.removeInvoice);
  router.post('/invoices/:invoiceId/cancel', ...admin, billing, pos.cancelInvoice);
  router.post('/invoices/:invoiceId/edit', ...admin, billing, pos.editSale);
  router.post('/invoices/:invoiceId/prescription', ...admin, billing, pos.updatePrescription);
  router.get('/invoices/:invoiceId', ...shop, sales, dashboard.invoice);

  router.get('/reports/sales', ...shop, sales, reports.sales);
  router.get('/reports/inventory', ...admin, inventoryFeature, reports.inventory);
  router.post('/reports/export', ...shop, sales, reports.exportReport);
  return router;
}
