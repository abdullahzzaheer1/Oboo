/** What the board, the list, the page of a deal and the setup page share. */
import { isBuiltinField, type CrmField } from '@oboo/shared';
import { useQuery } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { PartnerSelect } from '../../components/PartnerSelect';
import { AreaField, MoneyField, SelectField, TextField } from '../../components/screens/form';
import { cx } from '../../components/ui';
import { api } from '../../lib/api';
import { localToday, roundMoney, shortDate } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useColleagues } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { CrmSetup, Lead, List, Stage } from '../../lib/types';

export const CHANGED = [['crm'], ['dashboard'], ['follow-ups']];

export const useStages = (enabled = true) =>
  useQuery({
    queryKey: ['crm', 'stages'],
    queryFn: () => api.get<List<Stage>>('/crm/stages'),
    select: (data) => data.items,
    enabled,
  });

/** The company's own CRM: fields, tags, sources, lost reasons, and the stages with their deal counts. */
export const useSetup = (enabled = true) =>
  useQuery({ queryKey: ['crm', 'setup'], queryFn: () => api.get<CrmSetup>('/crm/setup'), enabled });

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

export const customerOf = (deal: Pick<Lead, 'partnerName' | 'contactName'>) =>
  deal.partnerName ?? deal.contactName;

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

/** The fields that are on the form now, in their order. */
export const formFields = (setup: Pick<CrmSetup, 'fields'>) => setup.fields.filter((f) => f.active);

// ---------- showing values ----------

type CardDeal = Pick<
  Lead,
  | 'closingDate'
  | 'source'
  | 'tags'
  | 'probability'
  | 'priority'
  | 'contactName'
  | 'phone'
  | 'email'
  | 'custom'
> & { status?: Lead['status'] };

/** A value of a field as words, or null when it is empty. */
export function showValue(field: CrmField, deal: CardDeal, currency: string): string | null {
  const v = isBuiltinField(field.key) ? deal[field.key as keyof CardDeal] : deal.custom[field.key];
  if (v === null || v === undefined || v === '') return null;
  if (Array.isArray(v)) return v.length ? v.join(', ') : null;
  switch (field.kind) {
    case 'date':
      return shortDate(String(v));
    case 'money':
      return roundMoney(Number(v), currency);
    case 'number':
      return new Intl.NumberFormat().format(Number(v));
    case 'yesno':
      return v ? 'Yes' : 'No';
    case 'percent':
      return `${String(v)}%`;
    default:
      return String(v);
  }
}

export const TagList = ({ tags }: { tags: string[] }) =>
  tags.length > 0 && (
    <span className="sc-tags">
      {tags.map((tag) => (
        <span key={tag}>{tag}</span>
      ))}
    </span>
  );

/** The fields a company put on its cards (up to four). */
export function CardFields({ deal, fields }: { deal: CardDeal; fields: CrmField[] }) {
  const { currency } = useSession();
  const shown = fields.filter((f) => f.active && f.onCard);
  if (!shown.length) return null;
  return (
    <div className="sc-card-fields">
      {shown.map((f) => {
        if (f.key === 'tags') return <TagList key={f.key} tags={deal.tags} />;
        if (f.key === 'priority')
          return (
            <p key={f.key}>
              <span>{f.label}</span>
              <Stars value={deal.priority} />
            </p>
          );
        const value = showValue(f, deal, currency);
        if (value === null) return null;
        const late = f.key === 'closingDate' && deal.status === 'open' && deal.closingDate! < localToday();
        return (
          <p key={f.key}>
            <span>{f.key === 'closingDate' ? 'Closing' : f.label}</span>
            <b className={cx(late && 'text-rose-700')}>{value}</b>
          </p>
        );
      })}
    </div>
  );
}

// ---------- the form ----------

/** A value of the company's own field is typed as text and saved by its kind. Yes or no is 'yes' or 'no'. */
type Own = `c:${string}`;

export type DealForm = {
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
  closingDate: string;
  source: string;
  /** One tag a line, in the order of the company's list. */
  tags: string;
} & { [key: Own]: string };

export const newDeal = (ownerId: string, partnerId = ''): DealForm => ({
  title: '',
  partnerId,
  contactName: '',
  email: '',
  phone: '',
  expectedRevenue: '0',
  probability: '10',
  ownerId,
  priority: 0,
  notes: '',
  closingDate: '',
  source: '',
  tags: '',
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
  closingDate: deal.closingDate ?? '',
  source: deal.source ?? '',
  tags: deal.tags.join('\n'),
  ...Object.fromEntries(
    Object.entries(deal.custom).map(([key, v]) => [
      `c:${key}`,
      typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v),
    ]),
  ),
});

/** Only what is in `form` is sent. Empty means "no value". */
export function dealBody(form: Partial<DealForm>, setup: Pick<CrmSetup, 'fields'>) {
  const { partnerId, ownerId, expectedRevenue, probability, closingDate, source, tags, ...rest } = form;
  const body: Record<string, unknown> = {};
  const custom: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(rest)) {
    if (!key.startsWith('c:')) {
      body[key] = value;
      continue;
    }
    const field = setup.fields.find((f) => f.key === key.slice(2));
    const text = String(value ?? '').trim();
    custom[key.slice(2)] = !text
      ? null
      : field?.kind === 'yesno'
        ? text === 'yes'
        : field?.kind === 'number' || field?.kind === 'money'
          ? Number(text)
          : text;
  }
  return {
    ...body,
    ...(partnerId === undefined ? {} : { partnerId: partnerId || null }),
    ...(ownerId === undefined ? {} : { ownerId: ownerId || null }),
    ...(expectedRevenue === undefined ? {} : { expectedRevenue: Number(expectedRevenue) }),
    ...(probability === undefined ? {} : { probability: Number(probability) }),
    ...(closingDate === undefined ? {} : { closingDate: closingDate || null }),
    ...(source === undefined ? {} : { source: source || null }),
    ...(tags === undefined ? {} : { tags: tags.split('\n').filter(Boolean) }),
    ...(Object.keys(custom).length ? { custom } : {}),
  };
}

