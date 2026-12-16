import type { ModuleKey } from '@oboo/shared';
import { accountingModule } from './accounting';
import { bridges } from './bridges';
import { contactsModule } from './contacts';
import { crmModule } from './crm';
import { helpdeskModule } from './helpdesk';
import { manufacturingModule } from './manufacturing';
import { posModule } from './pos';
import { hrModule } from './hr';
import { inventoryModule } from './inventory';
import { productsModule } from './products';
import { projectsModule } from './projects';
import { purchaseModule } from './purchase';
import { salesModule } from './sales';
import { websiteModule } from './website';
import type { ServerModule } from './types';

/**
 * Every server module, in registration order. To add an app: implement a ServerModule in
 * src/modules/<key>/, add it here, mark it `status: 'available'` in the shared catalog.
 * Planned catalog entries have no server module yet; installing them only records the choice.
 */
export const serverModules: ServerModule[] = [
  contactsModule,
  productsModule,
  crmModule,
  salesModule,
  inventoryModule,
  purchaseModule,
  accountingModule,
  websiteModule,
  hrModule,
  projectsModule,
  helpdeskModule,
  manufacturingModule,
  posModule,
  ...bridges,
];

export const appModules = new Map<ModuleKey, ServerModule>(
  serverModules
    .filter((m) => m.requires.length === 1 && m.requires[0] === m.key)
    .map((m) => [m.key as ModuleKey, m]),
);
