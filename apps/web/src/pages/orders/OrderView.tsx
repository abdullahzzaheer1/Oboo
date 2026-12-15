import { fromCents, toCents } from '@oboo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, Receipt, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { DocLines } from '../../components/LinesEditor';
import {
  Ask,
  NextButton,
  Papers,
  RecordPage,
  Section,
  type PaperLink,
} from '../../components/screens/RecordPage';
import { invoiceState, useOrderRoad } from '../../components/screens/steps';
import { Button } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { pathOf } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { Invoice, Order, OrderKind } from '../../lib/types';
import { changedBy, ORDER_TEXT } from './text';

/** A saved order: how far it is, what it asks for next, what is in it, and the papers around it. */
export function OrderView({ kind, order, onEdit }: { kind: OrderKind; order: Order; onEdit: () => void }) {
  const text = ORDER_TEXT[kind];
  const sales = kind === 'sales';
  const { can, has } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [cancelling, setCancelling] = useState(false);
  const road = useOrderRoad(kind)(order);
  const writable = can(`${kind}.write`);

  const action = useApiMutation(
    (name: 'send' | 'confirm' | 'cancel') => api.post<Order>(`${text.endpoint}/${order.id}/${name}`),
    {
      invalidate: changedBy(kind),
      success: (o) => `${o.number}: ${o.status === 'sent' ? 'marked as sent' : o.status}`,
      onSuccess: (o) => {
        queryClient.setQueryData([kind, 'order', order.id], o);
        setCancelling(false);
      },
    },
  );
  const move = useApiMutation(
    (transferId: string) => api.post(`/inventory/transfers/${transferId}/validate`),
    { invalidate: changedBy(kind), success: sales ? 'Goods delivered' : 'Goods received' },
  );
  const bill = useApiMutation(
    () => api.post<Invoice>(`${text.endpoint}/${order.id}/${sales ? 'invoice' : 'bill'}`),
    {
      invalidate: changedBy(kind),
      success: sales ? 'Draft invoice created' : 'Draft bill created',
      onSuccess: (invoice) => navigate(pathOf('invoice', invoice.id)),
    },
  );
  const busy = action.isPending || move.isPending || bill.isPending;

  const ready = order.pickings.find((p) => p.status === 'ready');
  const invoices = order.invoices.filter((i) => i.status !== 'cancelled');
  const unpaid =
    invoices.find((i) => i.status === 'draft') ?? invoices.find((i) => i.paymentStatus !== 'paid');
  const seesInvoices = has('accounting') && can('accounting.read');
  const billable =
    order.status === 'confirmed' &&
    has('accounting') &&
    can('accounting.write') &&
    (sales ? order.invoiceStatus === 'to_invoice' : order.billStatus === 'to_bill');
  const editable = writable && sales && ['draft', 'sent'].includes(order.status);
  // The server says no as soon as goods moved or an invoice exists.
  const cancellable =
    writable &&
    order.status !== 'cancelled' &&
    !invoices.length &&
    !order.pickings.some((p) => p.status === 'done');
  const left = formatMoney(fromCents(toCents(order.amountTotal) - toCents(order.amountPaid)), order.currency);

  const doing = (name: string) => action.isPending && action.variables === name;
  const confirm = (label: string) =>
    writable && (
      <NextButton loading={doing('confirm')} disabled={busy} onClick={() => action.mutate('confirm')}>
        {label}
      </NextButton>
    );
  const createBill = (
    <NextButton loading={bill.isPending} disabled={busy} onClick={() => bill.mutate(undefined)}>
      {text.bill}
    </NextButton>
  );

  /** What the first stop that was not reached yet asks for. */
  const todo = (): [hint: string, buttons?: ReactNode] => {
    if (order.status === 'cancelled') return [text.cancelled];
    switch (road.stops.find((stop) => !stop.done)?.key) {
      case 'sent':
        return [
          'Send it to the customer, then mark it as sent.',
          writable && (
            <>
              <Button
                variant="secondary"
                className="h-11"
                loading={doing('confirm')}
                disabled={busy}
                onClick={() => action.mutate('confirm')}
              >
                <Check className="size-4" aria-hidden />
                Confirm order
              </Button>
              <NextButton loading={doing('send')} disabled={busy} onClick={() => action.mutate('send')}>
                Mark as sent
              </NextButton>
            </>
          ),
        ];
      case 'confirmed':
        return sales
          ? ['Did the customer say yes? Confirm the order.', confirm('Confirm order')]
          : ['Agree on the price with the vendor, then order.', confirm('Place the order')];
      case 'delivered':
      case 'received':
        if (!ready)
          return ['The goods did not move, because their transfer was cancelled.', billable && createBill];
        return [
          sales
            ? 'Pack the goods and hand them over.'
            : 'The goods are on the way. Count them when they arrive.',
          <>
            {billable && (
              <Button
                variant="secondary"
                className="h-11"
                loading={bill.isPending}
                disabled={busy}
                onClick={() => bill.mutate(undefined)}
              >
                <Receipt className="size-4" aria-hidden />
                {text.bill}
              </Button>
            )}
            {has('inventory') && can('inventory.write') && (
              <NextButton loading={move.isPending} disabled={busy} onClick={() => move.mutate(ready.id)}>
                {text.move}
              </NextButton>
            )}
          </>,
        ];
      case 'invoiced':
        return ['Now the invoice for the customer.', billable && createBill];
      case 'billed':
        return ['Has the vendor sent a bill? Record it here.', billable && createBill];
      case 'paid':
        return [
          unpaid?.status === 'draft'
            ? `The ${sales ? 'invoice' : 'bill'} is still a draft. Check it and post it.`
            : sales
              ? `Waiting for the customer to pay ${left}.`
              : `Pay the vendor ${left} before the bill is due.`,
          unpaid && seesInvoices && (
            <NextButton onClick={() => navigate(pathOf('invoice', unpaid.id))}>
              {sales ? 'Open the invoice' : 'Open the bill'}
            </NextButton>
          ),
        ];
      default:
        return ['All done. Nothing left to do on this order.'];
    }
  };
  const [hint, buttons] = todo();

  return (
    <RecordPage
      type={sales ? 'sale_order' : 'purchase_order'}
      id={order.id}
      back={`/${kind}`}
      backText={text.title}
      title={order.number}
      sub={
        <>
          {has('contacts') && can('contacts.read') ? (
            <Link to={pathOf('contact', order.partnerId)} className="font-semibold hover:underline">
              {order.partnerName}
            </Link>
          ) : (
            <b>{order.partnerName}</b>
          )}
          , {formatDate(order.orderDate)}
        </>
      }
      amount={formatMoney(order.amountTotal, order.currency)}
      owner={order.createdByName}
      road={road}
      rider={text.rider}
      hint={hint}
      actions={
        <>
          {cancellable && (
            <Button variant="ghost" className="h-11" disabled={busy} onClick={() => setCancelling(true)}>
              <X className="size-4" aria-hidden />
              Cancel order
            </Button>
          )}
          {buttons}
        </>
      }
    >
      <Section
        title="What is in it"
        side={
          editable && (
            <Button variant="secondary" className="h-11" onClick={onEdit}>
              <Pencil className="size-4" aria-hidden />
              Change
            </Button>
          )
        }
      >
        <DocLines doc={order} />
        {order.notes && (
          <p className="mt-4 whitespace-pre-line border-t border-neutral-100 pt-4 text-neutral-700 [overflow-wrap:anywhere]">
            {order.notes}
          </p>
        )}
      </Section>
      <OrderPapers kind={kind} order={order} />
      {cancelling && (
        <Ask
          title={`Cancel ${order.number}?`}
          text="A cancelled order cannot be opened again. Goods that still had to move stay where they are."
          yes="Yes, cancel it"
          busy={action.isPending}
          onYes={() => action.mutate('cancel')}
          onClose={() => setCancelling(false)}
        />
      )}
    </RecordPage>
  );
}

