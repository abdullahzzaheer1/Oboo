import { MODULE_MAP } from '@oboo/shared';
import { Building, ChevronDown, LayoutGrid, LogOut, Settings, Store } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { appForPath, appPath } from '../lib/apps';
import { useOutsideClose } from '../lib/hooks';
import { useSession } from '../lib/session';
import { AppIcon } from './AppIcon';
import { AppHelper } from './assistant/AppHelper';
import { LogoMark } from './Logo';
import { SampleStrip, useSwitchCompany } from './sample/Sample';
import { MyFollowUps } from './screens/MyFollowUps';
import '../pages/landing/brush.css';
import './screens/screens.css';
import { cx } from './ui';

function AppSwitcher() {
  const { me } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
        aria-label="Switch app"
      >
        <LayoutGrid className="size-5" />
      </button>
      {open && (
        <div className="absolute left-0 top-11 z-40 grid w-80 grid-cols-3 gap-1 rounded-2xl border border-neutral-200 bg-white p-3 shadow-lift">
          {me?.modules.map((key) => (
            <Link
              key={key}
              to={appPath(key)}
              onClick={() => setOpen(false)}
              className="flex flex-col items-center gap-1.5 rounded-xl p-2 text-center text-xs text-neutral-700 hover:bg-brand-50"
            >
              <AppIcon moduleKey={key} />
              {MODULE_MAP[key].name}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { me, logout, can } = useSession();
  const navigate = useNavigate();
  const switchCompany = useSwitchCompany();
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(open, () => setOpen(false));
  if (!me) return null;
  const switchTo = async (tenantId: string) => {
    setOpen(false);
    await switchCompany(tenantId);
  };
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 hover:bg-neutral-100"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">
          {me.user.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="hidden text-left sm:block">
          <span className="block text-sm font-medium leading-tight text-neutral-900">{me.user.name}</span>
          <span className="block text-xs leading-tight text-neutral-500">{me.tenant?.name}</span>
        </span>
        <ChevronDown className="size-4 text-neutral-400" />
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-40 w-64 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lift">
          {me.companies.length > 1 && (
            <div className="border-b border-neutral-100 pb-1.5">
              <p className="px-2.5 py-1 text-xs font-medium uppercase tracking-wide text-neutral-400">
                Companies
              </p>
              {me.companies.map((c) => (
                <button
                  key={c.id}
                  onClick={() => switchTo(c.id)}
                  className={cx(
                    'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-brand-50',
                    c.id === me.tenant?.id && 'font-medium text-brand-800',
                  )}
                >
                  {c.sample ? (
                    <Store className="size-4 text-amber-700" aria-hidden />
                  ) : (
                    <Building className="size-4" aria-hidden />
                  )}
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  {c.sample && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                      Made up
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          {can('settings.manage') && (
            <Link
              to="/settings"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-neutral-700 hover:bg-brand-50"
            >
              <Settings className="size-4" /> Settings
            </Link>
          )}
          <button
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-neutral-700 hover:bg-brand-50"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function AppShell() {
  const { pathname } = useLocation();
  const current = appForPath(pathname);
  const { me } = useSession();
  return (
    <div className="screens min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-neutral-200/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4">
          <AppSwitcher />
          <Link to="/" className="flex items-center gap-2 pr-2" aria-label="Home">
            <LogoMark className="size-7" />
          </Link>
          <nav className="flex min-w-0 flex-1 items-center text-sm">
            {current ? (
              <span className="truncate font-semibold text-neutral-900">{MODULE_MAP[current].name}</span>
            ) : (
              <NavLink to="/" end className="truncate font-semibold text-neutral-900">
                {me?.tenant?.name ?? 'Home'}
              </NavLink>
            )}
          </nav>
          <AppHelper />
          <MyFollowUps />
          <UserMenu />
        </div>
      </header>
      <SampleStrip />
      <main className="mx-auto max-w-7xl px-4 pb-10 pt-5">
        <Outlet />
      </main>
    </div>
  );
}
