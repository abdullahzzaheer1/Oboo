/**
 * Getting in without the usual password: the code of the authenticator app, a forgotten password, and an
 * invitation from a colleague. Links carry their secret after the #, so it never reaches a server log.
 */
import { MODULES } from '@oboo/shared';
import { useQuery } from '@tanstack/react-query';
import { LoaderCircle, MailCheck } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, ApiError, errorMessage } from '../../lib/api';
import { needsCode, useSession, type Me, type SignIn } from '../../lib/session';
import { Underline } from '../landing/Brush';
import { StartLayout } from './StartLayout';
import { Street } from './Street';
import { TextField } from './TextField';

const READY = MODULES.filter(({ status }) => status === 'available').map(({ key }) => key);

/** The secret of a link, from the part after the #. */
const linkToken = () => decodeURIComponent(window.location.hash.slice(1));

function Busy({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button type="submit" className="st-btn" disabled={busy}>
      {busy && <LoaderCircle className="animate-spin" aria-hidden />} {children}
    </button>
  );
}

function Alert({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="st-alert">
      <strong>{error}</strong>
    </p>
  ) : null;
}

/** The second step of signing in: the 6-digit code of the app, or one backup code. */
export function CodeStep({ ticket, onBack }: { ticket: string; onBack: () => void }) {
  const { setMe } = useSession();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setMe(await api.post<Me>('/auth/login/code', { ticket, code }));
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === 'ticket_expired'
          ? 'That took a while. Sign in again with your password.'
          : errorMessage(err),
      );
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit}>
      <h1>
        One more <Underline color="orange">step</Underline>
      </h1>
      <p className="st-lead">Open your authenticator app and type the 6-digit code it shows for Oboo.</p>
      <div className="st-form st-single">
        <TextField
          id="login-code"
          label="Code"
          inputMode="text"
          autoComplete="one-time-code"
          autoFocus
          required
          maxLength={12}
          value={code}
          onChange={setCode}
          hint="No phone? Type one of your backup codes instead."
        />
      </div>
      <Alert error={error} />
      <div className="st-go">
        <Busy busy={busy}>Sign in</Busy>
        <p>
          <button type="button" className="st-link" onClick={onBack}>
            Back to the password
          </button>
        </p>
      </div>
    </form>
  );
}

/** Asks for an email and sends a link to choose a new password. It says the same for any address. */
export function ForgotPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/auth/forgot', { email });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };
  return (
    <StartLayout
      page={sent ? 'forgot-sent' : 'forgot'}
      title="Forgot password"
      guest
      street={<Street apps={READY} sign="We will help" mood="evening" />}
    >
      {sent ? (
        <div>
          <h1>
            Check your <Underline color="orange">email</Underline>
          </h1>
          <p className="st-lead">
            <MailCheck className="mr-1 inline size-5" aria-hidden />
            If {email} has an Oboo account, a link to choose a new password is on its way. It works once, for
            30 minutes.
          </p>
          <div className="st-go">
            <Link to="/login" className="st-btn">
              Back to sign in
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={submit}>
          <h1>
            Forgot your <Underline color="orange">password?</Underline>
          </h1>
          <p className="st-lead">Type your email. We send you a link to choose a new one.</p>
          <div className="st-form st-single">
            <TextField
              id="forgot-email"
              label="Email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={setEmail}
            />
          </div>
          <Alert error={error} />
          <div className="st-go">
            <Busy busy={busy}>Send the link</Busy>
            <p>
              Remembered it?{' '}
              <Link to="/login" className="st-link">
                Sign in
              </Link>
            </p>
          </div>
        </form>
      )}
    </StartLayout>
  );
}

function LinkGone({ what }: { what: string }) {
  return (
    <div>
      <h1>
        This link has <Underline color="orange">expired</Underline>
      </h1>
      <p className="st-lead">
        {what} links work once and only for a while.{' '}
        {what === 'Password' ? 'Ask for a new one.' : 'Ask the person who invited you to send it again.'}
      </p>
      <div className="st-go">
        <Link to={what === 'Password' ? '/forgot' : '/login'} className="st-btn">
          {what === 'Password' ? 'Send a new link' : 'Go to sign in'}
        </Link>
      </div>
    </div>
  );
}

/** Choose a new password from the emailed link. Other devices are signed out. */
export function ResetPage() {
  const { setMe } = useSession();
  const navigate = useNavigate();
  const [token] = useState(linkToken);
  const check = useQuery({
    queryKey: ['reset-check', token],
    queryFn: () => api.post<{ email: string }>('/auth/reset/check', { token }),
    retry: false,
    enabled: token.length > 0,
  });
  const [password, setPassword] = useState('');
  const [ticket, setTicket] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<SignIn>('/auth/reset', { token, password });
      if (needsCode(result)) setTicket(result.twoFactor.ticket);
      else {
        setMe(result);
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };
  return (
    <StartLayout
      page={ticket ? 'reset-code' : 'reset'}
      title="New password"
      guest
      street={<Street apps={READY} sign="A fresh start" mood="evening" />}
    >
      {!token || check.isError ? (
        <LinkGone what="Password" />
      ) : !check.data ? (
        <LoaderCircle className="size-6 animate-spin" aria-label="Checking the link" />
      ) : ticket ? (
        <CodeStep ticket={ticket} onBack={() => navigate('/login')} />
      ) : (
        <form onSubmit={submit}>
          <h1>
            Choose a new <Underline color="orange">password</Underline>
          </h1>
          <p className="st-lead">
            For {check.data.email}. You are signed out on other devices once it is saved.
          </p>
          <div className="st-form st-single">
            <TextField
              id="reset-password"
              label="New password"
              type="password"
              autoComplete="new-password"
              minLength={10}
              required
              value={password}
              onChange={setPassword}
              hint="At least 10 characters. A short sentence is easy to remember."
            />
          </div>
          <Alert error={error} />
          <div className="st-go">
            <Busy busy={busy}>Save and sign in</Busy>
          </div>
        </form>
      )}
    </StartLayout>
  );
}

