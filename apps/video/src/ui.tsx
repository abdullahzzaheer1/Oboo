/**
 * Shared drawings and moves for the scenes. Every scene draws on a 1600 × 900 board,
 * which the video scales to 1920 × 1080 (or fits into the tall size).
 */
import type { ReactNode } from 'react';
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

export const C = {
  orange: '#F26A1B',
  deep: '#B94305',
  ink: '#2A1608',
  soft: '#5B4A3F',
  cream: '#FFF3EA',
  blue: '#1D5FA6',
  navy: '#123A6B',
  teal: '#0E8577',
  darkTeal: '#0B5C52',
  yellow: '#F5B301',
  pink: '#C93A73',
  white: '#FFFFFF',
};
export const LABEL = 'Barlow, sans-serif';
export const HAND = 'Kalam, cursive';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** 0 → 1 between two frames, easing out. */
export const progress = (frame: number, from: number, length: number, easing = Easing.out(Easing.cubic)) =>
  interpolate(frame, [from, from + length], [0, 1], { ...clamp, easing });

/** A springy 0 → 1 that starts at a frame, for things that pop in. */
export const popAt = (frame: number, fps: number, from: number, damping = 12) =>
  spring({ frame: frame - from, fps, config: { damping, mass: 0.7 } });

export function useProgress(from: number, length: number, easing = Easing.out(Easing.cubic)) {
  return progress(useCurrentFrame(), from, length, easing);
}

export function usePop(from: number, damping = 12) {
  const { fps } = useVideoConfig();
  return popAt(useCurrentFrame(), fps, from, damping);
}

export const mix = (p: number, a: number, b: number) => a + (b - a) * p;

/** The board every scene draws on. */
export function Board({ bg, children }: { bg: string; children: ReactNode }) {
  return (
    <AbsoluteFill style={{ background: bg }}>
      <svg viewBox="0 0 1600 900" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <Patterns />
        {children}
      </svg>
    </AbsoluteFill>
  );
}

/** Pops a group in from its own centre. */
export function Pop({
  at,
  x,
  y,
  children,
  damping,
}: {
  at: number;
  x: number;
  y: number;
  children: ReactNode;
  damping?: number;
}) {
  const p = usePop(at, damping);
  return (
    <g transform={`translate(${x} ${y}) scale(${p}) translate(${-x} ${-y})`} opacity={Math.min(1, p * 2)}>
      {children}
    </g>
  );
}

/** Slides a group in from an offset while it fades in. */
export function Slide({
  at,
  dx = 0,
  dy = 0,
  length = 16,
  children,
}: {
  at: number;
  dx?: number;
  dy?: number;
  length?: number;
  children: ReactNode;
}) {
  const p = useProgress(at, length);
  return (
    <g transform={`translate(${mix(p, dx, 0)} ${mix(p, dy, 0)})`} opacity={p}>
      {children}
    </g>
  );
}

export const Text = ({
  x,
  y,
  size,
  children,
  color = C.ink,
  weight = 600,
  anchor = 'start',
  font = LABEL,
  opacity,
  decoration,
}: {
  x: number;
  y: number;
  size: number;
  children: ReactNode;
  color?: string;
  weight?: number;
  anchor?: 'start' | 'middle' | 'end';
  font?: string;
  opacity?: number;
  decoration?: string;
}) => (
  <text
    x={x}
    y={y}
    fontSize={size}
    fill={color}
    fontWeight={weight}
    textAnchor={anchor}
    fontFamily={font}
    opacity={opacity}
    textDecoration={decoration}
  >
    {children}
  </text>
);

export const Shadow = ({
  x,
  y,
  w,
  h,
  r = 24,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
}) => <rect x={x + 10} y={y + 14} width={w} height={h} rx={r} fill={C.ink} opacity={0.12} />;

