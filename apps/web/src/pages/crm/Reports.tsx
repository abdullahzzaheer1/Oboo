/** How the sales are going: open deals by stage and by closing month, wins and losses by source and reason. */
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Band } from '../../components/screens/Band';
import { BackLink, Failed } from '../../components/screens/RecordPage';
import { Card, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { plural, roundMoney } from '../../lib/format';
import { useSession } from '../../lib/session';
import type { CrmReport } from '../../lib/types';

const monthName = (key: string, today: string) => {
  if (key === 'late') return 'Past their day';
  if (key === 'later') return 'Later';
  if (key === 'none') return 'No date';
  const [y, m] = key.split('-').map(Number);
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(new Date(y, m - 1, 1));
};

/** Bars that start at zero, one row each, with the value written next to the bar. */
function Bars({
  rows,
  empty,
}: {
  rows: { key: string; label: string; size: number; value: ReactNode; tone?: 'late' | 'quiet' }[];
  empty: string;
}) {
  const top = Math.max(...rows.map((r) => r.size), 0);
  if (!top) return <p className="py-6 text-sm text-neutral-600">{empty}</p>;
  return (
    <ul className="sc-bars">
      {rows.map((r) => (
        <li key={r.key} data-tone={r.tone}>
          <span>{r.label}</span>
          <i aria-hidden>
            <b style={{ width: `${(r.size / top) * 100}%` }} />
          </i>
          <span>{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

const Box = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <Card className="p-5 sm:p-6">
    <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
    {note && <p className="text-sm text-neutral-600">{note}</p>}
    <div className="mt-3">{children}</div>
  </Card>
);

export function CrmReports() {
  const { currency } = useSession();
  const report = useQuery({ queryKey: ['crm', 'report'], queryFn: () => api.get<CrmReport>('/crm/report') });
  if (report.isError && !report.data)
    return <Failed back="/crm" backText="Deals" error={report.error} retry={report.refetch} />;
  if (!report.data) return <PageLoader />;
  const r = report.data;
  const money = (v: string | number) => roundMoney(v, currency);
  const figures: [string, string, string][] = [
    [money(r.open.total), 'Open', plural(r.open.count, 'deal')],
    [money(r.open.weighted), 'Expected', 'Counting the chance of winning'],
    [money(r.wonThisMonth.total), 'Won this month', plural(r.wonThisMonth.count, 'deal')],
    r.winRate
      ? [`${r.winRate.percent}%`, 'Win rate', `${r.winRate.won} won of ${r.winRate.closed} closed in 90 days`]
      : ['None yet', 'Win rate', 'No deal was won or lost in 90 days'],
  ];
  // Only the months that have deals: a row of empty months says nothing.
  const byMonth = r.byMonth.filter((m) => m.count > 0);
  return (
    <>
      <BackLink to="/crm">Deals</BackLink>
      <Band
        app="crm"
        title="CRM reports"
        news={
          r.open.count
            ? `${money(r.open.total)} in ${plural(r.open.count, 'open deal')}.`
            : 'No open deal right now.'
        }
      />
      <div className="sc-figures">
        {figures.map(([value, label, small]) => (
          <Card key={label} className="p-4">
            <p className="text-sm text-neutral-600">{label}</p>
            <p className="text-2xl font-semibold tracking-tight text-neutral-900 tabular-nums">{value}</p>
            <p className="text-sm text-neutral-600">{small}</p>
          </Card>
        ))}
      </div>
      <div className="sc-report-grid">
        <Box title="Open deals by stage">
          <Bars
            empty="No open deal yet."
            rows={r.byStage.map((s) => ({
              key: s.stageId,
              label: s.name,
              size: Number(s.total),
              value: `${money(s.total)}, ${plural(s.count, 'deal')}`,
            }))}
          />
        </Box>
        <Box
          title="When open deals should close"
          note="By their expected closing date. Months without a deal are left out."
        >
          <Bars
            empty="No open deal yet."
            rows={byMonth.map((m) => ({
              key: m.key,
              label: monthName(m.key, r.today),
              size: Number(m.total),
              value: `${money(m.total)}, ${plural(m.count, 'deal')}`,
              tone: m.key === 'late' ? 'late' : m.key === 'none' ? 'quiet' : undefined,
            }))}
          />
        </Box>
        <Box title="Won by source" note="Deals closed in the last 12 months.">
          <Bars
            empty="No deal was won or lost in the last 12 months."
            rows={r.bySource.map((s) => ({
              key: s.source ?? '',
              label: s.source ?? 'No source',
              size: s.won,
              value: `${s.won} won, ${s.lost} lost`,
              tone: s.source ? undefined : 'quiet',
            }))}
          />
        </Box>
        <Box title="Why deals were lost" note="The last 12 months.">
          <Bars
            empty="No deal was lost in the last 12 months."
            rows={r.lostReasons.map((l) => ({
              key: l.reason ?? '',
              label: l.reason ?? 'No reason given',
              size: l.count,
              value: plural(l.count, 'deal'),
            }))}
          />
        </Box>
      </div>
    </>
  );
}
