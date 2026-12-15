import { RECORD_TYPES, type RecordType } from '@oboo/shared';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EventBus } from '../src/core/events';
import { withTenant } from '../src/core/tenancy';
import { queryRows } from '../src/db/client';
import { createTestApp, login, PASSWORD, signup } from './helpers';

type Api = Awaited<ReturnType<typeof signup>>['api'];
interface Plan {
  id: string;
  text: string;
  dueIn: number;
  assigneeName: string | null;
}
interface Past {
  id: string;
  type: string;
  text: string;
  kind: string | null;
  userName: string | null;
}

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: Awaited<ReturnType<typeof signup>>;
let other: Awaited<ReturnType<typeof signup>>;
let api: Api;
let viewer: Api;
let viewerId: string;
const ids = {} as Record<RecordType, string>;

const V1 = '/api/v1';
const notesOf = (client: Api, type: RecordType, id = ids[type]) =>
  client.get<{ today: string; planned: Plan[]; past: Past[]; more: boolean }>(
    `${V1}/records/${type}/${id}/notes`,
  );
const plan = (client: Api, type: RecordType, body: object) =>
  client.post<{ id: string }>(`${V1}/records/${type}/${ids[type]}/follow-ups`, body);
const inDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  ctx = await createTestApp();
  owner = await signup(ctx.app, {
    company: 'Mug Shop',
    modules: ['crm', 'sales', 'inventory', 'purchase', 'accounting'],
  });
  other = await signup(ctx.app, {
    company: 'Other Shop',
    modules: ['crm', 'sales', 'inventory', 'purchase', 'accounting'],
  });
  api = owner.api;
  viewerId = (
    await api.post(`${V1}/users`, {
      name: 'Vera Viewer',
      email: 'vera@test.local',
      role: 'viewer',
      password: PASSWORD,
    })
  ).id;
  await api.post(`${V1}/users`, {
    name: 'Uma User',
    email: 'uma@test.local',
    role: 'user',
    password: PASSWORD,
  });
  viewer = await login(ctx.app, 'vera@test.local');

  // One record of every kind.
  const cafe = await api.post(`${V1}/contacts`, { name: 'Corner Cafe', isVendor: true });
  const mug = await api.post(`${V1}/products`, { name: 'Blue mug', salePrice: 10, cost: 4 });
  const deal = await api.post(`${V1}/crm/leads`, { title: 'Monthly mugs', partnerId: cafe.id });
  const lines = [{ productId: mug.id, quantity: 2 }];
  const sale = await api.post(`${V1}/sales/orders`, { partnerId: cafe.id, lines });
  const purchase = await api.post(`${V1}/purchase/orders`, { partnerId: cafe.id, lines });
  const confirmed = await api.post(`${V1}/purchase/orders/${purchase.id}/confirm`);
  const invoice = await api.post(`${V1}/accounting/invoices`, {
    kind: 'out_invoice',
    partnerId: cafe.id,
    lines,
  });
  Object.assign(ids, {
    contact: cafe.id,
    product: mug.id,
    lead: deal.id,
    sale_order: sale.id,
    purchase_order: purchase.id,
    transfer: confirmed.pickings[0].id,
    invoice: invoice.id,
  });
});
afterAll(() => ctx.close());

