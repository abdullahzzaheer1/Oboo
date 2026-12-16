/**
 * A short summary of the company for the in-app AI helper. It holds only what this user may read,
 * and only figures: no email addresses, phone numbers or notes. The helper reads it before it answers.
 */
import { fromCents, toCents, type ModuleKey } from '@oboo/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { Tx } from '../db/client';
import { helpdeskTickets, mrpOrders, posOrders, tenants, users } from '../db/schema';
import { dashboard } from './dashboard';
import { companyDay, tenantSettings } from './helpers';
import type { TenantCtx } from './tenancy';

const TOP = 5;

export async function assistantSummary(tx: Tx, ctx: TenantCtx, can: (app: ModuleKey) => boolean) {
  const { timezone, currency = 'USD' } = await tenantSettings(tx, ctx);
  const { zone, today } = await companyDay(tx, timezone);
  const [company] = await tx.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, ctx.tenantId));
  const [user] = await tx.select({ name: users.name }).from(users).where(eq(users.id, ctx.userId));
  const home = await dashboard(tx, ctx, can);

  const sales = home.sales && {
    today: home.sales.days.at(-1) ?? { amount: '0.00', orders: 0 },
    last7Days: sumDays(home.sales.days.slice(-7)),
    thisMonth: home.sales.months.at(-1) ?? { amount: '0.00', orders: 0 },
  };

  return {
    today,
    currency,
    company: company?.name ?? '',
    user: user?.name ?? '',
    appsInstalled: [...ctx.modules].filter((app) => can(app as ModuleKey)),
    waitingPerApp: home.apps,
    sales,
    unpaidInvoices: home.unpaid && {
      count: home.unpaid.count,
      total: home.unpaid.total,
      lateCount: home.unpaid.lateCount,
      lateTotal: home.unpaid.late,
      top: home.unpaid.items.slice(0, TOP).map((i) => ({
        number: i.number,
        customer: i.partnerName,
        left: i.left,
        dueInDays: i.dueIn,
      })),
    },
    lowStock: home.lowStock && {
      count: home.lowStock.count,
      top: home.lowStock.items.slice(0, TOP).map((p) => ({
        product: p.name,
        available: p.available,
        unit: p.uom,
        lowStockLevel: p.lowStockLevel,
        incoming: p.incoming,
      })),
    },
    openDeals: home.deals && {
      count: home.deals.openCount,
      expectedTotal: home.deals.openTotal,
      closingThisWeek: home.deals.count,
      late: home.deals.lateCount,
    },
    helpdesk: can('helpdesk') ? await ticketsWaiting(tx, ctx) : null,
    manufacturing: can('manufacturing') ? await ordersToMake(tx, ctx) : null,
    pointOfSale: can('pos') ? await counterToday(tx, ctx, zone, today) : null,
  };
}

function sumDays(days: { amount: string; orders: number }[]) {
  return {
    amount: fromCents(days.reduce((sum, d) => sum + toCents(d.amount), 0)),
    orders: days.reduce((sum, d) => sum + d.orders, 0),
  };
}

async function ticketsWaiting(tx: Tx, ctx: TenantCtx) {
  const [row] = await tx
    .select({
      new: sql<number>`(count(*) filter (where ${helpdeskTickets.status} = 'new'))::int`,
      open: sql<number>`(count(*) filter (where ${helpdeskTickets.status} = 'open'))::int`,
      urgent: sql<number>`(count(*) filter (where ${helpdeskTickets.status} <> 'solved' and ${helpdeskTickets.priority} = 'urgent'))::int`,
    })
    .from(helpdeskTickets)
    .where(eq(helpdeskTickets.tenantId, ctx.tenantId));
  return row;
}

async function ordersToMake(tx: Tx, ctx: TenantCtx) {
  const ordersWaiting = await tx.$count(
    mrpOrders,
    and(eq(mrpOrders.tenantId, ctx.tenantId), eq(mrpOrders.status, 'draft')),
  );
  return { ordersWaiting };
}

/** Today's counter sales, by the company's own clock. */
async function counterToday(tx: Tx, ctx: TenantCtx, zone: string, today: string) {
  const [row] = await tx
    .select({
      sales: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${posOrders.amountTotal}), 0)`,
      cash: sql<string>`coalesce(sum(${posOrders.amountTotal}) filter (where ${posOrders.payment} = 'cash'), 0)`,
      card: sql<string>`coalesce(sum(${posOrders.amountTotal}) filter (where ${posOrders.payment} = 'card'), 0)`,
    })
    .from(posOrders)
    .where(
      and(
        eq(posOrders.tenantId, ctx.tenantId),
        sql`to_char(${posOrders.createdAt} at time zone ${zone}::text, 'YYYY-MM-DD') = ${today}`,
      ),
    );
  return {
    salesToday: row.sales,
    totalToday: fromCents(toCents(row.total)),
    cash: fromCents(toCents(row.cash)),
    card: fromCents(toCents(row.card)),
  };
}
