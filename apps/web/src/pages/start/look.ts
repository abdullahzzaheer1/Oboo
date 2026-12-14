import type { ModuleKey } from '@oboo/shared';

const drawings = import.meta.glob<string>('../landing/art/{sana,trades/*}.svg', {
  eager: true,
  import: 'default',
});
/** The address of a drawing in landing/art, such as "trades/baker". */
export const art = (name: string) => drawings[`../landing/art/${name}.svg`];

interface AppLook {
  /** The heading it is listed under. */
  group: 'sell' | 'make' | 'money' | 'team';
  /** Who stands in its window. They are drawings, not real staff. */
  person: string;
}

export const APP_LOOK: Record<ModuleKey, AppLook> = {
  contacts: { group: 'money', person: 'trades/bookseller' },
  products: { group: 'make', person: 'trades/potter' },
  crm: { group: 'sell', person: 'trades/florist' },
  sales: { group: 'sell', person: 'sana' },
  inventory: { group: 'make', person: 'trades/carpenter' },
  purchase: { group: 'make', person: 'trades/grocer' },
  accounting: { group: 'money', person: 'trades/jeweller' },
  manufacturing: { group: 'make', person: 'trades/mechanic' },
  hr: { group: 'team', person: 'trades/barista' },
  projects: { group: 'team', person: 'trades/electrician' },
  helpdesk: { group: 'team', person: 'trades/pharmacist' },
  pos: { group: 'sell', person: 'trades/baker' },
  website: { group: 'sell', person: 'trades/tailor' },
};

/** A picture for each industry in packages/shared. */
export const BUSINESS_ART: Record<string, string> = {
  retail: 'trades/grocer-work',
  manufacturing: 'trades/mechanic-work',
  distribution: 'trades/carpenter-work',
  services: 'trades/bookseller-work',
  hospitality: 'trades/barista-work',
  custom: 'trades/florist-work',
};
