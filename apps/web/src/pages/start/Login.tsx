import { MODULES } from '@oboo/shared';
import { LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, errorMessage } from '../../lib/api';
import { useSession, type Me } from '../../lib/session';
import { Underline } from '../landing/Brush';
import { StartLayout } from './StartLayout';
import { Street } from './Street';
import { TextField } from './TextField';

const READY = MODULES.filter(({ status }) => status === 'available').map(({ key }) => key);

/** The same street in the evening. The route sends people on when the session has loaded. */
export function Login() {
  const { setMe } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setMe(await api.post<Me>('/auth/login', { email, password }));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <StartLayout
      page="login"
      title="Sign in"
      guest
      street={<Street apps={READY} sign="Welcome back" mood="evening" />}
    >
      <form onSubmit={submit}>
        <h1>
          Good to see you <Underline color="orange">again</Underline>
        </h1>
        <p className="st-lead">The lights are on and your apps are waiting.</p>
        <div className="st-form st-single">
          <TextField
            id="login-email"
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={setEmail}
          />
          <TextField
            id="login-password"
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={setPassword}
          />
        </div>
        {error && (
          <p role="alert" className="st-alert">
            <strong>{error}</strong>
          </p>
        )}
        <div className="st-go">
          <button type="submit" className="st-btn" disabled={busy}>
            {busy && <LoaderCircle className="animate-spin" aria-hidden />} Sign in
          </button>
          <p>
            New here?{' '}
            <Link to="/signup" className="st-link">
              Create a workspace
            </Link>
          </p>
        </div>
      </form>
    </StartLayout>
  );
}