/** Fabric prints, used by the rolls and swatches. */
function Patterns() {
  return (
    <defs>
      <pattern id="floral" width="60" height="60" patternUnits="userSpaceOnUse">
        <rect width="60" height="60" fill="#F7C6D7" />
        <circle cx="15" cy="15" r="9" fill={C.pink} />
        <circle cx="15" cy="15" r="3.5" fill={C.yellow} />
        <circle cx="45" cy="45" r="7" fill={C.blue} />
        <circle cx="45" cy="45" r="2.5" fill="#fff" />
        <path d="M38 12q6-8 12 0q-6 8-12 0z" fill={C.teal} />
        <path d="M8 42q6-8 12 0q-6 8-12 0z" fill={C.teal} />
      </pattern>
      <pattern id="stripe" width="36" height="36" patternUnits="userSpaceOnUse">
        <rect width="36" height="36" fill="#BCD6F0" />
        <rect width="12" height="36" fill={C.blue} />
        <rect x="18" width="4" height="36" fill="#fff" />
      </pattern>
      <pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse">
        <rect width="28" height="28" fill="#FBDC85" />
        <circle cx="7" cy="7" r="5" fill={C.deep} />
        <circle cx="21" cy="21" r="5" fill={C.deep} />
      </pattern>
      <pattern id="block" width="56" height="56" patternUnits="userSpaceOnUse">
        <rect width="56" height="56" fill="#B5E3DB" />
        <path d="M28 6l22 22-22 22L6 28z" fill="none" stroke={C.teal} strokeWidth="6" />
        <circle cx="28" cy="28" r="6" fill={C.orange} />
      </pattern>
      <pattern id="plain" width="20" height="20" patternUnits="userSpaceOnUse">
        <rect width="20" height="20" fill="#FFFAF5" />
        <path d="M0 10h20" stroke="#EFE3D8" strokeWidth="2" />
      </pattern>
    </defs>
  );
}

export type Print = 'floral' | 'stripe' | 'dots' | 'block' | 'plain';

/** A roll of cloth lying down, with its rolled end showing. */
export function Roll({ x, y, w, h, print }: { x: number; y: number; w: number; h: number; print: Print }) {
  const ex = x + h * 0.35;
  const cy = y + h / 2;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={`url(#${print})`} />
      <rect x={x} y={y + h * 0.62} width={w} height={h * 0.38} rx={h * 0.19} fill={C.ink} opacity={0.12} />
      <ellipse cx={ex} cy={cy} rx={h * 0.32} ry={h / 2} fill="#FFFAF5" />
      <ellipse cx={ex} cy={cy} rx={h * 0.2} ry={h * 0.32} fill="none" stroke="#D9C7B8" strokeWidth="4" />
      <ellipse cx={ex} cy={cy} rx={h * 0.07} ry={h * 0.12} fill="#8A6A55" />
    </g>
  );
}

export function Coin({ x, y, r = 42 }: { x: number; y: number; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y + 8} r={r} fill="#B98200" />
      <circle cx={x} cy={y} r={r} fill={C.yellow} />
      <circle cx={x} cy={y} r={r * 0.7} fill="none" stroke="#FFF3C4" strokeWidth="5" />
      <Text x={x} y={y + r * 0.33} size={r} color="#8A5A00" weight={700} anchor="middle">
        $
      </Text>
    </g>
  );
}

/** A document: coloured head, lines of amounts and a total. */
export function Sheet({
  x,
  y,
  w,
  h,
  head,
  color,
  rows,
  total,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  head: string;
  color: string;
  rows: [string, string][];
  total: string;
}) {
  const line = y + 112 + rows.length * 56;
  return (
    <g>
      <Shadow x={x} y={y} w={w} h={h} />
      <rect x={x} y={y} width={w} height={h} rx={24} fill="#fff" />
      <path d={`M${x} ${y + 24}a24 24 0 0 1 24-24h${w - 48}a24 24 0 0 1 24 24v62H${x}z`} fill={color} />
      <Text x={x + 34} y={y + 58} size={34} color="#fff" weight={700}>
        {head}
      </Text>
      {rows.map(([label, amount], i) => (
        <g key={label}>
          <Text x={x + 34} y={y + 140 + i * 56} size={30}>
            {label}
          </Text>
          <Text x={x + w - 34} y={y + 140 + i * 56} size={30} anchor="end">
            {amount}
          </Text>
        </g>
      ))}
      <path d={`M${x + 34} ${line}h${w - 68}`} stroke="#EADFD5" strokeWidth="4" />
      <Text x={x + 34} y={line + 56} size={38} weight={700}>
        Total
      </Text>
      <Text x={x + w - 34} y={line + 56} size={38} weight={700} anchor="end">
        {total}
      </Text>
    </g>
  );
}

