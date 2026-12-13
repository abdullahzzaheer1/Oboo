import { useQuery } from '@tanstack/react-query';
import { Boxes, PackageCheck } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Badge,
  Button,
  cx,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoader,
  StatusBadge,
  Tabs,
} from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatQty } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import type { List, StockRow, Transfer, TransferDetail } from '../../lib/types';

type Tab = 'stock' | 'transfers' | 'history';
const KIND_LABELS: Record<Transfer['kind'], string> = {
  receipt: 'Receipt',
  delivery: 'Delivery',
  internal: 'Internal',
  adjustment: 'Adjustment',
};
const invalidate = [['inventory'], ['products'], ['dashboard'], ['sales'], ['purchase']];

export function Inventory() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'stock';
  return (
    <>
      <PageHeader title="Inventory" subtitle="Stock on hand, receipts and deliveries">
        <Tabs
          value={tab}
          onChange={(t) => setParams(t === 'stock' ? {} : { tab: t })}
          items={[
            { value: 'stock', label: 'Stock' },
            { value: 'transfers', label: 'Transfers' },
            { value: 'history', label: 'Move history' },
          ]}
        />
      </PageHeader>
      {tab === 'stock' && <StockTab />}
      {tab === 'transfers' && <TransfersTab />}
      {tab === 'history' && <HistoryTab />}
    </>
  );
}

function Qty({ value, uom, muted }: { value: string; uom?: string; muted?: boolean }) {
  const n = Number(value);
  return (
    <span
      className={cx(
        n < 0 ? 'font-medium text-rose-600' : muted && n === 0 ? 'text-neutral-400' : 'text-neutral-800',
      )}
    >
      {formatQty(value)}
      {uom && <span className="ml-1 text-xs text-neutral-400">{uom}</span>}
    </span>
  );
}

function StockTab() {
  const { can } = useSession();
  const { data, isLoading } = useQuery({
    queryKey: ['inventory', 'stock'],
    queryFn: () => api.get<List<StockRow>>('/inventory/stock'),
  });
  const [adjusting, setAdjusting] = useState<{ row: StockRow; counted: string } | null>(null);
  const adjust = useApiMutation(
    (v: { productId: string; countedQuantity: number }) => api.post('/inventory/adjustments', v),
    {
      invalidate,
      success: 'Stock updated',
      onSuccess: () => setAdjusting(null),
    },
  );
  if (isLoading) return <PageLoader />;
  return (
    <>
      <DataTable
        rows={(data?.items ?? []).map((r) => ({ ...r, id: r.productId }))}
        empty={
          <EmptyState
            icon={<Boxes className="size-5" />}
            title="No stocked products"
            text='Create a product of type "Stocked product" to track its quantity here.'
          />
        }
        columns={[
          {
            key: 'name',
            header: 'Product',
            render: (r) => (
              <span>
                <span className="font-medium text-neutral-900">{r.name}</span>
                {r.sku && <span className="ml-2 font-mono text-xs text-neutral-400">{r.sku}</span>}
              </span>
            ),
          },
          {
            key: 'onHand',
            header: 'On hand',
            align: 'right',
            render: (r) => <Qty value={r.onHand} uom={r.uom} />,
          },
          {
            key: 'incoming',
            header: 'Incoming',
            align: 'right',
            render: (r) => <Qty value={r.incoming} muted />,
          },
          {
            key: 'outgoing',
            header: 'Outgoing',
            align: 'right',
            render: (r) => <Qty value={r.outgoing} muted />,
          },
          {
            key: 'forecast',
            header: 'Forecast',
            align: 'right',
            render: (r) => <Qty value={String(Number(r.onHand) + Number(r.incoming) - Number(r.outgoing))} />,
          },
          ...(can('inventory.write')
            ? [
                {
                  key: 'adjust',
                  header: '',
                  align: 'right' as const,
                  render: (r: StockRow) => (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setAdjusting({ row: r, counted: String(Number(r.onHand)) })}
                    >
                      Adjust
                    </Button>
                  ),
                },
              ]
            : []),
        ]}
      />
      <Modal
        open={!!adjusting}
        onClose={() => setAdjusting(null)}
        title={`Count ${adjusting?.row.name ?? ''}`}
        footer={
          <Button
            loading={adjust.isPending}
            onClick={() =>
              adjusting &&
              adjust.mutate({
                productId: adjusting.row.productId,
                countedQuantity: Number(adjusting.counted),
              })
            }
            disabled={!adjusting || adjusting.counted === '' || Number(adjusting.counted) < 0}
          >
            Apply count
          </Button>
        }
      >
        {adjusting && (
          <div className="space-y-3">
            <p className="text-sm text-neutral-600">
              The system shows{' '}
              <strong>
                {formatQty(adjusting.row.onHand)} {adjusting.row.uom}
              </strong>{' '}
              in stock. Enter what you physically counted; the difference is recorded as an inventory
              adjustment.
            </p>
            <Field label="Counted quantity">
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min="0"
                  step="any"
                  autoFocus
                  value={adjusting.counted}
                  onChange={(e) => setAdjusting({ ...adjusting, counted: e.target.value })}
                />
              )}
            </Field>
          </div>
        )}
      </Modal>
    </>
  );
}

