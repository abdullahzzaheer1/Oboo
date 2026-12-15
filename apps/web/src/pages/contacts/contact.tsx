import type { ReactNode } from 'react';
import { AreaField, SelectField, TextField } from '../../components/screens/form';
import { Badge, Checkbox } from '../../components/ui';
import type { Contact } from '../../lib/types';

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
