import type { InputHTMLAttributes, ReactNode } from 'react';

/** A label, an input and one line below it that shows the hint, or the error instead. */
export function TextField({
  id,
  label,
  onChange,
  error,
  hint,
  children,
  ...input
}: {
  id: string;
  label: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: ReactNode;
  /** Shown inside the input, on the right. */
  children?: ReactNode;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'>) {
  return (
    <div className="st-field">
      <label htmlFor={id}>{label}</label>
      <div>
        <input
          id={id}
          {...input}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={`${id}-help`}
        />
        {children}
      </div>
      <small id={`${id}-help`} className={error ? 'st-error' : undefined}>
        {error ?? hint}
      </small>
    </div>
  );
}
