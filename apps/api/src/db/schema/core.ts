/** Tenant-scoped framework tables: installed modules, document sequences and the audit log. */
import { bigint, boolean, index, integer, jsonb, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, pk, updatedAt } from './_columns';
import { tenantId, users } from './platform';

export const tenantModules = pgTable(
  'tenant_modules',
  {
    tenantId: tenantId(),
    moduleKey: text('module_key').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    /** Order of the app in the tenant's launcher. */
    position: integer('position').notNull().default(0),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    installedAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ name: 'tenant_modules_pk', columns: [t.tenantId, t.moduleKey] })],
);

/** Gap-free, per-tenant document numbering (S00001, WH/OUT/00001, INV/2026/00001...). */
export const sequences = pgTable(
  'sequences',
  {
    tenantId: tenantId(),
    code: text('code').notNull(),
    prefix: text('prefix').notNull(),
    padding: integer('padding').notNull().default(5),
    nextValue: bigint('next_value', { mode: 'number' }).notNull().default(1),
  },
  (t) => [primaryKey({ name: 'sequences_pk', columns: [t.tenantId, t.code] })],
);

/** Append-only. The application database role has no UPDATE/DELETE privilege on this table. */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: pk(),
    tenantId: tenantId(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: uuid('entity_id'),
    summary: text('summary'),
    changes: jsonb('changes'),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_logs_tenant_created_idx').on(t.tenantId, t.createdAt.desc()),
    index('audit_logs_entity_idx').on(t.tenantId, t.entity, t.entityId),
  ],
);
