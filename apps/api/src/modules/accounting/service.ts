/**
 * Invoicing and double-entry bookkeeping.
 *
 * NOTE: the seeded chart of accounts is a generic starter, not a legal chart for any country.
 * Localization (charts, tax rules, e-invoicing, fiscal reports) is a roadmap item and needs review
 * by an accountant for each market before real-world use.
 */
import { fromCents, taxCents, toCents } from '@oboo/shared';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from '../../db/client';
import {
  accounts,
  invoiceLines,
  invoices,
  journalEntries,
  journalLines,
  journals,
  partners,
  payments,
  users,
} from '../../db/schema';
import { badRequest, conflict, notFound } from '../../core/errors';
import {
  addDays,
  assertPartner,
  audit,
  nextNumber,
  tenantSettings,
  totalsOf,
  type PricedLine,
} from '../../core/helpers';
import { companyToday } from '../../core/records';
import type { TenantCtx } from '../../core/tenancy';

type AccountRole =
  'bank' | 'cash' | 'receivable' | 'payable' | 'tax_in' | 'tax_out' | 'revenue' | 'expense' | 'equity';

const STARTER_CHART: { code: string; name: string; type: string; role: AccountRole | null }[] = [
  { code: '1000', name: 'Bank', type: 'asset', role: 'bank' },
  { code: '1010', name: 'Cash', type: 'asset', role: 'cash' },
  { code: '1100', name: 'Accounts receivable', type: 'asset', role: 'receivable' },
  { code: '1200', name: 'Tax receivable', type: 'asset', role: 'tax_in' },
  { code: '1300', name: 'Inventory', type: 'asset', role: null },
  { code: '2000', name: 'Accounts payable', type: 'liability', role: 'payable' },
  { code: '2100', name: 'Tax payable', type: 'liability', role: 'tax_out' },
  { code: '3000', name: "Owner's equity", type: 'equity', role: 'equity' },
  { code: '4000', name: 'Sales revenue', type: 'income', role: 'revenue' },
  { code: '5000', name: 'Purchases and cost of goods sold', type: 'expense', role: 'expense' },
  { code: '6000', name: 'Operating expenses', type: 'expense', role: null },
];

const STARTER_JOURNALS: { code: string; name: string; type: string; role: AccountRole | null }[] = [
  { code: 'SAL', name: 'Customer invoices', type: 'sale', role: 'revenue' },
  { code: 'PUR', name: 'Vendor bills', type: 'purchase', role: 'expense' },
  { code: 'BNK', name: 'Bank', type: 'bank', role: 'bank' },
  { code: 'CSH', name: 'Cash', type: 'cash', role: 'cash' },
  { code: 'MISC', name: 'Miscellaneous operations', type: 'general', role: null },
];

export async function seedAccounting(tx: Tx, ctx: TenantCtx) {
  const [existing] = await tx
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.tenantId, ctx.tenantId))
    .limit(1);
  if (existing) return;
  const created = await tx
    .insert(accounts)
    .values(STARTER_CHART.map((a) => ({ ...a, tenantId: ctx.tenantId })))
    .returning({ id: accounts.id, role: accounts.role });
  const byRole = new Map(created.map((a) => [a.role, a.id]));
  await tx.insert(journals).values(
    STARTER_JOURNALS.map((j) => ({
      tenantId: ctx.tenantId,
      code: j.code,
      name: j.name,
      type: j.type,
      defaultAccountId: j.role ? (byRole.get(j.role) ?? null) : null,
    })),
  );
}

async function accountByRole(tx: Tx, ctx: TenantCtx, role: AccountRole) {
  const [account] = await tx
    .select()
    .from(accounts)
    .where(and(eq(accounts.tenantId, ctx.tenantId), eq(accounts.role, role)));
  if (!account) throw conflict(`No account is configured for "${role}"`);
  return account;
}

async function journalByCode(tx: Tx, ctx: TenantCtx, code: string) {
  const [journal] = await tx
    .select()
    .from(journals)
    .where(and(eq(journals.tenantId, ctx.tenantId), eq(journals.code, code)));
  if (!journal) throw conflict(`Journal ${code} is not configured`);
  return journal;
}

interface EntryLine {
  accountId: string;
  partnerId: string | null;
  label: string;
  debitCents: number;
  creditCents: number;
}

