import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Pencil, Receipt, Send, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  LinesEditor,
  LinesTable,
  linesFromDoc,
  linesPayload,
  newLine,
  TotalsBox,
  type DraftLine,
} from '../../components/LinesEditor';
import { Button, Card, Field, PageLoader, Select, StatusBadge, Textarea } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import type { Contact, Invoice, List, Order, OrderKind } from '../../lib/types';
import { ORDER_TEXT } from './OrdersList';

interface Draft {
  partnerId: string;
  notes: string;
  lines: DraftLine[];
}

/** Keyed by id so moving between records (or to "new") always starts from a clean state. */
export function OrderDetail({ kind }: { kind: OrderKind }) {
  const { id = 'new' } = useParams();
  return <OrderView key={id} kind={kind} id={id} />;
}

function OrderView({ kind, id }: { kind: OrderKind; id: string }) {
  const isNew = id === 'new';
  const text = ORDER_TEXT[kind];
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { can, has, currency } = useSession();
  const writable = can(`${kind}.write`);
  const { data: order, isLoading } = useQuery({
    queryKey: [kind, 'order', id],
    queryFn: () => api.get<Order>(`${text.endpoint}/${id}`),
    enabled: !isNew,
  });
  const role = kind === 'sales' ? 'customer' : 'vendor';
  const contactsQ = useQuery({
    queryKey: ['contacts', 'all-for-orders'],
    queryFn: () => api.get<List<Contact>>('/contacts?limit=200'),
  });
  const partners = [...(contactsQ.data?.items ?? [])].sort(
    (a, b) =>
      Number(kind === 'sales' ? b.isCustomer : b.isVendor) -
      Number(kind === 'sales' ? a.isCustomer : a.isVendor),
  );
  const [draft, setDraft] = useState<Draft | null>(
    isNew ? { partnerId: '', notes: '', lines: [newLine()] } : null,
  );

  const onSaved = (o: Order) => {
    queryClient.setQueryData([kind, 'order', o.id], o);
    setDraft(null);
    if (isNew) navigate(`/${kind}/${o.id}`, { replace: true });
  };
  const invalidate = [[kind], ['dashboard'], ['inventory'], ['accounting']];
  const save = useApiMutation(
    (d: Draft) => {
      const body = { partnerId: d.partnerId, notes: d.notes, lines: linesPayload(d.lines) };
      return isNew ? api.post<Order>(text.endpoint, body) : api.put<Order>(`${text.endpoint}/${id}`, body);
    },
    { invalidate, success: (o) => `${o.number} saved`, onSuccess: onSaved },
  );
  const action = useApiMutation(
    (name: 'send' | 'confirm' | 'cancel') => api.post<Order>(`${text.endpoint}/${id}/${name}`),
    {
      invalidate,
      success: (o) => `${o.number}: ${o.status === 'sent' ? 'marked as sent' : o.status}`,
      onSuccess: onSaved,
    },
  );
  const bill = useApiMutation(
    () => api.post<Invoice>(`${text.endpoint}/${id}/${kind === 'sales' ? 'invoice' : 'bill'}`),
    {
      invalidate,
      success: kind === 'sales' ? 'Draft invoice created' : 'Draft vendor bill created',
      onSuccess: (inv) => navigate(`/accounting/invoices/${inv.id}`),
    },
  );

  if (!isNew && (isLoading || !order)) return <PageLoader />;

  const editable = isNew || (kind === 'sales' && order && ['draft', 'sent'].includes(order.status));
  const billable =
    order?.status === 'confirmed' &&
    has('accounting') &&
    can('accounting.write') &&
    (kind === 'sales' ? order.invoiceStatus === 'to_invoice' : order.billStatus === 'to_bill');
  const docCurrency = order?.currency ?? currency;

  const header = (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <Link
          to={`/${kind}`}
          className="mb-2 inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-800"
        >
          <ArrowLeft className="size-4" /> {text.title}
        </Link>
        <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
          {isNew ? text.new : order!.number}
          {order && <StatusBadge status={order.status} />}
        </h1>
        {order && (
          <p className="mt-1 text-sm text-neutral-500">
            {order.partnerName} · {formatDate(order.orderDate)}
          </p>
        )}
      </div>
      {order && writable && !draft && (
        <div className="flex flex-wrap gap-2">
          {editable && (
            <Button
              variant="secondary"
              onClick={() =>
                setDraft({
                  partnerId: order.partnerId,
                  notes: order.notes ?? '',
                  lines: linesFromDoc(order.lines),
                })
              }
            >
              <Pencil className="size-4" /> Edit
            </Button>
          )}
          {kind === 'sales' && order.status === 'draft' && (
            <Button
              variant="secondary"
              onClick={() => action.mutate('send')}
              loading={action.isPending && action.variables === 'send'}
            >
              <Send className="size-4" /> Mark as sent
            </Button>
          )}
          {['draft', 'sent'].includes(order.status) && (
            <Button
              onClick={() => action.mutate('confirm')}
              loading={action.isPending && action.variables === 'confirm'}
            >
              <Check className="size-4" /> Confirm
            </Button>
          )}
          {billable && (
            <Button onClick={() => bill.mutate()} loading={bill.isPending}>
              <Receipt className="size-4" /> {kind === 'sales' ? 'Create invoice' : 'Create bill'}
            </Button>
          )}
          {order.status !== 'cancelled' && (
            <Button
              variant="danger"
              onClick={() => action.mutate('cancel')}
              loading={action.isPending && action.variables === 'cancel'}
            >
              <X className="size-4" /> Cancel
            </Button>
          )}
        </div>
      )}
    </div>
  );

  if (draft) {
    return (
      <>
        {header}
        <Card className="space-y-6 p-6">
          <Field label={text.partner} className="max-w-md">
            {(fid) => (
              <Select
                id={fid}
                value={draft.partnerId}
                onChange={(e) => setDraft({ ...draft, partnerId: e.target.value })}
              >
                <option value="">Choose a {role}...</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {!partners.length && !contactsQ.isLoading && (
            <p className="text-sm text-neutral-500">
              No contacts yet.{' '}
              <Link className="font-medium text-brand-700 hover:underline" to="/contacts">
                Add a {role}
              </Link>{' '}
              first.
            </p>
          )}
          <LinesEditor
            lines={draft.lines}
            onChange={(lines) => setDraft({ ...draft, lines })}
            priceField={kind === 'sales' ? 'salePrice' : 'cost'}
            currency={docCurrency}
          />
          <Field label="Notes">
            {(fid) => (
              <Textarea
                id={fid}
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                placeholder="Terms, delivery instructions..."
              />
            )}
          </Field>
          <div className="flex justify-end gap-2 border-t border-neutral-100 pt-4">
            <Button variant="secondary" onClick={() => (isNew ? navigate(`/${kind}`) : setDraft(null))}>
              Discard
            </Button>
            <Button onClick={() => save.mutate(draft)} loading={save.isPending} disabled={!draft.partnerId}>
              Save
            </Button>
          </div>
        </Card>
      </>
    );
  }

  const o = order!;
  return (
    <>
      {header}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-6 p-6 lg:col-span-2">
          <LinesTable lines={o.lines} currency={docCurrency} />
          <TotalsBox
            untaxed={o.amountUntaxed}
            tax={o.amountTax}
            total={o.amountTotal}
            currency={docCurrency}
          />
          {o.notes && (
            <p className="whitespace-pre-line border-t border-neutral-100 pt-4 text-sm text-neutral-600">
              {o.notes}
            </p>
          )}
        </Card>
        <div className="space-y-4">
          {has('inventory') && (
            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold text-neutral-900">
                {kind === 'sales' ? 'Deliveries' : 'Receipts'}
              </h3>
              {o.pickings.length ? (
                <ul className="space-y-1.5">
                  {o.pickings.map((p) => (
                    <li key={p.id} className="flex items-center justify-between text-sm">
                      <Link
                        to="/inventory?tab=transfers"
                        className="font-mono text-xs text-brand-700 hover:underline"
                      >
                        {p.number}
                      </Link>
                      <StatusBadge status={p.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-neutral-500">Created automatically when the order is confirmed.</p>
              )}
            </Card>
          )}
          {has('accounting') && (
            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold text-neutral-900">
                {kind === 'sales' ? 'Invoices' : 'Vendor bills'}
              </h3>
              {o.invoices.length ? (
                <ul className="space-y-1.5">
                  {o.invoices.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-2 text-sm">
                      <Link
                        to={`/accounting/invoices/${i.id}`}
                        className="font-mono text-xs text-brand-700 hover:underline"
                      >
                        {i.number ?? 'Draft'}
                      </Link>
                      <span className="tabular-nums text-neutral-600">
                        {formatMoney(i.amountTotal, docCurrency)}
                      </span>
                      <StatusBadge status={i.status === 'posted' ? i.paymentStatus : i.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-neutral-500">
                  {o.status === 'confirmed' ? 'Ready to invoice.' : 'Available after confirmation.'}
                </p>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
