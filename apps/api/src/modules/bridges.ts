/**
 * Bridges connect two apps when (and only when) both are installed for a tenant - the same idea
 * as "glue" modules in other ERPs, implemented here with domain events and guarded routes.
 * Apps stay independent: sales never imports inventory, inventory never imports sales.
 */
import { quotationFromLeadSchema, taxCents, toCents } from '@oboo/shared';
import { and, asc, eq, inArray, notInArray } from 'drizzle-orm';
import {
  crmLeads,
  partners,
  posOrderLines,
  posOrders,
  products,
  purchaseOrderLines,
  purchaseOrders,
  saleOrderLines,
  saleOrders,
  stockPickings,
} from '../db/schema';
import type { Tx } from '../db/client';
import { requirePermission } from '../core/auth/guards';
import { badRequest, conflict, notFound } from '../core/errors';
import { audit, parseId } from '../core/helpers';
import { inTenant, type TenantCtx } from '../core/tenancy';
import { createInvoice, orderLinesToPriced, postInvoice, registerPayment } from './accounting/service';
import { winDeal } from './crm/service';
import { cancelPicking, createPicking, getLocation } from './inventory/service';
import { lockPurchaseOrder } from './purchase/service';
import { createSaleOrder, lockSaleOrder } from './sales/service';
import type { ServerModule } from './types';

type OrderLinkColumn = typeof stockPickings.saleOrderId | typeof stockPickings.purchaseOrderId;

async function openPickingCount(tx: Tx, ctx: TenantCtx, column: OrderLinkColumn, orderId: string) {
  const rows = await tx
    .select({ id: stockPickings.id })
    .from(stockPickings)
    .where(
      and(
        eq(stockPickings.tenantId, ctx.tenantId),
        eq(column, orderId),
        notInArray(stockPickings.status, ['done', 'cancelled']),
      ),
    );
  return rows.length;
}

async function cancelOpenPickings(tx: Tx, ctx: TenantCtx, column: OrderLinkColumn, orderId: string) {
  const open = await tx
    .select({ id: stockPickings.id })
    .from(stockPickings)
    .where(
      and(
        eq(stockPickings.tenantId, ctx.tenantId),
        eq(column, orderId),
        inArray(stockPickings.status, ['draft', 'ready']),
      ),
    );
  for (const p of open) await cancelPicking(tx, ctx, p.id);
}

/** Lines of an order that move physical goods (services are never delivered). */
async function deliverableLines(
  tx: Tx,
  ctx: TenantCtx,
  table: typeof saleOrderLines | typeof purchaseOrderLines,
  orderId: string,
) {
  return tx
    .select({ productId: products.id, description: table.description, quantity: table.quantity })
    .from(table)
    .innerJoin(products, eq(products.id, table.productId))
    .where(
      and(
        eq(table.tenantId, ctx.tenantId),
        eq(table.orderId, orderId),
        inArray(products.type, ['storable', 'consumable']),
      ),
    )
    .orderBy(asc(table.sequence));
}

