/**
 * How a company sets up its CRM: the fields on a deal, the tags, where deals come from and why they are lost.
 * The ready setups for each kind of business live here, so the server and the app use the same ones.
 */
import { z } from 'zod';

/** Fields that are columns of every deal. A company only chooses whether and where they show. */
export const CRM_BUILTIN_FIELDS = {
  contactName: { label: 'Contact name', kind: 'text' },
  phone: { label: 'Phone', kind: 'phone' },
  email: { label: 'Email', kind: 'email' },
  closingDate: { label: 'Expected closing date', kind: 'date' },
  source: { label: 'Source', kind: 'source' },
  tags: { label: 'Tags', kind: 'tags' },
  probability: { label: 'Chance of winning', kind: 'percent' },
  priority: { label: 'Priority', kind: 'stars' },
} as const;
export type CrmBuiltinKey = keyof typeof CRM_BUILTIN_FIELDS;
export const isBuiltinField = (key: string): key is CrmBuiltinKey => key in CRM_BUILTIN_FIELDS;

/** The kinds of field a company can make itself. */
export const CRM_FIELD_KINDS = ['text', 'number', 'money', 'date', 'list', 'yesno'] as const;
export type CrmFieldKind = (typeof CRM_FIELD_KINDS)[number];
export type CrmAnyKind = CrmFieldKind | (typeof CRM_BUILTIN_FIELDS)[CrmBuiltinKey]['kind'];

export const CRM_KIND_NAMES: Record<CrmAnyKind, string> = {
  text: 'Text',
  number: 'Number',
  money: 'Money',
  date: 'Date',
  list: 'List',
  yesno: 'Yes or no',
  phone: 'Phone',
  email: 'Email',
  source: 'List',
  tags: 'Tags',
  percent: '%',
  stars: 'Stars',
};

interface Preset {
  label: string;
  kind: CrmFieldKind;
  options?: readonly string[];
}

