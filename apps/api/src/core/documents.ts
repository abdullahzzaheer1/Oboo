/** What quotations and invoices share on their way to a customer: the PDF answer and the email. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '../db/client';
import { partners, tenants } from '../db/schema';
import { AppError, notFound } from './errors';
import { documentEmail, sendEmail } from './mail';
import { pdfFileName, type PdfInput } from './pdf';
import type { TenantCtx } from './tenancy';

export const pdfQuery = z.object({ download: z.enum(['0', '1']).optional() });

export async function companyName(tx: Tx, ctx: TenantCtx) {
  const [row] = await tx.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, ctx.tenantId));
  return row?.name ?? '';
}

/** Who a document is for, as its paper shows it. */
export async function documentCustomer(tx: Tx, ctx: TenantCtx, partnerId: string) {
  const [partner] = await tx
    .select({
      name: partners.name,
      street: partners.street,
      city: partners.city,
      zip: partners.zip,
      country: partners.country,
      email: partners.email,
      taxId: partners.taxId,
    })
    .from(partners)
    .where(and(eq(partners.tenantId, ctx.tenantId), eq(partners.id, partnerId)));
  if (!partner) throw notFound('Contact');
  return partner;
}

/** "Dec 16, 2026": a day as the customer reads it, whatever the server's time zone. */
export const dayText = (isoDate: string) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${isoDate.slice(0, 10)}T00:00:00Z`),
  );

/** Answers with a PDF: shown in the browser, or saved as a file with ?download=1. */
export function sendPdf(req: FastifyRequest, reply: FastifyReply, pdf: Buffer, input: PdfInput) {
  const { download } = pdfQuery.parse(req.query);
  const name = pdfFileName(input.title, input.number);
  return reply
    .header('Content-Type', 'application/pdf')
    .header('Content-Disposition', `${download === '1' ? 'attachment' : 'inline'}; filename="${name}"`)
    .header('Cache-Control', 'private, no-store')
    .send(pdf);
}

/** Emails a document's PDF. Throws a clear error when the email service refuses it. */
export async function emailPdf(
  req: FastifyRequest,
  o: { pdf: Buffer; input: PdfInput; to: string; subject: string; message: string },
) {
  const auth = req.auth!;
  try {
    await sendEmail(
      req.server,
      documentEmail({
        to: o.to,
        replyTo: auth.email,
        subject: o.subject,
        message: o.message,
        company: o.input.company,
        attachment: {
          filename: pdfFileName(o.input.title, o.input.number),
          contentType: 'application/pdf',
          content: o.pdf,
        },
      }),
    );
  } catch (err) {
    req.log.error({ err }, 'Document email failed');
    throw new AppError(502, 'mail_failed', 'The email could not be sent. Try again in a few minutes.');
  }
}