/** Write a posted journal entry. The database rejects it at COMMIT if it does not balance. */
async function postEntry(
  tx: Tx,
  ctx: TenantCtx,
  input: {
    journalId: string;
    journalCode: string;
    date: string;
    reference: string;
    invoiceId?: string;
    paymentId?: string;
    lines: EntryLine[];
  },
) {
  const lines = input.lines.filter((l) => l.debitCents > 0 || l.creditCents > 0);
  const debit = lines.reduce((s, l) => s + l.debitCents, 0);
  const credit = lines.reduce((s, l) => s + l.creditCents, 0);
  if (debit !== credit || debit === 0)
    throw conflict(`Unbalanced entry: debit ${fromCents(debit)} vs credit ${fromCents(credit)}`);

  const year = input.date.slice(0, 4);
  const number = await nextNumber(
    tx,
    ctx,
    `entry.${input.journalCode}.${year}`,
    `${input.journalCode}/${year}/`,
  );
  const [entry] = await tx
    .insert(journalEntries)
    .values({
      tenantId: ctx.tenantId,
      journalId: input.journalId,
      number,
      date: input.date,
      reference: input.reference,
      invoiceId: input.invoiceId ?? null,
      paymentId: input.paymentId ?? null,
    })
    .returning({ id: journalEntries.id });
  await tx.insert(journalLines).values(
    lines.map((l) => ({
      tenantId: ctx.tenantId,
      entryId: entry.id,
      accountId: l.accountId,
      partnerId: l.partnerId,
      label: l.label,
      debit: fromCents(l.debitCents),
      credit: fromCents(l.creditCents),
    })),
  );
  await tx
    .update(journalEntries)
    .set({ status: 'posted', postedAt: new Date() })
    .where(and(eq(journalEntries.tenantId, ctx.tenantId), eq(journalEntries.id, entry.id)));
  return { id: entry.id, number };
}

export async function createInvoice(
  tx: Tx,
  ctx: TenantCtx,
  input: {
    kind: 'out_invoice' | 'in_invoice';
    partnerId: string;
    lines: PricedLine[];
    invoiceDate?: string;
    dueDate?: string;
    reference?: string | null;
    saleOrderId?: string;
    purchaseOrderId?: string;
  },
) {
  await assertPartner(tx, ctx, input.partnerId);
  if (!input.lines.length) throw badRequest('An invoice needs at least one line');
  const account = await accountByRole(tx, ctx, input.kind === 'out_invoice' ? 'revenue' : 'expense');
  const settings = await tenantSettings(tx, ctx);
  const [invoice] = await tx
    .insert(invoices)
    .values({
      tenantId: ctx.tenantId,
      kind: input.kind,
      partnerId: input.partnerId,
      invoiceDate: input.invoiceDate ?? (await companyToday(tx, ctx)),
      dueDate: input.dueDate ?? null,
      reference: input.reference ?? null,
      currency: settings.currency ?? 'USD',
      saleOrderId: input.saleOrderId ?? null,
      purchaseOrderId: input.purchaseOrderId ?? null,
      createdBy: ctx.userId,
      ...totalsOf(input.lines),
    })
    .returning({ id: invoices.id });
  await tx.insert(invoiceLines).values(
    input.lines.map((l) => ({
      tenantId: ctx.tenantId,
      invoiceId: invoice.id,
      productId: l.productId,
      accountId: account.id,
      description: l.description,
      quantity: String(l.quantity),
      unitPrice: String(l.unitPrice),
      taxRate: String(l.taxRate),
      discount: String(l.discount),
      subtotal: fromCents(l.subtotalCents),
      sequence: l.sequence,
    })),
  );
  await audit(tx, ctx, {
    action: 'create',
    entity: 'invoice',
    entityId: invoice.id,
    summary: `Draft ${input.kind === 'out_invoice' ? 'invoice' : 'bill'} created`,
  });
  return getInvoice(tx, ctx, invoice.id);
}

/** Lines stored on an order, converted back to priced lines (amounts are already final). */
export function orderLinesToPriced(
  lines: {
    productId: string | null;
    description: string;
    quantity: string;
    unitPrice: string;
    taxRate: string;
    discount: string;
    subtotal: string;
    sequence: number;
  }[],
): PricedLine[] {
  return lines.map((l) => {
    const subtotalCents = toCents(l.subtotal);
    return {
      productId: l.productId,
      productType: null,
      description: l.description,
      quantity: Number(l.quantity),
      unitPrice: Number(l.unitPrice),
      taxRate: Number(l.taxRate),
      discount: Number(l.discount),
      subtotalCents,
      taxCents: taxCents(subtotalCents, l.taxRate),
      sequence: l.sequence,
    };
  });
}

