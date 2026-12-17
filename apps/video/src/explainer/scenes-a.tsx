/**
 * The first half of the explainer: the welcome, the problem, how Oboo joins it up, setting it up,
 * and the apps from Contacts to Accounting. Frames count from the start of each scene, including
 * the 12 frames in which it opens over the one before. `b` holds the beats of the line as frames.
 */
import { Easing, useCurrentFrame } from 'remotion';
import { Board, C, Coin, HAND, Logo, Pop, Roll, Sheet, Slide, Text, mix, popAt, progress } from '../ui';
import { AppIcon } from './icons';
import {
  AppTitle,
  Blobs,
  Card,
  Chip,
  DoneBadge,
  Phone,
  Pointer,
  TOUR,
  Tick,
  TourStrip,
  pointerAt,
  useCount,
  type Stop,
} from './kit';
import { BOUTIQUE, KURTAS, KURTA_PRICE, dollars } from './story';

export interface SceneProps {
  /** The beats of the line, as frames of this scene. */
  b: Record<string, number>;
  /** The frame the line starts. */
  speak: number;
  /** The frame the "done" stinger starts, for scenes that have one. */
  done: number;
  label: string;
}

const THREADS = [C.pink, C.yellow, C.teal, C.blue, C.orange];

/** A line that draws itself from start to end. */
export function Thread({
  d,
  color,
  at,
  width = 16,
}: {
  d: string;
  color: string;
  at: number;
  width?: number;
}) {
  const p = progress(useCurrentFrame(), at, 22);
  return (
    <path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      pathLength={1}
      strokeDasharray="1 1"
      strokeDashoffset={1 - p}
    />
  );
}

