import { leadSchema, lostLeadSchema, moveLeadSchema, stageSchema } from '@oboo/shared';
import { and, asc, eq, max, ne, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '../../db/client';
import { crmLeads, crmStages, partners, users } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { badRequest, notFound } from '../../core/errors';
import { assertPartner, audit, changedFields, parseId, parsePatch } from '../../core/helpers';
import { assertColleague, withNextFollowUp } from '../../core/records';
import { inTenant, type TenantCtx } from '../../core/tenancy';
import type { ServerModule } from '../types';

const DEFAULT_STAGES = [
  { name: 'New', sequence: 10, isWon: false },
  { name: 'Qualified', sequence: 20, isWon: false },
  { name: 'Proposal', sequence: 30, isWon: false },
  { name: 'Won', sequence: 40, isWon: true },
];
const DEFAULT_PROBABILITY = 10;

/** Won always comes last, also when the company added stages after it was set up. */
const stageOrder = () => [asc(crmStages.isWon), asc(crmStages.sequence), asc(crmStages.createdAt)];

const leadQuery = z.object({
  /** Lost deals are only in the list when they are asked for. */
  status: z.enum(['open', 'won', 'lost', 'all']).optional(),
  partnerId: z.uuid().optional(),
});

const leadColumns = {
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
  createdAt: crmLeads.createdAt,
  updatedAt: crmLeads.updatedAt,
};

async function getLead(tx: Tx, ctx: TenantCtx, id: string) {
  const [lead] = await tx
    .select(leadColumns)
    .from(crmLeads)
    .leftJoin(partners, eq(partners.id, crmLeads.partnerId))
    .leftJoin(users, eq(users.id, crmLeads.ownerId))
    .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.id, id)));
  if (!lead) throw notFound('Deal');
  return lead;
}

async function getStage(tx: Tx, ctx: TenantCtx, id: string) {
  const [stage] = await tx
    .select()
    .from(crmStages)
    .where(and(eq(crmStages.tenantId, ctx.tenantId), eq(crmStages.id, id)));
  if (!stage) throw badRequest('Stage not found');
  return stage;
}

