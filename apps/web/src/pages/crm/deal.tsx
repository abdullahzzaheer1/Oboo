/** What the board, the list and the page of a deal share. */
import { useQuery } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { PartnerSelect } from '../../components/PartnerSelect';
import { AreaField, MoneyField, SelectField, TextField } from '../../components/screens/form';
import { cx } from '../../components/ui';
import { api } from '../../lib/api';
import { useApiMutation } from '../../lib/hooks';
import { useColleagues } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { Lead, List, Stage } from '../../lib/types';

export const CHANGED = [['crm'], ['dashboard'], ['follow-ups']];

export const useStages = () =>
  useQuery({
    queryKey: ['crm', 'stages'],
    queryFn: () => api.get<List<Stage>>('/crm/stages'),
    select: (data) => data.items,
  });

/** Lost deals are a list of their own, because they are not on the board. */
export const useDeals = (which: 'active' | 'lost', enabled = true) =>
  useQuery({
    queryKey: ['crm', 'leads', which],
    queryFn: () => api.get<List<Lead>>(`/crm/leads${which === 'lost' ? '?status=lost' : ''}`),
    select: (data) => data.items,
    enabled,
  });

export const useMoveDeal = (onSuccess?: (deal: Lead) => void) =>
  useApiMutation(
    ({ id, stageId, position }: { id: string; stageId: string; position: number }) =>
      api.post<Lead>(`/crm/leads/${id}/move`, { stageId, position }),
    { invalidate: CHANGED, onSuccess },
  );

export const customerOf = (deal: Lead) => deal.partnerName ?? deal.contactName;

export const Stars = ({ value, onChange }: { value: number; onChange?: (value: number) => void }) => (
  <span className="inline-flex" role={onChange ? 'group' : 'img'} aria-label={`Priority ${value} of 3`}>
    {[1, 2, 3].map((n) => {
      const star = (
        <Star
          className={cx(
            onChange ? 'size-6' : 'size-4',
            n <= value ? 'fill-warning-400 text-warning-400' : 'text-neutral-300',
          )}
          aria-hidden
        />
      );
      return onChange ? (
        <button
          key={n}
          type="button"
          className="p-2.5 first:-ml-2.5"
          aria-label={`Set priority ${n}`}
          aria-pressed={n <= value}
          onClick={() => onChange(value === n ? n - 1 : n)}
        >
          {star}
        </button>
      ) : (
        <span key={n}>{star}</span>
      );
    })}
  </span>
);

// ---------- the form ----------

export interface DealForm {
  title: string;
  partnerId: string;
  contactName: string;
  email: string;
  phone: string;
  expectedRevenue: string;
  probability: string;
  ownerId: string;
  priority: number;
  notes: string;
}

export const newDeal = (ownerId: string): DealForm => ({
  title: '',
  partnerId: '',
  contactName: '',
  email: '',
  phone: '',
  expectedRevenue: '0',
  probability: '10',
  ownerId,
  priority: 0,
  notes: '',
});

export const dealForm = (deal: Lead): DealForm => ({
  title: deal.title,
  partnerId: deal.partnerId ?? '',
  contactName: deal.contactName ?? '',
  email: deal.email ?? '',
  phone: deal.phone ?? '',
  expectedRevenue: deal.expectedRevenue,
  probability: String(deal.probability),
  ownerId: deal.ownerId ?? '',
  priority: deal.priority,
  notes: deal.notes ?? '',
});

/** Only what is in `form` is sent. */
export const dealBody = ({
  partnerId,
  ownerId,
  expectedRevenue,
  probability,
  ...rest
}: Partial<DealForm>) => ({
  ...rest,
  ...(partnerId === undefined ? {} : { partnerId: partnerId || null }),
  ...(ownerId === undefined ? {} : { ownerId: ownerId || null }),
  ...(expectedRevenue === undefined ? {} : { expectedRevenue: Number(expectedRevenue) }),
  ...(probability === undefined ? {} : { probability: Number(probability) }),
});

export function DealFields({
  values,
  set,
  deal,
}: {
  values: DealForm;
  set: (patch: Partial<DealForm>) => void;
  /** The saved deal, or nothing for a new one. */
  deal?: Lead;
}) {
  const { me, currency } = useSession();
  const { data: people = me ? [me.user] : [] } = useColleagues();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        label="Deal"
        className="sm:col-span-2"
        required
        maxLength={200}
        autoFocus={!deal}
        placeholder="For example 200 bags for Riverside Café"
        value={values.title}
        onChange={(title) => set({ title })}
      />
      <PartnerSelect
        label="Customer"
        hint="Not in your contacts yet? Leave it open. The customer is added when you make a quotation."
        role="customer"
        empty="Someone new"
        value={values.partnerId}
        name={deal?.partnerName}
        onChange={(partnerId) => set({ partnerId })}
      />
      <TextField
        label="Contact name"
        maxLength={160}
        value={values.contactName}
        onChange={(contactName) => set({ contactName })}
      />
      <TextField label="Email" type="email" value={values.email} onChange={(email) => set({ email })} />
      <TextField
        label="Phone"
        type="tel"
        maxLength={40}
        value={values.phone}
        onChange={(phone) => set({ phone })}
      />
      <MoneyField
        label={`Expected value (${currency})`}
        value={values.expectedRevenue}
        onChange={(expectedRevenue) => set({ expectedRevenue })}
      />
      <TextField
        label="Chance of winning (%)"
        type="number"
        min="0"
        max="100"
        step="1"
        required
        value={values.probability}
        onChange={(probability) => set({ probability })}
      />
      <SelectField label="Who" value={values.ownerId} onChange={(ownerId) => set({ ownerId })}>
        {deal && <option value="">Nobody</option>}
        {people.map((person) => (
          <option key={person.id} value={person.id}>
            {person.name}
          </option>
        ))}
        {deal?.ownerId && !people.some((p) => p.id === deal.ownerId) && (
          <option value={deal.ownerId}>{deal.ownerName ?? 'Someone who left'}</option>
        )}
      </SelectField>
      <div>
        <p className="text-sm font-medium text-neutral-700">Priority</p>
        <Stars value={values.priority} onChange={(priority) => set({ priority })} />
      </div>
      <AreaField
        label="About this deal"
        className="sm:col-span-2"
        maxLength={5000}
        value={values.notes}
        onChange={(notes) => set({ notes })}
      />
    </div>
  );
}
