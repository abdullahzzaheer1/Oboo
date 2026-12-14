import { BRAND } from '@oboo/shared';
import { cx } from './ui';

/** Two interlocking rings: "oo" - one white, one light orange. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cx('size-8', className)} aria-hidden>
      <rect width="64" height="64" rx="16" className="fill-brand-700" />
      <circle cx="23" cy="34" r="10" fill="none" stroke="#ffffff" strokeWidth="6" />
      <circle cx="41" cy="34" r="10" fill="none" className="stroke-brand-300" strokeWidth="6" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <LogoMark />
      <span className="text-xl font-semibold tracking-tight text-neutral-900">{BRAND.wordmark}</span>
    </span>
  );
}
