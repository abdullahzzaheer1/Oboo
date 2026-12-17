/**
 * Pieces the explainer's scenes share: the strip of app icons, an app's title, a mouse pointer,
 * ticks, counters, a phone and a browser window, and the "done!" badge that goes with the sung
 * stinger. They draw on the same 1600 × 900 board as the promo (see ../ui.tsx).
 */
import type { ReactNode } from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { C, HAND, Shadow, Text, mix, popAt, progress } from '../ui';
import { AppIcon, type AppKey } from './icons';
import { DONE } from './story';

export const TOUR: AppKey[] = [
  'contacts',
  'products',
  'crm',
  'sales',
  'inventory',
  'purchase',
  'accounting',
  'pos',
  'manufacturing',
  'hr',
  'projects',
  'helpdesk',
  'website',
];

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** The 13 apps along the top; the ones this scene is about stand out. */
export function TourStrip({ active }: { active: AppKey[] }) {
  const frame = useCurrentFrame();
  const size = 44;
  const gap = 14;
  const left = (1600 - (TOUR.length * (size + gap) - gap)) / 2;
  return (
    <g>
      <rect
        x={left - 22}
        y={18}
        width={TOUR.length * (size + gap) - gap + 44}
        height={76}
        rx={38}
        fill="#fff"
        opacity={0.7}
      />
      {TOUR.map((app, i) => {
        const on = active.includes(app);
        const grow = on ? popAt(frame, 30, 12 + i, 10) : 0;
        const scale = 1 + grow * 0.32;
        const x = left + i * (size + gap);
        return (
          <g key={app} opacity={on ? 1 : 0.42}>
            <g
              transform={`translate(${x + size / 2} ${56}) scale(${scale}) translate(${-size / 2} ${-size / 2})`}
            >
              <AppIcon app={app} x={0} y={0} size={size} />
            </g>
          </g>
        );
      })}
    </g>
  );
}

/** Soft round shapes in the background that drift a little, so no board is ever plain. */
export function Blobs({ color, second = color }: { color: string; second?: string }) {
  const frame = useCurrentFrame();
  const drift = Math.sin(frame / 40) * 14;
  return (
    <g>
      <circle cx={1460 + drift} cy={760} r={250} fill={color} />
      <circle cx={-40} cy={180 - drift} r={190} fill={second} />
      <circle cx={700 - drift} cy={880} r={70} fill={second} opacity={0.7} />
    </g>
  );
}

/** The app (or apps) a scene is about, its name and what it does for you, on the left. */
export function AppTitle({
  apps,
  name,
  benefit,
  color,
}: {
  apps: AppKey[];
  name: string;
  benefit: string[];
  color: string;
}) {
  const frame = useCurrentFrame();
  const size = apps.length === 1 ? 150 : apps.length === 2 ? 124 : 104;
  const step = size + 18;
  const nameIn = progress(frame, 18, 14);
  const benefitIn = progress(frame, 26, 16);
  return (
    <g>
      {apps.map((app, i) => {
        const p = popAt(frame, 30, 10 + i * 4, 11);
        const x = 100 + i * step;
        const y = 190;
        const bob = Math.sin((frame + i * 20) / 22) * 5;
        return (
          <g
            key={app}
            transform={`translate(${x + size / 2} ${y + size / 2 + bob}) scale(${p}) rotate(${(1 - p) * -20})`}
          >
            <rect
              x={-size / 2 + 8}
              y={-size / 2 + 12}
              width={size}
              height={size}
              rx={size * 0.23}
              fill={C.ink}
              opacity={0.13}
            />
            <AppIcon app={app} x={-size / 2} y={-size / 2} size={size} />
          </g>
        );
      })}
      <g opacity={nameIn} transform={`translate(${(1 - nameIn) * -40} 0)`}>
        <Text x={100} y={440} size={apps.length > 1 ? 52 : 66} weight={700}>
          {name}
        </Text>
      </g>
      <g opacity={benefitIn}>
        {benefit.map((line, i) => (
          <Text key={line} x={102} y={506 + i * 52} size={42} weight={700} color={color} font={HAND}>
            {line}
          </Text>
        ))}
      </g>
    </g>
  );
}