/** A four-pointed sparkle that twinkles. */
export function Sparkle({
  x,
  y,
  size,
  at,
  color = C.yellow,
}: {
  x: number;
  y: number;
  size: number;
  at: number;
  color?: string;
}) {
  const frame = useCurrentFrame();
  const p = popAt(frame, 30, at, 9);
  const twinkle = 0.75 + Math.sin((frame - at) / 5) * 0.25;
  const s = size * p * twinkle;
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s / 10}) rotate(${frame * 2})`}
      d="M0 -10C1.5 -2 2 -1.5 10 0C2 1.5 1.5 2 0 10C-1.5 2 -2 1.5 -10 0C-2 -1.5 -1.5 -2 0 -10Z"
      fill={color}
    />
  );
}

/** A kurta, drawn round its middle. */
export function Kurta({
  x,
  y,
  s = 1,
  fill = 'url(#floral)',
}: {
  x: number;
  y: number;
  s?: number;
  fill?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        d="M-26 -62H26L62 -40L48 -12L34 -22V62H-34V-22L-48 -12L-62 -40Z"
        fill={fill}
        stroke={C.ink}
        strokeWidth={4}
        strokeLinejoin="round"
      />
      <path d="M-12 -62Q0 -46 12 -62" fill="#fff" stroke={C.ink} strokeWidth={4} />
      <path d="M0 -50V-14" stroke={C.ink} strokeWidth={4} strokeLinecap="round" />
    </g>
  );
}

// ——— 1. Hi! Meet Oboo ———————————————————————————————————————————————

export function IntroScene({ b }: SceneProps) {
  const frame = useCurrentFrame();
  const gather = popAt(frame, 30, 4, 14);
  const write = progress(frame, 16, 22);
  return (
    <Board bg={C.cream}>
      <Blobs color="#FFE4D1" second="#FDE3EC" />
      {THREADS.map((color, i) => (
        <Thread
          key={color}
          color={color}
          at={i * 2}
          d={`M-20 ${150 + i * 60}C140 ${120 + i * 60} 200 ${300 + i * 30} 330 ${300 + i * 22}`}
        />
      ))}
      <Logo id="intro" x={800 - 195 * 2.6} y={150} scale={2.6} gather={gather} write={write} />
      <Sparkle x={1290} y={180} size={36} at={b.meet} />
      <Sparkle x={1360} y={270} size={22} at={b.meet + 5} color={C.pink} />
      <Sparkle x={330} y={500} size={26} at={b.meet + 8} color={C.teal} />
      {TOUR.map((app, i) => {
        const p = popAt(frame, 30, b.whole - 8 + i * 3, 10);
        const x = 800 + (i - 6) * 92;
        const y = 600 - Math.cos(((i - 6) / 6) * (Math.PI / 2)) * 40 + Math.sin((frame + i * 9) / 14) * 6;
        return (
          <g key={app} transform={`translate(${x} ${y}) scale(${p})`}>
            <AppIcon app={app} x={-34} y={-34} size={68} />
          </g>
        );
      })}
    </Board>
  );
}

// ——— 2. The mess ————————————————————————————————————————————————————

export function MessScene({ b }: SceneProps) {
  const frame = useCurrentFrame();
  const broken = progress(frame, b.nothing, 14);
  const wobble = (seed: number) => (frame > b.nothing ? Math.sin((frame + seed) / 4) * 3 * broken : 0);
  const BUBBLES = ['2 kurtas pls', 'Price kya hai?', 'Send today!'];
  return (
    <Board bg="#F7EEE7">
      <Blobs color="#EFDFD3" second="#F3E4DA" />
      <g transform={`rotate(${wobble(0)} 300 420)`}>
        <Pop at={b.chat} x={300} y={420}>
          <Phone x={170} y={150} scale={0.86}>
            <rect x={16} y={34} width={268} height={70} rx={28} fill="#2FA36B" />
            <rect x={16} y={74} width={268} height={30} fill="#2FA36B" />
            <circle cx={58} cy={70} r={18} fill="#fff" opacity={0.9} />
            <Text x={88} y={78} size={24} color="#fff" weight={700}>
              Customers
            </Text>
            {BUBBLES.map((text, i) => (
              <Pop key={text} at={b.chat + 6 + i * 7} x={40} y={170 + i * 92}>
                <rect
                  x={i === 1 ? 70 : 34}
                  y={130 + i * 92}
                  width={200}
                  height={62}
                  rx={20}
                  fill={i === 1 ? '#DDF6E7' : '#F1F1F1'}
                />
                <Text x={i === 1 ? 90 : 54} y={170 + i * 92} size={24} weight={600}>
                  {text}
                </Text>
              </Pop>
            ))}
          </Phone>
        </Pop>
      </g>
      <g transform={`rotate(${-4 + wobble(9)} 800 420)`}>
        <Pop at={b.notebook} x={800} y={420}>
          <Card x={650} y={200} w={300} h={400} r={14} fill="#FFFBEA" />
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d={`M670 ${270 + i * 42}h260`} stroke="#BBD3EE" strokeWidth={3} />
          ))}
          {Array.from({ length: 7 }, (_, i) => (
            <circle key={i} cx={680 + i * 40} cy={214} r={9} fill="none" stroke={C.soft} strokeWidth={5} />
          ))}
          <Text x={680} y={300} size={34} weight={700} font={HAND} color={C.navy}>
            Stock
          </Text>
          <Text x={680} y={346} size={30} weight={700} font={HAND} color={C.navy}>
            Lawn 40m
          </Text>
          <Text x={680} y={390} size={30} weight={700} font={HAND} color={C.navy} decoration="line-through">
            Thread 35
          </Text>
          <Text x={680} y={432} size={30} weight={700} font={HAND} color={C.pink}>
            Thread 12 ??
          </Text>
          <path d="M690 480q40 -30 80 0t80 0t60 -10" fill="none" stroke={C.navy} strokeWidth={4} />
        </Pop>
      </g>
      <g transform={`rotate(${3 + wobble(17)} 1290 420)`}>
        <Pop at={b.sheet} x={1290} y={420}>
          <Card x={1100} y={220} w={380} h={360} r={14} />
          <rect x={1100} y={220} width={380} height={56} rx={14} fill="#1F8B4C" />
          <rect x={1100} y={256} width={380} height={20} fill="#1F8B4C" />
          {Array.from({ length: 5 }, (_, r) =>
            Array.from({ length: 4 }, (_, c) => (
              <rect
                key={`${r}-${c}`}
                x={1116 + c * 90}
                y={292 + r * 54}
                width={84}
                height={46}
                fill={r === 3 && c === 2 ? '#FBD5D5' : '#EEF5EF'}
              />
            )),
          )}
          <Text x={1124} y={258} size={24} color="#fff" weight={700}>
            accounts_final_v7.xlsx
          </Text>
          <Text x={1300} y={462} size={22} color="#C62828" weight={700}>
            #ERROR
          </Text>
        </Pop>
      </g>
      {/* Nothing talks to each other. */}
      <g opacity={broken}>
        {[
          [470, 420, 640, 420],
          [960, 420, 1100, 420],
        ].map(([x1, y1, x2, y2], i) => (
          <g key={i}>
            <path
              d={`M${x1} ${y1}L${x2} ${y2}`}
              stroke="#D64545"
              strokeWidth={8}
              strokeDasharray="14 14"
              strokeLinecap="round"
            />
            <g
              transform={`translate(${(x1 + x2) / 2} ${y1}) scale(${popAt(frame, 30, b.nothing + 6 + i * 6, 9)})`}
            >
              <circle r={36} fill="#fff" stroke="#D64545" strokeWidth={7} />
              <path d="M-14 -14L14 14M14 -14L-14 14" stroke="#D64545" strokeWidth={9} strokeLinecap="round" />
            </g>
          </g>
        ))}
      </g>
    </Board>
  );
}

// ——— 3. Oboo brings it all together ———————————————————————————————————

const HUB = { x: 800, y: 440 };
const ring = (i: number, grow = 1) => {
  const angle = (i / TOUR.length) * Math.PI * 2 - Math.PI / 2;
  return { x: HUB.x + Math.cos(angle) * 380 * grow, y: HUB.y + Math.sin(angle) * 255 * grow };
};

export function TogetherScene({ b }: SceneProps) {
  const frame = useCurrentFrame();
  const lines = progress(frame, b.system, 16);
  const hub = popAt(frame, 30, 14, 12);
  const drop = popAt(frame, 30, b.enter + 4, 10);
  const pulse = progress(frame, b.knows, 22, Easing.inOut(Easing.cubic));
  return (
    <Board bg="#FFE7D6">
      <Blobs color="#FFD8BE" second="#FFDCC6" />
      {TOUR.map((app, i) => {
        const at = ring(i);
        return (
          <path
            key={app}
            d={`M${HUB.x} ${HUB.y}L${at.x} ${at.y}`}
            stroke={C.orange}
            strokeWidth={6}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="1 1"
            strokeDashoffset={1 - lines}
            opacity={0.55}
          />
        );
      })}
      {/* The order travels from the middle to every app at once. */}
      {frame >= b.knows &&
        pulse < 1 &&
        TOUR.map((app, i) => {
          const at = ring(i);
          return (
            <circle
              key={app}
              cx={mix(pulse, HUB.x, at.x)}
              cy={mix(pulse, HUB.y, at.y)}
              r={14}
              fill={C.deep}
              stroke="#fff"
              strokeWidth={4}
            />
          );
        })}
      <g transform={`translate(${HUB.x} ${HUB.y}) scale(${hub})`}>
        <circle r={112} fill="#fff" />
        <circle
          r={112}
          fill="none"
          stroke={C.orange}
          strokeWidth={6}
          strokeDasharray="8 14"
          transform={`rotate(${frame * 1.5})`}
        />
        <g transform="translate(-74 -74) scale(1.24)">
          <Logo id="hub" x={0} y={0} scale={1} write={0} />
        </g>
      </g>
      {TOUR.map((app, i) => {
        const fly = progress(frame, b.apps - 18 + i * 2, 18, Easing.out(Easing.back(1.3)));
        const at = ring(i, mix(fly, 2.4, 1));
        const got = frame >= b.knows + 22;
        return (
          <g key={app} opacity={Math.min(1, fly * 3)}>
            <AppIcon app={app} x={at.x - 42} y={at.y - 42} size={84} />
            {got && <Tick x={at.x + 36} y={at.y - 36} at={b.knows + 22} r={17} />}
          </g>
        );
      })}
      <Pop at={b.enter + 2} x={HUB.x} y={HUB.y + 165}>
        <g transform={`translate(0 ${(1 - drop) * -30})`}>
          <Card x={HUB.x - 150} y={HUB.y + 130} w={300} h={70} r={35} />
          <Text x={HUB.x} y={HUB.y + 175} size={28} weight={700} anchor="middle">
            {`New order: ${BOUTIQUE}`}
          </Text>
        </g>
      </Pop>
      <Pop at={b.apps} x={190} y={140}>
        <Chip x={90} y={104} text="13 apps" fill={C.deep} color="#fff" size={40} />
      </Pop>
      <Pop at={b.system} x={1410} y={140}>
        <Chip x={1252} y={104} text="1 system" fill={C.deep} color="#fff" size={40} />
      </Pop>
    </Board>
  );
}

// ——— 4. Set up in minutes ———————————————————————————————————————————

const KINDS = ['Clothing maker', 'Shop', 'Services'];
const PICKS = ['sales', 'inventory', 'manufacturing'] as const;
const SHELF = ['contacts', 'sales', 'crm', 'inventory', 'manufacturing', 'website'] as const;

export function SetupScene({ b, done, label }: SceneProps) {
  const frame = useCurrentFrame();
  const shelfX = (app: string) => 760 + SHELF.indexOf(app as (typeof SHELF)[number]) * 120;
  const slotX = (k: number) => 830 + k * 220;
  const moves = PICKS.map((app, k) => ({ app, pick: b.drag + k * 14, drop: b.drag + k * 14 + 10 }));
  const stops: Stop[] = [
    { f: b.pick - 12, x: 520, y: 700 },
    { f: b.pick + 2, x: 300, y: 330, press: true },
    ...moves.flatMap((m, k): Stop[] => [
      { f: m.pick, x: shelfX(m.app) + 30, y: 250, press: true },
      { f: m.drop, x: slotX(k) + 50, y: 470 },
    ]),
    { f: b.ready + 12, x: 1400, y: 690 },
  ];
  const chosen = frame >= b.pick + 2;
  const dim = progress(frame, done, 8);
  return (
    <Board bg="#E3EEFA">
      <Blobs color="#CFE0F4" second="#D6E6F7" />
      <Slide at={10} dx={-80}>
        <Card x={110} y={150} w={480} h={480}>
          <Text x={150} y={220} size={40} weight={700}>
            Pick your business
          </Text>
          {KINDS.map((kind, i) => {
            const on = chosen && i === 0;
            return (
              <g key={kind}>
                <rect
                  x={150}
                  y={262 + i * 112}
                  width={400}
                  height={92}
                  rx={22}
                  fill={on ? '#FFE1CE' : '#F5F0EC'}
                  stroke={on ? C.orange : 'none'}
                  strokeWidth={5}
                />
                <circle cx={200} cy={308 + i * 112} r={24} fill={[C.pink, C.blue, C.teal][i]} />
                <Text x={242} y={320 + i * 112} size={32} weight={on ? 700 : 500}>
                  {kind}
                </Text>
                {on && <Tick x={512} y={308 + i * 112} at={b.pick + 2} r={20} color={C.orange} />}
              </g>
            );
          })}
        </Card>
      </Slide>
      <Slide at={14} dx={80}>
        <Card x={680} y={150} w={820} h={480}>
          <Text x={720} y={220} size={36} weight={700}>
            Your Oboo
          </Text>
          <rect x={720} y={240} width={740} height={2} fill="#EADFD5" />
          {PICKS.map((_, k) => (
            <rect
              key={k}
              x={slotX(k)}
              y={420}
              width={110}
              height={110}
              rx={26}
              fill="none"
              stroke="#C9B8AA"
              strokeWidth={4}
              strokeDasharray="12 10"
            />
          ))}
          <Text x={1090} y={590} size={30} weight={700} anchor="middle" font={HAND} color={C.blue}>
            drag in the apps you need
          </Text>
        </Card>
      </Slide>
      {SHELF.map((app) => {
        const move = moves.find((m) => m.app === app);
        const k = move ? moves.indexOf(move) : -1;
        let x = shelfX(app);
        let y = 250;
        let scale = 1;
        if (move && frame >= move.pick) {
          if (frame < move.drop) {
            const p = pointerAt(frame, stops);
            x = p.x - 30;
            y = p.y - 30;
            scale = 1.12;
          } else {
            x = slotX(k) + 13;
            y = 433;
            scale = 1 + (1 - popAt(frame, 30, move.drop, 9)) * 0.25;
          }
        }
        return (
          <g
            key={app}
            transform={`translate(${x + 42} ${y + 42}) scale(${scale})`}
            opacity={progress(frame, 16, 10)}
          >
            <AppIcon app={app} x={-42} y={-42} size={84} />
          </g>
        );
      })}
      <Pointer stops={stops} />
      <rect width={1600} height={900} fill={C.cream} opacity={dim * 0.55} />
      <DoneBadge at={done} label={label} />
    </Board>
  );
}

// ——— 5. Contacts and Products ———————————————————————————————————————

const PEOPLE: [string, string, string][] = [
  [BOUTIQUE, 'Lahore', C.pink],
  ['Sana Fashion', 'Karachi', C.teal],
  ['Ali Traders', 'Multan', C.blue],
  ['Zara Stitch', 'Faisalabad', C.orange],
];
const ITEMS: [string, string, string][] = [
  ['Cotton lawn', '$3 / m', 'floral'],
  ['Kurta', '$12', 'stripe'],
  ['Buttons', '$0.10', 'dots'],
  ['Thread', '$1', 'block'],
];

export function ContactsScene({ b, speak }: SceneProps) {
  return (
    <Board bg="#E3EEFA">
      <Blobs color="#D0E1F5" second="#FFF1C9" />
      <TourStrip active={['contacts', 'products']} />
      <AppTitle
        apps={['contacts', 'products']}
        name="Contacts & Products"
        benefit={['Every customer and item,', 'in one list']}
        color={C.blue}
      />
      <Slide at={speak} dy={40}>
        <Card x={680} y={150} w={400} h={560}>
          <path d="M680 176a26 26 0 0 1 26-26h348a26 26 0 0 1 26 26v50H680z" fill={C.blue} />
          <Text x={710} y={200} size={30} color="#fff" weight={700}>
            Customers
          </Text>
        </Card>
      </Slide>
      <Slide at={speak + 6} dy={40}>
        <Card x={1110} y={150} w={400} h={560}>
          <path d="M1110 176a26 26 0 0 1 26-26h348a26 26 0 0 1 26 26v50H1110z" fill="#FFD66B" />
          <Text x={1140} y={200} size={30} weight={700}>
            Products
          </Text>
        </Card>
      </Slide>
      {PEOPLE.map(([name, city, color], i) => (
        <Slide key={name} at={b.customer - 10 + i * 5} dx={30}>
          <circle cx={734} cy={290 + i * 110} r={30} fill={color} />
          <Text x={734} y={302 + i * 110} size={30} color="#fff" weight={700} anchor="middle">
            {name[0]}
          </Text>
          <Text x={782} y={286 + i * 110} size={28} weight={700}>
            {name}
          </Text>
          <Text x={782} y={320 + i * 110} size={22} color={C.soft} weight={500}>
            {city}
          </Text>
        </Slide>
      ))}
      {ITEMS.map(([name, price, print], i) => (
        <Slide key={name} at={b.item - 6 + i * 5} dx={30}>
          <rect x={1140} y={262 + i * 110} width={60} height={60} rx={14} fill={`url(#${print})`} />
          <Text x={1222} y={300 + i * 110} size={28} weight={700}>
            {name}
          </Text>
          <Text x={1482} y={300 + i * 110} size={26} color={C.deep} weight={700} anchor="end">
            {price}
          </Text>
        </Slide>
      ))}
    </Board>
  );
}

