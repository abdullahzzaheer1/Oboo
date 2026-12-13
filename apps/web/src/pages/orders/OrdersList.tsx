import { useQuery } from '@tanstack/react-query';
import { Plus, Search, ShoppingCart, Truck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Button,
  DataTable,
  EmptyState,
  Input,
  PageHeader,
  PageLoader,
  StatusBadge,
  Tabs,
  type Column,
} from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import { useSession } from '../../lib/session';
import type { List, OrderKind, OrderSummary } from '../../lib/types';

export const ORDER_TEXT = {
  sales: {
    title: 'Sales',
    subtitle: 'Quotations and sales orders',
    new: 'New quotation',
    draft: 'Quotation',
    endpoint: '/sales/orders',
    partner: 'Customer',
  },
  purchase: {
    title: 'Purchase',
    subtitle: 'Requests for quotation and purchase orders',
    new: 'New RFQ',
    draft: 'RFQ',
    endpoint: '/purchase/orders',
    partner: 'Vendor',
  },
} as const;

export function OrdersList({ kind }: { kind: OrderKind }) {
  const text = ORDER_TEXT[kind];
  const { can, has } = useSession();
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const params = new URLSearchParams({
    limit: '100',
    ...(status ? { status } : {}),
    ...(search ? { search } : {}),
  });
  const { data, isLoading } = useQuery({
    queryKey: [kind, 'orders', status, search],
    queryFn: () => api.get<List<OrderSummary>>(`${text.endpoint}?${params}`),
  });

  const columns: Column<OrderSummary>[] = [
    {
      key: 'number',
      header: 'Number',
      render: (o) => <span className="font-mono text-xs font-medium text-neutral-900">{o.number}</span>,
    },
    { key: 'partner', header: text.partner, render: (o) => o.partnerName },
    { key: 'date', header: 'Date', render: (o) => formatDate(o.orderDate) },
    { key: 'total', header: 'Total', align: 'right', render: (o) => formatMoney(o.amountTotal, o.currency) },
    { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} /> },
  ];
  if (has('accounting'))
    columns.push({
      key: 'billing',
      header: kind === 'sales' ? 'Invoicing' : 'Billing',
      render: (o) => <StatusBadge status={(kind === 'sales' ? o.invoiceStatus : o.billStatus) ?? 'no'} />,
    });
  if (has('inventory'))
    columns.push({
      key: 'stock',
      header: kind === 'sales' ? 'Delivery' : 'Receipt',
      render: (o) => <StatusBadge status={(kind === 'sales' ? o.deliveryStatus : o.receiptStatus) ?? 'no'} />,
    });

  const tabs =
    kind === 'sales'
      ? [
          { value: '', label: 'All' },
          { value: 'quotations', label: 'Quotations' },
          { value: 'confirmed', label: 'Sales orders' },
          { value: 'cancelled', label: 'Cancelled' },
        ]
      : [
          { value: '', label: 'All' },
          { value: 'draft', label: 'RFQs' },
          { value: 'confirmed', label: 'Purchase orders' },
          { value: 'cancelled', label: 'Cancelled' },
        ];

  return (
    <>
      <PageHeader
        title={text.title}
        subtitle={text.subtitle}
        actions={
          can(`${kind}.write`) && (
            <Button onClick={() => navigate(`/${kind}/new`)}>
              <Plus className="size-4" /> {text.new}
            </Button>
          )
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={status} onChange={setStatus} items={tabs} />
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
            <Input
              aria-label="Search orders"
              placeholder={`Search number or ${text.partner.toLowerCase()}`}
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </PageHeader>
      {isLoading ? (
        <PageLoader />
      ) : (
        <DataTable
          rows={data?.items ?? []}
          columns={columns}
          onRowClick={(o) => navigate(`/${kind}/${o.id}`)}
          empty={
            <EmptyState
              icon={kind === 'sales' ? <ShoppingCart className="size-5" /> : <Truck className="size-5" />}
              title={search || status ? 'Nothing matches' : `No ${text.draft.toLowerCase()}s yet`}
              text={
                kind === 'sales'
                  ? 'Create a quotation, send it, and confirm it when the customer agrees.'
                  : 'Create a request for quotation and confirm it to order from your vendor.'
              }
            />
          }
        />
      )}
    </>
  );
}
