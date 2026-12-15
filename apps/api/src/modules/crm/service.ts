/** Deals as the CRM routes and the bridges to other apps use them. */
import { and, asc, eq, ne } from 'drizzle-orm';
import type { Tx } from '../../db/client';
import { crmLeads, crmStages, partners, users } from '../../db/schema';
import { badRequest, notFound } from '../../core/errors';
import { audit } from '../../core/helpers';
import type { TenantCtx } from '../../core/tenancy';

export const DEFAULT_PROBABILITY = 10;

export const leadColumns = {
  id: crmLeads.id,
  title: crmLeads.title,
  partnerId: crmLeads.partnerId,
  partnerName: partners.name,
  contactName: crmLeads.contactName,
  email: crmLeads.email,
  phone: crmLeads.phone,
  stageId: crmLeads.stageId,
  status: crmLeads.status,
  expectedRevenue: crmLeads.expectedRevenue,
  probability: crmLeads.probability,
  priority: crmLeads.priority,
  ownerId: crmLeads.ownerId,
  ownerName: users.name,
  position: crmLeads.position,
  lostReason: crmLeads.lostReason,
  notes: crmLeads.notes,
  closingDate: crmLeads.closingDate,
  source: crmLeads.source,
  tags: crmLeads.tags,
  custom: crmLeads.custom,
  closedAt: crmLeads.closedAt,
  createdAt: crmLeads.createdAt,
  updatedAt: crmLeads.updatedAt,
};

export async function getLead(tx: Tx, ctx: TenantCtx, id: string) {
  const [lead] = await tx
    .select(leadColumns)
    .from(crmLeads)
    .leftJoin(partners, eq(partners.id, crmLeads.partnerId))
    .leftJoin(users, eq(users.id, crmLeads.ownerId))
    .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.id, id)));
  if (!lead) throw notFound('Deal');
  return lead;
}

export async function getStage(tx: Tx, ctx: TenantCtx, id: string) {
  const [stage] = await tx
    .select()
    .from(crmStages)
    .where(and(eq(crmStages.tenantId, ctx.tenantId), eq(crmStages.id, id)));
  if (!stage) throw badRequest('Stage not found');
  return stage;
}

/** Put a lead at `position` inside `stageId` and renumber that column 0..n. Lost leads are not in the column. */
export async function placeLead(tx: Tx, ctx: TenantCtx, leadId: string, stageId: string, position: number) {
  const column = await tx
    .select({ id: crmLeads.id })
    .from(crmLeads)
    .where(
      and(
        eq(crmLeads.tenantId, ctx.tenantId),
        eq(crmLeads.stageId, stageId),
        ne(crmLeads.id, leadId),
        ne(crmLeads.status, 'lost'),
      ),
    )
    .orderBy(asc(crmLeads.position), asc(crmLeads.createdAt));
  const ids = column.map((c) => c.id);
  ids.splice(Math.min(position, ids.length), 0, leadId);
  for (const [index, id] of ids.entries()) {
    await tx
      .update(crmLeads)
      .set(id === leadId ? { stageId, position: index } : { position: index })
      .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.id, id)));
  }
}

/** Wins a deal: it goes to the top of Won. `why` is what the history of the deal says. */
export async function winDeal(tx: Tx, ctx: TenantCtx, id: string, why?: string) {
  const lead = await getLead(tx, ctx, id);
  const [wonStage] = await tx
    .select()
    .from(crmStages)
    .where(and(eq(crmStages.tenantId, ctx.tenantId), eq(crmStages.isWon, true)))
    .orderBy(asc(crmStages.sequence))
    .limit(1);
  if (wonStage) await placeLead(tx, ctx, id, wonStage.id, 0);
  await tx
    .update(crmLeads)
    .set({ status: 'won', probability: 100, lostReason: null, closedAt: new Date() })
    .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.id, id)));
  await audit(tx, ctx, {
    action: 'won',
    entity: 'lead',
    entityId: id,
    summary: why ?? `Deal "${lead.title}" won`,
  });
  return getLead(tx, ctx, id);
}
