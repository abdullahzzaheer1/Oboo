/**
 * End-to-end business workflows across modules, through the public API:
 * lead-to-cash (sale -> delivery -> invoice -> payment) and procure-to-pay (purchase -> receipt -> bill),
 * with stock and accounting invariants checked at every step.
 */
import { purchaseProgress, saleProgress } from '@oboo/shared';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { queryRows } from '../src/db/client';
import { EventBus } from '../src/core/events';
import { withTenant } from '../src/core/tenancy';
import { createTestApp, signup } from './helpers';

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let api: Awaited<ReturnType<typeof signup>>['api'];
let tenantId: string;
let userId: string;
let customer: { id: string };
let vendor: { id: string };
let beans: { id: string };
let training: { id: string };

const onHand = async () => {
  const stock = (await api.get('/api/v1/inventory/stock')).items as {
    productId: string;
    onHand: string;
    incoming: string;
    outgoing: string;
  }[];
  return stock.find((s) => s.productId === beans.id)!;
};

const trialBalance = () => api.get('/api/v1/accounting/trial-balance');
const accountBalance = async (code: string) =>
  ((await trialBalance()).accounts as { code: string; balance: string }[]).find((a) => a.code === code)!
    .balance;

beforeAll(async () => {
  ctx = await createTestApp();
  const owner = await signup(ctx.app, { modules: ['crm', 'sales', 'inventory', 'purchase', 'accounting'] });
  api = owner.api;
  tenantId = owner.me.tenant.id;
  userId = owner.me.user.id;
  customer = await api.post('/api/v1/contacts', { name: 'Corner Cafe' });
  vendor = await api.post('/api/v1/contacts', { name: 'Bean Supplier', isCustomer: false, isVendor: true });
  beans = await api.post('/api/v1/products', {
    name: 'Espresso 1kg',
    sku: 'ESP',
    salePrice: 24,
    cost: 11,
    taxRate: 10,
  });
  training = await api.post('/api/v1/products', { name: 'Training hour', type: 'service', salePrice: 60 });
  await api.post('/api/v1/inventory/adjustments', { productId: beans.id, countedQuantity: 10 });
});
afterAll(() => ctx.close());

describe('lead to cash', () => {
  let orderId: string;
  let invoiceId: string;

  it('prices a quotation exactly (per-line tax, no float drift)', async () => {
    const order = await api.post('/api/v1/sales/orders', {
      partnerId: customer.id,
      lines: [
        { productId: beans.id, quantity: 3 },
        { productId: training.id, quantity: 1 },
      ],
    });
    orderId = order.id;
    expect(order.number).toBe('S00001');
    expect(order).toMatchObject({
      amountUntaxed: '132.00',
      amountTax: '7.20',
      amountTotal: '139.20',
      status: 'draft',
    });
    expect(order.lines.map((l: { description: string }) => l.description)).toEqual([
      'Espresso 1kg',
      'Training hour',
    ]);
  });

  it('confirming creates a delivery for goods only (services are not shipped)', async () => {
    const order = await api.post(`/api/v1/sales/orders/${orderId}/confirm`);
    expect(order).toMatchObject({
      status: 'confirmed',
      deliveryStatus: 'pending',
      invoiceStatus: 'to_invoice',
    });
    expect(order.pickings).toHaveLength(1);
    const picking = await api.get(`/api/v1/inventory/transfers/${order.pickings[0].id}`);
    expect(picking).toMatchObject({ kind: 'delivery', status: 'ready', origin: 'S00001' });
    expect(picking.moves).toHaveLength(1);
    expect(await onHand()).toMatchObject({
      onHand: expect.stringMatching(/^10(\.0+)?$/),
      outgoing: expect.stringMatching(/^3(\.0+)?$/),
    });
    expect((await api.request('POST', `/api/v1/sales/orders/${orderId}/confirm`)).status).toBe(409);
  });

  it('validating the delivery moves stock and completes the order delivery', async () => {
    const order = await api.get(`/api/v1/sales/orders/${orderId}`);
    await api.post(`/api/v1/inventory/transfers/${order.pickings[0].id}/validate`);
    expect(Number((await onHand()).onHand)).toBe(7);
    expect((await api.get(`/api/v1/sales/orders/${orderId}`)).deliveryStatus).toBe('done');
    expect(
      (await api.request('POST', `/api/v1/inventory/transfers/${order.pickings[0].id}/validate`)).status,
    ).toBe(409);
    expect((await api.request('POST', `/api/v1/sales/orders/${orderId}/cancel`)).status).toBe(409);
  });

  it('invoices the order and posts a balanced journal entry', async () => {
    const draft = await api.post(`/api/v1/sales/orders/${orderId}/invoice`);
    invoiceId = draft.id;
    expect(draft).toMatchObject({ status: 'draft', number: null, amountTotal: '139.20' });
    expect((await api.request('POST', `/api/v1/sales/orders/${orderId}/invoice`)).status).toBe(409);
    const posted = await api.post(`/api/v1/accounting/invoices/${invoiceId}/post`);
    expect(posted.status).toBe('posted');
    expect(posted.number).toMatch(/^INV\/\d{4}\/00001$/);
    const tb = await trialBalance();
    expect(tb).toMatchObject({ balanced: true, totalDebit: '139.20', totalCredit: '139.20' });
    expect(await accountBalance('1100')).toBe('139.20'); // receivable
    expect(await accountBalance('4000')).toBe('-132.00'); // revenue (credit)
    expect(await accountBalance('2100')).toBe('-7.20'); // tax payable (credit)
  });

  it('registers partial and final payments, refusing overpayment', async () => {
    expect(
      (await api.post(`/api/v1/accounting/invoices/${invoiceId}/payments`, { amount: 100 })).paymentStatus,
    ).toBe('partial');
    expect(
      (await api.request('POST', `/api/v1/accounting/invoices/${invoiceId}/payments`, { amount: 50 })).status,
    ).toBe(400);
    const paid = await api.post(`/api/v1/accounting/invoices/${invoiceId}/payments`, {
      amount: 39.2,
      method: 'cash',
    });
    expect(paid).toMatchObject({ paymentStatus: 'paid', amountPaid: '139.20' });
    expect(paid.payments).toHaveLength(2);
    expect(await accountBalance('1100')).toBe('0.00');
    expect(await accountBalance('1000')).toBe('100.00');
    expect(await accountBalance('1010')).toBe('39.20');
    expect((await trialBalance()).balanced).toBe(true);
  });

  it('refuses to deliver more than is in stock, leaving balances untouched', async () => {
    const order = await api.post('/api/v1/sales/orders', {
      partnerId: customer.id,
      lines: [{ productId: beans.id, quantity: 20 }],
    });
    expect(order.number).toBe('S00002');
    const confirmed = await api.post(`/api/v1/sales/orders/${order.id}/confirm`);
    const res = await api.request('POST', `/api/v1/inventory/transfers/${confirmed.pickings[0].id}/validate`);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toContain('Not enough stock');
    expect(Number((await onHand()).onHand)).toBe(7);
    const cancelled = await api.post(`/api/v1/sales/orders/${order.id}/cancel`);
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.pickings[0].status).toBe('cancelled');
  });
});

