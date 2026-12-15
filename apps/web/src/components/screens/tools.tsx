/** The row above a list: search, what to show, and filters. */
import { Search, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, EmptyState, Input } from '../ui';

export const Tools = ({ children }: { children: ReactNode }) => <div className="sc-tools">{children}</div>;

export const SearchBox = ({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) => (
  <div className="relative min-w-0 flex-[1_1_220px]">
    <Search
      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-500"
      aria-hidden
    />
    <Input
      className="h-11 pl-9 text-base sm:text-sm"
      type="search"
      maxLength={100}
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  </div>
);

export const Chip = ({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) => (
  <button type="button" className="sc-chip" aria-pressed={on} onClick={onClick}>
    {children}
    {on && <X className="size-3.5" aria-hidden />}
  </button>
);

/** One choice out of a few, with how many records each of them has. */
export function Pills<T extends string>({
  value,
  onChange,
  items,
  label = 'Show',
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: string; count?: number }[];
  label?: string;
}) {
  return (
    <div className="sc-switch sc-wide" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-pressed={item.value === value}
          onClick={() => onChange(item.value)}
        >
          {item.label}
          {item.count !== undefined && <i>{item.count}</i>}
        </button>
      ))}
    </div>
  );
}

/** Filters left nothing over. */
export const NoMatch = ({ what, onClear }: { what: string; onClear: () => void }) => (
  <EmptyState
    icon={<Search className="size-5" />}
    title={`No ${what} matches`}
    text="Try fewer filters or another word."
    action={
      <Button variant="secondary" className="h-11" onClick={onClear}>
        Show all
      </Button>
    }
  />
);
