import { Router } from 'express';

import { createCatalogOrdersController } from '../controllers/catalog-orders.controller.js';
import { createCustomersController } from '../controllers/customers.controller.js';
import { createDeliveriesController } from '../controllers/deliveries.controller.js';
import { createKhaataController } from '../controllers/khaata.controller.js';
import { createInventoryController } from '../controllers/inventory.controller.js';
import { createLabBillsController } from '../controllers/lab-bills.controller.js';
import { createLabJobsController } from '../controllers/lab-jobs.controller.js';
import { createLedgerController } from '../controllers/ledger.controller.js';
import { createPendingOrdersController } from '../controllers/pending-orders.controller.js';
import { createPosBillingController } from '../controllers/pos-billing.controller.js';
import { createShopLabOrdersController } from '../controllers/shop-lab-orders.controller.js';
import { createReportsController } from '../controllers/reports.controller.js';
import { createRetailerAccountController } from '../controllers/retailer-account.controller.js';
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
  const pendingOrders = createPendingOrdersController();
  const shopLabs = createShopLabOrdersController();
  const customers = createCustomersController();
  const khaata = createKhaataController();
  const inventory = createInventoryController();
  const reports = createReportsController();
  const dashboard = createRetailerDashboardController();
  const ledger = createLedgerController();
  const labJobs = createLabJobsController();
  const labBills = createLabBillsController();
  const deliveries = createDeliveriesController();
  const catalog = createCatalogOrdersController();
  const account = createRetailerAccountController();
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
  router.get(
    '/customers/:id/prescriptions',
    ...shop,
    requireWholesalerAnyFeature(['billing', 'customers']),
    customers.prescriptions,
  );
  router.post(
    '/customers/:id/prescriptions',
    ...shop,
    requireWholesalerAnyFeature(['billing', 'customers']),
    customers.createPrescription,
  );
  router.patch(
    '/customers/:id/prescriptions/:prescriptionId',
    ...shop,
    requireWholesalerAnyFeature(['billing', 'customers']),
    customers.updatePrescription,
  );
  router.get('/customers/:id/ledger', ...admin, customersFeature, customers.ledger);
  router.get('/customers/:id/credit-bills', ...admin, customersFeature, customers.creditBills);
  router.post('/customers/:id/payments', ...admin, customersFeature, customers.payment);
  router.get(
    '/customers/:id',
    ...shop,
    requireWholesalerAnyFeature(['billing', 'customers']),
    customers.get,
  );
  router.patch('/customers/:id', ...shop, customersFeature, customers.update);
  router.delete('/customers/:id', ...shop, customersFeature, customers.remove);

  router.get('/shop-lab-services', ...shop, billing, shopLabs.services);
  router.post('/shop-lab-services', ...shop, billing, shopLabs.saveService);
  router.patch('/shop-lab-services/:serviceId', ...shop, billing, shopLabs.saveService);
  router.get('/pending-orders', ...shop, billing, pendingOrders.list);
  router.post('/pending-orders/:invoiceId/hand-over', ...shop, billing, pendingOrders.handOver);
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
  router.post('/invoices/:invoiceId/lab', ...admin, billing, pos.sendToLab);
  router.post('/invoices/:invoiceId/lab/unsend', ...admin, billing, pos.unsendLab);
  router.post('/invoices/:invoiceId/lab/cancel', ...admin, billing, pos.cancelLab);
  router.post('/invoices/:invoiceId/prescription', ...admin, billing, pos.updatePrescription);
  router.post('/invoices/:invoiceId/finalize-lab', ...admin, billing, pos.finalizeLab);
  router.get('/invoices/:invoiceId', ...shop, sales, dashboard.invoice);
  router.get('/dashboard/stats', ...shop, dashboard.stats);
  router.get('/alerts', ...shop, dashboard.alerts);
  router.patch('/alerts/read-all', ...shop, dashboard.readAllAlerts);
  router.patch('/alerts/:id/read', ...shop, dashboard.readAlert);
  router.get('/profile', ...shop, account.profile);
  router.patch('/profile', ...admin, account.updateProfile);
  router.post('/shop-logo', ...admin, account.uploadShopLogo);
  router.delete('/shop-logo', ...admin, account.removeShopLogo);
  router.patch('/account', ...shop, account.updateAccount);

  router.get('/reports/sales', ...shop, sales, reports.sales);
  router.get('/reports/customers', ...shop, sales, reports.customers);
  router.get('/reports/inventory', ...admin, inventoryFeature, reports.inventory);
  router.get('/reports/credit', ...admin, reports.credit);
  router.post('/reports/export', ...shop, sales, reports.exportReport);
  router.get('/ledger/summary', ...admin, ledger.summary);
  router.get('/ledger/aging/export', ...admin, ledger.exportAging);
  router.get('/ledger/aging/export-pdf', ...admin, ledger.exportAgingPdf);
  router.get('/ledger/aging', ...admin, ledger.aging);
  router.post('/reminders/send', ...admin, ledger.sendReminders);
  router.get(
    '/laboratories',
    ...shop,
    requireWholesalerAnyFeature(['billing', 'inventory']),
    pos.labs,
  );
  router.get('/labs/search', ...shop, billing, labJobs.search);
  router.get('/lab-connections', ...shop, billing, labJobs.connections);
  router.post('/lab-connections', ...shop, billing, labJobs.connect);
  router.patch('/lab-connections/:labOrgId/approve', ...shop, billing, labJobs.acceptLab);
  router.patch('/lab-connections/:labOrgId/decline', ...shop, billing, labJobs.declineLab);
  router.patch('/lab-connections/:labOrgId/cancel', ...shop, billing, labJobs.cancelLab);
  router.patch('/lab-connections/:labOrgId/disconnect', ...shop, billing, labJobs.disconnect);
  router.get('/lab-jobs/sales', ...shop, billing, labJobs.sales);
  router.post('/lab-jobs', ...shop, billing, labJobs.createDirect);
  router.post('/invoice-lab-jobs', ...shop, billing, labJobs.create);
  router.get('/lab-services', ...shop, billing, labBills.shopServices);
  router.get('/laboratories/:labOrgId/services', ...shop, billing, labBills.labServicesForShop);
  router.get('/lab-bills/export', ...admin, labBills.shopExport);
  router.get('/lab-bills', ...shop, billing, labBills.shopBills);
  router.get('/lab-jobs', ...shop, billing, labJobs.list);
  router.get('/lab-jobs/:id/status-history', ...shop, billing, labJobs.history);
  router.get('/lab-jobs/:id', ...shop, billing, labJobs.detail);
  router.patch('/lab-jobs/:id', ...shop, billing, labJobs.notify);
  router.post('/lab-jobs/:id/completion', ...shop, billing, labJobs.completion);
  router.post('/lab-jobs/:id/reopen', ...shop, billing, labJobs.reopen);
  router.post('/lab-jobs/:id/cancel', ...shop, billing, labJobs.cancelRetailer);
  router.post('/lab-jobs/:id/redirect', ...shop, billing, labJobs.redirectRetailer);
  router.post('/lab-jobs/:id/outsource', ...shop, billing, labJobs.outsourceRetailer);
  router.get('/deliveries', ...shop, billing, deliveries.list);
  router.post('/deliveries/:id/deliver', ...shop, billing, deliveries.deliver);
  router.get('/wholesalers/search', ...shop, catalog.searchWholesalers);
  router.get('/wholesaler-connections', ...shop, catalog.connections);
  router.post('/wholesaler-connections', ...shop, catalog.requestConnection);
  router.patch('/wholesaler-connections/:connectionId/approve', ...shop, catalog.acceptWholesaler);
  router.patch('/wholesaler-connections/:connectionId/decline', ...shop, catalog.declineWholesaler);
  router.patch('/wholesaler-connections/:connectionId/cancel', ...shop, catalog.cancelWholesaler);
  router.patch(
    '/wholesaler-connections/:connectionId/disconnect',
    ...shop,
    catalog.disconnectWholesaler,
  );
  router.get('/orders', ...shop, catalog.listOrders);
  router.get('/khaata', ...admin, khaata.list);
  router.get('/khaata/unopened', ...admin, khaata.unopened);
  router.get('/khaata/export', ...admin, khaata.exportWorkbook);
  router.get('/khaata/export-pdf', ...admin, khaata.exportPdf);
  router.post('/khaata/reminders', ...admin, khaata.reminders);
  router.post('/khaata', ...admin, khaata.open);
  router.get('/khaata/:customerId', ...admin, khaata.statement);
  router.post('/khaata/:customerId/dues', ...admin, khaata.due);
  router.post('/khaata/:customerId/payments', ...admin, khaata.payment);
  return router;
}