// ——— 6. CRM ——————————————————————————————————————————————————————————

const STAGES = ['New', 'Qualified', 'Proposal', 'Won'];
const COL = (i: number) => 664 + i * 217;

export function CrmScene({ b, done, label }: SceneProps) {
  const frame = useCurrentFrame();
  const hops = [b.drag + 2, b.drag + 12, b.won + 4];
  const stage = hops.filter((f) => frame >= f + 8).length;
  const moving = hops.findIndex((f) => frame >= f && frame < f + 8);
  const from = moving >= 0 ? moving : stage;
  const t = moving >= 0 ? progress(frame, hops[moving], 8, Easing.inOut(Easing.cubic)) : 0;
  const cardX = mix(t, COL(from) + 12, COL(from + (moving >= 0 ? 1 : 0)) + 12);
  const lift = moving >= 0 ? Math.sin(t * Math.PI) * 26 : 0;
  const won = stage === 3;
  const stops: Stop[] = [
    { f: b.drag - 10, x: COL(0) + 160, y: 460 },
    { f: b.drag + 2, x: COL(0) + 120, y: 330, press: true },
    ...hops.map((f, i): Stop => ({ f: f + 8, x: COL(i + 1) + 120, y: 330 })),
  ];
  const dim = progress(frame, done, 8);
  return (
    <Board bg="#FDE3EC">
      <Blobs color="#F9CFDE" second="#FBD9E5" />
      <TourStrip active={['crm']} />
      <AppTitle apps={['crm']} name="CRM" benefit={['Every deal', 'on one board']} color={C.pink} />
      <Slide at={b.board - 8} dx={80}>
        <Card x={640} y={150} w={900} h={560} fill="#fff">
          {STAGES.map((name, i) => (
            <g key={name}>
              <rect
                x={COL(i)}
                y={174}
                width={205}
                height={512}
                rx={18}
                fill={i === 3 && won ? '#D6F2E6' : '#F7EEF2'}
              />
              <Text x={COL(i) + 18} y={216} size={26} weight={700} color={i === 3 ? C.teal : C.ink}>
                {name}
              </Text>
              {i < 3 && (
                <rect
                  x={COL(i) + 12}
                  y={420 + (i % 2) * 20}
                  width={181}
                  height={92}
                  rx={14}
                  fill="#fff"
                  stroke="#EBDCE3"
                  strokeWidth={3}
                />
              )}
            </g>
          ))}
        </Card>
      </Slide>
      <Pop at={b.board} x={COL(0) + 100} y={330}>
        <g
          transform={`translate(${cardX - COL(0) - 12} ${-lift}) rotate(${moving >= 0 ? 3 : 0} ${COL(0) + 100} 330)`}
        >
          <rect
            x={COL(0) + 12}
            y={262}
            width={181}
            height={136}
            rx={16}
            fill="#fff"
            stroke={won ? C.teal : C.pink}
            strokeWidth={4}
          />
          <rect x={COL(0) + 12} y={262} width={181} height={14} rx={7} fill={won ? C.teal : C.yellow} />
          <Text x={COL(0) + 28} y={314} size={22} weight={700}>
            {BOUTIQUE}
          </Text>
          <Text x={COL(0) + 28} y={346} size={20} color={C.soft} weight={500}>
            {`${KURTAS} kurtas`}
          </Text>
          <Text x={COL(0) + 28} y={382} size={28} color={C.deep} weight={700}>
            {dollars(KURTAS * KURTA_PRICE)}
          </Text>
        </g>
      </Pop>
      <Pointer stops={stops} />
      <rect width={1600} height={900} fill={C.cream} opacity={dim * 0.55} />
      <DoneBadge at={done} label={label} />
    </Board>
  );
}

