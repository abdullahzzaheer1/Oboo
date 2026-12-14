/**
 * Notes and follow-ups. They hang on any record of any app (`RECORD_TYPES` in @oboo/shared), so `entity_id`
 * has no foreign key. The API checks that the record exists in the same company before it writes, and no
 * record of these types is ever deleted: contacts and products are archived, documents are cancelled.
 */
import { FOLLOW_UP_KINDS, RECORD_TYPES } from '@oboo/shared';
import { sql } from 'drizzle-orm';
import { check, date, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { createdAt, pk, updatedAt } from './_columns';
import { tenantId, users } from './platform';

const oneOf = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(', '));
const entity = () => text('entity', { enum: RECORD_TYPES }).notNull();
const person = (name: string) => uuid(name).references(() => users.id, { onDelete: 'set null' });

export const notes = pgTable(
  'notes',
  {
    id: pk(),
    tenantId: tenantId(),
    entity: entity(),
    entityId: uuid('entity_id').notNull(),
    text: text('text').notNull(),
    createdBy: person('created_by'),
    createdAt: createdAt(),
  },
  (t) => [
    index('notes_entity_idx').on(t.tenantId, t.entity, t.entityId, t.createdAt.desc()),
    check('notes_entity_ck', sql`entity in (${oneOf(RECORD_TYPES)})`),
  ],
);

export const followUps = pgTable(
  'follow_ups',
  {
    id: pk(),
    tenantId: tenantId(),
    entity: entity(),
    entityId: uuid('entity_id').notNull(),
    kind: text('kind', { enum: FOLLOW_UP_KINDS }).notNull(),
    text: text('text').notNull(),
    /** A day in the company's calendar, without a time. */
    dueDate: date('due_date', { mode: 'string' }).notNull(),
    assigneeId: person('assignee_id'),
    createdBy: person('created_by'),
    doneBy: person('done_by'),
    /** Empty while it still has to be done. */
    doneAt: timestamp('done_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('follow_ups_entity_idx').on(t.tenantId, t.entity, t.entityId, t.dueDate),
    index('follow_ups_mine_idx')
      .on(t.tenantId, t.assigneeId, t.dueDate)
      .where(sql`done_at is null`),
    check('follow_ups_entity_ck', sql`entity in (${oneOf(RECORD_TYPES)})`),
    check('follow_ups_kind_ck', sql`kind in (${oneOf(FOLLOW_UP_KINDS)})`),
  ],
);
