import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { SiteBlock } from '@oboo/shared';
import { createdAt, pk, updatedAt } from './_columns';
import { tenantId, users } from './platform';

/** The company's website: one row per company, made when the Website app is installed. */
export const websiteSites = pgTable(
  'website_sites',
  {
    tenantId: tenantId().primaryKey(),
    name: text('name').notNull(),
    theme: text('theme').notNull().default('sunset'),
    /** Visitors only see the site once it is published. */
    published: boolean('published').notNull().default(false),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    updatedAt: updatedAt(),
  },
  () => [check('website_sites_theme_ck', sql`theme in ('sunset', 'ocean', 'garden', 'berry')`)],
);

/** A page of the website. Its content is a list of blocks, checked by the shared schema when saved. */
export const websitePages = pgTable(
  'website_pages',
  {
    id: pk(),
    tenantId: tenantId(),
    title: text('title').notNull(),
    /** The page's address on the site, such as `about`. */
    slug: text('slug').notNull(),
    isHome: boolean('is_home').notNull().default(false),
    published: boolean('published').notNull().default(true),
    /** Order of the page in the site menu. */
    position: integer('position').notNull().default(0),
    blocks: jsonb('blocks').$type<SiteBlock[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('website_pages_tenant_id_uq').on(t.tenantId, t.id),
    uniqueIndex('website_pages_slug_uq').on(t.tenantId, t.slug),
    uniqueIndex('website_pages_home_uq')
      .on(t.tenantId)
      .where(sql`is_home`),
    check('website_pages_blocks_ck', sql`jsonb_typeof(blocks) = 'array'`),
  ],
);
