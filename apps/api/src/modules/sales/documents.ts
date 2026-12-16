/** A quotation or sales order on paper: its PDF, and sending it to the customer by email. */
import { sendDocumentSchema } from '@oboo/shared';
import type { FastifyInstance } from 'fastify';
import type { Tx } from '../../db/client';
import { requirePermission } from '../../core/auth/guards';
import { companyName, dayText, documentCustomer, emailPdf, sendPdf } from '../../core/documents';
import { conflict } from '../../core/errors';
import { addDays, audit, parseId } from '../../core/helpers';
import { documentPdf, pdfMoney, type PdfInput } from '../../core/pdf';
import { inTenant, type TenantCtx } from '../../core/tenancy';
import { getSaleOrder, markSaleOrdersSent } from './service';

/** How long a quotation's prices hold. */
export const QUOTATION_DAYS = 30;

export async function orderPaper(tx: Tx, ctx: TenantCtx, id: string) {
  const order = await getSaleOrder(tx, ctx, id);
  const quotation = ['draft', 'sent'].includes(order.status);
  const validUntil = addDays(order.orderDate, QUOTATION_DAYS);
  const facts: PdfInput['facts'] = [[quotation ? 'Quotation date' : 'Order date', dayText(order.orderDate)]];
  if (quotation) facts.push(['Valid until', dayText(validUntil)]);
  if (order.confirmedAt) facts.push(['Confirmed', dayText(order.confirmedAt.toISOString())]);
  if (order.priceListName) facts.push(['Prices', order.priceListName]);
  const input: PdfInput = {
    title: order.status === 'cancelled' ? 'Cancelled order' : quotation ? 'Quotation' : 'Sales order',
    number: order.number,
    company: await companyName(tx, ctx),
    customer: await documentCustomer(tx, ctx, order.partnerId),
    facts,
    currency: order.currency,
    lines: order.lines,
    totals: { untaxed: order.amountUntaxed, tax: order.amountTax, total: order.amountTotal },
    notes: order.notes,
    closing: quotation
      ? `These prices hold until ${dayText(validUntil)}. Answer this email or call us to place the order.`
      : order.status === 'cancelled'
        ? 'This order was cancelled.'
        : 'Thank you for your order.',
  };
  return { order, input };
}

export function orderDocumentRoutes(app: FastifyInstance) {
  app.get('/sales/orders/:id/pdf', { preHandler: requirePermission('sales.read') }, async (req, reply) => {
    const { input } = await inTenant(req, (tx, ctx) => orderPaper(tx, ctx, parseId(req)));
    return sendPdf(req, reply, await documentPdf(input), input);
  });

  app.post(
    '/sales/orders/:id/email',
    {
      preHandler: requirePermission('sales.write'),
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    },
    async (req) => {
      const id = parseId(req);
      const body = sendDocumentSchema.parse(req.body);
      const { order, input } = await inTenant(req, (tx, ctx) => orderPaper(tx, ctx, id));
      if (order.status === 'cancelled') throw conflict('A cancelled order cannot be sent');
      const pdf = await documentPdf(input);
      await emailPdf(req, {
        pdf,
        input,
        to: body.to,
        subject: body.subject,
        message:
          body.message ??
          `Hello ${input.customer.name},\n\nPlease find our ${input.title.toLowerCase()} ${order.number} for ${pdfMoney(order.amountTotal, order.currency)} attached.\n\nKind regards,\n${input.company}`,
      });
      return inTenant(req, async (tx, ctx) => {
        await markSaleOrdersSent(tx, ctx, [id]);
        await audit(tx, ctx, {
          action: 'email',
          entity: 'sale_order',
          entityId: id,
          summary: `${input.title} ${order.number} emailed to ${body.to}`,
        });
        return getSaleOrder(tx, ctx, id);
      });
    },
  );
}
