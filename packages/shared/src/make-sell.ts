/**
 * Manufacturing (a recipe of parts per product, and orders that turn parts into the product) and
 * Point of Sale (a quick counter sale that takes the goods out of stock). First, simple versions.
 */
import { z } from 'zod';

const id = z.uuid();
const qty = z.number().positive('Quantity must be more than 0').max(1e9);
const optionalId = z.preprocess((v) => (v === '' ? null : v), z.uuid().nullish());

// ---------- Manufacturing ----------

export const bomSchema = z
  .object({
    productId: id,
    /** How many pieces one round of the recipe makes. */
    quantity: qty.default(1),
    components: z
      .array(z.object({ productId: id, quantity: qty }))
      .min(1, 'Add at least one part')
      .max(100),
  })
  .superRefine((b, ctx) => {
    const seen = new Set<string>();
    b.components.forEach((c, i) => {
      if (c.productId === b.productId)
        ctx.addIssue({
          code: 'custom',
          message: 'A product cannot be a part of itself',
          path: ['components', i],
        });
      if (seen.has(c.productId))
        ctx.addIssue({ code: 'custom', message: 'This part is listed twice', path: ['components', i] });
      seen.add(c.productId);
    });
  });
export type BomInput = z.infer<typeof bomSchema>;

export const MANUFACTURING_STATUSES = ['draft', 'done', 'cancelled'] as const;

export const manufacturingOrderSchema = z.object({ productId: id, quantity: qty });

/** Parts needed for `made` pieces, when the recipe makes `per` pieces. Exact to 3 decimals. */
export function partsNeeded(partQuantity: number, per: number, made: number) {
  return Math.round(((partQuantity * made) / per) * 1000) / 1000;
}

// ---------- Point of Sale ----------

export const POS_PAYMENTS = ['cash', 'card'] as const;

export const posSaleSchema = z.object({
  partnerId: optionalId,
  payment: z.enum(POS_PAYMENTS).default('cash'),
  lines: z
    .array(z.object({ productId: id, quantity: qty }))
    .min(1, 'Add something to the sale')
    .max(200),
});
export type PosSaleInput = z.infer<typeof posSaleSchema>;
