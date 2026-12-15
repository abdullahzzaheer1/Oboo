import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, RotateCcw, ThumbsDown } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useDraft, SaveBar } from '../../components/screens/form';
import { Failed, NextButton, Papers, Reach, RecordPage, Section } from '../../components/screens/RecordPage';
import { dealRoad, useOrderRoad } from '../../components/screens/steps';
import { Button, Field, Input, Modal, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatMoney, roundMoney } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { pathOf } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { CrmSetup, Lead, List, Order, OrderSummary, Stage } from '../../lib/types';
import {
  CHANGED,
  customerOf,
  dealBody,
  DealFields,
  dealForm,
  useMoveDeal,
  useSetup,
  useStages,
} from './deal';

export function DealPage() {
  const { id = '' } = useParams();
  const stages = useStages();
  const setup = useSetup();
  const deal = useQuery({
    queryKey: ['crm', 'lead', id],
    queryFn: () => api.get<Lead>(`/crm/leads/${id}`),
  });
  const failed = [deal, stages, setup].find((q) => q.isError && !q.data);
  if (failed) return <Failed back="/crm" backText="Deals" error={failed.error} retry={failed.refetch} />;
  if (!deal.data || !stages.data || !setup.data) return <PageLoader />;
  return <DealView key={id} deal={deal.data} stages={stages.data} setup={setup.data} />;
}

function DealView({ deal, stages, setup }: { deal: Lead; stages: Stage[]; setup: CrmSetup }) {
  const { can, has, currency } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const writable = can('crm.write');
  const quotable = writable && has('sales') && can('sales.write');
  const { values, changes, dirty, set, reset } = useDraft(dealForm(deal));
  const [losing, setLosing] = useState(false);

  const show = (next: Lead) => queryClient.setQueryData(['crm', 'lead', deal.id], next);
  const move = useMoveDeal(show);
  const save = useApiMutation(() => api.patch<Lead>(`/crm/leads/${deal.id}`, dealBody(changes, setup)), {
    invalidate: CHANGED,
    success: 'Deal saved',
    onSuccess: (next) => {
      show(next);
      reset();
    },
  });
  const quote = useApiMutation(
    async () => {
      // The quotation is for the customer of the saved deal, so what was typed is saved first.
      if (dirty) await save.mutateAsync(undefined);
      return api.post<Order>(`/crm/leads/${deal.id}/quotation`, {});
    },
    {
      invalidate: [...CHANGED, ['contacts'], ['sales']],
      success: (order) => `Quotation ${order.number} created`,
      onSuccess: (order) => navigate(pathOf('sale_order', order.id)),
    },
  );
  const quotes = useQuery({
    queryKey: ['sales', 'orders', 'of-lead', deal.id],
    queryFn: () => api.get<List<OrderSummary>>(`/sales/orders?leadId=${deal.id}&limit=100`),
    enabled: has('sales') && can('sales.read'),
  });
  const orders = quotes.data?.items ?? [];

  const lost = deal.status === 'lost';
  const won = deal.status === 'won';
  const next = lost || won ? undefined : stages[stages.findIndex((s) => s.id === deal.stageId) + 1];
  const moveTo = (stageId: string) => move.mutate({ id: deal.id, stageId, position: 0 });
  const customer = customerOf(deal);
  const makeQuote = (main: boolean) =>
    quotable &&
    (main ? (
      <NextButton loading={quote.isPending} onClick={() => quote.mutate(undefined)}>
        Make quotation
      </NextButton>
    ) : (
      <Button
        variant="secondary"
        className="h-11"
        loading={quote.isPending}
        onClick={() => quote.mutate(undefined)}
      >
        <FileText className="size-4" aria-hidden />
        Make quotation
      </Button>
    ));

  return (
    <RecordPage
      type="lead"
      id={deal.id}
      back="/crm"
      backText="Deals"
      title={deal.title}
      sub={
        <>
          {deal.partnerId && has('contacts') && can('contacts.read') ? (
            <Link to={pathOf('contact', deal.partnerId)} className="font-semibold hover:underline">
              {customer}
            </Link>
          ) : (
            <b>{customer ?? 'No customer yet'}</b>
          )}
          {deal.partnerName && deal.contactName && `, ${deal.contactName}`}
          <Reach phone={deal.phone} email={deal.email} />
        </>
      }
      amount={roundMoney(deal.expectedRevenue, currency)}
      owner={deal.ownerName}
      road={dealRoad(deal, stages)}
      rider="scooter"
      onPick={
        writable && !lost && !move.isPending
          ? (stageId) => stageId !== deal.stageId && moveTo(stageId)
          : undefined
      }
      hint={
        lost
          ? `Lost: ${deal.lostReason || 'no reason was given'}.`
          : won
            ? orders.length || !quotable
              ? 'You won this deal.'
              : 'You won this deal. Make the quotation.'
            : next && writable
              ? `Pick a stop to move the deal. Next is ${next.name}.`
              : 'This deal is open.'
      }
      actions={
        writable && (
          <>
            {lost ? (
              <Button
                variant="secondary"
                className="h-11"
                loading={move.isPending}
                onClick={() => moveTo(deal.stageId)}
              >
                <RotateCcw className="size-4" aria-hidden />
                Open it again
              </Button>
            ) : won ? (
              makeQuote(!orders.length)
            ) : (
              <>
                <Button variant="ghost" className="h-11" onClick={() => setLosing(true)}>
                  <ThumbsDown className="size-4" aria-hidden />
                  Lost
                </Button>
                {makeQuote(false)}
                {next && (
                  <NextButton loading={move.isPending} onClick={() => moveTo(next.id)}>
                    Move to {next.name}
                  </NextButton>
                )}
              </>
            )}
          </>
        )
      }
    >
      <Section title="Details">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty) save.mutate(undefined);
          }}
        >
          <fieldset disabled={!writable || save.isPending} className="min-w-0">
            <DealFields values={values} set={set} deal={deal} setup={setup} />
          </fieldset>
          <SaveBar dirty={dirty} busy={save.isPending} onUndo={reset} />
        </form>
      </Section>
      {orders.length > 0 && <Quotations orders={orders} />}
      {losing && (
        <Lose deal={deal} reasons={setup.lostReasons} onDone={show} onClose={() => setLosing(false)} />
      )}
    </RecordPage>
  );
}