// ——— 7. Sales ————————————————————————————————————————————————————————

export function SalesScene({ b }: SceneProps) {
  const frame = useCurrentFrame();
  const flip = progress(frame, b.order, 10);
  const isOrder = frame >= b.order + 5;
  const squash = Math.abs(Math.cos(flip * Math.PI));
  const fly = progress(frame, b.tap + 4, 18, Easing.inOut(Easing.cubic));
  const flying = frame >= b.tap + 4 && fly < 1;
  const arrived = frame >= b.tap + 22;
  const total = dollars(KURTAS * KURTA_PRICE);
  return (
    <Board bg="#FFE7D6">
      <Blobs color="#FFD4B8" second="#FFE0CB" />
      <TourStrip active={['sales']} />
      <AppTitle apps={['sales']} name="Sales" benefit={['Quote, order, PDF.', 'One tap.']} color={C.deep} />
      <Pop at={b.quote - 6} x={900} y={420}>
        <Card x={660} y={150} w={480} h={560}>
          <g transform={`translate(0 ${176}) scale(1 ${squash}) translate(0 ${-176})`}>
            <path
              d="M660 176a26 26 0 0 1 26-26h428a26 26 0 0 1 26 26v54H660z"
              fill={isOrder ? C.deep : '#FFB88A'}
            />
            <Text x={692} y={204} size={32} weight={700} color={isOrder ? '#fff' : C.ink}>
              {isOrder ? 'Sales order' : 'Quotation'}
            </Text>
          </g>
          <Text x={692} y={290} size={24} color={C.soft} weight={500}>
            {`For ${BOUTIQUE}`}
          </Text>
          <Text x={692} y={350} size={28} weight={600}>{`${KURTAS} Kurtas × ${dollars(KURTA_PRICE)}`}</Text>
          <Text x={1108} y={350} size={28} weight={600} anchor="end">
            {total}
          </Text>
          <path d="M692 386h416" stroke="#EADFD5" strokeWidth={4} />
          <Text x={692} y={440} size={34} weight={700}>
            Total
          </Text>
          <Text x={1108} y={440} size={34} weight={700} anchor="end">
            {total}
          </Text>
          <Pop at={b.send} x={900} y={600}>
            <rect x={760} y={560} width={280} height={80} rx={40} fill={C.deep} />
            <Text x={900} y={612} size={30} color="#fff" weight={700} anchor="middle">
              Send as PDF
            </Text>
          </Pop>
        </Card>
      </Pop>
      <Slide at={b.send} dx={120}>
        <Phone x={1230} y={170} scale={0.78}>
          <Text x={150} y={110} size={26} weight={700} anchor="middle">
            {BOUTIQUE}
          </Text>
          {arrived && (
            <Pop at={b.tap + 22} x={150} y={280}>
              <rect
                x={50}
                y={200}
                width={200}
                height={170}
                rx={20}
                fill="#FFF1E8"
                stroke={C.deep}
                strokeWidth={4}
              />
              <rect
                x={84}
                y={226}
                width={70}
                height={90}
                rx={8}
                fill="#fff"
                stroke={C.deep}
                strokeWidth={4}
              />
              <Text x={119} y={284} size={22} color={C.deep} weight={700} anchor="middle">
                PDF
              </Text>
              <Text x={150} y={350} size={22} weight={700} anchor="middle">
                Sales order
              </Text>
            </Pop>
          )}
        </Phone>
      </Slide>
      {flying && (
        <g
          transform={`translate(${mix(fly, 900, 1345)} ${mix(fly, 600, 400) - Math.sin(fly * Math.PI) * 120}) rotate(${fly * 360})`}
        >
          <rect x={-34} y={-44} width={68} height={88} rx={8} fill="#fff" stroke={C.deep} strokeWidth={4} />
          <Text x={0} y={10} size={20} color={C.deep} weight={700} anchor="middle">
            PDF
          </Text>
        </g>
      )}
      <Pointer
        stops={[
          { f: b.send - 4, x: 1100, y: 760 },
          { f: b.tap, x: 905, y: 612, press: true },
          { f: b.tap + 30, x: 1000, y: 740 },
        ]}
      />
    </Board>
  );
}

