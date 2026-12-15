import '@fontsource/kalam/latin-700.css';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { SampleInvite, useCanOpenSample } from '../../components/sample/Sample';
import { Button, Card, cx } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { plural } from '../../lib/format';
import { useSession } from '../../lib/session';
import type { Dashboard } from '../../lib/types';
import { Underline, type BrushColor } from '../landing/Brush';
import { Apps } from './Apps';
import { DealsClosing, LowStock, RecentActivity, UnpaidInvoices } from './Cards';
import { SalesChart } from './SalesChart';
import { Street } from './Street';
import './home.css';

type Time = 'morning' | 'afternoon' | 'evening';
/** The sky, the greeting and the colour of the brush line follow the time of day on the user's own device. */
const timeOfDay = (hour: number): Time =>
  hour < 5 || hour >= 18 ? 'evening' : hour < 12 ? 'morning' : 'afternoon';
const BRUSH: Record<Time, BrushColor> = { morning: 'pink', afternoon: 'orange', evening: 'yellow' };

/** Nothing has been added to any app yet. */
const isNewCompany = ({ apps, sales }: Dashboard) =>
  Object.values(apps).every((figure) => Number(figure) === 0) && !sales?.months.some((m) => m.orders);

export function Home() {
  const { me, can } = useSession();
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<Dashboard>('/dashboard'),
    // The figures come from every app and every colleague, so ask again on each visit.
    refetchOnMount: 'always',
  });
  const now = new Date();
  const time = timeOfDay(now.getHours());
  const fresh = !!data && isNewCompany(data);
  const canOpenSample = useCanOpenSample();

  return (
    <div className="home space-y-6">
      <section className="hm-sky" data-time={time}>
        <div className="hm-hello">
          <p className="hm-day">
            {new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)}
          </p>
          <h1>
            Good {time}, <Underline color={BRUSH[time]}>{me?.user.name.split(' ')[0]}</Underline>
          </h1>
          <p className="hm-news">
            {data && <News data={data} fresh={fresh} canAdd={can('contacts.write')} />}
          </p>
        </div>
        <Street />
      </section>

      {fresh && canOpenSample && <SampleInvite />}

      <Apps figures={data?.apps} fresh={fresh} />

      {data ? (
        <div className="hm-cards">
          {data.sales && <SalesChart sales={data.sales} quotations={Number(data.apps.sales)} />}
          {data.unpaid && <UnpaidInvoices unpaid={data.unpaid} />}
          {data.lowStock && <LowStock low={data.lowStock} />}
          {data.deals && <DealsClosing deals={data.deals} />}
          <RecentActivity recent={data.recent} />
        </div>
      ) : error ? (
        <Card className="flex flex-col items-start gap-3 p-6">
          <p className="font-medium text-neutral-900">Your figures could not be loaded</p>
          <p className="text-sm text-neutral-600">{errorMessage(error)}</p>
          <Button variant="secondary" onClick={() => refetch()} loading={isFetching}>
            Try again
          </Button>
        </Card>
      ) : (
        <div className="hm-cards" role="status" aria-label="Loading your figures">
          {['hm-wide', '', 'hm-wide', ''].map((width, i) => (
            <div key={i} className={cx(width, 'h-72 animate-pulse rounded-xl bg-neutral-100')} />
          ))}
        </div>
      )}
    </div>
  );
}

/** One sentence under the greeting: what needs attention today. */
function News({ data, fresh, canAdd }: { data: Dashboard; fresh: boolean; canAdd: boolean }) {
  const { unpaid, lowStock } = data;
  const late = !!unpaid?.lateCount && (
    <>
      <Jump to="unpaid">{plural(unpaid.lateCount, 'invoice')}</Jump>{' '}
      {unpaid.lateCount === 1 ? 'is late' : 'are late'}
    </>
  );
  const low = !!lowStock?.count && (
    <>
      <Jump to="low-stock">{plural(lowStock.count, 'product')}</Jump>{' '}
      {lowStock.count === 1 ? 'is running low' : 'are running low'}
    </>
  );
  if (late || low)
    return (
      <>
        {late}
        {late && low && ' and '}
        {low}.
      </>
    );
  if (fresh)
    return canAdd
      ? 'Your workspace is ready. Start with your first customer, product or sale.'
      : 'Your workspace is ready.';
  if (unpaid && lowStock) return 'No invoice is late and no product is running low.';
  if (unpaid) return 'No invoice is late.';
  if (lowStock) return 'No product is running low.';
  return 'Pick an app to start.';
}

/** Scrolls to a card on this page. */
const Jump = ({ to, children }: { to: string; children: ReactNode }) => (
  <a
    href={`#${to}`}
    onClick={(e) => {
      e.preventDefault();
      const card = document.getElementById(to);
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      card?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
      card?.focus({ preventScroll: true });
    }}
    className="font-semibold underline decoration-2 underline-offset-4"
  >
    {children}
  </a>
);