/** The deal it came from, its deliveries and its invoices, as far as the user may see them. */
function OrderPapers({ kind, order }: { kind: OrderKind; order: Order }) {
  const { can, has } = useSession();
  const sales = kind === 'sales';
  const sees = (app: 'crm' | 'inventory' | 'accounting') => has(app) && can(`${app}.read`);
  const links: PaperLink[] = [];
  if (order.leadId && sees('crm'))
    links.push({
      key: order.leadId,
      to: pathOf('lead', order.leadId),
      kind: 'Deal',
      text: order.leadTitle ?? 'The deal it came from',
      side: null,
    });
  if (sees('inventory'))
    for (const p of order.pickings)
      links.push({
        key: p.id,
        to: pathOf('transfer', p.id),
        kind: sales ? 'Delivery' : 'Receipt',
        text: p.number,
        side:
          p.status === 'done'
            ? p.doneAt
              ? formatDate(p.doneAt)
              : 'Done'
            : p.status === 'cancelled'
              ? 'Cancelled'
              : sales
                ? 'Ready to go'
                : 'On the way',
      });
  if (sees('accounting'))
    for (const i of order.invoices)
      links.push({
        key: i.id,
        to: pathOf('invoice', i.id),
        kind: sales ? 'Invoice' : 'Bill',
        text: i.number ?? 'Draft',
        side: (
          <>
            <span className="font-medium tabular-nums text-neutral-900">
              {formatMoney(i.amountTotal, order.currency)}
            </span>
            {i.number && <span className="block">{invoiceState(i)}</span>}
          </>
        ),
      });
  return (
    links.length > 0 && (
      <Section title="Papers">
        <Papers links={links} />
      </Section>
    )
  );
}
