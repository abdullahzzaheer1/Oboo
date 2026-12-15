/**
 * Filling the sample company, one step per request. Every record is made through the app's own routes, with a
 * short-lived session of the person who opened it, so the sample follows the same rules as real work. Afterwards
 * the times are moved back to the day each thing happened in the story: an order from March says March.
 */
import { randomBytes } from 'node:crypto';
import { knownField, type SampleStepKey } from '@oboo/shared';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { queryRows, type Db } from '../../db/client';
import {
  crmLeads,
  invoices,
  partners,
  products,
  purchaseOrders,
  saleOrders,
  sessions,
  stockPickings,
} from '../../db/schema';
import { InjectClient } from '../../lib/inject-client';
import { hashToken } from '../auth/sessions';
import { addDays } from '../helpers';
import { POTTERY_CRM, type RecordRef, type Story, type StoryLine } from './story';

const API = '/api/v1';

// ---------- moving times back to the story ----------

/** Tables whose times are not moved: posted journal entries can't change, and the rest isn't part of the story. */
const KEEP_TIMES = [
  'journal_entries',
  'journal_lines',
  'sessions',
  'memberships',
  'roles',
  'tenant_modules',
  'sequences',
];

let timeColumns: { table: string; column: string }[] | null = null;

/** Every time column of a company's data. Read from the database, so a new table is never forgotten. */
async function columnsWithTimes(db: Db) {
  timeColumns ??= await queryRows<{ table: string; column: string }>(
    db,
    sql`select c.table_name as "table", c.column_name as "column"
        from information_schema.columns c
        join information_schema.columns t
          on t.table_schema = c.table_schema and t.table_name = c.table_name and t.column_name = 'tenant_id'
        where c.table_schema = current_schema()
          and c.data_type = 'timestamp with time zone'
          and c.table_name not in (${sql.join(
            KEEP_TIMES.map((name) => sql`${name}`),
            sql`, `,
          )})
        order by 1, 2`,
  );
  return timeColumns;
}

const clockNow = async (db: Db) =>
  (await queryRows<{ t: string }>(db, sql`select clock_timestamp()::text as t`))[0].t;

/**
 * Remembers what was written during each event of the story, then moves those times to the event's day. Events
 * of today keep their real time. Within a day, events keep their order, a few minutes apart.
 */
export class StoryClock {
  private windows: { from: string; to: string; day: string; minute: number }[] = [];
  private perDay = new Map<string, number>();
  private last = '';

  private constructor(
    private readonly db: Db,
    private readonly companyId: string,
    private readonly today: string,
    private readonly zone: string,
    /** The hour of the day this step's events happen at. */
    private readonly hour: number,
  ) {}

  static async start(db: Db, companyId: string, today: string, zone: string, hour: number) {
    const clock = new StoryClock(db, companyId, today, zone, hour);
    clock.last = await clockNow(db);
    return clock;
  }

  async at<T>(day: string, event: () => Promise<T>): Promise<T> {
    const result = await event();
    const to = await clockNow(this.db);
    if (day < this.today) {
      const n = this.perDay.get(day) ?? 0;
      this.perDay.set(day, n + 1);
      this.windows.push({ from: this.last, to, day, minute: this.hour * 60 + n * 3 });
    }
    this.last = to;
    return result;
  }

  async flush() {
    if (!this.windows.length) return;
    const events = sql.join(
      this.windows.map(
        (w) => sql`(${w.from}::timestamptz, ${w.to}::timestamptz, ${w.day}::date, ${w.minute}::int)`,
      ),
      sql`, `,
    );
    for (const { table, column } of await columnsWithTimes(this.db)) {
      const col = sql.identifier(column);
      await this.db.execute(
        sql`update ${sql.identifier(table)} as t
            set ${col} = (w.day + w.minute * interval '1 minute') at time zone ${this.zone}
            from (values ${events}) as w(f, e, day, minute)
            where t.tenant_id = ${this.companyId} and t.${col} > w.f and t.${col} <= w.e`,
      );
    }
    this.windows = [];
  }
}

