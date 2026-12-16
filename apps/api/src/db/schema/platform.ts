/**
 * Platform tables: tenants (companies), global user identities, memberships and sessions.
 * A user identity is global (one login), and can belong to several tenants via memberships.
 */
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, pk, updatedAt } from './_columns';

export interface TenantSettings {
  currency?: string;
  country?: string;
  timezone?: string;
  fiscalYearStartMonth?: number;
  allowNegativeStock?: boolean;
}

export interface MemberPreferences {
  appOrder?: string[];
}

export const tenants = pgTable(
  'tenants',
  {
    id: pk(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    industry: text('industry'),
    plan: text('plan').notNull().default('free'),
    status: text('status').notNull().default('active'),
    setupCompleted: boolean('setup_completed').notNull().default(false),
    settings: jsonb('settings').$type<TenantSettings>().notNull().default({}),
    /** Everyone in the company must use 2-step sign-in. Only the owner changes it. */
    requireTwoFactor: boolean('require_two_factor').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('tenants_slug_uq').on(t.slug),
    check('tenants_status_ck', sql`status in ('active', 'suspended')`),
  ],
);

/** Every tenant-owned table starts with this column. RLS policies key on it. */
export const tenantId = () =>
  uuid('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' });

export const users = pgTable(
  'users',
  {
    id: pk(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    passwordHash: text('password_hash').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
    /**
     * The 2-step key, locked with the server key (see core/auth/secrets). Set while 2-step is being
     * turned on; it counts only once twoFactorAt is set.
     */
    twoFactorSecret: text('two_factor_secret'),
    /** When 2-step sign-in was turned on. Null while it is off. */
    twoFactorAt: timestamp('two_factor_at', { withTimezone: true }),
    /** The newest 30-second step a code was used for, so no code works twice. */
    twoFactorStep: bigint('two_factor_step', { mode: 'number' }),
    /** Wrong codes in a row, and until when codes are refused after too many. */
    twoFactorFailures: integer('two_factor_failures').notNull().default(0),
    twoFactorLockedUntil: timestamp('two_factor_locked_until', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('users_email_lower_uq').on(sql`lower(${t.email})`)],
);

export const roles = pgTable(
  'roles',
  {
    id: pk(),
    tenantId: tenantId(),
    key: text('key').notNull(),
    name: text('name').notNull(),
    permissions: text('permissions')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    isSystem: boolean('is_system').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    unique('roles_tenant_key_uq').on(t.tenantId, t.key),
    unique('roles_tenant_id_uq').on(t.tenantId, t.id),
  ],
);

export const memberships = pgTable(
  'memberships',
  {
    id: pk(),
    tenantId: tenantId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id').notNull(),
    status: text('status').notNull().default('active'),
    preferences: jsonb('preferences').$type<MemberPreferences>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('memberships_tenant_user_uq').on(t.tenantId, t.userId),
    index('memberships_user_idx').on(t.userId),
    foreignKey({
      name: 'memberships_role_fk',
      columns: [t.tenantId, t.roleId],
      foreignColumns: [roles.tenantId, roles.id],
    }),
    check('memberships_status_ck', sql`status in ('active', 'invited', 'disabled')`),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Active tenant for this session (users can switch between their companies). */
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
    /** SHA-256 of the session token. The raw token only ever lives in the client's cookie. */
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    ip: text('ip'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('sessions_token_hash_uq').on(t.tokenHash), index('sessions_user_idx').on(t.userId)],
);

/**
 * A made-up sample company that one person opened to try the apps. It is a tenant like any other, but only
 * its maker is a member, and removing it deletes the whole tenant. Platform code only: the column is not
 * called `tenant_id`, so the tenant role never gets to change it.
 */
export const sampleCompanies = pgTable(
  'sample_companies',
  {
    sampleId: uuid('sample_id')
      .primaryKey()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    /** The real company it was opened from. */
    originId: uuid('origin_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** How many of the filling steps are done. The company opens once all are. */
    stepsDone: integer('steps_done').notNull().default(0),
    /** Set while a step runs, so that two requests never fill the same company at once. */
    busyUntil: timestamp('busy_until', { withTimezone: true }),
    /** When the last step was done. Until then the company is hidden and can't be opened. */
    readyAt: timestamp('ready_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('sample_companies_user_uq').on(t.userId),
    check('sample_companies_not_itself_ck', sql`sample_id <> origin_id`),
  ],
);
