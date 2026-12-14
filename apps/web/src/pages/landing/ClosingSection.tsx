import type { ModuleKey } from '@oboo/shared';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { AppIconArt } from '../../components/AppIcon';
import { LOGO_CORNERS } from '../../components/logoShapes';
import { useGlide, usePlayback, useReducedMotion } from './motion/hooks';
import { clamp01, mix, part } from './motion/timeline';
import { PlayButton } from './PlayButton';

const PIECES = ['#f5b301', '#ffffff', '#5bb9ac', '#e0689a'];
const APPS: ModuleKey[] = ['crm', 'sales', 'inventory', 'accounting'];
/** Seconds for one quarter turn and its rest. */
const TURN = 2.6;
/** The middle of the logo, on its own grid. */
const CENTRE = 'translate(218 262)';
/** The top-right piece of the logo sits further out than the others. */
const lift = (corner: number) => (corner % 4 === 1 ? 44 : 0);

/**
 * The logo that never stops. The pieces are one shape turned four ways, so after each quarter turn they form
 * the logo again in new colours, and the next app appears in the middle. `arrived` is how far the pieces have
 * come in from outside, 0..1.
 */
function drawLogo(svg: SVGSVGElement, time: number, arrived: number) {
  const turn = Math.floor(time / TURN);
  const s = time - turn * TURN;
  const breath = 1 + Math.sin(time * 2.4) * 4;
  svg.querySelectorAll<SVGElement>('[data-piece]').forEach((piece, i) => {
    const p = part(s, i * 0.07, 0.95 + i * 0.07);
    const away = 1 - part(arrived, i * 0.08, 0.7 + i * 0.1, 'out');
    const out = mix(lift(i + turn), lift(i + turn + 1), p) + Math.sin(Math.PI * p) * 10 + breath + away * 260;
    const angle = 90 * (i + turn + p) - away * 120;
    piece.setAttribute(
      'transform',
      `${CENTRE} rotate(${angle.toFixed(2)}) translate(${(-out).toFixed(2)} ${(-out).toFixed(2)})`,
    );
    piece.style.opacity = String(1 - away * 0.9);
  });
  svg.querySelectorAll<SVGElement>('[data-app]').forEach((app, i) => {
    const shown =
      i === turn % APPS.length
        ? part(s, 0.75, 1.2, 'back') * (1 - part(s, TURN - 0.3, TURN, 'in')) * arrived
        : 0;
    app.setAttribute(
      'transform',
      `${CENTRE} rotate(${((shown - 1) * 40).toFixed(1)}) scale(${Math.max(0.001, shown).toFixed(3)})`,
    );
    app.style.visibility = shown > 0.01 ? '' : 'hidden';
  });
}

/** The last section of the page: the moving logo beside the call to action. */
export function ClosingSection({ children }: { children: ReactNode }) {
  const calm = useReducedMotion();
  const logo = useRef<SVGSVGElement>(null);
  const time = useRef(0);
  const arrived = useRef(0);

  const { ref, playing, toggle } = usePlayback<HTMLElement>((seconds) => {
    time.current = (time.current + seconds) % (TURN * APPS.length);
    drawLogo(logo.current!, time.current, arrived.current);
  });
  useGlide(
    () => ref.current!,
    (top, height) => {
      arrived.current = clamp01((innerHeight - top - 60) / (height * 0.75));
      if (!playing) drawLogo(logo.current!, time.current, arrived.current);
    },
  );
  useLayoutEffect(() => {
    if (calm) arrived.current = 1;
    drawLogo(logo.current!, calm ? 1.6 : time.current, arrived.current);
  }, [calm]);

  return (
    <section ref={ref} className="lp-end" data-draw>
      <svg ref={logo} className="lp-end-logo" viewBox="8 34 440 440" aria-hidden>
        {PIECES.map((color) => (
          <g key={color} data-piece>
            <path fill={color} transform="translate(-218 -262)" d={LOGO_CORNERS.tl} />
          </g>
        ))}
        {APPS.map((key) => (
          <g key={key} data-app>
            <rect x="-60" y="-60" width="120" height="120" rx="31" fill="#fff" />
            <g transform="translate(-52 -52) scale(1.625)">
              <AppIconArt moduleKey={key} />
            </g>
          </g>
        ))}
      </svg>
      <div className="lp-wrap lp-section">{children}</div>
      <PlayButton playing={playing} onClick={toggle} />
    </section>
  );
}
