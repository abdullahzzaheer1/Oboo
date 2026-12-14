import type { ModuleKey } from '@oboo/shared';
import type { ReactNode } from 'react';
import { cx } from './ui';

/**
 * Oboo's own app icons: one drawing per module on a 64x64 grid, with thick round strokes on a coloured
 * tile. They are original artwork. Don't replace them with icons from another ERP product.
 */
const ORANGE = '#f26a1b';
const DEEP = '#b94305';
const BLUE = '#1d5fa6';
const TEAL = '#0e8577';
const YELLOW = '#f5b301';
const PINK = '#c93a73';
const INK = '#2a1608';
const WHITE = '#ffffff';

const line = (stroke: string, strokeWidth = 5) =>
  ({ fill: 'none', stroke, strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const;

/** Gear teeth: eight short strokes around the centre. */
const GEAR_TEETH = Array.from({ length: 8 }, (_, i) => {
  const angle = (i * Math.PI) / 4;
  const at = (r: number) =>
    `${(32 + r * Math.cos(angle)).toFixed(1)} ${(32 + r * Math.sin(angle)).toFixed(1)}`;
  return `M${at(15)}L${at(18.5)}`;
}).join('');

const ICONS: Record<ModuleKey, { tile: string; art: ReactNode }> = {
  // Two people
  contacts: {
    tile: BLUE,
    art: (
      <>
        <circle cx="43" cy="25" r="5.5" fill={YELLOW} />
        <path d="M43 37.5c5 0 8.5 3.5 8.5 9" {...line(YELLOW)} />
        <circle cx="26" cy="23" r="7" {...line(WHITE)} />
        <path d="M13 47.5c0-8 5.5-12.5 13-12.5s13 4.5 13 12.5" {...line(WHITE)} />
      </>
    ),
  },
  // Price tag
  products: {
    tile: YELLOW,
    art: (
      <>
        <path
          d="M15 19.5a4 4 0 0 1 4-4h12.5a4 4 0 0 1 2.9 1.2l14 14.3a4 4 0 0 1 0 5.7L36 49a4 4 0 0 1-5.7 0L16.2 34.6a4 4 0 0 1-1.2-2.8z"
          {...line(INK)}
        />
        <circle cx="25.5" cy="26" r="4" fill={DEEP} />
      </>
    ),
  },
  // Magnet: attracting customers
  crm: {
    tile: PINK,
    art: (
      <>
        <path d="M19 21v12a13 13 0 0 0 26 0V21" fill="none" stroke={WHITE} strokeWidth={9} />
        <path d="M19 13v8.5M45 13v8.5" fill="none" stroke={YELLOW} strokeWidth={9} />
      </>
    ),
  },
  // Rising line
  sales: {
    tile: DEEP,
    art: (
      <>
        <path d="M14 45l11.5-12.5 8.5 8L49 21M37.5 19H50v12.5" {...line(WHITE)} />
        <circle cx="18" cy="21" r="5.5" fill={YELLOW} />
      </>
    ),
  },
  // Stacked boxes
  inventory: {
    tile: TEAL,
    art: (
      <>
        <rect x="23.5" y="14.5" width="17" height="15" rx="2.5" fill={YELLOW} />
        <rect x="13.5" y="34.5" width="14" height="14" rx="2.5" {...line(WHITE)} />
        <rect x="36.5" y="34.5" width="14" height="14" rx="2.5" {...line(WHITE)} />
      </>
    ),
  },
  // Cart
  purchase: {
    tile: '#ffe1ce',
    art: (
      <>
        <path d="M12.5 16H18l5.5 22h20l5-15H20" {...line(DEEP)} />
        <circle cx="27" cy="47.5" r="4" fill={BLUE} />
        <circle cx="41" cy="47.5" r="4" fill={BLUE} />
      </>
    ),
  },
  // Balance: debit and credit
  accounting: {
    tile: '#d6e6f6',
    art: (
      <>
        <path d="M32 14v35M23 49.5h18M17 20.5h30" {...line(BLUE)} />
        <circle cx="17" cy="33" r="6.5" {...line(BLUE)} />
        <circle cx="47" cy="33" r="6.5" {...line(ORANGE)} />
      </>
    ),
  },
  // Gear
  manufacturing: {
    tile: ORANGE,
    art: (
      <>
        <circle cx="32" cy="32" r="11.5" {...line(INK, 6)} />
        <path d={GEAR_TEETH} {...line(INK, 6.5)} />
        <circle cx="32" cy="32" r="4" fill={WHITE} />
      </>
    ),
  },
  // Staff badge
  hr: {
    tile: '#fadce7',
    art: (
      <>
        <rect x="15" y="18.5" width="34" height="30" rx="4.5" {...line(PINK)} />
        <path d="M27 13.5h10" {...line(PINK)} />
        <circle cx="25.5" cy="30" r="4" fill={TEAL} />
        <path d="M36 29h5.5M23 40h18.5" {...line(PINK, 4)} />
      </>
    ),
  },
  // Task board
  projects: {
    tile: '#cdebe6',
    art: (
      <>
        <rect x="13" y="15" width="10.5" height="34" rx="3" fill={TEAL} />
        <rect x="27" y="15" width="10.5" height="21" rx="3" fill={TEAL} />
        <rect x="41" y="15" width="10.5" height="12" rx="3" fill={TEAL} />
        <rect x="41" y="31.5" width="10.5" height="12" rx="3" fill={ORANGE} />
      </>
    ),
  },
  // Lifebuoy
  helpdesk: {
    tile: BLUE,
    art: (
      <>
        <circle cx="32" cy="32" r="14" fill="none" stroke={WHITE} strokeWidth={10} />
        <circle
          cx="32"
          cy="32"
          r="14"
          fill="none"
          stroke="#ff9a5c"
          strokeWidth={10}
          strokeDasharray="9 12.991"
          strokeDashoffset={-6.5}
        />
      </>
    ),
  },
  // Shop front
  pos: {
    tile: YELLOW,
    art: (
      <>
        <path d="M17.5 33v13a3 3 0 0 0 3 3h23a3 3 0 0 0 3-3V33" {...line(INK)} />
        <path d="M18 14h9.3v11.5a5.8 5.8 0 0 1-11.6 0z" fill={PINK} />
        <path d="M27.3 14h9.4v11.5a4.7 4.7 0 0 1-9.4 0z" fill={WHITE} />
        <path d="M36.7 14H46l2.3 11.5a5.8 5.8 0 0 1-11.6 0z" fill={PINK} />
        <path d="M28 49v-8h8v8" {...line(INK, 4)} />
      </>
    ),
  },
  // Browser window and pointer
  website: {
    tile: TEAL,
    art: (
      <>
        <path
          d="M30 46H18.5a4 4 0 0 1-4-4V20.5a4 4 0 0 1 4-4h27a4 4 0 0 1 4 4V29M14.5 26h35"
          {...line(WHITE)}
        />
        <path
          d="M36 33l15.5 6-6.5 3-3 6.5z"
          fill={YELLOW}
          stroke={YELLOW}
          strokeWidth={3}
          strokeLinejoin="round"
        />
      </>
    ),
  },
};

const SIZES = { sm: 'size-8', md: 'size-10', lg: 'size-14' } as const;

/** The drawing without its <svg>, for use inside a larger picture. It covers 64 x 64 units. */
export function AppIconArt({ moduleKey }: { moduleKey: ModuleKey }) {
  const { tile, art } = ICONS[moduleKey];
  return (
    <>
      <rect width="64" height="64" rx="15" fill={tile} />
      {art}
    </>
  );
}

/** Decorative: always show the app's name next to it. */
export function AppIcon({
  moduleKey,
  size = 'md',
  className,
}: {
  moduleKey: ModuleKey;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 64 64" className={cx('shrink-0', SIZES[size], className)} aria-hidden>
      <AppIconArt moduleKey={moduleKey} />
    </svg>
  );
}