function TransfersTab() {
  const { can } = useSession();
  const [kind, setKind] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ['inventory', 'transfers', kind],
    queryFn: () => api.get<List<Transfer>>(`/inventory/transfers?limit=100${kind ? `&kind=${kind}` : ''}`),
  });
  const detail = useQuery({
    queryKey: ['inventory', 'transfer', openId],
    queryFn: () => api.get<TransferDetail>(`/inventory/transfers/${openId}`),
    enabled: !!openId,
  });
  const act = useApiMutation(
    ({ id, name }: { id: string; name: 'validate' | 'cancel' }) =>
      api.post<TransferDetail>(`/inventory/transfers/${id}/${name}`),
    {
      invalidate,
      success: (t) => `${t.number} ${t.status === 'done' ? 'validated' : t.status}`,
      onSuccess: () => setOpenId(null),
    },
  );
  const writable = can('inventory.write');

  return (
    <>
      <div className="mb-4">
        <Tabs
          value={kind}
          onChange={setKind}
          items={[
            { value: '', label: 'All' },
            { value: 'receipt', label: 'Receipts' },
            { value: 'delivery', label: 'Deliveries' },
          ]}
        />
      </div>
      {isLoading ? (
        <PageLoader />
      ) : (
        <DataTable
          rows={data?.items ?? []}
          onRowClick={(t) => setOpenId(t.id)}
          empty={
            <EmptyState
              icon={<PackageCheck className="size-5" />}
              title="No transfers"
              text="Receipts and deliveries are created automatically when purchase and sales orders are confirmed."
            />
          }
          columns={[
            {
              key: 'number',
              header: 'Reference',
              render: (t) => (
                <span className="font-mono text-xs font-medium text-neutral-900">{t.number}</span>
              ),
            },
            {
              key: 'kind',
              header: 'Type',
              render: (t) => (
                <Badge tone={t.kind === 'receipt' ? 'brand' : 'neutral'}>{KIND_LABELS[t.kind]}</Badge>
              ),
            },
            { key: 'partner', header: 'Contact', render: (t) => t.partnerName ?? '-' },
            { key: 'origin', header: 'Source', render: (t) => t.origin ?? '-' },
            { key: 'date', header: 'Date', render: (t) => formatDate(t.doneAt ?? t.scheduledAt) },
            { key: 'status', header: 'Status', render: (t) => <StatusBadge status={t.status} /> },
          ]}
        />
      )}
      <Modal
        open={!!openId}
        onClose={() => setOpenId(null)}
        title={detail.data ? `${KIND_LABELS[detail.data.kind]} ${detail.data.number}` : 'Transfer'}
        footer={
          detail.data &&
          writable &&
          detail.data.status === 'ready' && (
            <>
              <Button
                variant="danger"
                className="mr-auto"
                loading={act.isPending && act.variables?.name === 'cancel'}
                onClick={() => act.mutate({ id: detail.data!.id, name: 'cancel' })}
              >
                Cancel transfer
              </Button>
              <Button
                loading={act.isPending && act.variables?.name === 'validate'}
                onClick={() => act.mutate({ id: detail.data!.id, name: 'validate' })}
              >
                <PackageCheck className="size-4" /> Validate
              </Button>
            </>
          )
        }
      >
        {detail.isLoading || !detail.data ? (
          <PageLoader />
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm text-neutral-600">
              <StatusBadge status={detail.data.status} />{' '}
              {detail.data.origin && <span>from {detail.data.origin}</span>}
            </div>
            <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
              {detail.data.moves.map((m) => (
                <li key={m.id} className="flex items-center justify-between px-3 py-2 text-sm">
                  <span className="text-neutral-800">{m.productName ?? m.description}</span>
                  <span className="tabular-nums font-medium">{formatQty(m.quantity)}</span>
                </li>
              ))}
            </ul>
            {detail.data.status === 'ready' && (
              <p className="text-xs text-neutral-500">
                Validating moves the goods and updates stock on hand. It cannot be undone; create a return
                instead.
              </p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}

function HistoryTab() {
  const { data, isLoading } = useQuery({
    queryKey: ['inventory', 'moves'],
    queryFn: () =>
      api.get<
        List<{
          id: string;
          productName: string;
          description: string | null;
          quantity: string;
          doneAt: string;
        }>
      >('/inventory/moves?limit=100'),
  });
  if (isLoading) return <PageLoader />;
  return (
    <DataTable
      rows={data?.items ?? []}
      empty={<EmptyState title="No stock moves yet" />}
      columns={[
        { key: 'date', header: 'Date', render: (m) => formatDate(m.doneAt) },
        {
          key: 'product',
          header: 'Product',
          render: (m) => <span className="font-medium text-neutral-900">{m.productName}</span>,
        },
        { key: 'desc', header: 'Reference', render: (m) => m.description ?? '-' },
        { key: 'qty', header: 'Quantity', align: 'right', render: (m) => formatQty(m.quantity) },
      ]}
    />
  );
}
