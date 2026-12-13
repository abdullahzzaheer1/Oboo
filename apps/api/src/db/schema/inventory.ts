/**
 * Inventory uses an immutable move ledger (stock_moves) plus a running balance (stock_quants).
 * Quants are only changed by the move-validation service, in the same transaction as the move,
 * with row locks, so the balance always equals the sum of done moves.
 */
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, pk, quantity, updatedAt } from './_columns';
import { partners, products } from './master';
import { tenantId } from './platform';
import { purchaseOrders, saleOrders } from './sales';

export const warehouses = pgTable(
  'warehouses',
  {
    id: pk(),
    tenantId: tenantId(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    unique('warehouses_tenant_id_uq').on(t.tenantId, t.id),
    unique('warehouses_tenant_code_uq').on(t.tenantId, t.code),
  ],
);

export const stockLocations = pgTable(
  'stock_locations',
  {
    id: pk(),
    tenantId: tenantId(),
    warehouseId: uuid('warehouse_id'),
    name: text('name').notNull(),
    /** internal = real stock; the others are virtual counterpart locations. */
    kind: text('kind').notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    unique('stock_locations_tenant_id_uq').on(t.tenantId, t.id),
    index('stock_locations_kind_idx').on(t.tenantId, t.kind),
    foreignKey({
      name: 'stock_locations_wh_fk',
      columns: [t.tenantId, t.warehouseId],
      foreignColumns: [warehouses.tenantId, warehouses.id],
    }),
    check(
      'stock_locations_kind_ck',
      sql`kind in ('internal', 'supplier', 'customer', 'inventory_loss', 'production')`,
    ),
  ],
);

export const stockPickings = pgTable(
  'stock_pickings',
  {
    id: pk(),
    tenantId: tenantId(),
    number: text('number').notNull(),
    kind: text('kind').notNull(),
    status: text('status').notNull().default('ready'),
    partnerId: uuid('partner_id'),
    sourceLocationId: uuid('source_location_id').notNull(),
    destLocationId: uuid('dest_location_id').notNull(),
    origin: text('origin'),
    saleOrderId: uuid('sale_order_id'),
    purchaseOrderId: uuid('purchase_order_id'),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull().defaultNow(),
    doneAt: timestamp('done_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('stock_pickings_tenant_id_uq').on(t.tenantId, t.id),
    unique('stock_pickings_tenant_number_uq').on(t.tenantId, t.number),
    index('stock_pickings_status_idx').on(t.tenantId, t.status),
    index('stock_pickings_sale_idx').on(t.tenantId, t.saleOrderId),
    index('stock_pickings_purchase_idx').on(t.tenantId, t.purchaseOrderId),
    foreignKey({
      name: 'stock_pickings_partner_fk',
      columns: [t.tenantId, t.partnerId],
      foreignColumns: [partners.tenantId, partners.id],
    }),
    foreignKey({
      name: 'stock_pickings_src_fk',
      columns: [t.tenantId, t.sourceLocationId],
      foreignColumns: [stockLocations.tenantId, stockLocations.id],
    }),
    foreignKey({
      name: 'stock_pickings_dest_fk',
      columns: [t.tenantId, t.destLocationId],
      foreignColumns: [stockLocations.tenantId, stockLocations.id],
    }),
    foreignKey({
      name: 'stock_pickings_sale_fk',
      columns: [t.tenantId, t.saleOrderId],
      foreignColumns: [saleOrders.tenantId, saleOrders.id],
    }),
    foreignKey({
      name: 'stock_pickings_purchase_fk',
      columns: [t.tenantId, t.purchaseOrderId],
      foreignColumns: [purchaseOrders.tenantId, purchaseOrders.id],
    }),
    check('stock_pickings_kind_ck', sql`kind in ('receipt', 'delivery', 'internal', 'adjustment')`),
    check('stock_pickings_status_ck', sql`status in ('draft', 'ready', 'done', 'cancelled')`),
  ],
);

export const stockMoves = pgTable(
  'stock_moves',
  {
    id: pk(),
    tenantId: tenantId(),
    pickingId: uuid('picking_id'),
    productId: uuid('product_id').notNull(),
    description: text('description'),
    quantity: quantity('quantity'),
    sourceLocationId: uuid('source_location_id').notNull(),
    destLocationId: uuid('dest_location_id').notNull(),
    status: text('status').notNull().default('draft'),
    doneAt: timestamp('done_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index('stock_moves_product_idx').on(t.tenantId, t.productId),
    index('stock_moves_picking_idx').on(t.tenantId, t.pickingId),
    foreignKey({
      name: 'stock_moves_picking_fk',
      columns: [t.tenantId, t.pickingId],
      foreignColumns: [stockPickings.tenantId, stockPickings.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'stock_moves_product_fk',
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
    }),
    foreignKey({
      name: 'stock_moves_src_fk',
      columns: [t.tenantId, t.sourceLocationId],
      foreignColumns: [stockLocations.tenantId, stockLocations.id],
    }),
    foreignKey({
      name: 'stock_moves_dest_fk',
      columns: [t.tenantId, t.destLocationId],
      foreignColumns: [stockLocations.tenantId, stockLocations.id],
    }),
    check('stock_moves_qty_ck', sql`quantity > 0`),
    check('stock_moves_status_ck', sql`status in ('draft', 'done', 'cancelled')`),
    check('stock_moves_locations_ck', sql`source_location_id <> dest_location_id`),
  ],
);

export const stockQuants = pgTable(
  'stock_quants',
  {
    tenantId: tenantId(),
    productId: uuid('product_id').notNull(),
    locationId: uuid('location_id').notNull(),
    quantity: quantity('quantity'),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ name: 'stock_quants_pk', columns: [t.tenantId, t.productId, t.locationId] }),
    foreignKey({
      name: 'stock_quants_product_fk',
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
    }),
    foreignKey({
      name: 'stock_quants_location_fk',
      columns: [t.tenantId, t.locationId],
      foreignColumns: [stockLocations.tenantId, stockLocations.id],
    }),
  ],
);
