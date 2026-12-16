import {
  fromCents,
  lineSubtotalCents,
  listPrice,
  taxCents,
  toCents,
  type OrderLineInput,
  type PriceListRule,
} from '@oboo/shared';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { queryRows, type Tx } from '../db/client';
import { auditLogs, partners, products, sequences, tenants, type TenantSettings } from '../db/schema';
import { badRequest } from './errors';
import type { TenantCtx } from './tenancy';

// ---------- request parsing ----------

export const idParams = z.object({ id: z.uuid() });
export const parseId = (req: FastifyRequest) => idParams.parse(req.params).id;

export const listQuery = z.object({
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const queryBool = z
  .enum(['true', 'false'])
  .transform((v) => v === 'true')
  .optional();

/**
 * Validate a PATCH body: only the keys the client actually sent are returned, so schema defaults
 * and "empty -> null" transforms never overwrite fields that were not part of the request.
 */
export function parsePatch<S extends z.ZodObject>(schema: S, body: unknown): Partial<z.output<S>> {
  const raw = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const parsed = schema.partial().parse(raw) as Record<string, unknown>;
  const keys = Object.keys(raw).filter((k) => k in schema.shape);
  return Object.fromEntries(keys.map((k) => [k, parsed[k]])) as Partial<z.output<S>>;
}

/** ILIKE pattern with the user's input escaped (so "%" and "_" match literally). */
export const likePattern = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Add days to a "2026-12-31" date. */
export const addDays = (isoDate: string, days: number) =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

// ---------- tenant data helpers ----------

export async function tenantSettings(tx: Tx, ctx: TenantCtx): Promise<TenantSettings> {
  const [row] = await tx
    .select({ settings: tenants.settings })
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId));
  return row?.settings ?? {};
}

/** Today's date in the company's time zone. A zone name that PostgreSQL doesn't know counts as UTC. */
export async function companyDay(tx: Tx, timezone = 'UTC'): Promise<{ zone: string; today: string }> {
  const dayIn = async (db: Tx, zone: string) => {
    const [row] = await queryRows<{ today: string }>(
      db,
      sql`select to_char(now() at time zone ${zone}::text, 'YYYY-MM-DD') as today`,
    );
    return { zone, today: row.today };
  };
  try {
    // A savepoint, so that a bad name doesn't spoil the transaction around it.
    return await tx.transaction((savepoint) => dayIn(savepoint, timezone));
  } catch {
    return dayIn(tx, 'UTC');
  }
}

/**
 * Next document number for a per-tenant sequence, e.g. nextNumber(tx, ctx, 'sale.order', 'S').
 * Atomic (single UPSERT), safe under concurrency: the row lock serializes concurrent callers.
 */
export async function nextNumber(
  tx: Tx,
  ctx: TenantCtx,
  code: string,
  prefix: string,
  padding = 5,
): Promise<string> {
  const [row] = await tx
    .insert(sequences)
    .values({ tenantId: ctx.tenantId, code, prefix, padding, nextValue: 2 })
    .onConflictDoUpdate({
      target: [sequences.tenantId, sequences.code],
      set: { nextValue: sql`${sequences.nextValue} + 1` },
    })
    .returning({ prefix: sequences.prefix, padding: sequences.padding, nextValue: sequences.nextValue });
  return `${row.prefix}${String(row.nextValue - 1).padStart(row.padding, '0')}`;
}

export async function audit(
  tx: Tx,
  ctx: TenantCtx,
  entry: { action: string; entity: string; entityId?: string | null; summary?: string; changes?: unknown },
): Promise<void> {
  await tx.insert(auditLogs).values({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId ?? null,
    summary: entry.summary ?? null,
    changes: entry.changes ?? null,
  });
}

/** The fields that really changed, for the activity log. A form sends all of them, also the untouched ones. */
export function changedFields<T extends object>(before: T, after: T, input: object): Partial<T> {
  const keys = (Object.keys(input) as (keyof T)[]).filter((key) => before[key] !== after[key]);
  return Object.fromEntries(keys.map((key) => [key, after[key]])) as Partial<T>;
}

