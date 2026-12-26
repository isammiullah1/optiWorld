import { Model } from '@nozbe/watermelondb';
import { field, text } from '@nozbe/watermelondb/decorators';

export class LocalInvoice extends Model {
  static override table = 'local_invoices';

  @text('server_id') serverId!: string;
  @text('org_id') orgId!: string;
  @field('invoice_number') invoiceNumber!: number;
  @text('customer_id') customerId!: string;
  @text('customer_name') customerName!: string;
  @text('status') status!: string;
  @text('payment_type') paymentType!: string;
  @text('total') total!: string;
  @text('discount') discount!: string;
  @text('sync_status') saleSyncStatus!: string;
  @field('needs_review') needsReview!: boolean;
  @text('review_reason') reviewReason!: string;
  @text('lab_job') labJob!: string;
  @field('issued_at') issuedAt!: number;
  @field('created_at') createdAt!: number;
  @field('updated_at') updatedAt!: number;
}

export class LocalInvoiceItem extends Model {
  static override table = 'local_invoice_items';

  @text('invoice_id') invoiceId!: string;
  @text('inventory_batch_id') inventoryBatchId!: string;
  @text('product_name') productName!: string;
  @text('price_code') priceCode!: string;
  @field('quantity') quantity!: number;
  @text('unit_price') unitPrice!: string;
  @text('sale_price') salePrice!: string;
  @field('stock_shortfall') stockShortfall!: number;
}

export class LocalCustomer extends Model {
  static override table = 'local_customers';

  @text('server_id') serverId!: string;
  @text('name') name!: string;
  @text('phone') phone!: string;
  @text('whatsapp_number') whatsappNumber!: string;
  @text('email') email!: string;
  @text('gender') gender!: string;
  @text('date_of_birth') dateOfBirth!: string;
  @text('referred_by') referredBy!: string;
  @text('credit_limit') creditLimit!: string;
  @text('outstanding_balance') outstandingBalance!: string;
  @field('updated_at') updatedAt!: number;
  @text('last_synced_at') lastSyncedAt!: string;
}

export class LocalInventoryBatch extends Model {
  static override table = 'local_inventory';

  @text('server_id') serverId!: string;
  @text('price_code') priceCode!: string;
  @text('prefix') prefix!: string;
  @text('product_name') productName!: string;
  @text('category') category!: string;
  @text('sale_price') salePrice!: string;
  @field('stock_qty') stockQty!: number;
  @field('low_stock_threshold') lowStockThreshold!: number;
  @field('updated_at') updatedAt!: number;
  @text('last_synced_at') lastSyncedAt!: string;
}

export class LocalSyncState extends Model {
  static override table = 'local_sync_state';

  @text('last_synced_at') lastSyncedAt!: string;
  @field('customer_details_cached') customerDetailsCached!: boolean;
}

export const posModelClasses = [
  LocalInvoice,
  LocalInvoiceItem,
  LocalCustomer,
  LocalInventoryBatch,
  LocalSyncState,
];
