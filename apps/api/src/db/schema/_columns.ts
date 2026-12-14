import { numeric, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Column builders shared by every table, so conventions stay identical everywhere. */
export const pk = () => uuid('id').primaryKey().defaultRandom();

export const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/** NUMERIC(14,2) - currency amounts. Never use float/double for money. */
export const money = (name: string) => numeric(name, { precision: 14, scale: 2 }).notNull().default('0');

/** NUMERIC(14,3) - quantities (supports fractional units such as kg or hours). Null when left out. */
export const optionalQuantity = (name: string) => numeric(name, { precision: 14, scale: 3 });
export const quantity = (name: string) => optionalQuantity(name).notNull().default('0');

/** NUMERIC(5,2) - percentages such as tax rates. */
export const percent = (name: string) => numeric(name, { precision: 5, scale: 2 }).notNull().default('0');
