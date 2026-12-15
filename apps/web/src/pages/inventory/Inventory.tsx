import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Boxes, PackageCheck, Truck } from 'lucide-react';
import { useState } from 'react';
import { Band } from '../../components/screens/Band';
import { Due } from '../../components/screens/follow';
import { MiniSteps } from '../../components/screens/Journey';
import { Failed } from '../../components/screens/RecordPage';
import { Records, RowTitle, type Col } from '../../components/screens/Records';
import { transferRoad } from '../../components/screens/steps';
import { Chip, NoMatch, Pills, SearchBox, Tools } from '../../components/screens/tools';
import { Badge, Button, cx, EmptyState, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatQty, plural } from '../../lib/format';
import { pathOf, useFilters } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { List, StockRow, Transfer } from '../../lib/types';
import { CountStock, MoveQty, moveText, Shelf, useMoves, useStock } from './stock';

const START = { tab: 'stock', find: '', low: '', kind: '', todo: '' };
type Filters = typeof START;
interface TabProps {
  f: Filters;
  setFilters: (patch: Partial<Filters>) => void;
}

export function Inventory() {
  const { can } = useSession();
  const [f, setFilters] = useFilters(START);
  const [counting, setCounting] = useState(false);
  const { data: stock } = useStock();
  const low = stock?.filter((r) => r.low).length ?? 0;
  return (
    <>
      <Band
        app="inventory"
        title="Stock"
        news={
          low ? (
            <>
              <b>{plural(low, 'product')}</b> {low === 1 ? 'is' : 'are'} running low.
            </>
          ) : stock?.length ? (
            'Nothing is running low.'
          ) : (
            'What you have, what comes in and what goes out.'
          )
        }
        actions={
          can('inventory.write') &&
          !!stock?.length && (
            <Button className="h-11" onClick={() => setCounting(true)}>
              <Boxes className="size-4" aria-hidden />
              Count stock
            </Button>
          )
        }
      />
      <div className="mt-5">
        <Pills
          value={f.tab}
          // Each tab has its own search.
          onChange={(tab) => setFilters({ ...START, tab })}
          items={[
            { value: 'stock', label: 'On the shelf' },
            { value: 'transfers', label: 'In and out' },
            { value: 'history', label: 'History' },
          ]}
        />
      </div>
      {f.tab === 'transfers' ? (
        <TransfersTab f={f} setFilters={setFilters} />
      ) : f.tab === 'history' ? (
        <HistoryTab />
      ) : (
        <StockTab f={f} setFilters={setFilters} />
      )}
      {counting && <CountStock rows={stock} onClose={() => setCounting(false)} />}
    </>
  );
}

const STOCK_COLS: Col<StockRow & { id: string }>[] = [
  { key: 'name', head: 'Product', on: 'title', cell: (r) => <RowTitle small={r.sku}>{r.name}</RowTitle> },
  {
    key: 'available',
    head: 'Left to sell',
    cell: (r) => (
      <span className="inline-flex items-center gap-3">
        <Shelf row={r} />
        <b className={cx('font-semibold tabular-nums', r.low && 'text-rose-700')}>
          {Number(r.available) > 0 ? formatQty(r.available) : 'Sold out'}
        </b>
      </span>
    ),
  },
  {
    key: 'incoming',
    head: 'On the way',
    cell: (r) =>
      Number(r.incoming) > 0 && (
        <Badge tone="info">
          <Truck className="size-3" aria-hidden />
          {formatQty(r.incoming)} coming
        </Badge>
      ),
  },
  {
    key: 'outgoing',
    head: 'Promised',
    cell: (r) =>
      Number(r.outgoing) > 0 && (
        <span className="text-sm text-neutral-700">{formatQty(r.outgoing)} promised</span>
      ),
  },
  {
    key: 'onHand',
    head: 'On hand',
    on: 'side',
    right: true,
    cell: (r) => (
      <>
        <b className="font-semibold">{formatQty(r.onHand)}</b>{' '}
        <span className="text-sm text-neutral-600">{r.uom}</span>
      </>
    ),
  },
];

