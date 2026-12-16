import { fromMilli, toMilli } from '@oboo/shared';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from '../../db/client';
import {
  partners,
  products,
  stockLocations,
  stockMoves,
  stockPickings,
  stockQuants,
  warehouses,
} from '../../db/schema';
import { badRequest, conflict, notFound } from '../../core/errors';
import { audit, nextNumber, tenantSettings } from '../../core/helpers';
import type { TenantCtx } from '../../core/tenancy';

export type LocationKind = 'internal' | 'supplier' | 'customer' | 'inventory_loss' | 'production';

export async function seedInventory(tx: Tx, ctx: TenantCtx) {
  const [existing] = await tx
    .select({ id: warehouses.id })
    .from(warehouses)
    .where(eq(warehouses.tenantId, ctx.tenantId))
    .limit(1);
  if (existing) return;
  const [wh] = await tx
    .insert(warehouses)
    .values({ tenantId: ctx.tenantId, code: 'WH', name: 'Main warehouse' })
    .returning({ id: warehouses.id });
  await tx.insert(stockLocations).values([
    { tenantId: ctx.tenantId, warehouseId: wh.id, name: 'WH/Stock', kind: 'internal' },
    { tenantId: ctx.tenantId, name: 'Partners/Vendors', kind: 'supplier' },
    { tenantId: ctx.tenantId, name: 'Partners/Customers', kind: 'customer' },
    { tenantId: ctx.tenantId, name: 'Virtual/Inventory adjustment', kind: 'inventory_loss' },
  ]);
}

export async function getLocation(tx: Tx, ctx: TenantCtx, kind: LocationKind) {
  const [loc] = await tx
    .select()
    .from(stockLocations)
    .where(
      and(
        eq(stockLocations.tenantId, ctx.tenantId),
        eq(stockLocations.kind, kind),
        eq(stockLocations.active, true),
      ),
    )
    .orderBy(asc(stockLocations.createdAt))
    .limit(1);
  if (!loc) throw conflict(`No ${kind} stock location is configured`);
  return loc;
}

async function addToQuant(tx: Tx, ctx: TenantCtx, productId: string, locationId: string, deltaMilli: number) {
  await tx
    .insert(stockQuants)
    .values({ tenantId: ctx.tenantId, productId, locationId, quantity: fromMilli(deltaMilli) })
    .onConflictDoUpdate({
      target: [stockQuants.tenantId, stockQuants.productId, stockQuants.locationId],
      set: { quantity: sql`${stockQuants.quantity} + excluded.quantity`, updatedAt: new Date() },
    });
}

/** Locked read of the quantity at a location (blocks concurrent validations of the same stock). */
async function lockedQuantity(
  tx: Tx,
  ctx: TenantCtx,
  productId: string,
  locationId: string,
): Promise<number> {
  const [row] = await tx
    .select({ quantity: stockQuants.quantity })
    .from(stockQuants)
    .where(
      and(
        eq(stockQuants.tenantId, ctx.tenantId),
        eq(stockQuants.productId, productId),
        eq(stockQuants.locationId, locationId),
      ),
    )
    .for('update');
  return toMilli(row?.quantity ?? 0);
}

export async function createPicking(
  tx: Tx,
  ctx: TenantCtx,
  input: {
    kind: 'receipt' | 'delivery';
    partnerId: string | null;
    origin: string | null;
    saleOrderId?: string | null;
    purchaseOrderId?: string | null;
    sourceLocationId: string;
    destLocationId: string;
    lines: { productId: string; description: string | null; quantity: string | number }[];
  },
) {
  const number = await nextNumber(
    tx,
    ctx,
    `stock.${input.kind}`,
    input.kind === 'receipt' ? 'WH/IN/' : 'WH/OUT/',
  );
  const [picking] = await tx
    .insert(stockPickings)
    .values({
      tenantId: ctx.tenantId,
      number,
      kind: input.kind,
      status: 'ready',
      partnerId: input.partnerId,
      origin: input.origin,
      saleOrderId: input.saleOrderId ?? null,
      purchaseOrderId: input.purchaseOrderId ?? null,
      sourceLocationId: input.sourceLocationId,
      destLocationId: input.destLocationId,
    })
    .returning();
  await tx.insert(stockMoves).values(
    input.lines.map((l) => ({
      tenantId: ctx.tenantId,
      pickingId: picking.id,
      productId: l.productId,
      description: l.description,
      quantity: String(l.quantity),
      sourceLocationId: input.sourceLocationId,
      destLocationId: input.destLocationId,
    })),
  );
  await audit(tx, ctx, {
    action: 'create',
    entity: 'transfer',
    entityId: picking.id,
    summary: `Transfer ${number} created from ${input.origin ?? 'manual'}`,
  });
  return picking;
}