// ——— 8. Inventory ————————————————————————————————————————————————————

export function InventoryScene({ b, speak }: SceneProps) {
  const frame = useCurrentFrame();
  const lawn = useCount(1200, 950, b.stock, 26);
  const thread = useCount(40, 12, b.stock + 6, 26);
  const shake =
    frame > b.warn ? Math.sin((frame - b.warn) / 1.6) * 10 * Math.max(0, 1 - (frame - b.warn) / 30) : 0;
  const low = frame >= b.stock + 30;
  return (
    <Board bg="#DDF2EE">
      <Blobs color="#C7E9E2" second="#D2EEE8" />
      <TourStrip active={['inventory']} />
      <AppTitle
        apps={['inventory']}
        name="Inventory"
        benefit={['Stock that', 'counts itself']}
        color={C.darkTeal}
      />
      <Slide at={speak - 4} dx={80}>
        <Card x={660} y={150} w={480} h={560}>
          <Text x={696} y={214} size={32} weight={700}>
            Stock
          </Text>
          {[
            ['Cotton lawn', `${lawn.toLocaleString('en-US')} m`, 'floral', false],
            ['Kurtas', '80', 'stripe', false],
            ['Thread', `${thread}`, 'block', low],
          ].map(([name, amount, print, warn], i) => (
            <g key={name as string}>
              <rect
                x={690}
                y={250 + i * 140}
                width={420}
                height={116}
                rx={20}
                fill={warn ? '#FFF1C9' : '#F3FAF8'}
                stroke={warn ? C.yellow : 'none'}
                strokeWidth={4}
              />
              <Roll x={712} y={278 + i * 140} w={110} h={60} print={print as 'floral'} />
              <Text x={842} y={318 + i * 140} size={28} weight={700}>
                {name as string}
              </Text>
              <Text
                x={1086}
                y={318 + i * 140}
                size={30}
                weight={700}
                color={warn ? C.deep : C.darkTeal}
                anchor="end"
              >
                {amount as string}
              </Text>
            </g>
          ))}
        </Card>
      </Slide>
      <Pop at={b.stock} x={1000} y={260}>
        <Chip x={940} y={232} text="−250 m" fill={C.pink} color="#fff" size={22} />
      </Pop>
      <Slide at={b.warn} dx={120}>
        <g transform={`rotate(${shake * 0.3} 1340 400)`}>
          <Card x={1180} y={250} w={330} h={300} fill="#FFF7DC">
            <g transform={`translate(1345 330) rotate(${shake})`}>
              <path
                d="M0 -52L48 34H-48Z"
                fill={C.yellow}
                stroke={C.ink}
                strokeWidth={5}
                strokeLinejoin="round"
              />
              <path d="M0 -20V8" stroke={C.ink} strokeWidth={8} strokeLinecap="round" />
              <circle cy={22} r={5} fill={C.ink} />
            </g>
            <Text x={1345} y={430} size={30} weight={700} anchor="middle">
              Running low
            </Text>
            <Text x={1345} y={470} size={26} color={C.deep} weight={700} anchor="middle">
              Thread: 12 left
            </Text>
            <Text x={1345} y={516} size={24} color={C.soft} weight={600} anchor="middle" font={HAND}>
              reorder before it runs out
            </Text>
          </Card>
        </g>
      </Slide>
    </Board>
  );
}

