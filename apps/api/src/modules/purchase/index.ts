import { orderSchema } from '@oboo/shared';
import { and, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { partners, purchaseOrders, users } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { likePattern, listQuery, paidOnInvoices, parseId } from '../../core/helpers';
import { withNextFollowUp } from '../../core/records';
import { inTenant } from '../../core/tenancy';
import type { ServerModule } from '../types';
import { cancelPurchaseOrder, confirmPurchaseOrder, createPurchaseOrder, getPurchaseOrder } from './service';

const amountPaid = paidOnInvoices('purchase_order');

/** What an order is waiting for. The list can show one of them, and counts them all. */
const WAITING = {
  requests: inArray(purchaseOrders.status, ['draft', 'sent']),
  to_receive: and(eq(purchaseOrders.status, 'confirmed'), eq(purchaseOrders.receiptStatus, 'pending'))!,
  to_bill: and(eq(purchaseOrders.status, 'confirmed'), eq(purchaseOrders.billStatus, 'to_bill'))!,
  to_pay: and(eq(purchaseOrders.billStatus, 'billed'), sql`${amountPaid} < ${purchaseOrders.amountTotal}`)!,
};

const orderQuery = listQuery.extend({
  status: z.enum(['draft', 'sent', 'confirmed', 'cancelled']).optional(),
  show: z.enum(['requests', 'to_receive', 'to_bill', 'to_pay']).optional(),
  partnerId: z.uuid().optional(),
});

export const purchaseModule: ServerModule = {
  key: 'purchase',
  requires: ['purchase'],
  routes(app) {
    app.get('/purchase/orders', { preHandler: requirePermission('purchase.read') }, async (req) => {
      const q = orderQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const where: SQL[] = [eq(purchaseOrders.tenantId, ctx.tenantId)];
        if (q.status) where.push(eq(purchaseOrders.status, q.status));
        if (q.show) where.push(WAITING[q.show]);
        if (q.partnerId) where.push(eq(purchaseOrders.partnerId, q.partnerId));
        if (q.search)
          where.push(
            or(
              ilike(purchaseOrders.number, likePattern(q.search)),
              ilike(partners.name, likePattern(q.search)),
            )!,
          );
        const items = await tx
          .select({
            id: purchaseOrders.id,
            number: purchaseOrders.number,
            partnerId: purchaseOrders.partnerId,
            partnerName: partners.name,
            status: purchaseOrders.status,
            orderDate: purchaseOrders.orderDate,
            amountTotal: purchaseOrders.amountTotal,
            currency: purchaseOrders.currency,
            billStatus: purchaseOrders.billStatus,
            receiptStatus: purchaseOrders.receiptStatus,
            confirmedAt: purchaseOrders.confirmedAt,
            amountPaid,
            createdById: purchaseOrders.createdBy,
            createdByName: users.name,
          })
          .from(purchaseOrders)
          .innerJoin(partners, eq(partners.id, purchaseOrders.partnerId))
          .leftJoin(users, eq(users.id, purchaseOrders.createdBy))
          .where(and(...where))
          .orderBy(desc(purchaseOrders.createdAt))
          .limit(q.limit)
          .offset(q.offset);
        const count = (what: SQL) => sql<number>`(count(*) filter (where ${what}))::int`;
        const [counts] = await tx
          .select({
            all: sql<number>`count(*)::int`,
            requests: count(WAITING.requests),
            to_receive: count(WAITING.to_receive),
            to_bill: count(WAITING.to_bill),
            to_pay: count(WAITING.to_pay),
          })
          .from(purchaseOrders)
          .where(eq(purchaseOrders.tenantId, ctx.tenantId));
        return { items: await withNextFollowUp(tx, ctx, 'purchase_order', items), counts };
      });
    });

    app.get('/purchase/orders/:id', { preHandler: requirePermission('purchase.read') }, async (req) =>
      inTenant(req, (tx, ctx) => getPurchaseOrder(tx, ctx, parseId(req))),
    );

    app.post('/purchase/orders', { preHandler: requirePermission('purchase.write') }, async (req, reply) => {
      const input = orderSchema.parse(req.body);
      return reply.status(201).send(await inTenant(req, (tx, ctx) => createPurchaseOrder(tx, ctx, input)));
    });

    app.post(
      '/purchase/orders/:id/confirm',
      { preHandler: requirePermission('purchase.write') },
      async (req) => inTenant(req, (tx, ctx) => confirmPurchaseOrder(tx, ctx, parseId(req))),
    );

    app.post(
      '/purchase/orders/:id/cancel',
      { preHandler: requirePermission('purchase.write') },
      async (req) => inTenant(req, (tx, ctx) => cancelPurchaseOrder(tx, ctx, parseId(req))),
    );
  },
};