const PIECE = 'M0 24A24 24 0 0 1 24 0H40V21H27A6 6 0 0 0 21 27V40H0Z';
/** Where each logo piece sits, and its turn. The top right piece is the deep one. */
export const LOGO_PIECES = [
  { x: 2, y: 13, turn: 0, fill: C.orange },
  { x: 47, y: 58, turn: 180, fill: C.orange },
  { x: 2, y: 58, turn: 270, fill: C.orange },
  { x: 58, y: 2, turn: 90, fill: C.deep },
];
const LETTERS =
  'M22 0H44C56.15 0 66 9.85 66 22V50C66 62.15 56.15 72 44 72H22C9.85 72 0 62.15 0 50V22C0 9.85 9.85 0 22 0ZM24 14H42C47.52 14 52 18.48 52 24V48C52 53.52 47.52 58 42 58H24C18.48 58 14 53.52 14 48V24C14 18.48 18.48 14 24 14ZM94 20H110C119.94 20 128 28.06 128 38V54C128 63.94 119.94 72 110 72H94C84.06 72 76 63.94 76 54V38C76 28.06 84.06 20 94 20ZM96 34H108C111.31 34 114 36.69 114 40V52C114 55.31 111.31 58 108 58H96C92.69 58 90 55.31 90 52V40C90 36.69 92.69 34 96 34ZM153 20H169C178.94 20 187 28.06 187 38V54C187 63.94 178.94 72 169 72H153C143.06 72 135 63.94 135 54V38C135 28.06 143.06 20 153 20ZM155 34H167C170.31 34 173 36.69 173 40V52C173 55.31 170.31 58 167 58H155C151.69 58 149 55.31 149 52V40C149 36.69 151.69 34 155 34ZM212 20H228C237.94 20 246 28.06 246 38V54C246 63.94 237.94 72 228 72H212C202.06 72 194 63.94 194 54V38C194 28.06 202.06 20 212 20ZM214 34H226C229.31 34 232 36.69 232 40V52C232 55.31 229.31 58 226 58H214C210.69 58 208 55.31 208 52V40C208 36.69 210.69 34 214 34Z';
const STEM = 'M76 0H90V20H100V34H90V58H100V72H76Z';
/** The corner each piece flies in from. */
const FROM = [
  [-1, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
];

/**
 * The Oboo logo, 390 × 120 units. `gather` (0 → 1) brings the pieces in from far away;
 * `write` (0 → 1) reveals the lettering from left to right.
 */
export function Logo({
  x,
  y,
  scale,
  gather = 1,
  write = 1,
  id,
}: {
  x: number;
  y: number;
  scale: number;
  gather?: number;
  write?: number;
  id: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g transform="translate(10 10)">
        {LOGO_PIECES.map((p, i) => {
          const away = (1 - gather) * 160;
          const [dx, dy] = FROM[i];
          return (
            <path
              key={i}
              d={PIECE}
              fill={p.fill}
              transform={`translate(${p.x + dx * away} ${p.y + dy * away}) rotate(${p.turn + (1 - gather) * 90} 20 20)`}
              opacity={Math.min(1, gather * 3)}
            />
          );
        })}
      </g>
      <clipPath id={`write-${id}`}>
        <rect x={130} y={0} width={260 * write} height={120} />
      </clipPath>
      <g clipPath={`url(#write-${id})`}>
        <g transform="translate(132 27)">
          <path fill="#2B211B" fillRule="evenodd" d={LETTERS} />
          <path fill="#2B211B" d={STEM} />
        </g>
      </g>
    </g>
  );
}

/** The spoken line, also written at the bottom for people watching with the sound off. */
export function Subtitle({ text }: { text: string }) {
  const p = useProgress(3, 10);
  return (
    <AbsoluteFill
      style={{
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: '5.2%',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          opacity: p,
          transform: `translateY(${(1 - p) * 16}px)`,
          maxWidth: '86%',
          background: 'rgba(29,20,16,0.88)',
          color: '#fff',
          fontFamily: LABEL,
          fontWeight: 600,
          fontSize: 46,
          lineHeight: 1.2,
          padding: '14px 36px 16px',
          borderRadius: 999,
          textAlign: 'center',
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
}

/** A circle that opens from the middle at the start of a scene, to move from one scene to the next. */
export function Wipe({ children, length = 12 }: { children: ReactNode; length?: number }) {
  const p = useProgress(0, length, Easing.inOut(Easing.cubic));
  const radius = p * 75;
  return (
    <AbsoluteFill style={{ clipPath: p >= 1 ? undefined : `circle(${radius}% at 50% 50%)` }}>
      {children}
    </AbsoluteFill>
  );
}
