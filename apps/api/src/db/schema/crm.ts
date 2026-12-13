import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, index, integer, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { createdAt, money, pk, updatedAt } from './_columns';
import { partners } from './master';
import { tenantId, users } from './platform';

export const crmStages = pgTable(
  'crm_stages',
  {
    id: pk(),
    tenantId: tenantId(),
    name: text('name').notNull(),
    sequence: integer('sequence').notNull().default(10),
    isWon: boolean('is_won').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    unique('crm_stages_tenant_id_uq').on(t.tenantId, t.id),
    index('crm_stages_seq_idx').on(t.tenantId, t.sequence),
  ],
);

export const crmLeads = pgTable(
  'crm_leads',
  {
    id: pk(),
    tenantId: tenantId(),
    title: text('title').notNull(),
    partnerId: uuid('partner_id'),
    contactName: text('contact_name'),
    email: text('email'),
    phone: text('phone'),
    stageId: uuid('stage_id').notNull(),
    status: text('status').notNull().default('open'),
    expectedRevenue: money('expected_revenue'),
    probability: integer('probability').notNull().default(10),
    priority: integer('priority').notNull().default(0),
    ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
    /** Order of the card inside its kanban column. */
    position: integer('position').notNull().default(0),
    lostReason: text('lost_reason'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('crm_leads_tenant_id_uq').on(t.tenantId, t.id),
    index('crm_leads_stage_pos_idx').on(t.tenantId, t.stageId, t.position),
    foreignKey({
      name: 'crm_leads_partner_fk',
      columns: [t.tenantId, t.partnerId],
      foreignColumns: [partners.tenantId, partners.id],
    }),
    foreignKey({
      name: 'crm_leads_stage_fk',
      columns: [t.tenantId, t.stageId],
      foreignColumns: [crmStages.tenantId, crmStages.id],
    }),
    check('crm_leads_status_ck', sql`status in ('open', 'won', 'lost')`),
    check('crm_leads_probability_ck', sql`probability between 0 and 100`),
    check('crm_leads_priority_ck', sql`priority between 0 and 3`),
  ],
);
