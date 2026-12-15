import {
  crmSetupSchema,
  fromCents,
  leadSchema,
  lostLeadSchema,
  moveLeadSchema,
  removeStageSchema,
  renameStageSchema,
  stageOrderSchema,
  stageSchema,
  toCents,
} from '@oboo/shared';
import { and, asc, count, eq, max, ne, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '../../db/client';
import { crmLeads, crmStages, partners, users } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { badRequest } from '../../core/errors';
import {
  addDays,
  assertPartner,
  audit,
  changedFields,
  companyDay,
  parseId,
  parsePatch,
  tenantSettings,
} from '../../core/helpers';
import { assertColleague, withNextFollowUp } from '../../core/records';
import { inTenant, type TenantCtx } from '../../core/tenancy';
import type { ServerModule } from '../types';
import { DEFAULT_PROBABILITY, getLead, getStage, leadColumns, placeLead, winDeal } from './service';
import {
  addStage,
  checkDeal,
  installSetup,
  loadSetup,
  orderStages,
  removeStage,
  renameStage,
  saveSetup,
  stageOrder,
} from './setup';

const leadQuery = z.object({
  /** Lost deals are only in the list when they are asked for. */
  status: z.enum(['open', 'won', 'lost', 'all']).optional(),
  partnerId: z.uuid().optional(),
});

/** The setup with the stages, and how many deals each stage has (won and lost ones too). */
async function setupView(tx: Tx, ctx: TenantCtx) {
  const setup = await loadSetup(tx, ctx);
  const stages = await tx
    .select({ id: crmStages.id, name: crmStages.name, sequence: crmStages.sequence, isWon: crmStages.isWon })
    .from(crmStages)
    .where(eq(crmStages.tenantId, ctx.tenantId))
    .orderBy(...stageOrder());
  const counts = await tx
    .select({ stageId: crmLeads.stageId, n: count() })
    .from(crmLeads)
    .where(eq(crmLeads.tenantId, ctx.tenantId))
    .groupBy(crmLeads.stageId);
  return {
    ...setup,
    stages: stages.map((s) => ({ ...s, deals: counts.find((c) => c.stageId === s.id)?.n ?? 0 })),
  };
}

const money = (value: string | number | null) => fromCents(toCents(value));

export const crmModule: ServerModule = {
  key: 'crm',
  requires: ['crm'],

  install: installSetup,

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

    // ---------- the setup: everyone reads it, only the owner and admins change it ----------

    app.get('/crm/setup', { preHandler: requirePermission('crm.read') }, async (req) =>
      inTenant(req, setupView),
    );

    app.put('/crm/setup', { preHandler: requirePermission('crm.setup') }, async (req) => {
      const input = crmSetupSchema.parse(req.body);
      return inTenant(req, async (tx, ctx) => {
        await saveSetup(tx, ctx, input);
        return setupView(tx, ctx);
      });
    });

    app.post('/crm/stages', { preHandler: requirePermission('crm.setup') }, async (req, reply) => {
      const { name } = stageSchema.parse(req.body);
      const stage = await inTenant(req, (tx, ctx) => addStage(tx, ctx, name));
      return reply.status(201).send(stage);
    });

    app.patch('/crm/stages/:id', { preHandler: requirePermission('crm.setup') }, async (req) => {
      const id = parseId(req);
      const { name } = renameStageSchema.parse(req.body);
      return inTenant(req, (tx, ctx) => renameStage(tx, ctx, id, name));
    });

    app.post('/crm/stages/order', { preHandler: requirePermission('crm.setup') }, async (req) => {
      const { ids } = stageOrderSchema.parse(req.body);
      await inTenant(req, (tx, ctx) => orderStages(tx, ctx, ids));
      return { ok: true };
    });

    /** Takes a stage away. Its deals move to `moveTo` first, so no deal is left without a stage. */
    app.post('/crm/stages/:id/remove', { preHandler: requirePermission('crm.setup') }, async (req) => {
      const id = parseId(req);
      const { moveTo } = removeStageSchema.parse(req.body ?? {});
      await inTenant(req, (tx, ctx) => removeStage(tx, ctx, id, moveTo));
      return { ok: true };
    });

    // ---------- deals ----------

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
        const { custom, tags } = checkDeal(await loadSetup(tx, ctx), input);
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
            custom: custom ?? {},
            tags: tags ?? [],
            tenantId: ctx.tenantId,
            stageId: stage.id,
            status: stage.isWon ? 'won' : 'open',
            closedAt: stage.isWon ? new Date() : null,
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
        const { custom, tags } = checkDeal(await loadSetup(tx, ctx), input, before);
        // A customer or owner who left since then may stay. A new one has to exist.
        if (input.partnerId && input.partnerId !== before.partnerId)
          await assertPartner(tx, ctx, input.partnerId);
        if (input.ownerId && input.ownerId !== before.ownerId)
          await assertColleague(tx, ctx, 'lead', input.ownerId);
        const { expectedRevenue, custom: _custom, tags: _tags, ...rest } = input;
        await tx
          .update(crmLeads)
          .set({
            ...rest,
            ...(expectedRevenue === undefined ? {} : { expectedRevenue: String(expectedRevenue) }),
            ...(custom && { custom }),
            ...(tags && { tags }),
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
              closedAt: stage.isWon ? new Date() : null,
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
      return inTenant(req, (tx, ctx) => winDeal(tx, ctx, id));
    });

    app.post('/crm/leads/:id/lost', { preHandler: requirePermission('crm.write') }, async (req) => {
      const id = parseId(req);
      const { reason } = lostLeadSchema.parse(req.body ?? {});
      return inTenant(req, async (tx, ctx) => {
        const lead = await getLead(tx, ctx, id);
        await tx
          .update(crmLeads)
          .set({ status: 'lost', probability: 0, lostReason: reason, closedAt: new Date() })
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

    /**
     * The reports page. Days are the company's own. A deal is closed on the day it was won or lost.
     * Amounts are the expected value of each deal.
     */
    app.get('/crm/report', { preHandler: requirePermission('crm.read') }, async (req) =>
      inTenant(req, async (tx, ctx) => {
        const { timezone } = await tenantSettings(tx, ctx);
        const { zone, today } = await companyDay(tx, timezone);
        const mine = eq(crmLeads.tenantId, ctx.tenantId);
        const value = crmLeads.expectedRevenue;
        const closedDay = sql`(${crmLeads.closedAt} at time zone ${zone}::text)::date`;
        const since = (days: number) => sql`${closedDay} > ${addDays(today, -days)}::date`;
        const isOpen = sql`${crmLeads.status} = 'open'`;
        const wonMonth = sql`${crmLeads.status} = 'won' and ${closedDay} >= ${`${today.slice(0, 7)}-01`}::date`;
        const [totals] = await tx
          .select({
            openCount: sql<number>`count(*) filter (where ${isOpen})::int`,
            openTotal: sql<string>`coalesce(sum(${value}) filter (where ${isOpen}), 0)`,
            weighted: sql<string>`coalesce(sum(${value} * ${crmLeads.probability} / 100.0) filter (where ${isOpen}), 0)`,
            wonMonthCount: sql<number>`count(*) filter (where ${wonMonth})::int`,
            wonMonthTotal: sql<string>`coalesce(sum(${value}) filter (where ${wonMonth}), 0)`,
            won90: sql<number>`count(*) filter (where ${crmLeads.status} = 'won' and ${since(90)})::int`,
            lost90: sql<number>`count(*) filter (where ${crmLeads.status} = 'lost' and ${since(90)})::int`,
          })
          .from(crmLeads)
          .where(mine);

        const stages = await tx
          .select({ id: crmStages.id, name: crmStages.name, isWon: crmStages.isWon })
          .from(crmStages)
          .where(eq(crmStages.tenantId, ctx.tenantId))
          .orderBy(...stageOrder());
        const perStage = await tx
          .select({ stageId: crmLeads.stageId, n: count(), total: sql<string>`coalesce(sum(${value}), 0)` })
          .from(crmLeads)
          .where(and(mine, eq(crmLeads.status, 'open')))
          .groupBy(crmLeads.stageId);
        const byStage = stages
          .filter((s) => !s.isWon)
          .map((s) => {
            const row = perStage.find((r) => r.stageId === s.id);
            return { stageId: s.id, name: s.name, count: row?.n ?? 0, total: money(row?.total ?? 0) };
          });

        const sources = await tx
          .select({
            source: crmLeads.source,
            won: sql<number>`count(*) filter (where ${crmLeads.status} = 'won')::int`,
            wonTotal: sql<string>`coalesce(sum(${value}) filter (where ${crmLeads.status} = 'won'), 0)`,
            lost: sql<number>`count(*) filter (where ${crmLeads.status} = 'lost')::int`,
          })
          .from(crmLeads)
          .where(and(mine, ne(crmLeads.status, 'open'), since(365)))
          .groupBy(crmLeads.source);
        const bySource = sources
          .map((r) => ({ source: r.source, won: r.won, wonTotal: money(r.wonTotal), lost: r.lost }))
          .sort((a, b) => b.won - a.won || b.lost - a.lost);

        const month = sql<string>`case
          when ${crmLeads.closingDate} is null then 'none'
          when ${crmLeads.closingDate} < ${today}::date then 'late'
          else to_char(${crmLeads.closingDate}, 'YYYY-MM') end`;
        const closing = await tx
          .select({ month, n: count(), total: sql<string>`coalesce(sum(${value}), 0)` })
          .from(crmLeads)
          .where(and(mine, eq(crmLeads.status, 'open')))
          .groupBy(sql`1`);
        const [year, monthNo] = today.split('-').map(Number);
        const months = Array.from({ length: 6 }, (_, i) =>
          new Date(Date.UTC(year, monthNo - 1 + i, 1)).toISOString().slice(0, 7),
        );
        const bucket = (key: string, test: (m: string) => boolean) => {
          const rows = closing.filter((r) => test(r.month));
          return {
            key,
            count: rows.reduce((n, r) => n + r.n, 0),
            total: fromCents(rows.reduce((n, r) => n + toCents(r.total), 0)),
          };
        };
        const byMonth = [
          bucket('late', (m) => m === 'late'),
          ...months.map((key) => bucket(key, (m) => m === key)),
          bucket('later', (m) => /^\d/.test(m) && m > months[5]),
          bucket('none', (m) => m === 'none'),
        ];

        const lostReasons = await tx
          .select({ reason: crmLeads.lostReason, n: count() })
          .from(crmLeads)
          .where(and(mine, eq(crmLeads.status, 'lost'), since(365)))
          .groupBy(crmLeads.lostReason)
          .orderBy(sql`count(*) desc`)
          .limit(8);

        const closed90 = totals.won90 + totals.lost90;
        return {
          today,
          open: { count: totals.openCount, total: money(totals.openTotal), weighted: money(totals.weighted) },
          wonThisMonth: { count: totals.wonMonthCount, total: money(totals.wonMonthTotal) },
          winRate: closed90
            ? { won: totals.won90, closed: closed90, percent: Math.round((totals.won90 / closed90) * 100) }
            : null,
          byStage,
          bySource,
          byMonth,
          lostReasons: lostReasons.map((r) => ({ reason: r.reason, count: r.n })),
        };
      }),
    );
  },
};
