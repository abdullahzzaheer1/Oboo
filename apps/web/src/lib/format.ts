import { formatMoney } from '@oboo/shared';

export { formatMoney };

/** Money for a headline, without the cents: "$1,540". */
export function roundMoney(value: string | number, currency: string): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(
    Number(value),
  );
}

/** Money for a tight space, such as the scale of a chart: "$1.5K". */
export function shortMoney(value: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

/** "3 invoices", "1 invoice" */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function formatQty(value: string | number | null | undefined): string {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(n);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '-';
  const date =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T00:00:00`)
      : new Date(value);
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

/** "12 Dec" for a day close by. */
export const shortDate = (value: string | Date) =>
  new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T00:00:00`)
      : new Date(value),
  );

/** Today as "2026-12-31", in the user's own time zone. */
export const localToday = () => new Intl.DateTimeFormat('en-CA').format(new Date());

/** Add days to a "2026-12-31" date. */
export const addDays = (isoDate: string, days: number) =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export function timeAgo(value: string | Date): string {
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  if (seconds < 60) return rtf.format(-seconds, 'second');
  if (seconds < 3600) return rtf.format(-Math.round(seconds / 60), 'minute');
  if (seconds < 86400) return rtf.format(-Math.round(seconds / 3600), 'hour');
  return rtf.format(-Math.round(seconds / 86400), 'day');
}
