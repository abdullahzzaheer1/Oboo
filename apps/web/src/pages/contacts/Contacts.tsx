import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Band } from '../../components/screens/Band';
import { Due, inkOf } from '../../components/screens/follow';
import { useDraft } from '../../components/screens/form';
import { Failed } from '../../components/screens/RecordPage';
import { MoreToFind, Records, RowTitle, type Col } from '../../components/screens/Records';
import { NoMatch, Pills, SearchBox, Tools } from '../../components/screens/tools';
import { Button, EmptyState, Modal, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { plural } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { pathOf, useFilters } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { Contact, CountedList } from '../../lib/types';
import { ContactFields, newContact, placeOf, Roles } from './contact';

const COLS: Col<Contact>[] = [
  {
    key: 'name',
    head: 'Name',
    on: 'title',
    cell: (c) => (
      <span className="flex items-center gap-3">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-xl font-semibold text-white"
          style={{ background: inkOf(c.name) }}
          aria-hidden
        >
          {[...c.name][0].toUpperCase()}
        </span>
        <span className="min-w-0">
          <RowTitle small={placeOf(c)}>{c.name}</RowTitle>
        </span>
      </span>
    ),
  },
  { key: 'email', head: 'Email', on: 'hide', cell: (c) => c.email },
  {
    key: 'phone',
    head: 'Phone',
    cell: (c) =>
      c.phone && (
        <a href={`tel:${c.phone.replace(/[^\d+*#]/g, '')}`} className="text-neutral-700 hover:underline">
          {c.phone}
        </a>
      ),
  },
  { key: 'next', head: 'Follow-up', cell: (c) => c.next && <Due follow={c.next} /> },
  { key: 'role', head: 'Type', on: 'side', cell: (c) => <Roles contact={c} /> },
];

export function Contacts() {
  const { can } = useSession();
  const writable = can('contacts.write');
  const [f, setFilters] = useFilters({ find: '', role: 'all' });
  const [adding, setAdding] = useState(false);
  const search = f.find.trim();
  const query = new URLSearchParams({
    limit: '200',
    ...(search && { search }),
    ...(f.role !== 'all' && { role: f.role }),
  });
  const { data, error, refetch } = useQuery({
    queryKey: ['contacts', 'list', f.role, search],
    queryFn: () =>
      api.get<CountedList<Contact, { customers: number; vendors: number; total: number }>>(
        `/contacts?${query}`,
      ),
    placeholderData: keepPreviousData,
  });
  if (!data) return error ? <Failed error={error} retry={refetch} /> : <PageLoader />;
  const { items, counts } = data;
  const add = writable && (
    <Button className="h-11" onClick={() => setAdding(true)}>
      <Plus className="size-4" aria-hidden />
      New contact
    </Button>
  );
  return (
    <>
      <Band
        app="contacts"
        title="Contacts"
        news={
          counts.total
            ? `${plural(counts.customers, 'customer')} and ${plural(counts.vendors, 'vendor')}.`
            : 'Everyone you sell to and buy from.'
        }
        actions={add}
      />
      {counts.total === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={<Users className="size-5" />}
            title="No contacts yet"
            text="Add your first customer or vendor. After that you can make quotations and orders for them."
          />
        </div>
      ) : (
        <>
          <Tools>
            <Pills
              value={f.role}
              onChange={(role) => setFilters({ role })}
              items={[
                { value: 'all', label: 'All', count: counts.total },
                { value: 'customer', label: 'Customers', count: counts.customers },
                { value: 'vendor', label: 'Vendors', count: counts.vendors },
              ]}
            />
            <SearchBox
              value={f.find}
              onChange={(find) => setFilters({ find })}
              label="Search name, email, phone or city"
            />
          </Tools>
          {items.length ? (
            <Records rows={items} cols={COLS} to={(c) => pathOf('contact', c.id)} />
          ) : (
            <NoMatch what="contact" onClear={() => setFilters({ find: '', role: 'all' })} />
          )}
          <MoreToFind shown={items.length} total={counts.total} filtered={!!search || f.role !== 'all'} />
        </>
      )}
      {adding && <NewContact role={f.role} onClose={() => setAdding(false)} />}
    </>
  );
}

function NewContact({ role, onClose }: { role: string; onClose: () => void }) {
  // In the list of vendors you most likely add a vendor.
  const { values, set } = useDraft({
    ...newContact,
    isCustomer: role !== 'vendor',
    isVendor: role === 'vendor',
  });
  const create = useApiMutation(() => api.post<Contact>('/contacts', values), {
    invalidate: [['contacts']],
    success: (contact) => `${contact.name} added`,
    onSuccess: onClose,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(undefined);
  };
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="New contact"
      footer={
        <>
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="new-contact" className="h-11" loading={create.isPending}>
            Add contact
          </Button>
        </>
      }
    >
      <form id="new-contact" onSubmit={submit}>
        <ContactFields values={values} set={set} isNew />
      </form>
    </Modal>
  );
}
