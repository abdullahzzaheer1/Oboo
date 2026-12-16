/** Helpdesk: customer problems as numbered tickets, from new to open to solved. */
import { ticketSchema } from '@oboo/shared';
import { and, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { Tx } from '../../db/client';
import { helpdeskTickets, partners, users } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { notFound } from '../../core/errors';
import {
  assertPartner,
  audit,
  likePattern,
  listQuery,
  nextNumber,
  parseId,
  parsePatch,
} from '../../core/helpers';
import { assertMember } from '../../core/people';
import { inTenant, type TenantCtx } from '../../core/tenancy';
import type { ServerModule } from '../types';

const assignee = alias(users, 'assignee');
const ticketQuery = listQuery.extend({
  status: z.enum(['new', 'open', 'solved', 'waiting']).optional(),
});
/** "Waiting" is everything not solved yet. */
const WAITING = sql`${helpdeskTickets.status} <> 'solved'`;

const columns = {
  id: helpdeskTickets.id,
  number: helpdeskTickets.number,
  subject: helpdeskTickets.subject,
  description: helpdeskTickets.description,
  partnerId: helpdeskTickets.partnerId,
  partnerName: partners.name,
  priority: helpdeskTickets.priority,
  status: helpdeskTickets.status,
  assigneeId: helpdeskTickets.assigneeId,
  assigneeName: assignee.name,
  solvedAt: helpdeskTickets.solvedAt,
  createdAt: helpdeskTickets.createdAt,
};

async function getTicket(tx: Tx, ctx: TenantCtx, id: string) {
  const [ticket] = await tx
    .select(columns)
    .from(helpdeskTickets)
    .leftJoin(partners, eq(partners.id, helpdeskTickets.partnerId))
    .leftJoin(assignee, eq(assignee.id, helpdeskTickets.assigneeId))
    .where(and(eq(helpdeskTickets.tenantId, ctx.tenantId), eq(helpdeskTickets.id, id)));
  if (!ticket) throw notFound('Ticket');
  return ticket;
}

const STATUS_WORDS = { new: 'is new again', open: 'is being worked on', solved: 'was solved' } as const;

export const helpdeskModule: ServerModule = {
  key: 'helpdesk',
  requires: ['helpdesk'],
  routes(app) {
    app.get('/helpdesk/tickets', { preHandler: requirePermission('helpdesk.read') }, async (req) => {
      const q = ticketQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const mine = eq(helpdeskTickets.tenantId, ctx.tenantId);
        const where: SQL[] = [mine];
        if (q.status === 'waiting') where.push(WAITING);
        else if (q.status) where.push(eq(helpdeskTickets.status, q.status));
        if (q.search)
          where.push(
            or(
              ilike(helpdeskTickets.subject, likePattern(q.search)),
              ilike(helpdeskTickets.number, likePattern(q.search)),
              ilike(partners.name, likePattern(q.search)),
            )!,
          );
        const items = await tx
          .select(columns)
          .from(helpdeskTickets)
          .leftJoin(partners, eq(partners.id, helpdeskTickets.partnerId))
          .leftJoin(assignee, eq(assignee.id, helpdeskTickets.assigneeId))
          .where(and(...where))
          // Urgent problems first, then the oldest, so nothing waits forever.
          .orderBy(
            sql`case when ${helpdeskTickets.status} = 'solved' then 1 else 0 end`,
            sql`case ${helpdeskTickets.priority} when 'urgent' then 0 when 'normal' then 1 else 2 end`,
            desc(helpdeskTickets.createdAt),
          )
          .limit(q.limit)
          .offset(q.offset);
        const count = (what: SQL) => sql<number>`(count(*) filter (where ${what}))::int`;
        const [counts] = await tx
          .select({
            all: sql<number>`count(*)::int`,
            waiting: count(WAITING),
            new: count(sql`${helpdeskTickets.status} = 'new'`),
            open: count(sql`${helpdeskTickets.status} = 'open'`),
            solved: count(sql`${helpdeskTickets.status} = 'solved'`),
            urgent: count(sql`${helpdeskTickets.priority} = 'urgent' and ${WAITING}`),
          })
          .from(helpdeskTickets)
          .where(mine);
        return { items, counts };
      });
    });

    app.get('/helpdesk/tickets/:id', { preHandler: requirePermission('helpdesk.read') }, async (req) =>
      inTenant(req, (tx, ctx) => getTicket(tx, ctx, parseId(req))),
    );

    app.post('/helpdesk/tickets', { preHandler: requirePermission('helpdesk.write') }, async (req, reply) => {
      const input = ticketSchema.parse(req.body);
      const ticket = await inTenant(req, async (tx, ctx) => {
        if (input.partnerId) await assertPartner(tx, ctx, input.partnerId);
        await assertMember(tx, ctx, input.assigneeId);
        const number = await nextNumber(tx, ctx, 'helpdesk.ticket', 'T');
        const [row] = await tx
          .insert(helpdeskTickets)
          .values({
            ...input,
            number,
            tenantId: ctx.tenantId,
            createdBy: ctx.userId,
            solvedAt: input.status === 'solved' ? new Date() : null,
          })
          .returning({ id: helpdeskTickets.id });
        await audit(tx, ctx, {
          action: 'create',
          entity: 'ticket',
          entityId: row.id,
          summary: `Ticket ${number} opened: ${input.subject}`,
        });
        return getTicket(tx, ctx, row.id);
      });
      return reply.status(201).send(ticket);
    });

    app.patch('/helpdesk/tickets/:id', { preHandler: requirePermission('helpdesk.write') }, async (req) => {
      const id = parseId(req);
      const input = parsePatch(ticketSchema, req.body);
      return inTenant(req, async (tx, ctx) => {
        const mine = and(eq(helpdeskTickets.tenantId, ctx.tenantId), eq(helpdeskTickets.id, id));
        const [before] = await tx.select().from(helpdeskTickets).where(mine).for('update');
        if (!before) throw notFound('Ticket');
        if (input.partnerId) await assertPartner(tx, ctx, input.partnerId);
        if (input.assigneeId) await assertMember(tx, ctx, input.assigneeId);
        const statusChanged = input.status && input.status !== before.status;
        await tx
          .update(helpdeskTickets)
          .set({
            ...input,
            ...(statusChanged && { solvedAt: input.status === 'solved' ? new Date() : null }),
          })
          .where(mine);
        if (statusChanged)
          await audit(tx, ctx, {
            action: 'update',
            entity: 'ticket',
            entityId: id,
            summary: `Ticket ${before.number} ${STATUS_WORDS[input.status!]}`,
          });
        return getTicket(tx, ctx, id);
      });
    });
  },
};
