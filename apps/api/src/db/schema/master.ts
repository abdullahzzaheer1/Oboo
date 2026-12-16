/** Master data shared by many apps: contacts (partners), products and price lists. */
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, money, optionalQuantity, percent, pk, quantity, updatedAt } from './_columns';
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
    /** The prices this customer gets on new quotations. */
    priceListId: uuid('price_list_id'),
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
    foreignKey({
      name: 'partners_price_list_fk',
      columns: [t.tenantId, t.priceListId],
      foreignColumns: [priceLists.tenantId, priceLists.id],
    }),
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

/** Prices for some customers: a percentage off everything, and fixed prices for chosen products. */
export const priceLists = pgTable(
  'price_lists',
  {
    id: pk(),
    tenantId: tenantId(),
    name: text('name').notNull(),
    discount: percent('discount'),
    /** Archived lists stay on the quotations that used them, but cannot be chosen again. */
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('price_lists_tenant_id_uq').on(t.tenantId, t.id),
    index('price_lists_tenant_name_idx').on(t.tenantId, t.name),
    check('price_lists_discount_ck', sql`discount >= 0 and discount <= 100`),
  ],
);

export const priceListItems = pgTable(
  'price_list_items',
  {
    id: pk(),
    tenantId: tenantId(),
    priceListId: uuid('price_list_id').notNull(),
    productId: uuid('product_id').notNull(),
    minQuantity: quantity('min_quantity'),
    price: money('price'),
  },
  (t) => [
    index('price_list_items_list_idx').on(t.tenantId, t.priceListId),
    unique('price_list_items_qty_uq').on(t.tenantId, t.priceListId, t.productId, t.minQuantity),
    foreignKey({
      name: 'price_list_items_list_fk',
      columns: [t.tenantId, t.priceListId],
      foreignColumns: [priceLists.tenantId, priceLists.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'price_list_items_product_fk',
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
    }).onDelete('cascade'),
    check('price_list_items_qty_ck', sql`min_quantity > 0`),
    check('price_list_items_price_ck', sql`price >= 0`),
  ],
);
