/** The home screen's figures: what counts as low stock, which day a sale belongs to, and who sees what. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { queryRows } from '../src/db/client';
import { createTestApp, login, PASSWORD, signup } from './helpers';

type Owner = Awaited<ReturnType<typeof signup>>;
type Api = Owner['api'];

let ctx: Awaited<ReturnType<typeof createTestApp>>;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

const run = (query: ReturnType<typeof sql>) => queryRows(ctx.database.db, query);
const dashboard = (api: Api) => api.get('/api/v1/dashboard');
const customer = (api: Api) => api.post('/api/v1/contacts', { name: 'Corner Cafe' });
const product = (api: Api, name: string, lowStockLevel?: number) =>
  api.post('/api/v1/products', { name, salePrice: 10, lowStockLevel });
const count = (api: Api, productId: string, countedQuantity: number) =>
  api.post('/api/v1/inventory/adjustments', { productId, countedQuantity });

/** Sell something and return the confirmed order. */
async function sell(api: Api, partnerId: string, line: Record<string, unknown>) {
  const order = await api.post('/api/v1/sales/orders', { partnerId, lines: [line] });
  return api.post(`/api/v1/sales/orders/${order.id}/confirm`);
}

describe('low stock', () => {
  let api: Api;
  let partnerId: string;
  const low = async () => (await dashboard(api)).lowStock;
  const names = async () => ((await low()).items as { name: string }[]).map((p) => p.name);

  beforeAll(async () => {
    ({ api } = await signup(ctx.app, { modules: ['sales', 'inventory', 'purchase'] }));
    partnerId = (await customer(api)).id;
  });

  it('warns at the level, not above it', async () => {
    const mug = await product(api, 'Blue mug', 20);
    await count(api, mug.id, 21);
    expect(await low()).toEqual({ count: 0, items: [] });
    await count(api, mug.id, 20);
    expect(await low()).toMatchObject({ count: 1, items: [{ name: 'Blue mug', productId: mug.id }] });
    await count(api, mug.id, 500);
  });

  it('without a level, warns only when the stock has run out', async () => {
    const bowl = await product(api, 'Clay bowl');
    expect(await names()).not.toContain('Clay bowl'); // new, never in stock
    await count(api, bowl.id, 1);
    expect(await names()).not.toContain('Clay bowl');
    await count(api, bowl.id, 0);
    expect(await names()).toContain('Clay bowl');
    await count(api, bowl.id, 50);
  });

  it('leaves out what is promised to customers, and shows what is on the way', async () => {
    const pot = await product(api, 'Tea pot', 5);
    await count(api, pot.id, 12);
    const order = await sell(api, partnerId, { productId: pot.id, quantity: 8 });
    const purchase = await api.post('/api/v1/purchase/orders', {
      partnerId,
      lines: [{ productId: pot.id, quantity: 60 }],
    });
    await api.post(`/api/v1/purchase/orders/${purchase.id}/confirm`);
    const [item] = (await low()).items;
    expect(item.name).toBe('Tea pot');
    expect([item.available, item.lowStockLevel, item.outgoing, item.incoming].map(Number)).toEqual([
      4, 5, 8, 60,
    ]);
    // Delivering the goods changes where they are, not how many are left to sell.
    await api.post(`/api/v1/inventory/transfers/${order.pickings[0].id}/validate`);
    expect(Number((await low()).items[0].available)).toBe(4);
    await count(api, pot.id, 500);
  });

  it('lists the emptiest first and counts the ones that do not fit', async () => {
    const left = { A: 8, B: 2, C: 0, D: 5, E: 9, F: 10, G: 1 };
    for (const [name, quantity] of Object.entries(left))
      await count(api, (await product(api, name, 10)).id, quantity);
    const { count: total, items } = await low();
    expect(total).toBe(7);
    expect(items.map((p: { name: string }) => p.name)).toEqual(['C', 'G', 'B', 'D', 'A', 'E']);
  });

  it('ignores services and archived products', async () => {
    const before = (await low()).count;
    await api.post('/api/v1/products', { name: 'Training', type: 'service', lowStockLevel: 5 });
    expect((await low()).count).toBe(before);
    const gone = await product(api, 'Old plate', 5);
    expect((await low()).count).toBe(before + 1);
    await api.request('DELETE', `/api/v1/products/${gone.id}`);
    expect((await low()).count).toBe(before);
  });

  it('keeps the level on the product, changes it and clears it', async () => {
    const jug = await product(api, 'Jug', 2.5);
    expect(jug.lowStockLevel).toBe('2.500');
    const path = `/api/v1/products/${jug.id}`;
    expect((await api.patch(path, { name: 'Big jug' })).lowStockLevel).toBe('2.500');
    expect((await api.patch(path, { lowStockLevel: null })).lowStockLevel).toBeNull();
    const { items } = await api.get('/api/v1/products?search=Big jug');
    expect(items[0].lowStockLevel).toBeNull();
    expect((await api.request('PATCH', path, { lowStockLevel: -1 })).status).toBe(400);
  });
});