/**
 * Validate a transfer: every move is applied to the quant balances atomically. Stock leaving an
 * internal location is checked under a row lock, so two concurrent deliveries can never both
 * consume the same units (unless the tenant explicitly allows negative stock).
 */
export async function validatePicking(tx: Tx, ctx: TenantCtx, id: string) {
  const [picking] = await tx
    .select()
    .from(stockPickings)
    .where(and(eq(stockPickings.tenantId, ctx.tenantId), eq(stockPickings.id, id)))
    .for('update');
  if (!picking) throw notFound('Transfer');
  if (picking.status !== 'ready') throw conflict(`Transfer ${picking.number} is ${picking.status}`);

  const moves = await tx
    .select({ move: stockMoves, productName: products.name, productType: products.type })
    .from(stockMoves)
    .innerJoin(products, eq(products.id, stockMoves.productId))
    .where(
      and(
        eq(stockMoves.tenantId, ctx.tenantId),
        eq(stockMoves.pickingId, id),
        eq(stockMoves.status, 'draft'),
      ),
    )
    .orderBy(asc(stockMoves.productId)); // deterministic lock order prevents deadlocks
  const locationIds = [...new Set(moves.flatMap(({ move }) => [move.sourceLocationId, move.destLocationId]))];
  const locations = locationIds.length
    ? await tx
        .select({ id: stockLocations.id, kind: stockLocations.kind })
        .from(stockLocations)
        .where(and(eq(stockLocations.tenantId, ctx.tenantId), inArray(stockLocations.id, locationIds)))
    : [];
  const kindOf = new Map(locations.map((l) => [l.id, l.kind]));
  const { allowNegativeStock = false } = await tenantSettings(tx, ctx);

  for (const { move, productName, productType } of moves) {
    if (productType !== 'storable') continue; // consumables move without stock tracking
    const qty = toMilli(move.quantity);
    if (kindOf.get(move.sourceLocationId) === 'internal') {
      const available = await lockedQuantity(tx, ctx, move.productId, move.sourceLocationId);
      if (!allowNegativeStock && available < qty) {
        throw conflict(
          `Not enough stock for ${productName}: ${Number(fromMilli(available))} available, ${Number(fromMilli(qty))} required`,
          {
            productId: move.productId,
          },
        );
      }
      await addToQuant(tx, ctx, move.productId, move.sourceLocationId, -qty);
    }
    if (kindOf.get(move.destLocationId) === 'internal') {
      await addToQuant(tx, ctx, move.productId, move.destLocationId, qty);
    }
  }

  const now = new Date();
  await tx
    .update(stockMoves)
    .set({ status: 'done', doneAt: now })
    .where(
      and(
        eq(stockMoves.tenantId, ctx.tenantId),
        eq(stockMoves.pickingId, id),
        eq(stockMoves.status, 'draft'),
      ),
    );
  await tx
    .update(stockPickings)
    .set({ status: 'done', doneAt: now })
    .where(and(eq(stockPickings.tenantId, ctx.tenantId), eq(stockPickings.id, id)));
  await audit(tx, ctx, {
    action: 'validate',
    entity: 'transfer',
    entityId: id,
    summary: `Transfer ${picking.number} validated`,
  });
  await ctx.emit('inventory.transfer.done', { pickingId: id });
  return getPicking(tx, ctx, id);
}

export async function cancelPicking(tx: Tx, ctx: TenantCtx, id: string) {
  const [picking] = await tx
    .select()
    .from(stockPickings)
    .where(and(eq(stockPickings.tenantId, ctx.tenantId), eq(stockPickings.id, id)))
    .for('update');
  if (!picking) throw notFound('Transfer');
  if (picking.status === 'done') throw conflict('A validated transfer cannot be cancelled');
  if (picking.status === 'cancelled') return getPicking(tx, ctx, id);
  await tx
    .update(stockMoves)
    .set({ status: 'cancelled' })
    .where(and(eq(stockMoves.tenantId, ctx.tenantId), eq(stockMoves.pickingId, id)));
  await tx
    .update(stockPickings)
    .set({ status: 'cancelled' })
    .where(and(eq(stockPickings.tenantId, ctx.tenantId), eq(stockPickings.id, id)));
  await audit(tx, ctx, {
    action: 'cancel',
    entity: 'transfer',
    entityId: id,
    summary: `Transfer ${picking.number} cancelled`,
  });
  return getPicking(tx, ctx, id);
}

