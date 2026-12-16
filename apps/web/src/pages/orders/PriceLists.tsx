/** Price lists: special prices for some customers. Owners and admins change them; everyone sees them. */
import { priceListSchema } from '@oboo/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Plus, Trash } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Band } from '../../components/screens/Band';
import { Failed } from '../../components/screens/RecordPage';
import { Button, Card, Input, PageLoader, Select } from '../../components/ui';
import { api } from '../../lib/api';
import { formatMoney, formatQty } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import type { List, PriceList, Product } from '../../lib/types';
import { usePriceLists } from '../contacts/contact';

const CHANGED = [['sales'], ['contacts']];
const TAG_COLOURS = ['#f26a1b', '#0e9f8e', '#7c4dcc', '#e0457b', '#d99a00'];

interface DraftItem {
  key: string;
  productId: string;
  minQuantity: string;
  price: string;
}
interface Draft {
  name: string;
  discount: string;
  items: DraftItem[];
}

let counter = 0;
const newItem = (): DraftItem => ({ key: `i${++counter}`, productId: '', minQuantity: '1', price: '' });
const draftOf = (list: PriceList): Draft => ({
  name: list.name,
  discount: String(Number(list.discount)),
  items: list.items.map((i) => ({
    key: i.id,
    productId: i.productId,
    minQuantity: String(Number(i.minQuantity)),
    price: i.price,
  })),
});

/** A drawn price tag, in the list's own colour. */
function Tag({ colour }: { colour: string }) {
  return (
    <svg viewBox="0 0 48 48" className="size-11 shrink-0" aria-hidden>
      <path
        d="M6 22 L22 6 H40 a2 2 0 0 1 2 2 V26 L26 42 a3 3 0 0 1-4 0 L6 26 a3 3 0 0 1 0-4z"
        fill={colour}
      />
      <circle cx="33" cy="15" r="4" fill="#fff" />
      <path d="M17 27 l8-8 M20 31 l9-9" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".8" />
    </svg>
  );
}

export function PriceLists() {
  const { can, currency } = useSession();
  const lists = usePriceLists();
  const products = useQuery({
    queryKey: ['products', 'all'],
    queryFn: () => api.get<List<Product>>('/products?limit=200'),
  });
  const [adding, setAdding] = useState(false);
  const editable = can('sales.setup');
  if (!lists.data || !products.data)
    return lists.error ? (
      <Failed back="/sales" backText="Sales" error={lists.error} retry={lists.refetch} />
    ) : (
      <PageLoader />
    );
  const items = lists.data.items;
  return (
    <>
      <Link
        to="/sales"
        className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-neutral-700 hover:text-brand-800"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Sales
      </Link>
      <Band
        app="sales"
        title="Price lists"
        news="Special prices for some customers: a percentage off everything, and fixed prices for chosen products. Give a customer a list on their contact, and their quotations use it."
        actions={
          editable &&
          !adding && (
            <Button className="h-11" onClick={() => setAdding(true)}>
              <Plus className="size-4" aria-hidden />
              New price list
            </Button>
          )
        }
      />
      <div className="mt-5 space-y-4">
        {adding && (
          <ListCard
            colour={TAG_COLOURS[items.length % TAG_COLOURS.length]}
            start={{ name: '', discount: '0', items: [] }}
            products={products.data.items}
            currency={currency}
            editable
            onDone={() => setAdding(false)}
          />
        )}
        {items.map((list, i) => (
          <ListCard
            key={list.id}
            list={list}
            colour={TAG_COLOURS[i % TAG_COLOURS.length]}
            start={draftOf(list)}
            products={products.data.items}
            currency={currency}
            editable={editable}
          />
        ))}
        {!items.length && !adding && (
          <Card className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <Tag colour="#f26a1b" />
            <p className="font-semibold text-neutral-900">No price lists yet</p>
            <p className="max-w-md text-sm text-neutral-600">
              Make one for wholesale buyers, a festival sale or your best customers.
              {!editable && ' The owner or an admin can make them.'}
            </p>
          </Card>
        )}
      </div>
    </>
  );
}

