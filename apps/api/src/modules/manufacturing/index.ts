/**
 * Manufacturing: a recipe of parts per product, and orders that take the parts out of stock and put
 * the finished product in, in one step. Shortages are shown before anyone presses "Make it".
 */
import { bomSchema, manufacturingOrderSchema, partsNeeded } from '@oboo/shared';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '../../db/client';
import { mrpBomLines, mrpBoms, mrpOrders, products } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { badRequest, conflict, notFound } from '../../core/errors';
import { audit, nextNumber, parseId } from '../../core/helpers';
import { inTenant, type TenantCtx } from '../../core/tenancy';
import { moveStock, onHand } from '../inventory/service';
import type { ServerModule } from '../types';

const orderQuery = z.object({ status: z.enum(['draft', 'done', 'cancelled']).optional() });

async function loadBoms(tx: Tx, ctx: TenantCtx, productIds?: string[]) {
  const where = [eq(mrpBoms.tenantId, ctx.tenantId)];
  if (productIds) {
    if (!productIds.length) return [];
    where.push(inArray(mrpBoms.productId, productIds));
  }
  const boms = await tx
    .select({
      id: mrpBoms.id,
      productId: mrpBoms.productId,
      productName: products.name,
      uom: products.uom,
      quantity: mrpBoms.quantity,
    })
    .from(mrpBoms)
    .innerJoin(products, eq(products.id, mrpBoms.productId))
    .where(and(...where))
    .orderBy(asc(products.name));
  if (!boms.length) return [];
  const lines = await tx
    .select({
      bomId: mrpBomLines.bomId,
      productId: mrpBomLines.productId,
      productName: products.name,
      uom: products.uom,
      type: products.type,
      quantity: mrpBomLines.quantity,
    })
    .from(mrpBomLines)
    .innerJoin(products, eq(products.id, mrpBomLines.productId))
    .where(
      and(
        eq(mrpBomLines.tenantId, ctx.tenantId),
        inArray(
          mrpBomLines.bomId,
          boms.map((b) => b.id),
        ),
      ),
    )
    .orderBy(asc(mrpBomLines.sequence));
  const stock = await onHand(tx, ctx, [...new Set(lines.map((l) => l.productId))]);
  return boms.map((b) => {
    const components = lines
      .filter((l) => l.bomId === b.id)
      .map(({ bomId: _bomId, ...l }) => ({
        ...l,
        quantity: Number(l.quantity),
        onHand: l.type === 'storable' ? (stock.get(l.productId) ?? 0) : null,
      }));
    const per = Number(b.quantity);
    // How many pieces the parts on hand are enough for.
    const limits = components
      .filter((c) => c.onHand !== null)
      .map((c) => Math.floor(((c.onHand as number) / c.quantity) * per + 1e-9));
    return {
      ...b,
      quantity: per,
      components,
      canMake: limits.length ? Math.max(0, Math.min(...limits)) : null,
    };
  });
}

/** The parts an order needs, with what is missing. */
function shortages(bom: Awaited<ReturnType<typeof loadBoms>>[number], made: number) {
  return bom.components.map((c) => {
    const need = partsNeeded(c.quantity, bom.quantity, made);
    const missing = c.onHand === null ? 0 : Math.max(0, Math.round((need - c.onHand) * 1000) / 1000);
    return {
      productId: c.productId,
      productName: c.productName,
      uom: c.uom,
      need,
      onHand: c.onHand,
      missing,
    };
  });
}

async function listOrders(tx: Tx, ctx: TenantCtx, status?: string, id?: string) {
  const where = [eq(mrpOrders.tenantId, ctx.tenantId)];
  if (status) where.push(eq(mrpOrders.status, status));
  if (id) where.push(eq(mrpOrders.id, id));
  const rows = await tx
    .select({
      id: mrpOrders.id,
      number: mrpOrders.number,
      productId: mrpOrders.productId,
      productName: products.name,
      uom: products.uom,
      quantity: mrpOrders.quantity,
      status: mrpOrders.status,
      doneAt: mrpOrders.doneAt,
      createdAt: mrpOrders.createdAt,
    })
    .from(mrpOrders)
    .innerJoin(products, eq(products.id, mrpOrders.productId))
    .where(and(...where))
    .orderBy(sql`case when ${mrpOrders.status} = 'draft' then 0 else 1 end`, desc(mrpOrders.createdAt))
    .limit(200);
  const boms = await loadBoms(tx, ctx, [...new Set(rows.map((r) => r.productId))]);
  return rows.map((r) => {
    const bom = boms.find((b) => b.productId === r.productId);
    const parts = bom ? shortages(bom, Number(r.quantity)) : [];
    return {
      ...r,
      quantity: Number(r.quantity),
      parts,
      ready: r.status === 'draft' && !!bom && parts.every((p) => p.missing === 0),
    };
  });
}

async function getOrder(tx: Tx, ctx: TenantCtx, id: string) {
  const [order] = await listOrders(tx, ctx, undefined, id);
  if (!order) throw notFound('Manufacturing order');
  return order;
}

async function assertProduct(tx: Tx, ctx: TenantCtx, ids: string[]) {
  const found = await tx
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.tenantId, ctx.tenantId), inArray(products.id, ids)));
  if (found.length !== new Set(ids).size) throw badRequest('Product not found');
}

