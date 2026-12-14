import { BRAND } from '@oboo/shared';
import { LOGO_CORNERS, LOGO_LETTERS } from './logoShapes';
import { cx } from './ui';

/** `onBrand` is the white version (brand/oboo-logo-white.svg), for deep orange and dark backgrounds. */
type LogoTone = 'color' | 'onBrand';

const PIECE = { color: 'fill-brand-500', onBrand: 'fill-white' };
const LIFTED_PIECE = { color: 'fill-brand-700', onBrand: 'fill-brand-200' };

export function LogoPieces({ tone = 'color' }: { tone?: LogoTone }) {
  return (
    <>
      {Object.entries(LOGO_CORNERS).map(([corner, d]) => (
        <path
          key={corner}
          data-corner={corner}
          d={d}
          className={(corner === 'tr' ? LIFTED_PIECE : PIECE)[tone]}
        />
      ))}
    </>
  );
}

export function LogoLetters({ tone = 'color' }: { tone?: LogoTone }) {
  return (
    <g fill={tone === 'color' ? '#2b211b' : '#ffffff'} fillRule="evenodd">
      {LOGO_LETTERS.map((d) => (
        <path key={d} d={d} />
      ))}
    </g>
  );
}

/** The symbol on its own, for tight spaces such as the app header. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="40 40 400 400" className={cx('size-8', className)} aria-hidden>
      <LogoPieces />
    </svg>
  );
}

/** The symbol with the Oboo lettering. */
export function Logo({ className, tone }: { className?: string; tone?: LogoTone }) {
  return (
    <svg viewBox="40 40 1480 400" className={cx('h-9 w-auto', className)} role="img" aria-label={BRAND.name}>
      <LogoPieces tone={tone} />
      <LogoLetters tone={tone} />
    </svg>
  );
}