/** Tags are picked from the company's list. A tag taken off the list stays on the deals that have it. */
function TagPicker({
  label,
  list,
  value,
  onChange,
}: {
  label: string;
  list: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const on = value.split('\n').filter(Boolean);
  const all = [...list, ...on.filter((t) => !list.includes(t))];
  const toggle = (tag: string) =>
    onChange(all.filter((t) => (t === tag ? !on.includes(t) : on.includes(t))).join('\n'));
  return (
    <fieldset className="sm:col-span-2">
      <legend className="text-sm font-medium text-neutral-700">{label}</legend>
      {all.length ? (
        <div className="mt-1.5 flex flex-wrap gap-2">
          {all.map((tag) => (
            <button
              key={tag}
              type="button"
              className="sc-chip"
              aria-pressed={on.includes(tag)}
              onClick={() => toggle(tag)}
            >
              {tag}
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-1 text-sm text-neutral-600">No tags yet. The owner can add them in Set up.</p>
      )}
    </fieldset>
  );
}

const mark = (f: CrmField) => (f.required ? `${f.label} (must fill)` : f.label);

/** One field of the company's form. */
function OwnField({
  field,
  values,
  set,
  setup,
  fresh,
}: {
  field: CrmField;
  values: DealForm;
  set: (patch: Partial<DealForm>) => void;
  setup: CrmSetup;
  /** A new deal. Must fill only stops a new deal: a field made later does not lock the old ones. */
  fresh: boolean;
}) {
  const { currency } = useSession();
  const label = mark(field);
  const required = field.required && fresh;
  const text = (key: keyof DealForm, more: Record<string, string | number> = {}) => (
    <TextField
      key={field.key}
      label={label}
      required={required}
      value={String(values[key] ?? '')}
      onChange={(v) => set({ [key]: v })}
      {...more}
    />
  );
  switch (field.key) {
    case 'contactName':
      return text('contactName', { maxLength: 160 });
    case 'phone':
      return text('phone', { type: 'tel', maxLength: 40 });
    case 'email':
      return text('email', { type: 'email' });
    case 'closingDate':
      return text('closingDate', { type: 'date' });
    case 'probability':
      return text('probability', { type: 'number', min: '0', max: '100', step: '1' });
    case 'priority':
      return (
        <div key={field.key}>
          <p className="text-sm font-medium text-neutral-700">{field.label}</p>
          <Stars value={values.priority} onChange={(priority) => set({ priority })} />
        </div>
      );
    case 'source': {
      const list =
        values.source && !setup.sources.includes(values.source)
          ? [...setup.sources, values.source]
          : setup.sources;
      return (
        <SelectField
          key={field.key}
          label={label}
          required={required}
          value={values.source}
          onChange={(source) => set({ source })}
        >
          <option value="">Not set</option>
          {list.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </SelectField>
      );
    }
    case 'tags':
      return (
        <TagPicker
          key={field.key}
          label={label}
          list={setup.tags}
          value={values.tags}
          onChange={(tags) => set({ tags })}
        />
      );
  }
  const key: Own = `c:${field.key}`;
  const value = values[key] ?? '';
  const put = (v: string) => set({ [key]: v } as Partial<DealForm>);
  switch (field.kind) {
    case 'number':
      return text(key, { type: 'number', step: 'any' });
    case 'money':
      return (
        <TextField
          key={field.key}
          label={`${label} (${currency})`}
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          required={required}
          value={value}
          onChange={put}
        />
      );
    case 'date':
      return text(key, { type: 'date' });
    case 'list':
    case 'yesno': {
      const choices =
        field.kind === 'yesno'
          ? [
              ['yes', 'Yes'],
              ['no', 'No'],
            ]
          : field.options.map((o) => [o, o]);
      if (value && !choices.some(([v]) => v === value)) choices.push([value, value]);
      return (
        <SelectField key={field.key} label={label} required={required} value={value} onChange={put}>
          <option value="">{required ? 'Pick one' : 'Not set'}</option>
          {choices.map(([v, text]) => (
            <option key={v} value={v}>
              {text}
            </option>
          ))}
        </SelectField>
      );
    }
    default:
      return text(key, { maxLength: 500 });
  }
}

export function DealFields({
  values,
  set,
  deal,
  setup,
}: {
  values: DealForm;
  set: (patch: Partial<DealForm>) => void;
  /** The saved deal, or nothing for a new one. */
  deal?: Lead;
  setup: CrmSetup;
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
        hint="Not in your contacts yet? Leave it open and type a contact name. The customer is added when you make a quotation."
        role="customer"
        empty="Someone new"
        value={values.partnerId}
        name={deal?.partnerName}
        onChange={(partnerId) => set({ partnerId })}
      />
      <MoneyField
        label={`Expected value (${currency})`}
        value={values.expectedRevenue}
        onChange={(expectedRevenue) => set({ expectedRevenue })}
      />
      {formFields(setup).map((field) => (
        <OwnField key={field.key} field={field} values={values} set={set} setup={setup} fresh={!deal} />
      ))}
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
