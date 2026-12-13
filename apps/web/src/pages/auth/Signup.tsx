import { signupSchema } from '@oboo/shared';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button, Field, Input } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession, type Me } from '../../lib/session';
import { AuthLayout } from './AuthLayout';

export function Signup() {
  const { setMe } = useSession();
  const navigate = useNavigate();
  const [form, setForm] = useState({ companyName: '', name: '', email: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = signupSchema.safeParse(form); // same rules as the server
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({});
    setBusy(true);
    setError(null);
    try {
      setMe(await api.post<Me>('/auth/signup', parsed.data));
      navigate('/setup');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Create your workspace"
      subtitle="Free to start. Set up your apps in about two minutes."
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Company name" error={errors.companyName}>
          {(id) => (
            <Input
              id={id}
              autoComplete="organization"
              value={form.companyName}
              onChange={set('companyName')}
            />
          )}
        </Field>
        <Field label="Your name" error={errors.name}>
          {(id) => <Input id={id} autoComplete="name" value={form.name} onChange={set('name')} />}
        </Field>
        <Field label="Work email" error={errors.email}>
          {(id) => (
            <Input id={id} type="email" autoComplete="email" value={form.email} onChange={set('email')} />
          )}
        </Field>
        <Field label="Password" error={errors.password} hint="At least 10 characters.">
          {(id) => (
            <Input
              id={id}
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={set('password')}
            />
          )}
        </Field>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <Button type="submit" loading={busy} className="w-full">
          Create workspace
        </Button>
      </form>
      <p className="mt-6 text-sm text-neutral-500">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-brand-700 hover:text-brand-800">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
