/**
 * Sign-in safety: password reset links, invitations, the ticket between password and 2-step code,
 * backup codes and, in development, the Mailbox.
 *
 * Every link and ticket is a long random token that only lives in the email or the browser. The
 * database keeps its SHA-256 fingerprint, so a copy of the database cannot be used to sign in.
 */
import { sql } from 'drizzle-orm';
import {
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, pk, updatedAt } from './_columns';
import { roles, tenantId, users } from './platform';

/** A "choose a new password" link. It works once, for a short time. */
export const passwordResets = pgTable(
  'password_resets',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('password_resets_token_hash_uq').on(t.tokenHash),
    index('password_resets_user_idx').on(t.userId, t.createdAt),
  ],
);

/**
 * The few minutes between a right password and the 2-step code. There is no session until the code
 * is right; the browser holds only this ticket.
 */
export const loginTickets = pgTable(
  'login_tickets',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    /** The company asked for at sign-in, if any. */
    tenantSlug: text('tenant_slug'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('login_tickets_token_hash_uq').on(t.tokenHash),
    index('login_tickets_user_idx').on(t.userId),
  ],
);

/** One-time codes for a lost phone. Stored as fingerprints made with the server key. */
export const backupCodes = pgTable(
  'backup_codes',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: text('code_hash').notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('backup_codes_user_code_uq').on(t.userId, t.codeHash)],
);

/**
 * An invitation into a company. The person becomes a member when they accept, so nobody else ever
 * chooses their password. Waiting = not accepted, not cancelled and not past expiresAt.
 */
export const invitations = pgTable(
  'invitations',
  {
    id: pk(),
    tenantId: tenantId(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    roleId: uuid('role_id').notNull(),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    /** How many times the email was sent. */
    sent: integer('sent').notNull().default(1),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    acceptedBy: uuid('accepted_by').references(() => users.id, { onDelete: 'set null' }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('invitations_token_hash_uq').on(t.tokenHash),
    /** One open invitation per person and company. */
    uniqueIndex('invitations_open_email_uq')
      .on(t.tenantId, sql`lower(${t.email})`)
      .where(sql`accepted_at is null and cancelled_at is null`),
    foreignKey({
      name: 'invitations_role_fk',
      columns: [t.tenantId, t.roleId],
      foreignColumns: [roles.tenantId, roles.id],
    }).onDelete('cascade'),
  ],
);

/**
 * The Mailbox: in development, without an email service, every email Oboo sends is kept here so it
 * can be read on the Mailbox page. Never written when a real email service is set up.
 */
export const outboxEmails = pgTable('outbox_emails', {
  id: pk(),
  toAddress: text('to_address').notNull(),
  subject: text('subject').notNull(),
  text: text('text').notNull(),
  html: text('html').notNull(),
  /** Attached files, kept so the Mailbox page can open them: name, type, size and base64 data. */
  attachments: jsonb('attachments')
    .$type<{ filename: string; contentType: string; size: number; data: string }[]>()
    .notNull()
    .default([]),
  createdAt: createdAt(),
});
