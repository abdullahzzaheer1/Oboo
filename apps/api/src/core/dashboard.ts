/** The home screen: each app's own figure, sales, unpaid invoices, low stock and recent activity. */
import { fromCents, RECORD_APP, RECORD_TYPES, toCents, type ModuleKey, type RecordType } from '@oboo/shared';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from '../db/client';
import {
  auditLogs,
  crmLeads,
  invoices,
  partners,
  products,
  purchaseOrders,
  saleOrders,
  stockPickings,
  users,
} from '../db/schema';
import { lowStock } from '../modules/inventory/service';
import { addDays, companyDay, tenantSettings } from './helpers';
import type { TenantCtx } from './tenancy';

const DAYS = 30;
const MONTHS = 12;
const ROWS = 5;
const LOW_ROWS = 6;

/** Activity about the company itself, which everyone in it can see. */
const COMPANY_ENTITIES = ['tenant', 'module', 'user'];

/**
 * `can` says whether this user may read an app that is installed. Everything else is left out.
 * Totals are in the company's currency. They skip documents from before the company changed its currency.
 */
export async function dashboard(tx: Tx, ctx: TenantCtx, can: (app: ModuleKey) => boolean) {
  const { timezone, currency = 'USD' } = await tenantSettings(tx, ctx);
  const { zone, today } = await companyDay(tx, timezone);
  return {
    apps: await appFigures(tx, ctx, can, currency),
    sales: can('sales') ? await salesFigures(tx, ctx, { zone, today, currency }) : null,
    unpaid: can('accounting') ? await unpaidInvoices(tx, ctx, { today, currency }) : null,
    lowStock: can('inventory') ? await lowStock(tx, ctx, LOW_ROWS) : null,
    deals: can('crm') ? await dealsClosing(tx, ctx, today) : null,
    recent: await recentActivity(tx, ctx, can),
  };
}

/** One figure for each app's tile: what is there, or what is waiting to be done. */
async function appFigures(tx: Tx, ctx: TenantCtx, can: (app: ModuleKey) => boolean, currency: string) {
  const { tenantId } = ctx;
  const figures: Partial<Record<ModuleKey, number | string>> = {};
  if (can('contacts'))
    figures.contacts = await tx.$count(
      partners,
      and(eq(partners.tenantId, tenantId), eq(partners.active, true)),
    );
  if (can('products'))
    figures.products = await tx.$count(
      products,
      and(eq(products.tenantId, tenantId), eq(products.active, true)),
    );
  if (can('crm'))
    figures.crm = await tx.$count(
      crmLeads,
      and(eq(crmLeads.tenantId, tenantId), eq(crmLeads.status, 'open')),
    );
  if (can('sales'))
    figures.sales = await tx.$count(
      saleOrders,
      and(eq(saleOrders.tenantId, tenantId), inArray(saleOrders.status, ['draft', 'sent'])),
    );
  if (can('inventory'))
    figures.inventory = await tx.$count(
      stockPickings,
      and(eq(stockPickings.tenantId, tenantId), eq(stockPickings.status, 'ready')),
    );
  if (can('purchase'))
    figures.purchase = await tx.$count(
      purchaseOrders,
      and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.receiptStatus, 'pending')),
    );
  if (can('accounting')) {
    const [bills] = await tx
      .select({ left: sql<string>`coalesce(sum(${invoices.amountTotal} - ${invoices.amountPaid}), 0)` })
      .from(invoices)
      .where(
        and(
          eq(invoices.tenantId, tenantId),
          eq(invoices.kind, 'in_invoice'),
          eq(invoices.status, 'posted'),
          eq(invoices.currency, currency),
        ),
      );
    figures.accounting = fromCents(toCents(bills.left));
  }
  return figures;
}

/**
 * Confirmed orders, tax included, by the day they were confirmed in the company's time zone:
 * the last 30 days, the total of the 30 days before those, and the last 12 months.
 */
async function salesFigures(
  tx: Tx,
  ctx: TenantCtx,
  { zone, today, currency }: { zone: string; today: string; currency: string },
) {
  const [year, month] = today.split('-').map(Number);
  const monthStarts = Array.from({ length: MONTHS }, (_, i) =>
    new Date(Date.UTC(year, month - MONTHS + i, 1)).toISOString().slice(0, 10),
  );
  const rows = await tx
    .select({
      day: sql<string>`to_char(${saleOrders.confirmedAt} at time zone ${zone}::text, 'YYYY-MM-DD')`,
      amount: sql<string>`sum(${saleOrders.amountTotal})`,
      orders: sql<number>`count(*)::int`,
    })
    .from(saleOrders)
    .where(
      and(
        eq(saleOrders.tenantId, ctx.tenantId),
        eq(saleOrders.status, 'confirmed'),
        eq(saleOrders.currency, currency),
        sql`${saleOrders.confirmedAt} >= ${monthStarts[0]}::timestamp at time zone ${zone}::text`,
      ),
    )
    .groupBy(sql`1`);

  /** Adds up the days for which `inside` is true. */
  const total = (inside: (day: string) => boolean) => {
    const days = rows.filter((r) => inside(r.day));
    return {
      amount: fromCents(days.reduce((sum, r) => sum + toCents(r.amount), 0)),
      orders: days.reduce((sum, r) => sum + r.orders, 0),
    };
  };
  const firstDay = addDays(today, 1 - DAYS);
  const firstBefore = addDays(firstDay, -DAYS);
  return {
    days: Array.from({ length: DAYS }, (_, i) => {
      const date = addDays(firstDay, i);
      return { date, ...total((day) => day === date) };
    }),
    daysBefore: total((day) => day >= firstBefore && day < firstDay).amount,
    months: monthStarts.map((date) => ({ date, ...total((day) => day.startsWith(date.slice(0, 7))) })),
  };
}