describe('notes and follow-ups on every record', () => {
  it.each(RECORD_TYPES)('%s keeps a note, a follow-up and its history', async (type) => {
    await api.post(`${V1}/records/${type}/${ids[type]}/notes`, { text: '  Ring the bell twice  ' });
    const { today } = await notesOf(api, type);
    await plan(api, type, { kind: 'call', text: `Call about the ${type}`, dueDate: today });

    const { planned, past } = await notesOf(api, type);
    expect(planned).toHaveLength(1);
    expect(planned[0]).toMatchObject({ dueIn: 0, assigneeName: owner.me.user.name });
    expect(past[0]).toMatchObject({ type: 'note', text: 'Ring the bell twice' });
    expect(past.some((p) => p.type === 'change' && p.text.includes('created'))).toBe(true);
  });

  it('shows everything I have to do in one list, with the name of each record', async () => {
    const mine = await api.get(`${V1}/follow-ups`);
    expect(mine).toMatchObject({ now: RECORD_TYPES.length, total: RECORD_TYPES.length });
    const titles = Object.fromEntries(
      mine.items.map((f: { entity: string; title: string }) => [f.entity, f.title]),
    );
    expect(titles).toMatchObject({
      contact: 'Corner Cafe',
      product: 'Blue mug',
      lead: 'Monthly mugs',
      sale_order: 'S00001, Corner Cafe',
      purchase_order: 'P00001, Corner Cafe',
      transfer: 'WH/IN/00001, Corner Cafe',
      invoice: 'Draft invoice, Corner Cafe',
    });
  });

  it('puts the follow-up that is due first in every list', async () => {
    const { today } = await notesOf(api, 'lead');
    await plan(api, 'lead', { kind: 'email', text: 'Late one', dueDate: inDays(today, -2) });
    await plan(api, 'lead', { kind: 'todo', text: 'Far away', dueDate: inDays(today, 9) });
    const lists: [string, RecordType][] = [
      ['contacts', 'contact'],
      ['products', 'product'],
      ['crm/leads', 'lead'],
      ['sales/orders', 'sale_order'],
      ['purchase/orders', 'purchase_order'],
      ['inventory/transfers', 'transfer'],
      ['accounting/invoices', 'invoice'],
    ];
    for (const [path, type] of lists) {
      const { items } = await api.get<{ items: { id: string; next: Plan | null }[] }>(`${V1}/${path}`);
      const row = items.find((i) => i.id === ids[type])!;
      expect(row.next?.text, path).toBe(type === 'lead' ? 'Late one' : `Call about the ${type}`);
    }
    const mine = await api.get(`${V1}/follow-ups`);
    expect(mine.items[0]).toMatchObject({ text: 'Late one', dueIn: -2 });
    expect(mine.now).toBe(RECORD_TYPES.length + 1);
  });

  it("counts days in the company's own time zone", async () => {
    const zone = (timezone: string) => api.put(`${V1}/company`, { settings: { timezone } });
    // These two places are 26 hours apart, so it is never the same day in both.
    await zone('Pacific/Kiritimati');
    const east = (await notesOf(api, 'contact')).today;
    await zone('Etc/GMT+12');
    const west = (await notesOf(api, 'contact')).today;
    expect(west < east).toBe(true);
    const days = (Date.parse(east) - Date.parse(west)) / 86_400_000;
    const { id } = await plan(api, 'contact', { kind: 'call', text: 'Zone', dueDate: east });
    const due = async () => (await notesOf(api, 'contact')).planned.find((p) => p.id === id)!.dueIn;
    expect(await due()).toBe(days);
    await zone('Pacific/Kiritimati');
    expect(await due()).toBe(0);
    await zone('UTC');
    await api.request('DELETE', `${V1}/follow-ups/${id}`);
  });
});

describe('working through follow-ups', () => {
  it('is changed, done, taken back and removed', async () => {
    const { today } = await notesOf(api, 'sale_order');
    const { id } = await plan(api, 'sale_order', { kind: 'call', text: 'Ask the size', dueDate: today });
    await api.patch(`${V1}/follow-ups/${id}`, { dueDate: inDays(today, 3) });
    const changed = (await notesOf(api, 'sale_order')).planned.find((p) => p.id === id);
    expect(changed).toMatchObject({ text: 'Ask the size', dueIn: 3, kind: 'call' });

    await api.post(`${V1}/follow-ups/${id}/done`);
    const after = await notesOf(api, 'sale_order');
    expect(after.planned.some((p) => p.id === id)).toBe(false);
    expect(after.past[0]).toMatchObject({
      id,
      type: 'follow_up',
      kind: 'call',
      userName: owner.me.user.name,
    });
    // What is done stays in the history.
    expect((await api.request('PATCH', `${V1}/follow-ups/${id}`, { text: 'x' })).status).toBe(409);
    expect((await api.request('DELETE', `${V1}/follow-ups/${id}`)).status).toBe(409);

    await api.post(`${V1}/follow-ups/${id}/undo`);
    expect((await notesOf(api, 'sale_order')).planned.some((p) => p.id === id)).toBe(true);
    expect((await api.request('DELETE', `${V1}/follow-ups/${id}`)).status).toBe(200);
    expect((await notesOf(api, 'sale_order')).planned.some((p) => p.id === id)).toBe(false);
  });

  it('refuses what makes no sense', async () => {
    const url = `${V1}/records/lead/${ids.lead}`;
    const good = { kind: 'call', text: 'x', dueDate: '2026-05-01' };
    expect((await api.request('POST', `${url}/notes`, { text: '  ' })).status).toBe(400);
    expect((await api.request('POST', `${url}/follow-ups`, { ...good, text: '' })).status).toBe(400);
    expect((await api.request('POST', `${url}/follow-ups`, { ...good, dueDate: '2026-02-31' })).status).toBe(
      400,
    );
    expect((await api.request('POST', `${url}/follow-ups`, { ...good, kind: 'fax' })).status).toBe(400);
    expect((await api.request('GET', `${V1}/records/user/${ids.lead}/notes`)).status).toBe(400);
    expect((await api.request('GET', `${V1}/records/contact/${ids.lead}/notes`)).status).toBe(404);
    // Someone from another company can't be asked to do it.
    const stranger = { ...good, assigneeId: other.me.user.id };
    expect((await api.request('POST', `${url}/follow-ups`, stranger)).status).toBe(400);
    const owned = { title: 'x', ownerId: other.me.user.id };
    expect((await api.request('POST', `${V1}/crm/leads`, owned)).status).toBe(400);
    expect((await api.request('PATCH', `${V1}/crm/leads/${ids.lead}`, owned)).status).toBe(400);
  });

  it('limits a long history and says that there is more', async () => {
    for (let n = 1; n <= 4; n++)
      await api.post(`${V1}/records/product/${ids.product}/notes`, { text: `Note ${n}` });
    const url = `${V1}/records/product/${ids.product}/notes`;
    const short = await api.get(`${url}?limit=3`);
    expect(short.past.map((p: Past) => p.text)).toEqual(['Note 4', 'Note 3', 'Note 2']);
    expect(short.more).toBe(true);
    expect((await api.get(`${url}?limit=100`)).more).toBe(false);
  });
});