/** What was paid on the invoices of an order. Table names are written out: it stands inside a subquery. */
export const paidOnInvoices = (order: 'sale_order' | 'purchase_order') =>
  sql<string>`coalesce((
    select sum(i.amount_paid) from invoices i
    where i.tenant_id = ${sql.raw(`${order}s`)}.tenant_id and i.${sql.raw(`${order}_id`)} = ${sql.raw(`${order}s`)}.id
      and i.status <> 'cancelled'
  ), 0)`;

/** The same for an order whose invoices are already read. */
export const sumPaid = (invoices: { status: string; amountPaid: string }[]) =>
  fromCents(
    invoices.filter((i) => i.status !== 'cancelled').reduce((sum, i) => sum + toCents(i.amountPaid), 0),
  );

/** The day of the last payment on an invoice, or null. */
export const lastPayment = sql<string | null>`(
  select max(p.date)::text from payments p where p.tenant_id = invoices.tenant_id and p.invoice_id = invoices.id
)`;

export async function assertPartner(tx: Tx, ctx: TenantCtx, partnerId: string) {
  const [partner] = await tx
    .select({ id: partners.id, name: partners.name })
    .from(partners)
    .where(and(eq(partners.tenantId, ctx.tenantId), eq(partners.id, partnerId), eq(partners.active, true)));
  if (!partner) throw badRequest('Contact not found');
  return partner;
}

// ---------- pricing (shared by sales, purchase and invoicing) ----------

export interface PricedLine {
  productId: string | null;
  productType: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  /** A percentage off the line, already taken out of subtotalCents. */
  discount: number;
  subtotalCents: number;
  taxCents: number;
  sequence: number;
}

/**
 * Fill defaults from products (price, tax, description) and compute exact line amounts. With a
 * price list, a line that leaves its price or discount out gets them from the list.
 */
export async function priceLines(
  tx: Tx,
  ctx: TenantCtx,
  lines: OrderLineInput[],
  priceField: 'salePrice' | 'cost',
  list?: PriceListRule | null,
): Promise<PricedLine[]> {
  const ids = [...new Set(lines.map((l) => l.productId).filter((v): v is string => !!v))];
  const found = ids.length
    ? await tx
        .select()
        .from(products)
        .where(and(eq(products.tenantId, ctx.tenantId), inArray(products.id, ids)))
    : [];
  const byId = new Map(found.map((p) => [p.id, p]));

  return lines.map((line, i) => {
    const product = line.productId ? byId.get(line.productId) : undefined;
    if (line.productId && !product) throw badRequest(`Line ${i + 1}: product not found`);
    const listed = listPrice(list, product?.id, line.quantity, product?.[priceField] ?? 0);
    const unitPrice = line.unitPrice ?? listed.unitPrice;
    const taxRate = line.taxRate ?? Number(product?.taxRate ?? 0);
    const discount = line.discount ?? (line.unitPrice === undefined ? listed.discount : 0);
    const subtotal = lineSubtotalCents(line.quantity, unitPrice, discount);
    return {
      productId: product?.id ?? null,
      productType: product?.type ?? null,
      description: line.description || product?.name || 'Item',
      quantity: line.quantity,
      unitPrice,
      taxRate,
      discount,
      subtotalCents: subtotal,
      taxCents: taxCents(subtotal, taxRate),
      sequence: (i + 1) * 10,
    };
  });
}

export function totalsOf(lines: Pick<PricedLine, 'subtotalCents' | 'taxCents'>[]) {
  const untaxed = lines.reduce((s, l) => s + l.subtotalCents, 0);
  const tax = lines.reduce((s, l) => s + l.taxCents, 0);
  return {
    amountUntaxed: fromCents(untaxed),
    amountTax: fromCents(tax),
    amountTotal: fromCents(untaxed + tax),
  };
}

export const lineRow = (l: PricedLine) => ({
  productId: l.productId,
  description: l.description,
  quantity: String(l.quantity),
  unitPrice: String(l.unitPrice),
  taxRate: String(l.taxRate),
  discount: String(l.discount),
  subtotal: fromCents(l.subtotalCents),
  sequence: l.sequence,
});