describe('procure to pay', () => {
  it('purchase -> receipt -> stock up -> vendor bill -> payable', async () => {
    const po = await api.post('/api/v1/purchase/orders', {
      partnerId: vendor.id,
      lines: [{ productId: beans.id, quantity: 5 }],
    });
    expect(po).toMatchObject({
      number: 'P00001',
      amountUntaxed: '55.00',
      amountTax: '5.50',
      amountTotal: '60.50',
    });
    const confirmed = await api.post(`/api/v1/purchase/orders/${po.id}/confirm`);
    expect(confirmed.receiptStatus).toBe('pending');
    expect(Number((await onHand()).incoming)).toBe(5);
    await api.post(`/api/v1/inventory/transfers/${confirmed.pickings[0].id}/validate`);
    expect(Number((await onHand()).onHand)).toBe(12);
    expect((await api.get(`/api/v1/purchase/orders/${po.id}`)).receiptStatus).toBe('done');

    const bill = await api.post(`/api/v1/purchase/orders/${po.id}/bill`);
    const posted = await api.post(`/api/v1/accounting/invoices/${bill.id}/post`);
    expect(posted.number).toMatch(/^BILL\/\d{4}\/00001$/);
    expect(await accountBalance('2000')).toBe('-60.50'); // payable (credit)
    expect(await accountBalance('5000')).toBe('55.00');
    expect(await accountBalance('1200')).toBe('5.50');
    await api.post(`/api/v1/accounting/invoices/${bill.id}/payments`, { amount: 60.5 });
    expect(await accountBalance('2000')).toBe('0.00');
    expect((await trialBalance()).balanced).toBe(true);
  });

  it('shows on-hand stock in the product list (goods only)', async () => {
    const { items } = await api.get('/api/v1/products?limit=200');
    const byId = new Map((items as { id: string; onHand: string }[]).map((p) => [p.id, Number(p.onHand)]));
    expect(byId.get(beans.id)).toBe(12);
    expect(byId.get(training.id)).toBe(0);
  });

  it('the home screen reflects the activity', async () => {
    const { apps, sales, unpaid, recent } = await api.get('/api/v1/dashboard');
    expect(apps).toMatchObject({ contacts: 2, products: 2, sales: 0, purchase: 0, accounting: '0.00' });
    expect(unpaid).toMatchObject({ count: 0, total: '0.00' });
    expect(sales.months.reduce((sum: number, m: { orders: number }) => sum + m.orders, 0)).toBe(1);
    expect(recent.length).toBeGreaterThan(0);
  });
});

