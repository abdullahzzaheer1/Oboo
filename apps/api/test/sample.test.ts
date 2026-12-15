import { SAMPLE_NAME, toCents, type SampleState } from '@oboo/shared';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { queryRows } from '../src/db/client';
import { writeStory } from '../src/core/sample/story';
import { createTestApp, login, PASSWORD, signup } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: Awaited<ReturnType<typeof signup>>;
let state: SampleState;

const ALL_APPS = ['crm', 'sales', 'purchase', 'inventory', 'accounting'] as const;
const FILL = 120_000;

type Api = Awaited<ReturnType<typeof signup>>['api'];

/** Opens the sample and does every step, as the filling window does. */
async function fill(api: Api) {
  let s: SampleState = await api.post('/api/v1/sample');
  while (!s.ready) s = await api.post('/api/v1/sample/next');
  return s;
}

const rows = <T>(query: ReturnType<typeof sql>) => queryRows<T>(ctx.database.db, query);
const countIn = async (table: string, tenantId: string) =>
  Number(
    (
      await rows<{ n: string }>(
        sql`select count(*) as n from ${sql.identifier(table)} where tenant_id = ${tenantId}`,
      )
    )[0].n,
  );

beforeAll(async () => {
  ctx = await createTestApp();
  owner = await signup(ctx.app, { company: 'Real Pottery', modules: [...ALL_APPS] });
  await owner.api.put('/api/v1/company', {
    settings: { currency: 'PKR', country: 'PK', timezone: 'Asia/Karachi' },
  });
  // The real company has some work of its own, which the sample must never touch.
  await owner.api.post('/api/v1/contacts', { name: 'A real customer' });
  for (const role of ['viewer', 'user', 'manager', 'admin'])
    await owner.api.post('/api/v1/users', {
      name: `A ${role}`,
      email: `${role}@sample.test`,
      role,
      password: PASSWORD,
    });
  state = await fill(owner.api);
}, FILL);
afterAll(() => ctx.close());

