import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Package, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Band } from '../../components/screens/Band';
import { Due, inkOf } from '../../components/screens/follow';
import { useDraft } from '../../components/screens/form';
import { Failed } from '../../components/screens/RecordPage';
import { MoreToFind } from '../../components/screens/Records';
import { NoMatch, SearchBox, Tools } from '../../components/screens/tools';
import { Button, EmptyState, Modal, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatMoney, formatQty, plural } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { pathOf, useFilters } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { CountedList, Product } from '../../lib/types';
import { KIND_TEXT, newProduct, productBody, ProductFields } from './product';

export function Products() {
  const { can, has, currency } = useSession();
  const writable = can('products.write');
  const [f, setFilters] = useFilters({ find: '' });
  const [adding, setAdding] = useState(false);
  const search = f.find.trim();
  const { data, error, refetch } = useQuery({
    queryKey: ['products', 'list', search],
    queryFn: () =>
      api.get<CountedList<Product, { total: number }>>(
        `/products?${new URLSearchParams({ limit: '200', ...(search && { search }) })}`,
      ),
    placeholderData: keepPreviousData,
  });
  if (!data) return error ? <Failed error={error} retry={refetch} /> : <PageLoader />;
  const { items, counts } = data;
  return (
    <>
      <Band
        app="products"
        title="Products"
        news={
          counts.total
            ? `${plural(counts.total, 'product')} with a price.`
            : 'Everything you sell and buy, with its price.'
        }
        actions={
          writable && (
            <Button className="h-11" onClick={() => setAdding(true)}>
              <Plus className="size-4" aria-hidden />
              New product
            </Button>
          )
        }
      />
      {counts.total === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={<Package className="size-5" />}
            title="No products yet"
            text="Add the goods and services you sell or buy. Orders and invoices take the price from here."
          />
        </div>
      ) : (
        <>
          <Tools>
            <SearchBox value={f.find} onChange={(find) => setFilters({ find })} label="Search name or code" />
          </Tools>
          {items.length ? (
            <ul className="sc-goods">
              {items.map((p) => (
                <li key={p.id}>
                  <Link to={pathOf('product', p.id)}>
                    <span style={{ background: inkOf(p.name) }} aria-hidden>
                      {[...p.name][0].toUpperCase()}
                    </span>
                    <b className="font-medium [overflow-wrap:anywhere]">{p.name}</b>
                    <span className="text-sm text-neutral-600 [overflow-wrap:anywhere]">
                      {p.sku ?? KIND_TEXT[p.type]}
                    </span>
                    <span className="mt-auto flex flex-wrap items-baseline justify-between gap-x-3 pt-1">
                      <b className="text-lg font-semibold tabular-nums">
                        {formatMoney(p.salePrice, currency)}
                      </b>
                      {has('inventory') && p.type === 'storable' && (
                        <span
                          className={
                            Number(p.onHand) > 0
                              ? 'text-sm text-neutral-700'
                              : 'text-sm font-medium text-rose-700'
                          }
                        >
                          {Number(p.onHand) > 0 ? `${formatQty(p.onHand)} on hand` : 'None on hand'}
                        </span>
                      )}
                    </span>
                    {p.next && (
                      <span className="pt-2">
                        <Due follow={p.next} />
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <NoMatch what="product" onClear={() => setFilters({ find: '' })} />
          )}
          <MoreToFind shown={items.length} total={counts.total} filtered={!!search} />
        </>
      )}
      {adding && <NewProduct onClose={() => setAdding(false)} />}
    </>
  );
}

function NewProduct({ onClose }: { onClose: () => void }) {
  const { values, set } = useDraft(newProduct);
  const create = useApiMutation(() => api.post<Product>('/products', productBody(values)), {
    invalidate: [['products'], ['inventory'], ['dashboard']],
    success: (product) => `${product.name} added`,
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
      title="New product"
      footer={
        <>
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="new-product" className="h-11" loading={create.isPending}>
            Add product
          </Button>
        </>
      }
    >
      <form id="new-product" onSubmit={submit}>
        <ProductFields values={values} set={set} isNew />
      </form>
    </Modal>
  );
}
