import type { OrderInput } from '@oboo/shared';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import type { Tx } from '../../db/client';
import {
  crmLeads,
  invoices,
  partners,
  priceLists,
  saleOrderLines,
  saleOrders,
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
import { loadPriceList, partnerPriceListId } from './prices';

/**
 * The price list a quotation uses: the one it chooses, none when it says null, and the customer's
 * own when it says nothing.
 */
async function chosenPriceList(tx: Tx, ctx: TenantCtx, input: OrderInput) {
  const id =
    input.priceListId === undefined ? await partnerPriceListId(tx, ctx, input.partnerId) : input.priceListId;
  return id ? loadPriceList(tx, ctx, id) : null;
}

export async function lockSaleOrder(tx: Tx, ctx: TenantCtx, id: string) {
  const [order] = await tx
    .select()
    .from(saleOrders)
    .where(and(eq(saleOrders.tenantId, ctx.tenantId), eq(saleOrders.id, id)))
    .for('update');
  if (!order) throw notFound('Sale order');
  return order;
}

export async function getSaleOrder(tx: Tx, ctx: TenantCtx, id: string) {
  const [order] = await tx
    .select({
      order: saleOrders,
      partnerName: partners.name,
      createdByName: users.name,
      priceListName: priceLists.name,
    })
    .from(saleOrders)
    .innerJoin(partners, eq(partners.id, saleOrders.partnerId))
    .leftJoin(users, eq(users.id, saleOrders.createdBy))
    .leftJoin(priceLists, eq(priceLists.id, saleOrders.priceListId))
    .where(and(eq(saleOrders.tenantId, ctx.tenantId), eq(saleOrders.id, id)));
  if (!order) throw notFound('Sale order');
  const lines = await tx
    .select()
    .from(saleOrderLines)
    .where(and(eq(saleOrderLines.tenantId, ctx.tenantId), eq(saleOrderLines.orderId, id)))
    .orderBy(asc(saleOrderLines.sequence));
  const pickings = await tx
    .select({
      id: stockPickings.id,
      number: stockPickings.number,
      status: stockPickings.status,
      kind: stockPickings.kind,
      doneAt: stockPickings.doneAt,
    })
    .from(stockPickings)
    .where(and(eq(stockPickings.tenantId, ctx.tenantId), eq(stockPickings.saleOrderId, id)));
  const linkedInvoices = await tx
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
    .where(and(eq(invoices.tenantId, ctx.tenantId), eq(invoices.saleOrderId, id)));
  const [lead] = order.order.leadId
    ? await tx
        .select({ title: crmLeads.title })
        .from(crmLeads)
        .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.id, order.order.leadId)))
    : [];
  return {
    ...order.order,
    partnerName: order.partnerName,
    createdByName: order.createdByName,
    priceListName: order.priceListName,
    leadTitle: lead?.title ?? null,
    amountPaid: sumPaid(linkedInvoices),
    lines,
    pickings,
    invoices: linkedInvoices,
  };
}

export async function createSaleOrder(
  tx: Tx,
  ctx: TenantCtx,
  input: OrderInput & { leadId?: string | null },
) {
  await assertPartner(tx, ctx, input.partnerId);
  const list = await chosenPriceList(tx, ctx, input);
  const priced = await priceLines(tx, ctx, input.lines, 'salePrice', list);
  const settings = await tenantSettings(tx, ctx);
  const number = await nextNumber(tx, ctx, 'sale.order', 'S');
  const [order] = await tx
    .insert(saleOrders)
    .values({
      tenantId: ctx.tenantId,
      number,
      partnerId: input.partnerId,
      leadId: input.leadId ?? null,
      priceListId: list?.id ?? null,
      orderDate: input.orderDate ?? (await companyToday(tx, ctx)),
      notes: input.notes,
      currency: settings.currency ?? 'USD',
      createdBy: ctx.userId,
      ...totalsOf(priced),
    })
    .returning({ id: saleOrders.id });
  await tx
    .insert(saleOrderLines)
    .values(priced.map((l) => ({ ...lineRow(l), tenantId: ctx.tenantId, orderId: order.id })));
  await audit(tx, ctx, {
    action: 'create',
    entity: 'sale_order',
    entityId: order.id,
    summary: `Quotation ${number} created`,
  });
  return getSaleOrder(tx, ctx, order.id);
}

