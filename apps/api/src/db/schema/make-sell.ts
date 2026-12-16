/** Manufacturing recipes and orders, and Point of Sale counter sales. */
import { sql } from 'drizzle-orm';
import {
  check,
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
import { partners, products } from './master';
import { tenantId, users } from './platform';

/** One recipe per product: which parts, and how many, make `quantity` pieces. */
export const mrpBoms = pgTable(
  'mrp_boms',
  {
    id: pk(),
    tenantId: tenantId(),
    productId: uuid('product_id').notNull(),
    quantity: quantity('quantity'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('mrp_boms_tenant_id_uq').on(t.tenantId, t.id),
    unique('mrp_boms_tenant_product_uq').on(t.tenantId, t.productId),
    foreignKey({
      name: 'mrp_boms_product_fk',
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
    }),
    check('mrp_boms_qty_ck', sql`quantity > 0`),
  ],
);

export const mrpBomLines = pgTable(
  'mrp_bom_lines',
  {
    id: pk(),
    tenantId: tenantId(),
    bomId: uuid('bom_id').notNull(),
    productId: uuid('product_id').notNull(),
    quantity: quantity('quantity'),
    sequence: integer('sequence').notNull().default(0),
  },
  (t) => [
    index('mrp_bom_lines_bom_idx').on(t.tenantId, t.bomId),
    foreignKey({
      name: 'mrp_bom_lines_bom_fk',
      columns: [t.tenantId, t.bomId],
      foreignColumns: [mrpBoms.tenantId, mrpBoms.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'mrp_bom_lines_product_fk',
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
    }),
    check('mrp_bom_lines_qty_ck', sql`quantity > 0`),
  ],
);

export const mrpOrders = pgTable(
  'mrp_orders',
  {
    id: pk(),
    tenantId: tenantId(),
    number: text('number').notNull(),
    productId: uuid('product_id').notNull(),
    quantity: quantity('quantity'),
    status: text('status').notNull().default('draft'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    doneAt: timestamp('done_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('mrp_orders_tenant_id_uq').on(t.tenantId, t.id),
    unique('mrp_orders_tenant_number_uq').on(t.tenantId, t.number),
    index('mrp_orders_status_idx').on(t.tenantId, t.status),
    foreignKey({
      name: 'mrp_orders_product_fk',
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
    }),
    check('mrp_orders_qty_ck', sql`quantity > 0`),
    check('mrp_orders_status_ck', sql`status in ('draft', 'done', 'cancelled')`),
  ],
);

export const posOrders = pgTable(
  'pos_orders',
  {
    id: pk(),
    tenantId: tenantId(),
    number: text('number').notNull(),
    partnerId: uuid('partner_id'),
    payment: text('payment').notNull().default('cash'),
    amountUntaxed: money('amount_untaxed'),
    amountTax: money('amount_tax'),
    amountTotal: money('amount_total'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    unique('pos_orders_tenant_id_uq').on(t.tenantId, t.id),
    unique('pos_orders_tenant_number_uq').on(t.tenantId, t.number),
    index('pos_orders_created_idx').on(t.tenantId, t.createdAt),
    foreignKey({
      name: 'pos_orders_partner_fk',
      columns: [t.tenantId, t.partnerId],
      foreignColumns: [partners.tenantId, partners.id],
    }),
    check('pos_orders_payment_ck', sql`payment in ('cash', 'card')`),
  ],
);

export const posOrderLines = pgTable(
  'pos_order_lines',
  {
    id: pk(),
    tenantId: tenantId(),
    orderId: uuid('order_id').notNull(),
    productId: uuid('product_id').notNull(),
    description: text('description').notNull(),
    quantity: quantity('quantity'),
    unitPrice: money('unit_price'),
    taxRate: percent('tax_rate'),
    subtotal: money('subtotal'),
    sequence: integer('sequence').notNull().default(0),
  },
  (t) => [
    index('pos_order_lines_order_idx').on(t.tenantId, t.orderId),
    foreignKey({
      name: 'pos_order_lines_order_fk',
      columns: [t.tenantId, t.orderId],
      foreignColumns: [posOrders.tenantId, posOrders.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'pos_order_lines_product_fk',
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
    }),
    check('pos_order_lines_qty_ck', sql`quantity > 0`),
  ],
);
