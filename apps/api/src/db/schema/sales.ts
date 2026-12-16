import { sql } from 'drizzle-orm';
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, money, percent, pk, quantity, updatedAt } from './_columns';
import { crmLeads } from './crm';
import { partners, priceLists, products } from './master';
import { tenantId, users } from './platform';

/**
 * Order totals are stored (denormalized) for fast lists and reporting. Consistency strategy:
 * totals are only ever written by the service that writes the lines, inside the same transaction.
 */
export const saleOrders = pgTable(
  'sale_orders',
  {
    id: pk(),
    tenantId: tenantId(),
    number: text('number').notNull(),
    partnerId: uuid('partner_id').notNull(),
    leadId: uuid('lead_id'),
    priceListId: uuid('price_list_id'),
    status: text('status').notNull().default('draft'),
    orderDate: date('order_date', { mode: 'string' }).notNull().defaultNow(),
    currency: text('currency').notNull().default('USD'),
    amountUntaxed: money('amount_untaxed'),
    amountTax: money('amount_tax'),
    amountTotal: money('amount_total'),
    invoiceStatus: text('invoice_status').notNull().default('no'),
    deliveryStatus: text('delivery_status').notNull().default('no'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('sale_orders_tenant_id_uq').on(t.tenantId, t.id),
    unique('sale_orders_tenant_number_uq').on(t.tenantId, t.number),
    index('sale_orders_status_idx').on(t.tenantId, t.status),
    index('sale_orders_partner_idx').on(t.tenantId, t.partnerId),
    foreignKey({
      name: 'sale_orders_partner_fk',
      columns: [t.tenantId, t.partnerId],
      foreignColumns: [partners.tenantId, partners.id],
    }),
    foreignKey({
      name: 'sale_orders_lead_fk',
      columns: [t.tenantId, t.leadId],
      foreignColumns: [crmLeads.tenantId, crmLeads.id],
    }),
    foreignKey({
      name: 'sale_orders_price_list_fk',
      columns: [t.tenantId, t.priceListId],
      foreignColumns: [priceLists.tenantId, priceLists.id],
    }),
    check('sale_orders_status_ck', sql`status in ('draft', 'sent', 'confirmed', 'cancelled')`),
    check('sale_orders_invoice_status_ck', sql`invoice_status in ('no', 'to_invoice', 'invoiced')`),
    check('sale_orders_delivery_status_ck', sql`delivery_status in ('no', 'pending', 'done')`),
  ],
);

export const saleOrderLines = pgTable(
  'sale_order_lines',
  {
    id: pk(),
    tenantId: tenantId(),
    orderId: uuid('order_id').notNull(),
    productId: uuid('product_id'),
    description: text('description').notNull(),
    quantity: quantity('quantity'),
    unitPrice: money('unit_price'),
    taxRate: percent('tax_rate'),
    discount: percent('discount'),
    subtotal: money('subtotal'),
    sequence: integer('sequence').notNull().default(10),
  },
  (t) => [
    index('sale_order_lines_order_idx').on(t.tenantId, t.orderId),
    foreignKey({
      name: 'sale_order_lines_order_fk',
      columns: [t.tenantId, t.orderId],
      foreignColumns: [saleOrders.tenantId, saleOrders.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'sale_order_lines_product_fk',
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
    }),
    check('sale_order_lines_qty_ck', sql`quantity > 0`),
    check('sale_order_lines_discount_ck', sql`discount >= 0 and discount <= 100`),
  ],
);

export const purchaseOrders = pgTable(
  'purchase_orders',
  {
    id: pk(),
    tenantId: tenantId(),
    number: text('number').notNull(),
    partnerId: uuid('partner_id').notNull(),
    status: text('status').notNull().default('draft'),
    orderDate: date('order_date', { mode: 'string' }).notNull().defaultNow(),
    currency: text('currency').notNull().default('USD'),
    amountUntaxed: money('amount_untaxed'),
    amountTax: money('amount_tax'),
    amountTotal: money('amount_total'),
    billStatus: text('bill_status').notNull().default('no'),
    receiptStatus: text('receipt_status').notNull().default('no'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('purchase_orders_tenant_id_uq').on(t.tenantId, t.id),
    unique('purchase_orders_tenant_number_uq').on(t.tenantId, t.number),
    index('purchase_orders_status_idx').on(t.tenantId, t.status),
    foreignKey({
      name: 'purchase_orders_partner_fk',
      columns: [t.tenantId, t.partnerId],
      foreignColumns: [partners.tenantId, partners.id],
    }),
    check('purchase_orders_status_ck', sql`status in ('draft', 'sent', 'confirmed', 'cancelled')`),
    check('purchase_orders_bill_status_ck', sql`bill_status in ('no', 'to_bill', 'billed')`),
    check('purchase_orders_receipt_status_ck', sql`receipt_status in ('no', 'pending', 'done')`),
  ],
);

export const purchaseOrderLines = pgTable(
  'purchase_order_lines',
  {
    id: pk(),
    tenantId: tenantId(),
    orderId: uuid('order_id').notNull(),
    productId: uuid('product_id'),
    description: text('description').notNull(),
    quantity: quantity('quantity'),
    unitPrice: money('unit_price'),
    taxRate: percent('tax_rate'),
    discount: percent('discount'),
    subtotal: money('subtotal'),
    sequence: integer('sequence').notNull().default(10),
  },
  (t) => [
    index('purchase_order_lines_order_idx').on(t.tenantId, t.orderId),
    foreignKey({
      name: 'purchase_order_lines_order_fk',
      columns: [t.tenantId, t.orderId],
      foreignColumns: [purchaseOrders.tenantId, purchaseOrders.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'purchase_order_lines_product_fk',
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
    }),
    check('purchase_order_lines_qty_ck', sql`quantity > 0`),
    check('purchase_order_lines_discount_ck', sql`discount >= 0 and discount <= 100`),
  ],
);
