/**
 * Price lists: a name, an optional percentage off everything, and fixed prices for chosen
 * products, each from a smallest quantity ("from 10 pieces, 90 each"). The web form and the
 * server use this one rule, so a quotation shows the same price before and after saving.
 */
import { z } from 'zod';

export interface PriceListItemRule {
  productId: string;
  /** The smallest quantity this price is for. */
  minQuantity: string | number;
  price: string | number;
}

export interface PriceListRule {
  /** A percentage taken off every product that has no fixed price on the list. */
  discount: string | number;
  items: PriceListItemRule[];
}

/**
 * The price of `quantity` pieces of a product on a price list. A fixed price wins, the one for the
 * biggest quantity that is reached. Without one, the product keeps its own price and the list's
 * percentage becomes the line's discount, so the customer sees what they save.
 */
export function listPrice(
  list: PriceListRule | null | undefined,
  productId: string | null | undefined,
  quantity: number,
  basePrice: string | number,
): { unitPrice: number; discount: number } {
  const own = { unitPrice: Number(basePrice) || 0, discount: 0 };
  if (!list || !productId) return own;
  let best: PriceListItemRule | undefined;
  for (const item of list.items)
    if (
      item.productId === productId &&
      Number(item.minQuantity) <= quantity &&
      (!best || Number(item.minQuantity) > Number(best.minQuantity))
    )
      best = item;
  if (best) return { unitPrice: Number(best.price), discount: 0 };
  return { ...own, discount: Number(list.discount) || 0 };
}

const priceListItemSchema = z.object({
  productId: z.uuid('Choose a product'),
  minQuantity: z.number().positive('The quantity must be more than 0').max(1e9).default(1),
  price: z.number().min(0, 'A price cannot be negative').max(1e10),
});

export const priceListSchema = z
  .object({
    name: z.string().trim().min(1, 'Give the price list a name').max(80),
    discount: z.number().min(0).max(100, 'A discount is at most 100%').default(0),
    items: z.array(priceListItemSchema).max(500).default([]),
  })
  .refine(
    (list) => new Set(list.items.map((i) => `${i.productId}:${i.minQuantity}`)).size === list.items.length,
    { message: 'A product has two prices for the same quantity', path: ['items'] },
  );

export type PriceListInput = z.infer<typeof priceListSchema>;