export async function getPicking(tx: Tx, ctx: TenantCtx, id: string) {
  const [row] = await tx
    .select({ picking: stockPickings, partnerName: partners.name })
    .from(stockPickings)
    .leftJoin(partners, eq(partners.id, stockPickings.partnerId))
    .where(and(eq(stockPickings.tenantId, ctx.tenantId), eq(stockPickings.id, id)));
  if (!row) throw notFound('Transfer');
  const moves = await tx
    .select({
      id: stockMoves.id,
      productId: stockMoves.productId,
      productName: products.name,
      uom: products.uom,
      description: stockMoves.description,
      quantity: stockMoves.quantity,
      status: stockMoves.status,
    })
    .from(stockMoves)
    .innerJoin(products, eq(products.id, stockMoves.productId))
    .where(and(eq(stockMoves.tenantId, ctx.tenantId), eq(stockMoves.pickingId, id)))
    .orderBy(asc(products.name));
  return { ...row.picking, partnerName: row.partnerName, moves };
}

/** Physical count: set the on-hand quantity, recording the difference as an adjustment move. */
export async function adjustStock(
  tx: Tx,
  ctx: TenantCtx,
  input: { productId: string; countedQuantity: number; locationId?: string },
) {
  const [product] = await tx
    .select()
    .from(products)
    .where(and(eq(products.tenantId, ctx.tenantId), eq(products.id, input.productId)));
  if (!product) throw badRequest('Product not found');
  if (product.type !== 'storable') throw badRequest('Only storable products have stock levels');
  const location = input.locationId
    ? (
        await tx
          .select()
          .from(stockLocations)
          .where(
            and(
              eq(stockLocations.tenantId, ctx.tenantId),
              eq(stockLocations.id, input.locationId),
              eq(stockLocations.kind, 'internal'),
            ),
          )
      )[0]
    : await getLocation(tx, ctx, 'internal');
  if (!location) throw badRequest('Location not found');
  const loss = await getLocation(tx, ctx, 'inventory_loss');

  const current = await lockedQuantity(tx, ctx, product.id, location.id);
  const diff = toMilli(input.countedQuantity) - current;
  if (diff !== 0) {
    await tx.insert(stockMoves).values({
      tenantId: ctx.tenantId,
      productId: product.id,
      description: 'Inventory adjustment',
      quantity: fromMilli(Math.abs(diff)),
      sourceLocationId: diff > 0 ? loss.id : location.id,
      destLocationId: diff > 0 ? location.id : loss.id,
      status: 'done',
      doneAt: new Date(),
    });
    await addToQuant(tx, ctx, product.id, location.id, diff);
    await audit(tx, ctx, {
      action: 'adjust',
      entity: 'product',
      entityId: product.id,
      summary: `Stock of ${product.name} set to ${input.countedQuantity} (${diff > 0 ? '+' : ''}${diff / 1000})`,
    });
  }
  return { productId: product.id, locationId: location.id, quantity: fromMilli(current + diff) };
}

/** Active storable products with what is on hand, incoming and outgoing (ready transfers). */
function stockRows(tx: Tx, ctx: TenantCtx) {
  const pending = (direction: 'source' | 'dest') => sql<string>`coalesce((
    select sum(m.quantity) from stock_moves m
    join stock_locations l on l.id = m.${sql.raw(direction === 'source' ? 'source_location_id' : 'dest_location_id')}
    where m.tenant_id = products.tenant_id and m.product_id = products.id and m.status = 'draft' and l.kind = 'internal'
  ), 0)`;
  return tx
    .select({
      productId: products.id,
      name: products.name,
      sku: products.sku,
      uom: products.uom,
      lowStockLevel: products.lowStockLevel,
      onHand: sql<string>`coalesce((
        select sum(q.quantity) from stock_quants q
        join stock_locations l on l.id = q.location_id
        where q.tenant_id = products.tenant_id and q.product_id = products.id and l.kind = 'internal'
      ), 0)`.as('on_hand'),
      incoming: pending('dest').as('incoming'),
      outgoing: pending('source').as('outgoing'),
    })
    .from(products)
    .where(
      and(eq(products.tenantId, ctx.tenantId), eq(products.type, 'storable'), eq(products.active, true)),
    );
}

/**
 * The stock figures, with what is still for sale and whether that is low.
 *
 * What counts is the stock that is not yet promised to a customer (on hand minus outgoing). A product is
 * low when that is at or under its own low stock level. Without a level it is only low once it has run
 * out, and a new product that was never in stock has not run out.
 */
function stockWithLow(tx: Tx, ctx: TenantCtx) {
  const s = stockRows(tx, ctx).as('s');
  const available = sql<string>`(${s.onHand} - ${s.outgoing})`;
  const everStocked = sql`exists (
    select 1 from stock_quants q where q.tenant_id = ${ctx.tenantId} and q.product_id = ${s.productId}
  )`;
  const low = sql<boolean>`(case when ${s.lowStockLevel} is not null then ${available} <= ${s.lowStockLevel}
    else ${available} < 0 or (${available} = 0 and ${everStocked}) end)`;
  return { s, available, low };
}

