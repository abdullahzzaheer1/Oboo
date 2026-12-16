/** Price lists: special prices for some customers, used when quotations are priced. */
import { priceListSchema, type PriceListInput, type PriceListRule } from '@oboo/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Tx } from '../../db/client';
import { partners, priceListItems, priceLists, products } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { badRequest, notFound } from '../../core/errors';
import { audit, parseId } from '../../core/helpers';
import { inTenant, type TenantCtx } from '../../core/tenancy';

export interface LoadedPriceList extends PriceListRule {
  id: string;
  name: string;
}

/** A price list with its fixed prices, for pricing lines. Archived lists cannot be chosen. */
export async function loadPriceList(tx: Tx, ctx: TenantCtx, id: string): Promise<LoadedPriceList> {
  const [list] = await tx
    .select()
    .from(priceLists)
    .where(and(eq(priceLists.tenantId, ctx.tenantId), eq(priceLists.id, id), eq(priceLists.active, true)));
  if (!list) throw badRequest('That price list does not exist any more');
  const items = await tx
    .select({
      productId: priceListItems.productId,
      minQuantity: priceListItems.minQuantity,
      price: priceListItems.price,
    })
    .from(priceListItems)
    .where(and(eq(priceListItems.tenantId, ctx.tenantId), eq(priceListItems.priceListId, id)));
  return { id: list.id, name: list.name, discount: list.discount, items };
}

/** The customer's own price list, when a quotation does not choose one. */
export async function partnerPriceListId(tx: Tx, ctx: TenantCtx, partnerId: string) {
  const [row] = await tx
    .select({ id: priceLists.id })
    .from(partners)
    .innerJoin(priceLists, and(eq(priceLists.id, partners.priceListId), eq(priceLists.active, true)))
    .where(and(eq(partners.tenantId, ctx.tenantId), eq(partners.id, partnerId)));
  return row?.id ?? null;
}

async function listPriceLists(tx: Tx, ctx: TenantCtx, ids?: string[]) {
  const where = [eq(priceLists.tenantId, ctx.tenantId), eq(priceLists.active, true)];
  if (ids) where.push(inArray(priceLists.id, ids));
  const lists = await tx
    .select({ id: priceLists.id, name: priceLists.name, discount: priceLists.discount })
    .from(priceLists)
    .where(and(...where))
    .orderBy(asc(priceLists.name));
  if (!lists.length) return [];
  const items = await tx
    .select({
      id: priceListItems.id,
      priceListId: priceListItems.priceListId,
      productId: priceListItems.productId,
      productName: products.name,
      minQuantity: priceListItems.minQuantity,
      price: priceListItems.price,
    })
    .from(priceListItems)
    .innerJoin(products, eq(products.id, priceListItems.productId))
    .where(
      and(
        eq(priceListItems.tenantId, ctx.tenantId),
        inArray(
          priceListItems.priceListId,
          lists.map((l) => l.id),
        ),
      ),
    )
    .orderBy(asc(products.name), asc(priceListItems.minQuantity));
  return lists.map((list) => ({ ...list, items: items.filter((i) => i.priceListId === list.id) }));
}

async function getPriceList(tx: Tx, ctx: TenantCtx, id: string) {
  const [list] = await listPriceLists(tx, ctx, [id]);
  if (!list) throw notFound('Price list');
  return list;
}

async function writeItems(tx: Tx, ctx: TenantCtx, id: string, input: PriceListInput) {
  const ids = [...new Set(input.items.map((i) => i.productId))];
  if (ids.length) {
    const found = await tx
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.tenantId, ctx.tenantId), inArray(products.id, ids)));
    if (found.length !== ids.length) throw badRequest('A product on the list was not found');
  }
  await tx
    .delete(priceListItems)
    .where(and(eq(priceListItems.tenantId, ctx.tenantId), eq(priceListItems.priceListId, id)));
  if (input.items.length)
    await tx.insert(priceListItems).values(
      input.items.map((i) => ({
        tenantId: ctx.tenantId,
        priceListId: id,
        productId: i.productId,
        minQuantity: String(i.minQuantity),
        price: String(i.price),
      })),
    );
}

export function priceListRoutes(app: FastifyInstance) {
  app.get('/sales/price-lists', { preHandler: requirePermission('sales.read') }, async (req) =>
    inTenant(req, async (tx, ctx) => ({ items: await listPriceLists(tx, ctx) })),
  );

  // Prices are a decision for the people who run the company, like the CRM's stages.
  app.post('/sales/price-lists', { preHandler: requirePermission('sales.setup') }, async (req, reply) => {
    const input = priceListSchema.parse(req.body);
    const list = await inTenant(req, async (tx, ctx) => {
      const [row] = await tx
        .insert(priceLists)
        .values({ tenantId: ctx.tenantId, name: input.name, discount: String(input.discount) })
        .returning({ id: priceLists.id });
      await writeItems(tx, ctx, row.id, input);
      await audit(tx, ctx, {
        action: 'create',
        entity: 'price_list',
        entityId: row.id,
        summary: `Price list ${input.name} created`,
      });
      return getPriceList(tx, ctx, row.id);
    });
    return reply.status(201).send(list);
  });

  app.put('/sales/price-lists/:id', { preHandler: requirePermission('sales.setup') }, async (req) => {
    const id = parseId(req);
    const input = priceListSchema.parse(req.body);
    return inTenant(req, async (tx, ctx) => {
      const [row] = await tx
        .update(priceLists)
        .set({ name: input.name, discount: String(input.discount) })
        .where(and(eq(priceLists.tenantId, ctx.tenantId), eq(priceLists.id, id), eq(priceLists.active, true)))
        .returning({ id: priceLists.id });
      if (!row) throw notFound('Price list');
      await writeItems(tx, ctx, id, input);
      await audit(tx, ctx, {
        action: 'update',
        entity: 'price_list',
        entityId: id,
        summary: `Price list ${input.name} changed`,
      });
      return getPriceList(tx, ctx, id);
    });
  });

  /** Archived, not deleted: quotations that used it keep showing its name. */
  app.delete('/sales/price-lists/:id', { preHandler: requirePermission('sales.setup') }, async (req) => {
    const id = parseId(req);
    return inTenant(req, async (tx, ctx) => {
      const [row] = await tx
        .update(priceLists)
        .set({ active: false })
        .where(and(eq(priceLists.tenantId, ctx.tenantId), eq(priceLists.id, id), eq(priceLists.active, true)))
        .returning({ name: priceLists.name });
      if (!row) throw notFound('Price list');
      await tx
        .update(partners)
        .set({ priceListId: null })
        .where(and(eq(partners.tenantId, ctx.tenantId), eq(partners.priceListId, id)));
      await audit(tx, ctx, {
        action: 'archive',
        entity: 'price_list',
        entityId: id,
        summary: `Price list ${row.name} removed`,
      });
      return { ok: true };
    });
  });
}
