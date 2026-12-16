/** Point of Sale: tap products into the cart, take cash or card, and the goods leave stock. */
import { lineSubtotalCents, taxCents } from '@oboo/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Minus, Plus, ShoppingBasket, Trash } from 'lucide-react';
import { useState } from 'react';
import { PartnerSelect } from '../../components/PartnerSelect';
import { Band } from '../../components/screens/Band';
import { Failed } from '../../components/screens/RecordPage';
import { RowTitle } from '../../components/screens/Records';
import { Pills, SearchBox } from '../../components/screens/tools';
import { Badge, Button, Card, EmptyState, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatMoney, formatQty, plural, timeAgo } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useSession } from '../../lib/session';

interface PosProduct {
  id: string;
  name: string;
  sku: string | null;
  type: string;
  uom: string;
  salePrice: string;
  taxRate: string;
  onHand: number | null;
}
interface Sale {
  id: string;
  number: string;
  partnerName: string | null;
  payment: 'cash' | 'card';
  amountTotal: string;
  createdAt: string;
}
interface Day {
  items: Sale[];
  today: { count: number; total: string; cash: string; card: string };
}

export function Pos() {
  const { can, has, currency } = useSession();
  const writable = can('pos.write');
  const [find, setFind] = useState('');
  const [cart, setCart] = useState<{ product: PosProduct; quantity: number }[]>([]);
  const [payment, setPayment] = useState<'cash' | 'card'>('cash');
  const [partnerId, setPartnerId] = useState('');
  const search = find.trim();
  const products = useQuery({
    queryKey: ['pos', 'products', search],
    queryFn: () =>
      api.get<{ items: PosProduct[] }>(
        `/pos/products${search ? `?search=${encodeURIComponent(search)}` : ''}`,
      ),
    placeholderData: keepPreviousData,
  });
  const day = useQuery({ queryKey: ['pos', 'orders'], queryFn: () => api.get<Day>('/pos/orders') });
  const pay = useApiMutation(
    () =>
      api.post<Sale>('/pos/orders', {
        payment,
        partnerId,
        lines: cart.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
      }),
    {
      invalidate: [['pos'], ['inventory'], ['dashboard']],
      success: (s) => `${s.number} paid: ${formatMoney(s.amountTotal, currency)}`,
      onSuccess: () => {
        setCart([]);
        setPartnerId('');
      },
    },
  );
  if (!products.data || !day.data)
    return products.error ? <Failed error={products.error} retry={products.refetch} /> : <PageLoader />;

  const inCart = (id: string) => cart.find((l) => l.product.id === id)?.quantity ?? 0;
  const left = (p: PosProduct) => (p.onHand === null ? Infinity : p.onHand - inCart(p.id));
  const add = (p: PosProduct, by = 1) => {
    const next = inCart(p.id) + by;
    if (next <= 0) return setCart(cart.filter((l) => l.product.id !== p.id));
    if (p.onHand !== null && next > p.onHand) return;
    setCart(
      inCart(p.id)
        ? cart.map((l) => (l.product.id === p.id ? { ...l, quantity: next } : l))
        : [...cart, { product: p, quantity: next }],
    );
  };
  const cents = cart.reduce((sum, l) => {
    const sub = lineSubtotalCents(l.quantity, l.product.salePrice);
    return sum + sub + taxCents(sub, l.product.taxRate);
  }, 0);
  const total = (cents / 100).toFixed(2);
  const { today } = day.data;

  return (
    <>
      <Band
        app="pos"
        title="Point of Sale"
        news={
          today.count
            ? `${plural(today.count, 'sale')} today: ${formatMoney(today.total, currency)} (cash ${formatMoney(today.cash, currency)}, card ${formatMoney(today.card, currency)}).`
            : 'Tap products, take the money. The goods leave stock at once.'
        }
      />
      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_22rem]">
        <section aria-label="Products">
          <SearchBox value={find} onChange={setFind} label="Search product or code" />
          {products.data.items.length ? (
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {products.data.items.map((p) => {
                const out = left(p) <= 0;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      disabled={!writable || out}
                      onClick={() => add(p)}
                      className="border-neutral-200 hover:border-brand-400 focus-visible:outline-brand-600 flex h-full min-h-24 w-full flex-col justify-between rounded-xl border bg-white p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="line-clamp-2 font-semibold break-words">{p.name}</span>
                      <span className="mt-2 flex items-end justify-between gap-2 text-sm">
                        <span className="tabular-nums">{formatMoney(p.salePrice, currency)}</span>
                        {p.onHand !== null && (
                          <span className={out ? 'font-medium text-red-700' : 'text-neutral-600'}>
                            {out ? 'None left' : `${formatQty(left(p))} left`}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="mt-3">
              <EmptyState
                icon={<ShoppingBasket className="size-5" />}
                title={search ? 'No product found' : 'No products yet'}
                text={
                  search ? 'Try another name or code.' : 'Add products in the Products app to sell them here.'
                }
              />
            </div>
          )}
        </section>

        <Card className="h-fit p-4 lg:sticky lg:top-20">
          <h2 className="font-semibold">This sale</h2>
          {cart.length ? (
            <ul className="mt-3 space-y-2" aria-label="Cart">
              {cart.map((l) => (
                <li key={l.product.id} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.product.name}</p>
                    <p className="text-neutral-600 text-xs tabular-nums">
                      {formatQty(l.quantity)} × {formatMoney(l.product.salePrice, currency)}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    className="size-9 p-0"
                    aria-label={`One less ${l.product.name}`}
                    onClick={() => add(l.product, -1)}
                  >
                    {l.quantity === 1 ? (
                      <Trash className="size-4" aria-hidden />
                    ) : (
                      <Minus className="size-4" aria-hidden />
                    )}
                  </Button>
                  <Button
                    variant="secondary"
                    className="size-9 p-0"
                    aria-label={`One more ${l.product.name}`}
                    disabled={left(l.product) <= 0}
                    onClick={() => add(l.product)}
                  >
                    <Plus className="size-4" aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-neutral-600 mt-2 text-sm">Tap a product to add it.</p>
          )}
          {has('contacts') && (
            <div className="mt-4">
              <PartnerSelect
                label="Customer"
                role="customer"
                empty="Walk-in customer"
                value={partnerId}
                onChange={setPartnerId}
              />
            </div>
          )}
          <div className="mt-4">
            <Pills
              value={payment}
              onChange={(v) => setPayment(v as 'cash' | 'card')}
              items={[
                { value: 'cash', label: 'Cash' },
                { value: 'card', label: 'Card' },
              ]}
            />
          </div>
          <p className="mt-4 flex items-baseline justify-between">
            <span className="text-neutral-600 text-sm">Total with tax</span>
            <span className="text-2xl font-bold tabular-nums">{formatMoney(total, currency)}</span>
          </p>
          {writable && (
            <Button
              className="mt-4 h-12 w-full text-base"
              disabled={!cart.length}
              loading={pay.isPending}
              onClick={() => pay.mutate()}
            >
              Take payment
            </Button>
          )}
          {has('accounting') && (
            <p className="mt-2 text-center text-xs text-neutral-600">
              Each sale is booked in Accounting as a paid invoice.
            </p>
          )}
        </Card>
      </div>

      <h2 className="mt-8 mb-3 text-lg font-semibold">Today's sales</h2>
      {day.data.items.length ? (
        <Card className="divide-neutral-200 divide-y">
          {day.data.items.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <RowTitle small={`${s.number} · ${timeAgo(s.createdAt)}`}>
                  {s.partnerName ?? 'Walk-in customer'}
                </RowTitle>
              </div>
              <span className="flex items-center gap-3">
                <Badge tone={s.payment === 'cash' ? 'success' : 'info'}>
                  {s.payment === 'cash' ? 'Cash' : 'Card'}
                </Badge>
                <span className="font-semibold tabular-nums">{formatMoney(s.amountTotal, currency)}</span>
              </span>
            </div>
          ))}
        </Card>
      ) : (
        <p className="text-neutral-600 text-sm">No sales yet today.</p>
      )}
    </>
  );
}
