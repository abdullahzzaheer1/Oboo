import { orderLineSchema, paymentSchema } from '@oboo/shared';
import { and, asc, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { accounts, invoices, journals, partners } from '../../db/schema';
import { requirePermission } from '../../core/auth/guards';
import { likePattern, listQuery, parseId, priceLines, tenantSettings } from '../../core/helpers';
import { companyToday, withNextFollowUp } from '../../core/records';
import { inTenant } from '../../core/tenancy';
import type { ServerModule } from '../types';
import { invoiceDocumentRoutes } from './documents';
import {
  createInvoice,
  getInvoice,
  listEntries,
  postInvoice,
  registerPayment,
  seedAccounting,
  trialBalance,
} from './service';

const invoiceQuery = listQuery.extend({
  kind: z.enum(['out_invoice', 'in_invoice']).optional(),
  status: z.enum(['draft', 'posted', 'cancelled']).optional(),
  show: z.enum(['drafts', 'to_pay', 'late', 'paid']).optional(),
  partnerId: z.uuid().optional(),
});

const left = sql`(${invoices.amountTotal} - ${invoices.amountPaid})`;
/** What an invoice is waiting for. `today` is the company's own day: an invoice is late the day after it was due. */
const waiting = (today: string) => {
  const open = and(eq(invoices.status, 'posted'), sql`${left} > 0`)!;
  return {
    drafts: eq(invoices.status, 'draft'),
    to_pay: open,
    late: and(open, sql`${invoices.dueDate} < ${today}::date`)!,
    paid: and(eq(invoices.status, 'posted'), sql`${left} <= 0`)!,
  };
};

const invoiceSchema = z.object({
  kind: z.enum(['out_invoice', 'in_invoice']),
  partnerId: z.uuid(),
  invoiceDate: z.iso.date().optional(),
  dueDate: z.iso.date().optional(),
  reference: z.string().trim().max(120).optional(),
  lines: z.array(orderLineSchema).min(1).max(500),
});

export const accountingModule: ServerModule = {
  key: 'accounting',
  requires: ['accounting'],
  install: seedAccounting,

  routes(app) {
    app.get('/accounting/accounts', { preHandler: requirePermission('accounting.read') }, async (req) =>
      inTenant(req, async (tx, ctx) => ({
        items: await tx
          .select()
          .from(accounts)
          .where(eq(accounts.tenantId, ctx.tenantId))
          .orderBy(asc(accounts.code)),
      })),
    );

    app.get('/accounting/journals', { preHandler: requirePermission('accounting.read') }, async (req) =>
      inTenant(req, async (tx, ctx) => ({
        items: await tx
          .select()
          .from(journals)
          .where(eq(journals.tenantId, ctx.tenantId))
          .orderBy(asc(journals.code)),
      })),
    );

    app.get('/accounting/invoices', { preHandler: requirePermission('accounting.read') }, async (req) => {
      const q = invoiceQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => {
        const where: SQL[] = [eq(invoices.tenantId, ctx.tenantId)];
        const ofKind = and(eq(invoices.tenantId, ctx.tenantId), q.kind && eq(invoices.kind, q.kind));
        const today = await companyToday(tx, ctx);
        const is = waiting(today);
        if (q.kind) where.push(eq(invoices.kind, q.kind));
        if (q.status) where.push(eq(invoices.status, q.status));
        if (q.show) where.push(is[q.show]);
        if (q.partnerId) where.push(eq(invoices.partnerId, q.partnerId));
        if (q.search)
          where.push(
            or(
              ilike(invoices.number, likePattern(q.search)),
              ilike(invoices.reference, likePattern(q.search)),
              ilike(partners.name, likePattern(q.search)),
            )!,
          );
        const items = await tx
          .select({
            id: invoices.id,
            number: invoices.number,
            kind: invoices.kind,
            partnerName: partners.name,
            status: invoices.status,
            paymentStatus: invoices.paymentStatus,
            invoiceDate: invoices.invoiceDate,
            dueDate: invoices.dueDate,
            amountTotal: invoices.amountTotal,
            amountPaid: invoices.amountPaid,
            currency: invoices.currency,
            /** Days until it is due. Below zero it is late. */
            dueIn: sql<number | null>`${invoices.dueDate} - ${today}::date`,
          })
          .from(invoices)
          .innerJoin(partners, eq(partners.id, invoices.partnerId))
          .where(and(...where))
          .orderBy(desc(invoices.createdAt))
          .limit(q.limit)
          .offset(q.offset);
        const { currency = 'USD' } = await tenantSettings(tx, ctx);
        const count = (what: SQL) => sql<number>`(count(*) filter (where ${what}))::int`;
        // Amounts in another currency can't be added up, so a total only has the company's own currency.
        const sum = (what: SQL) =>
          sql<string>`coalesce(sum(${left}) filter (where ${what} and ${invoices.currency} = ${currency}), 0)`;
        const [counts] = await tx
          .select({
            all: sql<number>`count(*)::int`,
            drafts: count(is.drafts),
            to_pay: count(is.to_pay),
            late: count(is.late),
            paid: count(is.paid),
            toPayAmount: sum(is.to_pay),
            lateAmount: sum(is.late),
          })
          .from(invoices)
          .where(ofKind);
        return { items: await withNextFollowUp(tx, ctx, 'invoice', items), counts };
      });
    });

    app.get('/accounting/invoices/:id', { preHandler: requirePermission('accounting.read') }, async (req) =>
      inTenant(req, (tx, ctx) => getInvoice(tx, ctx, parseId(req))),
    );

    app.post(
      '/accounting/invoices',
      { preHandler: requirePermission('accounting.write') },
      async (req, reply) => {
        const input = invoiceSchema.parse(req.body);
        const invoice = await inTenant(req, async (tx, ctx) => {
          const priced = await priceLines(
            tx,
            ctx,
            input.lines,
            input.kind === 'out_invoice' ? 'salePrice' : 'cost',
          );
          return createInvoice(tx, ctx, { ...input, lines: priced });
        });
        return reply.status(201).send(invoice);
      },
    );

    app.post(
      '/accounting/invoices/:id/post',
      { preHandler: requirePermission('accounting.write') },
      async (req) => inTenant(req, (tx, ctx) => postInvoice(tx, ctx, parseId(req))),
    );

    app.post(
      '/accounting/invoices/:id/payments',
      { preHandler: requirePermission('accounting.write') },
      async (req) => {
        const id = parseId(req);
        const input = paymentSchema.parse(req.body);
        return inTenant(req, (tx, ctx) => registerPayment(tx, ctx, id, input));
      },
    );

    app.get('/accounting/entries', { preHandler: requirePermission('accounting.read') }, async (req) => {
      const q = listQuery.parse(req.query);
      return inTenant(req, async (tx, ctx) => ({ items: await listEntries(tx, ctx, q.limit) }));
    });

    app.get('/accounting/trial-balance', { preHandler: requirePermission('accounting.read') }, async (req) =>
      inTenant(req, (tx, ctx) => trialBalance(tx, ctx)),
    );

    invoiceDocumentRoutes(app);
  },
};