describe('the sample company', () => {
  it('is filled step by step with every app of the company', async () => {
    expect(state.name).toBe(SAMPLE_NAME);
    expect(state.ready).toBe(true);
    expect(state.done).toBe(7);
    expect(state.steps.map((s) => s.key)).toEqual([
      'contacts',
      'products',
      'purchases',
      'deals',
      'sales',
      'money',
      'notes',
    ]);
    const me = await owner.api.get('/api/v1/auth/me');
    expect(me.sample).toMatchObject({ id: state.id, originName: 'Real Pottery', ready: true });
    expect(me.companies.find((c: { id: string }) => c.id === state.id)).toMatchObject({ sample: true });
    // Opening it again gives the same one: one sample per person.
    expect((await owner.api.post('/api/v1/sample')).id).toBe(state.id);
  });

  it('only owners and admins can open one', async () => {
    for (const role of ['viewer', 'user', 'manager']) {
      const api = await login(ctx.app, `${role}@sample.test`);
      const res = await api.request('POST', '/api/v1/sample');
      expect(res.status, role).toBe(403);
    }
    const admin = await login(ctx.app, 'admin@sample.test');
    const opened = await admin.post('/api/v1/sample');
    expect(opened.id).not.toBe(state.id);
    expect(opened.ready).toBe(false);
    // The admin's half-made sample is not a company anyone sees yet, not even the admin.
    const me = await admin.get('/api/v1/auth/me');
    expect(me.companies.some((c: { sample: boolean }) => c.sample)).toBe(false);
    expect((await admin.request('POST', '/api/v1/auth/switch-company', { tenantId: opened.id })).status).toBe(
      409,
    );
    await admin.post('/api/v1/sample/remove');
  });

  it('opens with the currency of the real company, and its books balance', async () => {
    const api = await login(ctx.app, owner.email);
    const me = await api.post('/api/v1/auth/switch-company', { tenantId: state.id });
    expect(me.tenant).toMatchObject({ name: SAMPLE_NAME, sample: { originName: 'Real Pottery' } });
    expect(me.tenant.settings).toMatchObject({ currency: 'PKR', country: 'PK', timezone: 'Asia/Karachi' });

    const tb = await api.get('/api/v1/accounting/trial-balance');
    expect(tb.balanced).toBe(true);
    expect(toCents(tb.totalDebit)).toBeGreaterThan(0);
    // What customers still owe is exactly what the open invoices say.
    const invoices = await api.get('/api/v1/accounting/invoices?limit=200');
    const owed = invoices.items
      .filter((i: { kind: string; status: string }) => i.kind === 'out_invoice' && i.status === 'posted')
      .reduce(
        (s: number, i: { amountTotal: string; amountPaid: string }) =>
          s + toCents(i.amountTotal) - toCents(i.amountPaid),
        0,
      );
    const receivable = tb.accounts.find((a: { name: string }) => /receivable/i.test(a.name));
    expect(toCents(receivable.balance)).toBe(owed);
    // Every state of an invoice is there: paid, part paid, late.
    const dash = await api.get('/api/v1/dashboard');
    expect(dash.unpaid.lateCount).toBeGreaterThanOrEqual(3);
    expect(dash.unpaid.items.some((i: { partPaid: boolean }) => i.partPaid)).toBe(true);
    expect(invoices.items.some((i: { paymentStatus: string }) => i.paymentStatus === 'paid')).toBe(true);
  });

  it('has the stock the story says: nothing went below zero, three things run low', async () => {
    const api = await login(ctx.app, owner.email);
    await api.post('/api/v1/auth/switch-company', { tenantId: state.id });
    const story = writeStory({
      today: (
        await rows<{ d: string }>(sql`select to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM-DD') as d`)
      )[0].d,
      currency: 'PKR',
      country: 'PK',
      modules: [...ALL_APPS],
    });
    const { items } = await api.get('/api/v1/inventory/stock');
    for (const p of story.products.filter((p) => p.type === 'storable')) {
      const row = items.find((i: { sku: string }) => i.sku === p.sku);
      expect(Number(row.available), p.sku).toBe(p.finalStock);
    }
    expect(
      items
        .filter((i: { low: boolean }) => i.low)
        .map((i: { sku: string }) => i.sku)
        .sort(),
    ).toEqual(['MUG-SPK', 'PLT-HNG', 'POT-FAM']);
    // Walking through every move in time order, no shelf ever holds less than nothing.
    const low = await rows<{ min: string }>(sql`
      select min(running) as min from (
        select sum(case when d.kind = 'internal' then m.quantity when f.kind = 'internal' then -m.quantity else 0 end)
          over (partition by m.product_id order by m.done_at, m.id) as running
        from stock_moves m
        join stock_locations f on f.id = m.source_location_id
        join stock_locations d on d.id = m.dest_location_id
        join products p on p.id = m.product_id
        where m.tenant_id = ${state.id} and m.status = 'done' and p.type = 'storable'
      ) moves`);
    expect(Number(low[0].min)).toBeGreaterThanOrEqual(0);
  });

  it('tells a year of work with the dates it happened on', async () => {
    const api = await login(ctx.app, owner.email);
    await api.post('/api/v1/auth/switch-company', { tenantId: state.id });
    const orders = (await api.get('/api/v1/sales/orders?limit=200')).items;
    expect(orders.length).toBeGreaterThanOrEqual(55);
    const statuses = new Set(orders.map((o: { status: string }) => o.status));
    for (const s of ['draft', 'sent', 'confirmed', 'cancelled']) expect(statuses.has(s), s).toBe(true);
    const oldest = orders.at(-1);
    expect(Date.now() - Date.parse(oldest.orderDate)).toBeGreaterThan(300 * 86_400_000);
    // Confirmed on the day of the order, not today.
    const old = orders.filter((o: { confirmedAt: string | null }) => o.confirmedAt).at(-1);
    expect(old.confirmedAt.slice(0, 7)).toBe(old.orderDate.slice(0, 7));
    const deals = await rows<{ status: string; n: string }>(
      sql`select status, count(*) as n from crm_leads where tenant_id = ${state.id} group by status`,
    );
    expect(Object.fromEntries(deals.map((d) => [d.status, Number(d.n)]))).toEqual({
      open: 9,
      won: 3,
      lost: 2,
    });
    const mine = await api.get('/api/v1/follow-ups?limit=200');
    expect((mine.items ?? mine).length).toBeGreaterThanOrEqual(10);
  });

  it('is only for the person who opened it', async () => {
    // The real company has nothing of the sample.
    expect(await countIn('partners', owner.me.tenant.id)).toBe(1);
    expect(await countIn('sale_orders', owner.me.tenant.id)).toBe(0);
    // Colleagues can't go in, and nobody can be added to it.
    const admin = await login(ctx.app, 'admin@sample.test');
    expect((await admin.request('POST', '/api/v1/auth/switch-company', { tenantId: state.id })).status).toBe(
      403,
    );
    const other = await signup(ctx.app, { company: 'Someone else', modules: ['sales'] });
    expect(
      (await other.api.request('POST', '/api/v1/auth/switch-company', { tenantId: state.id })).status,
    ).toBe(403);
    const [order] = await rows<{ id: string }>(
      sql`select id from sale_orders where tenant_id = ${state.id} limit 1`,
    );
    expect((await other.api.request('GET', `/api/v1/sales/orders/${order.id}`)).status).toBe(404);

    const api = await login(ctx.app, owner.email);
    await api.post('/api/v1/auth/switch-company', { tenantId: state.id });
    const add = await api.request('POST', '/api/v1/users', {
      name: 'Friend',
      email: 'friend@sample.test',
      role: 'user',
      password: PASSWORD,
    });
    expect(add.status).toBe(403);
    expect((await api.request('POST', '/api/v1/sample')).status).toBe(409);
  });

  it('signing in opens the real company, not the sample', async () => {
    const api = await login(ctx.app, owner.email);
    expect((await api.get('/api/v1/auth/me')).tenant.id).toBe(owner.me.tenant.id);
  });

  it('a posted journal entry of a real company can never be deleted', async () => {
    await owner.api.post('/api/v1/auth/switch-company', { tenantId: owner.me.tenant.id });
    const customer = await owner.api.post('/api/v1/contacts', { name: 'Paying customer' });
    const invoice = await owner.api.post('/api/v1/accounting/invoices', {
      kind: 'out_invoice',
      partnerId: customer.id,
      lines: [{ description: 'Bowls', quantity: 2, unitPrice: 100 }],
    });
    await owner.api.post(`/api/v1/accounting/invoices/${invoice.id}/post`);
    const tenant = owner.me.tenant.id;
    await expect(
      ctx.database.db.execute(sql`delete from journal_entries where tenant_id = ${tenant}`),
    ).rejects.toThrow();
    await expect(
      ctx.database.db.execute(sql`delete from journal_lines where tenant_id = ${tenant}`),
    ).rejects.toThrow();
    // Not even while a sample is being removed: the exception is for that one company only.
    await expect(
      ctx.database.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('oboo.removing_tenant', ${state.id}, true)`);
        await tx.execute(sql`delete from tenants where id = ${tenant}`);
      }),
    ).rejects.toThrow();
    expect(await countIn('journal_entries', tenant)).toBeGreaterThan(0);
  });

  it(
    'restarts a sample that stopped halfway',
    async () => {
      const admin = await login(ctx.app, 'admin@sample.test');
      const first = await admin.post('/api/v1/sample');
      await admin.post('/api/v1/sample/next');
      expect(await countIn('partners', first.id)).toBeGreaterThan(0);
      const again = await admin.post('/api/v1/sample');
      expect(again.id).not.toBe(first.id);
      expect(again.done).toBe(0);
      expect((await rows(sql`select id from tenants where id = ${first.id}`)).length).toBe(0);
      await admin.post('/api/v1/sample/remove');
    },
    FILL,
  );

  it('removing it deletes the sample and nothing else', async () => {
    const api = await login(ctx.app, owner.email);
    await api.post('/api/v1/auth/switch-company', { tenantId: state.id });
    const before = await rows<{ n: string }>(
      sql`select count(*) as n from journal_entries where tenant_id <> ${state.id}`,
    );
    const me = await api.post('/api/v1/sample/remove');
    // Back in the real company, which is as it was.
    expect(me.tenant.id).toBe(owner.me.tenant.id);
    expect(me.sample).toBeNull();
    expect(me.companies.some((c: { sample: boolean }) => c.sample)).toBe(false);
    expect((await rows(sql`select id from tenants where id = ${state.id}`)).length).toBe(0);
    for (const table of [
      'partners',
      'sale_orders',
      'invoices',
      'journal_entries',
      'stock_moves',
      'audit_logs',
      'notes',
    ])
      expect(await countIn(table, state.id), table).toBe(0);
    expect(await countIn('partners', owner.me.tenant.id)).toBe(2);
    const after = await rows<{ n: string }>(
      sql`select count(*) as n from journal_entries where tenant_id <> ${state.id}`,
    );
    expect(after[0].n).toBe(before[0].n);
    expect((await api.request('POST', '/api/v1/sample/remove')).status).toBe(404);
  });

  it(
    'only fills the steps of the apps the company has',
    async () => {
      const small = await signup(ctx.app, { company: 'Just selling', modules: ['sales'] });
      const s = await fill(small.api);
      expect(s.steps.map((x) => x.key)).toEqual(['contacts', 'products', 'sales', 'notes']);
      await small.api.post('/api/v1/auth/switch-company', { tenantId: s.id });
      const orders = (await small.api.get('/api/v1/sales/orders?limit=200')).items;
      expect(orders.length).toBeGreaterThanOrEqual(55);
      await small.api.post('/api/v1/sample/remove');
    },
    FILL,
  );
});
