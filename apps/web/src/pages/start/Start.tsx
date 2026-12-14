import { DndContext, DragOverlay, MouseSensor, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import {
  CORE_MODULES,
  COUNTRY_CURRENCY,
  dependentsOf,
  MODULE_MAP,
  resolveSelection,
  type ModuleKey,
} from '@oboo/shared';
import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { AppIcon } from '../../components/AppIcon';
import { PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { useSession, type Me } from '../../lib/session';
import { useReducedMotion } from '../landing/motion/hooks';
import { firstChoice, saveChoice, startingSet } from './choice';
import { ChooseApps } from './ChooseApps';
import { DetailsForm, deviceCountry, deviceTimeZone, type Details } from './DetailsForm';
import { IsOpen, MovingIn } from './Opening';
import { StartLayout } from './StartLayout';
import { NewestWindow, Street } from './Street';

const names = (apps: ModuleKey[]) =>
  new Intl.ListFormat('en', { type: 'conjunction' }).format(apps.map((key) => MODULE_MAP[key].name));

/** Milliseconds before the next app moves in. First the sign is painted, and at the end there is a short look. */
function pause(inside: number, apps: number): number {
  if (inside === 0) return 1500;
  return inside < apps ? Math.max(360, Math.min(560, 4200 / apps)) : 900;
}

/**
 * Choose apps, fill in the details, watch the shop open. Guests get an account and a workspace in one go
 * (/signup). Someone whose account has no finished workspace yet sees the same pages without the account
 * fields (/setup).
 */
export function Start() {
  const { me, loading, setMe, logout } = useSession();
  const [params, setParams] = useSearchParams();
  const [choice, setChoice] = useState(() => firstChoice(params.get('business')));
  const { industry, modules: apps } = choice;
  const [news, setNews] = useState('A starting set. Change anything.');
  const [newest, setNewest] = useState<ModuleKey>(apps[apps.length - 1]);
  const [trip, setTrip] = useState(0);
  const [held, setHeld] = useState<ModuleKey | null>(null);
  const [form, setForm] = useState<Details>(() => ({
    companyName: '',
    name: '',
    email: '',
    password: '',
    country: deviceCountry(),
  }));
  /** Set once the workspace exists. The address stays the same until they walk into an app. */
  const [done, setDone] = useState<'moving' | 'open' | null>(null);
  const [inside, setInside] = useState(0);
  const calm = useReducedMotion();
  const page = done ?? (params.get('step') === 'details' ? 'details' : 'apps');

  // The business is in `choice` now. Left in the address, a refresh would bring back its starting set.
  useEffect(() => {
    if (params.has('business')) setParams({}, { replace: true });
  }, [params, setParams]);

  // The company was named at sign-up, if the account was made earlier.
  const signedUpAs = me?.tenant?.name;
  useEffect(() => {
    if (signedUpAs) setForm((f) => ({ ...f, companyName: f.companyName || signedUpAs }));
  }, [signedUpAs]);

  useEffect(() => {
    if (done !== 'moving') return;
    const next = () => (inside < apps.length ? setInside(inside + 1) : setDone('open'));
    const timer = setTimeout(next, pause(inside, apps.length));
    return () => clearTimeout(timer);
  }, [done, inside, apps.length]);

  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }));

  if (loading) return <PageLoader />;
  if (me && !done && me.tenant?.setupCompleted !== false) return <Navigate to="/" replace />;

  const choose = (next: typeof choice, message: string) => {
    setChoice(next);
    saveChoice(next);
    setNews(message);
  };
  const chooseIndustry = (key: string) => {
    const next = startingSet(key);
    setTrip(trip + 1);
    setNewest(next.modules[next.modules.length - 1]);
    choose(
      next,
      key === 'custom' ? 'An empty building. Pick the first app.' : 'A starting set. Change anything.',
    );
  };
  const add = (app: ModuleKey) => {
    const { modules } = resolveSelection([...apps, app]);
    const along = modules.filter((key) => key !== app && !apps.includes(key));
    const { name } = MODULE_MAP[app];
    setTrip(trip + 1);
    setNewest(app);
    choose(
      { industry, modules },
      along.length
        ? `${names(along)} came along. ${name} needs ${along.length > 1 ? 'them' : 'it'}.`
        : `${name} moved in.`,
    );
  };
  const toggle = (app: ModuleKey) => {
    if (!apps.includes(app)) return add(app);
    const { name } = MODULE_MAP[app];
    if (CORE_MODULES.includes(app)) return setNews(`${name} is always included.`);
    const users = dependentsOf(app, apps);
    if (users.length) {
      return setNews(`${names(users)} ${users.length > 1 ? 'need' : 'needs'} ${name}, so it stays.`);
    }
    choose({ industry, modules: apps.filter((key) => key !== app) }, `${name} moved out.`);
  };

  const openBusiness = async () => {
    const account = me ?? (await api.post<Me>('/auth/signup', form));
    try {
      const ready = await api.post<Me>('/setup', {
        industry,
        modules: apps,
        company: {
          name: form.companyName,
          settings: {
            country: form.country,
            currency: COUNTRY_CURRENCY[form.country],
            timezone: deviceTimeZone(),
          },
        },
      });
      saveChoice(null);
      setDone(calm ? 'open' : 'moving');
      setTrip(trip + 1);
      setMe(ready);
    } catch (error) {
      // The account exists now, so the form carries on without the account fields.
      setMe(account);
      throw error;
    }
  };

  const company = form.companyName.trim() || 'Your business';
  const count = `${apps.length} ${apps.length === 1 ? 'app' : 'apps'}`;

  return (
    <DndContext
      sensors={sensors}
      onDragStart={({ active }) => setHeld(active.id as ModuleKey)}
      onDragCancel={() => setHeld(null)}
      onDragEnd={({ active, over }) => {
        setHeld(null);
        if (over) add(active.id as ModuleKey);
      }}
    >
      <Halves
        page={page}
        title={done ? company : 'Create a workspace'}
        guest={!me}
        corner={
          done ? null : me ? (
            <button type="button" className="st-link" onClick={logout}>
              Sign out
            </button>
          ) : (
            <p>
              Have a workspace?{' '}
              <Link to="/login" className="st-link">
                Sign in
              </Link>
            </p>
          )
        }
        street={
          <Street
            apps={apps}
            inside={done === 'moving' ? inside : undefined}
            sign={company}
            trip={trip}
            mood={done === 'moving' ? 'painting' : (done ?? undefined)}
          >
            {page === 'apps' && (
              <div className="st-bar">
                <NewestWindow key={newest} app={apps.includes(newest) ? newest : apps[apps.length - 1]} />
                <p aria-live="polite">
                  <strong>{count}</strong>
                  <span>{news}</span>
                </p>
                <button type="button" className="st-btn" onClick={() => setParams({ step: 'details' })}>
                  Continue <ArrowRight aria-hidden />
                </button>
              </div>
            )}
          </Street>
        }
      >
        {page === 'apps' && (
          <ChooseApps industry={industry} apps={apps} onIndustry={chooseIndustry} onToggle={toggle} />
        )}
        {page === 'details' && (
          <DetailsForm
            form={form}
            newAccount={!me}
            onChange={setForm}
            onBack={() => setParams({})}
            onSubmit={openBusiness}
          />
        )}
        {page === 'moving' && (
          <MovingIn company={company} apps={apps} inside={inside} onSkip={() => setDone('open')} />
        )}
        {page === 'open' && <IsOpen company={company} apps={apps} />}
      </Halves>
      <DragOverlay>{held && <AppIcon moduleKey={held} size="lg" className="st-held" />}</DragOverlay>
    </DndContext>
  );
}

/** The layout, where the street also takes the apps that are dropped on it. */
function Halves(props: Parameters<typeof StartLayout>[0]) {
  const { setNodeRef, isOver } = useDroppable({ id: 'street' });
  return <StartLayout {...props} streetRef={setNodeRef} over={isOver} />;
}
