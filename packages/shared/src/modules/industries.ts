import type { ModuleKey } from './catalog';

export interface IndustryTemplate {
  key: string;
  name: string;
  description: string;
  modules: ModuleKey[];
}

/** Starting points offered at sign-up. Users can freely add or remove apps afterwards. */
export const INDUSTRIES: readonly IndustryTemplate[] = [
  {
    key: 'retail',
    name: 'Retail & shops',
    description: 'Sell in store and online, keep shelves stocked.',
    modules: ['contacts', 'products', 'pos', 'sales', 'inventory', 'accounting', 'website'],
  },
  {
    key: 'manufacturing',
    name: 'Manufacturing',
    description: 'Buy materials, produce goods, ship orders.',
    modules: ['contacts', 'products', 'crm', 'sales', 'purchase', 'inventory', 'manufacturing', 'accounting'],
  },
  {
    key: 'distribution',
    name: 'Wholesale & distribution',
    description: 'Buy in bulk, manage warehouses, deliver to customers.',
    modules: ['contacts', 'products', 'crm', 'sales', 'purchase', 'inventory', 'accounting'],
  },
  {
    key: 'services',
    name: 'Professional services',
    description: 'Win clients, deliver projects, bill your time.',
    modules: ['contacts', 'crm', 'sales', 'projects', 'helpdesk', 'accounting', 'hr'],
  },
  {
    key: 'hospitality',
    name: 'Restaurants & hospitality',
    description: 'Fast checkout, ingredient stock, supplier orders.',
    modules: ['contacts', 'products', 'pos', 'inventory', 'purchase', 'accounting', 'hr'],
  },
  {
    key: 'custom',
    name: 'Start from scratch',
    description: 'Pick exactly the apps you need.',
    modules: ['contacts'],
  },
];

/** Suggested before someone picks their own. Every app in its set works today. */
export const DEFAULT_INDUSTRY = 'distribution';
