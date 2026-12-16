import { cx } from '../ui';

/** A small drawn face of the agent: it breathes while listening and glows while speaking. */
export function Orb({
  active = false,
  speaking = false,
  small = false,
}: {
  active?: boolean;
  speaking?: boolean;
  small?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cx(
        'relative flex shrink-0 items-center justify-center rounded-full bg-brand-700 text-white',
        small ? 'size-7' : 'size-10',
        active && 'motion-safe:animate-pulse',
        speaking && 'ring-4 ring-brand-200',
      )}
    >
      <svg
        viewBox="0 0 40 40"
        className={small ? 'size-5' : 'size-7'}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
      >
        <path strokeWidth="2.6" d="M9 21c3-1 3-6 6-6s2 10 5 10 2-14 5-14 2 10 5 10" />
        <path strokeWidth="2" opacity=".55" d="M6 29c8 3 20 3 28-1" />
      </svg>
    </span>
  );
}
