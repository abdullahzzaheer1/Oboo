/**
 * Double-entry accounting. Invariants enforced by the database itself (see the custom migration):
 *  - a posted journal entry must balance (sum of debits = sum of credits, > 0);
 *  - posted entries and their lines are immutable (corrections are made with reversal entries);
 *  - a line is either a debit or a credit, never negative.
 */
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, money, percent, pk, quantity, updatedAt } from './_columns';
import { partners, products } from './master';
import { tenantId, users } from './platform';
import { purchaseOrders, saleOrders } from './sales';

export const accounts = pgTable(
  'accounts',
  {
    id: pk(),
    tenantId: tenantId(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    type: text('type').notNull(),
    /** Functional role used by posting logic (receivable, revenue, ...). At most one per tenant. */
    role: text('role'),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    unique('accounts_tenant_id_uq').on(t.tenantId, t.id),
    unique('accounts_tenant_code_uq').on(t.tenantId, t.code),
    uniqueIndex('accounts_tenant_role_uq')
      .on(t.tenantId, t.role)
      .where(sql`role is not null`),
    check('accounts_type_ck', sql`type in ('asset', 'liability', 'equity', 'income', 'expense')`),
  ],
);

export const journals = pgTable(
  'journals',
  {
    id: pk(),
    tenantId: tenantId(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    type: text('type').notNull(),
    defaultAccountId: uuid('default_account_id'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('journals_tenant_id_uq').on(t.tenantId, t.id),
    unique('journals_tenant_code_uq').on(t.tenantId, t.code),
    foreignKey({
      name: 'journals_account_fk',
      columns: [t.tenantId, t.defaultAccountId],
      foreignColumns: [accounts.tenantId, accounts.id],
    }),
    check('journals_type_ck', sql`type in ('sale', 'purchase', 'bank', 'cash', 'general')`),
  ],
);

export const invoices = pgTable(
  'invoices',
  {
    id: pk(),
    tenantId: tenantId(),
    /** Assigned when posted, so numbering has no gaps from abandoned drafts. */
    number: text('number'),
    kind: text('kind').notNull(),
    partnerId: uuid('partner_id').notNull(),
    status: text('status').notNull().default('draft'),
    paymentStatus: text('payment_status').notNull().default('not_paid'),
    invoiceDate: date('invoice_date', { mode: 'string' }).notNull().defaultNow(),
    dueDate: date('due_date', { mode: 'string' }),
    currency: text('currency').notNull().default('USD'),
    amountUntaxed: money('amount_untaxed'),
    amountTax: money('amount_tax'),
    amountTotal: money('amount_total'),
    amountPaid: money('amount_paid'),
    saleOrderId: uuid('sale_order_id'),
    purchaseOrderId: uuid('purchase_order_id'),
    reference: text('reference'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    postedAt: timestamp('posted_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('invoices_tenant_id_uq').on(t.tenantId, t.id),
    uniqueIndex('invoices_tenant_number_uq')
      .on(t.tenantId, t.number)
      .where(sql`number is not null`),
    index('invoices_kind_status_idx').on(t.tenantId, t.kind, t.status),
    foreignKey({
      name: 'invoices_partner_fk',
      columns: [t.tenantId, t.partnerId],
      foreignColumns: [partners.tenantId, partners.id],
    }),
    foreignKey({
      name: 'invoices_sale_fk',
      columns: [t.tenantId, t.saleOrderId],
      foreignColumns: [saleOrders.tenantId, saleOrders.id],
    }),
    foreignKey({
      name: 'invoices_purchase_fk',
      columns: [t.tenantId, t.purchaseOrderId],
      foreignColumns: [purchaseOrders.tenantId, purchaseOrders.id],
    }),
    check('invoices_kind_ck', sql`kind in ('out_invoice', 'in_invoice')`),
    check('invoices_status_ck', sql`status in ('draft', 'posted', 'cancelled')`),
    check('invoices_payment_status_ck', sql`payment_status in ('not_paid', 'partial', 'paid')`),
    check('invoices_paid_ck', sql`amount_paid >= 0 and amount_paid <= amount_total`),
  ],
);

export const invoiceLines = pgTable(
  'invoice_lines',
  {
    id: pk(),
    tenantId: tenantId(),
    invoiceId: uuid('invoice_id').notNull(),
    productId: uuid('product_id'),
    accountId: uuid('account_id').notNull(),
    description: text('description').notNull(),
    quantity: quantity('quantity'),
    unitPrice: money('unit_price'),
    taxRate: percent('tax_rate'),
    discount: percent('discount'),
    subtotal: money('subtotal'),
    sequence: integer('sequence').notNull().default(10),
  },
  (t) => [
    index('invoice_lines_invoice_idx').on(t.tenantId, t.invoiceId),
    foreignKey({
      name: 'invoice_lines_invoice_fk',
      columns: [t.tenantId, t.invoiceId],
      foreignColumns: [invoices.tenantId, invoices.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'invoice_lines_product_fk',
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
    }),
    foreignKey({
      name: 'invoice_lines_account_fk',
      columns: [t.tenantId, t.accountId],
      foreignColumns: [accounts.tenantId, accounts.id],
    }),
    check('invoice_lines_qty_ck', sql`quantity > 0`),
    check('invoice_lines_discount_ck', sql`discount >= 0 and discount <= 100`),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: pk(),
    tenantId: tenantId(),
    number: text('number').notNull(),
    kind: text('kind').notNull(),
    partnerId: uuid('partner_id').notNull(),
    invoiceId: uuid('invoice_id'),
    journalId: uuid('journal_id').notNull(),
    amount: money('amount'),
    date: date('date', { mode: 'string' }).notNull().defaultNow(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    unique('payments_tenant_id_uq').on(t.tenantId, t.id),
    unique('payments_tenant_number_uq').on(t.tenantId, t.number),
    foreignKey({
      name: 'payments_partner_fk',
      columns: [t.tenantId, t.partnerId],
      foreignColumns: [partners.tenantId, partners.id],
    }),
    foreignKey({
      name: 'payments_invoice_fk',
      columns: [t.tenantId, t.invoiceId],
      foreignColumns: [invoices.tenantId, invoices.id],
    }),
    foreignKey({
      name: 'payments_journal_fk',
      columns: [t.tenantId, t.journalId],
      foreignColumns: [journals.tenantId, journals.id],
    }),
    check('payments_kind_ck', sql`kind in ('inbound', 'outbound')`),
    check('payments_amount_ck', sql`amount > 0`),
  ],
);

export const journalEntries = pgTable(
  'journal_entries',
  {
    id: pk(),
    tenantId: tenantId(),
    journalId: uuid('journal_id').notNull(),
    number: text('number').notNull(),
    date: date('date', { mode: 'string' }).notNull().defaultNow(),
    reference: text('reference'),
    status: text('status').notNull().default('draft'),
    invoiceId: uuid('invoice_id'),
    paymentId: uuid('payment_id'),
    postedAt: timestamp('posted_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    unique('journal_entries_tenant_id_uq').on(t.tenantId, t.id),
    unique('journal_entries_tenant_number_uq').on(t.tenantId, t.number),
    index('journal_entries_date_idx').on(t.tenantId, t.date),
    foreignKey({
      name: 'journal_entries_journal_fk',
      columns: [t.tenantId, t.journalId],
      foreignColumns: [journals.tenantId, journals.id],
    }),
    foreignKey({
      name: 'journal_entries_invoice_fk',
      columns: [t.tenantId, t.invoiceId],
      foreignColumns: [invoices.tenantId, invoices.id],
    }),
    foreignKey({
      name: 'journal_entries_payment_fk',
      columns: [t.tenantId, t.paymentId],
      foreignColumns: [payments.tenantId, payments.id],
    }),
    check('journal_entries_status_ck', sql`status in ('draft', 'posted')`),
  ],
);

export const journalLines = pgTable(
  'journal_lines',
  {
    id: pk(),
    tenantId: tenantId(),
    entryId: uuid('entry_id').notNull(),
    accountId: uuid('account_id').notNull(),
    partnerId: uuid('partner_id'),
    label: text('label'),
    debit: money('debit'),
    credit: money('credit'),
  },
  (t) => [
    index('journal_lines_entry_idx').on(t.tenantId, t.entryId),
    index('journal_lines_account_idx').on(t.tenantId, t.accountId),
    foreignKey({
      name: 'journal_lines_entry_fk',
      columns: [t.tenantId, t.entryId],
      foreignColumns: [journalEntries.tenantId, journalEntries.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'journal_lines_account_fk',
      columns: [t.tenantId, t.accountId],
      foreignColumns: [accounts.tenantId, accounts.id],
    }),
    foreignKey({
      name: 'journal_lines_partner_fk',
      columns: [t.tenantId, t.partnerId],
      foreignColumns: [partners.tenantId, partners.id],
    }),
    check('journal_lines_amounts_ck', sql`debit >= 0 and credit >= 0 and (debit = 0 or credit = 0)`),
  ],
);
