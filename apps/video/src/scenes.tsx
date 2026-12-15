/**
 * The eight scenes. Frame numbers count from the start of each scene, 30 to a second,
 * including the 12 frames in which the scene opens over the one before.
 */
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { ORDER, STOCK_AFTER, SUBTOTAL, TAX, TOTAL, dollars, type Scene } from './story';
import {
  Board,
  C,
  Coin,
  HAND,
  Logo,
  Pop,
  Roll,
  Shadow,
  Sheet,
  Slide,
  Text,
  mix,
  popAt,
  progress,
  usePop,
  useProgress,
} from './ui';

const THREADS = [C.pink, C.yellow, C.teal, C.blue, C.orange];
const metres = `${ORDER.metres} m`;
const ROWS: [string, string][] = [
  [`${ORDER.fabric}, ${metres} × ${dollars(ORDER.price)}`, dollars(SUBTOTAL)],
  [`Tax, ${ORDER.taxRate * 100}%`, dollars(TAX)],
];
const SHORT_ROWS: [string, string][] = [
  [`${ORDER.fabric}, ${metres}`, dollars(SUBTOTAL)],
  [`Tax, ${ORDER.taxRate * 100}%`, dollars(TAX)],
];

/** A line that draws itself from start to end. */
function Thread({ d, color, at, width = 16 }: { d: string; color: string; at: number; width?: number }) {
  const p = useProgress(at, 22);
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

function LogoScene() {
  const gather = usePop(12, 14);
  const write = useProgress(34, 22);
  const frame = useCurrentFrame();
  return (
    <Board bg={C.cream}>
      {THREADS.map((color, i) => (
        <Thread
          key={color}
          color={color}
          at={i * 3}
          d={`M-20 ${230 + i * 80}C100 ${200 + i * 80} 170 ${340 + i * 45} 262 ${330 + i * 40}`}
        />
      ))}
      <Logo id="intro" x={234} y={236} scale={2.9} gather={gather} write={write} />
      <g transform={`translate(1480 690) rotate(${Math.sin(frame / 6) * 4})`}>
        <rect x={-46} y={-80} width={92} height={22} rx={8} fill="#8A6A55" />
        <rect x={-34} y={-58} width={68} height={116} fill={C.pink} />
        <path d="M-34 -40h68M-34 -16h68M-34 8h68M-34 32h68" stroke="#E0689A" strokeWidth={6} />
        <rect x={-46} y={58} width={92} height={22} rx={8} fill="#8A6A55" />
      </g>
    </Board>
  );
}

function MessageScene() {
  const arrow = useProgress(44, 18);
  return (
    <Board bg="#FDE3EC">
      <circle cx={1350} cy={120} r={260} fill="#F9CDDD" />
      <Slide at={0} dy={140} length={18}>
        <Shadow x={170} y={70} w={360} h={680} r={52} />
        <rect x={170} y={70} width={360} height={680} rx={52} fill="#2B211B" />
        <rect x={190} y={110} width={320} height={600} rx={34} fill="#fff" />
        <rect x={290} y={88} width={120} height={10} rx={5} fill="#4A3A30" />
        <Text x={214} y={160} size={26} weight={700}>
          {ORDER.buyer}
        </Text>
      </Slide>
      <Pop at={16} x={347} y={275}>
        <rect x={212} y={190} width={270} height={170} rx={20} fill="url(#floral)" />
      </Pop>
      <Pop at={26} x={232} y={530}>
        <path
          d="M212 390a20 20 0 0 1 20-20h230a20 20 0 0 1 20 20v120a20 20 0 0 1-20 20H250l-38 26z"
          fill="#F7C6D7"
        />
        <Text x={232} y={420} size={27}>
          Can you send
        </Text>
        <Text x={232} y={456} size={27}>
          {ORDER.metres} metres of
        </Text>
        <Text x={232} y={492} size={27}>
          printed lawn?
        </Text>
      </Pop>
      <path
        d="M560 330C700 230 820 250 900 330"
        fill="none"
        stroke={C.pink}
        strokeWidth={8}
        strokeDasharray="4 18"
        strokeLinecap="round"
        opacity={arrow}
      />
      <path d="M890 300l22 34-40 6z" fill={C.pink} opacity={arrow} />
      <Slide at={30} dx={260} length={18}>
        <Shadow x={930} y={150} w={480} h={560} r={28} />
        <rect x={930} y={150} width={480} height={560} rx={28} fill="#A72A5F" />
        <Text x={966} y={214} size={34} color="#fff" weight={700}>
          New deals
        </Text>
        <rect x={966} y={476} width={408} height={90} rx={20} fill="#C94F80" />
        <rect x={966} y={590} width={408} height={90} rx={20} fill="#C94F80" />
      </Slide>
      <Pop at={60} x={1170} y={350} damping={10}>
        <rect x={966} y={250} width={408} height={200} rx={20} fill="#fff" />
        <rect x={966} y={250} width={408} height={18} rx={9} fill={C.yellow} />
        <Text x={994} y={314} size={32} weight={700}>
          {ORDER.buyer}
        </Text>
        <Text x={994} y={360} size={28} color={C.soft} weight={500}>{`${metres} printed lawn`}</Text>
        <Text x={994} y={420} size={40} color={C.deep} weight={700}>
          {dollars(SUBTOTAL, false)}
        </Text>
      </Pop>
    </Board>
  );
}

function QuoteScene() {
  const frame = useCurrentFrame();
  const tapped = frame >= 80;
  const press = interpolate(frame, [76, 80, 86], [1, 0.92, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const hand = useProgress(56, 20);
  return (
    <Board bg="#FFE4D1">
      <circle cx={160} cy={780} r={300} fill="#FFD2B3" />
      <Slide at={0} dy={-120} length={18}>
        <Sheet
          x={420}
          y={70}
          w={760}
          h={560}
          head="Quotation Q-0042"
          color={C.deep}
          rows={ROWS}
          total={dollars(TOTAL)}
        />
      </Slide>
      <Pop at={20} x={514} y={500}>
        <rect x={454} y={440} width={120} height={120} rx={16} fill="url(#floral)" />
      </Pop>
      <Slide at={24} dx={-30}>
        <Text x={596} y={490} size={26} color={C.soft}>
          {ORDER.buyer}
        </Text>
        <Text x={596} y={528} size={24} color="#8A7A6F" weight={500}>
          Valid for 15 days
        </Text>
      </Slide>
      <Pop at={44} x={1010} y={500}>
        <g transform={`translate(1010 500) scale(${press}) translate(-1010 -500)`}>
          <rect x={880} y={452} width={260} height={96} rx={48} fill={tapped ? C.darkTeal : C.teal} />
          <Text x={1010} y={514} size={tapped ? 32 : 38} color="#fff" weight={700} anchor="middle">
            {tapped ? 'Confirmed ✓' : 'Accept ✓'}
          </Text>
        </g>
      </Pop>
      <g
        transform={`translate(${mix(hand, 1400, 1100)} ${mix(hand, 760, 530) + (frame >= 76 && frame < 84 ? 10 : 0)}) rotate(-18)`}
        opacity={hand}
      >
        <path
          d="M0 0c-8-30 20-34 26-8l10 46c4-20 30-18 30 2 6-14 28-10 28 8 8-10 26-4 24 14l-6 60c-4 30-30 50-60 50h-14c-24 0-44-14-54-36L-46 70c-8-18 14-30 28-14l18 22z"
          fill="#E9B48A"
          stroke={C.ink}
          strokeWidth={6}
          strokeLinejoin="round"
        />
      </g>
    </Board>
  );
}

function StockScene() {
  const frame = useCurrentFrame();
  const count = interpolate(frame, [40, 80], [ORDER.stockBefore, STOCK_AFTER], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const shown = Math.round(count / 10) * 10;
  const move = useProgress(40, 26, Easing.inOut(Easing.cubic));
  const van = useProgress(22, 20);
  const leave = useProgress(100, 32, Easing.in(Easing.cubic));
  const vanX = mix(van, 1700, 1000) + leave * 500;
  const rack = [
    { x: 130, y: 220, print: 'stripe' as const },
    { x: 410, y: 220, print: 'dots' as const },
    { x: 130, y: 430, print: 'block' as const },
  ];
  return (
    <Board bg="#D6EFE9">
      <rect y={690} width={1600} height={210} fill="#B5E3DB" />
      <rect x={90} y={120} width={20} height={580} fill={C.darkTeal} />
      <rect x={690} y={120} width={20} height={580} fill={C.darkTeal} />
      <rect x={80} y={330} width={640} height={18} rx={9} fill={C.darkTeal} />
      <rect x={80} y={540} width={640} height={18} rx={9} fill={C.darkTeal} />
      {rack.map((r, i) => (
        <Pop key={r.print} at={2 + i * 4} x={r.x + 135} y={r.y + 52}>
          <Roll x={r.x} y={r.y} w={270} h={104} print={r.print} />
        </Pop>
      ))}
      <Pop at={14} x={265} y={645}>
        <Roll x={130} y={600} w={270} h={90} print="plain" />
      </Pop>
      <g transform={`translate(${vanX} 470)`}>
        <rect x={0} y={40} width={330} height={190} rx={18} fill="#fff" />
        <rect x={330} y={90} width={150} height={140} rx={18} fill={C.orange} />
        <rect x={356} y={110} width={80} height={54} rx={8} fill="#BCD6F0" />
        <g opacity={move >= 1 ? 1 : 0}>
          <Roll x={30} y={70} w={140} h={60} print="floral" />
          <Roll x={30} y={140} w={140} h={60} print="floral" />
          <Roll x={180} y={105} w={130} h={60} print="floral" />
        </g>
        <circle cx={90} cy={240} r={36} fill="#2A1608" />
        <circle cx={90} cy={240} r={14} fill="#D9C7B8" />
        <circle cx={390} cy={240} r={36} fill="#2A1608" />
        <circle cx={390} cy={240} r={14} fill="#D9C7B8" />
      </g>
      {move < 1 && (
        <g
          transform={`translate(${mix(move, 410, vanX + 60)} ${mix(move, 430, 560) - Math.sin(move * Math.PI) * 120}) scale(${mix(move, 1, 0.55)})`}
        >
          <Roll x={0} y={0} w={270} h={104} print="floral" />
        </g>
      )}
      <Pop at={18} x={965} y={245}>
        <Shadow x={800} y={130} w={330} h={230} r={26} />
        <rect x={800} y={130} width={330} height={230} rx={26} fill={C.darkTeal} />
        <Text x={965} y={192} size={30} color="#D6EFE9" anchor="middle">
          {ORDER.fabric}
        </Text>
        <Text
          x={965}
          y={248}
          size={32}
          color="#9FD3C9"
          anchor="middle"
          decoration={frame >= 80 ? 'line-through' : undefined}
        >
          {frame >= 80 ? `${ORDER.stockBefore.toLocaleString('en-US')} m` : 'In stock'}
        </Text>
        <Text
          x={965}
          y={330}
          size={76}
          color="#FBDC85"
          weight={700}
          anchor="middle"
        >{`${shown.toLocaleString('en-US')} m`}</Text>
      </Pop>
    </Board>
  );
}

function InvoiceScene() {
  const frame = useCurrentFrame();
  const arrow = useProgress(14, 14);
  const fly = useProgress(60, 30, Easing.inOut(Easing.cubic));
  return (
    <Board bg="#DFEAF7">
      <circle cx={1480} cy={760} r={280} fill="#CDDFF2" />
      <g opacity={0.55}>
        <Sheet
          x={120}
          y={150}
          w={520}
          h={440}
          head="Order S-0042"
          color="#8A7A6F"
          rows={SHORT_ROWS}
          total={dollars(TOTAL, false)}
        />
      </g>
      <g opacity={arrow}>
        <path d="M680 380h120" stroke={C.blue} strokeWidth={12} strokeLinecap="round" />
        <path d="M790 350l40 30-40 30z" fill={C.blue} />
      </g>
      <Slide at={16} dx={-260} length={22}>
        <Sheet
          x={860}
          y={110}
          w={560}
          h={520}
          head="Invoice INV-0042"
          color={C.blue}
          rows={SHORT_ROWS}
          total={dollars(TOTAL)}
        />
      </Slide>
      <Slide at={42} dy={14}>
        <Text x={894} y={590} size={26} color={C.blue}>
          Due in 15 days
        </Text>
      </Slide>
      {frame >= 56 && (
        <g
          transform={`translate(${mix(fly, 1270, 1700)} ${mix(fly, 520, 60)}) rotate(${mix(fly, -10, -24)}) scale(${mix(fly, 1, 0.7)})`}
        >
          <rect width={200} height={130} rx={14} fill="#fff" stroke={C.blue} strokeWidth={6} />
          <path d="M0 10l100 70 100-70" fill="none" stroke={C.blue} strokeWidth={6} />
        </g>
      )}
    </Board>
  );
}

function PaymentScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const stamp = usePop(36, 9);
  const level = useProgress(44, 26, Easing.out(Easing.back(1.6)));
  const tilt = mix(level, -12, 0);
  const drop = (at: number, y: number) => mix(popAt(frame, fps, at, 8), -200, y);
  const coins = [
    { x: 790, y: drop(4, 330), r: 42 },
    { x: 800, y: drop(12, 440), r: 36 },
    { x: 775, y: drop(20, 540), r: 40 },
  ];
  return (
    <Board bg="#FFF1C7">
      <circle cx={1400} cy={140} r={240} fill="#FFE79B" />
      <Sheet
        x={160}
        y={120}
        w={560}
        h={470}
        head="Invoice INV-0042"
        color={C.blue}
        rows={SHORT_ROWS}
        total={dollars(TOTAL)}
      />
      {frame >= 36 && (
        <g
          transform={`translate(410 512) rotate(-10) scale(${mix(stamp, 1.8, 0.82)})`}
          opacity={Math.min(1, stamp * 1.5)}
        >
          <rect
            x={-150}
            y={-62}
            width={300}
            height={124}
            rx={16}
            fill="none"
            stroke={C.teal}
            strokeWidth={12}
          />
          <Text x={0} y={26} size={72} color={C.teal} weight={700} anchor="middle">
            PAID
          </Text>
        </g>
      )}
      {coins.map((c, i) => (
        <Coin key={i} x={c.x} y={c.y} r={c.r} />
      ))}
      <g transform="translate(1180 230)">
        <rect x={-10} y={0} width={20} height={380} fill="#8A5A00" />
        <rect x={-120} y={380} width={240} height={30} rx={12} fill="#8A5A00" />
        <g transform={`rotate(${tilt} 0 48)`}>
          <rect x={-260} y={40} width={520} height={16} rx={8} fill="#8A5A00" />
          {[-230, 230].map((x, i) => (
            <g key={x} transform={`translate(${x} 56) rotate(${-tilt} 0 0)`}>
              <path d="M0 0l-60 140h120z" fill="none" stroke="#8A5A00" strokeWidth={6} />
              <path d="M-80 140h160a80 40 0 0 1-160 0z" fill={C.yellow} />
              <Text x={0} y={234} size={30} color="#5B3A00" weight={700} anchor="middle">
                {i ? 'Credit' : 'Debit'}
              </Text>
              <Text x={0} y={274} size={30} color="#5B3A00" weight={700} anchor="middle">
                {dollars(TOTAL, false)}
              </Text>
            </g>
          ))}
        </g>
      </g>
    </Board>
  );
}

function HomeScene() {
  const frame = useCurrentFrame();
  const bars = [120, 170, 140, 210, 190, 250, 300];
  const sales = interpolate(frame, [24, 64], [0, 18400], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  return (
    <Board bg="#F6EFE9">
      <g transform="translate(40 -8) scale(0.95)">
        <Slide at={0} dy={80} length={16}>
          <Shadow x={150} y={50} w={1300} h={690} r={30} />
          <rect x={150} y={50} width={1300} height={690} rx={30} fill="#fff" />
          <path d="M150 80a30 30 0 0 1 30-30h1240a30 30 0 0 1 30 30v130H150z" fill={C.navy} />
          <Logo id="home" x={176} y={84} scale={0.62} write={0} />
          <Text
            x={270}
            y={145}
            size={52}
            color="#fff"
            weight={700}
            font={HAND}
          >{`Good morning, ${ORDER.seller}`}</Text>
          <Text x={270} y={188} size={26} color="#CDDFF2" weight={500}>
            2 invoices are late and 1 fabric is running low.
          </Text>
          <rect
            x={190}
            y={250}
            width={700}
            height={440}
            rx={22}
            fill="#FFF7F1"
            stroke="#F0E2D8"
            strokeWidth={3}
          />
          <Text x={226} y={304} size={30} color={C.soft}>
            Sales this month
          </Text>
          <Text x={226} y={370} size={60} weight={700}>
            {dollars(Math.round(sales / 10) * 10, false)}
          </Text>
        </Slide>
        {bars.map((h, i) => {
          const grow = progress(frame, 24 + i * 4, 18, Easing.out(Easing.back(1.4)));
          const height = h * grow;
          return (
            <rect
              key={i}
              x={236 + i * 88}
              y={660 - height}
              width={56}
              height={height}
              rx={10}
              fill={i === bars.length - 1 ? C.orange : '#FFCBA8'}
            />
          );
        })}
        <Slide at={40} dx={60}>
          <rect x={920} y={250} width={490} height={205} rx={22} fill="#DFEAF7" />
          <Text x={956} y={304} size={30} color={C.blue}>
            Unpaid invoices
          </Text>
          <Text x={956} y={372} size={58} color={C.navy} weight={700}>
            $2,340
          </Text>
          <Text x={956} y={420} size={26} color={C.pink} weight={700}>
            2 late
          </Text>
        </Slide>
        <Slide at={52} dx={60}>
          <rect x={920} y={485} width={490} height={205} rx={22} fill="#D6EFE9" />
          <Text x={956} y={539} size={30} color={C.darkTeal}>
            Running low
          </Text>
          <Roll x={956} y={566} w={150} h={64} print="plain" />
          <Text x={1130} y={600} size={28} color={C.darkTeal} weight={700}>
            White lawn
          </Text>
          <Text x={1130} y={636} size={26} color={C.deep} weight={700}>
            40 m left
          </Text>
        </Slide>
      </g>
    </Board>
  );
}

const NOTES = [C.orange, C.pink, C.teal, C.blue, C.yellow];
/** Five dots that hop one after another while the voice sings "du-du-du-du-du". */
function Hops({ at }: { at: number }) {
  const frame = useCurrentFrame();
  return (
    <g>
      {NOTES.map((color, i) => {
        const t = frame - at - i * 6;
        const hop = t > 0 && t < 12 ? Math.sin((t / 12) * Math.PI) : 0;
        const shown = frame >= at - 6 ? 1 : 0;
        return (
          <circle key={color} cx={680 + i * 60} cy={690 - hop * 50} r={18} fill={color} opacity={shown} />
        );
      })}
    </g>
  );
}

function EndScene({ credit, duAt = 84 }: { credit: string | null; duAt?: number }) {
  const gather = usePop(8, 14);
  const write = useProgress(22, 20);
  const line = useProgress(40, 16);
  const note = useProgress(56, 16);
  return (
    <Board bg={C.cream}>
      {[C.pink, C.yellow, C.teal, C.blue].map((color, i) => (
        <Thread
          key={color}
          color={color}
          at={i * 3}
          width={14}
          d={`M${1150 + i * 40} -20C${1250 + i * 40} 200 ${1500 - i * 30} 260 1640 ${300 + i * 50}`}
        />
      ))}
      <Logo id="end" x={332} y={150} scale={2.4} gather={gather} write={write} />
      <g opacity={line} transform={`translate(0 ${(1 - line) * 20})`}>
        <Text x={800} y={540} size={64} weight={700} anchor="middle" font={HAND}>
          One place for your whole business
        </Text>
      </g>
      <g opacity={note}>
        <Text x={800} y={610} size={26} color={C.soft} weight={500} anchor="middle">
          {`${ORDER.seller} and ${ORDER.buyer} are made up.${credit ? ` ${credit}.` : ''}`}
        </Text>
      </g>
      <Hops at={duAt} />
    </Board>
  );
}

/** `duAt`: the frame of this scene at which the voice sings "Du-du", when the voice is known. */
export function SceneView({ scene, credit, duAt }: { scene: Scene; credit: string | null; duAt?: number }) {
  switch (scene.key) {
    case 'logo':
      return <LogoScene />;
    case 'message':
      return <MessageScene />;
    case 'quote':
      return <QuoteScene />;
    case 'stock':
      return <StockScene />;
    case 'invoice':
      return <InvoiceScene />;
    case 'payment':
      return <PaymentScene />;
    case 'home':
      return <HomeScene />;
    case 'end':
      return <EndScene credit={credit} duAt={duAt} />;
  }
}
