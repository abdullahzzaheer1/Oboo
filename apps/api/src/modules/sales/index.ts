import { orderSchema } from '@oboo/shared';
import { and, desc, eq, ilike, or, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { partners, saleOrders } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { likePattern, listQuery, parseId } from '../../core/helpers';
import { inTenant } from '../../core/tenancy';
import type { ServerModule } from '../types';
import {
  cancelSaleOrder,
  confirmSaleOrder,
  createSaleOrder,
  getSaleOrder,
  markSaleOrdersSent,
  updateSaleOrder,
} from './service';

const orderQuery = listQuery.extend({
  status: z.enum(['draft', 'sent', 'confirmed', 'cancelled', 'quotations']).optional(),
});

export const salesModule: ServerModule = {
  key: 'sales',
  requires: ['sales'],
  routes(app) {
    app.get('/sales/orders', { preHandler: requirePermission('sales.read') }, async (req) => {
      const q = orderQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const where: SQL[] = [eq(saleOrders.tenantId, ctx.tenantId)];
        if (q.status === 'quotations')
          where.push(or(eq(saleOrders.status, 'draft'), eq(saleOrders.status, 'sent'))!);
        else if (q.status) where.push(eq(saleOrders.status, q.status));
        if (q.search)
          where.push(
            or(ilike(saleOrders.number, likePattern(q.search)), ilike(partners.name, likePattern(q.search)))!,
          );
        const items = await tx
          .select({
            id: saleOrders.id,
            number: saleOrders.number,
            partnerId: saleOrders.partnerId,
            partnerName: partners.name,
            status: saleOrders.status,
            orderDate: saleOrders.orderDate,
            amountTotal: saleOrders.amountTotal,
            currency: saleOrders.currency,
            invoiceStatus: saleOrders.invoiceStatus,
            deliveryStatus: saleOrders.deliveryStatus,
          })
          .from(saleOrders)
          .innerJoin(partners, eq(partners.id, saleOrders.partnerId))
          .where(and(...where))
          .orderBy(desc(saleOrders.createdAt))
          .limit(q.limit)
          .offset(q.offset);
        return { items };
      });
    });

    app.get('/sales/orders/:id', { preHandler: requirePermission('sales.read') }, async (req) =>
      inTenant(req, (tx, ctx) => getSaleOrder(tx, ctx, parseId(req))),
    );

    app.post('/sales/orders', { preHandler: requirePermission('sales.write') }, async (req, reply) => {
      const input = orderSchema.parse(req.body);
      return reply.status(201).send(await inTenant(req, (tx, ctx) => createSaleOrder(tx, ctx, input)));
    });

    app.put('/sales/orders/:id', { preHandler: requirePermission('sales.write') }, async (req) => {
      const id = parseId(req);
      const input = orderSchema.parse(req.body);
      return inTenant(req, (tx, ctx) => updateSaleOrder(tx, ctx, id, input));
    });

    app.post('/sales/orders/:id/send', { preHandler: requirePermission('sales.write') }, async (req) => {
      const id = parseId(req);
      return inTenant(req, async (tx, ctx) => {
        await markSaleOrdersSent(tx, ctx, [id]);
        return getSaleOrder(tx, ctx, id);
      });
    });

    app.post('/sales/orders/:id/confirm', { preHandler: requirePermission('sales.write') }, async (req) =>
      inTenant(req, (tx, ctx) => confirmSaleOrder(tx, ctx, parseId(req))),
    );

    app.post('/sales/orders/:id/cancel', { preHandler: requirePermission('sales.write') }, async (req) =>
      inTenant(req, (tx, ctx) => cancelSaleOrder(tx, ctx, parseId(req))),
    );
  },
};
