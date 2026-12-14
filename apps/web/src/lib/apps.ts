import { MODULE_MAP, type ModuleKey } from '@oboo/shared';

const ROUTES: Partial<Record<ModuleKey, string>> = {
  contacts: '/contacts',
  products: '/products',
  crm: '/crm',
  sales: '/sales',
  inventory: '/inventory',
  purchase: '/purchase',
  accounting: '/accounting',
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
