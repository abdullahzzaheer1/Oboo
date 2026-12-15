import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { Contact, List } from '../lib/types';
import { SelectField } from './screens/form';

/** Choose a customer or a vendor. Contacts with the other role come after them, because one can be both. */
export function PartnerSelect({
  label,
  hint,
  className,
  value,
  name,
  role,
  empty,
  onChange,
}: {
  label: string;
  hint?: string;
  className?: string;
  value: string;
  /** Name of the saved one. It stays in the list when the contact was archived since. */
  name?: string | null;
  role: 'customer' | 'vendor';
  empty: string;
  onChange: (id: string) => void;
}) {
  const { data } = usePartners();
  const contacts = data?.items ?? [];
  const isFirst = (c: Contact) => (role === 'customer' ? c.isCustomer : c.isVendor);
  const group = (title: string, items: Contact[]) =>
    items.length > 0 && (
      <optgroup label={title}>
        {items.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </optgroup>
    );
  return (
    <SelectField label={label} hint={hint} className={className} value={value} onChange={onChange}>
      <option value="">{empty}</option>
      {value && name && !contacts.some((c) => c.id === value) && <option value={value}>{name}</option>}
      {group(role === 'customer' ? 'Customers' : 'Vendors', contacts.filter(isFirst))}
      {group(
        'Other contacts',
        contacts.filter((c) => !isFirst(c)),
      )}
    </SelectField>
  );
}

export const usePartners = () =>
  useQuery({
    queryKey: ['contacts', 'options'],
    queryFn: () => api.get<List<Contact>>('/contacts?limit=200'),
  });