/** Sales + Inventory: confirmed orders create deliveries; validated deliveries update the order. */
export const saleStockBridge: ServerModule = {
  key: 'sale_stock',
  requires: ['sales', 'inventory'],
  events(bus) {
    bus.on('sales.order.confirmed', 'sale_stock', ['sales', 'inventory'], async (tx, ctx, { orderId }) => {
      const [order] = await tx
        .select()
        .from(saleOrders)
        .where(and(eq(saleOrders.tenantId, ctx.tenantId), eq(saleOrders.id, orderId)));
      const lines = await deliverableLines(tx, ctx, saleOrderLines, orderId);
      if (!order || !lines.length) return;
      const [stock, customers] = [
        await getLocation(tx, ctx, 'internal'),
        await getLocation(tx, ctx, 'customer'),
      ];
      await createPicking(tx, ctx, {
        kind: 'delivery',
        partnerId: order.partnerId,
        origin: order.number,
        saleOrderId: order.id,
        sourceLocationId: stock.id,
        destLocationId: customers.id,
        lines: lines.map((l) => ({
          productId: l.productId,
          description: l.description,
          quantity: l.quantity,
        })),
      });
      await tx
        .update(saleOrders)
        .set({ deliveryStatus: 'pending' })
        .where(and(eq(saleOrders.tenantId, ctx.tenantId), eq(saleOrders.id, orderId)));
    });

    bus.on(
      'inventory.transfer.done',
      'sale_stock',
      ['sales', 'inventory'],
      async (tx, ctx, { pickingId }) => {
        const [picking] = await tx
          .select()
          .from(stockPickings)
          .where(and(eq(stockPickings.tenantId, ctx.tenantId), eq(stockPickings.id, pickingId)));
        if (!picking?.saleOrderId) return;
        if ((await openPickingCount(tx, ctx, stockPickings.saleOrderId, picking.saleOrderId)) === 0) {
          await tx
            .update(saleOrders)
            .set({ deliveryStatus: 'done' })
            .where(and(eq(saleOrders.tenantId, ctx.tenantId), eq(saleOrders.id, picking.saleOrderId)));
        }
      },
    );

    bus.on('sales.order.cancelled', 'sale_stock', ['sales', 'inventory'], async (tx, ctx, { orderId }) =>
      cancelOpenPickings(tx, ctx, stockPickings.saleOrderId, orderId),
    );
  },
};

/** Purchase + Inventory: confirmed purchase orders create receipts. */
export const purchaseStockBridge: ServerModule = {
  key: 'purchase_stock',
  requires: ['purchase', 'inventory'],
  events(bus) {
    bus.on(
      'purchase.order.confirmed',
      'purchase_stock',
      ['purchase', 'inventory'],
      async (tx, ctx, { orderId }) => {
        const [order] = await tx
          .select()
          .from(purchaseOrders)
          .where(and(eq(purchaseOrders.tenantId, ctx.tenantId), eq(purchaseOrders.id, orderId)));
        const lines = await deliverableLines(tx, ctx, purchaseOrderLines, orderId);
        if (!order || !lines.length) return;
        const [vendors, stock] = [
          await getLocation(tx, ctx, 'supplier'),
          await getLocation(tx, ctx, 'internal'),
        ];
        await createPicking(tx, ctx, {
          kind: 'receipt',
          partnerId: order.partnerId,
          origin: order.number,
          purchaseOrderId: order.id,
          sourceLocationId: vendors.id,
          destLocationId: stock.id,
          lines: lines.map((l) => ({
            productId: l.productId,
            description: l.description,
            quantity: l.quantity,
          })),
        });
        await tx
          .update(purchaseOrders)
          .set({ receiptStatus: 'pending' })
          .where(and(eq(purchaseOrders.tenantId, ctx.tenantId), eq(purchaseOrders.id, orderId)));
      },
    );

    bus.on(
      'inventory.transfer.done',
      'purchase_stock',
      ['purchase', 'inventory'],
      async (tx, ctx, { pickingId }) => {
        const [picking] = await tx
          .select()
          .from(stockPickings)
          .where(and(eq(stockPickings.tenantId, ctx.tenantId), eq(stockPickings.id, pickingId)));
        if (!picking?.purchaseOrderId) return;
        if ((await openPickingCount(tx, ctx, stockPickings.purchaseOrderId, picking.purchaseOrderId)) === 0) {
          await tx
            .update(purchaseOrders)
            .set({ receiptStatus: 'done' })
            .where(
              and(eq(purchaseOrders.tenantId, ctx.tenantId), eq(purchaseOrders.id, picking.purchaseOrderId)),
            );
        }
      },
    );

    bus.on(
      'purchase.order.cancelled',
      'purchase_stock',
      ['purchase', 'inventory'],
      async (tx, ctx, { orderId }) => cancelOpenPickings(tx, ctx, stockPickings.purchaseOrderId, orderId),
    );
  },
};

