import { fromCents, toCents } from '@oboo/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BookOpen, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  LinesEditor,
  LinesTable,
  linesPayload,
  newLine,
  TotalsBox,
  type DraftLine,
} from '../../components/LinesEditor';
import { Button, Card, Field, Input, Modal, PageLoader, Select, StatusBadge } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import type { Contact, Invoice, List } from '../../lib/types';

export function InvoiceDetail() {
  const { id = 'new' } = useParams();
  return id === 'new' ? <NewInvoice /> : <InvoiceView key={id} id={id} />;
}

const today = () => new Date().toISOString().slice(0, 10);

function NewInvoice() {
  const [params] = useSearchParams();
  const kind = params.get('kind') === 'in_invoice' ? 'in_invoice' : 'out_invoice';
  const { currency } = useSession();
  const navigate = useNavigate();
  const contactsQ = useQuery({
    queryKey: ['contacts', 'all-for-orders'],
    queryFn: () => api.get<List<Contact>>('/contacts?limit=200'),
  });
  const [partnerId, setPartnerId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [reference, setReference] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([newLine()]);
  const create = useApiMutation(
    () =>
      api.post<Invoice>('/accounting/invoices', {
        kind,
        partnerId,
        ...(dueDate ? { dueDate } : {}),
        ...(reference ? { reference } : {}),
        lines: linesPayload(lines),
      }),
    {
      invalidate: [['accounting']],
      success: 'Draft saved',
      onSuccess: (inv) => navigate(`/accounting/invoices/${inv.id}`, { replace: true }),
    },
  );
  const label = kind === 'out_invoice' ? 'invoice' : 'vendor bill';
  return (
    <>
      <Link
        to={`/accounting${kind === 'in_invoice' ? '?tab=in_invoice' : ''}`}
        className="mb-2 inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-800"
      >
        <ArrowLeft className="size-4" /> Accounting
      </Link>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">New {label}</h1>
      <Card className="space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={kind === 'out_invoice' ? 'Customer' : 'Vendor'}>
            {(fid) => (
              <Select id={fid} value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
                <option value="">Choose...</option>
                {contactsQ.data?.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Due date">
            {(fid) => (
              <Input
                id={fid}
                type="date"
                min={today()}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            )}
          </Field>
          <Field label="Reference" hint={kind === 'in_invoice' ? "The vendor's bill number" : undefined}>
            {(fid) => <Input id={fid} value={reference} onChange={(e) => setReference(e.target.value)} />}
          </Field>
        </div>
        <LinesEditor
          lines={lines}
          onChange={setLines}
          priceField={kind === 'out_invoice' ? 'salePrice' : 'cost'}
          currency={currency}
        />
        <div className="flex justify-end gap-2 border-t border-neutral-100 pt-4">
          <Button variant="secondary" onClick={() => navigate(-1)}>
            Discard
          </Button>
          <Button onClick={() => create.mutate()} loading={create.isPending} disabled={!partnerId}>
            Save draft
          </Button>
        </div>
      </Card>
    </>
  );
}

function InvoiceView({ id }: { id: string }) {
  const { can } = useSession();
  const queryClient = useQueryClient();
  const { data: inv, isLoading } = useQuery({
    queryKey: ['accounting', 'invoice', id],
    queryFn: () => api.get<Invoice>(`/accounting/invoices/${id}`),
  });
  const [paying, setPaying] = useState<{ amount: string; method: 'bank' | 'cash'; date: string } | null>(
    null,
  );
  const invalidate = [['accounting'], ['dashboard'], ['sales'], ['purchase']];
  const onDone = (next: Invoice) => queryClient.setQueryData(['accounting', 'invoice', id], next);
  const post = useApiMutation(() => api.post<Invoice>(`/accounting/invoices/${id}/post`), {
    invalidate,
    success: (i) => `${i.number} posted`,
    onSuccess: onDone,
  });
  const pay = useApiMutation(
    (p: NonNullable<typeof paying>) =>
      api.post<Invoice>(`/accounting/invoices/${id}/payments`, {
        amount: Number(p.amount),
        method: p.method,
        date: p.date,
      }),
    {
      invalidate,
      success: 'Payment registered',
      onSuccess: (i) => {
        onDone(i);
        setPaying(null);
      },
    },
  );

  if (isLoading || !inv) return <PageLoader />;
  const isSale = inv.kind === 'out_invoice';
  const residual = fromCents(toCents(inv.amountTotal) - toCents(inv.amountPaid));
  const writable = can('accounting.write');

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to={`/accounting${isSale ? '' : '?tab=in_invoice'}`}
            className="mb-2 inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-800"
          >
            <ArrowLeft className="size-4" /> {isSale ? 'Customer invoices' : 'Vendor bills'}
          </Link>
          <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
            {inv.number ?? (isSale ? 'Draft invoice' : 'Draft bill')}
            <StatusBadge status={inv.status === 'posted' ? inv.paymentStatus : inv.status} />
          </h1>
          <p className="mt-1 text-sm text-neutral-500">
            {inv.partnerName} · {formatDate(inv.invoiceDate)}
            {inv.dueDate && ` · due ${formatDate(inv.dueDate)}`}
            {inv.reference && ` · ref ${inv.reference}`}
          </p>
        </div>
        {writable && (
          <div className="flex gap-2">
            {inv.status === 'draft' && (
              <Button onClick={() => post.mutate()} loading={post.isPending}>
                <BookOpen className="size-4" /> Post
              </Button>
            )}
            {inv.status === 'posted' && inv.paymentStatus !== 'paid' && (
              <Button onClick={() => setPaying({ amount: residual, method: 'bank', date: today() })}>
                <Wallet className="size-4" /> Register payment
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-6 p-6 lg:col-span-2">
          <LinesTable lines={inv.lines} currency={inv.currency} />
          <TotalsBox
            untaxed={inv.amountUntaxed}
            tax={inv.amountTax}
            total={inv.amountTotal}
            currency={inv.currency}
          />
          {inv.status === 'draft' && (
            <p className="rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand-900">
              Drafts have no number and no accounting impact. Posting assigns the next number and writes a
              balanced journal entry; posted documents cannot be edited.
            </p>
          )}
        </Card>
        <Card className="h-fit p-4">
          <h3 className="mb-3 text-sm font-semibold text-neutral-900">Payments</h3>
          {inv.payments.length ? (
            <ul className="space-y-2">
              {inv.payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between text-sm">
                  <span>
                    <span className="font-mono text-xs text-neutral-700">{p.number}</span>
                    <span className="ml-2 text-xs text-neutral-500">{formatDate(p.date)}</span>
                  </span>
                  <span className="tabular-nums">{formatMoney(p.amount, inv.currency)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-neutral-500">No payments yet.</p>
          )}
          {inv.status === 'posted' && (
            <div className="mt-4 flex justify-between border-t border-neutral-100 pt-3 text-sm font-semibold">
              <span>Amount due</span>
              <span className="tabular-nums">{formatMoney(residual, inv.currency)}</span>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={!!paying}
        onClose={() => setPaying(null)}
        title="Register payment"
        footer={
          <Button
            loading={pay.isPending}
            disabled={!paying || !(Number(paying.amount) > 0)}
            onClick={() => paying && pay.mutate(paying)}
          >
            Register {paying ? formatMoney(Number(paying.amount) || 0, inv.currency) : ''}
          </Button>
        }
      >
        {paying && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount" hint={`Due: ${formatMoney(residual, inv.currency)}`}>
              {(fid) => (
                <Input
                  id={fid}
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={residual}
                  value={paying.amount}
                  onChange={(e) => setPaying({ ...paying, amount: e.target.value })}
                />
              )}
            </Field>
            <Field label="Date">
              {(fid) => (
                <Input
                  id={fid}
                  type="date"
                  value={paying.date}
                  onChange={(e) => setPaying({ ...paying, date: e.target.value })}
                />
              )}
            </Field>
            <Field label="Method">
              {(fid) => (
                <Select
                  id={fid}
                  value={paying.method}
                  onChange={(e) => setPaying({ ...paying, method: e.target.value as 'bank' | 'cash' })}
                >
                  <option value="bank">Bank transfer</option>
                  <option value="cash">Cash</option>
                </Select>
              )}
            </Field>
          </div>
        )}
      </Modal>
    </>
  );
}
