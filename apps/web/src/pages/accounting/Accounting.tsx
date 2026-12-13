import { useQuery } from '@tanstack/react-query';
import { CircleCheck, Info, Plus, Receipt } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  PageHeader,
  PageLoader,
  StatusBadge,
  Tabs,
} from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import { useSession } from '../../lib/session';
import type { Entry, InvoiceSummary, List, TrialBalance } from '../../lib/types';

type Tab = 'out_invoice' | 'in_invoice' | 'entries' | 'trial';

export function Accounting() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'out_invoice';
  const { can } = useSession();
  const navigate = useNavigate();
  const isDocs = tab === 'out_invoice' || tab === 'in_invoice';
  return (
    <>
      <PageHeader
        title="Accounting"
        subtitle="Invoices, bills, payments and your books"
        actions={
          isDocs &&
          can('accounting.write') && (
            <Button onClick={() => navigate(`/accounting/invoices/new?kind=${tab}`)}>
              <Plus className="size-4" /> {tab === 'out_invoice' ? 'New invoice' : 'New bill'}
            </Button>
          )
        }
      >
        <Tabs
          value={tab}
          onChange={(t) => setParams(t === 'out_invoice' ? {} : { tab: t })}
          items={[
            { value: 'out_invoice', label: 'Customer invoices' },
            { value: 'in_invoice', label: 'Vendor bills' },
            { value: 'entries', label: 'Journal entries' },
            { value: 'trial', label: 'Trial balance' },
          ]}
        />
      </PageHeader>
      {isDocs && <InvoicesTab kind={tab} />}
      {tab === 'entries' && <EntriesTab />}
      {tab === 'trial' && <TrialBalanceTab />}
    </>
  );
}

function InvoicesTab({ kind }: { kind: 'out_invoice' | 'in_invoice' }) {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ['accounting', 'invoices', kind],
    queryFn: () => api.get<List<InvoiceSummary>>(`/accounting/invoices?kind=${kind}&limit=100`),
  });
  if (isLoading) return <PageLoader />;
  return (
    <DataTable
      rows={data?.items ?? []}
      onRowClick={(i) => navigate(`/accounting/invoices/${i.id}`)}
      empty={
        <EmptyState
          icon={<Receipt className="size-5" />}
          title={kind === 'out_invoice' ? 'No invoices yet' : 'No vendor bills yet'}
          text={
            kind === 'out_invoice'
              ? 'Invoice a confirmed sales order, or create an invoice by hand.'
              : 'Bill a confirmed purchase order, or record a bill by hand.'
          }
        />
      }
      columns={[
        {
          key: 'number',
          header: 'Number',
          render: (i) => (
            <span className="font-mono text-xs font-medium text-neutral-900">{i.number ?? 'Draft'}</span>
          ),
        },
        {
          key: 'partner',
          header: kind === 'out_invoice' ? 'Customer' : 'Vendor',
          render: (i) => i.partnerName,
        },
        { key: 'date', header: 'Date', render: (i) => formatDate(i.invoiceDate) },
        { key: 'due', header: 'Due', render: (i) => formatDate(i.dueDate) },
        {
          key: 'total',
          header: 'Total',
          align: 'right',
          render: (i) => formatMoney(i.amountTotal, i.currency),
        },
        {
          key: 'due_amount',
          header: 'Amount due',
          align: 'right',
          render: (i) =>
            i.status === 'posted'
              ? formatMoney(Number(i.amountTotal) - Number(i.amountPaid), i.currency)
              : '-',
        },
        {
          key: 'status',
          header: 'Status',
          render: (i) => <StatusBadge status={i.status === 'posted' ? i.paymentStatus : i.status} />,
        },
      ]}
    />
  );
}

function EntriesTab() {
  const { currency } = useSession();
  const { data, isLoading } = useQuery({
    queryKey: ['accounting', 'entries'],
    queryFn: () => api.get<List<Entry>>('/accounting/entries?limit=50'),
  });
  if (isLoading) return <PageLoader />;
  if (!data?.items.length)
    return (
      <EmptyState
        title="No journal entries yet"
        text="Posting an invoice, bill or payment creates balanced double-entry records here."
      />
    );
  return (
    <div className="space-y-3">
      {data.items.map((e) => (
        <Card key={e.id} className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 bg-neutral-50/70 px-4 py-2.5">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-medium text-neutral-900">{e.number}</span>
              <Badge>{e.journalCode}</Badge>
              <span className="text-sm text-neutral-600">{e.reference}</span>
            </div>
            <span className="text-xs text-neutral-500">{formatDate(e.date)}</span>
          </div>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-neutral-100">
              {e.lines.map((l, idx) => (
                <tr key={idx}>
                  <td className="w-20 px-4 py-2 font-mono text-xs text-neutral-500">{l.accountCode}</td>
                  <td className="py-2 text-neutral-800">
                    {l.accountName}
                    {l.label && <span className="ml-2 text-xs text-neutral-400">{l.label}</span>}
                  </td>
                  <td className="w-36 px-4 py-2 text-right tabular-nums">
                    {Number(l.debit) ? formatMoney(l.debit, currency) : ''}
                  </td>
                  <td className="w-36 px-4 py-2 text-right tabular-nums">
                    {Number(l.credit) ? formatMoney(l.credit, currency) : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ))}
    </div>
  );
}

function TrialBalanceTab() {
  const { currency } = useSession();
  const { data, isLoading } = useQuery({
    queryKey: ['accounting', 'trial'],
    queryFn: () => api.get<TrialBalance>('/accounting/trial-balance'),
  });
  if (isLoading || !data) return <PageLoader />;
  return (
    <div className="space-y-4">
      <div
        className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm ${data.balanced ? 'bg-teal-50 text-teal-800' : 'bg-rose-50 text-rose-800'}`}
      >
        {data.balanced ? <CircleCheck className="size-4" /> : <Info className="size-4" />}
        {data.balanced
          ? 'Your books balance: total debits equal total credits.'
          : 'Debits and credits do not match. Contact support.'}
      </div>
      <DataTable
        rows={data.accounts.map((a) => ({ ...a, id: a.accountId }))}
        columns={[
          { key: 'code', header: 'Code', render: (a) => <span className="font-mono text-xs">{a.code}</span> },
          {
            key: 'name',
            header: 'Account',
            render: (a) => <span className="text-neutral-900">{a.name}</span>,
          },
          { key: 'type', header: 'Type', render: (a) => <Badge>{a.type}</Badge> },
          { key: 'debit', header: 'Debit', align: 'right', render: (a) => formatMoney(a.debit, currency) },
          { key: 'credit', header: 'Credit', align: 'right', render: (a) => formatMoney(a.credit, currency) },
          {
            key: 'balance',
            header: 'Balance',
            align: 'right',
            render: (a) => <span className="font-medium">{formatMoney(a.balance, currency)}</span>,
          },
        ]}
      />
      <div className="flex justify-end gap-8 px-4 text-sm font-semibold">
        <span>Debit {formatMoney(data.totalDebit, currency)}</span>
        <span>Credit {formatMoney(data.totalCredit, currency)}</span>
      </div>
    </div>
  );
}
