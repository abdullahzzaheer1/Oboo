/**
 * The steps of a document, in the order they are shown. Lists, pages and tests all use these rules, so
 * "where is this order?" has one answer everywhere.
 */
import { toCents } from './money';

export type StepKey =
  | 'draft'
  | 'sent'
  | 'confirmed'
  | 'delivered'
  | 'received'
  | 'invoiced'
  | 'billed'
  | 'posted'
  | 'paid'
  | 'ready'
  | 'done';

export interface Step {
  key: StepKey;
  done: boolean;
}

export interface Progress {
  steps: Step[];
  /** Place of the last step that was reached with nothing missing before it. */
  at: number;
  cancelled: boolean;
  /** How far it is from there to the next step, 0 to 1. Only a part payment is between two steps. */
  part: number;
}

/** The apps that add steps of their own. Without Inventory nothing is delivered, without Accounting nothing is paid. */
export interface StepApps {
  inventory: boolean;
  accounting: boolean;
}

export interface Amounts {
  amountTotal: string | number;
  amountPaid: string | number;
}

/** The share of the total that was paid, from 0 to 1. */
export function paidShare({ amountTotal, amountPaid }: Amounts): number {
  const total = toCents(amountTotal);
  return total > 0 ? Math.min(1, Math.max(0, toCents(amountPaid) / total)) : 0;
}

export function reached(steps: readonly { done: boolean }[]): number {
  const open = steps.findIndex((s) => !s.done);
  return open < 0 ? steps.length - 1 : Math.max(0, open - 1);
}

function progress(steps: Step[], cancelled: boolean, share = 0): Progress {
  const at = reached(steps);
  return { steps, at, cancelled, part: !cancelled && steps[at + 1]?.key === 'paid' ? share : 0 };
}

/**
 * Goods only have a step when there is something to move. Before the order is confirmed nobody knows that
 * yet, so the step is shown. Afterwards "no" means that it only has services.
 */
const movesGoods = (status: string, goods: string, apps: StepApps) =>
  apps.inventory && (status !== 'confirmed' || goods !== 'no');

/** A cancelled order keeps the day it was confirmed, so its road still shows how far it came. */
const wasConfirmed = (order: { status: string; confirmedAt?: string | Date | null }) =>
  order.status === 'confirmed' || (order.status === 'cancelled' && !!order.confirmedAt);

export function saleProgress(
  order: Amounts & {
    status: string;
    confirmedAt?: string | Date | null;
    deliveryStatus: string;
    invoiceStatus: string;
  },
  apps: StepApps,
): Progress {
  const confirmed = wasConfirmed(order);
  const invoiced = order.invoiceStatus === 'invoiced';
  const share = paidShare(order);
  const steps: Step[] = [
    { key: 'draft', done: true },
    // Whoever says yes has seen the quotation, also when nobody marked it as sent.
    { key: 'sent', done: confirmed || order.status === 'sent' },
    { key: 'confirmed', done: confirmed },
  ];
  if (movesGoods(order.status, order.deliveryStatus, apps))
    steps.push({ key: 'delivered', done: order.deliveryStatus === 'done' });
  if (apps.accounting)
    steps.push({ key: 'invoiced', done: invoiced }, { key: 'paid', done: invoiced && share >= 1 });
  return progress(steps, order.status === 'cancelled', share);
}

export function purchaseProgress(
  order: Amounts & {
    status: string;
    confirmedAt?: string | Date | null;
    receiptStatus: string;
    billStatus: string;
  },
  apps: StepApps,
): Progress {
  const billed = order.billStatus === 'billed';
  const share = paidShare(order);
  const steps: Step[] = [
    { key: 'draft', done: true },
    { key: 'confirmed', done: wasConfirmed(order) },
  ];
  if (movesGoods(order.status, order.receiptStatus, apps))
    steps.push({ key: 'received', done: order.receiptStatus === 'done' });
  if (apps.accounting)
    steps.push({ key: 'billed', done: billed }, { key: 'paid', done: billed && share >= 1 });
  return progress(steps, order.status === 'cancelled', share);
}

export function invoiceProgress(invoice: Amounts & { status: string }): Progress {
  const posted = invoice.status === 'posted';
  const share = posted ? paidShare(invoice) : 0;
  return progress(
    [
      { key: 'draft', done: true },
      { key: 'posted', done: posted },
      { key: 'paid', done: share >= 1 },
    ],
    invoice.status === 'cancelled',
    share,
  );
}

export function transferProgress(transfer: { status: string }): Progress {
  return progress(
    [
      { key: 'ready', done: true },
      { key: 'done', done: transfer.status === 'done' },
    ],
    transfer.status === 'cancelled',
  );
}
