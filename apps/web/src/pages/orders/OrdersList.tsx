import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, ShoppingCart, Tags, Truck } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Band } from '../../components/screens/Band';
import { Due, Face } from '../../components/screens/follow';
import { MiniSteps } from '../../components/screens/Journey';
import { Failed } from '../../components/screens/RecordPage';
import { MoreToFind, Records, RowTitle } from '../../components/screens/Records';
import { useOrderRoad } from '../../components/screens/steps';
import { NoMatch, Pills, SearchBox, Tools } from '../../components/screens/tools';
import { Button, EmptyState, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatMoney, plural } from '../../lib/format';
import { pathOf, useFilters } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { CountedList, OrderKind, OrderSummary } from '../../lib/types';
import { ORDER_TEXT } from './text';

export function OrdersList({ kind }: { kind: OrderKind }) {
  const text = ORDER_TEXT[kind];
  const sales = kind === 'sales';
  const { can, has } = useSession();
  const navigate = useNavigate();
  const road = useOrderRoad(kind);
  const [f, setFilters] = useFilters({ show: 'all', find: '' });
  const search = f.find.trim();
  const query = new URLSearchParams({
    limit: '100',
    ...(f.show !== 'all' && { show: f.show }),
    ...(search && { search }),
  }).toString();
  const { data, error, refetch } = useQuery({
    queryKey: [kind, 'orders', query],
    queryFn: () => api.get<CountedList<OrderSummary>>(`${text.endpoint}?${query}`),
    placeholderData: keepPreviousData,
  });
  if (!data) return error ? <Failed error={error} retry={refetch} /> : <PageLoader />;
  const { items, counts } = data;
  const pill = (value: string, label: string) => ({ value, label, count: counts[value] });
  const pills = [
    pill('all', 'All'),
    sales ? pill('quotations', 'Quotations') : pill('requests', 'Requests'),
    ...(has('inventory')
      ? [sales ? pill('to_deliver', 'To deliver') : pill('to_receive', 'To receive')]
      : []),
    ...(has('accounting')
      ? [
          sales ? pill('to_invoice', 'To invoice') : pill('to_bill', 'To bill'),
          pill('to_pay', sales ? 'To be paid' : 'To pay'),
        ]
      : []),
  ];
  return (
    <>
      <Band
        app={text.app}
        title={text.title}
        news={
          counts.all
            ? newsOf(sales, counts, has)
            : sales
              ? 'From quotation to paid.'
              : 'From request to paid.'
        }
        actions={
          <>
            {sales && (
              <Button variant="secondary" className="h-11" onClick={() => navigate('/sales/prices')}>
                <Tags className="size-4" aria-hidden />
                Price lists
              </Button>
            )}
            {can(`${kind}.write`) && (
              <Button className="h-11" onClick={() => navigate(`/${kind}/new`)}>
                <Plus className="size-4" aria-hidden />
                {text.new}
              </Button>
            )}
          </>
        }
      />
      {counts.all === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={sales ? <ShoppingCart className="size-5" /> : <Truck className="size-5" />}
            title={sales ? 'No quotations yet' : 'No requests yet'}
            text={
              sales
                ? 'Make a quotation, send it, and confirm it when the customer says yes.'
                : 'Ask a vendor for a price, and confirm the request to order.'
            }
          />
        </div>
      ) : (
        <>
          <Tools>
            <Pills value={f.show} onChange={(show) => setFilters({ show })} items={pills} />
            <SearchBox
              value={f.find}
              onChange={(find) => setFilters({ find })}
              label={`Search number or ${text.role}`}
            />
          </Tools>
          {items.length ? (
            <Records
              rows={items}
              to={(o) => pathOf(sales ? 'sale_order' : 'purchase_order', o.id)}
              cols={[
                {
                  key: 'partner',
                  head: text.partner,
                  on: 'title',
                  cell: (o) => (
                    <RowTitle small={`${o.number}, ${formatDate(o.orderDate)}`}>{o.partnerName}</RowTitle>
                  ),
                },
                { key: 'progress', head: 'Progress', cell: (o) => <MiniSteps road={road(o)} /> },
                { key: 'next', head: 'Follow-up', cell: (o) => o.next && <Due follow={o.next} /> },
                {
                  key: 'total',
                  head: 'Total',
                  on: 'side',
                  right: true,
                  cell: (o) => <b className="font-semibold">{formatMoney(o.amountTotal, o.currency)}</b>,
                },
                { key: 'who', head: 'Who', on: 'end', cell: (o) => <Face name={o.createdByName} small /> },
              ]}
            />
          ) : (
            <NoMatch what="order" onClear={() => setFilters({ show: 'all', find: '' })} />
          )}
          <MoreToFind shown={items.length} total={counts[f.show] ?? counts.all} filtered={!!search} />
        </>
      )}
    </>
  );
}

/** What waits for the user, in one sentence. */
function newsOf(
  sales: boolean,
  counts: Record<string, number>,
  has: (app: 'inventory' | 'accounting') => boolean,
): ReactNode {
  const goods = has('inventory') ? (sales ? counts.to_deliver : counts.to_receive) : 0;
  const papers = has('accounting') ? (sales ? counts.to_invoice : counts.to_bill) : 0;
  const open = sales ? counts.quotations : counts.requests;
  if (goods || papers)
    return (
      <>
        {goods > 0 && (
          <>
            <b>{plural(goods, 'order')}</b> {sales ? 'to deliver' : 'on the way to you'}
          </>
        )}
        {goods > 0 && papers > 0 && ' and '}
        {papers > 0 && (
          <>
            <b>{goods ? papers : plural(papers, 'order')}</b> {sales ? 'to invoice' : 'to bill'}
          </>
        )}
        .
      </>
    );
  return open ? (
    <>
      <b>{plural(open, sales ? 'quotation' : 'request')}</b> waiting for an answer.
    </>
  ) : (
    'Nothing is waiting for you.'
  );
}
