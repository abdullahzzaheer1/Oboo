import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { SaveBar, useDraft } from '../../components/screens/form';
import { Archive, Failed, RecordPage, Section } from '../../components/screens/RecordPage';
import { Button, cx, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatQty } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { listPath, pathOf } from '../../lib/records';
import { useSession } from '../../lib/session';
import type { Product } from '../../lib/types';
import { CountStock, MoveQty, moveText, Shelf, useMoves, useStock } from '../inventory/stock';
import { KIND_TEXT, productBody, ProductFields, productForm } from './product';

export function ProductPage() {
  const { id = '' } = useParams();
  const { data, error, refetch } = useQuery({
    queryKey: ['products', 'one', id],
    queryFn: () => api.get<Product>(`/products/${id}`),
  });
  if (!data)
    return error ? (
      <Failed back="/products" backText="Products" error={error} retry={refetch} />
    ) : (
      <PageLoader />
    );
  return <ProductView key={id} product={data} />;
}

function ProductView({ product }: { product: Product }) {
  const { can, has, currency } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const writable = can('products.write') && product.active;
  const { values, changes, dirty, set, reset } = useDraft(productForm(product));
  const invalidate = [['products'], ['inventory'], ['dashboard']];
  const save = useApiMutation(() => api.patch<Product>(`/products/${product.id}`, productBody(changes)), {
    invalidate,
    success: 'Product saved',
    onSuccess: (next) => {
      queryClient.setQueryData(['products', 'one', product.id], { ...product, ...next });
      reset();
    },
  });
  const archive = useApiMutation(() => api.delete(`/products/${product.id}`), {
    invalidate,
    success: 'Product archived',
    onSuccess: () => navigate(listPath('/products')),
  });
  return (
    <RecordPage
      type="product"
      id={product.id}
      back="/products"
      backText="Products"
      title={product.name}
      sub={
        <>
          {product.sku ? `${product.sku}, ` : ''}
          {KIND_TEXT[product.type].toLowerCase()}
          {!product.active && <b>, archived</b>}
        </>
      }
      amount={formatMoney(product.salePrice, currency)}
    >
      {product.type === 'storable' && has('inventory') && can('inventory.read') && (
        <StockCard product={product} />
      )}
      <Section title="Details">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty) save.mutate(undefined);
          }}
        >
          <fieldset disabled={!writable || save.isPending} className="min-w-0">
            <ProductFields values={values} set={set} />
          </fieldset>
          <SaveBar dirty={dirty} busy={save.isPending} onUndo={reset} />
        </form>
        {writable && (
          <Archive
            what="product"
            text="It leaves your lists. Orders and invoices keep it."
            busy={archive.isPending}
            onArchive={() => archive.mutate(undefined)}
          />
        )}
      </Section>
    </RecordPage>
  );
}

/** How many there are, how many are promised, and the last times it went in or out. */
function StockCard({ product }: { product: Product }) {
  const { can } = useSession();
  const [counting, setCounting] = useState(false);
  const { data: stock } = useStock();
  const { data: moves = [] } = useMoves(product.id, 5);
  const row = stock?.find((r) => r.productId === product.id);
  if (!row) return null;
  const facts = [
    ['On hand', row.onHand],
    ['Promised to customers', row.outgoing],
    ['On the way to you', row.incoming],
  ] as const;
  return (
    <Section
      title="Stock"
      side={
        can('inventory.write') &&
        product.active && (
          <Button variant="secondary" className="h-11" onClick={() => setCounting(true)}>
            <Boxes className="size-4" aria-hidden />
            Count stock
          </Button>
        )
      }
    >
      <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <b className={cx('text-3xl font-semibold tracking-tight tabular-nums', row.low && 'text-rose-700')}>
          {Number(row.available) > 0 ? formatQty(row.available) : 'Sold out'}
        </b>
        {Number(row.available) > 0 && <span className="text-neutral-700">{row.uom} left to sell</span>}
        <Shelf row={row} />
      </p>
      <dl className="mt-4 grid grid-cols-3 gap-4 text-sm">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-neutral-600">{label}</dt>
            <dd className="text-base font-medium tabular-nums">{formatQty(value)}</dd>
          </div>
        ))}
      </dl>
      {moves.length > 0 && (
        <ul className="mt-4 divide-y divide-neutral-100 border-t border-neutral-100 text-sm">
          {moves.map((move) => (
            <li key={move.id} className="flex items-center gap-4 py-2.5">
              <span className="w-24 shrink-0 text-neutral-600">{formatDate(move.doneAt)}</span>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {move.transferId ? (
                  <Link to={pathOf('transfer', move.transferId)} className="hover:underline">
                    {moveText(move)}
                  </Link>
                ) : (
                  moveText(move)
                )}
              </span>
              <MoveQty move={move} />
            </li>
          ))}
        </ul>
      )}
      {counting && <CountStock row={row} onClose={() => setCounting(false)} />}
    </Section>
  );
}