/** Replace the lines of a quotation (only while it is still a draft/sent quotation). */
export async function updateSaleOrder(tx: Tx, ctx: TenantCtx, id: string, input: OrderInput) {
  const order = await lockSaleOrder(tx, ctx, id);
  if (!['draft', 'sent'].includes(order.status)) throw conflict('Only quotations can be edited');
  await assertPartner(tx, ctx, input.partnerId);
  // A quotation that keeps its price list may keep it even after the list was archived.
  const list =
    input.priceListId && input.priceListId === order.priceListId
      ? await loadPriceList(tx, ctx, input.priceListId).catch(() => null)
      : await chosenPriceList(tx, ctx, input);
  const priced = await priceLines(tx, ctx, input.lines, 'salePrice', list);
  await tx
    .delete(saleOrderLines)
    .where(and(eq(saleOrderLines.tenantId, ctx.tenantId), eq(saleOrderLines.orderId, id)));
  await tx
    .insert(saleOrderLines)
    .values(priced.map((l) => ({ ...lineRow(l), tenantId: ctx.tenantId, orderId: id })));
  await tx
    .update(saleOrders)
    .set({
      partnerId: input.partnerId,
      priceListId:
        input.priceListId && input.priceListId === order.priceListId ? order.priceListId : (list?.id ?? null),
      notes: input.notes,
      orderDate: input.orderDate ?? order.orderDate,
      ...totalsOf(priced),
    })
    .where(and(eq(saleOrders.tenantId, ctx.tenantId), eq(saleOrders.id, id)));
  await audit(tx, ctx, {
    action: 'update',
    entity: 'sale_order',
    entityId: id,
    summary: `Quotation ${order.number} updated`,
  });
  return getSaleOrder(tx, ctx, id);
}

export async function confirmSaleOrder(tx: Tx, ctx: TenantCtx, id: string) {
  const order = await lockSaleOrder(tx, ctx, id);
  if (!['draft', 'sent'].includes(order.status))
    throw conflict(`Order ${order.number} is already ${order.status}`);
  await tx
    .update(saleOrders)
    .set({ status: 'confirmed', confirmedAt: new Date(), invoiceStatus: 'to_invoice' })
    .where(and(eq(saleOrders.tenantId, ctx.tenantId), eq(saleOrders.id, id)));
  await audit(tx, ctx, {
    action: 'confirm',
    entity: 'sale_order',
    entityId: id,
    summary: `Sale order ${order.number} confirmed`,
  });
  await ctx.emit('sales.order.confirmed', { orderId: id });
  return getSaleOrder(tx, ctx, id);
}

export async function cancelSaleOrder(tx: Tx, ctx: TenantCtx, id: string) {
  const order = await lockSaleOrder(tx, ctx, id);
  if (order.status === 'cancelled') throw conflict('Order is already cancelled');
  const [done] = await tx
    .select({ id: stockPickings.id })
    .from(stockPickings)
    .where(
      and(
        eq(stockPickings.tenantId, ctx.tenantId),
        eq(stockPickings.saleOrderId, id),
        eq(stockPickings.status, 'done'),
      ),
    )
    .limit(1);
  if (done) throw conflict('Goods were already delivered; create a return instead of cancelling');
  const [posted] = await tx
    .select({ id: invoices.id })
    .from(invoices)
    .where(
      and(
        eq(invoices.tenantId, ctx.tenantId),
        eq(invoices.saleOrderId, id),
        ne(invoices.status, 'cancelled'),
      ),
    )
    .limit(1);
  if (posted) throw conflict('Cancel the related invoice first');
  await tx
    .update(saleOrders)
    .set({ status: 'cancelled', invoiceStatus: 'no', deliveryStatus: 'no' })
    .where(and(eq(saleOrders.tenantId, ctx.tenantId), eq(saleOrders.id, id)));
  await audit(tx, ctx, {
    action: 'cancel',
    entity: 'sale_order',
    entityId: id,
    summary: `Sale order ${order.number} cancelled`,
  });
  await ctx.emit('sales.order.cancelled', { orderId: id });
  return getSaleOrder(tx, ctx, id);
}

export async function markSaleOrdersSent(tx: Tx, ctx: TenantCtx, ids: string[]) {
  if (!ids.length) return;
  const sent = await tx
    .update(saleOrders)
    .set({ status: 'sent' })
    .where(
      and(eq(saleOrders.tenantId, ctx.tenantId), inArray(saleOrders.id, ids), eq(saleOrders.status, 'draft')),
    )
    .returning({ id: saleOrders.id, number: saleOrders.number });
  for (const order of sent)
    await audit(tx, ctx, {
      action: 'send',
      entity: 'sale_order',
      entityId: order.id,
      summary: `Quotation ${order.number} marked as sent`,
    });
}
