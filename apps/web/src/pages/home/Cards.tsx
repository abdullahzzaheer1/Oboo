import type { ModuleKey } from '@oboo/shared';
import { ChevronRight, Truck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { AppIcon } from '../../components/AppIcon';
import { LogoMark } from '../../components/Logo';
import { Badge, Card, cx } from '../../components/ui';
import { formatMoney, formatQty, plural, roundMoney, timeAgo } from '../../lib/format';
import { useSession } from '../../lib/session';
import type { Dashboard, LowProduct } from '../../lib/types';

export function CardTitle({ children, side }: { children: ReactNode; side?: ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 className="text-lg font-semibold tracking-tight text-neutral-900">{children}</h2>
      {side}
    </div>
  );
}

const MoreLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link
    to={to}
    className="inline-flex min-h-11 items-center gap-0.5 text-sm font-medium text-brand-800 hover:underline"
  >
    {children}
    <ChevronRight className="size-4" aria-hidden />
  </Link>
);

/** A card of the home screen. `wide` ones take two thirds of a row, the others one third. */
export const HomeCard = ({ id, wide, children }: { id?: string; wide?: boolean; children: ReactNode }) => (
  <section id={id} tabIndex={-1} className={cx('grid rounded-xl outline-offset-4', wide && 'hm-wide')}>
    <Card className="flex min-w-0 flex-col p-5 pt-3 sm:p-6 sm:pt-4">{children}</Card>
  </section>
);

const Nothing = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <div className="my-auto flex items-center gap-5 py-5">
    <svg viewBox="0 0 88 72" className="w-20 shrink-0" aria-hidden>
      {children}
    </svg>
    <div className="min-w-0">
      <p className="font-medium text-neutral-900">{title}</p>
      <p className="mt-1 max-w-[46ch] text-sm text-neutral-600">{text}</p>
    </div>
  </div>
);

/* ---------- unpaid invoices ---------- */

function dueText(days: number) {
  if (days < 0) return `${plural(-days, 'day')} late`;
  if (days === 0) return 'Due today';
  return days === 1 ? 'Due tomorrow' : `Due in ${days} days`;
}