describe('the history of a record', () => {
  it('names the fields that changed, and nothing when nothing did', async () => {
    const contact = await api.post(`${V1}/contacts`, { name: 'Hill Road', phone: '1', city: 'Murree' });
    const form = { name: 'Hill Road', phone: '2', city: 'Murree', isCustomer: true };
    await api.patch(`${V1}/contacts/${contact.id}`, form);
    await api.patch(`${V1}/contacts/${contact.id}`, form);
    const { past } = await notesOf(api, 'contact', contact.id);
    expect(past.map((p) => p.text)).toEqual(['Changed phone', 'Contact Hill Road created']);

    const product = await api.post(`${V1}/products`, { name: 'Bowl', salePrice: 12 });
    await api.patch(`${V1}/products/${product.id}`, { salePrice: 12.5, taxRate: 0 });
    expect((await notesOf(api, 'product', product.id)).past[0].text).toBe('Changed sale price');
  });

  it('logs that a quotation was sent, once', async () => {
    const order = await api.post(`${V1}/sales/orders`, {
      partnerId: ids.contact,
      lines: [{ description: 'Delivery', quantity: 1, unitPrice: 5 }],
    });
    await api.post(`${V1}/sales/orders/${order.id}/send`);
    await api.post(`${V1}/sales/orders/${order.id}/send`);
    const { past } = await notesOf(api, 'sale_order', order.id);
    expect(past.filter((p) => p.text.includes('marked as sent'))).toHaveLength(1);
  });
});

