import { MODULE_MAP, type ModuleKey } from '@oboo/shared';
import { Lock } from 'lucide-react';
import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { AppShell } from './components/AppShell';
import { Button, EmptyState, PageLoader } from './components/ui';
import { useSession } from './lib/session';
import { Login } from './pages/auth/Login';
import { Signup } from './pages/auth/Signup';
import { Home } from './pages/Home';

/** Each app is its own chunk, so users only download the apps they open. */
function page<T, K extends keyof T>(load: () => Promise<T>, name: K) {
  return lazy(async () => ({ default: (await load())[name] as T[K] & ComponentType<any> }));
}
const Accounting = page(() => import('./pages/accounting/Accounting'), 'Accounting');
const InvoiceDetail = page(() => import('./pages/accounting/InvoiceDetail'), 'InvoiceDetail');
const Landing = page(() => import('./pages/landing/Landing'), 'Landing');
const Contacts = page(() => import('./pages/contacts/Contacts'), 'Contacts');
const Pipeline = page(() => import('./pages/crm/Pipeline'), 'Pipeline');
const Inventory = page(() => import('./pages/inventory/Inventory'), 'Inventory');
const OrderDetail = page(() => import('./pages/orders/OrderDetail'), 'OrderDetail');
const OrdersList = page(() => import('./pages/orders/OrdersList'), 'OrdersList');
const PlannedApp = page(() => import('./pages/PlannedApp'), 'PlannedApp');
const Products = page(() => import('./pages/products/Products'), 'Products');
const Settings = page(() => import('./pages/settings/Settings'), 'Settings');
const SetupWizard = page(() => import('./pages/setup/SetupWizard'), 'SetupWizard');

function RequireSession() {
  const { me, loading } = useSession();
  const { pathname } = useLocation();
  if (loading) return <PageLoader />;
  // "/" is the public homepage for guests and the home screen for everyone else.
  if (!me) return pathname === '/' ? <Landing /> : <Navigate to="/login" replace />;
  if (me.tenant && !me.tenant.setupCompleted && pathname !== '/setup')
    return <Navigate to="/setup" replace />;
  return <Outlet />;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { me, loading } = useSession();
  if (loading) return <PageLoader />;
  return me ? <Navigate to="/" replace /> : <>{children}</>;
}

/** Server enforces this too; here we show a friendly screen instead of an error. */
function ModuleGate({ module, children }: { module: ModuleKey; children: ReactNode }) {
  const { has, can } = useSession();
  if (has(module)) return <>{children}</>;
  return (
    <EmptyState
      icon={<Lock className="size-5" />}
      title={`${MODULE_MAP[module].name} is not installed`}
      text="Install it from Settings to start using it. Your data is kept if you remove an app later."
      action={
        can('modules.manage') ? (
          <Link to="/settings">
            <Button>Open app settings</Button>
          </Link>
        ) : undefined
      }
    />
  );
}

export function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route
          path="/login"
          element={
            <GuestOnly>
              <Login />
            </GuestOnly>
          }
        />
        <Route
          path="/signup"
          element={
            <GuestOnly>
              <Signup />
            </GuestOnly>
          }
        />
        <Route element={<RequireSession />}>
          <Route path="/setup" element={<SetupWizard />} />
          <Route element={<AppShell />}>
            <Route index element={<Home />} />
            <Route
              path="/contacts"
              element={
                <ModuleGate module="contacts">
                  <Contacts />
                </ModuleGate>
              }
            />
            <Route
              path="/products"
              element={
                <ModuleGate module="products">
                  <Products />
                </ModuleGate>
              }
            />
            <Route
              path="/crm"
              element={
                <ModuleGate module="crm">
                  <Pipeline />
                </ModuleGate>
              }
            />
            <Route
              path="/sales"
              element={
                <ModuleGate module="sales">
                  <OrdersList kind="sales" />
                </ModuleGate>
              }
            />
            <Route
              path="/sales/:id"
              element={
                <ModuleGate module="sales">
                  <OrderDetail kind="sales" />
                </ModuleGate>
              }
            />
            <Route
              path="/purchase"
              element={
                <ModuleGate module="purchase">
                  <OrdersList kind="purchase" />
                </ModuleGate>
              }
            />
            <Route
              path="/purchase/:id"
              element={
                <ModuleGate module="purchase">
                  <OrderDetail kind="purchase" />
                </ModuleGate>
              }
            />
            <Route
              path="/inventory"
              element={
                <ModuleGate module="inventory">
                  <Inventory />
                </ModuleGate>
              }
            />
            <Route
              path="/accounting"
              element={
                <ModuleGate module="accounting">
                  <Accounting />
                </ModuleGate>
              }
            />
            <Route
              path="/accounting/invoices/:id"
              element={
                <ModuleGate module="accounting">
                  <InvoiceDetail />
                </ModuleGate>
              }
            />
            <Route path="/apps/:key" element={<PlannedApp />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
