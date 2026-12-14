import type { CSSProperties, ReactNode } from 'react';
import { useRef } from 'react';
import { Link } from 'react-router';
import { useGlide } from './motion/hooks';
import './brush.css';

/** Named colours from brush.css. */
export type BrushColor =
  'yellow' | 'pink' | 'teal' | 'blue' | 'orange' | 'peach' | 'rose' | 'mint' | 'sky' | 'red' | 'white';
const paint = (color: BrushColor) => `var(--lp-${color})`;

const SWIPE = 'M9 15L188 9 12 27 193 24 7 40 182 43';

/** One brush stroke, stretched to fit what it decorates. It draws itself when its [data-draw] block appears. */
function Stroke({ size, d, color, width }: { size: string; d: string; color: BrushColor; width: number }) {
  return (
    <svg viewBox={`0 0 ${size}`} preserveAspectRatio="none" aria-hidden>
      <path pathLength="1" stroke={paint(color)} strokeWidth={width} d={d} />
    </svg>
  );
}

interface MarkProps {
  color: BrushColor;
  children: ReactNode;
}

/** A few words on a broad swipe of paint. */
export const Swipe = ({ color, children }: MarkProps) => (
  <span className="lp-mark lp-swipe">
    {children}
    <Stroke size="200 52" d={SWIPE} color={color} width={17} />
  </span>
);

export const Underline = ({ color, children }: MarkProps) => (
  <span className="lp-mark lp-underline">
    {children}
    <Stroke size="200 20" d="M4 12C56 5 138 3 196 6 150 8 96 11 48 16" color={color} width={5.5} />
  </span>
);

export const Circled = ({ color, children }: MarkProps) => (
  <span className="lp-mark lp-circled">
    {children}
    <Stroke
      size="200 70"
      d="M158 9C112-2 22 2 8 30-4 56 60 68 112 66 172 63 204 44 191 25 180 8 128 2 84 8"
      color={color}
      width={5}
    />
  </span>
);

/** Four short strokes that point at something worth noticing. */
export function Ticks() {
  return (
    <svg className="lp-doodle lp-ticks" viewBox="0 0 74 66" aria-hidden>
      <path pathLength="1" stroke={paint('pink')} d="M66 8l-4 18" />
      <path pathLength="1" stroke={paint('yellow')} d="M42 8l8 21" />
      <path pathLength="1" stroke={paint('teal')} d="M16 24l20 14" />
      <path pathLength="1" stroke={paint('blue')} d="M8 54l22-3" />
    </svg>
  );
}

/** A burst of brush strokes around a headline. It keeps pulsing. */
export function Rays({ className }: { className: string }) {
  return (
    <svg className={`lp-doodle lp-rays ${className}`} viewBox="0 0 160 100" aria-hidden>
      <path pathLength="1" stroke={paint('yellow')} d="M80 70V18" />
      <path pathLength="1" stroke={paint('white')} d="M104 74l22-40" />
      <path pathLength="1" stroke={paint('yellow')} d="M118 88l32-16" />
      <path pathLength="1" stroke={paint('white')} d="M56 74L34 34" />
      <path pathLength="1" stroke={paint('yellow')} d="M42 88L10 72" />
      <path pathLength="1" stroke={paint('peach')} d="M136 14v.1M22 14v.1" />
    </svg>
  );
}

/** A header link that gets its own colour of paint on hover. `to` is a #section or a page. */
export function BrushLink({ to, color, light, children }: MarkProps & { to: string; light?: boolean }) {
  const content = (
    <>
      {children}
      <Stroke size="200 52" d={SWIPE} color={color} width={19} />
    </>
  );
  const className = light ? 'lp-tab lp-tab-light' : 'lp-tab';
  return to.startsWith('#') ? (
    <a href={to} className={className}>
      {content}
    </a>
  ) : (
    <Link to={to} className={className}>
      {content}
    </Link>
  );
}

export interface DriftLine {
  /** Left edge and top, in % of the section. */
  x: number;
  y: number;
  /** In % of the screen's width. */
  length: number;
  /** In pixels. */
  thickness: number;
  color: BrushColor;
  /** How far it moves for each pixel of scroll. Negative goes left. */
  speed: number;
}

/** Coloured brush lines behind a section that drift sideways as the page moves. */
export function DriftLines({ lines }: { lines: DriftLine[] }) {
  const box = useRef<HTMLDivElement>(null);
  useGlide(
    () => box.current!.closest('section')!,
    (top, height) => {
      const middle = top + height / 2 - innerHeight / 2;
      if (Math.abs(middle) > innerHeight + height / 2) return;
      lines.forEach(({ speed }, i) => {
        const line = box.current!.children[i] as HTMLElement;
        line.style.transform = `translateX(${(middle * speed).toFixed(1)}px)`;
      });
    },
  );
  return (
    <div ref={box} className="lp-drift" aria-hidden>
      {lines.map(({ x, y, length, thickness, color }) => (
        <i
          key={`${x} ${y}`}
          className={y > 20 && y < 40 ? 'lp-drift-upper' : undefined}
          style={
            {
              '--y': `${y}%`,
              '--h': `${thickness}px`,
              left: `${x}%`,
              width: `${length}vw`,
              background: paint(color),
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