interface Invite {
  company: string;
  inviter: string;
  name: string;
  email: string;
  role: string;
  hasAccount: boolean;
  signedInAs: string | null;
}

/** Joining a company from an invitation: choose a password, or sign in and join with the account you have. */
export function JoinPage() {
  const { me, setMe, logout } = useSession();
  const navigate = useNavigate();
  const [token] = useState(linkToken);
  // Once joined, the link is used up: asking about it again would only say it is gone.
  const [joined, setJoined] = useState(false);
  const check = useQuery({
    queryKey: ['invite-check', token, me?.user.id ?? ''],
    queryFn: () => api.post<Invite>('/auth/invite/check', { token }),
    retry: false,
    enabled: token.length > 0 && !joined,
  });
  const invite = check.data;
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [ticket, setTicket] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };
  const enter = (next: Me) => {
    setJoined(true);
    setMe(next);
    navigate('/', { replace: true });
  };
  const accept = (e: FormEvent) => {
    e.preventDefault();
    run(async () =>
      enter(await api.post<Me>('/auth/invite/accept', { token, name: name || invite!.name, password })),
    );
  };
  const join = () => run(async () => enter(await api.post<Me>('/auth/invite/join', { token })));
  const signIn = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const result = await api.post<SignIn>('/auth/login', { email: invite!.email, password });
      if (needsCode(result)) return setTicket(result.twoFactor.ticket);
      setMe(result);
    });
  };

  let body: ReactNode;
  if (!token || check.isError) body = <LinkGone what="Invitation" />;
  else if (!invite)
    body = <LoaderCircle className="size-6 animate-spin" aria-label="Checking the invitation" />;
  else if (ticket) body = <CodeStep ticket={ticket} onBack={() => setTicket(null)} />;
  else {
    const heading = (
      <>
        <h1>
          Join <Underline color="orange">{invite.company}</Underline>
        </h1>
        <p className="st-lead">
          {invite.inviter} invited {invite.email} to work in {invite.company} as {invite.role}.
        </p>
      </>
    );
    if (me && invite.signedInAs?.toLowerCase() === invite.email.toLowerCase())
      body = (
        <div>
          {heading}
          <Alert error={error} />
          <div className="st-go">
            <button type="button" className="st-btn" disabled={busy} onClick={join}>
              {busy && <LoaderCircle className="animate-spin" aria-hidden />} Join {invite.company}
            </button>
          </div>
        </div>
      );
    else if (me)
      body = (
        <div>
          {heading}
          <p className="st-note">
            You are signed in as {me.user.email}. The invitation is for {invite.email}: sign out first, then
            open the link again.
          </p>
          <div className="st-go">
            <button type="button" className="st-btn" onClick={() => logout()}>
              Sign out
            </button>
          </div>
        </div>
      );
    else if (invite.hasAccount)
      body = (
        <form onSubmit={signIn}>
          {heading}
          <p className="st-lead">You already have an Oboo account. Sign in to join.</p>
          <div className="st-form st-single">
            <TextField
              id="join-password"
              label={`Password of ${invite.email}`}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={setPassword}
            />
          </div>
          <Alert error={error} />
          <div className="st-go">
            <Busy busy={busy}>Sign in</Busy>
            <p>
              <Link to="/forgot" className="st-link">
                Forgot your password?
              </Link>
            </p>
          </div>
        </form>
      );
    else
      body = (
        <form onSubmit={accept}>
          {heading}
          <div className="st-form st-single">
            <TextField
              id="join-name"
              label="Your name"
              autoComplete="name"
              required
              maxLength={120}
              value={name || invite.name}
              onChange={setName}
            />
            <TextField
              id="join-password"
              label="Choose a password"
              type="password"
              autoComplete="new-password"
              minLength={10}
              required
              value={password}
              onChange={setPassword}
              hint="At least 10 characters."
            />
          </div>
          <Alert error={error} />
          <div className="st-go">
            <Busy busy={busy}>Join {invite.company}</Busy>
          </div>
        </form>
      );
  }

  return (
    <StartLayout
      page={ticket ? 'join-code' : 'join'}
      title="Join a company"
      guest={!me}
      street={<Street apps={READY} sign={invite ? invite.company : 'Welcome'} mood="open" />}
    >
      {body}
    </StartLayout>
  );
}
