import { orderSchema } from '@oboo/shared';
import { and, desc, eq, ilike, or, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { partners, purchaseOrders } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { likePattern, listQuery, parseId } from '../../core/helpers';
import { inTenant } from '../../core/tenancy';
import type { ServerModule } from '../types';
import { cancelPurchaseOrder, confirmPurchaseOrder, createPurchaseOrder, getPurchaseOrder } from './service';

const orderQuery = listQuery.extend({
  status: z.enum(['draft', 'sent', 'confirmed', 'cancelled']).optional(),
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
          })
          .from(purchaseOrders)
          .innerJoin(partners, eq(partners.id, purchaseOrders.partnerId))
          .where(and(...where))
          .orderBy(desc(purchaseOrders.createdAt))
          .limit(q.limit)
          .offset(q.offset);
        return { items };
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
