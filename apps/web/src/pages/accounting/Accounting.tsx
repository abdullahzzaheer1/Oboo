import { fromCents, toCents } from '@oboo/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, Receipt } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Band } from '../../components/screens/Band';
import { Due } from '../../components/screens/follow';
import { MiniSteps } from '../../components/screens/Journey';
import { Failed } from '../../components/screens/RecordPage';
import { MoreToFind, Records, RowTitle, type Col } from '../../components/screens/Records';
import { invoiceRoad } from '../../components/screens/steps';
import { NoMatch, Pills, SearchBox, Tools } from '../../components/screens/tools';
import { Badge, Button, EmptyState, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatMoney, plural, roundMoney } from '../../lib/format';
import { pathOf, useFilters } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { CountedList, InvoiceSummary } from '../../lib/types';
import { Entries, Trial } from './Books';

interface InvoiceCounts {
  all: number;
  drafts: number;
  to_pay: number;
  late: number;
  paid: number;
  toPayAmount: string;
  lateAmount: string;
}

const START = { tab: 'out_invoice', show: 'all', find: '' };

export function Accounting() {
  const { can, currency } = useSession();
  const navigate = useNavigate();
  const [f, setFilters] = useFilters(START);
  const bills = f.tab === 'in_invoice';
  const isList = bills || f.tab === 'out_invoice';
  const search = f.find.trim();
  const query = new URLSearchParams({
    kind: f.tab,
    limit: '100',
    ...(f.show !== 'all' && { show: f.show }),
    ...(search && { search }),
  }).toString();
  const list = useQuery({
    queryKey: ['accounting', 'invoices', f.tab, query],
    queryFn: () => api.get<CountedList<InvoiceSummary, InvoiceCounts>>(`/accounting/invoices?${query}`),
    // Keep what is on screen while a search runs, but never show invoices under "Bills".
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === f.tab ? previous : undefined,
    enabled: isList,
  });
  const { data, error, refetch } = list;
  const counts = data?.counts;

  let news: ReactNode = 'Every invoice and payment you post writes its own entry here.';
  if (isList)
    news = !counts?.all ? (
      bills ? (
        'What you have to pay, and by when.'
      ) : (
        'Send the invoice, and see who still has to pay.'
      )
    ) : counts.late ? (
      <>
        <b>{plural(counts.late, bills ? 'bill' : 'invoice')}</b> {counts.late === 1 ? 'is' : 'are'} late:{' '}
        {roundMoney(counts.lateAmount, currency)}. In total {roundMoney(counts.toPayAmount, currency)} is{' '}
        {bills ? 'to pay' : 'still to come'}.
      </>
    ) : counts.to_pay ? (
      <>
        <b>{roundMoney(counts.toPayAmount, currency)}</b> {bills ? 'to pay' : 'still to come'}. Nothing is
        late.
      </>
    ) : (
      'Everything is paid.'
    );

  return (
    <>
      <Band
        app="accounting"
        title={f.tab === 'trial' || f.tab === 'entries' ? 'Books' : bills ? 'Bills' : 'Invoices'}
        news={news}
        actions={
          isList &&
          can('accounting.write') && (
            <Button className="h-11" onClick={() => navigate(`/accounting/invoices/new?kind=${f.tab}`)}>
              <Plus className="size-4" aria-hidden />
              {bills ? 'New bill' : 'New invoice'}
            </Button>
          )
        }
      />
      <div className="mt-5">
        <Pills
          value={f.tab}
          // Each tab has its own filters.
          onChange={(tab) => setFilters({ ...START, tab })}
          items={[
            { value: 'out_invoice', label: 'Invoices' },
            { value: 'in_invoice', label: 'Bills' },
            { value: 'entries', label: 'Journal entries' },
            { value: 'trial', label: 'Trial balance' },
          ]}
        />
      </div>
      {f.tab === 'entries' ? (
        <div className="mt-5">
          <Entries />
        </div>
      ) : f.tab === 'trial' ? (
        <div className="mt-5">
          <Trial />
        </div>
      ) : !data || !counts ? (
        error ? (
          <Failed error={error} retry={refetch} />
        ) : (
          <PageLoader />
        )
      ) : counts.all === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={<Receipt className="size-5" />}
            title={bills ? 'No bills yet' : 'No invoices yet'}
            text={
              bills
                ? 'Record a bill from a confirmed purchase order, or write one by hand.'
                : 'Make an invoice from a confirmed sales order, or write one by hand.'
            }
          />
        </div>
      ) : (
        <>
          <Tools>
            <Pills
              value={f.show}
              onChange={(show) => setFilters({ show })}
              items={[
                { value: 'all', label: 'All', count: counts.all },
                { value: 'drafts', label: 'Drafts', count: counts.drafts },
                { value: 'to_pay', label: bills ? 'To pay' : 'To be paid', count: counts.to_pay },
                { value: 'late', label: 'Late', count: counts.late },
                { value: 'paid', label: 'Paid', count: counts.paid },
              ]}
            />
            <SearchBox
              value={f.find}
              onChange={(find) => setFilters({ find })}
              label={`Search number or ${bills ? 'vendor' : 'customer'}`}
            />
          </Tools>
          {data.items.length ? (
            <Records rows={data.items} cols={colsOf(bills)} to={(i) => pathOf('invoice', i.id)} />
          ) : (
            <NoMatch
              what={bills ? 'bill' : 'invoice'}
              onClear={() => setFilters({ show: 'all', find: '' })}
            />
          )}
          <MoreToFind
            shown={data.items.length}
            total={Number(counts[f.show as keyof InvoiceCounts] ?? counts.all)}
            filtered={!!search}
          />
        </>
      )}
    </>
  );
}

const colsOf = (bills: boolean): Col<InvoiceSummary>[] => [
  {
    key: 'partner',
    head: bills ? 'Vendor' : 'Customer',
    on: 'title',
    cell: (i) => (
      <RowTitle small={`${i.number ?? 'Draft'}, ${formatDate(i.invoiceDate)}`}>{i.partnerName}</RowTitle>
    ),
  },
  { key: 'progress', head: 'Progress', cell: (i) => <MiniSteps road={invoiceRoad(i)} /> },
  {
    key: 'due',
    head: 'Due',
    cell: (i) =>
      i.status !== 'posted' || i.paymentStatus === 'paid' || i.dueIn === null ? null : i.dueIn < 0 ? (
        <Badge tone="danger">{plural(-i.dueIn, 'day')} late</Badge>
      ) : (
        <span className="text-sm text-neutral-700">
          {i.dueIn === 0 ? 'Due today' : `Due ${formatDate(i.dueDate)}`}
        </span>
      ),
  },
  { key: 'next', head: 'Follow-up', cell: (i) => i.next && <Due follow={i.next} /> },
  {
    key: 'left',
    head: 'Left to pay',
    on: 'side',
    right: true,
    cell: (i) => {
      const left = fromCents(toCents(i.amountTotal) - toCents(i.amountPaid));
      const open = i.status === 'posted' && Number(left) > 0;
      // A paid invoice and a draft have nothing left to pay, so they show what they are worth.
      return (
        <>
          <b className="font-semibold">{formatMoney(open ? left : i.amountTotal, i.currency)}</b>
          {open && Number(i.amountPaid) > 0 && (
            <span className="block text-sm text-neutral-600">
              of {formatMoney(i.amountTotal, i.currency)}
            </span>
          )}
        </>
      );
    },
  },
];
