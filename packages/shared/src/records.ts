import type { ModuleKey } from './modules/catalog';

/**
 * The records that carry notes, follow-ups and a history, and the app each one belongs to. Reading and
 * writing them follows that app's permissions. The names are the ones used in the activity log.
 */
export const RECORD_APP = {
  contact: 'contacts',
  product: 'products',
  lead: 'crm',
  sale_order: 'sales',
  transfer: 'inventory',
  purchase_order: 'purchase',
  invoice: 'accounting',
} as const satisfies Record<string, ModuleKey>;

export type RecordType = keyof typeof RECORD_APP;
export const RECORD_TYPES = Object.keys(RECORD_APP) as [RecordType, ...RecordType[]];

export const FOLLOW_UP_KINDS = ['call', 'email', 'meeting', 'todo'] as const;
export type FollowUpKind = (typeof FOLLOW_UP_KINDS)[number];