// ——— 9. Purchase —————————————————————————————————————————————————————

export function PurchaseScene({ b, speak }: SceneProps) {
  const frame = useCurrentFrame();
  const drive = progress(frame, b.order + 6, 26, Easing.out(Easing.cubic));
  const bill = progress(frame, b.bill - 4, 14);
  return (
    <Board bg="#FFF0E3">
      <Blobs color="#FFE1CA" second="#FFE7D4" />
      <TourStrip active={['purchase']} />
      <AppTitle
        apps={['purchase']}
        name="Purchase"
        benefit={['Reorders from', 'your suppliers']}
        color={C.deep}
      />
      <g transform={`translate(${bill * 330} ${bill * 10}) rotate(${bill * 5} 1060 375)`} opacity={bill}>
        <Card x={880} y={210} w={360} h={330} fill="#FFFDF8">
          <Text x={910} y={270} size={30} weight={700}>
            Bill
          </Text>
          <Text x={910} y={330} size={24} color={C.soft} weight={500}>
            Sunrise Mills
          </Text>
          <Text x={910} y={400} size={34} color={C.deep} weight={700}>
            $1,500
          </Text>
          <Tick x={1190} y={262} at={b.bill + 4} r={22} />
        </Card>
      </g>
      <Pop at={speak} x={900} y={360}>
        <Card x={680} y={160} w={460} h={380}>
          <path d="M680 186a26 26 0 0 1 26-26h408a26 26 0 0 1 26 26v52H680z" fill="#FFC9A6" />
          <Text x={710} y={212} size={30} weight={700}>
            Purchase order
          </Text>
          <Text x={710} y={290} size={24} color={C.soft} weight={500}>
            To: Sunrise Mills
          </Text>
          <Text x={710} y={350} size={28} weight={600}>
            Cotton lawn, 500 m
          </Text>
          <Text x={1110} y={350} size={28} weight={600} anchor="end">
            $1,500
          </Text>
          <rect x={710} y={420} width={190} height={68} rx={34} fill={C.deep} />
          <Text x={805} y={464} size={26} color="#fff" weight={700} anchor="middle">
            Reorder
          </Text>
        </Card>
      </Pop>
      <g transform={`translate(${mix(drive, 900, 0)} 0)`}>
        <rect x={1180} y={580} width={230} height={120} rx={14} fill={C.orange} />
        <path d="M1410 610h70l40 46v44h-110z" fill={C.deep} />
        <rect x={1424} y={620} width={46} height={34} rx={6} fill="#FFE1CE" />
        <circle cx={1240} cy={712} r={26} fill={C.ink} />
        <circle cx={1460} cy={712} r={26} fill={C.ink} />
        <Roll x={1196} y={600} w={90} h={36} print="floral" />
        <Roll x={1296} y={600} w={90} h={36} print="floral" />
        <Roll x={1240} y={644} w={90} h={36} print="stripe" />
      </g>
    </Board>
  );
}