describe('sales', () => {
  const ZONE = 'Pacific/Kiritimati'; // UTC+14: a new day starts there at 10:00 UTC
  let owner: Owner;
  let partnerId: string;
  /** Confirm an order of `amount` at a time given in SQL, where \`midnight\` is the start of today in the zone. */
  const sellAt = async (amount: number, when: string) => {
    const order = await sell(owner.api, partnerId, { description: 'Mugs', quantity: 1, unitPrice: amount });
    await run(
      sql`update sale_orders set confirmed_at = ((now() at time zone ${ZONE})::date::timestamp ${sql.raw(when)}) at time zone ${ZONE} where id = ${order.id}`,
    );
    return order;
  };
  const setZone = (timezone: string) => owner.api.put('/api/v1/company', { settings: { timezone } });

  beforeAll(async () => {
    owner = await signup(ctx.app, { modules: ['sales'] });
    partnerId = (await customer(owner.api)).id;
    await setZone(ZONE);
  });

  it('is 30 days and 12 months long, and starts at zero', async () => {
    const { sales } = await dashboard(owner.api);
    expect(sales.days).toHaveLength(30);
    expect(sales.months).toHaveLength(12);
    expect(new Set(sales.days.map((d: { amount: string }) => d.amount))).toEqual(new Set(['0.00']));
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date());
    expect(sales.days.at(-1).date).toBe(today);
    expect(sales.months.at(-1).date).toBe(`${today.slice(0, 7)}-01`);
  });

  it("puts each order on its day in the company's time zone", async () => {
    await sellAt(100, `+ interval '1 minute'`);
    await sellAt(30, `- interval '1 minute'`);
    await sellAt(12.5, `- interval '2 minutes'`);
    const { days } = (await dashboard(owner.api)).sales;
    expect(days.at(-1)).toMatchObject({ amount: '100.00', orders: 1 });
    expect(days.at(-2)).toMatchObject({ amount: '42.50', orders: 2 });
  });

  it('compares with the 30 days before, and leaves out drafts, cancelled and older orders', async () => {
    const before = (await dashboard(owner.api)).sales;
    await sellAt(7, `- interval '30 days'`); // the last of the 30 days before
    await sellAt(5, `- interval '59 days'`); // the first of them
    await sellAt(900, `- interval '59 days 1 minute'`);
    await sellAt(4000, `- interval '2 years'`);
    await owner.api.post('/api/v1/sales/orders', {
      partnerId,
      lines: [{ description: 'Only a quotation', quantity: 1, unitPrice: 70 }],
    });
    const cancelled = await sellAt(60, '');
    await owner.api.post(`/api/v1/sales/orders/${cancelled.id}/cancel`);
    const { sales, apps } = await dashboard(owner.api);
    expect(sales.days).toEqual(before.days);
    expect(sales.daysBefore).toBe('12.00');
    const year = sales.months.reduce((sum: number, m: { amount: string }) => sum + Number(m.amount), 0);
    expect(year).toBe(142.5 + 12 + 900);
    expect(apps.sales).toBe(1);
  });

  it('still works when the time zone is not a real one', async () => {
    await setZone('Karachi time');
    const { sales } = await dashboard(owner.api);
    expect(sales.days.at(-1).date).toBe(new Date().toISOString().slice(0, 10));
  });
});

describe('unpaid invoices', () => {
  it('adds up what is left, late ones first', async () => {
    const { api } = await signup(ctx.app, { modules: ['accounting'] });
    const partnerId = (await customer(api)).id;
    const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    const bill = async (kind: string, unitPrice: number, dueIn: number, post = true) => {
      const invoice = await api.post('/api/v1/accounting/invoices', {
        kind,
        partnerId,
        invoiceDate: day(-40),
        dueDate: day(dueIn),
        lines: [{ description: 'Mugs', quantity: 1, unitPrice }],
      });
      return post ? api.post(`/api/v1/accounting/invoices/${invoice.id}/post`) : invoice;
    };
    const pay = (id: string, amount: number) =>
      api.post(`/api/v1/accounting/invoices/${id}/payments`, { amount });

    await bill('out_invoice', 80, 4);
    await bill('out_invoice', 20, 0); // due today is not late
    const late = await bill('out_invoice', 100, -1);
    await pay(late.id, 40);
    await pay((await bill('out_invoice', 500, -9)).id, 500);
    await bill('out_invoice', 999, -20, false); // a draft
    await bill('in_invoice', 33, -5); // your own bill

    const { unpaid, apps } = await dashboard(api);
    expect(unpaid).toMatchObject({ count: 3, lateCount: 1, total: '160.00', late: '60.00' });
    expect(unpaid.items).toMatchObject([
      { id: late.id, partnerName: 'Corner Cafe', left: '60.00', partPaid: true, dueIn: -1 },
      { left: '20.00', partPaid: false, dueIn: 0 },
      { left: '80.00', partPaid: false, dueIn: 4 },
    ]);
    expect(apps.accounting).toBe('33.00');

    // Dollars and rupees can't be added up. The old invoices stay on the list, in their own currency.
    await api.put('/api/v1/company', { settings: { currency: 'PKR' } });
    await bill('out_invoice', 7, -2);
    const after = await dashboard(api);
    expect(after.unpaid).toMatchObject({ count: 4, lateCount: 2, total: '7.00', late: '7.00' });
    expect(after.unpaid.items.map((i: { currency: string }) => i.currency)).toEqual([
      'PKR',
      'USD',
      'USD',
      'USD',
    ]);
    expect(after.apps.accounting).toBe('0.00');
  });
});

