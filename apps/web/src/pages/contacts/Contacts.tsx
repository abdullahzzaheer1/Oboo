import { useQuery } from '@tanstack/react-query';
import { Archive, Building, Plus, Search, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoader,
  Select,
  Tabs,
  Textarea,
} from '../../components/ui';
import { api } from '../../lib/api';
import { useApiMutation } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import type { Contact, List } from '../../lib/types';

type Filter = 'all' | 'customer' | 'vendor';
type Form = Omit<Contact, 'id' | 'active'>;

const empty: Form = {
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

export function Contacts() {
  const { can } = useSession();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const params = new URLSearchParams({
    limit: '200',
    ...(search ? { search } : {}),
    ...(filter !== 'all' ? { role: filter } : {}),
  });
  const { data, isLoading } = useQuery({
    queryKey: ['contacts', filter, search],
    queryFn: () => api.get<List<Contact>>(`/contacts?${params}`),
  });
  const writable = can('contacts.write');

  const save = useApiMutation(
    ({ id, form }: { id: string | null; form: Form }) =>
      id ? api.patch(`/contacts/${id}`, form) : api.post('/contacts', form),
    { invalidate: [['contacts']], success: 'Contact saved', onSuccess: () => setEditing(null) },
  );
  const archive = useApiMutation((id: string) => api.delete(`/contacts/${id}`), {
    invalidate: [['contacts']],
    success: 'Contact archived',
    onSuccess: () => setEditing(null),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (editing) save.mutate(editing);
  };
  const set = (patch: Partial<Form>) =>
    editing && setEditing({ ...editing, form: { ...editing.form, ...patch } });

  return (
    <>
      <PageHeader
        title="Contacts"
        subtitle="Customers, vendors and the people you work with"
        actions={
          writable && (
            <Button onClick={() => setEditing({ id: null, form: empty })}>
              <Plus className="size-4" /> New contact
            </Button>
          )
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={filter}
            onChange={setFilter}
            items={[
              { value: 'all', label: 'All' },
              { value: 'customer', label: 'Customers' },
              { value: 'vendor', label: 'Vendors' },
            ]}
          />
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
            <Input
              aria-label="Search contacts"
              placeholder="Search name or email"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </PageHeader>

      {isLoading ? (
        <PageLoader />
      ) : (
        <DataTable
          rows={data?.items ?? []}
          onRowClick={(c) =>
            setEditing({
              id: c.id,
              form: {
                ...empty,
                ...Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v ?? ''])),
              } as Form,
            })
          }
          empty={
            <EmptyState
              icon={<Users className="size-5" />}
              title={search ? 'No matches' : 'No contacts yet'}
              text="Add your first customer or vendor to start quoting and buying."
            />
          }
          columns={[
            {
              key: 'name',
              header: 'Name',
              render: (c) => (
                <span className="flex items-center gap-2 font-medium text-neutral-900">
                  {c.kind === 'company' ? (
                    <Building className="size-4 text-neutral-400" />
                  ) : (
                    <Users className="size-4 text-neutral-400" />
                  )}
                  {c.name}
                </span>
              ),
            },
            { key: 'email', header: 'Email', render: (c) => c.email ?? '-' },
            { key: 'phone', header: 'Phone', render: (c) => c.phone ?? '-' },
            {
              key: 'city',
              header: 'City',
              render: (c) => [c.city, c.country].filter(Boolean).join(', ') || '-',
            },
            {
              key: 'tags',
              header: 'Type',
              render: (c) => (
                <span className="flex gap-1">
                  {c.isCustomer && <Badge tone="brand">Customer</Badge>}
                  {c.isVendor && <Badge>Vendor</Badge>}
                </span>
              ),
            },
          ]}
        />
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit contact' : 'New contact'}
        wide
        footer={
          <>
            {editing?.id && writable && (
              <Button
                variant="danger"
                className="mr-auto"
                loading={archive.isPending}
                onClick={() => archive.mutate(editing.id!)}
              >
                <Archive className="size-4" /> Archive
              </Button>
            )}
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            {writable && (
              <Button type="submit" form="contact-form" loading={save.isPending}>
                Save
              </Button>
            )}
          </>
        }
      >
        {editing && (
          <form id="contact-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <fieldset disabled={!writable} className="contents">
              <Field label="Name" className="sm:col-span-2">
                {(id) => (
                  <Input
                    id={id}
                    required
                    autoFocus
                    value={editing.form.name}
                    onChange={(e) => set({ name: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Type">
                {(id) => (
                  <Select
                    id={id}
                    value={editing.form.kind}
                    onChange={(e) => set({ kind: e.target.value as Form['kind'] })}
                  >
                    <option value="company">Company</option>
                    <option value="person">Individual</option>
                  </Select>
                )}
              </Field>
              <Field label="Tax ID">
                {(id) => (
                  <Input
                    id={id}
                    value={editing.form.taxId ?? ''}
                    onChange={(e) => set({ taxId: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Email">
                {(id) => (
                  <Input
                    id={id}
                    type="email"
                    value={editing.form.email ?? ''}
                    onChange={(e) => set({ email: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Phone">
                {(id) => (
                  <Input
                    id={id}
                    value={editing.form.phone ?? ''}
                    onChange={(e) => set({ phone: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Street" className="sm:col-span-2">
                {(id) => (
                  <Input
                    id={id}
                    value={editing.form.street ?? ''}
                    onChange={(e) => set({ street: e.target.value })}
                  />
                )}
              </Field>
              <Field label="City">
                {(id) => (
                  <Input
                    id={id}
                    value={editing.form.city ?? ''}
                    onChange={(e) => set({ city: e.target.value })}
                  />
                )}
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="ZIP">
                  {(id) => (
                    <Input
                      id={id}
                      value={editing.form.zip ?? ''}
                      onChange={(e) => set({ zip: e.target.value })}
                    />
                  )}
                </Field>
                <Field label="Country">
                  {(id) => (
                    <Input
                      id={id}
                      maxLength={2}
                      placeholder="US"
                      value={editing.form.country ?? ''}
                      onChange={(e) => set({ country: e.target.value.toUpperCase() })}
                    />
                  )}
                </Field>
              </div>
              <div className="flex gap-6 sm:col-span-2">
                <Checkbox
                  label="Customer"
                  checked={editing.form.isCustomer}
                  onChange={(v) => set({ isCustomer: v })}
                />
                <Checkbox
                  label="Vendor"
                  checked={editing.form.isVendor}
                  onChange={(v) => set({ isVendor: v })}
                />
              </div>
              <Field label="Notes" className="sm:col-span-2">
                {(id) => (
                  <Textarea
                    id={id}
                    value={editing.form.notes ?? ''}
                    onChange={(e) => set({ notes: e.target.value })}
                  />
                )}
              </Field>
            </fieldset>
          </form>
        )}
      </Modal>
    </>
  );
}
