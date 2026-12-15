/** Stock, as the Inventory app and the page of a product show it. */
import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { SelectField, TextField } from '../../components/screens/form';
import { Button, cx, Modal } from '../../components/ui';
import { api } from '../../lib/api';
import { formatQty } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import type { List, StockRow } from '../../lib/types';

/** Goods that move change these too. */
export const MOVED = [['inventory'], ['products'], ['dashboard'], ['sales'], ['purchase']];

export const useStock = () =>
  useQuery({
    queryKey: ['inventory', 'stock'],
    queryFn: () => api.get<List<StockRow>>('/inventory/stock'),
    select: (data) => data.items,
  });

export interface Move {
  id: string;
  productName: string;
  description: string | null;
  quantity: string;
  sourceLocationId: string;
  destLocationId: string;
  doneAt: string;
  transferId: string | null;
  transferNumber: string | null;
  partnerName: string | null;
}
/** Where goods went or came from: "Corner Cafe, WH/OUT/00004". A count says so itself. */
export const moveText = (move: Move) =>
  [move.partnerName, move.transferNumber].filter(Boolean).join(', ') || move.description || 'Moved';

export const useMoves = (productId?: string, limit = 100) =>
  useQuery({
    queryKey: ['inventory', 'moves', productId, limit],
    queryFn: () =>
      api.get<List<Move>>(`/inventory/moves?limit=${limit}${productId ? `&productId=${productId}` : ''}`),
    select: (data) => data.items,
  });

/** "+20" when it came in, "−4" when it left. Between two places of your own it is neither. */
export function MoveQty({ move }: { move: Move }) {
  const { data } = useQuery({
    queryKey: ['inventory', 'places'],
    queryFn: () => api.get<{ locations: { id: string; kind: string }[] }>('/inventory/warehouses'),
    staleTime: 60 * 60_000,
  });
  const own = (id: string) => data?.locations.find((l) => l.id === id)?.kind === 'internal';
  const sign = !data ? 0 : Number(own(move.destLocationId)) - Number(own(move.sourceLocationId));
  return (
    <span
      className={cx(
        'shrink-0 font-medium tabular-nums',
        sign > 0 ? 'text-teal-800' : sign < 0 ? 'text-neutral-900' : 'text-neutral-600',
      )}
    >
      {sign > 0 ? '+' : sign < 0 ? '−' : ''}
      {formatQty(move.quantity)}
    </span>
  );
}

/** What is left to sell, as boxes on a shelf. The dashed line is the low stock level of the product. */
export function Shelf({ row: { available, lowStockLevel } }: { row: StockRow }) {
  const level = Number(lowStockLevel);
  if (!(level > 0)) return null;
  const full = Math.min(10, Math.ceil((Number(available) * 5) / level));
  return (
    <span className="sc-shelf" title={`Low at ${formatQty(level)}`} aria-hidden>
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} data-full={i < full ? '' : undefined} />
      ))}
    </span>
  );
}

/** Counted by hand: the difference with what Oboo thought is written down as an adjustment. */
export function CountStock({
  row,
  rows = [],
  onClose,
}: {
  row?: StockRow;
  /** Products to choose from when none was given. */
  rows?: StockRow[];
  onClose: () => void;
}) {
  const [productId, setProductId] = useState(row?.productId ?? '');
  const chosen = row ?? rows.find((r) => r.productId === productId);
  const [counted, setCounted] = useState(row ? String(Number(row.onHand)) : '');
  const save = useApiMutation(
    () => api.post('/inventory/adjustments', { productId, countedQuantity: Number(counted) }),
    { invalidate: MOVED, success: 'Stock updated', onSuccess: onClose },
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (chosen) save.mutate(undefined);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={row ? `Count ${row.name}` : 'Count stock'}
      footer={
        <>
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="count-stock"
            className="h-11"
            loading={save.isPending}
            disabled={!chosen || counted === ''}
          >
            Save the count
          </Button>
        </>
      }
    >
      <form id="count-stock" onSubmit={submit} className="space-y-4">
        {!row && (
          <SelectField
            label="Product"
            value={productId}
            onChange={(next) => {
              setProductId(next);
              setCounted('');
            }}
          >
            <option value="">Choose a product</option>
            {rows.map((r) => (
              <option key={r.productId} value={r.productId}>
                {r.name}
              </option>
            ))}
          </SelectField>
        )}
        <TextField
          label="How many did you count?"
          hint={
            chosen && `Oboo has ${formatQty(chosen.onHand)} ${chosen.uom}. The difference is written down.`
          }
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          required
          autoFocus={!!row}
          value={counted}
          onChange={setCounted}
        />
      </form>
    </Modal>
  );
}