/** A card with a soft shadow. */
export function Card({
  x,
  y,
  w,
  h,
  r = 26,
  fill = '#fff',
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
  fill?: string;
  children?: ReactNode;
}) {
  return (
    <g>
      <Shadow x={x} y={y} w={w} h={h} r={r} />
      <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} />
      {children}
    </g>
  );
}

/** A round tick that pops in and draws its check. */
export function Tick({
  x,
  y,
  at,
  r = 26,
  color = C.teal,
}: {
  x: number;
  y: number;
  at: number;
  r?: number;
  color?: string;
}) {
  const frame = useCurrentFrame();
  const p = popAt(frame, 30, at, 10);
  const draw = progress(frame, at + 4, 10);
  return (
    <g transform={`translate(${x} ${y}) scale(${p})`}>
      <circle r={r} fill={color} />
      <path
        d={`M${-r * 0.45} 0L${-r * 0.1} ${r * 0.35}L${r * 0.5} ${-r * 0.35}`}
        fill="none"
        stroke="#fff"
        strokeWidth={r * 0.22}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={1 - draw}
      />
    </g>
  );
}

/** A number that counts from one value to another. */
export function useCount(from: number, to: number, at: number, length = 30) {
  const frame = useCurrentFrame();
  return Math.round(mix(progress(frame, at, length, Easing.inOut(Easing.cubic)), from, to));
}

export interface Stop {
  /** Frame at which the pointer is here. */
  f: number;
  x: number;
  y: number;
  /** Presses down here. */
  press?: boolean;
}

/** Where the pointer is at a frame, gliding between stops. */
export function pointerAt(frame: number, stops: Stop[]) {
  const f = stops.map((s) => s.f);
  const ease = Easing.inOut(Easing.cubic);
  const at = (key: 'x' | 'y') =>
    interpolate(
      frame,
      f,
      stops.map((s) => s[key]),
      { ...clamp, easing: ease },
    );
  return { x: at('x'), y: at('y') };
}

