import { useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { Ask, Failed, NextButton, Papers, RecordPage, Section } from '../../components/screens/RecordPage';
import { transferRoad } from '../../components/screens/steps';
import { Button, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatQty } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { pathOf } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { TransferDetail } from '../../lib/types';
import { MOVED } from './stock';

export function TransferPage() {
  const { id = '' } = useParams();
  const { data, error, refetch } = useQuery({
    queryKey: ['inventory', 'transfer', id],
    queryFn: () => api.get<TransferDetail>(`/inventory/transfers/${id}`),
  });
  if (!data)
    return error ? (
      <Failed back="/inventory?tab=transfers" backText="Stock" error={error} retry={refetch} />
    ) : (
      <PageLoader />
    );
  return <TransferView key={id} transfer={data} />;
}

function TransferView({ transfer }: { transfer: TransferDetail }) {
  const { can, has } = useSession();
  const queryClient = useQueryClient();
  const [cancelling, setCancelling] = useState(false);
  const coming = transfer.kind === 'receipt';
  const act = useApiMutation(
    (name: 'validate' | 'cancel') => api.post<TransferDetail>(`/inventory/transfers/${transfer.id}/${name}`),
    {
      invalidate: MOVED,
      success: (t) =>
        `${t.number} ${t.status === 'cancelled' ? 'cancelled' : coming ? 'received' : 'delivered'}`,
      onSuccess: (next) => {
        queryClient.setQueryData(['inventory', 'transfer', transfer.id], next);
        setCancelling(false);
      },
    },
  );
  const ready = transfer.status === 'ready';
  const order = transfer.saleOrderId
    ? ({ type: 'sale_order', app: 'sales', kind: 'Sale', id: transfer.saleOrderId } as const)
    : transfer.purchaseOrderId
      ? ({ type: 'purchase_order', app: 'purchase', kind: 'Purchase', id: transfer.purchaseOrderId } as const)
      : null;
  return (
    <RecordPage
      type="transfer"
      id={transfer.id}
      back="/inventory?tab=transfers"
      backText="In and out"
      title={transfer.number}
      sub={
        <>
          {transfer.partnerName && <b>{transfer.partnerName}, </b>}
          {formatDate(transfer.doneAt ?? transfer.scheduledAt)}
        </>
      }
      road={transferRoad(transfer)}
      rider={coming ? 'truck' : 'van'}
      hint={
        transfer.status === 'done'
          ? coming
            ? 'The goods are on your shelf.'
            : 'The goods are with the customer.'
          : transfer.status === 'cancelled'
            ? 'This was cancelled. Nothing moved.'
            : coming
              ? 'Count the goods when they arrive. Receiving them puts them on your shelf.'
              : 'Pack the goods and hand them over. That takes them off your shelf.'
      }
      actions={
        ready &&
        can('inventory.write') && (
          <>
            <Button variant="ghost" className="h-11" onClick={() => setCancelling(true)}>
              <X className="size-4" aria-hidden />
              Cancel it
            </Button>
            <NextButton
              loading={act.isPending && act.variables === 'validate'}
              onClick={() => act.mutate('validate')}
            >
              {coming ? 'Receive goods' : 'Mark as delivered'}
            </NextButton>
          </>
        )
      }
    >
      <Section title="What is in it">
        <ul className="divide-y divide-neutral-100">
          {transfer.moves.map((move) => (
            <li key={move.id} className="flex items-center gap-4 py-3">
              <span className="sc-count">{formatQty(move.quantity)}</span>
              <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
                {move.productName ?? move.description}
              </span>
            </li>
          ))}
        </ul>
      </Section>
      {order && has(order.app) && can(`${order.app}.read`) && (
        <Section title="Belongs to">
          <Papers
            links={[
              {
                key: order.id,
                to: pathOf(order.type, order.id),
                kind: order.kind,
                text: transfer.origin ?? 'Order',
                side: transfer.partnerName,
              },
            ]}
          />
        </Section>
      )}
      {cancelling && (
        <Ask
          title={`Cancel ${transfer.number}?`}
          text="The goods stay where they are, and this cannot be undone. The order itself stays confirmed."
          yes="Yes, cancel it"
          busy={act.isPending}
          onYes={() => act.mutate('cancel')}
          onClose={() => setCancelling(false)}
        />
      )}
    </RecordPage>
  );
}