export async function postInvoice(tx: Tx, ctx: TenantCtx, id: string) {
  const [invoice] = await tx
    .select()
    .from(invoices)
    .where(and(eq(invoices.tenantId, ctx.tenantId), eq(invoices.id, id)))
    .for('update');
  if (!invoice) throw notFound('Invoice');
  if (invoice.status !== 'draft') throw conflict(`Invoice is already ${invoice.status}`);

  const lines = await tx
    .select()
    .from(invoiceLines)
    .where(and(eq(invoiceLines.tenantId, ctx.tenantId), eq(invoiceLines.invoiceId, id)))
    .orderBy(asc(invoiceLines.sequence));
  if (!lines.length) throw badRequest('An invoice needs at least one line');
  const priced = orderLinesToPriced(lines);
  const totals = totalsOf(priced);
  const isSale = invoice.kind === 'out_invoice';
  const year = invoice.invoiceDate.slice(0, 4);
  const number = await nextNumber(
    tx,
    ctx,
    `invoice.${invoice.kind}.${year}`,
    `${isSale ? 'INV' : 'BILL'}/${year}/`,
  );

  // Revenue/expense lines grouped by account, then tax, then the receivable/payable counterpart.
  const byAccount = new Map<string, number>();
  for (const [i, l] of lines.entries())
    byAccount.set(l.accountId, (byAccount.get(l.accountId) ?? 0) + priced[i].subtotalCents);
  const taxTotal = toCents(totals.amountTax);
  const grandTotal = toCents(totals.amountTotal);
  const counterpart = await accountByRole(tx, ctx, isSale ? 'receivable' : 'payable');
  const taxAccount = await accountByRole(tx, ctx, isSale ? 'tax_out' : 'tax_in');
  const side = (cents: number, debit: boolean) => ({
    debitCents: debit ? cents : 0,
    creditCents: debit ? 0 : cents,
  });

  const entryLines: EntryLine[] = [
    { accountId: counterpart.id, partnerId: invoice.partnerId, label: number, ...side(grandTotal, isSale) },
    ...[...byAccount.entries()].map(([accountId, cents]) => ({
      accountId,
      partnerId: invoice.partnerId,
      label: number,
      ...side(cents, !isSale),
    })),
    {
      accountId: taxAccount.id,
      partnerId: invoice.partnerId,
      label: `${number} tax`,
      ...side(taxTotal, !isSale),
    },
  ];

  const journal = await journalByCode(tx, ctx, isSale ? 'SAL' : 'PUR');
  const entry = await postEntry(tx, ctx, {
    journalId: journal.id,
    journalCode: journal.code,
    date: invoice.invoiceDate,
    reference: number,
    invoiceId: id,
    lines: entryLines,
  });
  await tx
    .update(invoices)
    .set({
      status: 'posted',
      number,
      postedAt: new Date(),
      dueDate: invoice.dueDate ?? addDays(invoice.invoiceDate, 30),
      ...totals,
    })
    .where(and(eq(invoices.tenantId, ctx.tenantId), eq(invoices.id, id)));
  await audit(tx, ctx, {
    action: 'post',
    entity: 'invoice',
    entityId: id,
    summary: `${isSale ? 'Invoice' : 'Bill'} ${number} posted (${entry.number})`,
  });
  return getInvoice(tx, ctx, id);
}

export async function registerPayment(
  tx: Tx,
  ctx: TenantCtx,
  invoiceId: string,
  input: { amount: number; date?: string; method: 'bank' | 'cash' },
) {
  const [invoice] = await tx
    .select()
    .from(invoices)
    .where(and(eq(invoices.tenantId, ctx.tenantId), eq(invoices.id, invoiceId)))
    .for('update');
  if (!invoice) throw notFound('Invoice');
  if (invoice.status !== 'posted') throw conflict('Only posted invoices can be paid');
  const residual = toCents(invoice.amountTotal) - toCents(invoice.amountPaid);
  const amount = toCents(input.amount);
  if (residual <= 0) throw conflict('This invoice is already paid');
  if (amount > residual) throw badRequest(`Amount exceeds the amount due (${fromCents(residual)})`);

  const inbound = invoice.kind === 'out_invoice';
  const date = input.date ?? (await companyToday(tx, ctx));
  const journal = await journalByCode(tx, ctx, input.method === 'cash' ? 'CSH' : 'BNK');
  const liquidity = await accountByRole(tx, ctx, input.method === 'cash' ? 'cash' : 'bank');
  const counterpart = await accountByRole(tx, ctx, inbound ? 'receivable' : 'payable');
  const number = await nextNumber(tx, ctx, 'payment', 'PAY/');
  const [payment] = await tx
    .insert(payments)
    .values({
      tenantId: ctx.tenantId,
      number,
      kind: inbound ? 'inbound' : 'outbound',
      partnerId: invoice.partnerId,
      invoiceId,
      journalId: journal.id,
      amount: fromCents(amount),
      date,
      createdBy: ctx.userId,
    })
    .returning({ id: payments.id });
  await postEntry(tx, ctx, {
    journalId: journal.id,
    journalCode: journal.code,
    date,
    reference: `${number} - ${invoice.number}`,
    paymentId: payment.id,
    lines: [
      {
        accountId: liquidity.id,
        partnerId: invoice.partnerId,
        label: number,
        debitCents: inbound ? amount : 0,
        creditCents: inbound ? 0 : amount,
      },
      {
        accountId: counterpart.id,
        partnerId: invoice.partnerId,
        label: number,
        debitCents: inbound ? 0 : amount,
        creditCents: inbound ? amount : 0,
      },
    ],
  });
  const paid = toCents(invoice.amountPaid) + amount;
  await tx
    .update(invoices)
    .set({
      amountPaid: fromCents(paid),
      paymentStatus: paid >= toCents(invoice.amountTotal) ? 'paid' : 'partial',
    })
    .where(and(eq(invoices.tenantId, ctx.tenantId), eq(invoices.id, invoiceId)));
  await audit(tx, ctx, {
    action: 'payment',
    entity: 'invoice',
    entityId: invoiceId,
    summary: `Payment ${number} of ${fromCents(amount)} for ${invoice.number}`,
  });
  return getInvoice(tx, ctx, invoiceId);
}