/** What customers still have to pay, the longest overdue first. An invoice is late the day after it was due. */
async function unpaidInvoices(
  tx: Tx,
  ctx: TenantCtx,
  { today, currency }: { today: string; currency: string },
) {
  const left = sql<string>`(${invoices.amountTotal} - ${invoices.amountPaid})`;
  const isLate = sql`${invoices.dueDate} < ${today}::date`;
  const inCurrency = eq(invoices.currency, currency);
  const unpaid = and(
    eq(invoices.tenantId, ctx.tenantId),
    eq(invoices.kind, 'out_invoice'),
    eq(invoices.status, 'posted'),
    sql`${left} > 0`,
  );
  const [totals] = await tx
    .select({
      count: sql<number>`count(*)::int`,
      lateCount: sql<number>`(count(*) filter (where ${isLate}))::int`,
      total: sql<string>`coalesce(sum(${left}) filter (where ${inCurrency}), 0)`,
      late: sql<string>`coalesce(sum(${left}) filter (where ${inCurrency} and ${isLate}), 0)`,
    })
    .from(invoices)
    .where(unpaid);
  const items = await tx
    .select({
      id: invoices.id,
      number: invoices.number,
      partnerName: partners.name,
      left,
      currency: invoices.currency,
      partPaid: sql<boolean>`${invoices.amountPaid} > 0`,
      /** Days until it is due. Below zero it is late. */
      dueIn: sql<number | null>`${invoices.dueDate} - ${today}::date`,
    })
    .from(invoices)
    .innerJoin(partners, and(eq(partners.tenantId, invoices.tenantId), eq(partners.id, invoices.partnerId)))
    .where(unpaid)
    .orderBy(asc(invoices.dueDate), asc(invoices.number))
    .limit(ROWS);
  return { ...totals, total: fromCents(toCents(totals.total)), late: fromCents(toCents(totals.late)), items };
}

/** Open deals, and the ones that should close within a week. Deals past their day come first. */
async function dealsClosing(tx: Tx, ctx: TenantCtx, today: string) {
  const open = and(eq(crmLeads.tenantId, ctx.tenantId), eq(crmLeads.status, 'open'));
  const soon = sql`${crmLeads.closingDate} <= ${addDays(today, 6)}::date`;
  const isLate = sql`${crmLeads.closingDate} < ${today}::date`;
  const [totals] = await tx
    .select({
      openCount: sql<number>`count(*)::int`,
      openTotal: sql<string>`coalesce(sum(${crmLeads.expectedRevenue}), 0)`,
      count: sql<number>`(count(*) filter (where ${soon}))::int`,
      lateCount: sql<number>`(count(*) filter (where ${isLate}))::int`,
      total: sql<string>`coalesce(sum(${crmLeads.expectedRevenue}) filter (where ${soon}), 0)`,
    })
    .from(crmLeads)
    .where(open);
  const items = await tx
    .select({
      id: crmLeads.id,
      title: crmLeads.title,
      customer: sql<string | null>`coalesce(${partners.name}, ${crmLeads.contactName})`,
      amount: crmLeads.expectedRevenue,
      closingDate: crmLeads.closingDate,
      /** Days until it should close. Below zero it is late. */
      dueIn: sql<number>`${crmLeads.closingDate} - ${today}::date`,
    })
    .from(crmLeads)
    .leftJoin(partners, eq(partners.id, crmLeads.partnerId))
    .where(and(open, soon))
    .orderBy(asc(crmLeads.closingDate), desc(crmLeads.expectedRevenue))
    .limit(ROWS);
  return {
    ...totals,
    openTotal: fromCents(toCents(totals.openTotal)),
    total: fromCents(toCents(totals.total)),
    items,
  };
}

async function recentActivity(tx: Tx, ctx: TenantCtx, can: (app: ModuleKey) => boolean) {
  // People only see activity from apps they can read.
  const visible = RECORD_TYPES.filter((type) => can(RECORD_APP[type]));
  const rows = await tx
    .select({
      id: auditLogs.id,
      summary: auditLogs.summary,
      action: auditLogs.action,
      entity: auditLogs.entity,
      createdAt: auditLogs.createdAt,
      userName: users.name,
    })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.userId))
    .where(
      and(
        eq(auditLogs.tenantId, ctx.tenantId),
        sql`${auditLogs.summary} is not null`,
        inArray(auditLogs.entity, [...COMPANY_ENTITIES, ...visible]),
        // Apps installed by the setup are part of "Workspace set up": same transaction, so same time.
        sql`not (${auditLogs.entity} = 'module' and exists (
          select 1 from audit_logs setup where setup.tenant_id = ${ctx.tenantId}
            and setup.entity = 'tenant' and setup.action = 'setup' and setup.created_at = ${auditLogs.createdAt}
        ))`,
      ),
    )
    .orderBy(desc(auditLogs.createdAt))
    .limit(ROWS);
  return rows.map((row) => ({ ...row, app: RECORD_APP[row.entity as RecordType] ?? null }));
}