describe('what is waiting', () => {
  const both = { inventory: true, accounting: true };
  const list = (path: string) => api.get(`/api/v1/${path}`);

  it('counts the orders that wait for a delivery, an invoice or a payment', async () => {
    const before = (await list('sales/orders')).counts;
    expect(before).toEqual({ all: 2, quotations: 0, to_deliver: 0, to_invoice: 0, to_pay: 0 });

    const { id } = await api.post('/api/v1/sales/orders', {
      partnerId: customer.id,
      lines: [{ productId: beans.id, quantity: 1 }],
    });
    const at = async () => {
      const { items, counts } = await list('sales/orders');
      const order = items.find((o: { id: string }) => o.id === id);
      const { steps, at: place } = saleProgress(order, both);
      const waiting = Object.keys(counts).filter((key) => key !== 'all' && counts[key] > 0);
      for (const show of waiting)
        expect((await list(`sales/orders?show=${show}`)).items.map((o: { id: string }) => o.id)).toEqual([
          id,
        ]);
      return { step: steps[place].key, waiting, paid: order.amountPaid };
    };
    expect(await at()).toEqual({ step: 'draft', waiting: ['quotations'], paid: '0' });

    const confirmed = await api.post(`/api/v1/sales/orders/${id}/confirm`);
    expect(await at()).toMatchObject({ step: 'confirmed', waiting: ['to_deliver', 'to_invoice'] });

    await api.post(`/api/v1/inventory/transfers/${confirmed.pickings[0].id}/validate`);
    expect(await at()).toMatchObject({ step: 'delivered', waiting: ['to_invoice'] });

    const invoice = await api.post(`/api/v1/sales/orders/${id}/invoice`);
    await api.post(`/api/v1/accounting/invoices/${invoice.id}/post`);
    expect(await at()).toMatchObject({ step: 'invoiced', waiting: ['to_pay'] });

    await api.post(`/api/v1/accounting/invoices/${invoice.id}/payments`, { amount: 20, date: '2026-03-04' });
    expect(await at()).toEqual({ step: 'invoiced', waiting: ['to_pay'], paid: '20.00' });
    await api.post(`/api/v1/accounting/invoices/${invoice.id}/payments`, { amount: 6.4, date: '2026-03-09' });
    expect(await at()).toEqual({ step: 'paid', waiting: [], paid: '26.40' });

    const order = await api.get(`/api/v1/sales/orders/${id}`);
    expect(order).toMatchObject({ amountPaid: '26.40', createdByName: expect.stringMatching(/^Owner/) });
    expect(order.invoices[0]).toMatchObject({ amountPaid: '26.40', paidOn: '2026-03-09' });
    expect(order.pickings[0].doneAt).toBeTruthy();
  });

  it('counts purchases the same way', async () => {
    const { id } = await api.post('/api/v1/purchase/orders', {
      partnerId: vendor.id,
      lines: [{ productId: beans.id, quantity: 2 }],
    });
    const counts = async () => (await list('purchase/orders')).counts;
    expect(await counts()).toEqual({ all: 2, requests: 1, to_receive: 0, to_bill: 0, to_pay: 0 });
    await api.post(`/api/v1/purchase/orders/${id}/confirm`);
    expect(await counts()).toMatchObject({ requests: 0, to_receive: 1, to_bill: 1 });
    await api.post(`/api/v1/purchase/orders/${id}/bill`);
    expect(await counts()).toMatchObject({ to_receive: 1, to_bill: 0, to_pay: 1 });
    const { items } = await list(`purchase/orders?show=to_pay&partnerId=${vendor.id}`);
    const progress = purchaseProgress(items[0], both);
    expect(progress.steps[progress.at].key).toBe('confirmed'); // billed, but the goods are still to come
  });

  it('finds late invoices and invoices by number or customer', async () => {
    const make = async (dueDate: string) => {
      const { id } = await api.post('/api/v1/accounting/invoices', {
        kind: 'out_invoice',
        partnerId: customer.id,
        invoiceDate: '2026-01-01',
        dueDate,
        lines: [{ description: 'Visit', quantity: 1, unitPrice: 50 }],
      });
      return api.post(`/api/v1/accounting/invoices/${id}/post`);
    };
    const late = await make('2026-01-02');
    await make('2099-01-01');
    await api.post(`/api/v1/accounting/invoices/${late.id}/payments`, { amount: 20 });

    const { counts } = await list('accounting/invoices?kind=out_invoice');
    expect(counts).toMatchObject({ drafts: 0, to_pay: 2, late: 1, paid: 2 });
    expect(Number(counts.lateAmount)).toBe(30);
    expect(Number(counts.toPayAmount)).toBe(80);
    const rows = (await list('accounting/invoices?kind=out_invoice&show=late')).items;
    expect(rows.map((i: { id: string }) => i.id)).toEqual([late.id]);
    expect(rows[0].dueIn).toBeLessThan(0);
    expect((await api.get(`/api/v1/accounting/invoices/${late.id}`)).dueIn).toBe(rows[0].dueIn);

    const found = async (search: string) =>
      (await list(`accounting/invoices?kind=out_invoice&search=${encodeURIComponent(search)}`)).items.length;
    expect(await found(late.number)).toBe(1);
    expect(await found('corner')).toBe(4);
    expect(await found('%')).toBe(0);
  });

  it('stock moves say who the goods went to', async () => {
    const moves = (await api.get(`/api/v1/inventory/moves?productId=${beans.id}`)).items;
    const delivery = moves.find((m: { transferNumber: string | null }) =>
      m.transferNumber?.startsWith('WH/OUT'),
    );
    expect(delivery).toMatchObject({ partnerName: 'Corner Cafe' });
    expect((await api.get(`/api/v1/inventory/transfers/${delivery.transferId}`)).number).toBe(
      delivery.transferNumber,
    );
    // The first count of the beans belongs to no transfer.
    expect(moves.at(-1)).toMatchObject({ transferId: null, description: 'Inventory adjustment' });
  });

  it("documents without a date get the company's own day", async () => {
    // These two places are 25 hours apart, so at least one of them is not on the server's day.
    for (const timezone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
      await api.put('/api/v1/company', { settings: { timezone } });
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
      const line = [{ description: 'Delivery', quantity: 1, unitPrice: 5 }];
      const sale = await api.post('/api/v1/sales/orders', { partnerId: customer.id, lines: line });
      const purchase = await api.post('/api/v1/purchase/orders', { partnerId: vendor.id, lines: line });
      const invoice = await api.post('/api/v1/accounting/invoices', {
        kind: 'out_invoice',
        partnerId: customer.id,
        lines: line,
      });
      await api.post(`/api/v1/accounting/invoices/${invoice.id}/post`);
      const paid = await api.post(`/api/v1/accounting/invoices/${invoice.id}/payments`, { amount: 5 });
      expect([sale.orderDate, purchase.orderDate, invoice.invoiceDate, paid.payments[0].date]).toEqual([
        today,
        today,
        today,
        today,
      ]);
    }
  });

  it('the stock list marks the same products as low as the home screen', async () => {
    await api.patch(`/api/v1/products/${beans.id}`, { lowStockLevel: 500 });
    const row = (await list('inventory/stock')).items.find(
      (s: { productId: string }) => s.productId === beans.id,
    );
    expect(row).toMatchObject({ low: true });
    expect(Number(row.available)).toBe(Number(row.onHand) - Number(row.outgoing));
    expect((await list('dashboard')).lowStock.items[0].name).toBe('Espresso 1kg');
    expect(Number((await list(`products/${beans.id}`)).onHand)).toBe(Number(row.onHand));
  });
});

