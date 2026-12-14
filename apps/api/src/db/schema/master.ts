/** Master data shared by many apps: contacts (partners) and products. */
import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, money, optionalQuantity, percent, pk, updatedAt } from './_columns';
import { tenantId, users } from './platform';

export const partners = pgTable(
  'partners',
  {
    id: pk(),
    tenantId: tenantId(),
    kind: text('kind').notNull().default('company'),
    name: text('name').notNull(),
    email: text('email'),
    phone: text('phone'),
    street: text('street'),
    city: text('city'),
    zip: text('zip'),
    country: text('country'),
    taxId: text('tax_id'),
    isCustomer: boolean('is_customer').notNull().default(true),
    isVendor: boolean('is_vendor').notNull().default(false),
    notes: text('notes'),
    /** Records are archived, never hard-deleted, so documents keep their history. */
    active: boolean('active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('partners_tenant_id_uq').on(t.tenantId, t.id),
    index('partners_tenant_name_idx').on(t.tenantId, t.name),
    check('partners_kind_ck', sql`kind in ('person', 'company')`),
  ],
);

export const products = pgTable(
  'products',
  {
    id: pk(),
    tenantId: tenantId(),
    sku: text('sku'),
    name: text('name').notNull(),
    type: text('type').notNull().default('storable'),
    salePrice: money('sale_price'),
    cost: money('cost'),
    taxRate: percent('tax_rate'),
    uom: text('uom').notNull().default('Units'),
    /** The home screen warns at this quantity. Null warns only once the stock has run out. */
    lowStockLevel: optionalQuantity('low_stock_level'),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('products_tenant_id_uq').on(t.tenantId, t.id),
    uniqueIndex('products_tenant_sku_uq')
      .on(t.tenantId, t.sku)
      .where(sql`sku is not null`),
    index('products_tenant_name_idx').on(t.tenantId, t.name),
    check('products_type_ck', sql`type in ('storable', 'consumable', 'service')`),
    check('products_prices_ck', sql`sale_price >= 0 and cost >= 0`),
    check('products_low_stock_level_ck', sql`low_stock_level >= 0`),
  ],
);
