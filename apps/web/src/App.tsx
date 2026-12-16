import { MODULE_MAP, type ModuleKey } from '@oboo/shared';
import { Lock } from 'lucide-react';
import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { AppShell } from './components/AppShell';
import { Button, EmptyState, PageLoader } from './components/ui';
import { useSession } from './lib/session';

/** Each app is its own chunk, so users only download the apps they open. */
function page<T, K extends keyof T>(load: () => Promise<T>, name: K) {
  return lazy(async () => ({ default: (await load())[name] as T[K] & ComponentType<any> }));
}
const Accounting = page(() => import('./pages/accounting/Accounting'), 'Accounting');
const Home = page(() => import('./pages/home/Home'), 'Home');
const InvoiceDetail = page(() => import('./pages/accounting/InvoiceDetail'), 'InvoiceDetail');
const Landing = page(() => import('./pages/landing/Landing'), 'Landing');
const Login = page(() => import('./pages/start/Login'), 'Login');
const Start = page(() => import('./pages/start/Start'), 'Start');
const ContactPage = page(() => import('./pages/contacts/ContactPage'), 'ContactPage');
const Contacts = page(() => import('./pages/contacts/Contacts'), 'Contacts');
const Crm = page(() => import('./pages/crm/Crm'), 'Crm');
const DealPage = page(() => import('./pages/crm/DealPage'), 'DealPage');
const CrmSetupPage = page(() => import('./pages/crm/Setup'), 'CrmSetupPage');
const CrmReports = page(() => import('./pages/crm/Reports'), 'CrmReports');
const Inventory = page(() => import('./pages/inventory/Inventory'), 'Inventory');
const OrderDetail = page(() => import('./pages/orders/OrderDetail'), 'OrderDetail');
const OrdersList = page(() => import('./pages/orders/OrdersList'), 'OrdersList');
const PriceLists = page(() => import('./pages/orders/PriceLists'), 'PriceLists');
const PlannedApp = page(() => import('./pages/PlannedApp'), 'PlannedApp');
const ProductPage = page(() => import('./pages/products/ProductPage'), 'ProductPage');
const Products = page(() => import('./pages/products/Products'), 'Products');
const Settings = page(() => import('./pages/settings/Settings'), 'Settings');
const TransferPage = page(() => import('./pages/inventory/TransferPage'), 'TransferPage');
const Website = page(() => import('./pages/website/Website'), 'Website');
const Employees = page(() => import('./pages/work/Employees'), 'Employees');
const Projects = page(() => import('./pages/work/Projects'), 'Projects');
const ProjectBoard = page(() => import('./pages/work/Projects'), 'ProjectBoard');
const Helpdesk = page(() => import('./pages/work/Helpdesk'), 'Helpdesk');
const Manufacturing = page(() => import('./pages/make/Manufacturing'), 'Manufacturing');
const Pos = page(() => import('./pages/make/Pos'), 'Pos');
const ForgotPage = page(() => import('./pages/start/Access'), 'ForgotPage');
const ResetPage = page(() => import('./pages/start/Access'), 'ResetPage');
const JoinPage = page(() => import('./pages/start/Access'), 'JoinPage');
const Mailbox = page(() => import('./pages/start/Mailbox'), 'Mailbox');
const TwoFactorRequired = page(() => import('./pages/start/TwoFactorRequired'), 'TwoFactorRequired');
const PageEditor = page(() => import('./pages/website/PageEditor'), 'PageEditor');
const PublicSite = page(() => import('./pages/website/PublicSite'), 'PublicSite');

function RequireSession() {
  const { me, loading } = useSession();
  const { pathname } = useLocation();
  if (loading) return <PageLoader />;
  // "/" is the public homepage for guests and the home screen for everyone else.
  if (!me) return pathname === '/' ? <Landing /> : <Navigate to="/login" replace />;
  if (me.tenant && !me.tenant.setupCompleted && pathname !== '/setup')
    return <Navigate to="/setup" replace />;
  // The company asks for 2-step sign-in: nothing else opens until it is on.
  if (me.twoFactorSetupRequired) return <TwoFactorRequired />;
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

/** The pages of the apps. A company without the app sees how to get it instead. */
const APP_PAGES: [module: ModuleKey, path: string, element: ReactNode][] = [
  ['contacts', '/contacts', <Contacts />],
  ['contacts', '/contacts/:id', <ContactPage />],
  ['products', '/products', <Products />],
  ['products', '/products/:id', <ProductPage />],
  ['crm', '/crm', <Crm />],
  ['crm', '/crm/setup', <CrmSetupPage />],
  ['crm', '/crm/reports', <CrmReports />],
  ['crm', '/crm/:id', <DealPage />],
  ['sales', '/sales', <OrdersList kind="sales" />],
  ['sales', '/sales/prices', <PriceLists />],
  ['sales', '/sales/:id', <OrderDetail kind="sales" />],
  ['purchase', '/purchase', <OrdersList kind="purchase" />],
  ['purchase', '/purchase/:id', <OrderDetail kind="purchase" />],
  ['inventory', '/inventory', <Inventory />],
  ['inventory', '/inventory/transfers/:id', <TransferPage />],
  ['accounting', '/accounting', <Accounting />],
  ['accounting', '/accounting/invoices/:id', <InvoiceDetail />],
  ['website', '/website', <Website />],
  ['website', '/website/pages/:id', <PageEditor />],
  ['hr', '/hr', <Employees />],
  ['projects', '/projects', <Projects />],
  ['projects', '/projects/:id', <ProjectBoard />],
  ['helpdesk', '/helpdesk', <Helpdesk />],
  ['manufacturing', '/manufacturing', <Manufacturing />],
  ['pos', '/pos', <Pos />],
];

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
          path="/forgot"
          element={
            <GuestOnly>
              <ForgotPage />
            </GuestOnly>
          }
        />
        {/* Links from emails open signed in or not: they say what to do in each case. */}
        <Route path="/reset" element={<ResetPage />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/mailbox" element={<Mailbox />} />
        {/* Company websites are open to everyone, signed in or not. */}
        <Route path="/site/:address" element={<PublicSite />} />
        <Route path="/site/:address/:page" element={<PublicSite />} />
        {/* Not GuestOnly: it stays on screen while the new account signs in and its workspace opens. */}
        <Route path="/signup" element={<Start />} />
        <Route element={<RequireSession />}>
          <Route path="/setup" element={<Start />} />
          <Route element={<AppShell />}>
            <Route index element={<Home />} />
            {APP_PAGES.map(([module, path, element]) => (
              <Route
                key={path}
                path={path}
                // The key gives every app a page of its own, also when two apps share one component.
                element={
                  <ModuleGate key={path} module={module}>
                    {element}
                  </ModuleGate>
                }
              />
            ))}
            <Route path="/apps/:key" element={<PlannedApp />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