/** A mouse pointer that moves through stops and clicks where it presses. */
export function Pointer({ stops, appear = stops[0].f - 8 }: { stops: Stop[]; appear?: number }) {
  const frame = useCurrentFrame();
  const { x, y } = pointerAt(frame, stops);
  const shown = progress(frame, appear, 8);
  const press = stops.filter((s) => s.press).map((s) => s.f);
  const down = press.some((f) => frame >= f - 2 && frame < f + 5);
  const ring = press.map((f) => frame - f).find((t) => t >= 0 && t < 14);
  return (
    <g opacity={shown}>
      {ring !== undefined && (
        <circle
          cx={x}
          cy={y}
          r={14 + ring * 3}
          fill="none"
          stroke={C.orange}
          strokeWidth={5}
          opacity={1 - ring / 14}
        />
      )}
      <g transform={`translate(${x} ${y}) scale(${down ? 0.86 : 1})`}>
        <path
          d="M0 0L0 46L12 35L21 56L31 51L22 31L38 30Z"
          fill={C.ink}
          stroke="#fff"
          strokeWidth={4}
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}

/** A phone with its screen; children draw on the screen, in the phone's own units. */
export function Phone({
  x,
  y,
  scale = 1,
  children,
}: {
  x: number;
  y: number;
  scale?: number;
  children?: ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <Shadow x={0} y={0} w={300} h={560} r={44} />
      <rect width={300} height={560} rx={44} fill="#2B211B" />
      <rect x={16} y={34} width={268} height={500} rx={28} fill="#fff" />
      <rect x={110} y={14} width={80} height={9} rx={4.5} fill="#4A3A30" />
      {children}
    </g>
  );
}

/** A browser window with a title bar. */
export function Browser({
  x,
  y,
  w,
  h,
  title,
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  children?: ReactNode;
}) {
  return (
    <g>
      <Card x={x} y={y} w={w} h={h} r={22} />
      <path d={`M${x} ${y + 22}a22 22 0 0 1 22-22h${w - 44}a22 22 0 0 1 22 22v34H${x}z`} fill="#F1E6DD" />
      {[C.pink, C.yellow, C.teal].map((color, i) => (
        <circle key={color} cx={x + 30 + i * 24} cy={y + 28} r={7} fill={color} />
      ))}
      <rect x={x + 120} y={y + 14} width={w - 160} height={28} rx={14} fill="#fff" />
      <Text x={x + 140} y={y + 35} size={18} color={C.soft} weight={500}>
        {title}
      </Text>
      {children}
    </g>
  );
}

/** A small rounded label. */
export function Chip({
  x,
  y,
  text,
  fill,
  color = C.ink,
  size = 24,
}: {
  x: number;
  y: number;
  text: string;
  fill: string;
  color?: string;
  size?: number;
}) {
  const w = text.length * size * 0.56 + size * 1.3;
  return (
    <g>
      <rect x={x} y={y} width={w} height={size * 1.7} rx={size * 0.85} fill={fill} />
      <Text x={x + w / 2} y={y + size * 1.18} size={size} color={color} weight={700} anchor="middle">
        {text}
      </Text>
    </g>
  );
}

const CONFETTI = [
  C.orange,
  C.pink,
  C.teal,
  C.yellow,
  C.blue,
  C.deep,
  C.pink,
  C.teal,
  C.yellow,
  C.orange,
  C.blue,
  C.pink,
];

/**
 * What you see while the voice sings "tu-tu-tu... done!": three dots hop on the "tu"s, then a
 * deep orange badge with a tick lands on "done!" and confetti bursts out. `at` is the frame the
 * stinger starts.
 */
export function DoneBadge({
  at,
  label,
  x = 800,
  y = 420,
}: {
  at: number;
  label: string;
  x?: number;
  y?: number;
}) {
  const frame = useCurrentFrame();
  const hit = at + DONE.hit;
  if (frame < at - 2) return null;
  const badge = popAt(frame, 30, hit - 2, 9);
  const dotsOut = progress(frame, hit - 2, 6);
  const width = Math.max(380, label.length * 34 + 190);
  return (
    <g>
      {/* The three "tu" dots. */}
      <g opacity={1 - dotsOut}>
        {DONE.tu.map((tu, i) => {
          const t = frame - (at + tu);
          const hop = t >= 0 && t < 10 ? Math.sin((t / 10) * Math.PI) : 0;
          const lit = frame >= at + tu - 1;
          return (
            <circle
              key={tu}
              cx={x - 70 + i * 70}
              cy={y - hop * 46}
              r={24}
              fill={[C.pink, C.yellow, C.teal][i]}
              opacity={lit ? 1 : 0.25}
              stroke="#fff"
              strokeWidth={5}
            />
          );
        })}
      </g>
      {/* Confetti from the badge. */}
      {frame >= hit &&
        CONFETTI.map((color, i) => {
          const t = progress(frame, hit, 26);
          const angle = (i / CONFETTI.length) * Math.PI * 2 + 0.3;
          const dist = 120 + t * (width * 0.55);
          return (
            <rect
              key={i}
              x={x + Math.cos(angle) * dist - 8}
              y={y + Math.sin(angle) * dist * 0.55 - 8 + t * t * 40}
              width={16}
              height={16}
              rx={4}
              fill={color}
              opacity={1 - t}
              transform={`rotate(${t * 360 + i * 30} ${x + Math.cos(angle) * dist} ${y + Math.sin(angle) * dist * 0.55})`}
            />
          );
        })}
      <g
        transform={`translate(${x} ${y}) scale(${badge}) rotate(${(1 - badge) * -8})`}
        opacity={Math.min(1, badge * 2)}
      >
        <rect x={-width / 2 + 10} y={-66} width={width} height={132} rx={66} fill={C.ink} opacity={0.16} />
        <rect x={-width / 2} y={-80} width={width} height={132} rx={66} fill={C.deep} />
        <circle cx={-width / 2 + 70} cy={-14} r={42} fill="#fff" />
        <path
          d={`M${-width / 2 + 50} -14l14 15l28-30`}
          fill="none"
          stroke={C.deep}
          strokeWidth={10}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Text x={-width / 2 + 130} y={6} size={58} color="#fff" weight={700}>
          {label}
        </Text>
      </g>
    </g>
  );
}
