/** My account: password, 2-step sign-in with an authenticator app, and the devices that are signed in. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, LogOut, Monitor, ShieldCheck, ShieldOff, Smartphone } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { encode } from 'uqr';
import { useToast } from '../../components/toast';
import { Badge, Button, Card, Field, Input, PageLoader } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { formatDate, timeAgo } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useSession, type Me } from '../../lib/session';

interface Account {
  name: string;
  email: string;
  passwordChangedAt: string;
  twoFactor: { on: boolean; since: string | null; backupCodesLeft: number; requiredBy: string[] };
  sessions: {
    id: string;
    userAgent: string | null;
    createdAt: string;
    lastSeenAt: string;
    current: boolean;
  }[];
}

/** A QR code drawn as squares, from the address the authenticator app reads. */
function QrCode({ text }: { text: string }) {
  const qr = useMemo(() => encode(text, { border: 2 }), [text]);
  const cells: string[] = [];
  qr.data.forEach((row, y) => row.forEach((dark, x) => dark && cells.push(`M${x} ${y}h1v1h-1z`)));
  return (
    <svg
      viewBox={`0 0 ${qr.size} ${qr.size}`}
      className="size-48 rounded-xl border border-neutral-200 bg-white"
      shapeRendering="crispEdges"
      role="img"
      aria-label="QR code for your authenticator app"
    >
      <path d={cells.join('')} fill="#22160e" />
    </svg>
  );
}

