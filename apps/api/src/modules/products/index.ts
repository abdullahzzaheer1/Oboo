import { productSchema } from '@oboo/shared';
import { and, asc, eq, getTableColumns, ilike, or, sql, type SQL } from 'drizzle-orm';
import { products } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { notFound } from '../../core/errors';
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
import { inTenant } from '../../core/tenancy';
import type { ServerModule } from '../types';

const productQuery = listQuery.extend({ archived: queryBool });

/** Quantity on hand across internal locations (0 when Inventory is not installed). */
const onHand = sql<string>`coalesce((
  select sum(q.quantity) from stock_quants q
  join stock_locations l on l.id = q.location_id and l.tenant_id = q.tenant_id
  where q.tenant_id = products.tenant_id and q.product_id = products.id and l.kind = 'internal'
), 0)`;

const toRow = (input: Partial<ReturnType<typeof productSchema.parse>>) => ({
  ...input,
  salePrice: input.salePrice === undefined ? undefined : String(input.salePrice),
  cost: input.cost === undefined ? undefined : String(input.cost),
  taxRate: input.taxRate === undefined ? undefined : String(input.taxRate),
  lowStockLevel: input.lowStockLevel == null ? input.lowStockLevel : String(input.lowStockLevel),
});

export const productsModule: ServerModule = {
  key: 'products',
  requires: ['products'],
  routes(app) {
    app.get('/products', { preHandler: requirePermission('products.read') }, async (req) => {
      const q = productQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const where: SQL[] = [eq(products.tenantId, ctx.tenantId), eq(products.active, !q.archived)];
        if (q.search)
          where.push(
            or(ilike(products.name, likePattern(q.search)), ilike(products.sku, likePattern(q.search)))!,
          );
        const items = await tx
          .select({
            id: products.id,
            sku: products.sku,
            name: products.name,
            type: products.type,
            salePrice: products.salePrice,
            cost: products.cost,
            taxRate: products.taxRate,
            uom: products.uom,
            lowStockLevel: products.lowStockLevel,
            active: products.active,
            onHand,
          })
          .from(products)
          .where(and(...where))
          .orderBy(asc(products.name))
          .limit(q.limit)
          .offset(q.offset);
        const total = await tx.$count(
          products,
          and(eq(products.tenantId, ctx.tenantId), eq(products.active, true)),
        );
        return { items: await withNextFollowUp(tx, ctx, 'product', items), counts: { total } };
      });
    });

    app.get('/products/:id', { preHandler: requirePermission('products.read') }, async (req) => {
      const id = parseId(req);
      return inTenant(req, async (tx, ctx) => {
        const [row] = await tx
          .select({ ...getTableColumns(products), onHand })
          .from(products)
          .where(and(eq(products.tenantId, ctx.tenantId), eq(products.id, id)));
        if (!row) throw notFound('Product');
        return row;
      });
    });

    app.post('/products', { preHandler: requirePermission('products.write') }, async (req, reply) => {
      const input = productSchema.parse(req.body);
      const row = await inTenant(req, async (tx, ctx) => {
        const [created] = await tx
          .insert(products)
          .values({ ...toRow(input), name: input.name, tenantId: ctx.tenantId })
          .returning();
        await audit(tx, ctx, {
          action: 'create',
          entity: 'product',
          entityId: created.id,
          summary: `Product ${created.name} created`,
        });
        return created;
      });
      return reply.status(201).send(row);
    });

    app.patch('/products/:id', { preHandler: requirePermission('products.write') }, async (req) => {
      const id = parseId(req);
      const input = parsePatch(productSchema, req.body);
      return inTenant(req, async (tx, ctx) => {
        const mine = and(eq(products.tenantId, ctx.tenantId), eq(products.id, id));
        const [before] = await tx.select().from(products).where(mine);
        if (!before) throw notFound('Product');
        const [row] = await tx.update(products).set(toRow(input)).where(mine).returning();
        const changes = changedFields(before, row, input);
        if (Object.keys(changes).length)
          await audit(tx, ctx, { action: 'update', entity: 'product', entityId: id, changes });
        return row;
      });
    });

    app.delete('/products/:id', { preHandler: requirePermission('products.write') }, async (req) => {
      const id = parseId(req);
      return inTenant(req, async (tx, ctx) => {
        const [row] = await tx
          .update(products)
          .set({ active: false })
          .where(and(eq(products.tenantId, ctx.tenantId), eq(products.id, id)))
          .returning({ id: products.id, name: products.name });
        if (!row) throw notFound('Product');
        await audit(tx, ctx, {
          action: 'archive',
          entity: 'product',
          entityId: id,
          summary: `Product ${row.name} archived`,
        });
        return { ok: true };
      });
    });
  },
};