function ListCard({
  list,
  colour,
  start,
  products,
  currency,
  editable,
  onDone,
}: {
  list?: PriceList;
  colour: string;
  start: Draft;
  products: Product[];
  currency: string;
  editable: boolean;
  onDone?: () => void;
}) {
  const [draft, setDraft] = useState(start);
  const [problem, setProblem] = useState('');
  const dirty = JSON.stringify(draft) !== JSON.stringify(start);
  const body = () => ({
    name: draft.name,
    discount: Number(draft.discount) || 0,
    items: draft.items
      .filter((i) => i.productId)
      .map((i) => ({
        productId: i.productId,
        minQuantity: Number(i.minQuantity) || 1,
        price: Number(i.price) || 0,
      })),
  });
  const save = useApiMutation(
    () =>
      list
        ? api.put<PriceList>(`/sales/price-lists/${list.id}`, body())
        : api.post<PriceList>('/sales/price-lists', body()),
    {
      invalidate: CHANGED,
      success: (saved) => `${saved.name} saved`,
      onSuccess: (saved) => {
        setDraft(draftOf(saved));
        onDone?.();
      },
    },
  );
  const remove = useApiMutation(() => api.delete(`/sales/price-lists/${list!.id}`), {
    invalidate: CHANGED,
    success: `${start.name} removed`,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const checked = priceListSchema.safeParse(body());
    if (!checked.success) return setProblem(checked.error.issues[0]?.message ?? 'Check the list');
    setProblem('');
    save.mutate(undefined);
  };
  const setItem = (key: string, patch: Partial<DraftItem>) =>
    setDraft({ ...draft, items: draft.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) });
  const productName = (id: string) => products.find((p) => p.id === id)?.name ?? 'A product';

  if (!editable)
    return (
      <Card className="overflow-hidden">
        <div
          className="flex items-center gap-3 border-b border-neutral-100 px-5 py-4"
          style={{ borderLeft: `6px solid ${colour}` }}
        >
          <Tag colour={colour} />
          <div>
            <h2 className="font-semibold text-neutral-900">{start.name}</h2>
            <p className="text-sm text-neutral-600">
              {Number(start.discount) > 0
                ? `${formatQty(start.discount)}% off everything else`
                : 'Normal prices for everything else'}
            </p>
          </div>
        </div>
        {list && list.items.length > 0 && (
          <ul className="divide-y divide-neutral-100 px-5">
            {list.items.map((i) => (
              <li key={i.id} className="flex justify-between gap-4 py-3 text-sm">
                <span>
                  <b className="font-medium text-neutral-900">{i.productName}</b>
                  {Number(i.minQuantity) > 1 && (
                    <span className="text-neutral-600"> from {formatQty(i.minQuantity)}</span>
                  )}
                </span>
                <span className="tabular-nums">{formatMoney(i.price, currency)} each</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    );

  return (
    <Card className="overflow-hidden">
      <form onSubmit={submit} style={{ borderLeft: `6px solid ${colour}` }}>
        <div className="flex flex-wrap items-end gap-4 border-b border-neutral-100 px-5 py-4">
          <Tag colour={colour} />
          <label className="min-w-0 flex-1 basis-56">
            <span className="text-sm font-medium text-neutral-700">Name</span>
            <Input
              className="mt-1 h-11"
              required
              maxLength={80}
              placeholder="Wholesale"
              autoFocus={!list}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </label>
          <label className="w-40">
            <span className="text-sm font-medium text-neutral-700">% off everything</span>
            <Input
              className="mt-1 h-11 text-right"
              type="number"
              min="0"
              max="100"
              step="any"
              value={draft.discount}
              onChange={(e) => setDraft({ ...draft, discount: e.target.value })}
            />
          </label>
        </div>
        <div className="px-5 py-4">
          <p className="text-sm font-medium text-neutral-800">Fixed prices</p>
          <p className="text-sm text-neutral-600">
            A fixed price wins over the percentage. Add the same product again for a lower price from more
            pieces.
          </p>
          {draft.items.length > 0 && (
            <div
              aria-hidden
              className="mt-3 hidden gap-2 text-xs font-medium text-neutral-600 sm:grid sm:grid-cols-[minmax(0,1fr)_7rem_9rem_2.5rem]"
            >
              <span>Product</span>
              <span className="text-right">From pieces</span>
              <span className="text-right">Price each</span>
            </div>
          )}
          {draft.items.length > 0 && (
            <ul className="mt-1.5 space-y-2">
              {draft.items.map((item) => (
                <li
                  key={item.key}
                  className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_9rem_auto] sm:items-center"
                >
                  <Select
                    aria-label="Product"
                    className="col-span-2 h-11 sm:col-span-1"
                    value={item.productId}
                    onChange={(e) => setItem(item.key, { productId: e.target.value })}
                  >
                    <option value="">Choose a product</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatMoney(p.salePrice, currency)})
                      </option>
                    ))}
                  </Select>
                  <div className="grid grid-cols-2 gap-2 sm:contents">
                    <Input
                      aria-label={`From how many pieces of ${productName(item.productId)}`}
                      title="From this many pieces"
                      className="h-11 text-right"
                      type="number"
                      min="0.001"
                      step="any"
                      value={item.minQuantity}
                      onChange={(e) => setItem(item.key, { minQuantity: e.target.value })}
                    />
                    <Input
                      aria-label={`Price of ${productName(item.productId)}`}
                      placeholder="Price"
                      className="h-11 text-right"
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={item.price}
                      onChange={(e) => setItem(item.key, { price: e.target.value })}
                    />
                  </div>
                  <button
                    type="button"
                    className="row-start-1 col-start-2 rounded-md p-3 text-neutral-500 hover:bg-rose-50 hover:text-rose-600 sm:row-auto sm:col-auto"
                    aria-label="Remove this price"
                    onClick={() =>
                      setDraft({ ...draft, items: draft.items.filter((i) => i.key !== item.key) })
                    }
                  >
                    <Trash className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button
            variant="secondary"
            className="mt-3 h-11"
            onClick={() => setDraft({ ...draft, items: [...draft.items, newItem()] })}
          >
            <Plus className="size-4" aria-hidden />
            Add a fixed price
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-100 px-5 py-3">
          {problem && (
            <p role="alert" className="mr-auto text-sm text-rose-700">
              {problem}
            </p>
          )}
          {list ? (
            <Button
              variant="ghost"
              className="h-11"
              loading={remove.isPending}
              onClick={() => remove.mutate(undefined)}
            >
              Remove list
            </Button>
          ) : (
            <Button variant="ghost" className="h-11" onClick={onDone}>
              Discard
            </Button>
          )}
          <Button type="submit" className="h-11" loading={save.isPending} disabled={!!list && !dirty}>
            Save
          </Button>
        </div>
      </form>
    </Card>
  );
}