/** Stock overview per storable product, by name. */
export async function stockOverview(tx: Tx, ctx: TenantCtx) {
  const { s, available, low } = stockWithLow(tx, ctx);
  return tx
    .select({
      productId: s.productId,
      name: s.name,
      sku: s.sku,
      uom: s.uom,
      lowStockLevel: s.lowStockLevel,
      onHand: s.onHand,
      incoming: s.incoming,
      outgoing: s.outgoing,
      available,
      low,
    })
    .from(s)
    .orderBy(asc(s.name));
}

/** Products that are running low, the emptiest first, and how many there are in total. */
export async function lowStock(tx: Tx, ctx: TenantCtx, limit: number) {
  const { s, available, low } = stockWithLow(tx, ctx);
  const rows = await tx
    .select({
      productId: s.productId,
      name: s.name,
      uom: s.uom,
      available,
      lowStockLevel: s.lowStockLevel,
      incoming: s.incoming,
      outgoing: s.outgoing,
      total: sql<number>`(count(*) over ())::int`,
    })
    .from(s)
    .where(low)
    .orderBy(
      // A row above zero is only here because of its level, so the level is not zero.
      sql`case when ${available} > 0 then ${available} / ${s.lowStockLevel} else 0 end`,
      asc(s.name),
    )
    .limit(limit);
  return { count: rows[0]?.total ?? 0, items: rows.map(({ total: _, ...item }) => item) };
}

/** The virtual place where parts go into production and finished goods come from. */
async function productionLocation(tx: Tx, ctx: TenantCtx) {
  const [found] = await tx
    .select()
    .from(stockLocations)
    .where(
      and(
        eq(stockLocations.tenantId, ctx.tenantId),
        eq(stockLocations.kind, 'production'),
        eq(stockLocations.active, true),
      ),
    )
    .limit(1);
  if (found) return found;
  const [made] = await tx
    .insert(stockLocations)
    .values({ tenantId: ctx.tenantId, name: 'Virtual/Production', kind: 'production' })
    .returning();
  return made;
}

/**
 * Move stock of storable products in or out of the main stock at once, as done moves. Taking out
 * more than is on hand is refused with the product's name, so nothing goes below zero.
 */
export async function moveStock(
  tx: Tx,
  ctx: TenantCtx,
  input: {
    direction: 'in' | 'out';
    other: 'customer' | 'production';
    description: string;
    lines: { productId: string; quantity: number }[];
  },
) {
  const stock = await getLocation(tx, ctx, 'internal');
  const other =
    input.other === 'production' ? await productionLocation(tx, ctx) : await getLocation(tx, ctx, 'customer');
  const ids = [...new Set(input.lines.map((l) => l.productId))];
  if (!ids.length) return;
  const found = await tx
    .select({ id: products.id, name: products.name, type: products.type, uom: products.uom })
    .from(products)
    .where(and(eq(products.tenantId, ctx.tenantId), inArray(products.id, ids)));
  const byId = new Map(found.map((p) => [p.id, p]));
  // Add up repeated products, so the stock check sees the whole amount.
  const totals = new Map<string, number>();
  for (const l of input.lines) totals.set(l.productId, (totals.get(l.productId) ?? 0) + toMilli(l.quantity));
  for (const [productId, milli] of totals) {
    const product = byId.get(productId);
    if (!product) throw badRequest('Product not found');
    if (product.type !== 'storable' || milli <= 0) continue;
    if (input.direction === 'out') {
      const onHand = await lockedQuantity(tx, ctx, productId, stock.id);
      if (onHand < milli)
        throw conflict(
          `Not enough ${product.name}: ${milli / 1000} needed, ${onHand / 1000} ${product.uom} in stock`,
        );
    }
    await tx.insert(stockMoves).values({
      tenantId: ctx.tenantId,
      productId,
      description: input.description,
      quantity: fromMilli(milli),
      sourceLocationId: input.direction === 'out' ? stock.id : other.id,
      destLocationId: input.direction === 'out' ? other.id : stock.id,
      status: 'done',
      doneAt: new Date(),
    });
    await addToQuant(tx, ctx, productId, stock.id, input.direction === 'out' ? -milli : milli);
  }
}

/** What is on hand in the main stock, per product. */
export async function onHand(tx: Tx, ctx: TenantCtx, productIds: string[]) {
  if (!productIds.length) return new Map<string, number>();
  const stock = await getLocation(tx, ctx, 'internal');
  const rows = await tx
    .select({ productId: stockQuants.productId, quantity: stockQuants.quantity })
    .from(stockQuants)
    .where(
      and(
        eq(stockQuants.tenantId, ctx.tenantId),
        eq(stockQuants.locationId, stock.id),
        inArray(stockQuants.productId, productIds),
      ),
    );
  return new Map(rows.map((r) => [r.productId, Number(r.quantity)]));
}
