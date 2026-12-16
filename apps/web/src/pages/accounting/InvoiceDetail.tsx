import { fromCents, toCents } from '@oboo/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { DocLines, LinesEditor, linesPayload, newLine, type DraftLine } from '../../components/LinesEditor';
import { Mail } from 'lucide-react';
import { PartnerSelect, usePartners } from '../../components/PartnerSelect';
import { PdfLink, SendByEmail } from '../../components/SendDocument';
import { MoneyField, SelectField, TextField } from '../../components/screens/form';
import {
  Failed,
  FormPage,
  NextButton,
  Papers,
  RecordPage,
  Section,
} from '../../components/screens/RecordPage';
import { invoiceRoad } from '../../components/screens/steps';
import { Button, Modal, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatMoney, localToday, plural } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { listPath, pathOf } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { Invoice } from '../../lib/types';

const CHANGED = [['accounting'], ['dashboard'], ['sales'], ['purchase']];
const listOf = (kind: Invoice['kind']) =>
  kind === 'out_invoice' ? '/accounting' : '/accounting?tab=in_invoice';

export function InvoiceDetail() {
  const { id = 'new' } = useParams();
  const { can } = useSession();
  if (id !== 'new') return <SavedInvoice key={id} id={id} />;
  return can('accounting.write') ? <NewInvoice /> : <Navigate to="/accounting" replace />;
}