// ---------- a session to fill with ----------

/** How the sessions that fill a sample are known: removing the sample ends them, it never moves them. */
export const FILLER_AGENT = 'Oboo sample company';

/** A session of the person in the sample company, for one step only. */
export async function fillerSession(app: FastifyInstance, userId: string, sampleId: string) {
  const token = randomBytes(32).toString('base64url');
  const [session] = await app.db
    .insert(sessions)
    .values({
      userId,
      tenantId: sampleId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 15 * 60_000),
      userAgent: FILLER_AGENT,
    })
    .returning({ id: sessions.id });
  return {
    api: new InjectClient(app, token),
    end: () => app.db.delete(sessions).where(eq(sessions.id, session.id)),
  };
}

// ---------- the steps ----------

export interface Run {
  db: Db;
  api: InjectClient;
  sampleId: string;
  story: Story;
  modules: Set<string>;
  clock: StoryClock;
}

/** The hour each step's events happen at, so that a day reads in a sensible order. */
export const STEP_HOURS: Record<SampleStepKey, number> = {
  contacts: 9,
  products: 9,
  purchases: 10,
  deals: 11,
  sales: 12,
  money: 15,
  notes: 17,
};

type Event = { day: string; order: number; run: () => Promise<unknown> };

/** Runs events by day, so numbers like INV/2026/00012 come in the order of their dates. */
async function inOrder(run: Run, events: Event[]) {
  events.sort((a, b) => a.day.localeCompare(b.day) || a.order - b.order);
  for (const e of events) await run.clock.at(e.day, e.run);
}

async function contactIds(run: Run) {
  const rows = await run.db
    .select({ id: partners.id, name: partners.name })
    .from(partners)
    .where(eq(partners.tenantId, run.sampleId));
  const byName = new Map(rows.map((r) => [r.name, r.id]));
  return new Map(run.story.contacts.map((c) => [c.key, byName.get(c.name)!]));
}

async function productIds(run: Run) {
  const rows = await run.db
    .select({ id: products.id, sku: products.sku })
    .from(products)
    .where(eq(products.tenantId, run.sampleId));
  return new Map(rows.map((r) => [r.sku!, r.id]));
}

async function orderIds(run: Run) {
  const rows = await run.db
    .select({ id: saleOrders.id })
    .from(saleOrders)
    .where(eq(saleOrders.tenantId, run.sampleId))
    .orderBy(asc(saleOrders.number));
  if (rows.length !== run.story.orders.length) throw new Error('The sample orders are not all there');
  return rows.map((r) => r.id);
}

async function purchaseIds(run: Run) {
  const rows = await run.db
    .select({ id: purchaseOrders.id })
    .from(purchaseOrders)
    .where(eq(purchaseOrders.tenantId, run.sampleId))
    .orderBy(asc(purchaseOrders.number));
  return rows.map((r) => r.id);
}

async function leadIds(run: Run) {
  const rows = await run.db
    .select({ id: crmLeads.id, title: crmLeads.title })
    .from(crmLeads)
    .where(eq(crmLeads.tenantId, run.sampleId));
  const byTitle = new Map(rows.map((r) => [r.title, r.id]));
  return run.story.deals.map((d) => byTitle.get(d.title));
}

function orderLines(lines: StoryLine[], ids: Map<string, string>) {
  return lines.map((l) =>
    l.sku
      ? { productId: ids.get(l.sku), quantity: l.quantity }
      : { description: l.description, quantity: l.quantity, unitPrice: l.unitPrice },
  );
}

/** A draft invoice gets the day of the story before it is posted: posting takes its date and number from it. */
async function postOn(run: Run, invoiceId: string, day: string) {
  await run.db
    .update(invoices)
    .set({ invoiceDate: day })
    .where(
      and(eq(invoices.tenantId, run.sampleId), eq(invoices.id, invoiceId), eq(invoices.status, 'draft')),
    );
  return run.api.post<{ id: string; amountTotal: string }>(`${API}/accounting/invoices/${invoiceId}/post`);
}

