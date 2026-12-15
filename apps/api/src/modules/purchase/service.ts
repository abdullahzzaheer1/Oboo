import type { OrderInput } from '@oboo/shared';
import { and, asc, eq, ne } from 'drizzle-orm';
import type { Tx } from '../../db/client';
import {
  invoices,
  partners,
  purchaseOrderLines,
  purchaseOrders,
  stockPickings,
  users,
} from '../../db/schema';
import { conflict, notFound } from '../../core/errors';
import {
  assertPartner,
  audit,
  lastPayment,
  lineRow,
  nextNumber,
  priceLines,
  sumPaid,
  tenantSettings,
  totalsOf,
} from '../../core/helpers';
import { companyToday } from '../../core/records';
import type { TenantCtx } from '../../core/tenancy';

export async function lockPurchaseOrder(tx: Tx, ctx: TenantCtx, id: string) {
  const [order] = await tx
    .select()
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.tenantId, ctx.tenantId), eq(purchaseOrders.id, id)))
    .for('update');
  if (!order) throw notFound('Purchase order');
  return order;
}

export async function getPurchaseOrder(tx: Tx, ctx: TenantCtx, id: string) {
  const [row] = await tx
    .select({ order: purchaseOrders, partnerName: partners.name, createdByName: users.name })
    .from(purchaseOrders)
    .innerJoin(partners, eq(partners.id, purchaseOrders.partnerId))
    .leftJoin(users, eq(users.id, purchaseOrders.createdBy))
    .where(and(eq(purchaseOrders.tenantId, ctx.tenantId), eq(purchaseOrders.id, id)));
  if (!row) throw notFound('Purchase order');
  const lines = await tx
    .select()
    .from(purchaseOrderLines)
    .where(and(eq(purchaseOrderLines.tenantId, ctx.tenantId), eq(purchaseOrderLines.orderId, id)))
    .orderBy(asc(purchaseOrderLines.sequence));
  const pickings = await tx
    .select({
      id: stockPickings.id,
      number: stockPickings.number,
      status: stockPickings.status,
      kind: stockPickings.kind,
      doneAt: stockPickings.doneAt,
    })
    .from(stockPickings)
    .where(and(eq(stockPickings.tenantId, ctx.tenantId), eq(stockPickings.purchaseOrderId, id)));
  const bills = await tx
    .select({
      id: invoices.id,
      number: invoices.number,
      status: invoices.status,
      paymentStatus: invoices.paymentStatus,
      amountTotal: invoices.amountTotal,
      amountPaid: invoices.amountPaid,
      invoiceDate: invoices.invoiceDate,
      paidOn: lastPayment,
    })
    .from(invoices)
    .where(and(eq(invoices.tenantId, ctx.tenantId), eq(invoices.purchaseOrderId, id)));
  return {
    ...row.order,
    partnerName: row.partnerName,
    createdByName: row.createdByName,
    amountPaid: sumPaid(bills),
    lines,
    pickings,
    invoices: bills,
  };
}

export async function createPurchaseOrder(tx: Tx, ctx: TenantCtx, input: OrderInput) {
  await assertPartner(tx, ctx, input.partnerId);
  const priced = await priceLines(tx, ctx, input.lines, 'cost');
  const settings = await tenantSettings(tx, ctx);
  const number = await nextNumber(tx, ctx, 'purchase.order', 'P');
  const [order] = await tx
    .insert(purchaseOrders)
    .values({
      tenantId: ctx.tenantId,
      number,
      partnerId: input.partnerId,
      orderDate: input.orderDate ?? (await companyToday(tx, ctx)),
      notes: input.notes,
      currency: settings.currency ?? 'USD',
      createdBy: ctx.userId,
      ...totalsOf(priced),
    })
    .returning({ id: purchaseOrders.id });
  await tx
    .insert(purchaseOrderLines)
    .values(priced.map((l) => ({ ...lineRow(l), tenantId: ctx.tenantId, orderId: order.id })));
  await audit(tx, ctx, {
    action: 'create',
    entity: 'purchase_order',
    entityId: order.id,
    summary: `Purchase request ${number} created`,
  });
  return getPurchaseOrder(tx, ctx, order.id);
}

export async function confirmPurchaseOrder(tx: Tx, ctx: TenantCtx, id: string) {
  const order = await lockPurchaseOrder(tx, ctx, id);
  if (!['draft', 'sent'].includes(order.status))
    throw conflict(`Order ${order.number} is already ${order.status}`);
  await tx
    .update(purchaseOrders)
    .set({ status: 'confirmed', confirmedAt: new Date(), billStatus: 'to_bill' })
    .where(and(eq(purchaseOrders.tenantId, ctx.tenantId), eq(purchaseOrders.id, id)));
  await audit(tx, ctx, {
    action: 'confirm',
    entity: 'purchase_order',
    entityId: id,
    summary: `Purchase order ${order.number} confirmed`,
  });
  await ctx.emit('purchase.order.confirmed', { orderId: id });
  return getPurchaseOrder(tx, ctx, id);
}

export async function cancelPurchaseOrder(tx: Tx, ctx: TenantCtx, id: string) {
  const order = await lockPurchaseOrder(tx, ctx, id);
  if (order.status === 'cancelled') throw conflict('Order is already cancelled');
  const [done] = await tx
    .select({ id: stockPickings.id })
    .from(stockPickings)
    .where(
      and(
        eq(stockPickings.tenantId, ctx.tenantId),
        eq(stockPickings.purchaseOrderId, id),
        eq(stockPickings.status, 'done'),
      ),
    )
    .limit(1);
  if (done) throw conflict('Goods were already received; create a return instead of cancelling');
  const [billed] = await tx
    .select({ id: invoices.id })
    .from(invoices)
    .where(
      and(
        eq(invoices.tenantId, ctx.tenantId),
        eq(invoices.purchaseOrderId, id),
        ne(invoices.status, 'cancelled'),
      ),
    )
    .limit(1);
  if (billed) throw conflict('Cancel the related vendor bill first');
  await tx
    .update(purchaseOrders)
    .set({ status: 'cancelled', billStatus: 'no', receiptStatus: 'no' })
    .where(and(eq(purchaseOrders.tenantId, ctx.tenantId), eq(purchaseOrders.id, id)));
  await audit(tx, ctx, {
    action: 'cancel',
    entity: 'purchase_order',
    entityId: id,
    summary: `Purchase order ${order.number} cancelled`,
  });
  await ctx.emit('purchase.order.cancelled', { orderId: id });
  return getPurchaseOrder(tx, ctx, id);
}
