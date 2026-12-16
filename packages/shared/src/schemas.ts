/**
 * Input validation schemas. The API validates every request body with these, and the web app can
 * reuse them for client-side form validation so both sides always agree.
 */
import { z } from 'zod';
import { MODULE_KEYS } from './modules/catalog';
import { ASSIGNABLE_ROLES } from './permissions';
import { FOLLOW_UP_KINDS } from './records';

const text = (max: number) => z.string().trim().max(max);
/** Optional free text: '' and missing both become null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address'));
const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.union([z.literal(''), z.email('Enter a valid email address')]))
  .nullish()
  .transform((v) => (v ? v : null));

export const passwordSchema = z.string().min(10, 'Use at least 10 characters').max(200);
const id = z.uuid();
const isoDate = z.iso.date().optional();

export const signupSchema = z.object({
  companyName: text(120).min(2, 'Company name is too short'),
  name: text(120).min(1, 'Your name is required'),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(200),
  tenantSlug: z.string().max(80).optional(),
});

export const moduleKeySchema = z.enum(MODULE_KEYS);

export const tenantSettingsSchema = z.object({
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Use a 3-letter ISO currency code')
    .optional(),
  country: text(2).optional(),
  timezone: text(64).optional(),
  fiscalYearStartMonth: z.number().int().min(1).max(12).optional(),
  allowNegativeStock: z.boolean().optional(),
});

export const companySchema = z.object({
  name: text(120).min(2).optional(),
  settings: tenantSettingsSchema.optional(),
});

export const setupSchema = z.object({
  industry: text(40),
  modules: z.array(moduleKeySchema).max(MODULE_KEYS.length),
  company: companySchema.default({}),
});

export const moduleOrderSchema = z.object({ modules: z.array(moduleKeySchema).max(MODULE_KEYS.length) });

export const preferencesSchema = z.object({
  appOrder: z.array(moduleKeySchema).max(MODULE_KEYS.length).optional(),
});

export const contactSchema = z.object({
  kind: z.enum(['person', 'company']).default('company'),
  name: text(160).min(1, 'Name is required'),
  email: optionalEmail,
  phone: optionalText(40),
  street: optionalText(200),
  city: optionalText(100),
  zip: optionalText(20),
  country: optionalText(2),
  taxId: optionalText(40),
  isCustomer: z.boolean().default(true),
  isVendor: z.boolean().default(false),
  /** The prices this customer gets, unless a quotation chooses others. Empty means none. */
  priceListId: z.preprocess((v) => (v === '' ? null : v), id.nullish()),
  notes: optionalText(2000),
});

export const productSchema = z.object({
  name: text(160).min(1, 'Name is required'),
  sku: optionalText(60),
  type: z.enum(['storable', 'consumable', 'service']).default('storable'),
  salePrice: z.number().min(0).max(1e10).default(0),
  cost: z.number().min(0).max(1e10).default(0),
  taxRate: z.number().min(0).max(100).default(0),
  uom: text(20).min(1).default('Units'),
  /** Null means "only warn when it has run out". */
  lowStockLevel: z.number().min(0).max(1e9).nullable().default(null),
});

export const stageSchema = z.object({ name: text(60).min(1), isWon: z.boolean().default(false) });

export const leadSchema = z.object({
  title: text(200).min(1, 'Title is required'),
  partnerId: id.nullish(),
  contactName: optionalText(160),
  email: optionalEmail,
  phone: optionalText(40),
  expectedRevenue: z.number().min(0).max(1e10).default(0),
  probability: z.number().int().min(0).max(100).default(10),
  priority: z.number().int().min(0).max(3).default(0),
  stageId: id.optional(),
  ownerId: id.nullish(),
  notes: optionalText(5000),
  closingDate: z.iso.date().nullish(),
  source: optionalText(30),
  tags: z.array(text(30).min(1)).max(10).default([]),
  /** Values of the company's own fields, checked against its CRM setup. Null takes a value away. */
  custom: z
    .record(z.string().max(40), z.union([z.string().max(500), z.number(), z.boolean(), z.null()]))
    .refine((values) => Object.keys(values).length <= 40, { message: 'Too many fields' })
    .default({}),
});

export const moveLeadSchema = z.object({ stageId: id, position: z.number().int().min(0) });
export const lostLeadSchema = z.object({ reason: optionalText(300) });

/** A note on any record. Only the team sees it. */
export const noteSchema = z.object({ text: text(5000).min(1, 'Write something first') });

