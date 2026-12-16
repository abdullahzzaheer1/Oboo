/** Manufacturing: recipes of parts, and orders that turn the parts into the product. */
import { bomSchema } from '@oboo/shared';
import { useQuery } from '@tanstack/react-query';
import { Factory, Plus, Trash } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Band } from '../../components/screens/Band';
import { SelectField, TextField } from '../../components/screens/form';
import { Failed } from '../../components/screens/RecordPage';
import { Records, RowTitle, type Col } from '../../components/screens/Records';
import { Pills, Tools } from '../../components/screens/tools';
import { Badge, Button, Card, EmptyState, Modal, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatQty, plural, timeAgo } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useFilters } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { List, Product } from '../../lib/types';

interface Part {
  productId: string;
  productName: string;
  uom: string;
  quantity: number;
  onHand: number | null;
}
interface Bom {
  id: string;
  productId: string;
  productName: string;
  uom: string;
  quantity: number;
  components: Part[];
  canMake: number | null;
}
interface Order {
  id: string;
  number: string;
  productId: string;
  productName: string;
  uom: string;
  quantity: number;
  status: 'draft' | 'done' | 'cancelled';
  createdAt: string;
  ready: boolean;
  parts: {
    productId: string;
    productName: string;
    uom: string;
    need: number;
    onHand: number | null;
    missing: number;
  }[];
}

