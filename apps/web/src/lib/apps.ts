import { MODULE_MAP, type ModuleKey } from '@oboo/shared';

const ROUTES: Partial<Record<ModuleKey, string>> = {
  contacts: '/contacts',
  products: '/products',
  crm: '/crm',
  sales: '/sales',
  inventory: '/inventory',
  purchase: '/purchase',
  accounting: '/accounting',
  website: '/website',
  hr: '/hr',
  projects: '/projects',
  helpdesk: '/helpdesk',
  manufacturing: '/manufacturing',
  pos: '/pos',
};

/** A pale colour for each app, for the surface its icon stands on. */
export const APP_TINT: Record<ModuleKey, string> = {
  contacts: '#dceafa',
  products: '#fff0c4',
  crm: '#fbe0ea',
  sales: '#ffe2d0',
  inventory: '#d2eee9',
  purchase: '#fff0e4',
  accounting: '#e4eff9',
  manufacturing: '#ffe2d0',
  hr: '#fdeaf1',
  projects: '#e0f3f0',
  helpdesk: '#dceafa',
  pos: '#fff0c4',
  website: '#d2eee9',
};

export function appPath(key: ModuleKey): string {
  return MODULE_MAP[key].status === 'available' ? (ROUTES[key] ?? `/apps/${key}`) : `/apps/${key}`;
}

/** Which app a URL belongs to (for the top bar). */
export function appForPath(pathname: string): ModuleKey | null {
  const first = pathname.split('/')[1];
  if (first === 'apps') return (pathname.split('/')[2] as ModuleKey) ?? null;
  const match = Object.entries(ROUTES).find(([, path]) => path === `/${first}`);
  return (match?.[0] as ModuleKey) ?? null;
}