function StockTab({ f, setFilters }: TabProps) {
  const { data, error, refetch } = useStock();
  if (!data) return error ? <Failed error={error} retry={refetch} /> : <PageLoader />;
  if (!data.length)
    return (
      <div className="mt-5">
        <EmptyState
          icon={<Boxes className="size-5" />}
          title="Nothing on the shelf yet"
          text="Add a product and choose “Goods on stock”. Then Oboo counts how many you have."
        />
      </div>
    );
  const words = f.find.trim().toLowerCase();
  const rows = data
    .filter((r) => (!f.low || r.low) && (!words || `${r.name} ${r.sku ?? ''}`.toLowerCase().includes(words)))
    .map((r) => ({ ...r, id: r.productId }));
  return (
    <>
      <Tools>
        <SearchBox value={f.find} onChange={(find) => setFilters({ find })} label="Search name or code" />
        <Chip on={!!f.low} onClick={() => setFilters({ low: f.low ? '' : '1' })}>
          Running low
        </Chip>
      </Tools>
      {rows.length ? (
        <Records rows={rows} cols={STOCK_COLS} to={(r) => pathOf('product', r.id)} />
      ) : (
        <NoMatch what="product" onClear={() => setFilters({ find: '', low: '' })} />
      )}
    </>
  );
}

const TRANSFER_COLS: Col<Transfer>[] = [
  {
    key: 'partner',
    head: 'Who',
    on: 'title',
    cell: (t) => (
      <RowTitle small={[t.number, t.origin && `for ${t.origin}`].filter(Boolean).join(', ')}>
        {t.partnerName ?? t.number}
      </RowTitle>
    ),
  },
  { key: 'progress', head: 'Progress', cell: (t) => <MiniSteps road={transferRoad(t)} /> },
  { key: 'next', head: 'Follow-up', cell: (t) => t.next && <Due follow={t.next} /> },
  {
    key: 'date',
    head: 'Day',
    on: 'end',
    cell: (t) => <span className="text-sm text-neutral-700">{formatDate(t.doneAt ?? t.scheduledAt)}</span>,
  },
  {
    key: 'kind',
    head: 'Kind',
    on: 'side',
    cell: (t) => (
      <Badge tone={t.kind === 'receipt' ? 'info' : 'brand'}>
        {t.kind === 'receipt' ? 'Coming in' : 'Going out'}
      </Badge>
    ),
  },
];

function TransfersTab({ f, setFilters }: TabProps) {
  const search = f.find.trim();
  const query = new URLSearchParams({
    limit: '100',
    ...(f.kind && { kind: f.kind }),
    ...(f.todo && { status: 'ready' }),
    ...(search && { search }),
  }).toString();
  const { data, error, refetch } = useQuery({
    queryKey: ['inventory', 'transfers', query],
    queryFn: () => api.get<List<Transfer>>(`/inventory/transfers?${query}`),
    placeholderData: keepPreviousData,
  });
  if (!data) return error ? <Failed error={error} retry={refetch} /> : <PageLoader />;
  const filtered = !!(search || f.kind || f.todo);
  if (!data.items.length && !filtered)
    return (
      <div className="mt-5">
        <EmptyState
          icon={<PackageCheck className="size-5" />}
          title="Nothing came in or went out yet"
          text="When you confirm an order, its delivery or receipt shows up here by itself."
        />
      </div>
    );
  return (
    <>
      <Tools>
        <Pills
          label="Kind"
          value={f.kind}
          onChange={(kind) => setFilters({ kind })}
          items={[
            { value: '', label: 'All' },
            { value: 'receipt', label: 'Coming in' },
            { value: 'delivery', label: 'Going out' },
          ]}
        />
        <SearchBox
          value={f.find}
          onChange={(find) => setFilters({ find })}
          label="Search number, order or name"
        />
        <Chip on={!!f.todo} onClick={() => setFilters({ todo: f.todo ? '' : '1' })}>
          Still to do
        </Chip>
      </Tools>
      {data.items.length ? (
        <Records rows={data.items} cols={TRANSFER_COLS} to={(t) => pathOf('transfer', t.id)} />
      ) : (
        <NoMatch what="transfer" onClear={() => setFilters({ kind: '', todo: '', find: '' })} />
      )}
      {data.items.length === 100 && <Newest n={100} />}
    </>
  );
}

const Newest = ({ n }: { n: number }) => (
  <p className="mt-4 text-center text-sm text-neutral-600">These are the newest {n}.</p>
);

function HistoryTab() {
  const { data, error, refetch } = useMoves();
  if (!data) return error ? <Failed error={error} retry={refetch} /> : <PageLoader />;
  if (!data.length)
    return (
      <div className="mt-5">
        <EmptyState
          title="No goods moved yet"
          text="Every delivery, receipt and count is written down here."
        />
      </div>
    );
  return (
    <>
      <ul className="mt-5 divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white px-4 sm:px-5">
        {data.map((move) => (
          <li key={move.id} className="flex items-center gap-4 py-3">
            <span className="min-w-0 flex-1">
              <RowTitle small={`${moveText(move)}, ${formatDate(move.doneAt)}`}>{move.productName}</RowTitle>
            </span>
            <MoveQty move={move} />
          </li>
        ))}
      </ul>
      {data.length === 100 && <Newest n={100} />}
    </>
  );
}
