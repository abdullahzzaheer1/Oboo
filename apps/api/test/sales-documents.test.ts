import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { queryRows } from '../src/db/client';
import { InjectClient } from '../src/lib/inject-client';
import { addMember, createTestApp, signup } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: Awaited<ReturnType<typeof signup>>;
let lawn: { id: string };
let dupatta: { id: string };
let shop: { id: string };
let wholesale: { id: string; name: string };
const V1 = '/api/v1';
const run = (query: ReturnType<typeof sql>) => queryRows<any>(ctx.database.db, query);

beforeAll(async () => {
  ctx = await createTestApp();
  owner = await signup(ctx.app, {
    company: 'Noor Textiles',
    modules: ['contacts', 'products', 'sales', 'accounting'],
  });
  lawn = await owner.api.post(`${V1}/products`, { name: 'Lawn suit', salePrice: 100, type: 'service' });
  dupatta = await owner.api.post(`${V1}/products`, { name: 'Silk dupatta', salePrice: 40, type: 'service' });
  wholesale = await owner.api.post(`${V1}/sales/price-lists`, {
    name: 'Wholesale',
    discount: 10,
    items: [
      { productId: lawn.id, minQuantity: 1, price: 95 },
      { productId: lawn.id, minQuantity: 10, price: 90 },
    ],
  });
  shop = await owner.api.post(`${V1}/contacts`, {
    name: 'Rang Boutique',
    email: 'orders@rang.example',
    city: 'Lahore',
    country: 'PK',
    priceListId: wholesale.id,
  });
});
afterAll(() => ctx.close());

const quote = (body: object) => owner.api.post(`${V1}/sales/orders`, { partnerId: shop.id, ...body });

describe('price lists', () => {
  it('prices a quotation from the customer’s own list', async () => {
    const order = await quote({
      lines: [
        { productId: lawn.id, quantity: 12 },
        { productId: dupatta.id, quantity: 2 },
      ],
    });
    expect(order.priceListName).toBe('Wholesale');
    expect(order.lines.map((l: any) => [l.unitPrice, l.discount, l.subtotal])).toEqual([
      ['90.00', '0.00', '1080.00'], // the fixed price from 10 pieces
      ['40.00', '10.00', '72.00'], // its own price, less the list's 10%
    ]);
    expect(order.amountTotal).toBe('1152.00');
  });

  it('keeps the prices and discounts the form sends, and lets a quotation use no list', async () => {
    const order = await quote({
      priceListId: null,
      lines: [{ productId: lawn.id, quantity: 2, unitPrice: 100, discount: 25, taxRate: 10 }],
    });
    expect(order.priceListId).toBeNull();
    expect(order.lines[0]).toMatchObject({ discount: '25.00', subtotal: '150.00' });
    expect([order.amountUntaxed, order.amountTax, order.amountTotal]).toEqual(['150.00', '15.00', '165.00']);
    const plain = await quote({ priceListId: null, lines: [{ productId: lawn.id, quantity: 12 }] });
    expect(plain.lines[0]).toMatchObject({ unitPrice: '100.00', discount: '0.00' });
  });

  it('refuses a discount above 100% and two prices for the same quantity', async () => {
    const bad = await owner.api.request('POST', `${V1}/sales/orders`, {
      partnerId: shop.id,
      lines: [{ productId: lawn.id, quantity: 1, discount: 120 }],
    });
    expect(bad.status).toBe(400);
    const twice = await owner.api.request('POST', `${V1}/sales/price-lists`, {
      name: 'Twice',
      items: [
        { productId: lawn.id, minQuantity: 5, price: 1 },
        { productId: lawn.id, minQuantity: 5, price: 2 },
      ],
    });
    expect(twice.status).toBe(400);
  });

  it('lets salespeople read price lists, but only owners and admins change them', async () => {
    const seller = await addMember(ctx.app, owner.api, {
      name: 'Sana Seller',
      email: 'sana@noor.example',
      role: 'user',
    });
    const { items } = await seller.get(`${V1}/sales/price-lists`);
    expect(items.map((l: any) => l.name)).toEqual(['Wholesale']);
    expect(items[0].items.map((i: any) => [i.productName, i.minQuantity, i.price])).toEqual([
      ['Lawn suit', '1.000', '95.00'],
      ['Lawn suit', '10.000', '90.00'],
    ]);
    const res = await seller.request('POST', `${V1}/sales/price-lists`, { name: 'Mine', discount: 50 });
    expect(res.status).toBe(403);
  });

  it('removes a price list from customers, keeps its name on old quotations and refuses it on new ones', async () => {
    const list = await owner.api.post(`${V1}/sales/price-lists`, { name: 'Eid sale', discount: 20 });
    const buyer = await owner.api.post(`${V1}/contacts`, { name: 'Eid buyer', priceListId: list.id });
    const before = await owner.api.post(`${V1}/sales/orders`, {
      partnerId: buyer.id,
      lines: [{ productId: dupatta.id, quantity: 1 }],
    });
    expect(before.lines[0].discount).toBe('20.00');
    await owner.api.ok('DELETE', `${V1}/sales/price-lists/${list.id}`);
    expect((await owner.api.get(`${V1}/contacts/${buyer.id}`)).priceListId).toBeNull();
    expect((await owner.api.get(`${V1}/sales/orders/${before.id}`)).priceListName).toBe('Eid sale');
    const after = await owner.api.request('POST', `${V1}/sales/orders`, {
      partnerId: buyer.id,
      priceListId: list.id,
      lines: [{ productId: dupatta.id, quantity: 1 }],
    });
    expect(after.status).toBe(400);
    const contact = await owner.api.request('PATCH', `${V1}/contacts/${buyer.id}`, { priceListId: list.id });
    expect(contact.status).toBe(400);
  });
});