/** Sales + Accounting: invoice a confirmed order (ordered quantities). */
export const saleAccountBridge: ServerModule = {
  key: 'sale_account',
  requires: ['sales', 'accounting'],
  routes(app) {
    app.post(
      '/sales/orders/:id/invoice',
      { preHandler: requirePermission('sales.write') },
      async (req, reply) => {
        const id = parseId(req);
        const invoice = await inTenant(req, async (tx, ctx) => {
          const order = await lockSaleOrder(tx, ctx, id);
          if (order.status !== 'confirmed') throw conflict('Confirm the order before invoicing it');
          if (order.invoiceStatus !== 'to_invoice')
            throw conflict(`Order ${order.number} is already invoiced`);
          const lines = await tx
            .select()
            .from(saleOrderLines)
            .where(and(eq(saleOrderLines.tenantId, ctx.tenantId), eq(saleOrderLines.orderId, id)))
            .orderBy(asc(saleOrderLines.sequence));
          const created = await createInvoice(tx, ctx, {
            kind: 'out_invoice',
            partnerId: order.partnerId,
            lines: orderLinesToPriced(lines),
            reference: order.number,
            saleOrderId: order.id,
          });
          await tx
            .update(saleOrders)
            .set({ invoiceStatus: 'invoiced' })
            .where(and(eq(saleOrders.tenantId, ctx.tenantId), eq(saleOrders.id, id)));
          return created;
        });
        return reply.status(201).send(invoice);
      },
    );
  },
};

/** Purchase + Accounting: create the vendor bill for a confirmed purchase order. */
export const purchaseAccountBridge: ServerModule = {
  key: 'purchase_account',
  requires: ['purchase', 'accounting'],
  routes(app) {
    app.post(
      '/purchase/orders/:id/bill',
      { preHandler: requirePermission('purchase.write') },
      async (req, reply) => {
        const id = parseId(req);
        const bill = await inTenant(req, async (tx, ctx) => {
          const order = await lockPurchaseOrder(tx, ctx, id);
          if (order.status !== 'confirmed') throw conflict('Confirm the order before billing it');
          if (order.billStatus !== 'to_bill') throw conflict(`Order ${order.number} is already billed`);
          const lines = await tx
            .select()
            .from(purchaseOrderLines)
            .where(and(eq(purchaseOrderLines.tenantId, ctx.tenantId), eq(purchaseOrderLines.orderId, id)))
            .orderBy(asc(purchaseOrderLines.sequence));
          const created = await createInvoice(tx, ctx, {
            kind: 'in_invoice',
            partnerId: order.partnerId,
            lines: orderLinesToPriced(lines),
            reference: order.number,
            purchaseOrderId: order.id,
          });
          await tx
            .update(purchaseOrders)
            .set({ billStatus: 'billed' })
            .where(and(eq(purchaseOrders.tenantId, ctx.tenantId), eq(purchaseOrders.id, id)));
          return created;
        });
        return reply.status(201).send(bill);
      },
    );
  },
};

