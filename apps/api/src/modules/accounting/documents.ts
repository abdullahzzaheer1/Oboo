/** A customer invoice on paper: its PDF, and sending it to the customer by email. */
import { sendDocumentSchema } from '@oboo/shared';
import type { FastifyInstance } from 'fastify';
import type { Tx } from '../../db/client';
import { requirePermission } from '../../core/auth/guards';
import { companyName, dayText, documentCustomer, emailPdf, sendPdf } from '../../core/documents';
import { badRequest, conflict } from '../../core/errors';
import { audit, parseId } from '../../core/helpers';
import { documentPdf, pdfMoney, type PdfInput } from '../../core/pdf';
import { inTenant, type TenantCtx } from '../../core/tenancy';
import { getInvoice } from './service';

export async function invoicePaper(tx: Tx, ctx: TenantCtx, id: string) {
  const invoice = await getInvoice(tx, ctx, id);
  if (invoice.kind !== 'out_invoice') throw badRequest('Only customer invoices have a PDF');
  const draft = invoice.status === 'draft';
  const facts: PdfInput['facts'] = [['Invoice date', dayText(invoice.invoiceDate)]];
  if (invoice.dueDate) facts.push(['Please pay by', dayText(invoice.dueDate)]);
  if (invoice.reference) facts.push(['Your order', invoice.reference]);
  const paid = invoice.paymentStatus === 'paid';
  const input: PdfInput = {
    title: draft ? 'Draft invoice' : invoice.status === 'cancelled' ? 'Cancelled invoice' : 'Invoice',
    number: invoice.number ?? 'Draft',
    company: await companyName(tx, ctx),
    customer: await documentCustomer(tx, ctx, invoice.partnerId),
    facts,
    currency: invoice.currency,
    lines: invoice.lines,
    totals: {
      untaxed: invoice.amountUntaxed,
      tax: invoice.amountTax,
      total: invoice.amountTotal,
      paid: invoice.amountPaid,
    },
    closing: draft
      ? 'This is a draft. The final invoice gets its number when it is posted.'
      : invoice.status === 'cancelled'
        ? 'This invoice was cancelled. Nothing is owed on it.'
        : paid
          ? 'Paid in full. Thank you!'
          : invoice.dueDate
            ? `Please pay by ${dayText(invoice.dueDate)}, quoting ${invoice.number}. Thank you!`
            : `Please quote ${invoice.number} when you pay. Thank you!`,
  };
  return { invoice, input };
}

export function invoiceDocumentRoutes(app: FastifyInstance) {
  app.get(
    '/accounting/invoices/:id/pdf',
    { preHandler: requirePermission('accounting.read') },
    async (req, reply) => {
      const { input } = await inTenant(req, (tx, ctx) => invoicePaper(tx, ctx, parseId(req)));
      return sendPdf(req, reply, await documentPdf(input), input);
    },
  );

  app.post(
    '/accounting/invoices/:id/email',
    {
      preHandler: requirePermission('accounting.write'),
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    },
    async (req) => {
      const id = parseId(req);
      const body = sendDocumentSchema.parse(req.body);
      const { invoice, input } = await inTenant(req, (tx, ctx) => invoicePaper(tx, ctx, id));
      if (invoice.status !== 'posted') throw conflict('Post the invoice before sending it');
      await emailPdf(req, {
        pdf: await documentPdf(input),
        input,
        to: body.to,
        subject: body.subject,
        message:
          body.message ??
          `Hello ${input.customer.name},\n\nPlease find invoice ${invoice.number} for ${pdfMoney(invoice.amountTotal, invoice.currency)} attached.\n\nKind regards,\n${input.company}`,
      });
      return inTenant(req, async (tx, ctx) => {
        await audit(tx, ctx, {
          action: 'email',
          entity: 'invoice',
          entityId: id,
          summary: `Invoice ${invoice.number} emailed to ${body.to}`,
        });
        return getInvoice(tx, ctx, id);
      });
    },
  );
}
