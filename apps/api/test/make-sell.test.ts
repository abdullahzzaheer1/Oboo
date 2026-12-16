import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addMember, createTestApp, signup } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: Awaited<ReturnType<typeof signup>>;
let seller: Awaited<ReturnType<typeof addMember>>;
const V1 = '/api/v1';
const ids: Record<string, string> = {};

async function product(name: string, extra: Record<string, unknown> = {}) {
  const p = await owner.api.post(`${V1}/products`, { name, salePrice: 10, ...extra });
  ids[name] = p.id;
  return p;
}
const count = (productId: string, countedQuantity: number) =>
  owner.api.post(`${V1}/inventory/adjustments`, { productId, countedQuantity });
async function stockOf(name: string) {
  const { items } = await owner.api.get(`${V1}/pos/products`);
  return items.find((p: { id: string }) => p.id === ids[name]).onHand;
}

beforeAll(async () => {
  ctx = await createTestApp();
  owner = await signup(ctx.app, { company: 'Noor Stitching', modules: ['contacts', 'manufacturing', 'pos'] });
  seller = await addMember(ctx.app, owner.api, {
    name: 'Sana Seller',
    email: 'sana@stitch.example',
    role: 'user',
  });
  await product('Fabric', { uom: 'm' });
  await product('Thread');
  await product('Suit', { salePrice: 100, taxRate: 17 });
  await product('Stitching help', { type: 'service', salePrice: 20 });
  await count(ids.Fabric, 10);
  await count(ids.Thread, 5);
});
afterAll(() => ctx.close());

describe('Manufacturing', () => {
  it('makes products from their recipe: parts leave stock, the product comes in', async () => {
    const bom = await owner.api.put(`${V1}/manufacturing/boms`, {
      productId: ids.Suit,
      quantity: 2,
      components: [
        { productId: ids.Fabric, quantity: 5 },
        { productId: ids.Thread, quantity: 1 },
      ],
    });
    // 10 m fabric is enough for 4 suits, 5 threads for 10.
    expect(bom).toMatchObject({ productName: 'Suit', quantity: 2, canMake: 4 });

    const order = await seller.post(`${V1}/manufacturing/orders`, { productId: ids.Suit, quantity: 4 });
    expect(order).toMatchObject({ number: 'M00001', status: 'draft', ready: true });
    expect(order.parts).toMatchObject([
      { productName: 'Fabric', need: 10, missing: 0 },
      { productName: 'Thread', need: 2, missing: 0 },
    ]);

    const done = await seller.post(`${V1}/manufacturing/orders/${order.id}/done`, {});
    expect(done).toMatchObject({ status: 'done' });
    expect(done.doneAt).not.toBeNull();
    expect(await stockOf('Fabric')).toBe(0);
    expect(await stockOf('Thread')).toBe(3);
    expect(await stockOf('Suit')).toBe(4);
    expect((await seller.request('POST', `${V1}/manufacturing/orders/${order.id}/done`, {})).status).toBe(
      409,
    );
  });

  it('refuses to start without enough parts and leaves the stock alone', async () => {
    const order = await owner.api.post(`${V1}/manufacturing/orders`, { productId: ids.Suit, quantity: 2 });
    expect(order.ready).toBe(false);
    expect(order.parts[0]).toMatchObject({ productName: 'Fabric', need: 5, onHand: 0, missing: 5 });
    const res = await owner.api.request('POST', `${V1}/manufacturing/orders/${order.id}/done`, {});
    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).toContain('Not enough Fabric');
    expect(await stockOf('Thread')).toBe(3);
    expect(await stockOf('Suit')).toBe(4);

    expect(await owner.api.post(`${V1}/manufacturing/orders/${order.id}/cancel`, {})).toMatchObject({
      status: 'cancelled',
    });
    // No recipe, or a product that is its own part, is refused.
    expect(
      (await owner.api.request('POST', `${V1}/manufacturing/orders`, { productId: ids.Fabric, quantity: 1 }))
        .status,
    ).toBe(400);
    const self = await owner.api.request('PUT', `${V1}/manufacturing/boms`, {
      productId: ids.Suit,
      components: [{ productId: ids.Suit, quantity: 1 }],
    });
    expect(self.status).toBe(400);
  });

  it('keeps recipes and orders inside the company', async () => {
    const other = await signup(ctx.app, { company: 'Other Mill', modules: ['manufacturing'] });
    expect((await other.api.get(`${V1}/manufacturing/orders`)).items).toHaveLength(0);
    expect((await other.api.get(`${V1}/manufacturing/boms`)).items).toHaveLength(0);
    const { items } = await owner.api.get(`${V1}/manufacturing/orders`);
    const res = await other.api.request('POST', `${V1}/manufacturing/orders/${items[0].id}/done`, {});
    expect(res.status).toBe(404);
  });
});