describe('who sees what', () => {
  let owner: Owner;
  beforeAll(async () => {
    owner = await signup(ctx.app, { modules: ['sales', 'inventory', 'accounting', 'crm', 'purchase'] });
    const { api } = owner;
    const partnerId = (await customer(api)).id;
    const mug = await product(api, 'Secret mug', 5);
    const order = await sell(api, partnerId, { productId: mug.id, quantity: 3 });
    const invoice = await api.post(`/api/v1/sales/orders/${order.id}/invoice`);
    await api.post(`/api/v1/accounting/invoices/${invoice.id}/post`);
  });

  it('gives a role only the figures and activity of the apps it can read', async () => {
    await owner.api.post('/api/v1/users', {
      name: 'Will Warehouse',
      email: 'warehouse@test.local',
      role: 'viewer',
      password: PASSWORD,
    });
    const tenantId = owner.me.tenant.id;
    await run(sql`insert into roles (tenant_id, key, name, permissions)
      values (${tenantId}, 'warehouse', 'Warehouse', array['inventory.read', 'products.read'])`);
    await run(sql`update memberships set role_id = (select id from roles where tenant_id = ${tenantId} and key = 'warehouse')
      where tenant_id = ${tenantId} and user_id = (select id from users where email = 'warehouse@test.local')`);

    const all = await dashboard(owner.api);
    expect(all.sales.months.at(-1).orders).toBe(1);
    expect(all.unpaid.count).toBe(1);

    const mine = await dashboard(await login(ctx.app, 'warehouse@test.local'));
    expect(mine).toMatchObject({ sales: null, unpaid: null, apps: { products: 1, inventory: 1 } });
    expect(Object.keys(mine.apps)).toEqual(['products', 'inventory']);
    expect(mine.lowStock.items).toMatchObject([{ name: 'Secret mug' }]);
    const seen = new Set(mine.recent.map((a: { app: string | null }) => a.app));
    expect(seen.has('inventory')).toBe(true);
    for (const app of ['sales', 'accounting', 'contacts']) expect(seen.has(app)).toBe(false);
  });

  it('leaves out apps that are not installed', async () => {
    const { api } = await signup(ctx.app, { modules: ['crm'] });
    const { apps, sales, unpaid, lowStock } = await dashboard(api);
    expect({ sales, unpaid, lowStock }).toEqual({ sales: null, unpaid: null, lowStock: null });
    expect(apps.crm).toBe(0);
    expect(apps).not.toHaveProperty('accounting');
  });

  it('never shows another company', async () => {
    const other = await signup(ctx.app, {
      company: 'Other Co',
      modules: ['sales', 'inventory', 'accounting', 'crm', 'purchase'],
    });
    const dash = await dashboard(other.api);
    expect(dash.apps).toEqual({
      contacts: 0,
      products: 0,
      crm: 0,
      sales: 0,
      inventory: 0,
      purchase: 0,
      accounting: '0.00',
    });
    expect(dash.unpaid).toMatchObject({ count: 0, total: '0.00', items: [] });
    expect(dash.lowStock).toEqual({ count: 0, items: [] });
    expect(dash.sales.months.every((m: { orders: number }) => m.orders === 0)).toBe(true);
  });

  it('a new company starts with one line of activity, not one for each app', async () => {
    const { api } = await signup(ctx.app, { modules: ['sales', 'inventory'] });
    const summaries = async () =>
      (await dashboard(api)).recent.map((a: { summary: string }) => a.summary) as string[];
    expect(await summaries()).toEqual(['Workspace set up (custom)']);
    await api.post('/api/v1/modules/crm/install');
    expect((await summaries())[0]).toBe('CRM installed');
  });
});
