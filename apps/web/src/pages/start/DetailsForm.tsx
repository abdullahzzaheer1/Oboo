import { COUNTRY_CURRENCY, countryOfTimeZone, signupSchema } from '@oboo/shared';
import { ArrowLeft, Check, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, errorMessage } from '../../lib/api';
import { Swipe } from '../landing/Brush';
import { TextField } from './TextField';

export interface Details {
  companyName: string;
  name: string;
  email: string;
  password: string;
  country: string;
}

const countryNames = new Intl.DisplayNames('en', { type: 'region' });
const currencyNames = new Intl.DisplayNames('en', { type: 'currency' });
const COUNTRIES = Object.keys(COUNTRY_CURRENCY)
  .map((code) => ({ code, name: countryNames.of(code)! }))
  .sort((a, b) => a.name.localeCompare(b.name, 'en'));

export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** The country this device is in, or '' when it can't be told. Nothing is sent anywhere to find out. */
export function deviceCountry(): string {
  const region = new Intl.Locale(navigator.language).region ?? '';
  return countryOfTimeZone(deviceTimeZone()) ?? (region in COUNTRY_CURRENCY ? region : '');
}

const companyOnly = signupSchema.pick({ companyName: true });
const fieldId = (key: string) => `start-${key}`;

export function DetailsForm({
  form,
  newAccount,
  onChange,
  onBack,
  onSubmit,
}: {
  form: Details;
  /** False for someone who already has an account but hasn't set up the company. */
  newAccount: boolean;
  onChange: (form: Details) => void;
  onBack: () => void;
  /** Creates the workspace. The form shows the reason if it fails. */
  onSubmit: () => Promise<void>;
}) {
  const [errors, setErrors] = useState<Partial<Record<keyof Details | 'form', string>>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const longEnough = form.password.length >= 10;

  const field = (key: keyof Details) => ({
    id: fieldId(key),
    value: form[key],
    error: errors[key],
    onChange: (value: string) => {
      onChange({ ...form, [key]: value });
      setErrors({ ...errors, [key]: undefined });
    },
  });
  const country = field('country');

  const fail = (found: typeof errors) => {
    setErrors(found);
    document.getElementById(fieldId(Object.keys(found)[0]))?.focus();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = (newAccount ? signupSchema : companyOnly).safeParse(form); // the server's own rules
    const found: typeof errors = {};
    for (const issue of parsed.error?.issues ?? []) found[issue.path[0] as keyof Details] ??= issue.message;
    if (!form.country) found.country = 'Choose your country';
    if (Object.keys(found).length) return fail(found);

    setErrors({});
    setBusy(true);
    try {
      await onSubmit();
    } catch (error) {
      setBusy(false);
      const taken = error instanceof ApiError && error.status === 409;
      fail({ [taken ? 'email' : 'form']: errorMessage(error) });
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <button type="button" className="st-back" onClick={onBack}>
        <ArrowLeft aria-hidden /> Back to the apps
      </button>
      <h1>
        Put your name <Swipe color="mint">on the door</Swipe>
      </h1>
      <p className="st-lead">
        {newAccount ? 'Free, and no card needed.' : 'Your account is ready. One last thing to fill in.'}
      </p>
      <div className="st-form">
        <div className="st-wide">
          <TextField
            {...field('companyName')}
            label="Company name"
            autoComplete="organization"
            maxLength={120}
            hint="Watch the sign while you type."
          />
        </div>
        {newAccount && <TextField {...field('name')} label="Your name" autoComplete="name" maxLength={120} />}
        <div className="st-field">
          <label htmlFor={country.id}>Country</label>
          <div>
            <select
              id={country.id}
              value={country.value}
              autoComplete="country"
              onChange={(e) => country.onChange(e.target.value)}
              aria-invalid={!!country.error}
              aria-describedby={`${country.id}-help`}
            >
              {!form.country && <option value="">Choose your country</option>}
              {COUNTRIES.map(({ code, name }) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <small id={`${country.id}-help`} className={country.error ? 'st-error' : undefined}>
            {country.error ??
              (form.country && `Currency: ${currencyNames.of(COUNTRY_CURRENCY[form.country])}`)}
          </small>
        </div>
        {newAccount && (
          <>
            <TextField {...field('email')} label="Email" type="email" autoComplete="email" />
            <TextField
              {...field('password')}
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              maxLength={200}
              error={longEnough ? undefined : errors.password}
              hint={
                longEnough ? (
                  <span className="st-good">
                    <Check aria-hidden /> Long enough
                  </span>
                ) : (
                  'At least 10 characters.'
                )
              }
            >
              <button
                type="button"
                className="st-eye"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </TextField>
          </>
        )}
      </div>
      {errors.form && (
        <p role="alert" className="st-alert">
          <strong>{errors.form}</strong> What you typed is still here, so please try again.
        </p>
      )}
      <div className="st-go">
        <button type="submit" className="st-btn" disabled={busy}>
          {busy ? (
            <>
              <LoaderCircle className="animate-spin" aria-hidden /> Mixing the paint
            </>
          ) : (
            'Open my business'
          )}
        </button>
        <p className="st-note">
          <svg viewBox="0 0 60 44" aria-hidden>
            <path d="M54 8C36 2 16 12 10 34M2 24l8 12 12-7" />
          </svg>
          That’s all we ask.
        </p>
      </div>
    </form>
  );
}
