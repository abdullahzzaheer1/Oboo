/**
 * The sample company: a made-up pottery shop that an owner or admin opens to try every app, and removes again.
 * It is filled in steps, one request each, so the window that waits for it can tick them off truthfully.
 */
import type { ModuleKey } from './modules/catalog';

export const SAMPLE_NAME = 'Mitti Mugs (sample)';
export const SAMPLE_SHORT_NAME = 'Mitti Mugs';
/** Who may open and remove a sample company: only owners and admins match it. */
export const SAMPLE_PERMISSION = 'company.sample';

export const SAMPLE_STEPS = [
  { key: 'contacts', label: 'Customers and vendors' },
  { key: 'products', label: 'Products and stock' },
  { key: 'purchases', label: 'Purchases from vendors' },
  { key: 'deals', label: 'Deals in every stage' },
  { key: 'sales', label: 'Orders from the last 12 months' },
  { key: 'money', label: 'Deliveries, invoices and payments' },
  { key: 'notes', label: 'Notes and follow-ups' },
] as const;
export type SampleStepKey = (typeof SAMPLE_STEPS)[number]['key'];
export type SampleStep = (typeof SAMPLE_STEPS)[number];

/** The steps that make sense with these apps. Without Purchase there are no purchases, and so on. */
export function sampleSteps(modules: readonly string[]): SampleStep[] {
  const has = (key: ModuleKey) => modules.includes(key);
  return SAMPLE_STEPS.filter(({ key }) => {
    if (key === 'purchases') return has('purchase');
    if (key === 'deals') return has('crm');
    if (key === 'sales') return has('sales');
    if (key === 'money') return has('sales') && (has('inventory') || has('accounting'));
    return true;
  });
}

/** What the API says about the sample company of the signed-in person. */
export interface SampleState {
  id: string;
  name: string;
  /** The real company it was opened from. */
  originId: string;
  originName: string;
  steps: { key: SampleStepKey; label: string }[];
  done: number;
  ready: boolean;
  /** A step is being done right now, maybe in another tab. */
  busy: boolean;
}
