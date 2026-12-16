/** The summary the in-app AI helper reads: today's figures, only from apps the person may read. */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { queryRows } from '../src/db/client';
import { addMember, createTestApp, login, signup } from './helpers';

type Owner = Awaited<ReturnType<typeof signup>>;
type Api = Owner['api'];

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: Owner;
const V1 = '/api/v1';
const summary = (api: Api) => api.get(`${V1}/assistant/summary`);
const run = (query: ReturnType<typeof sql>) => queryRows(ctx.database.db, query);

beforeAll(async () => {
  ctx = await createTestApp();
  owner = await signup(ctx.app, {
    company: 'Noor Lawn',
    modules: ['sales', 'inventory', 'accounting', 'crm', 'helpdesk', 'manufacturing', 'pos'],
  });
  const { api } = owner;
  const partner = await api.post(`${V1}/contacts`, { name: 'Rang Boutique', email: 'buyer@rang.example' });
  const lawn = await api.post(`${V1}/products`, { name: 'Lawn suit', salePrice: 50, lowStockLevel: 5 });
  await api.post(`${V1}/inventory/adjustments`, { productId: lawn.id, countedQuantity: 10 });

  // A confirmed sale, invoiced and posted, so there is money to collect.
  const order = await api.post(`${V1}/sales/orders`, {
    partnerId: partner.id,
    lines: [{ productId: lawn.id, quantity: 2 }],
  });
  await api.post(`${V1}/sales/orders/${order.id}/confirm`);
  const invoice = await api.post(`${V1}/sales/orders/${order.id}/invoice`);
  await api.post(`${V1}/accounting/invoices/${invoice.id}/post`);

  // Two counter sales, one in cash and one by card, leave too little Lawn suit in stock.
  await api.post(`${V1}/pos/orders`, { payment: 'cash', lines: [{ productId: lawn.id, quantity: 1 }] });
  await api.post(`${V1}/pos/orders`, { payment: 'card', lines: [{ productId: lawn.id, quantity: 3 }] });

  await api.post(`${V1}/helpdesk/tickets`, { subject: 'Wrong size sent', priority: 'urgent' });
});
afterAll(() => ctx.close());

describe('assistant summary', () => {
  it("sums up today's business for the owner", async () => {
    const s = await summary(owner.api);
    expect(s).toMatchObject({
      company: 'Noor Lawn',
      user: owner.me.user.name,
      currency: 'USD',
      sales: { today: { amount: '100.00', orders: 1 }, thisMonth: { orders: 1 } },
      unpaidInvoices: { count: 1, total: '100.00', top: [{ customer: 'Rang Boutique', left: '100.00' }] },
      lowStock: { count: 1, top: [{ product: 'Lawn suit', lowStockLevel: '5.000' }] },
      helpdesk: { new: 1, open: 0, urgent: 1 },
      manufacturing: { ordersWaiting: 0 },
      pointOfSale: { salesToday: 2, totalToday: '200.00', cash: '50.00', card: '150.00' },
    });
    expect(s.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(s.appsInstalled).toEqual(expect.arrayContaining(['sales', 'pos', 'helpdesk']));
    // Figures only: no contact details travel to the helper.
    expect(JSON.stringify(s)).not.toContain('buyer@rang.example');
  });

  it('gives a role only the apps it can read', async () => {
    await addMember(ctx.app, owner.api, {
      name: 'Will Warehouse',
      email: 'will@noor.example',
      role: 'viewer',
    });
    const tenantId = owner.me.tenant.id;
    await run(sql`insert into roles (tenant_id, key, name, permissions)
      values (${tenantId}, 'stock', 'Stock', array['inventory.read', 'products.read'])`);
    await run(sql`update memberships set role_id = (select id from roles where tenant_id = ${tenantId} and key = 'stock')
      where tenant_id = ${tenantId} and user_id = (select id from users where email = 'will@noor.example')`);

    const s = await summary(await login(ctx.app, 'will@noor.example'));
    expect(s).toMatchObject({
      user: 'Will Warehouse',
      sales: null,
      unpaidInvoices: null,
      openDeals: null,
      helpdesk: null,
      manufacturing: null,
      pointOfSale: null,
      lowStock: { count: 1 },
    });
    expect(s.appsInstalled.sort()).toEqual(['inventory', 'products']);
  });

  it('never shows another company', async () => {
    const other = await signup(ctx.app, { company: 'Other Co', modules: ['sales', 'accounting', 'pos'] });
    const s = await summary(other.api);
    expect(s).toMatchObject({
      company: 'Other Co',
      sales: { today: { orders: 0 }, thisMonth: { orders: 0 } },
      unpaidInvoices: { count: 0, top: [] },
      pointOfSale: { salesToday: 0, totalToday: '0.00' },
    });
  });

  it('needs a signed-in person', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: `${V1}/assistant/summary` });
    expect(res.statusCode).toBe(401);
  });
});
