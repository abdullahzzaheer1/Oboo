import { adjustmentSchema } from '@oboo/shared';
import { and, asc, desc, eq, ilike, or, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { partners, products, stockLocations, stockMoves, stockPickings, warehouses } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { likePattern, listQuery, parseId } from '../../core/helpers';
import { withNextFollowUp } from '../../core/records';
import { inTenant } from '../../core/tenancy';
import type { ServerModule } from '../types';
import {
  adjustStock,
  cancelPicking,
  getPicking,
  seedInventory,
  stockOverview,
  validatePicking,
} from './service';

const transferQuery = listQuery.extend({
  kind: z.enum(['receipt', 'delivery', 'internal']).optional(),
  status: z.enum(['draft', 'ready', 'done', 'cancelled']).optional(),
});

export const inventoryModule: ServerModule = {
  key: 'inventory',
  requires: ['inventory'],
  install: seedInventory,

  routes(app) {
    app.get('/inventory/warehouses', { preHandler: requirePermission('inventory.read') }, async (req) =>
      inTenant(req, async (tx, ctx) => ({
        warehouses: await tx
          .select()
          .from(warehouses)
          .where(eq(warehouses.tenantId, ctx.tenantId))
          .orderBy(asc(warehouses.code)),
        locations: await tx
          .select()
          .from(stockLocations)
          .where(eq(stockLocations.tenantId, ctx.tenantId))
          .orderBy(asc(stockLocations.name)),
      })),
    );

    app.get('/inventory/stock', { preHandler: requirePermission('inventory.read') }, async (req) =>
      inTenant(req, async (tx, ctx) => ({ items: await stockOverview(tx, ctx) })),
    );

    app.get('/inventory/transfers', { preHandler: requirePermission('inventory.read') }, async (req) => {
      const q = transferQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const where: SQL[] = [eq(stockPickings.tenantId, ctx.tenantId)];
        if (q.kind) where.push(eq(stockPickings.kind, q.kind));
        if (q.status) where.push(eq(stockPickings.status, q.status));
        if (q.search)
          where.push(
            or(
              ilike(stockPickings.number, likePattern(q.search)),
              ilike(stockPickings.origin, likePattern(q.search)),
              ilike(partners.name, likePattern(q.search)),
            )!,
          );
        const items = await tx
          .select({
            id: stockPickings.id,
            number: stockPickings.number,
            kind: stockPickings.kind,
            status: stockPickings.status,
            origin: stockPickings.origin,
            partnerName: partners.name,
            scheduledAt: stockPickings.scheduledAt,
            doneAt: stockPickings.doneAt,
          })
          .from(stockPickings)
          .leftJoin(partners, eq(partners.id, stockPickings.partnerId))
          .where(and(...where))
          .orderBy(desc(stockPickings.createdAt))
          .limit(q.limit)
          .offset(q.offset);
        return { items: await withNextFollowUp(tx, ctx, 'transfer', items) };
      });
    });

    app.get('/inventory/transfers/:id', { preHandler: requirePermission('inventory.read') }, async (req) =>
      inTenant(req, (tx, ctx) => getPicking(tx, ctx, parseId(req))),
    );

    app.post(
      '/inventory/transfers/:id/validate',
      { preHandler: requirePermission('inventory.write') },
      async (req) => inTenant(req, (tx, ctx) => validatePicking(tx, ctx, parseId(req))),
    );

    app.post(
      '/inventory/transfers/:id/cancel',
      { preHandler: requirePermission('inventory.write') },
      async (req) => inTenant(req, (tx, ctx) => cancelPicking(tx, ctx, parseId(req))),
    );

    app.post('/inventory/adjustments', { preHandler: requirePermission('inventory.write') }, async (req) => {
      const input = adjustmentSchema.parse(req.body);
      return inTenant(req, (tx, ctx) => adjustStock(tx, ctx, input));
    });

    app.get('/inventory/moves', { preHandler: requirePermission('inventory.read') }, async (req) => {
      const q = listQuery.extend({ productId: z.uuid().optional() }).parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const where: SQL[] = [eq(stockMoves.tenantId, ctx.tenantId), eq(stockMoves.status, 'done')];
        if (q.productId) where.push(eq(stockMoves.productId, q.productId));
        const items = await tx
          .select({
            id: stockMoves.id,
            productName: products.name,
            description: stockMoves.description,
            quantity: stockMoves.quantity,
            sourceLocationId: stockMoves.sourceLocationId,
            destLocationId: stockMoves.destLocationId,
            doneAt: stockMoves.doneAt,
            // A count has no transfer.
            transferId: stockPickings.id,
            transferNumber: stockPickings.number,
            partnerName: partners.name,
          })
          .from(stockMoves)
          .innerJoin(products, eq(products.id, stockMoves.productId))
          .leftJoin(stockPickings, eq(stockPickings.id, stockMoves.pickingId))
          .leftJoin(partners, eq(partners.id, stockPickings.partnerId))
          .where(and(...where))
          .orderBy(desc(stockMoves.doneAt))
          .limit(q.limit)
          .offset(q.offset);
        return { items };
      });
    });
  },
};
