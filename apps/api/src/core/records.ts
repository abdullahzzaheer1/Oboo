/** Notes, follow-ups and the history of any record, and the next follow-up for a list of records. */
import {
  hasPermission,
  RECORD_APP,
  type FollowUpInput,
  type FollowUpKind,
  type RecordType,
} from '@oboo/shared';
import { and, asc, desc, eq, inArray, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import { alias, type PgColumn, type PgTable } from 'drizzle-orm/pg-core';
import type { Tx } from '../db/client';
import {
  auditLogs,
  crmLeads,
  followUps,
  invoices,
  memberships,
  notes,
  partners,
  products,
  purchaseOrders,
  roles,
  saleOrders,
  stockPickings,
  users,
} from '../db/schema';
import { badRequest, conflict, notFound } from './errors';
import { companyDay, tenantSettings } from './helpers';
import type { TenantCtx } from './tenancy';

const assignee = alias(users, 'assignee');

/** Where each kind of record lives, and what people call it. */
const SOURCES: Record<
  RecordType,
  {
    label: string;
    table: PgTable & { id: PgColumn; tenantId: PgColumn };
    name: PgColumn | SQL;
    partnerId?: PgColumn;
  }
> = {
  contact: { label: 'Contact', table: partners, name: partners.name },
  product: { label: 'Product', table: products, name: products.name },
  lead: { label: 'Deal', table: crmLeads, name: crmLeads.title },
  sale_order: {
    label: 'Sale order',
    table: saleOrders,
    name: saleOrders.number,
    partnerId: saleOrders.partnerId,
  },
  purchase_order: {
    label: 'Purchase order',
    table: purchaseOrders,
    name: purchaseOrders.number,
    partnerId: purchaseOrders.partnerId,
  },
  transfer: {
    label: 'Transfer',
    table: stockPickings,
    name: stockPickings.number,
    partnerId: stockPickings.partnerId,
  },
  invoice: {
    label: 'Invoice',
    table: invoices,
    name: sql`coalesce(${invoices.number}, case ${invoices.kind} when 'in_invoice' then 'Draft bill' else 'Draft invoice' end)`,
    partnerId: invoices.partnerId,
  },
};

/** What each record is called, for example "S00012, Corner Cafe". Records of another company are left out. */
export async function recordTitles(
  tx: Tx,
  ctx: TenantCtx,
  entity: RecordType,
  ids: string[],
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const { table, name, partnerId } = SOURCES[entity];
  const partner = alias(partners, 'partner');
  const rows = await tx
    .select({ id: sql<string>`${table.id}`, name: sql<string>`${name}`, partnerName: partner.name })
    .from(table)
    .leftJoin(
      partner,
      partnerId ? and(eq(partner.tenantId, table.tenantId), eq(partner.id, partnerId)) : sql`false`,
    )
    .where(and(eq(table.tenantId, ctx.tenantId), inArray(table.id, ids)));
  return new Map(rows.map((r) => [r.id, r.partnerName ? `${r.name}, ${r.partnerName}` : r.name]));
}

export async function assertRecord(tx: Tx, ctx: TenantCtx, entity: RecordType, id: string) {
  if (!(await recordTitles(tx, ctx, entity, [id])).size) throw notFound(SOURCES[entity].label);
}

/** Today in the company's own calendar. "Late" and "today" mean the same thing for everyone in it. */
export async function companyToday(tx: Tx, ctx: TenantCtx) {
  return (await companyDay(tx, (await tenantSettings(tx, ctx)).timezone)).today;
}

/** Days until a follow-up is due. Below zero it is late. */
const dueIn = (today: string) => sql<number>`(${followUps.dueDate} - ${today}::date)`;

const planColumns = (today: string) => ({
  id: followUps.id,
  entity: followUps.entity,
  entityId: followUps.entityId,
  kind: followUps.kind,
  text: followUps.text,
  dueDate: followUps.dueDate,
  dueIn: dueIn(today),
  assigneeId: followUps.assigneeId,
  assigneeName: assignee.name,
});

/** Adds `next` to every row of a list: the follow-up that is due first, or null. */
export async function withNextFollowUp<T extends { id: string }>(
  tx: Tx,
  ctx: TenantCtx,
  entity: RecordType,
  items: T[],
) {
  if (!items.length) return [];
  const ids = items.map((item) => item.id);
  const rows = await tx
    .selectDistinctOn([followUps.entityId], planColumns(await companyToday(tx, ctx)))
    .from(followUps)
    .leftJoin(assignee, eq(assignee.id, followUps.assigneeId))
    .where(
      and(
        eq(followUps.tenantId, ctx.tenantId),
        eq(followUps.entity, entity),
        // One array instead of one parameter per row: a list can be long.
        sql`${followUps.entityId} = any(${sql.param(ids)}::uuid[])`,
        isNull(followUps.doneAt),
      ),
    )
    .orderBy(asc(followUps.entityId), asc(followUps.dueDate), asc(followUps.createdAt));
  const byRecord = new Map(rows.map((r) => [r.entityId, r]));
  return items.map((item) => ({ ...item, next: byRecord.get(item.id) ?? null }));
}

/** Only people who can open a record can own it, or be asked to do something for it. */
export async function assertColleague(tx: Tx, ctx: TenantCtx, entity: RecordType, userId: string) {
  const [member] = await tx
    .select({ permissions: roles.permissions })
    .from(memberships)
    .innerJoin(roles, and(eq(roles.tenantId, memberships.tenantId), eq(roles.id, memberships.roleId)))
    .where(
      and(
        eq(memberships.tenantId, ctx.tenantId),
        eq(memberships.userId, userId),
        eq(memberships.status, 'active'),
      ),
    );
  if (!member) throw badRequest('Choose someone from your company');
  if (!hasPermission(member.permissions, `${RECORD_APP[entity]}.read`))
    throw badRequest('This person cannot open this record');
}

// ---------- one record ----------

export interface PastItem {
  id: string;
  type: 'note' | 'follow_up' | 'change';
  text: string;
  /** Only for a follow-up that was done. */
  kind: FollowUpKind | null;
  userId: string | null;
  userName: string | null;
  at: Date;
}

const FIELD_NAMES: Record<string, string> = {
  contactName: 'contact name',
  country: 'country',
  expectedRevenue: 'expected value',
  isCustomer: 'customer',
  isVendor: 'vendor',
  kind: 'type',
  lowStockLevel: 'low stock level',
  ownerId: 'owner',
  partnerId: 'customer',
  probability: 'chance of winning',
  salePrice: 'sale price',
  sku: 'SKU',
  taxId: 'tax number',
  taxRate: 'tax rate',
  uom: 'unit',
  zip: 'postal code',
};

/** A line of the history for a log entry that has no summary of its own. */
function describeChange(action: string, changes: unknown): string {
  if (action === 'archive') return 'Archived';
  const fields = changes && typeof changes === 'object' ? Object.keys(changes) : [];
  return fields.length ? `Changed ${fields.map((f) => FIELD_NAMES[f] ?? f).join(', ')}` : 'Details changed';
}

/** What is planned for a record, and everything that happened to it, newest first. */
export async function recordNotes(
  tx: Tx,
  ctx: TenantCtx,
  entity: RecordType,
  entityId: string,
  limit: number,
) {
  const today = await companyToday(tx, ctx);
  const onRecord = and(
    eq(followUps.tenantId, ctx.tenantId),
    eq(followUps.entity, entity),
    eq(followUps.entityId, entityId),
  );
  const planned = await tx
    .select(planColumns(today))
    .from(followUps)
    .leftJoin(assignee, eq(assignee.id, followUps.assigneeId))
    .where(and(onRecord, isNull(followUps.doneAt)))
    .orderBy(asc(followUps.dueDate), asc(followUps.createdAt));

  const written = await tx
    .select({
      id: notes.id,
      text: notes.text,
      userId: notes.createdBy,
      userName: users.name,
      at: notes.createdAt,
    })
    .from(notes)
    .leftJoin(users, eq(users.id, notes.createdBy))
    .where(and(eq(notes.tenantId, ctx.tenantId), eq(notes.entity, entity), eq(notes.entityId, entityId)))
    .orderBy(desc(notes.createdAt))
    .limit(limit + 1);
  const finished = await tx
    .select({
      id: followUps.id,
      text: followUps.text,
      kind: followUps.kind,
      userId: followUps.doneBy,
      userName: users.name,
      at: sql<Date>`${followUps.doneAt}`.mapWith(followUps.doneAt),
    })
    .from(followUps)
    .leftJoin(users, eq(users.id, followUps.doneBy))
    .where(and(onRecord, isNotNull(followUps.doneAt)))
    .orderBy(desc(followUps.doneAt))
    .limit(limit + 1);
  const logged = await tx
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      summary: auditLogs.summary,
      changes: auditLogs.changes,
      userId: auditLogs.userId,
      userName: users.name,
      at: auditLogs.createdAt,
    })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.userId))
    .where(
      and(
        eq(auditLogs.tenantId, ctx.tenantId),
        eq(auditLogs.entity, entity),
        eq(auditLogs.entityId, entityId),
      ),
    )
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit + 1);

  const past: PastItem[] = [
    ...written.map((n) => ({ ...n, type: 'note' as const, kind: null })),
    ...finished.map((f) => ({ ...f, type: 'follow_up' as const })),
    ...logged.map(({ action, summary, changes, ...entry }) => ({
      ...entry,
      type: 'change' as const,
      kind: null,
      text: summary ?? describeChange(action, changes),
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  return { today, planned, past: past.slice(0, limit), more: past.length > limit };
}

export async function addNote(
  tx: Tx,
  ctx: TenantCtx,
  entity: RecordType,
  entityId: string,
  input: { text: string },
) {
  const [note] = await tx
    .insert(notes)
    .values({ tenantId: ctx.tenantId, entity, entityId, text: input.text, createdBy: ctx.userId })
    .returning({ id: notes.id });
  return note;
}

export async function getNote(tx: Tx, ctx: TenantCtx, id: string) {
  const [note] = await tx
    .select()
    .from(notes)
    .where(and(eq(notes.tenantId, ctx.tenantId), eq(notes.id, id)));
  if (!note) throw notFound('Note');
  return note;
}

export async function removeNote(tx: Tx, ctx: TenantCtx, id: string) {
  await tx.delete(notes).where(and(eq(notes.tenantId, ctx.tenantId), eq(notes.id, id)));
}

export async function planFollowUp(
  tx: Tx,
  ctx: TenantCtx,
  entity: RecordType,
  entityId: string,
  input: FollowUpInput,
) {
  const assigneeId = input.assigneeId ?? ctx.userId;
  if (assigneeId !== ctx.userId) await assertColleague(tx, ctx, entity, assigneeId);
  const [row] = await tx
    .insert(followUps)
    .values({ ...input, assigneeId, tenantId: ctx.tenantId, entity, entityId, createdBy: ctx.userId })
    .returning({ id: followUps.id });
  return row;
}

export async function getFollowUp(tx: Tx, ctx: TenantCtx, id: string) {
  const [row] = await tx
    .select()
    .from(followUps)
    .where(and(eq(followUps.tenantId, ctx.tenantId), eq(followUps.id, id)))
    .for('update');
  if (!row) throw notFound('Follow-up');
  return row;
}

type FollowUpRow = Awaited<ReturnType<typeof getFollowUp>>;

export async function changeFollowUp(
  tx: Tx,
  ctx: TenantCtx,
  row: FollowUpRow,
  input: Partial<FollowUpInput>,
) {
  if (row.doneAt) throw conflict('This follow-up is already done');
  if (input.assigneeId && input.assigneeId !== row.assigneeId)
    await assertColleague(tx, ctx, row.entity, input.assigneeId);
  if (Object.keys(input).length)
    await tx
      .update(followUps)
      .set(input)
      .where(and(eq(followUps.tenantId, ctx.tenantId), eq(followUps.id, row.id)));
}

/** `done: false` takes it back, for a button that was pressed by mistake. */
export async function finishFollowUp(tx: Tx, ctx: TenantCtx, row: FollowUpRow, done: boolean) {
  if (done === !!row.doneAt) return;
  await tx
    .update(followUps)
    .set(done ? { doneAt: new Date(), doneBy: ctx.userId } : { doneAt: null, doneBy: null })
    .where(and(eq(followUps.tenantId, ctx.tenantId), eq(followUps.id, row.id)));
}

export async function removeFollowUp(tx: Tx, ctx: TenantCtx, row: FollowUpRow) {
  if (row.doneAt) throw conflict('A follow-up that is done stays in the history');
  await tx.delete(followUps).where(and(eq(followUps.tenantId, ctx.tenantId), eq(followUps.id, row.id)));
}

// ---------- everything I still have to do ----------

/** My open follow-ups on the records I can open, the late ones first, and how many are late or due today. */
export async function myFollowUps(tx: Tx, ctx: TenantCtx, entities: RecordType[], limit: number) {
  if (!entities.length) return { now: 0, total: 0, items: [] };
  const today = await companyToday(tx, ctx);
  const rows = await tx
    .select({
      ...planColumns(today),
      now: sql<number>`(count(*) filter (where ${dueIn(today)} <= 0) over ())::int`,
      total: sql<number>`(count(*) over ())::int`,
    })
    .from(followUps)
    .leftJoin(assignee, eq(assignee.id, followUps.assigneeId))
    .where(
      and(
        eq(followUps.tenantId, ctx.tenantId),
        eq(followUps.assigneeId, ctx.userId),
        isNull(followUps.doneAt),
        inArray(followUps.entity, entities),
      ),
    )
    .orderBy(asc(followUps.dueDate), asc(followUps.createdAt))
    .limit(limit);
  const titles = new Map<string, string>();
  for (const entity of new Set(rows.map((r) => r.entity))) {
    const ids = [...new Set(rows.filter((r) => r.entity === entity).map((r) => r.entityId))];
    for (const [id, title] of await recordTitles(tx, ctx, entity, ids)) titles.set(id, title);
  }
  return {
    now: rows[0]?.now ?? 0,
    total: rows[0]?.total ?? 0,
    items: rows.map(({ now: _, total: __, ...row }) => ({ ...row, title: titles.get(row.entityId) ?? '' })),
  };
}
