import { orderSchema } from '@oboo/shared';
import { and, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { partners, saleOrders, users } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { likePattern, listQuery, paidOnInvoices, parseId } from '../../core/helpers';
import { withNextFollowUp } from '../../core/records';
import { inTenant } from '../../core/tenancy';
import type { ServerModule } from '../types';
import { orderDocumentRoutes } from './documents';
import { priceListRoutes } from './prices';
import {
  cancelSaleOrder,
  confirmSaleOrder,
  createSaleOrder,
  getSaleOrder,
  markSaleOrdersSent,
  updateSaleOrder,
} from './service';

const amountPaid = paidOnInvoices('sale_order');

/** What an order is waiting for. The list can show one of them, and counts them all. */
const WAITING = {
  quotations: inArray(saleOrders.status, ['draft', 'sent']),
  to_deliver: and(eq(saleOrders.status, 'confirmed'), eq(saleOrders.deliveryStatus, 'pending'))!,
  to_invoice: and(eq(saleOrders.status, 'confirmed'), eq(saleOrders.invoiceStatus, 'to_invoice'))!,
  to_pay: and(eq(saleOrders.invoiceStatus, 'invoiced'), sql`${amountPaid} < ${saleOrders.amountTotal}`)!,
};

const orderQuery = listQuery.extend({
  status: z.enum(['draft', 'sent', 'confirmed', 'cancelled', 'quotations']).optional(),
  show: z.enum(['quotations', 'to_deliver', 'to_invoice', 'to_pay']).optional(),
  partnerId: z.uuid().optional(),
  leadId: z.uuid().optional(),
});

export const salesModule: ServerModule = {
  key: 'sales',
  requires: ['sales'],
  routes(app) {
    app.get('/sales/orders', { preHandler: requirePermission('sales.read') }, async (req) => {
      const q = orderQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const where: SQL[] = [eq(saleOrders.tenantId, ctx.tenantId)];
        if (q.status === 'quotations') where.push(WAITING.quotations);
        else if (q.status) where.push(eq(saleOrders.status, q.status));
        if (q.show) where.push(WAITING[q.show]);
        if (q.partnerId) where.push(eq(saleOrders.partnerId, q.partnerId));
        if (q.leadId) where.push(eq(saleOrders.leadId, q.leadId));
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
            confirmedAt: saleOrders.confirmedAt,
            amountPaid,
            createdById: saleOrders.createdBy,
            createdByName: users.name,
          })
          .from(saleOrders)
          .innerJoin(partners, eq(partners.id, saleOrders.partnerId))
          .leftJoin(users, eq(users.id, saleOrders.createdBy))
          .where(and(...where))
          .orderBy(desc(saleOrders.createdAt))
          .limit(q.limit)
          .offset(q.offset);
        const count = (what: SQL) => sql<number>`(count(*) filter (where ${what}))::int`;
        const [counts] = await tx
          .select({
            all: sql<number>`count(*)::int`,
            quotations: count(WAITING.quotations),
            to_deliver: count(WAITING.to_deliver),
            to_invoice: count(WAITING.to_invoice),
            to_pay: count(WAITING.to_pay),
          })
          .from(saleOrders)
          .where(eq(saleOrders.tenantId, ctx.tenantId));
        return { items: await withNextFollowUp(tx, ctx, 'sale_order', items), counts };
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

    orderDocumentRoutes(app);
    priceListRoutes(app);
  },
};
