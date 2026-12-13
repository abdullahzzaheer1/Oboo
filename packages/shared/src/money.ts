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

/** quantity x unit price, rounded half away from zero to the cent. */
export function lineSubtotalCents(quantity: Numeric, unitPrice: Numeric): number {
  const product = toMilli(quantity) * toCents(unitPrice);
  return Math.sign(product) * Math.round(Math.abs(product) / 1000);
}

/** Tax for one line (taxes are rounded per line). `rate` is a percentage, e.g. 15 for 15%. */
export function taxCents(subtotalCents: number, rate: Numeric): number {
  const basisPoints = Math.round(Number(rate ?? 0) * 100);
  const product = subtotalCents * basisPoints;
  return Math.sign(product) * Math.round(Math.abs(product) / 10000);
}

export function formatMoney(value: Numeric, currency = 'USD', locale = 'en-US'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(toCents(value) / 100);
}
