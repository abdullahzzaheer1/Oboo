/**
 * Point of Sale: a quick counter sale. Prices come from the products, the goods leave stock at
 * once, and the day's takings are counted by cash and card.
 */
import { posSaleSchema } from '@oboo/shared';
import { and, asc, desc, eq, gte, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '../../db/client';
import { partners, posOrderLines, posOrders, products } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { notFound } from '../../core/errors';
import {
  assertPartner,
  audit,
  likePattern,
  nextNumber,
  parseId,
  priceLines,
  totalsOf,
} from '../../core/helpers';
import { inTenant, type TenantCtx } from '../../core/tenancy';
import { moveStock, onHand } from '../inventory/service';
import type { ServerModule } from '../types';

const productQuery = z.object({ search: z.string().trim().max(100).optional() });

async function getSale(tx: Tx, ctx: TenantCtx, id: string) {
  const [sale] = await tx
    .select({
      id: posOrders.id,
      number: posOrders.number,
      partnerId: posOrders.partnerId,
      partnerName: partners.name,
      payment: posOrders.payment,
      amountUntaxed: posOrders.amountUntaxed,
      amountTax: posOrders.amountTax,
      amountTotal: posOrders.amountTotal,
      createdAt: posOrders.createdAt,
    })
    .from(posOrders)
    .leftJoin(partners, eq(partners.id, posOrders.partnerId))
    .where(and(eq(posOrders.tenantId, ctx.tenantId), eq(posOrders.id, id)));
  if (!sale) throw notFound('Sale');
  const lines = await tx
    .select({
      productId: posOrderLines.productId,
      description: posOrderLines.description,
      quantity: posOrderLines.quantity,
      unitPrice: posOrderLines.unitPrice,
      subtotal: posOrderLines.subtotal,
    })
    .from(posOrderLines)
    .where(and(eq(posOrderLines.tenantId, ctx.tenantId), eq(posOrderLines.orderId, id)))
    .orderBy(asc(posOrderLines.sequence));
  return { ...sale, lines };
}

/** Midnight of today, as the server sees it. Good enough for a first version. */
function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export const posModule: ServerModule = {
  key: 'pos',
  requires: ['pos', 'inventory'],
  routes(app) {
    /** Products for the counter: what can be sold, with its price and what is on hand. */
    app.get('/pos/products', { preHandler: requirePermission('pos.read') }, async (req) => {
      const q = productQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const where = [eq(products.tenantId, ctx.tenantId), eq(products.active, true)];
        if (q.search)
          where.push(
            or(ilike(products.name, likePattern(q.search)), ilike(products.sku, likePattern(q.search)))!,
          );
        const rows = await tx
          .select({
            id: products.id,
            name: products.name,
            sku: products.sku,
            type: products.type,
            uom: products.uom,
            salePrice: products.salePrice,
            taxRate: products.taxRate,
          })
          .from(products)
          .where(and(...where))
          .orderBy(asc(products.name))
          .limit(200);
        const stock = await onHand(
          tx,
          ctx,
          rows.filter((r) => r.type === 'storable').map((r) => r.id),
        );
        return {
          items: rows.map((r) => ({ ...r, onHand: r.type === 'storable' ? (stock.get(r.id) ?? 0) : null })),
        };
      });
    });

    /** Today's sales, newest first, with the takings by cash and card. */
    app.get('/pos/orders', { preHandler: requirePermission('pos.read') }, async (req) =>
      inTenant(req, async (tx, ctx) => {
        const today = and(eq(posOrders.tenantId, ctx.tenantId), gte(posOrders.createdAt, startOfToday()));
        const items = await tx
          .select({
            id: posOrders.id,
            number: posOrders.number,
            partnerName: partners.name,
            payment: posOrders.payment,
            amountTotal: posOrders.amountTotal,
            createdAt: posOrders.createdAt,
          })
          .from(posOrders)
          .leftJoin(partners, eq(partners.id, posOrders.partnerId))
          .where(today)
          .orderBy(desc(posOrders.createdAt))
          .limit(100);
        const [totals] = await tx
          .select({
            count: sql<number>`count(*)::int`,
            total: sql<string>`coalesce(sum(${posOrders.amountTotal}), 0)::text`,
            cash: sql<string>`coalesce(sum(${posOrders.amountTotal}) filter (where ${posOrders.payment} = 'cash'), 0)::text`,
            card: sql<string>`coalesce(sum(${posOrders.amountTotal}) filter (where ${posOrders.payment} = 'card'), 0)::text`,
          })
          .from(posOrders)
          .where(today);
        return { items, today: totals };
      }),
    );

    app.get('/pos/orders/:id', { preHandler: requirePermission('pos.read') }, async (req) =>
      inTenant(req, (tx, ctx) => getSale(tx, ctx, parseId(req))),
    );

    /** Ring up a sale: price the lines, take the goods out of stock and keep the receipt. */
    app.post('/pos/orders', { preHandler: requirePermission('pos.write') }, async (req, reply) => {
      const input = posSaleSchema.parse(req.body);
      const sale = await inTenant(req, async (tx, ctx) => {
        if (input.partnerId) await assertPartner(tx, ctx, input.partnerId);
        const priced = await priceLines(
          tx,
          ctx,
          input.lines.map((l) => ({ productId: l.productId, quantity: l.quantity, description: null })),
          'salePrice',
        );
        const totals = totalsOf(priced);
        const number = await nextNumber(tx, ctx, 'pos.order', 'P');
        const [row] = await tx
          .insert(posOrders)
          .values({
            tenantId: ctx.tenantId,
            number,
            partnerId: input.partnerId ?? null,
            payment: input.payment,
            amountUntaxed: totals.amountUntaxed,
            amountTax: totals.amountTax,
            amountTotal: totals.amountTotal,
            createdBy: ctx.userId,
          })
          .returning({ id: posOrders.id });
        await tx.insert(posOrderLines).values(
          priced.map((l) => ({
            tenantId: ctx.tenantId,
            orderId: row.id,
            productId: l.productId!,
            description: l.description,
            quantity: String(l.quantity),
            unitPrice: String(l.unitPrice),
            taxRate: String(l.taxRate),
            subtotal: (l.subtotalCents / 100).toFixed(2),
            sequence: l.sequence,
          })),
        );
        await moveStock(tx, ctx, {
          direction: 'out',
          other: 'customer',
          description: `Counter sale ${number}`,
          lines: input.lines,
        });
        await ctx.emit('pos.order.paid', { orderId: row.id });
        await audit(tx, ctx, {
          action: 'create',
          entity: 'pos_order',
          entityId: row.id,
          summary: `Counter sale ${number}: ${totals.amountTotal} by ${input.payment}`,
        });
        return getSale(tx, ctx, row.id);
      });
      return reply.status(201).send(sale);
    });
  },
};
