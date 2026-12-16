import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { AreaField, SelectField, TextField } from '../../components/screens/form';
import { Badge, Checkbox } from '../../components/ui';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';
import type { Contact, PriceList } from '../../lib/types';

/** The company's price lists, for the pickers on contacts and quotations. */
export function usePriceLists() {
  const { has, can } = useSession();
  return useQuery({
    queryKey: ['sales', 'price-lists'],
    queryFn: () => api.get<{ items: PriceList[] }>('/sales/price-lists'),
    enabled: has('sales') && can('sales.read'),
    staleTime: 60_000,
  });
}

export type ContactForm = {
  [K in Exclude<keyof Contact, 'id' | 'active' | 'next'>]: NonNullable<Contact[K]>;
};

export const newContact: ContactForm = {
  kind: 'company',
  name: '',
  email: '',
  phone: '',
  street: '',
  city: '',
  zip: '',
  country: '',
  taxId: '',
  isCustomer: true,
  isVendor: false,
  priceListId: '',
  notes: '',
};

export const contactForm = (contact: Contact) =>
  Object.fromEntries(
    Object.keys(newContact).map((key) => [key, contact[key as keyof ContactForm] ?? '']),
  ) as unknown as ContactForm;

/** "Customer", "Vendor", or both. */
export const Roles = ({ contact }: { contact: Contact }): ReactNode => (
  <span className="inline-flex gap-1">
    {contact.isCustomer && <Badge tone="brand">Customer</Badge>}
    {contact.isVendor && <Badge tone="info">Vendor</Badge>}
  </span>
);

export const placeOf = (contact: Contact) => [contact.city, contact.country].filter(Boolean).join(', ');

export function ContactFields({
  values,
  set,
  isNew,
}: {
  values: ContactForm;
  set: (patch: Partial<ContactForm>) => void;
  isNew?: boolean;
}) {
  const lists = usePriceLists().data?.items ?? [];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        label="Name"
        className="sm:col-span-2"
        required
        maxLength={160}
        autoFocus={isNew}
        value={values.name}
        onChange={(name) => set({ name })}
      />
      <SelectField
        label="This is"
        value={values.kind}
        onChange={(kind) => set({ kind: kind as Contact['kind'] })}
      >
        <option value="company">A company</option>
        <option value="person">A person</option>
      </SelectField>
      <div>
        <p className="text-sm font-medium text-neutral-700">Role</p>
        <div className="mt-1.5 flex min-h-11 flex-wrap items-center gap-x-6 gap-y-2">
          <Checkbox
            label="Customer"
            checked={values.isCustomer}
            onChange={(isCustomer) => set({ isCustomer })}
          />
          <Checkbox label="Vendor" checked={values.isVendor} onChange={(isVendor) => set({ isVendor })} />
        </div>
      </div>
      <TextField label="Email" type="email" value={values.email} onChange={(email) => set({ email })} />
      <TextField
        label="Phone"
        type="tel"
        maxLength={40}
        value={values.phone}
        onChange={(phone) => set({ phone })}
      />
      <TextField
        label="Street"
        className="sm:col-span-2"
        maxLength={200}
        value={values.street}
        onChange={(street) => set({ street })}
      />
      <TextField label="City" maxLength={100} value={values.city} onChange={(city) => set({ city })} />
      <div className="grid grid-cols-2 gap-4">
        <TextField label="Postcode" maxLength={20} value={values.zip} onChange={(zip) => set({ zip })} />
        <TextField
          label="Country"
          maxLength={2}
          placeholder="US"
          title="Two letters, for example US"
          value={values.country}
          onChange={(country) => set({ country: country.toUpperCase() })}
        />
      </div>
      <TextField label="Tax ID" maxLength={40} value={values.taxId} onChange={(taxId) => set({ taxId })} />
      {values.isCustomer && (lists.length > 0 || values.priceListId) && (
        <SelectField
          label="Prices for this customer"
          value={values.priceListId}
          onChange={(priceListId) => set({ priceListId })}
        >
          <option value="">Normal prices</option>
          {lists.map((list) => (
            <option key={list.id} value={list.id}>
              {list.name}
            </option>
          ))}
        </SelectField>
      )}
      <AreaField
        label="Good to know"
        className="sm:col-span-2"
        maxLength={2000}
        value={values.notes}
        onChange={(notes) => set({ notes })}
      />
    </div>
  );
}
