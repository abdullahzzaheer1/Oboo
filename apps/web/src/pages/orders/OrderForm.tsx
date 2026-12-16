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
import { AreaField, SelectField } from '../../components/screens/form';
import { FormPage } from '../../components/screens/RecordPage';
import { Button } from '../../components/ui';
import { api } from '../../lib/api';
import { useApiMutation } from '../../lib/hooks';
import { listPath } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { Order, OrderKind } from '../../lib/types';
import { usePriceLists } from '../contacts/contact';
import { changedBy, ORDER_TEXT } from './text';

interface Draft {
  partnerId: string;
  /** Sales: the price list, '' for normal prices. */
  priceListId: string;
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
      start={{ partnerId: '', priceListId: '', notes: '', lines: [newLine()] }}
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
      keptList={
        order.priceListId ? { id: order.priceListId, name: order.priceListName ?? 'Old prices' } : null
      }
      start={{
        partnerId: order.partnerId,
        priceListId: order.priceListId ?? '',
        notes: order.notes ?? '',
        lines: linesFromDoc(order.lines),
      }}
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
  keptList,
  start,
  busy,
  onSave,
  onClose,
}: {
  kind: OrderKind;
  title: string;
  partnerName?: string;
  currency?: string;
  /** The price list a saved quotation already uses, even if it was removed since. */
  keptList?: { id: string; name: string } | null;
  start: Draft;
  busy: boolean;
  onSave: (body: object) => void;
  onClose: () => void;
}) {
  const text = ORDER_TEXT[kind];
  const session = useSession();
  const partners = usePartners();
  const [draft, setDraft] = useState(start);
  const sales = kind === 'sales';
  const lists = usePriceLists().data?.items ?? [];
  const list = lists.find((l) => l.id === draft.priceListId) ?? null;
  const choosePartner = (partnerId: string) => {
    const own = partners.data?.items.find((p) => p.id === partnerId)?.priceListId;
    // Each customer brings their own prices, or the normal ones.
    setDraft({
      ...draft,
      partnerId,
      priceListId: sales && own && lists.some((l) => l.id === own) ? own : '',
    });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.partnerId)
      onSave({
        partnerId: draft.partnerId,
        ...(sales && { priceListId: draft.priceListId || null }),
        notes: draft.notes,
        lines: linesPayload(draft.lines),
      });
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
          onChange={choosePartner}
        />
        {sales && (lists.length > 0 || keptList) && (
          <SelectField
            label="Prices"
            className="max-w-md"
            hint="Prices of products you pick come from this list."
            value={draft.priceListId}
            onChange={(priceListId) => setDraft({ ...draft, priceListId })}
          >
            <option value="">Normal prices</option>
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
                {Number(l.discount) > 0 ? ` (${Number(l.discount)}% off)` : ''}
              </option>
            ))}
            {keptList && !lists.some((l) => l.id === keptList.id) && (
              <option value={keptList.id}>{keptList.name}</option>
            )}
          </SelectField>
        )}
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
          priceField={sales ? 'salePrice' : 'cost'}
          currency={currency ?? session.currency}
          priceList={list}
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
