/** Employees, projects with their tasks, and helpdesk tickets. */
import { sql } from 'drizzle-orm';
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, pk, updatedAt } from './_columns';
import { partners } from './master';
import { tenantId, users } from './platform';

export const hrEmployees = pgTable(
  'hr_employees',
  {
    id: pk(),
    tenantId: tenantId(),
    name: text('name').notNull(),
    jobTitle: text('job_title'),
    department: text('department'),
    email: text('email'),
    phone: text('phone'),
    startDate: date('start_date', { mode: 'string' }),
    /** People who left stay on the list, so their history is kept. */
    status: text('status').notNull().default('active'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('hr_employees_tenant_id_uq').on(t.tenantId, t.id),
    index('hr_employees_tenant_name_idx').on(t.tenantId, t.name),
    check('hr_employees_status_ck', sql`status in ('active', 'left')`),
  ],
);

export const projects = pgTable(
  'projects',
  {
    id: pk(),
    tenantId: tenantId(),
    name: text('name').notNull(),
    /** The customer the work is for, if any. */
    partnerId: uuid('partner_id'),
    deadline: date('deadline', { mode: 'string' }),
    description: text('description'),
    status: text('status').notNull().default('active'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('projects_tenant_id_uq').on(t.tenantId, t.id),
    index('projects_tenant_status_idx').on(t.tenantId, t.status),
    foreignKey({
      name: 'projects_partner_fk',
      columns: [t.tenantId, t.partnerId],
      foreignColumns: [partners.tenantId, partners.id],
    }),
    check('projects_status_ck', sql`status in ('active', 'done')`),
  ],
);

export const projectTasks = pgTable(
  'project_tasks',
  {
    id: pk(),
    tenantId: tenantId(),
    projectId: uuid('project_id').notNull(),
    title: text('title').notNull(),
    stage: text('stage').notNull().default('todo'),
    /** Place in its column, from the top. */
    position: integer('position').notNull().default(0),
    assigneeId: uuid('assignee_id').references(() => users.id, { onDelete: 'set null' }),
    dueDate: date('due_date', { mode: 'string' }),
    doneAt: timestamp('done_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('project_tasks_project_idx').on(t.tenantId, t.projectId, t.stage, t.position),
    foreignKey({
      name: 'project_tasks_project_fk',
      columns: [t.tenantId, t.projectId],
      foreignColumns: [projects.tenantId, projects.id],
    }).onDelete('cascade'),
    check('project_tasks_stage_ck', sql`stage in ('todo', 'doing', 'done')`),
  ],
);

export const helpdeskTickets = pgTable(
  'helpdesk_tickets',
  {
    id: pk(),
    tenantId: tenantId(),
    number: text('number').notNull(),
    subject: text('subject').notNull(),
    description: text('description'),
    partnerId: uuid('partner_id'),
    priority: text('priority').notNull().default('normal'),
    status: text('status').notNull().default('new'),
    assigneeId: uuid('assignee_id').references(() => users.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    solvedAt: timestamp('solved_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('helpdesk_tickets_tenant_id_uq').on(t.tenantId, t.id),
    unique('helpdesk_tickets_tenant_number_uq').on(t.tenantId, t.number),
    index('helpdesk_tickets_status_idx').on(t.tenantId, t.status),
    foreignKey({
      name: 'helpdesk_tickets_partner_fk',
      columns: [t.tenantId, t.partnerId],
      foreignColumns: [partners.tenantId, partners.id],
    }),
    check('helpdesk_tickets_status_ck', sql`status in ('new', 'open', 'solved')`),
    check('helpdesk_tickets_priority_ck', sql`priority in ('low', 'normal', 'urgent')`),
  ],
);
