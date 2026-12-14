import { useQuery } from '@tanstack/react-query';
import { Archive, Package, Plus, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  PageLoader,
  Select,
} from '../../components/ui';
import { api } from '../../lib/api';
import { formatMoney, formatQty } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import type { List, Product } from '../../lib/types';

interface Form {
  name: string;
  sku: string;
  type: Product['type'];
  salePrice: string;
  cost: string;
  taxRate: string;
  uom: string;
  lowStockLevel: string;
}

const empty: Form = {
  name: '',
  sku: '',
  type: 'storable',
  salePrice: '0',
  cost: '0',
  taxRate: '0',
  uom: 'Units',
  lowStockLevel: '',
};
const TYPE_LABELS: Record<Product['type'], string> = {
  storable: 'Stocked',
  consumable: 'Consumable',
  service: 'Service',
};

export function Products() {
  const { can, has, currency } = useSession();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ['products', search],
    queryFn: () =>
      api.get<List<Product>>(`/products?limit=200${search ? `&search=${encodeURIComponent(search)}` : ''}`),
  });
  const writable = can('products.write');
  const payload = (f: Form) => ({
    ...f,
    salePrice: Number(f.salePrice),
    cost: Number(f.cost),
    taxRate: Number(f.taxRate),
    lowStockLevel: f.lowStockLevel === '' ? null : Number(f.lowStockLevel),
  });

  const save = useApiMutation(
    ({ id, form }: { id: string | null; form: Form }) =>
      id ? api.patch(`/products/${id}`, payload(form)) : api.post('/products', payload(form)),
    { invalidate: [['products']], success: 'Product saved', onSuccess: () => setEditing(null) },
  );
  const archive = useApiMutation((id: string) => api.delete(`/products/${id}`), {
    invalidate: [['products']],
    success: 'Product archived',
    onSuccess: () => setEditing(null),
  });
  const set = (patch: Partial<Form>) =>
    editing && setEditing({ ...editing, form: { ...editing.form, ...patch } });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (editing) save.mutate(editing);
  };

  return (
    <>
      <PageHeader
        title="Products"
        subtitle="What you sell and buy"
        actions={
          writable && (
            <Button onClick={() => setEditing({ id: null, form: empty })}>
              <Plus className="size-4" /> New product
            </Button>
          )
        }
      >
        <div className="relative max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
          <Input
            aria-label="Search products"
            placeholder="Search name or SKU"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </PageHeader>

      {isLoading ? (
        <PageLoader />
      ) : (
        <DataTable
          rows={data?.items ?? []}
          onRowClick={(p) =>
            setEditing({
              id: p.id,
              form: {
                name: p.name,
                sku: p.sku ?? '',
                type: p.type,
                salePrice: p.salePrice,
                cost: p.cost,
                taxRate: String(Number(p.taxRate)),
                uom: p.uom,
                lowStockLevel: p.lowStockLevel === null ? '' : String(Number(p.lowStockLevel)),
              },
            })
          }
          empty={
            <EmptyState
              icon={<Package className="size-5" />}
              title={search ? 'No matches' : 'No products yet'}
              text="Add the goods and services you sell or buy."
            />
          }
          columns={[
            {
              key: 'name',
              header: 'Product',
              render: (p) => <span className="font-medium text-neutral-900">{p.name}</span>,
            },
            {
              key: 'sku',
              header: 'SKU',
              render: (p) => <span className="font-mono text-xs">{p.sku ?? '-'}</span>,
            },
            {
              key: 'type',
              header: 'Type',
              render: (p) => (
                <Badge tone={p.type === 'storable' ? 'brand' : 'neutral'}>{TYPE_LABELS[p.type]}</Badge>
              ),
            },
            {
              key: 'price',
              header: 'Sale price',
              align: 'right',
              render: (p) => formatMoney(p.salePrice, currency),
            },
            { key: 'cost', header: 'Cost', align: 'right', render: (p) => formatMoney(p.cost, currency) },
            ...(has('inventory')
              ? [
                  {
                    key: 'onHand',
                    header: 'On hand',
                    align: 'right' as const,
                    render: (p: Product) => (p.type === 'storable' ? `${formatQty(p.onHand)} ${p.uom}` : '-'),
                  },
                ]
              : []),
          ]}
        />
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit product' : 'New product'}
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
              <Button type="submit" form="product-form" loading={save.isPending}>
                Save
              </Button>
            )}
          </>
        }
      >
        {editing && (
          <form id="product-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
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
              <Field label="SKU / internal reference">
                {(id) => (
                  <Input id={id} value={editing.form.sku} onChange={(e) => set({ sku: e.target.value })} />
                )}
              </Field>
              <Field
                label="Type"
                hint={editing.form.type === 'storable' ? 'Inventory tracks quantities on hand' : undefined}
              >
                {(id) => (
                  <Select
                    id={id}
                    value={editing.form.type}
                    onChange={(e) => set({ type: e.target.value as Product['type'] })}
                  >
                    <option value="storable">Stocked product</option>
                    <option value="consumable">Consumable</option>
                    <option value="service">Service</option>
                  </Select>
                )}
              </Field>
              <Field label={`Sale price (${currency})`}>
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    min="0"
                    step="0.01"
                    value={editing.form.salePrice}
                    onChange={(e) => set({ salePrice: e.target.value })}
                  />
                )}
              </Field>
              <Field label={`Cost (${currency})`}>
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    min="0"
                    step="0.01"
                    value={editing.form.cost}
                    onChange={(e) => set({ cost: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Tax rate (%)">
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={editing.form.taxRate}
                    onChange={(e) => set({ taxRate: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Unit of measure">
                {(id) => (
                  <Input
                    id={id}
                    required
                    value={editing.form.uom}
                    onChange={(e) => set({ uom: e.target.value })}
                  />
                )}
              </Field>
              {has('inventory') && editing.form.type === 'storable' && (
                <Field
                  label="Low stock level"
                  hint="Your home screen warns you when this many are left. Leave it empty to be warned only when it runs out."
                  className="sm:col-span-2"
                >
                  {(id) => (
                    <Input
                      id={id}
                      type="number"
                      min="0"
                      step="any"
                      placeholder="For example 10"
                      value={editing.form.lowStockLevel}
                      onChange={(e) => set({ lowStockLevel: e.target.value })}
                    />
                  )}
                </Field>
              )}
            </fieldset>
          </form>
        )}
      </Modal>
    </>
  );
}