/** Ready-made fields for different trades. Their key stays the same in every company. */
export const CRM_PRESET_FIELDS = {
  size: { label: 'Size', kind: 'list', options: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Made to measure'] },
  colour: { label: 'Colour', kind: 'text' },
  occasion: {
    label: 'Occasion',
    kind: 'list',
    options: ['Wedding', 'Eid', 'Party', 'Office wear', 'Everyday'],
  },
  budget: { label: 'Budget', kind: 'money' },
  deliveryDate: { label: 'Delivery date', kind: 'date' },
  product: { label: 'Product needed', kind: 'text' },
  quantity: { label: 'Quantity', kind: 'number' },
  material: { label: 'Material', kind: 'text' },
  sampleSent: { label: 'Sample sent', kind: 'yesno' },
  propertyType: {
    label: 'Property type',
    kind: 'list',
    options: ['House', 'Flat', 'Plot', 'Shop', 'Office'],
  },
  bedrooms: { label: 'Bedrooms', kind: 'number' },
  visitDate: { label: 'Visit date', kind: 'date' },
  city: { label: 'City', kind: 'text' },
  monthlyQuantity: { label: 'Monthly quantity', kind: 'number' },
  creditDays: { label: 'Credit days', kind: 'number' },
  service: { label: 'Service needed', kind: 'text' },
  startDate: { label: 'Start date', kind: 'date' },
  eventDate: { label: 'Event date', kind: 'date' },
  guests: { label: 'Guests', kind: 'number' },
  menu: { label: 'Menu', kind: 'text' },
} as const satisfies Record<string, Preset>;
export type CrmPresetKey = keyof typeof CRM_PRESET_FIELDS;
export const isPresetField = (key: string): key is CrmPresetKey => key in CRM_PRESET_FIELDS;

/** Labels the deal form always has, so a field of the company can't take them. */
export const CRM_CORE_LABELS = ['Deal', 'Customer', 'Expected value', 'Who', 'About this deal'];

export const CRM_LIMITS = {
  fields: 20,
  onCard: 4,
  options: 30,
  stages: 12,
  words: 30,
} as const;

/** One field of the deal form, as the company set it up. */
export interface CrmField {
  key: string;
  label: string;
  kind: CrmAnyKind;
  options: string[];
  onCard: boolean;
  required: boolean;
  /** A field taken off the form keeps what was typed in it. Adding it again brings that back. */
  active: boolean;
}

export interface CrmTemplate {
  name: string;
  description: string;
  stages: string[];
  /** [key, on the card, must be filled] */
  fields: [string, boolean?, boolean?][];
  tags: string[];
  sources: string[];
  lostReasons: string[];
}

export const CRM_TEMPLATES = {
  general: {
    name: 'Any business',
    description: 'A simple start that suits most sales',
    stages: ['New', 'Qualified', 'Proposal'],
    fields: [
      ['contactName'],
      ['phone'],
      ['email'],
      ['closingDate', true],
      ['probability'],
      ['priority', true],
      ['source'],
      ['tags', true],
    ],
    tags: ['Hot', 'Repeat customer', 'Big order'],
    sources: ['Website', 'Phone call', 'Walk-in', 'Referral'],
    lostReasons: ['Too expensive', 'Chose someone else', 'Bad timing', 'No reply'],
  },
  shop: {
    name: 'Clothing & shops',
    description: 'Boutiques, tailors, shoe and gift shops',
    stages: ['New enquiry', 'Visited the shop', 'Trying sizes', 'Order placed'],
    fields: [
      ['contactName'],
      ['phone', false, true],
      ['size', true],
      ['colour'],
      ['occasion', true],
      ['deliveryDate', true],
      ['budget'],
      ['source'],
      ['tags', true],
    ],
    tags: ['Wedding', 'Eid', 'Bulk order', 'Returning customer'],
    sources: ['Walk-in', 'Instagram', 'WhatsApp', 'Referral'],
    lostReasons: ['Too expensive', 'Size not available', 'Bought elsewhere', 'No reply'],
  },
  factory: {
    name: 'Factory',
    description: 'Makers and manufacturers',
    stages: ['Enquiry', 'Requirements', 'Sample sent', 'Quotation sent', 'Negotiation'],
    fields: [
      ['contactName'],
      ['product', true, true],
      ['quantity', true, true],
      ['material'],
      ['sampleSent', true],
      ['closingDate', true],
      ['email'],
      ['phone'],
      ['source'],
      ['tags'],
    ],
    tags: ['Export', 'Repeat buyer', 'Urgent', 'Custom design'],
    sources: ['Trade fair', 'Website', 'Agent', 'Referral'],
    lostReasons: ['Price too high', 'Delivery takes too long', 'Sample rejected', 'Chose another factory'],
  },
  wholesale: {
    name: 'Wholesale',
    description: 'Distributors and suppliers to shops',
    stages: ['New lead', 'Price list sent', 'First order talk', 'Trial order'],
    fields: [
      ['contactName'],
      ['city', true],
      ['monthlyQuantity', true],
      ['creditDays', true],
      ['product'],
      ['phone', false, true],
      ['source'],
      ['tags', true],
    ],
    tags: ['Retailer', 'Distributor', 'Key account'],
    sources: ['Sales visit', 'Phone call', 'Trade fair', 'Referral'],
    lostReasons: ['Price', 'Credit terms', 'Out of stock', 'Chose another supplier'],
  },
  services: {
    name: 'Services',
    description: 'Agencies, consultants and freelancers',
    stages: ['New lead', 'Discovery call', 'Proposal sent', 'Negotiation'],
    fields: [
      ['contactName'],
      ['service', true, true],
      ['budget', true],
      ['startDate'],
      ['closingDate', true],
      ['email', false, true],
      ['phone'],
      ['source', true],
      ['tags'],
    ],
    tags: ['Monthly retainer', 'One-off project', 'Urgent'],
    sources: ['Website', 'LinkedIn', 'Referral', 'Event'],
    lostReasons: ['Budget', 'Timing', 'Chose another agency', 'No reply'],
  },
  realestate: {
    name: 'Real estate',
    description: 'Agents, builders and rentals',
    stages: ['New enquiry', 'Viewing booked', 'Viewed', 'Offer made', 'Paperwork'],
    fields: [
      ['contactName'],
      ['propertyType', true, true],
      ['bedrooms', true],
      ['budget', true],
      ['city'],
      ['visitDate', true],
      ['phone', false, true],
      ['source'],
      ['tags'],
    ],
    tags: ['Buy', 'Rent', 'Investor'],
    sources: ['Property website', 'Walk-in', 'Signboard', 'Referral'],
    lostReasons: ['Over budget', 'Location', 'Bought elsewhere', 'Not serious'],
  },
  events: {
    name: 'Restaurant & events',
    description: 'Catering, banquet halls and venues',
    stages: ['Enquiry', 'Menu tasting', 'Quote sent', 'Advance paid'],
    fields: [
      ['contactName'],
      ['eventDate', true, true],
      ['guests', true, true],
      ['menu', true],
      ['budget'],
      ['phone', false, true],
      ['source'],
      ['tags', true],
    ],
    tags: ['Wedding', 'Company event', 'Birthday'],
    sources: ['Walk-in', 'Phone call', 'Instagram', 'Referral'],
    lostReasons: ['Date not free', 'Price', 'Chose another venue', 'No reply'],
  },
  blank: {
    name: 'Start blank',
    description: 'Only the basics. Build the rest yourself',
    stages: ['New'],
    fields: [['contactName'], ['phone'], ['email']],
    tags: [],
    sources: [],
    lostReasons: ['No reply'],
  },
} satisfies Record<string, CrmTemplate>;
export type CrmTemplateKey = keyof typeof CRM_TEMPLATES;
export const CRM_TEMPLATE_KEYS = Object.keys(CRM_TEMPLATES) as CrmTemplateKey[];

/** The ready CRM for the business type picked at sign-up. */
export const crmTemplateFor = (industry: string | null | undefined): CrmTemplateKey =>
  (
    ({
      retail: 'shop',
      manufacturing: 'factory',
      distribution: 'wholesale',
      services: 'services',
      hospitality: 'events',
    }) as Record<string, CrmTemplateKey>
  )[industry ?? ''] ?? 'general';

/** The label and kind of a builtin or ready-made field. */
export function knownField(key: string): { label: string; kind: CrmAnyKind; options: string[] } | null {
  if (isBuiltinField(key)) return { ...CRM_BUILTIN_FIELDS[key], options: [] };
  if (isPresetField(key)) {
    const preset: Preset = CRM_PRESET_FIELDS[key];
    return { label: preset.label, kind: preset.kind, options: [...(preset.options ?? [])] };
  }
  return null;
}

/** The fields of a ready setup, as they are saved. */
export const templateFields = (key: CrmTemplateKey): CrmField[] =>
  (CRM_TEMPLATES[key].fields as CrmTemplate['fields']).map(
    ([fieldKey, onCard = false, required = false]) => ({
      key: fieldKey,
      ...knownField(fieldKey)!,
      onCard,
      required,
      active: true,
    }),
  );

// ---------- values of the company's own fields ----------

export type CrmValue = string | number | boolean;

/**
 * Checks one value of a company field and returns it cleaned, or an error to show.
 * Money is kept to the cent and dates as "2026-12-31".
 */
export function checkCrmValue(
  field: Pick<CrmField, 'label' | 'kind' | 'options'>,
  value: unknown,
): { value: CrmValue } | { error: string } {
  const { label, kind } = field;
  switch (kind) {
    case 'text': {
      if (typeof value !== 'string') return { error: `${label} must be text` };
      const text = value.trim();
      if (text.length > 500) return { error: `${label} can be up to 500 characters` };
      return { value: text };
    }
    case 'number':
    case 'money': {
      const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
      if (typeof n !== 'number' || !Number.isFinite(n)) return { error: `${label} must be a number` };
      if (Math.abs(n) > 1e12) return { error: `${label} is too big` };
      if (kind === 'money' && n < 0) return { error: `${label} can't be below zero` };
      return { value: kind === 'money' ? Math.round(n * 100) / 100 : n };
    }
    case 'date': {
      const ok = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
      const day = ok ? new Date(`${value}T00:00:00Z`) : null;
      if (!day || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value)
        return { error: `${label} must be a date` };
      return { value };
    }
    case 'list': {
      if (typeof value !== 'string' || !field.options.includes(value))
        return { error: `Pick one of the choices for ${label}` };
      return { value };
    }
    case 'yesno':
      if (typeof value !== 'boolean') return { error: `${label} must be yes or no` };
      return { value };
    default:
      return { error: `${label} can't be set this way` };
  }
}

/** Empty means not filled in: no value, blank text, or no tags. */
export const isEmptyValue = (value: unknown) =>
  value === null ||
  value === undefined ||
  (typeof value === 'string' && value.trim() === '') ||
  (Array.isArray(value) && value.length === 0);

// ---------- what the setup page sends ----------

const word = (max: number) => z.string().trim().min(1).max(max);
const words = (max: number) =>
  z
    .array(word(max))
    .max(CRM_LIMITS.words)
    .refine((list) => new Set(list.map((w) => w.toLowerCase())).size === list.length, {
      message: 'Each one can be in the list once',
    });

export const crmFieldInputSchema = z.object({
  /** Left out for a field the company makes now. */
  key: z
    .string()
    .regex(/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/)
    .optional(),
  label: word(40),
  kind: z.string().max(20),
  options: z.array(word(40)).max(CRM_LIMITS.options).default([]),
  onCard: z.boolean().default(false),
  required: z.boolean().default(false),
});
export type CrmFieldInput = z.input<typeof crmFieldInputSchema>;

export const crmSetupSchema = z.object({
  template: z.enum(CRM_TEMPLATE_KEYS as [CrmTemplateKey, ...CrmTemplateKey[]]),
  /** The open stages in order. Won always comes after them. */
  stages: z
    .array(z.object({ id: z.uuid().optional(), name: word(60) }))
    .min(1, 'Keep at least one stage before Won')
    .max(CRM_LIMITS.stages),
  /** Where the deals of a stage that is taken away go: stage id -> stage id. */
  moves: z.record(z.uuid(), z.uuid()).default({}),
  fields: z.array(crmFieldInputSchema).max(CRM_LIMITS.fields),
  tags: words(30),
  sources: words(30),
  lostReasons: words(60),
});
export type CrmSetupInput = z.input<typeof crmSetupSchema>;

export const renameStageSchema = z.object({ name: word(60) });
export const stageOrderSchema = z.object({ ids: z.array(z.uuid()).min(1).max(CRM_LIMITS.stages) });
export const removeStageSchema = z.object({ moveTo: z.uuid().optional() });