describe('who may do what', () => {
  it('a viewer reads, but only finishes what was given to them', async () => {
    const { today } = await notesOf(viewer, 'lead');
    const note = { text: 'No' };
    const url = `${V1}/records/lead/${ids.lead}`;
    const body = { kind: 'call', text: 'For Vera', dueDate: today, assigneeId: viewerId };
    expect((await viewer.request('POST', `${url}/notes`, note)).status).toBe(403);
    expect((await viewer.request('POST', `${url}/follow-ups`, body)).status).toBe(403);

    const hers = await plan(api, 'lead', body);
    const ours = (await notesOf(api, 'lead')).planned.find((p) => p.id !== hers.id)!;
    expect((await viewer.get(`${V1}/follow-ups`)).items).toMatchObject([
      { id: hers.id, title: 'Monthly mugs' },
    ]);
    expect((await viewer.request('POST', `${V1}/follow-ups/${ours.id}/done`, {})).status).toBe(403);
    expect((await viewer.request('PATCH', `${V1}/follow-ups/${hers.id}`, { text: 'x' })).status).toBe(403);
    expect((await viewer.request('POST', `${V1}/follow-ups/${hers.id}/done`, {})).status).toBe(200);
    expect((await viewer.get(`${V1}/follow-ups`)).total).toBe(0);
  });

  it('follows the permissions of the app that the record is in', async () => {
    const user = await login(ctx.app, 'uma@test.local');
    const note = { text: 'Paid by card' };
    expect((await user.request('POST', `${V1}/records/contact/${ids.contact}/notes`, note)).status).toBe(201);
    expect((await user.request('GET', `${V1}/records/invoice/${ids.invoice}/notes`)).status).toBe(200);
    expect((await user.request('POST', `${V1}/records/invoice/${ids.invoice}/notes`, note)).status).toBe(403);
  });

  it('only the writer removes a note', async () => {
    const user = await login(ctx.app, 'uma@test.local');
    const { id } = await user.post(`${V1}/records/contact/${ids.contact}/notes`, { text: 'Wrong customer' });
    expect((await api.request('DELETE', `${V1}/notes/${id}`)).status).toBe(403);
    expect((await user.request('DELETE', `${V1}/notes/${id}`)).status).toBe(200);
    expect((await notesOf(api, 'contact')).past.some((p) => p.id === id)).toBe(false);
  });

  it('hides the follow-ups of an app that is not installed', async () => {
    const solo = await signup(ctx.app, { modules: ['crm'] });
    const deal = await solo.api.post(`${V1}/crm/leads`, { title: 'Solo' });
    const url = `${V1}/records/lead/${deal.id}`;
    await solo.api.post(`${url}/follow-ups`, { kind: 'call', text: 'x', dueDate: '2026-01-01' });
    expect((await solo.api.get(`${V1}/follow-ups`)).total).toBe(1);
    await solo.api.post(`${V1}/modules/crm/uninstall`);
    expect((await solo.api.get(`${V1}/follow-ups`)).total).toBe(0);
    expect((await solo.api.request('GET', `${url}/notes`)).status).toBe(403);
    await solo.api.post(`${V1}/modules/crm/install`);
    expect((await solo.api.get(`${V1}/follow-ups`)).total).toBe(1);
  });
});

describe('another company', () => {
  it("can't read, write, finish or remove anything", async () => {
    const { planned, past } = await notesOf(api, 'lead');
    const note = past.find((p) => p.type === 'note')!;
    for (const type of RECORD_TYPES) {
      const url = `${V1}/records/${type}/${ids[type]}`;
      expect((await other.api.request('GET', `${url}/notes`)).status, type).toBe(404);
      expect((await other.api.request('POST', `${url}/notes`, { text: 'x' })).status, type).toBe(404);
      const body = { kind: 'call', text: 'x', dueDate: '2026-01-01' };
      expect((await other.api.request('POST', `${url}/follow-ups`, body)).status, type).toBe(404);
    }
    const followUp = `${V1}/follow-ups/${planned[0].id}`;
    expect((await other.api.request('PATCH', followUp, { text: 'x' })).status).toBe(404);
    expect((await other.api.request('POST', `${followUp}/done`, {})).status).toBe(404);
    expect((await other.api.request('DELETE', followUp)).status).toBe(404);
    expect((await other.api.request('DELETE', `${V1}/notes/${note.id}`)).status).toBe(404);
    expect((await other.api.get(`${V1}/follow-ups`)).total).toBe(0);
    expect((await notesOf(api, 'lead')).planned).toHaveLength(planned.length);
  });

  it('is kept out by the database itself', async () => {
    const asOther = <T>(query: ReturnType<typeof sql>) =>
      withTenant(
        ctx.database.db,
        {
          appRole: 'oboo_app',
          tenantId: other.me.tenant.id,
          userId: other.me.user.id,
          modules: new Set(),
          bus: new EventBus(),
        },
        (tx) => queryRows<T>(tx, query),
      );
    expect(await asOther(sql`select id from notes`)).toEqual([]);
    expect(await asOther(sql`select id from follow_ups`)).toEqual([]);
    const mine = owner.me.tenant.id;
    await expect(
      asOther(
        sql`insert into notes (tenant_id, entity, entity_id, text) values (${mine}, 'lead', ${ids.lead}, 'x')`,
      ),
    ).rejects.toThrow();
    // The migration that added these tables kept the narrower rules of the older ones.
    await expect(asOther(sql`update audit_logs set summary = 'x'`)).rejects.toThrow();
    await expect(asOther(sql`delete from memberships`)).rejects.toThrow();
  });
});