// ——— 10. Accounting ——————————————————————————————————————————————————

export function AccountingScene({ b, speak }: SceneProps) {
  const frame = useCurrentFrame();
  const fly = progress(frame, b.invoice, 18, Easing.in(Easing.cubic));
  const stamp = popAt(frame, 30, b.paid + 10, 8);
  const level = progress(frame, b.balanced + 4, 24, Easing.out(Easing.back(2)));
  const tilt = mix(level, 14, 0);
  return (
    <Board bg="#E4EEF9">
      <Blobs color="#D2E2F4" second="#DCE8F6" />
      <TourStrip active={['accounting']} />
      <AppTitle
        apps={['accounting']}
        name="Accounting"
        benefit={['Invoices, payments,', 'books that balance']}
        color={C.navy}
      />
      <Pop at={speak} x={880} y={400}>
        <Sheet
          x={660}
          y={160}
          w={440}
          h={420}
          head="Invoice INV-0042"
          color={C.navy}
          rows={[[`${KURTAS} Kurtas`, '$2,400']]}
          total="$2,400"
        />
      </Pop>
      {frame >= b.invoice && fly < 1 && (
        <g transform={`translate(${mix(fly, 880, 1700)} ${mix(fly, 640, 180)}) rotate(${fly * -20})`}>
          <rect x={-70} y={-46} width={140} height={92} rx={10} fill="#fff" stroke={C.navy} strokeWidth={5} />
          <path d="M-70 -46L0 10L70 -46" fill="none" stroke={C.navy} strokeWidth={5} />
        </g>
      )}
      {[0, 1, 2].map((i) => {
        const drop = progress(frame, b.paid - 6 + i * 6, 12, Easing.in(Easing.quad));
        return (
          <g key={i} opacity={frame >= b.paid - 6 + i * 6 ? 1 : 0}>
            <Coin x={1270 + i * 34} y={mix(drop, 120, 290 - i * 22)} r={38} />
          </g>
        );
      })}
      <g transform={`translate(880 470) scale(${stamp}) rotate(-12)`} opacity={Math.min(1, stamp * 2)}>
        <rect x={-120} y={-50} width={240} height={100} rx={16} fill="none" stroke={C.teal} strokeWidth={9} />
        <Text x={0} y={22} size={64} color={C.teal} weight={700} anchor="middle">
          PAID
        </Text>
      </g>
      {/* The scale levels out: books balanced. */}
      <Pop at={b.balanced - 8} x={1340} y={560}>
        <rect x={1330} y={440} width={20} height={240} rx={8} fill={C.navy} />
        <rect x={1260} y={672} width={160} height={24} rx={12} fill={C.navy} />
        <g transform={`rotate(${tilt} 1340 450)`}>
          <rect x={1180} y={440} width={320} height={16} rx={8} fill={C.navy} />
          <path d="M1200 456l-34 80h68z M1480 456l-34 80h68z" fill="none" stroke={C.navy} strokeWidth={4} />
          <path d="M1156 536h88a44 18 0 0 1-88 0z" fill={C.yellow} />
          <path d="M1436 536h88a44 18 0 0 1-88 0z" fill={C.yellow} />
        </g>
      </Pop>
      {level > 0.7 && <Tick x={1340} y={390} at={b.balanced + 20} r={26} />}
    </Board>
  );
}