function Quotations({ orders }: { orders: OrderSummary[] }) {
  const road = useOrderRoad('sales');
  return (
    <Section title="Quotations and orders">
      <Papers
        links={orders.map((order) => {
          const { stops, at, stopped } = road(order);
          return {
            key: order.id,
            to: pathOf('sale_order', order.id),
            kind: stopped ?? stops[at].label,
            text: order.number,
            side: formatMoney(order.amountTotal, order.currency),
          };
        })}
      />
    </Section>
  );
}

function Lose({
  deal,
  reasons,
  onDone,
  onClose,
}: {
  deal: Lead;
  reasons: string[];
  onDone: (deal: Lead) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const lose = useApiMutation(() => api.post<Lead>(`/crm/leads/${deal.id}/lost`, { reason }), {
    invalidate: CHANGED,
    onSuccess: (next) => {
      onDone(next);
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    lose.mutate(undefined);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Mark as lost"
      footer={
        <>
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="lose-deal" variant="danger" className="h-11" loading={lose.isPending}>
            Mark as lost
          </Button>
        </>
      }
    >
      <form id="lose-deal" onSubmit={submit}>
        {reasons.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Reasons from your list">
            {reasons.map((r) => (
              <button
                key={r}
                type="button"
                className="sc-chip"
                aria-pressed={reason === r}
                onClick={() => setReason(reason === r ? '' : r)}
              >
                {r}
              </button>
            ))}
          </div>
        )}
        <Field
          label="Why was it lost?"
          hint={
            reasons.length
              ? 'Pick one, or type another. The reports page counts them.'
              : 'You can skip this. It helps you spot patterns later.'
          }
        >
          {(id) => (
            <Input
              id={id}
              className="h-11"
              autoFocus={!reasons.length}
              maxLength={300}
              placeholder="Price, timing, another shop"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
        </Field>
      </form>
    </Modal>
  );
}