export function UnpaidInvoices({ unpaid }: { unpaid: NonNullable<Dashboard['unpaid']> }) {
  const { currency } = useSession();
  const { count, total, late, items } = unpaid;
  const notDue = Number(total) - Number(late);
  if (!count)
    return (
      <HomeCard id="unpaid">
        <CardTitle>Unpaid invoices</CardTitle>
        <Nothing
          title="Nobody owes you money"
          text="Invoices your customers have not paid yet are listed here, late ones first."
        >
          <rect x="14" y="4" width="46" height="62" rx="6" fill="#d6e6f6" />
          <path d="M24 20h26M24 31h26M24 42h14" stroke="#1d5fa6" strokeWidth="4" strokeLinecap="round" />
          <circle cx="62" cy="50" r="18" fill="#0e8577" />
          <path
            d="M54 50l6 6 10-11"
            fill="none"
            stroke="#fff"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Nothing>
      </HomeCard>
    );
  return (
    <HomeCard id="unpaid">
      <CardTitle side={<MoreLink to="/accounting">All invoices</MoreLink>}>Unpaid invoices</CardTitle>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-neutral-900">
        {roundMoney(total, currency)}
      </p>
      <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-neutral-100" aria-hidden>
        {Number(late) > 0 && <span className="bg-rose-600" style={{ flex: Number(late) }} />}
        {notDue > 0 && <span className="bg-info-200" style={{ flex: notDue }} />}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-neutral-600">
        {Number(late) > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-rose-600" />
            {roundMoney(late, currency)} late
          </span>
        )}
        {notDue > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-info-200" />
            {roundMoney(notDue, currency)} not due yet
          </span>
        )}
      </p>
      <ul className="mt-3 divide-y divide-neutral-100">
        {items.map(({ id, number, partnerName, left, partPaid, dueIn, currency: own }) => (
          <li key={id}>
            <Link
              to={`/accounting/invoices/${id}`}
              className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-brand-50"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-neutral-900">{partnerName}</span>
                <span className="block text-xs text-neutral-500">
                  {number}
                  {partPaid && ', part paid'}
                </span>
              </span>
              <span className="text-right">
                <span className="block text-sm font-medium tabular-nums text-neutral-900">
                  {formatMoney(left, own)}
                </span>
                {dueIn !== null && (
                  <Badge tone={dueIn < 0 ? 'danger' : dueIn < 7 ? 'warning' : 'neutral'}>
                    {dueText(dueIn)}
                  </Badge>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {count > items.length && (
        <p className="mt-2 text-sm text-neutral-600">and {count - items.length} more</p>
      )}
    </HomeCard>
  );
}

/* ---------- deals closing this week ---------- */

function closeText(days: number) {
  if (days < 0) return `${plural(-days, 'day')} late`;
  if (days === 0) return 'Today';
  return days === 1 ? 'Tomorrow' : `In ${days} days`;
}

export function DealsClosing({ deals }: { deals: NonNullable<Dashboard['deals']> }) {
  const { currency } = useSession();
  const { count, lateCount, total, openCount, openTotal, items } = deals;
  const open = (
    <p className="mt-auto pt-3 text-sm text-neutral-600">
      {openCount
        ? `${roundMoney(openTotal, currency)} in ${plural(openCount, 'open deal')} in all.`
        : 'No open deal yet.'}
    </p>
  );
  if (!count)
    return (
      <HomeCard id="deals">
        <CardTitle side={<MoreLink to="/crm">All deals</MoreLink>}>Deals closing this week</CardTitle>
        <Nothing
          title="No deal should close this week"
          text="Give your deals an expected closing date, and the ones that are due show up here."
        >
          <rect x="10" y="10" width="52" height="52" rx="8" fill="#fbe0ea" />
          <path d="M10 26h52" stroke="#c93a73" strokeWidth="4" />
          <path d="M24 6v10M48 6v10" stroke="#c93a73" strokeWidth="4" strokeLinecap="round" />
          <circle cx="64" cy="50" r="16" fill="#0e8577" />
          <path
            d="M57 50l5 5 9-10"
            fill="none"
            stroke="#fff"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Nothing>
        {open}
      </HomeCard>
    );
  return (
    <HomeCard id="deals">
      <CardTitle side={<MoreLink to="/crm?soon=1">See them</MoreLink>}>Deals closing this week</CardTitle>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-neutral-900">
        {roundMoney(total, currency)}
      </p>
      <p className="text-sm text-neutral-600">
        {plural(count, 'deal')}
        {lateCount > 0 && `, ${lateCount} past ${lateCount === 1 ? 'its' : 'their'} day`}
      </p>
      <ul className="mt-3 divide-y divide-neutral-100">
        {items.map(({ id, title, customer, amount, dueIn }) => (
          <li key={id}>
            <Link
              to={`/crm/${id}`}
              className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-brand-50"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-neutral-900">{title}</span>
                <span className="block truncate text-xs text-neutral-500">
                  {customer ?? 'No customer yet'}
                </span>
              </span>
              <span className="text-right">
                <span className="block text-sm font-medium tabular-nums text-neutral-900">
                  {roundMoney(amount, currency)}
                </span>
                <Badge tone={dueIn < 0 ? 'danger' : dueIn <= 1 ? 'warning' : 'neutral'}>
                  {closeText(dueIn)}
                </Badge>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {count > items.length && (
        <p className="mt-2 text-sm text-neutral-600">and {count - items.length} more</p>
      )}
      {open}
    </HomeCard>
  );
}

/* ---------- low stock ---------- */

/** Ten boxes. The line after the fifth one is the product's own low stock level. */
function Boxes({ left, level }: { left: number; level: number }) {
  const full = level > 0 ? Math.ceil((left * 5) / level) : 0;
  return (
    <svg viewBox="0 0 206 30" className="mt-1 block w-full" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => {
        const on = i < full;
        return (
          <g key={i} transform={`translate(${i * 20 + (i > 4 ? 5 : 0)} 8)`}>
            <rect
              x=".75"
              y=".75"
              width="16.5"
              height="16.5"
              rx="3"
              fill={on ? '#e2a767' : 'none'}
              stroke={on ? '#b97b3d' : '#d3c8bf'}
              strokeWidth="1.5"
              strokeDasharray={on ? undefined : '3 2.5'}
            />
            {on && <path d="M6.5 1.5h5v5h-5z" fill="#fff3e2" />}
          </g>
        );
      })}
      {level > 0 && <path d="M101 2v27" stroke="#57504b" strokeWidth="1.5" strokeDasharray="4 3" />}
    </svg>
  );
}

function LowProductRow({ name, available, lowStockLevel, incoming, outgoing }: LowProduct) {
  const left = Number(available);
  return (
    <li className="min-w-0">
      <p className="flex items-baseline justify-between gap-3">
        <span className="truncate text-sm font-medium text-neutral-900">{name}</span>
        <span
          className={cx(
            'shrink-0 text-sm font-semibold tabular-nums',
            left > 0 ? 'text-neutral-900' : 'text-rose-700',
          )}
        >
          {left > 0 ? `${formatQty(left)} left` : left < 0 ? `${formatQty(-left)} short` : 'Sold out'}
        </span>
      </p>
      <Boxes left={left} level={Number(lowStockLevel)} />
      <p className="mt-1.5 flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600">
        {lowStockLevel === null ? 'No low stock level set' : `Low at ${formatQty(lowStockLevel)}`}
        {Number(outgoing) > 0 && <span>{formatQty(outgoing)} promised to customers</span>}
        {Number(incoming) > 0 && (
          <Badge tone="info">
            <Truck className="size-3" aria-hidden />
            {formatQty(incoming)} on the way
          </Badge>
        )}
      </p>
    </li>
  );
}

export function LowStock({ low: { count, items } }: { low: NonNullable<Dashboard['lowStock']> }) {
  if (!count)
    return (
      <HomeCard id="low-stock" wide>
        <CardTitle>Low stock</CardTitle>
        <Nothing
          title="No product is running low"
          text="Give a product a low stock level, and it shows up here when it drops to that number."
        >
          <path d="M4 62h80" stroke="#7a3d1b" strokeWidth="7" strokeLinecap="round" />
          <rect x="10" y="34" width="24" height="24" rx="3" fill="#e2a767" />
          <rect x="38" y="34" width="24" height="24" rx="3" fill="#d08f4e" />
          <rect x="24" y="8" width="24" height="24" rx="3" fill="#f5b301" />
          <path d="M19 34h6v7h-6zM47 34h6v7h-6zM33 8h6v7h-6z" fill="#fff3e2" />
        </Nothing>
      </HomeCard>
    );
  return (
    <HomeCard id="low-stock" wide>
      <CardTitle side={<MoreLink to="/inventory">All stock</MoreLink>}>Low stock</CardTitle>
      <ul className="my-auto grid gap-x-10 gap-y-6 pt-1 sm:grid-cols-2">
        {items.map((product) => (
          <LowProductRow key={product.productId} {...product} />
        ))}
      </ul>
      {count > items.length && (
        <p className="mt-4 text-sm text-neutral-600">and {count - items.length} more</p>
      )}
    </HomeCard>
  );
}

/* ---------- recent activity ---------- */

const ActivityIcon = ({ app }: { app: ModuleKey | null }) =>
  app ? (
    <AppIcon moduleKey={app} size="sm" />
  ) : (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-100">
      <LogoMark className="size-5" />
    </span>
  );

export function RecentActivity({ recent }: { recent: Dashboard['recent'] }) {
  return (
    <HomeCard>
      <CardTitle>Recent activity</CardTitle>
      <ul className="hm-activity">
        {recent.map(({ id, app, summary, userName, createdAt }) => (
          <li key={id} className="flex gap-3">
            <ActivityIcon app={app} />
            <div className="min-w-0">
              <p className="text-sm leading-snug text-neutral-800 [overflow-wrap:anywhere]">{summary}</p>
              <p className="mt-0.5 text-xs text-neutral-500">
                {userName ?? 'Oboo'}, {timeAgo(createdAt)}
              </p>
            </div>
          </li>
        ))}
      </ul>
      {recent.length < 2 && (
        <p className="mt-4 text-sm text-neutral-600">What your team does next is listed here.</p>
      )}
    </HomeCard>
  );
}
