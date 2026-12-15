/** The form parts that all records share. */
import { useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { Button, Field, Input, Select, Textarea } from '../ui';

const SIZE = 'h-11 text-base sm:text-sm';

interface Base {
  label: string;
  hint?: string;
  className?: string;
  value: string;
  onChange: (value: string) => void;
}

export const TextField = ({
  label,
  hint,
  className,
  onChange,
  ...input
}: Base & Omit<InputHTMLAttributes<HTMLInputElement>, keyof Base>) => (
  <Field label={label} hint={hint} className={className}>
    {(id) => <Input {...input} id={id} className={SIZE} onChange={(e) => onChange(e.target.value)} />}
  </Field>
);

/** An amount of money: no minus, two decimals. */
export const MoneyField = (props: Base & { max?: string }) => (
  <TextField type="number" inputMode="decimal" min="0" step="0.01" required {...props} />
);

export const AreaField = ({
  label,
  hint,
  className,
  onChange,
  ...area
}: Base & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, keyof Base>) => (
  <Field label={label} hint={hint} className={className}>
    {(id) => (
      <Textarea
        {...area}
        id={id}
        className="text-base sm:text-sm"
        onChange={(e) => onChange(e.target.value)}
      />
    )}
  </Field>
);

export const SelectField = ({
  label,
  hint,
  className,
  value,
  onChange,
  required,
  children,
}: Base & { required?: boolean; children: ReactNode }) => (
  <Field label={label} hint={hint} className={className}>
    {(id) => (
      <Select
        id={id}
        className={SIZE}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </Select>
    )}
  </Field>
);

/**
 * What was typed on top of what is saved. Only the fields that differ are sent, so two colleagues who change
 * different fields of one record don't undo each other's work.
 */
export function useDraft<T extends object>(saved: T) {
  const [typed, setTyped] = useState<Partial<T>>({});
  const changes = Object.fromEntries(
    Object.entries(typed).filter(([key, value]) => value !== saved[key as keyof T]),
  ) as Partial<T>;
  return {
    values: { ...saved, ...typed },
    changes,
    dirty: Object.keys(changes).length > 0,
    set: (patch: Partial<T>) => setTyped((t) => ({ ...t, ...patch })),
    reset: () => setTyped({}),
  };
}

/** Shows up under the form as soon as something is not saved yet. */
export const SaveBar = ({ dirty, busy, onUndo }: { dirty: boolean; busy: boolean; onUndo: () => void }) =>
  dirty && (
    <div className="sc-save">
      <span className="mr-auto text-sm text-neutral-700">Not saved yet</span>
      <Button variant="secondary" className="h-11" disabled={busy} onClick={onUndo}>
        Undo
      </Button>
      <Button type="submit" className="h-11" loading={busy}>
        Save
      </Button>
    </div>
  );
