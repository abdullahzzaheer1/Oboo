/**
 * The module catalog. Every app a tenant can install is described here once; the API uses it
 * for dependency resolution and permission names, the web app for the setup wizard and launcher.
 *
 * `status: 'available'` - implemented and usable.
 * `status: 'planned'`   - can be selected in the wizard (so the workspace is shaped correctly from
 *                         day one), opens a roadmap page until its phase ships.
 */

export const MODULE_KEYS = [
  'contacts',
  'products',
  'crm',
  'sales',
  'inventory',
  'purchase',
  'accounting',
  'manufacturing',
  'hr',
  'projects',
  'helpdesk',
  'pos',
  'website',
] as const;

export type ModuleKey = (typeof MODULE_KEYS)[number];

export type ModuleCategory = 'Foundation' | 'Sales' | 'Operations' | 'Finance' | 'People' | 'Services';

export interface ModuleManifest {
  key: ModuleKey;
  name: string;
  tagline: string;
  category: ModuleCategory;
  depends: ModuleKey[];
  status: 'available' | 'planned';
  /** Roadmap phase in which the module is (or will be) delivered. */
  phase: number;
  /** Core modules are always installed and cannot be removed. */
  core?: boolean;
  features: string[];
}

export const MODULES: readonly ModuleManifest[] = [
  {
    key: 'contacts',
    name: 'Contacts',
    tagline: 'Customers, vendors and people in one address book',
    category: 'Foundation',
    depends: [],
    status: 'available',
    phase: 1,
    core: true,
    features: ['Companies and individuals', 'Customer / vendor flags', 'Search and archive'],
  },
  {
    key: 'products',
    name: 'Products',
    tagline: 'Catalog, prices, costs and taxes',
    category: 'Foundation',
    depends: [],
    status: 'available',
    phase: 1,
    features: [
      'Storable, consumable and service products',
      'Sale price, cost and tax rate',
      'SKU uniqueness',
    ],
  },
  {
    key: 'crm',
    name: 'CRM',
    tagline: 'Track leads and win more deals',
    category: 'Sales',
    depends: ['contacts'],
    status: 'available',
    phase: 2,
    features: [
      'Drag-and-drop pipeline',
      'Expected revenue and probability',
      'Won / lost tracking',
      'Lead to quotation',
    ],
  },
  {
    key: 'sales',
    name: 'Sales',
    tagline: 'Quotations, orders and invoicing hand-off',
    category: 'Sales',
    depends: ['contacts', 'products'],
    status: 'available',
    phase: 2,
    features: ['Quotations with tax', 'Order confirmation', 'Delivery and invoice status'],
  },
  {
    key: 'inventory',
    name: 'Inventory',
    tagline: 'Warehouses, stock levels and transfers',
    category: 'Operations',
    depends: ['products'],
    status: 'available',
    phase: 3,
    features: [
      'Receipts and deliveries',
      'Stock adjustments',
      'Negative-stock protection',
      'Full move history',
    ],
  },
  {
    key: 'purchase',
    name: 'Purchase',
    tagline: 'Purchase orders and vendor management',
    category: 'Operations',
    depends: ['contacts', 'products'],
    status: 'available',
    phase: 3,
    features: ['Purchase orders', 'Automatic receipts', 'Vendor bills'],
  },
  {
    key: 'accounting',
    name: 'Accounting',
    tagline: 'Invoices, payments and double-entry books',
    category: 'Finance',
    depends: ['contacts'],
    status: 'available',
    phase: 4,
    features: [
      'Customer invoices and vendor bills',
      'Payments',
      'Balanced journal entries (DB-enforced)',
      'Trial balance',
    ],
  },
  {
    key: 'manufacturing',
    name: 'Manufacturing',
    tagline: 'Recipes of parts, and orders that turn them into products',
    category: 'Operations',
    depends: ['inventory'],
    status: 'available',
    phase: 6,
    features: [
      'Recipes (bills of materials)',
      'Manufacturing orders',
      'Parts taken from stock',
      'Shortages shown before you start',
    ],
  },
  {
    key: 'hr',
    name: 'Employees',
    tagline: 'Your team: who does what, in which department',
    category: 'People',
    depends: [],
    status: 'available',
    phase: 5,
    features: ['Employee records', 'Departments', 'Who left and when they started'],
  },
  {
    key: 'projects',
    name: 'Projects',
    tagline: 'Plan work on a board of tasks',
    category: 'Services',
    depends: ['contacts'],
    status: 'available',
    phase: 5,
    features: ['Projects for customers', 'Task boards: to do, doing, done', 'Who does what, by when'],
  },
  {
    key: 'helpdesk',
    name: 'Helpdesk',
    tagline: 'Customer problems, from new to solved',
    category: 'Services',
    depends: ['contacts'],
    status: 'available',
    phase: 5,
    features: ['Numbered tickets', 'Priority and who handles it', 'New, open and solved'],
  },
  {
    key: 'pos',
    name: 'Point of Sale',
    tagline: 'A quick counter sale: tap products, take the money',
    category: 'Sales',
    depends: ['sales', 'inventory'],
    status: 'available',
    phase: 7,
    features: [
      'Touch-friendly checkout',
      'Cash or card',
      'Stock taken out at once',
      "Today's sales and takings",
    ],
  },
  {
    key: 'website',
    name: 'Website',
    tagline: 'Your own website, built by dragging blocks',
    category: 'Sales',
    depends: ['contacts'],
    status: 'available',
    phase: 7,
    features: [
      'Drag-and-drop page builder',
      'Products shown live from your catalogue',
      'Contact form that fills your CRM',
    ],
  },
];

export const MODULE_MAP: Readonly<Record<ModuleKey, ModuleManifest>> = Object.fromEntries(
  MODULES.map((m) => [m.key, m]),
) as Record<ModuleKey, ModuleManifest>;

export const CORE_MODULES: ModuleKey[] = MODULES.filter((m) => m.core).map((m) => m.key);

export function isModuleKey(value: string): value is ModuleKey {
  return (MODULE_KEYS as readonly string[]).includes(value);
}
