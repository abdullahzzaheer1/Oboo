import { INDUSTRIES, MODULE_MAP, resolveSelection, type ModuleKey } from '@oboo/shared';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  Factory,
  Rocket,
  Sparkles,
  Store,
  Truck,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AppIcon } from '../../components/AppIcon';
import { Logo } from '../../components/Logo';
import { useToast } from '../../components/toast';
import { Badge, Button, Card, cx, Field, Input, Select } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession, type Me } from '../../lib/session';
import { WorkspaceBuilder } from './WorkspaceBuilder';

const INDUSTRY_ICONS: Record<string, LucideIcon> = {
  retail: Store,
  manufacturing: Factory,
  distribution: Truck,
  services: Briefcase,
  hospitality: UtensilsCrossed,
  custom: Sparkles,
};

const CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'PKR',
  'INR',
  'AED',
  'SAR',
  'CAD',
  'AUD',
  'JPY',
  'CNY',
  'TRY',
  'ZAR',
  'NGN',
  'BRL',
  'MXN',
];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const STEPS = ['Your business', 'Choose apps', 'Company details', 'Review'];

function timezones(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  return intl.supportedValuesOf?.('timeZone') ?? ['UTC'];
}

export function SetupWizard() {
  const { me, setMe } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [industry, setIndustry] = useState<string | null>(null);
  const [selected, setSelected] = useState<ModuleKey[]>(['contacts']);
  const [companyName, setCompanyName] = useState(me?.tenant?.name ?? '');
  const [settings, setSettings] = useState({
    currency: me?.tenant?.settings.currency ?? 'USD',
    country: me?.tenant?.settings.country ?? '',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    fiscalYearStartMonth: 1,
  });
  const [busy, setBusy] = useState(false);
  const zones = useMemo(timezones, []);

  const chooseIndustry = (key: string) => {
    setIndustry(key);
    setSelected(resolveSelection(INDUSTRIES.find((i) => i.key === key)!.modules).modules);
  };

  const launch = async () => {
    setBusy(true);
    try {
      const next = await api.post<Me>('/setup', {
        industry: industry ?? 'custom',
        modules: selected,
        company: {
          name: companyName,
          settings: { ...settings, country: settings.country.toUpperCase() || undefined },
        },
      });
      setMe(next);
      toast(`Welcome to your workspace, ${next.user.name.split(' ')[0]}!`);
      navigate('/');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const canContinue = step === 0 ? !!industry : step === 2 ? companyName.trim().length >= 2 : true;

  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <ol className="hidden items-center gap-2 md:flex" aria-label="Setup progress">
          {STEPS.map((label, i) => (
            <li key={label} className="flex items-center gap-2">
              <span
                className={cx(
                  'flex size-7 items-center justify-center rounded-full text-xs font-semibold',
                  i < step
                    ? 'bg-brand-600 text-white'
                    : i === step
                      ? 'bg-brand-100 text-brand-800 ring-2 ring-brand-500'
                      : 'bg-neutral-100 text-neutral-500',
                )}
              >
                {i < step ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span
                className={cx('text-sm', i === step ? 'font-medium text-neutral-900' : 'text-neutral-500')}
              >
                {label}
              </span>
              {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-neutral-200" />}
            </li>
          ))}
        </ol>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-28">
        {step === 0 && (
          <section>
            <h1 className="text-3xl font-semibold tracking-tight">What kind of business do you run?</h1>
            <p className="mt-2 text-neutral-500">
              We will suggest a starting set of apps. You can change everything in the next step.
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {INDUSTRIES.map((ind) => {
                const Icon = INDUSTRY_ICONS[ind.key] ?? Sparkles;
                const active = industry === ind.key;
                return (
                  <button
                    key={ind.key}
                    onClick={() => chooseIndustry(ind.key)}
                    aria-pressed={active}
                    className={cx(
                      'rounded-2xl border bg-white p-5 text-left transition hover:-translate-y-0.5 hover:shadow-lift',
                      active
                        ? 'border-brand-500 ring-2 ring-brand-200'
                        : 'border-neutral-200 hover:border-brand-300',
                    )}
                  >
                    <div className="flex items-start justify-between">
                      <span className="rounded-xl bg-brand-50 p-2.5 text-brand-700">
                        <Icon className="size-6" />
                      </span>
                      {active && (
                        <span className="rounded-full bg-brand-600 p-1 text-white">
                          <Check className="size-3.5" />
                        </span>
                      )}
                    </div>
                    <h3 className="mt-4 font-semibold text-neutral-900">{ind.name}</h3>
                    <p className="mt-1 text-sm text-neutral-500">{ind.description}</p>
                    <div className="mt-4 flex flex-wrap gap-1">
                      {ind.modules.map((k) => (
                        <Badge key={k} tone="brand">
                          {MODULE_MAP[k].name}
                        </Badge>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {step === 1 && (
          <section>
            <h1 className="text-3xl font-semibold tracking-tight">Build your workspace</h1>
            <p className="mb-8 mt-2 text-neutral-500">
              Drag apps into your workspace and arrange them the way your team works. Required apps are added
              for you.
            </p>
            <WorkspaceBuilder selected={selected} onChange={setSelected} />
          </section>
        )}

        {step === 2 && (
          <section className="max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-tight">Company details</h1>
            <p className="mt-2 text-neutral-500">
              Used on quotations, invoices and reports. You can change these later in Settings.
            </p>
            <Card className="mt-8 grid gap-5 p-6 sm:grid-cols-2">
              <Field label="Company name" className="sm:col-span-2">
                {(id) => (
                  <Input id={id} value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
                )}
              </Field>
              <Field label="Currency">
                {(id) => (
                  <Select
                    id={id}
                    value={settings.currency}
                    onChange={(e) => setSettings((s) => ({ ...s, currency: e.target.value }))}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Country code" hint="Two letters, e.g. US, PK, DE">
                {(id) => (
                  <Input
                    id={id}
                    maxLength={2}
                    value={settings.country}
                    onChange={(e) => setSettings((s) => ({ ...s, country: e.target.value }))}
                  />
                )}
              </Field>
              <Field label="Time zone">
                {(id) => (
                  <Select
                    id={id}
                    value={settings.timezone}
                    onChange={(e) => setSettings((s) => ({ ...s, timezone: e.target.value }))}
                  >
                    {zones.map((z) => (
                      <option key={z}>{z}</option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Fiscal year starts in">
                {(id) => (
                  <Select
                    id={id}
                    value={settings.fiscalYearStartMonth}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, fiscalYearStartMonth: Number(e.target.value) }))
                    }
                  >
                    {MONTHS.map((m, i) => (
                      <option key={m} value={i + 1}>
                        {m}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </Card>
          </section>
        )}

        {step === 3 && (
          <section className="max-w-3xl">
            <h1 className="text-3xl font-semibold tracking-tight">Ready to launch</h1>
            <p className="mt-2 text-neutral-500">
              {companyName} · {settings.currency} · {settings.timezone}
            </p>
            <Card className="mt-8 p-6">
              <h3 className="mb-4 text-sm font-medium text-neutral-500">Your launcher</h3>
              <div className="grid grid-cols-3 gap-4 sm:grid-cols-5">
                {selected.map((key) => (
                  <div key={key} className="flex flex-col items-center gap-2 text-center">
                    <AppIcon moduleKey={key} size="lg" />
                    <span className="text-xs font-medium text-neutral-700">{MODULE_MAP[key].name}</span>
                    {MODULE_MAP[key].status === 'planned' && (
                      <span className="-mt-1 text-[10px] text-neutral-500">Preview</span>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </section>
        )}
      </main>

      <footer className="fixed inset-x-0 bottom-0 border-t border-neutral-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0}>
            <ArrowLeft className="size-4" /> Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button onClick={() => setStep((s) => s + 1)} disabled={!canContinue}>
              Continue <ArrowRight className="size-4" />
            </Button>
          ) : (
            <Button onClick={launch} loading={busy}>
              <Rocket className="size-4" /> Launch workspace
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