/** Something that has to be done for a record, on a day, by one person. */
export const followUpSchema = z.object({
  kind: z.enum(FOLLOW_UP_KINDS).default('call'),
  text: text(500).min(1, 'Say what has to be done'),
  dueDate: z.iso.date('Choose a day'),
  assigneeId: id.optional(),
});

export const orderLineSchema = z
  .object({
    productId: id.nullish(),
    description: optionalText(500),
    quantity: z.number().positive('Quantity must be positive').max(1e9),
    unitPrice: z.number().min(0).max(1e10).optional(),
    taxRate: z.number().min(0).max(100).optional(),
    /** A percentage off this line. Left out, it comes from the price list (or is 0). */
    discount: z.number().min(0).max(100, 'A discount is at most 100%').optional(),
  })
  .refine((l) => l.productId || l.description, { message: 'Choose a product or enter a description' });

export const orderSchema = z.object({
  partnerId: id,
  /** Sales only: the price list the prices come from. */
  priceListId: id.nullish(),
  orderDate: isoDate,
  notes: optionalText(5000),
  lines: z.array(orderLineSchema).min(1, 'Add at least one line').max(500),
});

export const quotationFromLeadSchema = z.object({ lines: z.array(orderLineSchema).max(500).default([]) });

export const adjustmentSchema = z.object({
  productId: id,
  countedQuantity: z.number().min(0).max(1e9),
  locationId: id.optional(),
});

export const paymentSchema = z.object({
  amount: z.number().positive().max(1e10),
  date: isoDate,
  method: z.enum(['bank', 'cash']).default('bank'),
});

/** Inviting someone into the company. They choose their own password when they accept. */
export const inviteSchema = z.object({
  name: text(120).min(1, 'Name is required'),
  email: emailSchema,
  role: z.enum(ASSIGNABLE_ROLES),
});

export const userRoleSchema = z.object({ role: z.enum(ASSIGNABLE_ROLES) });

/** Sending a quotation or an invoice by email, with its PDF attached. */
export const sendDocumentSchema = z.object({
  to: emailSchema,
  subject: text(200).min(1, 'Write a subject'),
  message: optionalText(5000),
});

// ---------- sign-in safety: reset links, invitations and 2-step sign-in ----------

/** The secret part of a reset or invite link, or of the ticket between password and code. */
const linkToken = z.string().trim().min(20, 'This link is not complete').max(200);

/** Letters and digits of backup codes: no 0, 1, i, l or o, which are easy to mix up. */
export const BACKUP_CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/**
 * A 6-digit code from an authenticator app, or an 8-character backup code such as "k7rq-2mxd".
 * Spaces and dashes are ignored and letters may be capitals.
 */
export const twoFactorCodeSchema = z
  .string()
  .max(40)
  .transform((v) => v.replace(/[\s-]/g, '').toLowerCase())
  .pipe(
    z.union([z.string().regex(/^\d{6}$/), z.string().regex(new RegExp(`^[${BACKUP_CODE_ALPHABET}]{8}$`))], {
      error: 'Type the 6-digit code from your app, or a backup code',
    }),
  );

export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({ token: linkToken, password: passwordSchema });
export const acceptInviteSchema = z.object({
  token: linkToken,
  name: text(120).min(1, 'Your name is required'),
  password: passwordSchema,
});
export const joinInviteSchema = z.object({ token: linkToken });
export const loginCodeSchema = z.object({ ticket: linkToken, code: twoFactorCodeSchema });
export const passwordChangeSchema = z.object({
  current: z.string().min(1, 'Type your current password').max(200),
  password: passwordSchema,
});
export const twoFactorConfirmSchema = z.object({ code: twoFactorCodeSchema });
export const twoFactorOffSchema = z.object({
  password: z.string().min(1, 'Type your password').max(200),
  code: twoFactorCodeSchema,
});
export const requireTwoFactorSchema = z.object({ required: z.boolean() });

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type SetupInput = z.infer<typeof setupSchema>;
export type ContactInput = z.infer<typeof contactSchema>;
export type ProductInput = z.infer<typeof productSchema>;
export type LeadInput = z.infer<typeof leadSchema>;
export type NoteInput = z.infer<typeof noteSchema>;
export type FollowUpInput = z.infer<typeof followUpSchema>;
export type OrderLineInput = z.infer<typeof orderLineSchema>;
export type OrderInput = z.infer<typeof orderSchema>;
export type TenantSettingsInput = z.infer<typeof tenantSettingsSchema>;