export async function getInvoice(tx: Tx, ctx: TenantCtx, id: string) {
  const [row] = await tx
    .select({
      invoice: invoices,
      partnerName: partners.name,
      createdByName: users.name,
      dueIn: sql<number | null>`${invoices.dueDate} - ${await companyToday(tx, ctx)}::date`,
    })
    .from(invoices)
    .innerJoin(partners, eq(partners.id, invoices.partnerId))
    .leftJoin(users, eq(users.id, invoices.createdBy))
    .where(and(eq(invoices.tenantId, ctx.tenantId), eq(invoices.id, id)));
  if (!row) throw notFound('Invoice');
  const lines = await tx
    .select()
    .from(invoiceLines)
    .where(and(eq(invoiceLines.tenantId, ctx.tenantId), eq(invoiceLines.invoiceId, id)))
    .orderBy(asc(invoiceLines.sequence));
  const invoicePayments = await tx
    .select()
    .from(payments)
    .where(and(eq(payments.tenantId, ctx.tenantId), eq(payments.invoiceId, id)))
    .orderBy(asc(payments.createdAt));
  const { invoice, ...more } = row;
  return { ...invoice, ...more, lines, payments: invoicePayments };
}

export async function listEntries(tx: Tx, ctx: TenantCtx, limit: number) {
  const entries = await tx
    .select({
      id: journalEntries.id,
      number: journalEntries.number,
      date: journalEntries.date,
      reference: journalEntries.reference,
      status: journalEntries.status,
      journalCode: journals.code,
    })
    .from(journalEntries)
    .innerJoin(journals, eq(journals.id, journalEntries.journalId))
    .where(eq(journalEntries.tenantId, ctx.tenantId))
    .orderBy(desc(journalEntries.createdAt))
    .limit(limit);
  const lines = entries.length
    ? await tx
        .select({
          entryId: journalLines.entryId,
          accountCode: accounts.code,
          accountName: accounts.name,
          label: journalLines.label,
          debit: journalLines.debit,
          credit: journalLines.credit,
        })
        .from(journalLines)
        .innerJoin(accounts, eq(accounts.id, journalLines.accountId))
        .where(
          and(
            eq(journalLines.tenantId, ctx.tenantId),
            inArray(
              journalLines.entryId,
              entries.map((e) => e.id),
            ),
          ),
        )
    : [];
  return entries.map((e) => ({ ...e, lines: lines.filter((l) => l.entryId === e.id) }));
}

/** Debit/credit totals per account over all posted entries. Totals must always be equal. */
export async function trialBalance(tx: Tx, ctx: TenantCtx) {
  const rows = await tx
    .select({
      accountId: accounts.id,
      code: accounts.code,
      name: accounts.name,
      type: accounts.type,
      debit: sql<string>`coalesce(sum(${journalLines.debit}) filter (where ${journalEntries.status} = 'posted'), 0)`,
      credit: sql<string>`coalesce(sum(${journalLines.credit}) filter (where ${journalEntries.status} = 'posted'), 0)`,
    })
    .from(accounts)
    .leftJoin(
      journalLines,
      and(eq(journalLines.accountId, accounts.id), eq(journalLines.tenantId, accounts.tenantId)),
    )
    .leftJoin(journalEntries, eq(journalEntries.id, journalLines.entryId))
    .where(eq(accounts.tenantId, ctx.tenantId))
    .groupBy(accounts.id, accounts.code, accounts.name, accounts.type)
    .orderBy(asc(accounts.code));
  const totalDebit = rows.reduce((s, r) => s + toCents(r.debit), 0);
  const totalCredit = rows.reduce((s, r) => s + toCents(r.credit), 0);
  return {
    accounts: rows.map((r) => ({ ...r, balance: fromCents(toCents(r.debit) - toCents(r.credit)) })),
    totalDebit: fromCents(totalDebit),
    totalCredit: fromCents(totalCredit),
    balanced: totalDebit === totalCredit,
  };
}
