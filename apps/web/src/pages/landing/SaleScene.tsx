import type { ModuleKey } from '@oboo/shared';
import { useRef, type CSSProperties } from 'react';
import { AppIcon } from '../../components/AppIcon';
import { DriftLines, Underline, type DriftLine } from './Brush';
import { FilmPlayer, type FilmControls } from './FilmPlayer';
import { PaymentIcon } from './PictureIcons';
import { SALE_STEPS } from './motion/films';
import { useGlide, useReducedMotion } from './motion/hooks';
import { clamp01 } from './motion/timeline';

const STEPS: { name: string; app?: ModuleKey; tint: string; at: number; until: number }[] = [
  { name: 'Deal', app: 'crm', tint: '#f7c6d7', at: SALE_STEPS.deal, until: SALE_STEPS.quote },
  { name: 'Quote', app: 'sales', tint: '#ffcba8', at: SALE_STEPS.quote, until: SALE_STEPS.delivery },
  { name: 'Delivery', app: 'inventory', tint: '#b5e3db', at: SALE_STEPS.delivery, until: SALE_STEPS.invoice },
  { name: 'Invoice', app: 'accounting', tint: '#bcd6f0', at: SALE_STEPS.invoice, until: SALE_STEPS.payment },
  { name: 'Payment', tint: '#fbdc85', at: SALE_STEPS.payment, until: SALE_STEPS.end },
];

const LINES: DriftLine[] = [
  { x: -10, y: 23, length: 24, thickness: 12, color: 'yellow', speed: 0.35 },
  { x: 62, y: 27, length: 48, thickness: 7, color: 'orange', speed: -0.3 },
  { x: 84, y: 46, length: 14, thickness: 14, color: 'pink', speed: -0.5 },
  { x: -14, y: 36, length: 18, thickness: 15, color: 'teal', speed: 0.6 },
  { x: 72, y: 36, length: 40, thickness: 9, color: 'blue', speed: -0.42 },
  { x: -20, y: 52, length: 44, thickness: 8, color: 'pink', speed: 0.3 },
  { x: 88, y: 55, length: 20, thickness: 15, color: 'yellow', speed: -0.55 },
  { x: -8, y: 72, length: 22, thickness: 13, color: 'blue', speed: 0.5 },
  { x: 64, y: 76, length: 48, thickness: 8, color: 'teal', speed: -0.34 },
  { x: -16, y: 90, length: 50, thickness: 10, color: 'orange', speed: 0.4 },
  { x: 80, y: 92, length: 26, thickness: 14, color: 'pink', speed: -0.5 },
];

/** A tall section whose content stays in place while you scroll: the logo forms, then opens the film of a sale. */
export function SaleScene() {
  const section = useRef<HTMLElement>(null);
  const steps = useRef<HTMLDivElement>(null);
  const film = useRef<FilmControls>(null);
  const opened = useRef(0);
  const calm = useReducedMotion();

  useGlide(
    () => section.current!,
    (top, height) => {
      const lead = innerHeight * 0.45;
      opened.current = clamp01((lead - top) / ((height - innerHeight) * 0.86 + lead));
      film.current!.open(opened.current);
    },
  );

  const showProgress = (time: number) => {
    STEPS.forEach(({ at, until }, i) => {
      const button = steps.current!.children[i] as HTMLElement;
      button.style.setProperty('--done', clamp01((time - at) / (until - at)).toFixed(3));
    });
  };

  const jump = (at: number) => {
    film.current!.playFrom(at + 0.01);
    if (calm || opened.current === 1) return;
    const { top, height } = section.current!.getBoundingClientRect();
    scrollBy({ top: top + (height - innerHeight) * 0.9 });
  };

  return (
    <section ref={section} className="lp-sale" id="sale">
      <div className="lp-pin">
        <DriftLines lines={LINES} />
        <h2 data-draw>
          Watch <Underline color="pink">one sale</Underline> run through the shop
        </h2>
        <FilmPlayer
          film="sale"
          label="Animated film. A customer asks for 40 mugs, the quotation is confirmed, the mugs are packed and stock falls from 100 to 60, the invoice copies the order, and the payment balances the books."
          controls={film}
          onTime={showProgress}
        />
        <div ref={steps} className="lp-steps" role="group" aria-label="Jump to a step">
          {STEPS.map(({ name, app, tint, at }) => (
            <button
              key={name}
              type="button"
              style={{ '--tint': tint } as CSSProperties}
              onClick={() => jump(at)}
            >
              {app ? <AppIcon moduleKey={app} size="sm" /> : <PaymentIcon />}
              <span>{name}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