function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const toast = useToast();
  return (
    <div className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-4">
      <p className="font-semibold text-neutral-900">Your backup codes</p>
      <p className="mt-1 text-sm text-neutral-700">
        Keep them somewhere safe, away from your phone. Each one works once, if you ever lose your phone. You
        will not see them again.
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-5">
        {codes.map((c) => (
          <li key={c} className="rounded-lg bg-white px-2 py-1 text-center">
            {c}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            navigator.clipboard
              .writeText(codes.join('\n'))
              .then(() => toast('Backup codes copied'))
              .catch(() => toast('Copy did not work. Write them down instead.', 'error'))
          }
        >
          <Copy className="size-4" /> Copy
        </Button>
        <Button size="sm" onClick={onDone}>
          I have kept them
        </Button>
      </div>
    </div>
  );
}

/** Turning on 2-step sign-in: scan, type the code, keep the backup codes. Also used when the company asks for it. */
export function TwoFactorSetup({ onDone }: { onDone: () => void }) {
  const [start, setStart] = useState<{ key: string; url: string } | null>(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const begin = async () => {
    setBusy(true);
    setError(null);
    try {
      setStart(await api.post<{ key: string; url: string }>('/account/two-factor/start'));
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  };
  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setCodes(
        (await api.post<{ backupCodes: string[] }>('/account/two-factor/confirm', { code })).backupCodes,
      );
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  if (codes) return <BackupCodes codes={codes} onDone={onDone} />;
  if (!start)
    return (
      <div>
        <p className="text-sm text-neutral-700">
          After your password, Oboo asks for a 6-digit code from an app on your phone, such as Google
          Authenticator, Microsoft Authenticator or 2FAS. Someone who learns your password still cannot get
          in.
        </p>
        {error && <p className="mt-2 text-sm text-rose-700">{error}</p>}
        <Button className="mt-3" onClick={begin} loading={busy}>
          <ShieldCheck className="size-4" /> Turn on 2-step sign-in
        </Button>
      </div>
    );
  return (
    <form onSubmit={confirm} className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-start">
      <QrCode text={start.url} />
      <div className="space-y-3">
        <p className="text-sm text-neutral-700">
          <strong>1.</strong> Open the app and scan this code. No camera? Type this key instead:
        </p>
        <p className="rounded-lg bg-neutral-100 px-3 py-2 font-mono text-sm break-all">{start.key}</p>
        <Field label="2. Type the 6-digit code the app shows" error={error ?? undefined}>
          {(id) => (
            <Input
              id={id}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="max-w-40 font-mono tracking-widest"
            />
          )}
        </Field>
        <Button type="submit" loading={busy}>
          Check and turn on
        </Button>
      </div>
    </form>
  );
}

function device(agent: string | null) {
  if (!agent) return { name: 'A device', phone: false };
  const phone = /Mobile|Android|iPhone/i.test(agent);
  const browser = /Edg\//.test(agent)
    ? 'Edge'
    : /Chrome\//.test(agent)
      ? 'Chrome'
      : /Firefox\//.test(agent)
        ? 'Firefox'
        : /Safari\//.test(agent)
          ? 'Safari'
          : 'A browser';
  const system = /Windows/.test(agent)
    ? 'Windows'
    : /Android/.test(agent)
      ? 'Android'
      : /iPhone|iPad/.test(agent)
        ? 'iPhone'
        : /Mac OS/.test(agent)
          ? 'Mac'
          : /Linux/.test(agent)
            ? 'Linux'
            : '';
  return { name: system ? `${browser} on ${system}` : browser, phone };
}

export function AccountTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const { setMe, me } = useSession();
  const query = useQuery({ queryKey: ['account'], queryFn: () => api.get<Account>('/account') });
  const [pw, setPw] = useState({ current: '', password: '' });
  const [off, setOff] = useState<{ password: string; code: string } | null>(null);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['account'] });
    qc.invalidateQueries({ queryKey: ['me'] });
  };
  const change = useApiMutation((body: typeof pw) => api.post('/account/password', body), {
    success: 'Password changed. Other devices are signed out.',
    invalidate: [['account']],
    onSuccess: () => setPw({ current: '', password: '' }),
  });
  const others = useApiMutation(() => api.post<{ signedOut: number }>('/account/sign-out-others'), {
    success: (r) =>
      r.signedOut
        ? `Signed out ${r.signedOut} other device${r.signedOut > 1 ? 's' : ''}`
        : 'No other device was signed in',
    invalidate: [['account']],
  });
  const turnOff = useApiMutation(
    (body: { password: string; code: string }) => api.post('/account/two-factor/off', body),
    {
      success: '2-step sign-in is off',
      invalidate: [['account'], ['me']],
      onSuccess: () => setOff(null),
    },
  );

  if (!query.data) return <PageLoader />;
  const a = query.data;
  const tf = a.twoFactor;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="p-5 sm:p-6 lg:col-span-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <ShieldCheck className="size-5 text-brand-700" /> 2-step sign-in
            </h2>
            <p className="text-sm text-neutral-600">
              {tf.on
                ? `On since ${formatDate(tf.since!)}. ${tf.backupCodesLeft} backup code${tf.backupCodesLeft === 1 ? '' : 's'} left.`
                : 'Off. Your password alone opens your account.'}
            </p>
            {tf.requiredBy.length > 0 && (
              <p className="mt-1 text-sm text-neutral-600">
                {tf.requiredBy.join(' and ')} asks everyone to use it.
              </p>
            )}
          </div>
          <Badge tone={tf.on ? 'success' : 'warning'}>{tf.on ? 'On' : 'Off'}</Badge>
        </div>
        <div className="mt-4">
          {!tf.on && (
            <TwoFactorSetup
              onDone={() => {
                refresh();
                if (me)
                  setMe({
                    ...me,
                    user: { ...me.user, twoFactor: true },
                    twoFactorSetupRequired: false,
                  } as Me);
                toast('2-step sign-in is on');
              }}
            />
          )}
          {tf.on && !off && (
            <Button
              variant="secondary"
              onClick={() => setOff({ password: '', code: '' })}
              disabled={tf.requiredBy.length > 0}
            >
              <ShieldOff className="size-4" /> Turn off
            </Button>
          )}
          {tf.on && off && (
            <form
              className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                turnOff.mutate(off);
              }}
            >
              <Field label="Your password">
                {(id) => (
                  <Input
                    id={id}
                    type="password"
                    autoComplete="current-password"
                    required
                    value={off.password}
                    onChange={(e) => setOff({ ...off, password: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Code from the app, or a backup code">
                {(id) => (
                  <Input
                    id={id}
                    autoComplete="one-time-code"
                    required
                    value={off.code}
                    onChange={(e) => setOff({ ...off, code: e.target.value })}
                  />
                )}
              </Field>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setOff(null)}>
                  Keep it on
                </Button>
                <Button type="submit" variant="danger" loading={turnOff.isPending}>
                  Turn off
                </Button>
              </div>
            </form>
          )}
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <KeyRound className="size-5 text-brand-700" /> Password
        </h2>
        <p className="text-sm text-neutral-600">Changed {timeAgo(a.passwordChangedAt)}.</p>
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            change.mutate(pw);
          }}
        >
          <Field label="Current password">
            {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="current-password"
                required
                value={pw.current}
                onChange={(e) => setPw({ ...pw, current: e.target.value })}
              />
            )}
          </Field>
          <Field label="New password" hint="At least 10 characters. Other devices are signed out.">
            {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="new-password"
                minLength={10}
                required
                value={pw.password}
                onChange={(e) => setPw({ ...pw, password: e.target.value })}
              />
            )}
          </Field>
          <Button type="submit" loading={change.isPending}>
            Change password
          </Button>
        </form>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight">Signed-in devices</h2>
        <p className="text-sm text-neutral-600">Where your account is open right now.</p>
        <ul className="mt-4 divide-y divide-neutral-100">
          {a.sessions.map((s) => {
            const d = device(s.userAgent);
            const Icon = d.phone ? Smartphone : Monitor;
            return (
              <li key={s.id} className="flex items-center gap-3 py-3">
                <Icon className="size-5 text-neutral-500" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-neutral-900">{d.name}</p>
                  <p className="text-xs text-neutral-500">
                    Signed in {formatDate(s.createdAt)} · last seen {timeAgo(s.lastSeenAt)}
                  </p>
                </div>
                {s.current && <Badge tone="info">This device</Badge>}
              </li>
            );
          })}
        </ul>
        <Button
          variant="secondary"
          className="mt-3"
          disabled={a.sessions.length < 2}
          loading={others.isPending}
          onClick={() => others.mutate(undefined)}
        >
          <LogOut className="size-4" /> Sign out everywhere else
        </Button>
      </Card>
    </div>
  );
}