describe('Point of Sale', () => {
  it('rings up a sale at the product prices and takes the goods out of stock', async () => {
    const sale = await seller.post(`${V1}/pos/orders`, {
      payment: 'cash',
      lines: [
        { productId: ids.Suit, quantity: 2 },
        { productId: ids['Stitching help'], quantity: 1 },
      ],
    });
    // 2 × 100 + 17% tax, and a service of 20 without tax.
    expect(sale).toMatchObject({ number: 'P00001', payment: 'cash', amountTotal: '254.00' });
    expect(sale.lines).toHaveLength(2);
    expect(await stockOf('Suit')).toBe(2);

    await seller.post(`${V1}/pos/orders`, { payment: 'card', lines: [{ productId: ids.Suit, quantity: 1 }] });
    const day = await seller.get(`${V1}/pos/orders`);
    expect(day.items).toHaveLength(2);
    expect(day.today).toMatchObject({ count: 2, total: '371.00', cash: '254.00', card: '117.00' });
  });

  it('refuses to sell more than is in stock, and a viewer only looks', async () => {
    const res = await seller.request('POST', `${V1}/pos/orders`, {
      lines: [{ productId: ids.Suit, quantity: 5 }],
    });
    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).toContain('Not enough Suit');
    expect(await stockOf('Suit')).toBe(1);
    expect((await seller.request('POST', `${V1}/pos/orders`, { lines: [] })).status).toBe(400);

    const viewer = await addMember(ctx.app, owner.api, {
      name: 'Vee Viewer',
      email: 'vee@stitch.example',
      role: 'viewer',
    });
    expect((await viewer.get(`${V1}/pos/orders`)).items).toHaveLength(2);
    const blocked = await viewer.request('POST', `${V1}/pos/orders`, {
      lines: [{ productId: ids.Suit, quantity: 1 }],
    });
    expect(blocked.status).toBe(403);
  });
});

describe('Point of Sale with Accounting', () => {
  it('books each counter sale as a paid invoice, in cash or by bank', async () => {
    const shop = await signup(ctx.app, { company: 'Counter Shop', modules: ['pos', 'accounting'] });
    const shawl = await shop.api.post(`${V1}/products`, { name: 'Shawl', salePrice: 60, taxRate: 10 });
    await shop.api.post(`${V1}/inventory/adjustments`, { productId: shawl.id, countedQuantity: 3 });
    const cash = await shop.api.post(`${V1}/pos/orders`, { lines: [{ productId: shawl.id, quantity: 2 }] });
    await shop.api.post(`${V1}/pos/orders`, {
      payment: 'card',
      lines: [{ productId: shawl.id, quantity: 1 }],
    });
    expect(cash.amountTotal).toBe('132.00');

    // The sale number is the invoice's reference, so it can be found by it.
    const { items } = await shop.api.get(`${V1}/accounting/invoices?search=${cash.number}`);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      status: 'posted',
      paymentStatus: 'paid',
      amountTotal: '132.00',
      partnerName: 'Walk-in customer',
    });
    expect((await shop.api.get(`${V1}/accounting/invoices`)).items).toHaveLength(2);
    // 132 in cash and 66 by card, with the books in balance.
    expect(await shop.api.get(`${V1}/accounting/trial-balance`)).toMatchObject({ balanced: true });
  });
});