const START = { tab: 'orders', open: '' };
const STATUS = {
  draft: { label: 'To make', tone: 'warning' },
  done: { label: 'Made', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
} as const;

const COLS: Col<Order>[] = [
  {
    key: 'what',
    head: 'Order',
    on: 'title',
    cell: (o) => (
      <RowTitle small={`${o.number} · ${timeAgo(o.createdAt)}`}>
        {formatQty(o.quantity)} × {o.productName}
      </RowTitle>
    ),
  },
  {
    key: 'parts',
    head: 'Parts',
    cell: (o) =>
      o.status !== 'draft' ? null : o.ready ? (
        <Badge tone="success">Parts ready</Badge>
      ) : (
        <Badge tone="danger">
          Short of{' '}
          {o.parts
            .filter((p) => p.missing > 0)
            .map((p) => p.productName)
            .join(', ')}
        </Badge>
      ),
  },
  {
    key: 'status',
    head: 'Status',
    on: 'side',
    cell: (o) => <Badge tone={STATUS[o.status].tone}>{STATUS[o.status].label}</Badge>,
  },
];

export function Manufacturing() {
  const { can } = useSession();
  const writable = can('manufacturing.write');
  const [f, setFilters] = useFilters(START);
  const [making, setMaking] = useState(false);
  const [recipe, setRecipe] = useState<Bom | 'new' | null>(null);
  const orders = useQuery({
    queryKey: ['manufacturing', 'orders'],
    queryFn: () =>
      api.get<{ items: Order[]; counts: { draft: number; done: number } }>('/manufacturing/orders'),
  });
  const boms = useQuery({
    queryKey: ['manufacturing', 'boms'],
    queryFn: () => api.get<List<Bom>>('/manufacturing/boms'),
  });
  if (!orders.data || !boms.data)
    return orders.error ? <Failed error={orders.error} retry={orders.refetch} /> : <PageLoader />;
  const { items, counts } = orders.data;
  const recipes = boms.data.items;
  const opened = f.open ? items.find((o) => o.id === f.open) : undefined;
  return (
    <>
      <Band
        app="manufacturing"
        title="Manufacturing"
        news={
          !recipes.length
            ? 'Write down which parts make each product, then make it in one step.'
            : counts.draft
              ? `${plural(counts.draft, 'order')} to make.`
              : `${plural(recipes.length, 'recipe')} ready. Nothing waiting to be made.`
        }
        actions={
          writable && (
            <>
              <Button variant="secondary" className="h-11" onClick={() => setRecipe('new')}>
                New recipe
              </Button>
              {recipes.length > 0 && (
                <Button className="h-11" onClick={() => setMaking(true)}>
                  <Plus className="size-4" aria-hidden />
                  Make something
                </Button>
              )}
            </>
          )
        }
      />
      <Tools>
        <Pills
          value={f.tab}
          onChange={(tab) => setFilters({ tab })}
          items={[
            { value: 'orders', label: 'Orders', count: items.length },
            { value: 'recipes', label: 'Recipes', count: recipes.length },
          ]}
        />
      </Tools>
      {f.tab === 'recipes' ? (
        recipes.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {recipes.map((b) => (
              <Card key={b.id} className="p-4">
                <button
                  type="button"
                  className="w-full text-left"
                  onClick={() => setRecipe(b)}
                  aria-label={`Recipe of ${b.productName}`}
                >
                  <p className="font-semibold">{b.productName}</p>
                  <p className="text-neutral-600 text-sm">
                    Makes {formatQty(b.quantity)} {b.uom}
                    {b.canMake !== null && ` · parts on hand for ${formatQty(b.canMake)}`}
                  </p>
                  <ul className="mt-3 space-y-1 text-sm">
                    {b.components.map((c) => (
                      <li key={c.productId} className="flex justify-between gap-3">
                        <span>{c.productName}</span>
                        <span className="tabular-nums">
                          {formatQty(c.quantity)} {c.uom}
                        </span>
                      </li>
                    ))}
                  </ul>
                </button>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Factory className="size-5" />}
            title="No recipes yet"
            text="A recipe says what one product is made of, such as 5 m fabric and 1 thread for 2 suits."
          />
        )
      ) : items.length ? (
        <Records rows={items} cols={COLS} to={(o) => `?tab=orders&open=${o.id}`} />
      ) : (
        <EmptyState
          icon={<Factory className="size-5" />}
          title="Nothing made yet"
          text={
            recipes.length
              ? 'Press "Make something" to turn parts into a product.'
              : 'First add a recipe: which parts make a product.'
          }
        />
      )}
      {making && <OrderForm recipes={recipes} onClose={() => setMaking(false)} />}
      {recipe && (
        <RecipeForm
          bom={recipe === 'new' ? undefined : recipe}
          readOnly={!writable}
          onClose={() => setRecipe(null)}
        />
      )}
      {opened && <OrderView order={opened} writable={writable} onClose={() => setFilters({ open: '' })} />}
    </>
  );
}

function OrderForm({ recipes, onClose }: { recipes: Bom[]; onClose: () => void }) {
  const [productId, setProductId] = useState(recipes[0]?.productId ?? '');
  const [quantity, setQuantity] = useState('1');
  const save = useApiMutation(
    () => api.post<Order>('/manufacturing/orders', { productId, quantity: Number(quantity) }),
    { invalidate: [['manufacturing']], success: (o) => `${o.number} added`, onSuccess: onClose },
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (productId && Number(quantity) > 0) save.mutate();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Make something"
      footer={
        <>
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="mo-form" className="h-11" loading={save.isPending}>
            Add order
          </Button>
        </>
      }
    >
      <form id="mo-form" onSubmit={submit} className="grid gap-4">
        <SelectField label="Product" value={productId} onChange={setProductId}>
          {recipes.map((b) => (
            <option key={b.productId} value={b.productId}>
              {b.productName}
            </option>
          ))}
        </SelectField>
        <TextField
          label="How many"
          type="number"
          inputMode="decimal"
          min="0.001"
          step="any"
          required
          value={quantity}
          onChange={setQuantity}
        />
      </form>
    </Modal>
  );
}

function OrderView({ order, writable, onClose }: { order: Order; writable: boolean; onClose: () => void }) {
  const make = useApiMutation(() => api.post<Order>(`/manufacturing/orders/${order.id}/done`, {}), {
    invalidate: [['manufacturing'], ['inventory'], ['dashboard']],
    success: (o) => `${formatQty(o.quantity)} ${o.productName} made`,
    onSuccess: onClose,
  });
  const cancel = useApiMutation(() => api.post<Order>(`/manufacturing/orders/${order.id}/cancel`, {}), {
    invalidate: [['manufacturing']],
    success: (o) => `${o.number} cancelled`,
    onSuccess: onClose,
  });
  const open = order.status === 'draft';
  return (
    <Modal
      open
      onClose={onClose}
      title={`${order.number}: ${formatQty(order.quantity)} × ${order.productName}`}
      footer={
        writable && open ? (
          <>
            <Button
              variant="secondary"
              className="mr-auto h-11"
              disabled={cancel.isPending}
              onClick={() => cancel.mutate()}
            >
              Cancel order
            </Button>
            <Button
              className="h-11"
              disabled={!order.ready}
              loading={make.isPending}
              onClick={() => make.mutate()}
            >
              Make it
            </Button>
          </>
        ) : (
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      <p className="mb-3 text-sm">
        <Badge tone={STATUS[order.status].tone}>{STATUS[order.status].label}</Badge>
        {open && (
          <span className="text-neutral-600 ml-2">
            {order.ready
              ? 'All parts are in stock. "Make it" takes them out and puts the product in.'
              : 'Some parts are missing. Buy or count them first.'}
          </span>
        )}
      </p>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-neutral-600 text-left">
            <th className="py-1 font-medium">Part</th>
            <th className="py-1 text-right font-medium">Needed</th>
            <th className="py-1 text-right font-medium">In stock</th>
          </tr>
        </thead>
        <tbody>
          {order.parts.map((p) => (
            <tr key={p.productId} className="border-neutral-200 border-t">
              <td className="py-2">{p.productName}</td>
              <td className="py-2 text-right tabular-nums">
                {formatQty(p.need)} {p.uom}
              </td>
              <td
                className={`py-2 text-right tabular-nums ${open && p.missing > 0 ? 'font-semibold text-red-700' : ''}`}
              >
                {p.onHand === null ? '—' : formatQty(p.onHand)}
                {open && p.missing > 0 && ` (${formatQty(p.missing)} short)`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}

function RecipeForm({ bom, readOnly, onClose }: { bom?: Bom; readOnly: boolean; onClose: () => void }) {
  const products = useQuery({
    queryKey: ['products', 'all'],
    queryFn: () => api.get<List<Product>>('/products?limit=200'),
  });
  const [productId, setProductId] = useState(bom?.productId ?? '');
  const [quantity, setQuantity] = useState(String(bom?.quantity ?? 1));
  const [parts, setParts] = useState(
    bom?.components.map((c) => ({ productId: c.productId, quantity: String(c.quantity) })) ?? [
      { productId: '', quantity: '1' },
    ],
  );
  const body = {
    productId,
    quantity: Number(quantity),
    components: parts.map((p) => ({ productId: p.productId, quantity: Number(p.quantity) })),
  };
  const check = bomSchema.safeParse(body);
  const save = useApiMutation(() => api.put<Bom>('/manufacturing/boms', body), {
    invalidate: [['manufacturing']],
    success: (b) => `Recipe of ${b.productName} saved`,
    onSuccess: onClose,
  });
  const remove = useApiMutation(() => api.delete(`/manufacturing/boms/${bom!.id}`), {
    invalidate: [['manufacturing']],
    success: () => 'Recipe removed',
    onSuccess: onClose,
  });
  const list = products.data?.items ?? [];
  const setPart = (i: number, patch: Partial<(typeof parts)[number]>) =>
    setParts(parts.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (check.success) save.mutate();
  };
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={bom ? `Recipe of ${bom.productName}` : 'New recipe'}
      footer={
        readOnly ? (
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Close
          </Button>
        ) : (
          <>
            {bom && (
              <Button
                variant="secondary"
                className="mr-auto h-11"
                disabled={remove.isPending}
                onClick={() => remove.mutate()}
              >
                Remove recipe
              </Button>
            )}
            <Button variant="secondary" className="h-11" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="bom-form"
              className="h-11"
              loading={save.isPending}
              disabled={!check.success}
            >
              Save recipe
            </Button>
          </>
        )
      }
    >
      <form id="bom-form" onSubmit={submit}>
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Product it makes" value={productId} onChange={setProductId} required>
            <option value="">Choose a product</option>
            {list.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Pieces it makes"
            type="number"
            inputMode="decimal"
            min="0.001"
            step="any"
            required
            value={quantity}
            onChange={setQuantity}
          />
          <div className="sm:col-span-2">
            <p className="mb-2 text-sm font-medium">Parts</p>
            <ul className="space-y-2">
              {parts.map((p, i) => (
                <li key={i} className="flex items-end gap-2">
                  <SelectField
                    label={`Part ${i + 1}`}
                    className="min-w-0 flex-1"
                    value={p.productId}
                    onChange={(v) => setPart(i, { productId: v })}
                  >
                    <option value="">Choose a part</option>
                    {list
                      .filter((x) => x.id !== productId)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                  </SelectField>
                  <TextField
                    label="How many"
                    className="w-28"
                    type="number"
                    inputMode="decimal"
                    min="0.001"
                    step="any"
                    value={p.quantity}
                    onChange={(v) => setPart(i, { quantity: v })}
                  />
                  {parts.length > 1 && (
                    <Button
                      variant="secondary"
                      className="h-11"
                      aria-label={`Remove part ${i + 1}`}
                      onClick={() => setParts(parts.filter((_, j) => j !== i))}
                    >
                      <Trash className="size-4" aria-hidden />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <Button
              variant="secondary"
              className="mt-3 h-11"
              onClick={() => setParts([...parts, { productId: '', quantity: '1' }])}
            >
              <Plus className="size-4" aria-hidden />
              Add a part
            </Button>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
