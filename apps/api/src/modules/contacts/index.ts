import { contactSchema } from '@oboo/shared';
import { and, asc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '../../db/client';
import { partners, priceLists } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { badRequest, notFound } from '../../core/errors';
import {
  audit,
  changedFields,
  likePattern,
  listQuery,
  parseId,
  parsePatch,
  queryBool,
} from '../../core/helpers';
import { withNextFollowUp } from '../../core/records';
import { inTenant, type TenantCtx } from '../../core/tenancy';
import type { ServerModule } from '../types';

/** A customer's price list must be one the company still uses. */
async function assertPriceList(tx: Tx, ctx: TenantCtx, id: string | null | undefined) {
  if (!id) return;
  const [list] = await tx
    .select({ id: priceLists.id })
    .from(priceLists)
    .where(and(eq(priceLists.tenantId, ctx.tenantId), eq(priceLists.id, id), eq(priceLists.active, true)));
  if (!list) throw badRequest('That price list does not exist any more');
}

const contactQuery = listQuery.extend({
  role: z.enum(['customer', 'vendor']).optional(),
  archived: queryBool,
});

export const contactsModule: ServerModule = {
  key: 'contacts',
  requires: ['contacts'],
  routes(app) {
    app.get('/contacts', { preHandler: requirePermission('contacts.read') }, async (req) => {
      const q = contactQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const where: SQL[] = [eq(partners.tenantId, ctx.tenantId), eq(partners.active, !q.archived)];
        if (q.search)
          where.push(
            or(
              ilike(partners.name, likePattern(q.search)),
              ilike(partners.email, likePattern(q.search)),
              ilike(partners.phone, likePattern(q.search)),
              ilike(partners.city, likePattern(q.search)),
            )!,
          );
        if (q.role === 'customer') where.push(eq(partners.isCustomer, true));
        if (q.role === 'vendor') where.push(eq(partners.isVendor, true));
        const items = await tx
          .select()
          .from(partners)
          .where(and(...where))
          .orderBy(asc(partners.name))
          .limit(q.limit)
          .offset(q.offset);
        const [counts] = await tx
          .select({
            customers: sql<number>`(count(*) filter (where ${partners.isCustomer}))::int`,
            vendors: sql<number>`(count(*) filter (where ${partners.isVendor}))::int`,
            total: sql<number>`count(*)::int`,
          })
          .from(partners)
          .where(and(eq(partners.tenantId, ctx.tenantId), eq(partners.active, true)));
        return { items: await withNextFollowUp(tx, ctx, 'contact', items), counts };
      });
    });

    app.get('/contacts/:id', { preHandler: requirePermission('contacts.read') }, async (req) => {
      const id = parseId(req);
      return inTenant(req, async (tx, ctx) => {
        const [contact] = await tx
          .select()
          .from(partners)
          .where(and(eq(partners.tenantId, ctx.tenantId), eq(partners.id, id)));
        if (!contact) throw notFound('Contact');
        return contact;
      });
    });

    app.post('/contacts', { preHandler: requirePermission('contacts.write') }, async (req, reply) => {
      const input = contactSchema.parse(req.body);
      const contact = await inTenant(req, async (tx, ctx) => {
        await assertPriceList(tx, ctx, input.priceListId);
        const [row] = await tx
          .insert(partners)
          .values({ ...input, tenantId: ctx.tenantId, createdBy: ctx.userId })
          .returning();
        await audit(tx, ctx, {
          action: 'create',
          entity: 'contact',
          entityId: row.id,
          summary: `Contact ${row.name} created`,
        });
        return row;
      });
      return reply.status(201).send(contact);
    });

    app.patch('/contacts/:id', { preHandler: requirePermission('contacts.write') }, async (req) => {
      const id = parseId(req);
      const input = parsePatch(contactSchema, req.body);
      return inTenant(req, async (tx, ctx) => {
        const mine = and(eq(partners.tenantId, ctx.tenantId), eq(partners.id, id));
        const [before] = await tx.select().from(partners).where(mine);
        if (!before) throw notFound('Contact');
        if (input.priceListId !== before.priceListId) await assertPriceList(tx, ctx, input.priceListId);
        const [row] = await tx.update(partners).set(input).where(mine).returning();
        const changes = changedFields(before, row, input);
        if (Object.keys(changes).length)
          await audit(tx, ctx, { action: 'update', entity: 'contact', entityId: id, changes });
        return row;
      });
    });

    /** Archive (soft delete) so documents that reference the contact keep working. */
    app.delete('/contacts/:id', { preHandler: requirePermission('contacts.write') }, async (req) => {
      const id = parseId(req);
      return inTenant(req, async (tx, ctx) => {
        const [row] = await tx
          .update(partners)
          .set({ active: false })
          .where(and(eq(partners.tenantId, ctx.tenantId), eq(partners.id, id)))
          .returning({ id: partners.id, name: partners.name });
        if (!row) throw notFound('Contact');
        await audit(tx, ctx, {
          action: 'archive',
          entity: 'contact',
          entityId: id,
          summary: `Contact ${row.name} archived`,
        });
        return { ok: true };
      });
    });
  },
};