describe('PDF and email', () => {
  it('draws a quotation as a PDF, to show or to save', async () => {
    const order = await quote({ lines: [{ productId: lawn.id, quantity: 3 }] });
    const shown = await owner.api.file(`${V1}/sales/orders/${order.id}/pdf`);
    expect(shown.status).toBe(200);
    expect(shown.headers['content-type']).toBe('application/pdf');
    expect(shown.headers['content-disposition']).toBe(`inline; filename="Quotation ${order.number}.pdf"`);
    expect(shown.bytes.subarray(0, 5).toString()).toBe('%PDF-');
    const saved = await owner.api.file(`${V1}/sales/orders/${order.id}/pdf?download=1`);
    expect(saved.headers['content-disposition']).toMatch(/^attachment;/);
  });

  it('emails a quotation with its PDF and marks it as sent', async () => {
    const order = await quote({ lines: [{ productId: dupatta.id, quantity: 5 }] });
    const sent = await owner.api.post(`${V1}/sales/orders/${order.id}/email`, {
      to: 'orders@rang.example',
      subject: `Quotation ${order.number}`,
      message: 'Hello Rang,\n\nHere are the prices we spoke about.',
    });
    expect(sent.status).toBe('sent');
    const { items } = await new InjectClient(ctx.app).get(`${V1}/dev/mailbox`);
    const email = items.find((m: any) => m.subject === `Quotation ${order.number}`);
    expect(email.toAddress).toBe('orders@rang.example');
    expect(email.text).toContain('Here are the prices we spoke about.');
    expect(email.attachments).toEqual([
      expect.objectContaining({ filename: `Quotation ${order.number}.pdf`, contentType: 'application/pdf' }),
    ]);
    expect(email.attachments[0].data).toBeUndefined(); // the list names files; each opens on its own
    const file = await new InjectClient(ctx.app).file(`${V1}/dev/mailbox/${email.id}/files/0`);
    expect(file.bytes.subarray(0, 5).toString()).toBe('%PDF-');
    const [log] = await run(
      sql`select summary from audit_logs where entity_id = ${order.id} and action = 'email'`,
    );
    expect(log.summary).toBe(`Quotation ${order.number} emailed to orders@rang.example`);
  });

  it('refuses a wrong address and a cancelled order', async () => {
    const order = await quote({ lines: [{ productId: dupatta.id, quantity: 1 }] });
    const wrong = await owner.api.request('POST', `${V1}/sales/orders/${order.id}/email`, {
      to: 'not an email',
      subject: 'Hi',
    });
    expect(wrong.status).toBe(400);
    await owner.api.post(`${V1}/sales/orders/${order.id}/cancel`);
    const cancelled = await owner.api.request('POST', `${V1}/sales/orders/${order.id}/email`, {
      to: 'orders@rang.example',
      subject: 'Hi',
    });
    expect(cancelled.status).toBe(409);
  });

  it('carries discounts onto the invoice, and sends the invoice only once it is posted', async () => {
    const order = await quote({
      lines: [{ productId: lawn.id, quantity: 4, unitPrice: 100, discount: 15, taxRate: 0 }],
    });
    await owner.api.post(`${V1}/sales/orders/${order.id}/confirm`);
    const draft = await owner.api.post(`${V1}/sales/orders/${order.id}/invoice`);
    expect(draft.lines[0]).toMatchObject({ discount: '15.00', subtotal: '340.00' });
    const preview = await owner.api.file(`${V1}/accounting/invoices/${draft.id}/pdf`);
    expect(preview.headers['content-disposition']).toBe('inline; filename="Draft invoice Draft.pdf"');
    const early = await owner.api.request('POST', `${V1}/accounting/invoices/${draft.id}/email`, {
      to: 'orders@rang.example',
      subject: 'Your invoice',
    });
    expect(early.status).toBe(409);

    const posted = await owner.api.post(`${V1}/accounting/invoices/${draft.id}/post`);
    expect(posted.amountTotal).toBe('340.00');
    await owner.api.post(`${V1}/accounting/invoices/${draft.id}/email`, {
      to: 'orders@rang.example',
      subject: `Invoice ${posted.number}`,
    });
    const { items } = await new InjectClient(ctx.app).get(`${V1}/dev/mailbox`);
    const email = items.find((m: any) => m.subject === `Invoice ${posted.number}`);
    expect(email.text).toContain(`Please find invoice ${posted.number}`);
    expect(email.attachments[0].filename).toBe(`Invoice ${posted.number.replace(/\//g, '-')}.pdf`);
  });

  it('keeps another company’s papers out of reach', async () => {
    const order = await quote({ lines: [{ productId: lawn.id, quantity: 1 }] });
    const other = await signup(ctx.app, { modules: ['contacts', 'products', 'sales'] });
    expect((await other.api.file(`${V1}/sales/orders/${order.id}/pdf`)).status).toBe(404);
    const res = await other.api.request('POST', `${V1}/sales/orders/${order.id}/email`, {
      to: 'x@example.com',
      subject: 'Hi',
    });
    expect(res.status).toBe(404);
  });
});