/** Put a lead at `position` inside `stageId` and renumber that column 0..n. Lost leads are not in the column. */
async function placeLead(tx: Tx, ctx: TenantCtx, leadId: string, stageId: string, position: number) {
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

export const crmModule: ServerModule = {
  key: 'crm',
  requires: ['crm'],

  async install(tx, ctx) {
    const [existing] = await tx
      .select({ id: crmStages.id })
      .from(crmStages)
      .where(eq(crmStages.tenantId, ctx.tenantId))
      .limit(1);
    if (!existing)
      await tx.insert(crmStages).values(DEFAULT_STAGES.map((s) => ({ ...s, tenantId: ctx.tenantId })));
  },

  routes(app) {
    app.get('/crm/stages', { preHandler: requirePermission('crm.read') }, async (req) =>
      inTenant(req, async (tx, ctx) => ({
        items: await tx
          .select()
          .from(crmStages)
          .where(eq(crmStages.tenantId, ctx.tenantId))
          .orderBy(...stageOrder()),
      })),
    );

    app.post('/crm/stages', { preHandler: requirePermission('crm.write') }, async (req, reply) => {
      const input = stageSchema.parse(req.body);
      const stage = await inTenant(req, async (tx, ctx) => {
        const [{ maxSeq }] = await tx
          .select({ maxSeq: max(crmStages.sequence) })
          .from(crmStages)
          .where(eq(crmStages.tenantId, ctx.tenantId));
        const [row] = await tx
          .insert(crmStages)
          .values({ ...input, tenantId: ctx.tenantId, sequence: (maxSeq ?? 0) + 10 })
          .returning();
        return row;
      });
      return reply.status(201).send(stage);
    });

    /** Kanban data: all open and won leads, in the order of the board. */
    app.get('/crm/leads', { preHandler: requirePermission('crm.read') }, async (req) => {
      const q = leadQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const where: SQL[] = [eq(crmLeads.tenantId, ctx.tenantId)];
        if (!q.status) where.push(ne(crmLeads.status, 'lost'));
        else if (q.status !== 'all') where.push(eq(crmLeads.status, q.status));
        if (q.partnerId) where.push(eq(crmLeads.partnerId, q.partnerId));
        const items = await tx
          .select(leadColumns)
          .from(crmLeads)
          .leftJoin(partners, eq(partners.id, crmLeads.partnerId))
          .leftJoin(users, eq(users.id, crmLeads.ownerId))
          .where(and(...where))
          .orderBy(asc(crmLeads.stageId), asc(crmLeads.position), asc(crmLeads.createdAt));
        return { items: await withNextFollowUp(tx, ctx, 'lead', items) };
      });
    });

    app.get('/crm/leads/:id', { preHandler: requirePermission('crm.read') }, async (req) =>
      inTenant(req, (tx, ctx) => getLead(tx, ctx, parseId(req))),
    );

    app.post('/crm/leads', { preHandler: requirePermission('crm.write') }, async (req, reply) => {
      const input = leadSchema.parse(req.body);
      const lead = await inTenant(req, async (tx, ctx) => {
        if (input.partnerId) await assertPartner(tx, ctx, input.partnerId);
        if (input.ownerId) await assertColleague(tx, ctx, 'lead', input.ownerId);
        const stage = input.stageId
          ? await getStage(tx, ctx, input.stageId)
          : (
              await tx
                .select()
                .from(crmStages)
                .where(eq(crmStages.tenantId, ctx.tenantId))
                .orderBy(...stageOrder())
                .limit(1)
            )[0];
        if (!stage) throw badRequest('Create a pipeline stage first');
        const [{ maxPos }] = await tx
          .select({ maxPos: max(crmLeads.position) })
          .from(crmLeads)
          .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.stageId, stage.id)));
        const [row] = await tx
          .insert(crmLeads)
          .values({
            ...input,
            tenantId: ctx.tenantId,
            stageId: stage.id,
            status: stage.isWon ? 'won' : 'open',
            expectedRevenue: String(input.expectedRevenue),
            ownerId: input.ownerId ?? ctx.userId,
            position: (maxPos ?? -1) + 1,
          })
          .returning({ id: crmLeads.id });
        await audit(tx, ctx, {
          action: 'create',
          entity: 'lead',
          entityId: row.id,
          summary: `Deal "${input.title}" created`,
        });
        return getLead(tx, ctx, row.id);
      });
      return reply.status(201).send(lead);
    });

    app.patch('/crm/leads/:id', { preHandler: requirePermission('crm.write') }, async (req) => {
      const id = parseId(req);
      const input = parsePatch(leadSchema.omit({ stageId: true }), req.body);
      return inTenant(req, async (tx, ctx) => {
        const before = await getLead(tx, ctx, id);
        // A customer or owner who left since then may stay. A new one has to exist.
        if (input.partnerId && input.partnerId !== before.partnerId)
          await assertPartner(tx, ctx, input.partnerId);
        if (input.ownerId && input.ownerId !== before.ownerId)
          await assertColleague(tx, ctx, 'lead', input.ownerId);
        const { expectedRevenue, ...rest } = input;
        await tx
          .update(crmLeads)
          .set({
            ...rest,
            ...(expectedRevenue === undefined ? {} : { expectedRevenue: String(expectedRevenue) }),
          })
          .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.id, id)));
        const lead = await getLead(tx, ctx, id);
        const changes = changedFields(before, lead, input);
        if (Object.keys(changes).length)
          await audit(tx, ctx, { action: 'update', entity: 'lead', entityId: id, changes });
        return lead;
      });
    });

    /**
     * Drag-and-drop: move a card to a stage/position. Dropping in a "won" stage wins the lead, and moving a
     * lost lead opens it again.
     */
    app.post('/crm/leads/:id/move', { preHandler: requirePermission('crm.write') }, async (req) => {
      const id = parseId(req);
      const input = moveLeadSchema.parse(req.body);
      return inTenant(req, async (tx, ctx) => {
        const lead = await getLead(tx, ctx, id);
        const stage = await getStage(tx, ctx, input.stageId);
        await placeLead(tx, ctx, id, stage.id, input.position);
        const status = stage.isWon ? 'won' : 'open';
        if (status !== lead.status) {
          await tx
            .update(crmLeads)
            .set({
              status,
              // Winning set its chance to 100 and losing to 0. Back in an open stage it starts again.
              probability: stage.isWon ? 100 : DEFAULT_PROBABILITY,
              lostReason: null,
            })
            .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.id, id)));
        }
        if (stage.id !== lead.stageId || lead.status === 'lost') {
          const reopened = lead.status === 'lost' && !stage.isWon;
          await audit(tx, ctx, {
            action: reopened ? 'reopen' : 'move',
            entity: 'lead',
            entityId: id,
            summary: `Deal "${lead.title}" ${reopened ? 'opened again in' : 'moved to'} ${stage.name}`,
          });
        }
        return getLead(tx, ctx, id);
      });
    });

    app.post('/crm/leads/:id/won', { preHandler: requirePermission('crm.write') }, async (req) => {
      const id = parseId(req);
      return inTenant(req, async (tx, ctx) => {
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
          .set({ status: 'won', probability: 100, lostReason: null })
          .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.id, id)));
        await audit(tx, ctx, {
          action: 'won',
          entity: 'lead',
          entityId: id,
          summary: `Deal "${lead.title}" won`,
        });
        return getLead(tx, ctx, id);
      });
    });

    app.post('/crm/leads/:id/lost', { preHandler: requirePermission('crm.write') }, async (req) => {
      const id = parseId(req);
      const { reason } = lostLeadSchema.parse(req.body ?? {});
      return inTenant(req, async (tx, ctx) => {
        const lead = await getLead(tx, ctx, id);
        await tx
          .update(crmLeads)
          .set({ status: 'lost', probability: 0, lostReason: reason })
          .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.id, id)));
        await audit(tx, ctx, {
          action: 'lost',
          entity: 'lead',
          entityId: id,
          summary: `Deal "${lead.title}" lost${reason ? `: ${reason}` : ''}`,
        });
        return getLead(tx, ctx, id);
      });
    });

    app.get('/crm/summary', { preHandler: requirePermission('crm.read') }, async (req) =>
      inTenant(req, async (tx, ctx) => {
        const [row] = await tx
          .select({
            open: sql<number>`count(*) filter (where ${crmLeads.status} = 'open')::int`,
            won: sql<number>`count(*) filter (where ${crmLeads.status} = 'won')::int`,
            pipeline: sql<string>`coalesce(sum(${crmLeads.expectedRevenue}) filter (where ${crmLeads.status} = 'open'), 0)`,
            weighted: sql<string>`coalesce(sum(${crmLeads.expectedRevenue} * ${crmLeads.probability} / 100.0) filter (where ${crmLeads.status} = 'open'), 0)`,
          })
          .from(crmLeads)
          .where(eq(crmLeads.tenantId, ctx.tenantId));
        return row;
      }),
    );
  },
};