describe('database-enforced accounting integrity', () => {
  const asApp = <T>(fn: (q: (s: ReturnType<typeof sql>) => Promise<unknown[]>) => Promise<T>) =>
    withTenant(
      ctx.database.db,
      { appRole: 'oboo_app', tenantId, userId, modules: new Set(), bus: new EventBus() },
      (tx) => fn((s) => queryRows(tx, s)),
    );

  it('rejects an unbalanced posted entry at commit, even if the application is bypassed', async () => {
    await expect(
      asApp(async (q) => {
        const [journal] = (await q(sql`select id from journals where code = 'MISC'`)) as { id: string }[];
        const [acc] = (await q(sql`select id from accounts where code = '1000'`)) as { id: string }[];
        const [entry] = (await q(
          sql`insert into journal_entries (tenant_id, journal_id, number) values (${tenantId}, ${journal.id}, 'BAD/1') returning id`,
        )) as { id: string }[];
        await q(
          sql`insert into journal_lines (tenant_id, entry_id, account_id, debit) values (${tenantId}, ${entry.id}, ${acc.id}, 10)`,
        );
        await q(sql`update journal_entries set status = 'posted' where id = ${entry.id}`);
      }),
    ).rejects.toThrow();
  });

  it('makes posted entries immutable', async () => {
    await expect(
      asApp((q) => q(sql`update journal_entries set reference = 'changed' where status = 'posted'`)),
    ).rejects.toThrow();
    await expect(
      asApp((q) => q(sql`update journal_lines set debit = debit + 1 where debit > 0`)),
    ).rejects.toThrow();
  });
});
