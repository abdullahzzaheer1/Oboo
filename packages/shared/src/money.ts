/**
 * Money is stored in PostgreSQL as NUMERIC(14,2) and quantities as NUMERIC(14,3).
 * In JavaScript we never add floats: amounts are converted to integer cents (and quantities to
 * integer thousandths) before any arithmetic, then formatted back to fixed-point strings.
 */

export type Numeric = string | number | null | undefined;

export function toCents(value: Numeric): number {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) throw new Error(`Invalid amount: ${String(value)}`);
  return Math.round(n * 100);
}

export function fromCents(cents: number): string {
  return (Math.round(cents) / 100).toFixed(2);
}

export function toMilli(quantity: Numeric): number {
  const n = Number(quantity ?? 0);
  if (!Number.isFinite(n)) throw new Error(`Invalid quantity: ${String(quantity)}`);
  return Math.round(n * 1000);
}

export function fromMilli(milli: number): string {
  return (Math.round(milli) / 1000).toFixed(3);
}

/** A percentage in hundredths of a percent: 12.5% is 1250. */
const basisPoints = (rate: Numeric) => Math.round(Number(rate ?? 0) * 100);

/** Half away from zero, on whole numbers that may be too big for a float. */
function divideRounded(value: bigint, by: bigint): number {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const rounded = (abs * 2n + by) / (by * 2n);
  return Number(negative ? -rounded : rounded);
}

/**
 * quantity x unit price, less the line's discount (a percentage), rounded half away from zero to
 * the cent once, at the end. Worked in big integers, so large orders cannot lose a cent.
 */
export function lineSubtotalCents(quantity: Numeric, unitPrice: Numeric, discount: Numeric = 0): number {
  const off = basisPoints(discount);
  if (off < 0 || off > 10000) throw new Error(`Invalid discount: ${String(discount)}`);
  const product = BigInt(toMilli(quantity)) * BigInt(toCents(unitPrice)) * BigInt(10000 - off);
  return divideRounded(product, 10_000_000n);
}

/** What the discount took off a line, in cents (the full price minus what is charged). */
export function lineDiscountCents(quantity: Numeric, unitPrice: Numeric, discount: Numeric): number {
  return lineSubtotalCents(quantity, unitPrice) - lineSubtotalCents(quantity, unitPrice, discount);
}

/** Tax for one line (taxes are rounded per line). `rate` is a percentage, e.g. 15 for 15%. */
export function taxCents(subtotalCents: number, rate: Numeric): number {
  const product = subtotalCents * basisPoints(rate);
  return Math.sign(product) * Math.round(Math.abs(product) / 10000);
}

export function formatMoney(value: Numeric, currency = 'USD', locale = 'en-US'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(toCents(value) / 100);
}
