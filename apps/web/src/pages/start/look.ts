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
  /** The pale colour behind it once it is chosen. */
  tint: string;
}

export const APP_LOOK: Record<ModuleKey, AppLook> = {
  contacts: { group: 'money', person: 'trades/bookseller', tint: '#dceafa' },
  products: { group: 'make', person: 'trades/potter', tint: '#fff0c4' },
  crm: { group: 'sell', person: 'trades/florist', tint: '#fbe0ea' },
  sales: { group: 'sell', person: 'sana', tint: '#ffe2d0' },
  inventory: { group: 'make', person: 'trades/carpenter', tint: '#d2eee9' },
  purchase: { group: 'make', person: 'trades/grocer', tint: '#fff0e4' },
  accounting: { group: 'money', person: 'trades/jeweller', tint: '#e4eff9' },
  manufacturing: { group: 'make', person: 'trades/mechanic', tint: '#ffe2d0' },
  hr: { group: 'team', person: 'trades/barista', tint: '#fdeaf1' },
  projects: { group: 'team', person: 'trades/electrician', tint: '#e0f3f0' },
  helpdesk: { group: 'team', person: 'trades/pharmacist', tint: '#dceafa' },
  pos: { group: 'sell', person: 'trades/baker', tint: '#fff0c4' },
  website: { group: 'sell', person: 'trades/tailor', tint: '#d2eee9' },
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
