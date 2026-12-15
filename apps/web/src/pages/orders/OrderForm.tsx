import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  LinesEditor,
  linesFromDoc,
  linesPayload,
  newLine,
  type DraftLine,
} from '../../components/LinesEditor';
import { PartnerSelect, usePartners } from '../../components/PartnerSelect';
import { AreaField } from '../../components/screens/form';
import { FormPage } from '../../components/screens/RecordPage';
import { Button } from '../../components/ui';
import { api } from '../../lib/api';
import { useApiMutation } from '../../lib/hooks';
import { listPath } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { Order, OrderKind } from '../../lib/types';
import { changedBy, ORDER_TEXT } from './text';

interface Draft {
  partnerId: string;
  notes: string;
  lines: DraftLine[];
}

export function NewOrder({ kind }: { kind: OrderKind }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const text = ORDER_TEXT[kind];
  const save = useApiMutation((body: object) => api.post<Order>(text.endpoint, body), {
    invalidate: changedBy(kind),
    success: (order) => `${order.number} saved`,
    onSuccess: (order) => {
      queryClient.setQueryData([kind, 'order', order.id], order);
      navigate(`/${kind}/${order.id}`, { replace: true });
    },
  });
  return (
    <OrderForm
      kind={kind}
      title={text.new}
      start={{ partnerId: '', notes: '', lines: [newLine()] }}
      busy={save.isPending}
      onSave={(body) => save.mutate(body)}
      onClose={() => navigate(listPath(`/${kind}`))}
    />
  );
}

export function EditOrder({ kind, order, onClose }: { kind: OrderKind; order: Order; onClose: () => void }) {
  const queryClient = useQueryClient();
  const save = useApiMutation(
    (body: object) => api.put<Order>(`${ORDER_TEXT[kind].endpoint}/${order.id}`, body),
    {
      invalidate: changedBy(kind),
      success: (next) => `${next.number} saved`,
      onSuccess: (next) => {
        queryClient.setQueryData([kind, 'order', order.id], next);
        onClose();
      },
    },
  );
  return (
    <OrderForm
      kind={kind}
      title={order.number}
      partnerName={order.partnerName}
      currency={order.currency}
      start={{ partnerId: order.partnerId, notes: order.notes ?? '', lines: linesFromDoc(order.lines) }}
      busy={save.isPending}
      onSave={(body) => save.mutate(body)}
      onClose={onClose}
    />
  );
}

function OrderForm({
  kind,
  title,
  partnerName,
  currency,
  start,
  busy,
  onSave,
  onClose,
}: {
  kind: OrderKind;
  title: string;
  partnerName?: string;
  currency?: string;
  start: Draft;
  busy: boolean;
  onSave: (body: object) => void;
  onClose: () => void;
}) {
  const text = ORDER_TEXT[kind];
  const session = useSession();
  const partners = usePartners();
  const [draft, setDraft] = useState(start);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.partnerId)
      onSave({ partnerId: draft.partnerId, notes: draft.notes, lines: linesPayload(draft.lines) });
  };
  return (
    <FormPage app={text.app} back={`/${kind}`} backText={text.title} title={title}>
      <form onSubmit={submit} className="space-y-6">
        <PartnerSelect
          label={text.partner}
          className="max-w-md"
          role={text.role}
          empty={`Choose a ${text.role}`}
          value={draft.partnerId}
          name={partnerName}
          onChange={(partnerId) => setDraft({ ...draft, partnerId })}
        />
        {partners.data && !partners.data.items.length && (
          <p className="text-sm text-neutral-700">
            You have no contacts yet.{' '}
            <Link className="font-medium text-brand-800 underline underline-offset-4" to="/contacts">
              Add a {text.role}
            </Link>{' '}
            first.
          </p>
        )}
        <LinesEditor
          lines={draft.lines}
          onChange={(lines) => setDraft({ ...draft, lines })}
          priceField={kind === 'sales' ? 'salePrice' : 'cost'}
          currency={currency ?? session.currency}
        />
        <AreaField
          label={kind === 'sales' ? 'Words for the customer' : 'Words for the vendor'}
          placeholder="Terms, delivery times"
          maxLength={5000}
          value={draft.notes}
          onChange={(notes) => setDraft({ ...draft, notes })}
        />
        <div className="flex justify-end gap-2 border-t border-neutral-100 pt-4">
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Discard
          </Button>
          <Button type="submit" className="h-11" loading={busy} disabled={!draft.partnerId}>
            Save
          </Button>
        </div>
      </form>
    </FormPage>
  );
}
