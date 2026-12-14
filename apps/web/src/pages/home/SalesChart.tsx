import { fromCents, toCents } from '@oboo/shared';
import { ArrowDownRight, ArrowUpRight, Plus, Table2 } from 'lucide-react';
import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Link } from 'react-router';
import { cx } from '../../components/ui';
import { formatMoney, plural, roundMoney, shortMoney } from '../../lib/format';
import { useSession } from '../../lib/session';
import type { Dashboard, SalesBar } from '../../lib/types';
import { CardTitle, HomeCard } from './Cards';

type Range = 'days' | 'months';
const RANGES: [Range, string][] = [
  ['days', '30 days'],
  ['months', '12 months'],
];

const dateText = (isoDate: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${isoDate}T00:00:00Z`));

/** A round step, so the scale reads 0, 500, 1,000. */
function scale(max: number) {
  const raw = Math.max(max, 4) / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * power).find((s) => s >= raw)!;
  return { step, top: step * Math.max(1, Math.ceil(max / step)) };
}

function Comparison({ total, before }: { total: number; before: number }) {
  if (!total && !before) return <>No confirmed orders in these 30 days</>;
  if (!before) return <>No sales in the 30 days before</>;
  const percent = Math.round((total / before - 1) * 100);
  if (!percent) return <>About the same as the 30 days before</>;
  if (percent >= 200)
    return (
      <>
        <ArrowUpRight className="mr-0.5 inline size-4 text-teal-700" aria-hidden />
        <strong className="font-semibold text-teal-800">{Math.round(total / before)} times</strong> the 30
        days before
      </>
    );
  return percent > 0 ? (
    <>
      <ArrowUpRight className="mr-0.5 inline size-4 text-teal-700" aria-hidden />
      <strong className="font-semibold text-teal-800">{percent}% more</strong> than the 30 days before
    </>
  ) : (
    <>
      <ArrowDownRight className="mr-0.5 inline size-4 text-neutral-500" aria-hidden />
      <strong className="font-semibold text-neutral-900">{-percent}% less</strong> than the 30 days before
    </>
  );
}

export function SalesChart({
  sales,
  quotations,
}: {
  sales: NonNullable<Dashboard['sales']>;
  /** Open quotations, which become sales once they are confirmed. */
  quotations: number;
}) {
  const { currency } = useSession();
  const [range, setRange] = useState<Range>('days');
  const [table, setTable] = useState(false);
  const byDay = range === 'days';
  const bars = sales[range];
  const cents = bars.reduce((sum, b) => sum + toCents(b.amount), 0);
  const best = bars.reduce((m, b, i) => (Number(b.amount) > Number(bars[m].amount) ? i : m), 0);

  if (!sales.months.some((m) => m.orders) && !Number(sales.daysBefore))
    return <NoSales quotations={quotations} />;
  return (
    <HomeCard wide>
      <CardTitle
        side={
          <div role="group" aria-label="Period" className="inline-flex rounded-xl bg-neutral-100 p-1">
            {RANGES.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={range === key}
                onClick={() => setRange(key)}
                className={cx(
                  'min-h-9 rounded-lg px-3 text-sm font-medium transition',
                  range === key
                    ? 'bg-white text-neutral-900 shadow-card'
                    : 'text-neutral-600 hover:text-neutral-900',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        }
      >
        Sales
      </CardTitle>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="hm-total">{roundMoney(fromCents(cents), currency)}</p>
        <p className="text-sm text-neutral-600">
          {byDay ? (
            <Comparison total={cents} before={toCents(sales.daysBefore)} />
          ) : (
            <>
              Best month:{' '}
              <strong className="font-semibold text-neutral-800">
                {dateText(bars[best].date, { month: 'long' })}
              </strong>
            </>
          )}
        </p>
      </div>
      {table ? (
        <SalesTable bars={bars} byDay={byDay} />
      ) : (
        <Bars key={range} bars={bars} byDay={byDay} best={best} />
      )}
      <button
        type="button"
        onClick={() => setTable(!table)}
        className="mt-2 inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium text-neutral-600 hover:text-neutral-900"
      >
        <Table2 className="size-4" aria-hidden />
        {table ? 'Show the chart' : 'Show as a table'}
      </button>
    </HomeCard>
  );
}

/** "Friday 4 December" or "December 2026". The last bar is today or this month, so it is not finished yet. */
const barName = ({ date }: SalesBar, byDay: boolean, isLast: boolean) =>
  dateText(
    date,
    byDay ? { weekday: 'long', day: 'numeric', month: 'long' } : { month: 'long', year: 'numeric' },
  ) + (isLast ? ', so far' : '');

function Bars({ bars, byDay, best }: { bars: SalesBar[]; byDay: boolean; best: number }) {
  const { currency } = useSession();
  /** The bar that is pointed at, tapped or chosen with the arrow keys. */
  const [at, setAt] = useState<number | null>(null);
  const last = bars.length - 1;
  const { step, top } = scale(Math.max(...bars.map((b) => Number(b.amount))));
  const height = (b: SalesBar) => `${(Number(b.amount) * 100) / top}%`;

  const point = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - box.left) * bars.length) / box.width);
    setAt(Math.min(last, Math.max(0, i)));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (move) {
      e.preventDefault();
      setAt((i) => Math.min(last, Math.max(0, (i ?? (move > 0 ? -1 : last + 1)) + move)));
    }
    if (e.key === 'Escape') setAt(null);
  };
  const tick = ({ date }: SalesBar, i: number) => {
    if (!byDay) return dateText(date, { month: 'short' });
    if (i === last) return 'Today';
    return (last - i) % 7 === 0 ? dateText(date, { day: 'numeric', month: 'short' }) : '';
  };

  return (
    <div className="hm-chart">
      <div className="hm-grid" aria-hidden>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => (
          <span key={i} style={{ bottom: `${(i * step * 100) / top}%` }}>
            <b>{shortMoney(i * step, currency)}</b>
          </span>
        ))}
      </div>
      <div
        className="hm-bars"
        data-range={byDay ? 'days' : 'months'}
        tabIndex={0}
        role="group"
        aria-label={`Sales by ${byDay ? 'day' : 'month'}. Use the left and right arrow keys.`}
        onKeyDown={onKeyDown}
        onPointerDown={point}
        onPointerMove={point}
        // A finger always "leaves" when it is lifted. What it tapped should stay.
        onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}
        onBlur={() => setAt(null)}
      >
        {bars.map((b, i) => (
          <div key={b.date} className="hm-slot" data-on={at === i || undefined}>
            <i style={{ height: height(b), '--i': i } as CSSProperties} />
            {i === best && at === null && Number(b.amount) > 0 && (
              <em
                data-edge={i === 0 ? 'left' : i === last ? 'right' : undefined}
                style={{ bottom: height(b) }}
              >
                {roundMoney(b.amount, currency)}
              </em>
            )}
            <small>{tick(b, i)}</small>
          </div>
        ))}
        {at !== null && (
          <div
            className="hm-tip"
            role="status"
            style={{ left: `clamp(84px, ${((at + 0.5) * 100) / bars.length}%, calc(100% - 84px))` }}
          >
            <strong>{formatMoney(bars[at].amount, currency)}</strong>
            <span>{barName(bars[at], byDay, at === last)}</span>
            <span>{plural(bars[at].orders, 'order')}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function SalesTable({ bars, byDay }: { bars: SalesBar[]; byDay: boolean }) {
  const { currency } = useSession();
  return (
    <div className="mt-5 max-h-64 overflow-y-auto rounded-lg border border-neutral-200" tabIndex={0}>
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-neutral-50 text-left text-neutral-600">
          <tr>
            <th className="px-4 py-2 font-medium">{byDay ? 'Day' : 'Month'}</th>
            <th className="px-4 py-2 text-right font-medium">Orders</th>
            <th className="px-4 py-2 text-right font-medium">Sales</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100 tabular-nums">
          {bars
            .map((b, i) => (
              <tr key={b.date}>
                <td className="px-4 py-2">{barName(b, byDay, i === bars.length - 1)}</td>
                <td className="px-4 py-2 text-right">{b.orders}</td>
                <td className="px-4 py-2 text-right">{formatMoney(b.amount, currency)}</td>
              </tr>
            ))
            .reverse()}
        </tbody>
      </table>
    </div>
  );
}

/** Before the first sale: pale bars that show what will be here, and the way to start. */
function NoSales({ quotations }: { quotations: number }) {
  const { can, currency } = useSession();
  return (
    <HomeCard wide>
      <CardTitle>Sales</CardTitle>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="hm-total">{roundMoney(0, currency)}</p>
        <p className="text-sm text-neutral-600">
          {quotations
            ? 'Confirm a quotation and it shows up here as a sale.'
            : 'Your first confirmed order shows up here.'}
        </p>
      </div>
      <div className="hm-chart" data-empty>
        <div className="hm-bars" aria-hidden>
          {Array.from({ length: 30 }, (_, i) => (
            <div key={i} className="hm-slot">
              <i style={{ height: `${[30, 48, 38, 66, 57, 86, 75][i % 7]}%`, '--i': i } as CSSProperties} />
            </div>
          ))}
        </div>
        {can('sales.write') && (
          <Link
            to={quotations ? '/sales' : '/sales/new'}
            className="hm-first inline-flex h-11 items-center gap-2 rounded-lg bg-brand-700 px-4 text-sm font-medium text-white shadow-card transition-colors hover:bg-brand-800"
          >
            {quotations ? (
              'Open your quotations'
            ) : (
              <>
                <Plus className="size-4" aria-hidden /> Write your first quotation
              </>
            )}
          </Link>
        )}
      </div>
    </HomeCard>
  );
}
