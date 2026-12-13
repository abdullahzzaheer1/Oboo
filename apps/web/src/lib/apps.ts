import { MODULE_MAP, type ModuleKey } from '@oboo/shared';
import {
  Factory,
  FolderKanban,
  Globe,
  IdCard,
  Landmark,
  LifeBuoy,
  Package,
  ShoppingCart,
  Store,
  Target,
  Truck,
  Users,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';

export const APP_ICONS: Record<ModuleKey, LucideIcon> = {
  contacts: Users,
  products: Package,
  crm: Target,
  sales: ShoppingCart,
  inventory: Warehouse,
  purchase: Truck,
  accounting: Landmark,
  manufacturing: Factory,
  hr: IdCard,
  projects: FolderKanban,
  helpdesk: LifeBuoy,
  pos: Store,
  website: Globe,
};

/** Tile gradients - all within the cyan/teal family to keep the brand calm and coherent. */
export const APP_TINTS: Record<ModuleKey, string> = {
  contacts: 'from-brand-500 to-brand-700',
  products: 'from-teal-400 to-teal-600',
  crm: 'from-brand-400 to-teal-600',
  sales: 'from-brand-600 to-brand-800',
  inventory: 'from-teal-500 to-brand-700',
  purchase: 'from-brand-400 to-brand-600',
  accounting: 'from-brand-700 to-brand-950',
  manufacturing: 'from-teal-600 to-teal-800',
  hr: 'from-brand-300 to-brand-600',
  projects: 'from-teal-400 to-brand-600',
  helpdesk: 'from-brand-500 to-teal-700',
  pos: 'from-teal-500 to-teal-700',
  website: 'from-brand-400 to-brand-700',
};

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