/** CRM + Sales: turn an opportunity into a quotation (creating the customer if needed). */
export const saleCrmBridge: ServerModule = {
  key: 'sale_crm',
  requires: ['crm', 'sales'],
  /** The customer said yes to the quotation of a deal: the deal is won. */
  events(bus) {
    bus.on('sales.order.confirmed', 'sale_crm', ['crm', 'sales'], async (tx, ctx, { orderId }) => {
      const [order] = await tx
        .select({ number: saleOrders.number, leadId: saleOrders.leadId })
        .from(saleOrders)
        .where(and(eq(saleOrders.tenantId, ctx.tenantId), eq(saleOrders.id, orderId)));
      if (!order?.leadId) return;
      const [lead] = await tx
        .select({ title: crmLeads.title, status: crmLeads.status })
        .from(crmLeads)
        .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.id, order.leadId)));
      if (!lead || lead.status === 'won') return;
      await winDeal(
        tx,
        ctx,
        order.leadId,
        `Deal "${lead.title}" won: quotation ${order.number} was confirmed`,
      );
    });
  },
  routes(app) {
    app.post(
      '/crm/leads/:id/quotation',
      { preHandler: requirePermission('sales.write') },
      async (req, reply) => {
        const id = parseId(req);
        const { lines } = quotationFromLeadSchema.parse(req.body ?? {});
        const order = await inTenant(req, async (tx, ctx) => {
          const [lead] = await tx
            .select()
            .from(crmLeads)
            .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.id, id)));
          if (!lead) throw notFound('Deal');
          let partnerId = lead.partnerId;
          if (!partnerId) {
            if (!lead.contactName) throw badRequest('Add a customer or contact name to the deal first');
            const [partner] = await tx
              .insert(partners)
              .values({
                tenantId: ctx.tenantId,
                name: lead.contactName,
                email: lead.email,
                phone: lead.phone,
                createdBy: ctx.userId,
              })
              .returning({ id: partners.id });
            partnerId = partner.id;
            await tx
              .update(crmLeads)
              .set({ partnerId })
              .where(and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.id, id)));
            await audit(tx, ctx, {
              action: 'convert',
              entity: 'lead',
              entityId: id,
              summary: `Customer ${lead.contactName} created from the deal`,
            });
          }
          const quoteLines = lines.length
            ? lines
            : [{ description: lead.title, quantity: 1, unitPrice: Number(lead.expectedRevenue) }];
          const quotation = await createSaleOrder(tx, ctx, {
            partnerId,
            leadId: lead.id,
            notes: null,
            lines: quoteLines,
          });
          await audit(tx, ctx, {
            action: 'quote',
            entity: 'lead',
            entityId: id,
            summary: `Quotation ${quotation.number} made from "${lead.title}"`,
          });
          return quotation;
        });
        return reply.status(201).send(order);
      },
    );
  },
};

/** The contact counter sales without a named customer are booked to. */
async function walkInCustomer(tx: Tx, ctx: TenantCtx) {
  const name = 'Walk-in customer';
  const [found] = await tx
    .select({ id: partners.id })
    .from(partners)
    .where(and(eq(partners.tenantId, ctx.tenantId), eq(partners.name, name)))
    .limit(1);
  if (found) return found.id;
  const [made] = await tx
    .insert(partners)
    .values({ tenantId: ctx.tenantId, name, kind: 'person' })
    .returning({ id: partners.id });
  return made.id;
}

/** Point of Sale + Accounting: each counter sale becomes a posted invoice, paid in cash or by card. */
export const posAccountBridge: ServerModule = {
  key: 'pos_account',
  requires: ['pos', 'accounting'],
  events(bus) {
    bus.on('pos.order.paid', 'pos_account', ['pos', 'accounting'], async (tx, ctx, { orderId }) => {
      const [order] = await tx
        .select()
        .from(posOrders)
        .where(and(eq(posOrders.tenantId, ctx.tenantId), eq(posOrders.id, orderId)));
      if (!order) return;
      const lines = await tx
        .select()
        .from(posOrderLines)
        .where(and(eq(posOrderLines.tenantId, ctx.tenantId), eq(posOrderLines.orderId, orderId)))
        .orderBy(asc(posOrderLines.sequence));
      const invoice = await createInvoice(tx, ctx, {
        kind: 'out_invoice',
        partnerId: order.partnerId ?? (await walkInCustomer(tx, ctx)),
        reference: order.number,
        lines: lines.map((l) => {
          const subtotalCents = toCents(l.subtotal);
          return {
            productId: l.productId,
            productType: null,
            description: l.description,
            quantity: Number(l.quantity),
            unitPrice: Number(l.unitPrice),
            taxRate: Number(l.taxRate),
            discount: 0,
            subtotalCents,
            taxCents: taxCents(subtotalCents, l.taxRate),
            sequence: l.sequence,
          };
        }),
      });
      await postInvoice(tx, ctx, invoice.id);
      if (toCents(order.amountTotal) > 0)
        await registerPayment(tx, ctx, invoice.id, {
          amount: Number(order.amountTotal),
          method: order.payment === 'cash' ? 'cash' : 'bank',
        });
    });
  },
};

export const bridges = [
  posAccountBridge,
  saleStockBridge,
  purchaseStockBridge,
  saleAccountBridge,
  purchaseAccountBridge,
  saleCrmBridge,
];