export const manufacturingModule: ServerModule = {
  key: 'manufacturing',
  requires: ['manufacturing', 'inventory'],
  routes(app) {
    app.get('/manufacturing/boms', { preHandler: requirePermission('manufacturing.read') }, async (req) =>
      inTenant(req, async (tx, ctx) => ({ items: await loadBoms(tx, ctx) })),
    );

    /** Save the recipe of a product: a new one, or the parts of the one it has replaced. */
    app.put('/manufacturing/boms', { preHandler: requirePermission('manufacturing.write') }, async (req) => {
      const input = bomSchema.parse(req.body);
      return inTenant(req, async (tx, ctx) => {
        await assertProduct(tx, ctx, [input.productId, ...input.components.map((c) => c.productId)]);
        const [bom] = await tx
          .insert(mrpBoms)
          .values({ tenantId: ctx.tenantId, productId: input.productId, quantity: String(input.quantity) })
          .onConflictDoUpdate({
            target: [mrpBoms.tenantId, mrpBoms.productId],
            set: { quantity: String(input.quantity), updatedAt: new Date() },
          })
          .returning({ id: mrpBoms.id });
        await tx
          .delete(mrpBomLines)
          .where(and(eq(mrpBomLines.tenantId, ctx.tenantId), eq(mrpBomLines.bomId, bom.id)));
        await tx.insert(mrpBomLines).values(
          input.components.map((c, i) => ({
            tenantId: ctx.tenantId,
            bomId: bom.id,
            productId: c.productId,
            quantity: String(c.quantity),
            sequence: i,
          })),
        );
        const [saved] = (await loadBoms(tx, ctx, [input.productId])) ?? [];
        await audit(tx, ctx, {
          action: 'update',
          entity: 'product',
          entityId: input.productId,
          summary: `Recipe of ${saved.productName} saved: ${saved.components.length} parts`,
        });
        return saved;
      });
    });

    app.delete(
      '/manufacturing/boms/:id',
      { preHandler: requirePermission('manufacturing.write') },
      async (req) => {
        const id = parseId(req);
        return inTenant(req, async (tx, ctx) => {
          const [gone] = await tx
            .delete(mrpBoms)
            .where(and(eq(mrpBoms.tenantId, ctx.tenantId), eq(mrpBoms.id, id)))
            .returning({ id: mrpBoms.id });
          if (!gone) throw notFound('Recipe');
          return { ok: true };
        });
      },
    );

    app.get('/manufacturing/orders', { preHandler: requirePermission('manufacturing.read') }, async (req) => {
      const q = orderQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const items = await listOrders(tx, ctx, q.status);
        return {
          items,
          counts: {
            draft: items.filter((o) => o.status === 'draft').length,
            done: items.filter((o) => o.status === 'done').length,
          },
        };
      });
    });

    app.post(
      '/manufacturing/orders',
      { preHandler: requirePermission('manufacturing.write') },
      async (req, reply) => {
        const input = manufacturingOrderSchema.parse(req.body);
        const order = await inTenant(req, async (tx, ctx) => {
          const [bom] = await loadBoms(tx, ctx, [input.productId]);
          if (!bom) throw badRequest('This product has no recipe yet. Add its parts first');
          const number = await nextNumber(tx, ctx, 'mrp.order', 'M');
          const [row] = await tx
            .insert(mrpOrders)
            .values({
              tenantId: ctx.tenantId,
              number,
              productId: input.productId,
              quantity: String(input.quantity),
              createdBy: ctx.userId,
            })
            .returning({ id: mrpOrders.id });
          await audit(tx, ctx, {
            action: 'create',
            entity: 'mrp_order',
            entityId: row.id,
            summary: `Manufacturing order ${number}: make ${input.quantity} ${bom.productName}`,
          });
          return getOrder(tx, ctx, row.id);
        });
        return reply.status(201).send(order);
      },
    );

    /** Take the parts out of stock and put the finished product in. */
    app.post(
      '/manufacturing/orders/:id/done',
      { preHandler: requirePermission('manufacturing.write') },
      async (req) => {
        const id = parseId(req);
        return inTenant(req, async (tx, ctx) => {
          const [locked] = await tx
            .select()
            .from(mrpOrders)
            .where(and(eq(mrpOrders.tenantId, ctx.tenantId), eq(mrpOrders.id, id)))
            .for('update');
          if (!locked) throw notFound('Manufacturing order');
          if (locked.status !== 'draft') throw conflict('This order is already finished or cancelled');
          const order = await getOrder(tx, ctx, id);
          if (!order.parts.length) throw badRequest('This product has no recipe yet. Add its parts first');
          const label = `${order.number}: ${order.productName}`;
          await moveStock(tx, ctx, {
            direction: 'out',
            other: 'production',
            description: label,
            lines: order.parts.map((p) => ({ productId: p.productId, quantity: p.need })),
          });
          await moveStock(tx, ctx, {
            direction: 'in',
            other: 'production',
            description: label,
            lines: [{ productId: order.productId, quantity: order.quantity }],
          });
          await tx.update(mrpOrders).set({ status: 'done', doneAt: new Date() }).where(eq(mrpOrders.id, id));
          await audit(tx, ctx, {
            action: 'update',
            entity: 'mrp_order',
            entityId: id,
            summary: `${order.number}: ${order.quantity} ${order.productName} made`,
          });
          return getOrder(tx, ctx, id);
        });
      },
    );

    app.post(
      '/manufacturing/orders/:id/cancel',
      { preHandler: requirePermission('manufacturing.write') },
      async (req) => {
        const id = parseId(req);
        return inTenant(req, async (tx, ctx) => {
          const [row] = await tx
            .update(mrpOrders)
            .set({ status: 'cancelled' })
            .where(
              and(eq(mrpOrders.tenantId, ctx.tenantId), eq(mrpOrders.id, id), eq(mrpOrders.status, 'draft')),
            )
            .returning({ id: mrpOrders.id });
          if (!row) throw conflict('Only an order that is not made yet can be cancelled');
          return getOrder(tx, ctx, id);
        });
      },
    );
  },
};
