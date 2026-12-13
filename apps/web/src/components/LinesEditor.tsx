/** Editable document lines (quotations, purchase orders, invoices) with live, exact totals. */
import { fromCents, lineSubtotalCents, taxCents } from '@oboo/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash } from 'lucide-react';
import { api } from '../lib/api';
import { formatMoney } from '../lib/format';
import type { DocLine, List, Product } from '../lib/types';
import { Button, Input, Select } from './ui';

export interface DraftLine {
  key: string;
  productId: string | null;
  description: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
}

let counter = 0;
export const newLine = (): DraftLine => ({
  key: `l${++counter}`,
  productId: null,
  description: '',
  quantity: '1',
  unitPrice: '0',
  taxRate: '0',
});
export const linesFromDoc = (lines: DocLine[]): DraftLine[] =>
  lines.map((l) => ({
    key: l.id,
    productId: l.productId,
    description: l.description,
    quantity: String(Number(l.quantity)),
    unitPrice: l.unitPrice,
    taxRate: String(Number(l.taxRate)),
  }));

/** Request payload for the API (numbers, empty description → null). */
export const linesPayload = (lines: DraftLine[]) =>
  lines.map((l) => ({
    productId: l.productId,
    description: l.description.trim() || null,
    quantity: Number(l.quantity),
    unitPrice: Number(l.unitPrice),
    taxRate: Number(l.taxRate),
  }));

export function totals(lines: { quantity: string; unitPrice: string; taxRate: string }[]) {
  let untaxed = 0;
  let tax = 0;
  for (const l of lines) {
    const sub = lineSubtotalCents(Number(l.quantity) || 0, Number(l.unitPrice) || 0);
    untaxed += sub;
    tax += taxCents(sub, Number(l.taxRate) || 0);
  }
  return { untaxed: fromCents(untaxed), tax: fromCents(tax), total: fromCents(untaxed + tax) };
}

export function TotalsBox({
  untaxed,
  tax,
  total,
  currency,
}: {
  untaxed: string;
  tax: string;
  total: string;
  currency: string;
}) {
  return (
    <dl className="ml-auto w-full max-w-xs space-y-1.5 text-sm">
      <div className="flex justify-between text-neutral-600">
        <dt>Untaxed</dt>
        <dd className="tabular-nums">{formatMoney(untaxed, currency)}</dd>
      </div>
      <div className="flex justify-between text-neutral-600">
        <dt>Tax</dt>
        <dd className="tabular-nums">{formatMoney(tax, currency)}</dd>
      </div>
      <div className="flex justify-between border-t border-neutral-200 pt-1.5 text-base font-semibold text-neutral-900">
        <dt>Total</dt>
        <dd className="tabular-nums">{formatMoney(total, currency)}</dd>
      </div>
    </dl>
  );
}

export function LinesEditor({
  lines,
  onChange,
  priceField,
  currency,
}: {
  lines: DraftLine[];
  onChange: (lines: DraftLine[]) => void;
  priceField: 'salePrice' | 'cost';
  currency: string;
}) {
  const { data } = useQuery({
    queryKey: ['products', 'all'],
    queryFn: () => api.get<List<Product>>('/products?limit=200'),
  });
  const products = data?.items ?? [];
  const update = (key: string, patch: Partial<DraftLine>) =>
    onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const pickProduct = (key: string, productId: string) => {
    const p = products.find((x) => x.id === productId);
    if (!p) return update(key, { productId: null });
    update(key, {
      productId,
      description: p.name,
      unitPrice: p[priceField],
      taxRate: String(Number(p.taxRate)),
    });
  };
  const t = totals(lines);

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs font-medium uppercase tracking-wide text-neutral-500">
            <tr>
              <th className="pb-2 pr-2">Product</th>
              <th className="pb-2 pr-2">Description</th>
              <th className="w-24 pb-2 pr-2 text-right">Qty</th>
              <th className="w-32 pb-2 pr-2 text-right">Unit price</th>
              <th className="w-20 pb-2 pr-2 text-right">Tax %</th>
              <th className="w-32 pb-2 text-right">Subtotal</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.key} className="align-top">
                <td className="py-1 pr-2">
                  <Select
                    aria-label="Product"
                    value={l.productId ?? ''}
                    onChange={(e) => pickProduct(l.key, e.target.value)}
                  >
                    <option value="">- No product -</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku ? `[${p.sku}] ` : ''}
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </td>
                <td className="py-1 pr-2">
                  <Input
                    aria-label="Description"
                    value={l.description}
                    onChange={(e) => update(l.key, { description: e.target.value })}
                    placeholder="What are you selling?"
                  />
                </td>
                <td className="py-1 pr-2">
                  <Input
                    aria-label="Quantity"
                    type="number"
                    min="0"
                    step="any"
                    className="text-right"
                    value={l.quantity}
                    onChange={(e) => update(l.key, { quantity: e.target.value })}
                  />
                </td>
                <td className="py-1 pr-2">
                  <Input
                    aria-label="Unit price"
                    type="number"
                    min="0"
                    step="0.01"
                    className="text-right"
                    value={l.unitPrice}
                    onChange={(e) => update(l.key, { unitPrice: e.target.value })}
                  />
                </td>
                <td className="py-1 pr-2">
                  <Input
                    aria-label="Tax rate"
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    className="text-right"
                    value={l.taxRate}
                    onChange={(e) => update(l.key, { taxRate: e.target.value })}
                  />
                </td>
                <td className="py-3 text-right tabular-nums text-neutral-700">
                  {formatMoney(
                    fromCents(lineSubtotalCents(Number(l.quantity) || 0, Number(l.unitPrice) || 0)),
                    currency,
                  )}
                </td>
                <td className="py-1 pl-1">
                  <button
                    onClick={() => onChange(lines.filter((x) => x.key !== l.key))}
                    disabled={lines.length === 1}
                    className="rounded-md p-2 text-neutral-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                    aria-label="Remove line"
                  >
                    <Trash className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <Button variant="secondary" size="sm" onClick={() => onChange([...lines, newLine()])}>
          <Plus className="size-4" /> Add a line
        </Button>
        <TotalsBox {...t} currency={currency} />
      </div>
    </div>
  );
}

export function LinesTable({ lines, currency }: { lines: DocLine[]; currency: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-neutral-200 text-left text-xs font-medium uppercase tracking-wide text-neutral-500">
          <tr>
            <th className="pb-2">Description</th>
            <th className="pb-2 text-right">Qty</th>
            <th className="pb-2 text-right">Unit price</th>
            <th className="pb-2 text-right">Tax</th>
            <th className="pb-2 text-right">Subtotal</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {lines.map((l) => (
            <tr key={l.id}>
              <td className="py-2.5 text-neutral-800">{l.description}</td>
              <td className="py-2.5 text-right tabular-nums">{Number(l.quantity)}</td>
              <td className="py-2.5 text-right tabular-nums">{formatMoney(l.unitPrice, currency)}</td>
              <td className="py-2.5 text-right tabular-nums">{Number(l.taxRate)}%</td>
              <td className="py-2.5 text-right tabular-nums">{formatMoney(l.subtotal, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