async function openPicking(run: Run, column: 'sale' | 'purchase', orderId: string) {
  const [picking] = await run.db
    .select({ id: stockPickings.id })
    .from(stockPickings)
    .where(
      and(
        eq(stockPickings.tenantId, run.sampleId),
        eq(column === 'sale' ? stockPickings.saleOrderId : stockPickings.purchaseOrderId, orderId),
        eq(stockPickings.status, 'ready'),
      ),
    );
  return picking?.id;
}

const cents = (value: number) => Math.round(value * 100) / 100;

const STEPS: Record<SampleStepKey, (run: Run) => Promise<void>> = {
  async contacts(run) {
    for (const c of run.story.contacts)
      await run.clock.at(c.day, () =>
        run.api.post(`${API}/contacts`, {
          kind: c.kind,
          name: c.name,
          email: c.email,
          phone: c.phone,
          city: c.city,
          isCustomer: c.isCustomer,
          isVendor: c.isVendor,
        }),
      );
  },

  async products(run) {
    const { story } = run;
    for (const p of story.products)
      await run.clock.at(story.productDay, () =>
        run.api.post(`${API}/products`, {
          name: p.name,
          sku: p.sku,
          type: p.type,
          salePrice: p.salePrice,
          cost: p.cost,
          taxRate: p.taxRate,
          lowStockLevel: p.lowStockLevel,
        }),
      );
    if (!run.modules.has('inventory')) return;
    const ids = await productIds(run);
    for (const [sku, countedQuantity] of Object.entries(story.openingStock))
      if (countedQuantity > 0)
        await run.clock.at(story.productDay, () =>
          run.api.post(`${API}/inventory/adjustments`, { productId: ids.get(sku), countedQuantity }),
        );
  },

  async purchases(run) {
    const people = await contactIds(run);
    const items = await productIds(run);
    const stock = run.modules.has('inventory');
    const books = run.modules.has('accounting');
    const events: Event[] = [];
    for (const p of run.story.purchases) {
      const state = { id: '', billId: '', total: 0 };
      events.push({
        day: p.day,
        order: 0,
        run: async () => {
          const po = await run.api.post<{ id: string }>(`${API}/purchase/orders`, {
            partnerId: people.get(p.vendor),
            orderDate: p.day,
            lines: orderLines(p.lines, items),
          });
          state.id = po.id;
          if (p.state !== 'rfq') await run.api.post(`${API}/purchase/orders/${po.id}/confirm`);
        },
      });
      if (p.state !== 'billed' && p.state !== 'paid') continue;
      if (stock)
        events.push({
          day: p.receivedDay,
          order: 1,
          run: async () => {
            const picking = await openPicking(run, 'purchase', state.id);
            if (picking) await run.api.post(`${API}/inventory/transfers/${picking}/validate`);
          },
        });
      if (!books) continue;
      events.push({
        day: p.billDay,
        order: 2,
        run: async () => {
          const bill = await run.api.post<{ id: string }>(`${API}/purchase/orders/${state.id}/bill`);
          const posted = await postOn(run, bill.id, p.billDay);
          state.billId = bill.id;
          state.total = Number(posted.amountTotal);
        },
      });
      if (p.state === 'paid')
        events.push({
          day: p.paidDay,
          order: 3,
          run: () =>
            run.api.post(`${API}/accounting/invoices/${state.billId}/payments`, {
              amount: state.total,
              date: p.paidDay,
              method: 'bank',
            }),
        });
    }
    await inOrder(run, events);
  },

  async deals(run) {
    const { api, story } = run;
    // The pottery shop's own CRM: its stages, a Glaze list, and its tags, sources and lost reasons.
    const before = await api.get<{ stages: { id: string; isWon: boolean }[] }>(`${API}/crm/setup`);
    const open = before.stages.filter((s) => !s.isWon);
    const known = (key: string) => {
      const field = knownField(key)!;
      return { key, label: field.label, kind: field.kind };
    };
    const setup = await run.clock.at(addDays(story.today, -110), () =>
      api.put<{ stages: { id: string; isWon: boolean }[]; fields: { key: string; label: string }[] }>(
        `${API}/crm/setup`,
        {
          template: 'shop',
          stages: POTTERY_CRM.stages.map((name, i) => ({ id: open[i]?.id, name })),
          fields: [
            known('contactName'),
            known('phone'),
            known('email'),
            known('product'),
            { ...known('quantity'), onCard: true },
            { label: 'Glaze', kind: 'list', options: POTTERY_CRM.glazes, onCard: true },
            { ...known('closingDate'), onCard: true },
            known('priority'),
            known('source'),
            { ...known('tags'), onCard: true },
          ],
          tags: POTTERY_CRM.tags,
          sources: POTTERY_CRM.sources,
          lostReasons: POTTERY_CRM.lostReasons,
        },
      ),
    );
    const stages = setup.stages.filter((s) => !s.isWon);
    const glaze = setup.fields.find((f) => f.label === 'Glaze')!.key;
    const people = await contactIds(run);
    // With Sales, a won deal is won by confirming its quotation: that is a step of its own.
    const winHere = !run.modules.has('sales');
    const events: Event[] = [];
    for (const d of story.deals) {
      const state = { id: '' };
      const who = d.customer ? story.contacts.find((c) => c.key === d.customer) : undefined;
      events.push({
        day: d.day,
        order: 0,
        run: async () => {
          const lead = await api.post<{ id: string }>(`${API}/crm/leads`, {
            title: d.title,
            partnerId: d.customer ? people.get(d.customer) : null,
            contactName: d.contactName,
            phone: who?.phone,
            email: who?.email,
            expectedRevenue: d.value,
            probability: d.probability,
            priority: d.priority,
            stageId: stages[d.stage].id,
            closingDate: d.closingDate,
            source: d.source,
            tags: d.tags,
            custom: { quantity: d.quantity, product: d.product, [glaze]: d.glaze },
          });
          state.id = lead.id;
        },
      });
      if (d.outcome === 'lost')
        events.push({
          day: d.closedDay!,
          order: 1,
          run: () => api.post(`${API}/crm/leads/${state.id}/lost`, { reason: d.lostReason }),
        });
      if (d.outcome === 'won' && winHere)
        events.push({
          day: d.closingDate,
          order: 1,
          run: () => api.post(`${API}/crm/leads/${state.id}/won`),
        });
    }
    await inOrder(run, events);
  },

  async sales(run) {
    const { api, story } = run;
    const people = await contactIds(run);
    const items = await productIds(run);
    const deals = run.modules.has('crm') ? await leadIds(run) : [];
    const events: Event[] = [];
    for (const [i, o] of story.orders.entries()) {
      const state = { id: '' };
      const lines = orderLines(o.lines, items);
      events.push({
        day: o.day,
        // Ties keep the order of the story, so order numbers follow it.
        order: i,
        run: async () => {
          const deal = o.deal !== undefined ? deals[o.deal] : undefined;
          if (deal) {
            // The quotation of a deal: made from the deal, then dated on the day of the story.
            const quote = await api.post<{ id: string }>(`${API}/crm/leads/${deal}/quotation`, { lines });
            await run.db
              .update(saleOrders)
              .set({ orderDate: o.day })
              .where(and(eq(saleOrders.tenantId, run.sampleId), eq(saleOrders.id, quote.id)));
            state.id = quote.id;
          } else {
            const order = await api.post<{ id: string }>(`${API}/sales/orders`, {
              partnerId: people.get(o.customer),
              orderDate: o.day,
              lines,
            });
            state.id = order.id;
          }
          if (o.state === 'sent' || o.state === 'cancelled')
            await api.post(`${API}/sales/orders/${state.id}/send`);
          if (o.state === 'waiting' || o.state === 'delivered' || o.state === 'invoiced')
            await api.post(`${API}/sales/orders/${state.id}/confirm`);
        },
      });
      if (o.state === 'cancelled')
        events.push({
          day: addDays(o.day, 3),
          order: 1000 + i,
          run: () => api.post(`${API}/sales/orders/${state.id}/cancel`),
        });
    }
    await inOrder(run, events);
  },

  async money(run) {
    const { api, story } = run;
    const ids = await orderIds(run);
    const stock = run.modules.has('inventory');
    const books = run.modules.has('accounting');
    const events: Event[] = [];
    for (const [i, o] of story.orders.entries()) {
      const orderId = ids[i];
      if (stock && (o.state === 'delivered' || o.state === 'invoiced'))
        events.push({
          day: o.deliveredDay,
          order: 0,
          run: async () => {
            const picking = await openPicking(run, 'sale', orderId);
            if (picking) await api.post(`${API}/inventory/transfers/${picking}/validate`);
          },
        });
      if (!books || o.state !== 'invoiced') continue;
      const state = { id: '', total: 0, paid: 0 };
      events.push({
        day: o.invoiceDay,
        order: 1,
        run: async () => {
          const invoice = await api.post<{ id: string }>(`${API}/sales/orders/${orderId}/invoice`);
          const posted = await postOn(run, invoice.id, o.invoiceDay);
          state.id = invoice.id;
          state.total = Number(posted.amountTotal);
        },
      });
      for (const p of o.payments)
        events.push({
          day: p.day,
          order: 2,
          run: async () => {
            const amount = p.share >= 1 ? cents(state.total - state.paid) : cents(state.total * p.share);
            state.paid = cents(state.paid + amount);
            const customer = story.contacts.find((c) => c.key === o.customer);
            await api.post(`${API}/accounting/invoices/${state.id}/payments`, {
              amount,
              date: p.day,
              method: customer?.kind === 'person' ? 'cash' : 'bank',
            });
          },
        });
    }
    await inOrder(run, events);
  },

  async notes(run) {
    const { api, story, modules } = run;
    const people = await contactIds(run);
    const items = await productIds(run);
    const deals = modules.has('crm') ? await leadIds(run) : [];
    const orders = modules.has('sales') ? await orderIds(run) : [];
    const purchases = modules.has('purchase') ? await purchaseIds(run) : [];
    const billed = orders.length
      ? await run.db
          .select({ id: invoices.id, orderId: invoices.saleOrderId })
          .from(invoices)
          .where(and(eq(invoices.tenantId, run.sampleId), inArray(invoices.saleOrderId, orders)))
      : [];
    const find = (ref: RecordRef): [string, string | undefined] => {
      switch (ref.type) {
        case 'contact':
          return ['contact', people.get(ref.key)];
        case 'product':
          return ['product', items.get(ref.sku)];
        case 'lead':
          return ['lead', deals[ref.index]];
        case 'sale_order':
          return ['sale_order', orders[ref.index]];
        case 'purchase_order':
          return ['purchase_order', purchases[ref.index]];
        case 'invoice':
          return ['invoice', billed.find((b) => b.orderId === orders[ref.order])?.id];
      }
    };
    const events: Event[] = [];
    for (const note of story.notes) {
      const [type, id] = find(note.on);
      if (id)
        events.push({
          day: note.day,
          order: 0,
          run: () => api.post(`${API}/records/${type}/${id}/notes`, { text: note.text }),
        });
    }
    for (const f of story.followUps) {
      const [type, id] = find(f.on);
      // Planned about a week before it is due.
      const day = [addDays(f.dueDate, -7), story.today].sort()[0];
      if (id)
        events.push({
          day,
          order: 1,
          run: () =>
            api.post(`${API}/records/${type}/${id}/follow-ups`, {
              kind: f.kind,
              text: f.text,
              dueDate: f.dueDate,
            }),
        });
    }
    await inOrder(run, events);
  },
};

export async function runStep(key: SampleStepKey, run: Run) {
  await STEPS[key](run);
  await run.clock.flush();
}
