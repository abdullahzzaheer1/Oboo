import { describe, expect, it } from 'vitest';
import {
  followUpSchema,
  hasPermission,
  invoiceProgress,
  MODULE_MAP,
  noteSchema,
  paidShare,
  purchaseProgress,
  RECORD_APP,
  saleProgress,
  SYSTEM_ROLES,
  transferProgress,
  type Progress,
} from '../src';

const both = { inventory: true, accounting: true };
const sale = {
  status: 'draft',
  deliveryStatus: 'no',
  invoiceStatus: 'no',
  amountTotal: '100.00',
  amountPaid: '0.00',
};
const confirmed = { ...sale, status: 'confirmed', deliveryStatus: 'pending', invoiceStatus: 'to_invoice' };
const keys = (p: Progress) => p.steps.map((s) => s.key);
const here = (p: Progress) => p.steps[p.at].key;

describe('steps of a sale', () => {
  it('moves from quotation to paid', () => {
    expect(keys(saleProgress(sale, both))).toEqual([
      'draft',
      'sent',
      'confirmed',
      'delivered',
      'invoiced',
      'paid',
    ]);
    expect(here(saleProgress(sale, both))).toBe('draft');
    expect(here(saleProgress({ ...sale, status: 'sent' }, both))).toBe('sent');
    expect(here(saleProgress(confirmed, both))).toBe('confirmed');
    const delivered = { ...confirmed, deliveryStatus: 'done' };
    expect(here(saleProgress(delivered, both))).toBe('delivered');
    const invoiced = { ...delivered, invoiceStatus: 'invoiced' };
    expect(here(saleProgress(invoiced, both))).toBe('invoiced');
    expect(here(saleProgress({ ...invoiced, amountPaid: '100.00' }, both))).toBe('paid');
  });

  it('leaves out the steps of apps that are not installed', () => {
    expect(keys(saleProgress(sale, { inventory: false, accounting: false }))).toEqual([
      'draft',
      'sent',
      'confirmed',
    ]);
    expect(keys(saleProgress(sale, { inventory: false, accounting: true }))).not.toContain('delivered');
  });

  it('has nothing to deliver when a confirmed order only has services', () => {
    expect(keys(saleProgress({ ...confirmed, deliveryStatus: 'no' }, both))).not.toContain('delivered');
  });

  it('waits at the first open step, also when a later one is done', () => {
    const early = saleProgress({ ...confirmed, invoiceStatus: 'invoiced', amountPaid: '40.00' }, both);
    expect(here(early)).toBe('confirmed');
    expect(early.steps.find((s) => s.key === 'invoiced')?.done).toBe(true);
    expect(early.part).toBe(0); // the goods come first, so the payment doesn't move it on
  });

  it('shows a part payment between invoiced and paid', () => {
    const order = { ...confirmed, deliveryStatus: 'done', invoiceStatus: 'invoiced', amountPaid: '40.00' };
    expect(saleProgress(order, both)).toMatchObject({ part: 0.4, cancelled: false });
  });

  it('a cancelled order stops where it was', () => {
    expect(saleProgress({ ...sale, status: 'cancelled' }, both)).toMatchObject({ cancelled: true, at: 0 });
    const late = { ...sale, status: 'cancelled', confirmedAt: '2026-01-05T10:00:00Z' };
    expect(here(saleProgress(late, both))).toBe('confirmed');
  });
});

describe('steps of a purchase, an invoice and a transfer', () => {
  it('a purchase goes from request to paid', () => {
    const order = {
      status: 'confirmed',
      receiptStatus: 'done',
      billStatus: 'billed',
      amountTotal: '50.00',
      amountPaid: '50.00',
    };
    const done = purchaseProgress(order, both);
    expect(keys(done)).toEqual(['draft', 'confirmed', 'received', 'billed', 'paid']);
    expect(here(done)).toBe('paid');
    expect(here(purchaseProgress({ ...order, receiptStatus: 'pending' }, both))).toBe('confirmed');
  });

  it('an invoice only counts payments after it was posted', () => {
    const invoice = { status: 'draft', amountTotal: '100.00', amountPaid: '0.00' };
    expect(here(invoiceProgress(invoice))).toBe('draft');
    const half = invoiceProgress({ ...invoice, status: 'posted', amountPaid: '50.00' });
    expect(here(half)).toBe('posted');
    expect(half.part).toBe(0.5);
    expect(here(invoiceProgress({ ...invoice, status: 'posted', amountPaid: '100.00' }))).toBe('paid');
  });

  it('a transfer is ready, then done', () => {
    expect(here(transferProgress({ status: 'ready' }))).toBe('ready');
    expect(here(transferProgress({ status: 'done' }))).toBe('done');
    expect(transferProgress({ status: 'cancelled' }).cancelled).toBe(true);
  });

  it('never divides by a total of zero', () => {
    expect(paidShare({ amountTotal: '0.00', amountPaid: '0.00' })).toBe(0);
    expect(paidShare({ amountTotal: '0.30', amountPaid: '0.30' })).toBe(1);
  });
});

describe('notes and follow-ups', () => {
  it('every record belongs to an app, and each role can read it', () => {
    for (const app of Object.values(RECORD_APP)) {
      expect(MODULE_MAP[app].status).toBe('available');
      for (const role of Object.values(SYSTEM_ROLES))
        expect(hasPermission(role.permissions, `${app}.read`)).toBe(true);
    }
  });

  it('checks what is written', () => {
    expect(noteSchema.safeParse({ text: '   ' }).success).toBe(false);
    const plan = { kind: 'call', text: 'Ask for the address', dueDate: '2026-02-28' };
    expect(followUpSchema.parse(plan)).toEqual(plan);
    expect(followUpSchema.safeParse({ ...plan, dueDate: '2026-02-30' }).success).toBe(false);
    expect(followUpSchema.safeParse({ ...plan, kind: 'fax' }).success).toBe(false);
  });
});