function NewInvoice() {
  const [params] = useSearchParams();
  const kind = params.get('kind') === 'in_invoice' ? 'in_invoice' : 'out_invoice';
  const sale = kind === 'out_invoice';
  const { currency } = useSession();
  const navigate = useNavigate();
  const [partnerId, setPartnerId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [reference, setReference] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([newLine()]);
  const create = useApiMutation(
    () =>
      api.post<Invoice>('/accounting/invoices', {
        kind,
        partnerId,
        ...(dueDate && { dueDate }),
        ...(reference.trim() && { reference }),
        lines: linesPayload(lines),
      }),
    {
      invalidate: CHANGED,
      success: 'Draft saved',
      onSuccess: (invoice) => navigate(pathOf('invoice', invoice.id), { replace: true }),
    },
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (partnerId) create.mutate(undefined);
  };
  return (
    <FormPage
      app="accounting"
      back={listOf(kind)}
      backText={sale ? 'Invoices' : 'Bills'}
      title={sale ? 'New invoice' : 'New bill'}
    >
      <form onSubmit={submit} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <PartnerSelect
            label={sale ? 'Customer' : 'Vendor'}
            role={sale ? 'customer' : 'vendor'}
            empty={sale ? 'Choose a customer' : 'Choose a vendor'}
            value={partnerId}
            onChange={setPartnerId}
          />
          <TextField
            label="Pay before"
            type="date"
            // A bill can arrive after the day it should have been paid.
            min={sale ? localToday() : undefined}
            value={dueDate}
            onChange={setDueDate}
          />
          <TextField
            label={sale ? 'Reference' : 'Number on the bill'}
            maxLength={120}
            value={reference}
            onChange={setReference}
          />
        </div>
        <LinesEditor
          lines={lines}
          onChange={setLines}
          priceField={sale ? 'salePrice' : 'cost'}
          currency={currency}
        />
        <div className="flex justify-end gap-2 border-t border-neutral-100 pt-4">
          <Button variant="secondary" className="h-11" onClick={() => navigate(listPath(listOf(kind)))}>
            Discard
          </Button>
          <Button type="submit" className="h-11" loading={create.isPending} disabled={!partnerId}>
            Save draft
          </Button>
        </div>
      </form>
    </FormPage>
  );
}

function SavedInvoice({ id }: { id: string }) {
  const { data, error, refetch } = useQuery({
    queryKey: ['accounting', 'invoice', id],
    queryFn: () => api.get<Invoice>(`/accounting/invoices/${id}`),
  });
  if (!data)
    return error ? (
      <Failed back="/accounting" backText="Invoices" error={error} retry={refetch} />
    ) : (
      <PageLoader />
    );
  return <InvoiceView invoice={data} />;
}

function InvoiceView({ invoice }: { invoice: Invoice }) {
  const { can, has, me } = useSession();
  const queryClient = useQueryClient();
  const [paying, setPaying] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const partners = usePartners();
  const show = (next: Invoice) => queryClient.setQueryData(['accounting', 'invoice', invoice.id], next);
  const post = useApiMutation(() => api.post<Invoice>(`/accounting/invoices/${invoice.id}/post`), {
    invalidate: CHANGED,
    success: (next) => `${next.number} posted`,
    onSuccess: show,
  });

  const sale = invoice.kind === 'out_invoice';
  const writable = can('accounting.write');
  const left = fromCents(toCents(invoice.amountTotal) - toCents(invoice.amountPaid));
  const money = (amount: string) => formatMoney(amount, invoice.currency);
  const draft = invoice.status === 'draft';
  const open = invoice.status === 'posted' && Number(left) > 0;
  const late = open && invoice.dueIn !== null && invoice.dueIn < 0;
  const name = invoice.number ?? (sale ? 'Draft invoice' : 'Draft bill');
  const order = invoice.saleOrderId
    ? ({ type: 'sale_order', app: 'sales', id: invoice.saleOrderId } as const)
    : invoice.purchaseOrderId
      ? ({ type: 'purchase_order', app: 'purchase', id: invoice.purchaseOrderId } as const)
      : null;

  return (
    <RecordPage
      type="invoice"
      id={invoice.id}
      back={listOf(invoice.kind)}
      backText={sale ? 'Invoices' : 'Bills'}
      title={name}
      sub={
        <>
          {has('contacts') && can('contacts.read') ? (
            <Link to={pathOf('contact', invoice.partnerId)} className="font-semibold hover:underline">
              {invoice.partnerName}
            </Link>
          ) : (
            <b>{invoice.partnerName}</b>
          )}
          , {invoice.dueDate ? `due ${formatDate(invoice.dueDate)}` : formatDate(invoice.invoiceDate)}
          {invoice.reference && <span className="block text-sm">Reference {invoice.reference}</span>}
        </>
      }
      amount={formatMoney(invoice.amountTotal, invoice.currency)}
      owner={invoice.createdByName}
      road={invoiceRoad(
        invoice,
        invoice.payments
          .map((p) => p.date)
          .sort()
          .at(-1),
      )}
      rider="coin"
      hint={
        invoice.status === 'cancelled'
          ? 'This was cancelled.'
          : draft
            ? 'Check the lines. Posting gives it a number, and after that they cannot be changed.'
            : open
              ? `${money(left)} ${sale ? 'still to come' : 'left to pay'}${late ? `, ${plural(-invoice.dueIn!, 'day')} late` : ''}.`
              : 'Paid in full.'
      }
      actions={
        writable &&
        (draft ? (
          <NextButton loading={post.isPending} onClick={() => post.mutate(undefined)}>
            {sale ? 'Post invoice' : 'Post bill'}
          </NextButton>
        ) : (
          open && <NextButton onClick={() => setPaying(true)}>Register payment</NextButton>
        ))
      }
    >
      <Section
        title="What is in it"
        side={
          sale && (
            <div className="flex flex-wrap justify-end gap-2">
              <PdfLink path={`/accounting/invoices/${invoice.id}/pdf`} />
              {writable && invoice.status === 'posted' && (
                <Button variant="secondary" className="h-11" onClick={() => setEmailing(true)}>
                  <Mail className="size-4" aria-hidden />
                  Send by email
                </Button>
              )}
            </div>
          )
        }
      >
        <DocLines doc={invoice} />
      </Section>
      {invoice.payments.length > 0 && (
        <Section title="Payments">
          <ul className="divide-y divide-neutral-100">
            {invoice.payments.map((payment) => (
              <li key={payment.id} className="flex items-center gap-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{formatDate(payment.date)}</span>
                  <span className="text-sm text-neutral-600">{payment.number}</span>
                </span>
                <span className="font-medium tabular-nums">{money(payment.amount)}</span>
              </li>
            ))}
          </ul>
          {open && (
            <p className="flex justify-between border-t border-neutral-200 pt-4 font-medium">
              {sale ? 'Still to come' : 'Left to pay'}
              <span className="tabular-nums">{money(left)}</span>
            </p>
          )}
        </Section>
      )}
      {order && has(order.app) && can(`${order.app}.read`) && (
        <Section title="Belongs to">
          <Papers
            links={[
              {
                key: order.id,
                to: pathOf(order.type, order.id),
                kind: sale ? 'Sale' : 'Purchase',
                text: invoice.reference ?? 'The order',
                side: null,
              },
            ]}
          />
        </Section>
      )}
      {paying && <Pay invoice={invoice} left={left} onPaid={show} onClose={() => setPaying(false)} />}
      {emailing && invoice.number && (
        <SendByEmail<Invoice>
          open
          onClose={() => setEmailing(false)}
          path={`/accounting/invoices/${invoice.id}/email`}
          title={`Send ${invoice.number} by email`}
          fileName={`Invoice ${invoice.number.replace(/[^\w .-]+/g, '-')}.pdf`}
          invalidate={CHANGED}
          onSent={show}
          defaults={{
            to: partners.data?.items.find((p) => p.id === invoice.partnerId)?.email ?? '',
            subject: `Invoice ${invoice.number} from ${me?.tenant?.name ?? ''}`.trim(),
            message: `Hello ${invoice.partnerName},\n\nPlease find invoice ${invoice.number} for ${money(invoice.amountTotal)} attached${invoice.dueDate ? `. Please pay by ${formatDate(invoice.dueDate)}` : ''}.\n\nKind regards,\n${me?.user.name ?? ''}\n${me?.tenant?.name ?? ''}`,
          }}
        />
      )}
    </RecordPage>
  );
}

function Pay({
  invoice,
  left,
  onPaid,
  onClose,
}: {
  invoice: Invoice;
  left: string;
  onPaid: (next: Invoice) => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(left);
  const [date, setDate] = useState(localToday);
  const [method, setMethod] = useState('bank');
  const pay = useApiMutation(
    () =>
      api.post<Invoice>(`/accounting/invoices/${invoice.id}/payments`, {
        amount: Number(amount),
        method,
        date,
      }),
    {
      invalidate: CHANGED,
      success: 'Payment registered',
      onSuccess: (next) => {
        onPaid(next);
        onClose();
      },
    },
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (Number(amount) > 0) pay.mutate(undefined);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Register payment"
      footer={
        <Button
          type="submit"
          form="pay-invoice"
          className="h-11"
          loading={pay.isPending}
          disabled={!(Number(amount) > 0)}
        >
          Register {formatMoney(Number(amount) || 0, invoice.currency)}
        </Button>
      }
    >
      <form id="pay-invoice" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <MoneyField
          label="Amount"
          hint={`All of it: ${formatMoney(left, invoice.currency)}`}
          max={left}
          value={amount}
          onChange={setAmount}
        />
        <TextField label="Day" type="date" required value={date} onChange={setDate} />
        <SelectField label="How" value={method} onChange={setMethod}>
          <option value="bank">Bank transfer</option>
          <option value="cash">Cash</option>
        </SelectField>
      </form>
    </Modal>
  );
}
