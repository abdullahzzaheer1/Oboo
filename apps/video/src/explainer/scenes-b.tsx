/**
 * The second half of the explainer: the apps from Point of Sale to Website, the home screen, the
 * AI helper, safety, the clothing manufacturer's story and the end. Frames count as in scenes-a.
 */
import { Easing, useCurrentFrame } from 'remotion';
import { Board, C, Coin, HAND, Logo, Pop, Roll, Sheet, Slide, Text, mix, popAt, progress } from '../ui';
import {
  AppTitle,
  Blobs,
  Browser,
  Card,
  Chip,
  DoneBadge,
  Phone,
  Pointer,
  Tick,
  TourStrip,
  useCount,
  type Stop,
} from './kit';
import { Kurta, Sparkle, Thread, type SceneProps } from './scenes-a';
import { BOUTIQUE, DU_STEPS, KURTAS, KURTA_PRICE, MAKER, dollars } from './story';

const ORDER_TOTAL = dollars(KURTAS * KURTA_PRICE);

// ——— 11. Point of Sale ———————————————————————————————————————————————

const TILL = [
  ['Kurta', 'stripe'],
  ['Dupatta', 'floral'],
  ['Scarf', 'dots'],
  ['Shawl', 'block'],
];

export function PosScene({ b, speak }: SceneProps) {
  const frame = useCurrentFrame();
  const paid = frame >= b.done;
  const receipt = progress(frame, b.done + 2, 18);
  const tap = progress(frame, b.card - 10, 12, Easing.out(Easing.cubic));
  return (
    <Board bg="#FFF4D6">
      <Blobs color="#FFE9A8" second="#FFEDBA" />
      <TourStrip active={['pos']} />
      <AppTitle
        apps={['pos']}
        name="Point of Sale"
        benefit={['Cash or card,', 'in seconds']}
        color={C.deep}
      />
      {/* The receipt prints out of the till. */}
      <g opacity={receipt > 0 ? 1 : 0}>
        <rect
          x={1120}
          y={560}
          width={210}
          height={receipt * 170}
          fill="#fff"
          stroke="#E6D9C8"
          strokeWidth={3}
        />
        <Text x={1225} y={560 + receipt * 70} size={22} weight={700} anchor="middle" opacity={receipt}>
          Thank you!
        </Text>
        <Text
          x={1225}
          y={560 + receipt * 120}
          size={26}
          color={C.deep}
          weight={700}
          anchor="middle"
          opacity={receipt}
        >
          $27
        </Text>
      </g>
      <Slide at={speak - 4} dy={60}>
        <Card x={660} y={150} w={720} h={430} fill="#2B211B">
          <rect x={680} y={170} width={430} height={390} rx={18} fill="#FFF9F0" />
          {TILL.map(([name, print], i) => {
            const x = 700 + (i % 2) * 205;
            const y = 190 + Math.floor(i / 2) * 175;
            const picked = (i === 0 && frame >= speak + 8) || (i === 1 && frame >= speak + 18);
            return (
              <g key={name}>
                <rect
                  x={x}
                  y={y}
                  width={190}
                  height={160}
                  rx={16}
                  fill={picked ? '#FFE1CE' : '#fff'}
                  stroke={picked ? C.orange : '#EADFD5'}
                  strokeWidth={4}
                />
                <rect x={x + 55} y={y + 20} width={80} height={80} rx={14} fill={`url(#${print})`} />
                <Text x={x + 95} y={y + 136} size={24} weight={700} anchor="middle">
                  {name}
                </Text>
              </g>
            );
          })}
          <rect x={1126} y={170} width={234} height={390} rx={18} fill="#fff" />
          <Text x={1146} y={214} size={24} weight={700}>
            Order
          </Text>
          {frame >= speak + 8 && (
            <Text x={1146} y={262} size={22} weight={500}>
              Kurta · $12
            </Text>
          )}
          {frame >= speak + 18 && (
            <Text x={1146} y={298} size={22} weight={500}>
              Dupatta · $15
            </Text>
          )}
          <Text x={1146} y={400} size={34} weight={700}>
            $27
          </Text>
          <rect x={1146} y={440} width={92} height={56} rx={14} fill={paid ? '#E9E1DA' : C.teal} />
          <Text x={1192} y={477} size={22} color={paid ? C.soft : '#fff'} weight={700} anchor="middle">
            Cash
          </Text>
          <rect x={1250} y={440} width={92} height={56} rx={14} fill={C.deep} />
          <Text x={1296} y={477} size={22} color="#fff" weight={700} anchor="middle">
            Card
          </Text>
        </Card>
      </Slide>
      {/* A card taps to pay. */}
      <g transform={`translate(${mix(tap, 1560, 1330)} ${mix(tap, 760, 470)}) rotate(${mix(tap, 30, -12)})`}>
        <rect x={-80} y={-50} width={160} height={100} rx={14} fill={C.blue} />
        <rect x={-80} y={-26} width={160} height={18} fill={C.navy} />
        <rect x={-60} y={12} width={40} height={26} rx={5} fill={C.yellow} />
      </g>
      {paid && (
        <Pop at={b.done} x={895} y={365}>
          <circle cx={895} cy={365} r={90} fill={C.teal} />
          <path
            d="M850 367l32 32 58-62"
            fill="none"
            stroke="#fff"
            strokeWidth={16}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Pop>
      )}
      <Pointer
        stops={[
          { f: speak - 2, x: 1000, y: 700 },
          { f: speak + 8, x: 795, y: 260, press: true },
          { f: speak + 18, x: 1000, y: 260, press: true },
          { f: b.card - 8, x: 1060, y: 700 },
        ]}
      />
    </Board>
  );
}

// ——— 12. Manufacturing ———————————————————————————————————————————————

/** A gear, turning. */
function Gear({ x, y, r, turn, color }: { x: number; y: number; r: number; turn: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      {Array.from({ length: 8 }, (_, i) => (
        <rect
          key={i}
          x={-r * 0.18}
          y={-r * 1.18}
          width={r * 0.36}
          height={r * 0.4}
          rx={4}
          fill={color}
          transform={`rotate(${i * 45})`}
        />
      ))}
      <circle r={r} fill={color} />
      <circle r={r * 0.4} fill="#fff" />
    </g>
  );
}

export function ManufacturingScene({ b, speak }: SceneProps) {
  const frame = useCurrentFrame();
  const running = frame >= b.raw;
  const turn = running ? (frame - b.raw) * 6 : 0;
  const feed = progress(frame, b.raw, 30);
  return (
    <Board bg="#FFE9DB">
      <Blobs color="#FFD7BF" second="#FFE1CF" />
      <TourStrip active={['manufacturing']} />
      <AppTitle
        apps={['manufacturing']}
        name="Manufacturing"
        benefit={['Raw material in,', 'products out']}
        color={C.deep}
      />
      <Pop at={speak} x={760} y={480}>
        <Roll x={660} y={430} w={mix(feed, 220, 120)} h={100} print="floral" />
        <Text x={740} y={590} size={26} weight={700} anchor="middle">
          Fabric
        </Text>
      </Pop>
      <path
        d="M900 480h70"
        stroke={C.deep}
        strokeWidth={8}
        strokeDasharray="6 14"
        strokeLinecap="round"
        opacity={running ? 1 : 0}
      />
      <Pop at={speak + 6} x={1080} y={480}>
        <rect x={980} y={380} width={200} height={200} rx={30} fill={C.orange} />
        <Gear x={1050} y={450} r={36} turn={turn} color="#fff" />
        <Gear x={1118} y={516} r={26} turn={-turn * 1.4} color={C.yellow} />
        <rect x={1000} y={560} width={160} height={14} rx={7} fill={C.deep} />
      </Pop>
      <path
        d="M1190 480h50"
        stroke={C.deep}
        strokeWidth={8}
        strokeDasharray="6 14"
        strokeLinecap="round"
        opacity={frame >= b.finished ? 1 : 0}
      />
      {[0, 1, 2].map((i) => (
        <Pop key={i} at={b.finished + i * 5} x={1300 + i * 80} y={480} damping={9}>
          <Kurta
            x={1300 + i * 80}
            y={480 - (i % 2) * 24}
            s={0.72}
            fill={['url(#floral)', 'url(#stripe)', 'url(#dots)'][i]}
          />
        </Pop>
      ))}
      <Slide at={b.recipe} dy={-30}>
        <Card x={660} y={150} w={860} h={150} fill="#FFF8F2">
          <Text x={692} y={206} size={28} weight={700} color={C.deep}>
            Your recipe
          </Text>
          <Text x={692} y={262} size={32} weight={700}>
            1 kurta = 2.5 m fabric + 6 buttons + thread
          </Text>
        </Card>
      </Slide>
    </Board>
  );
}

// ——— 13. Employees, Projects and Helpdesk ————————————————————————————

const STAFF: [string, string][] = [
  ['Ayesha', C.pink],
  ['Bilal', C.blue],
  ['Sara', C.teal],
];
const TASKS = ['Cut fabric', 'Stitch 200', 'Pack order'];

export function TeamScene({ b, speak }: SceneProps) {
  const frame = useCurrentFrame();
  return (
    <Board bg="#F1E9F6">
      <Blobs color="#E6D8F0" second="#FADCE7" />
      <TourStrip active={['hr', 'projects', 'helpdesk']} />
      <AppTitle
        apps={['hr', 'projects', 'helpdesk']}
        name="Your team"
        benefit={['People, tasks and', 'customer help']}
        color={C.pink}
      />
      <Slide at={speak} dy={50}>
        <Card x={640} y={150} w={280} h={520}>
          <Text x={668} y={208} size={28} weight={700}>
            Employees
          </Text>
          {STAFF.map(([name, color], i) => (
            <g key={name}>
              <circle cx={698} cy={276 + i * 120} r={34} fill={color} />
              <circle cx={698} cy={266 + i * 120} r={12} fill="#fff" />
              <path d={`M676 ${300 + i * 120}a22 18 0 0 1 44 0`} fill="#fff" />
              <Text x={748} y={272 + i * 120} size={26} weight={700}>
                {name}
              </Text>
              <Text x={748} y={304 + i * 120} size={20} color={C.teal} weight={700}>
                In today
              </Text>
            </g>
          ))}
        </Card>
      </Slide>
      <Slide at={b.projects} dy={50}>
        <Card x={940} y={150} w={280} h={520}>
          <Text x={968} y={208} size={28} weight={700}>
            Projects
          </Text>
          {TASKS.map((task, i) => {
            const at = b.projects + 14 + i * 12;
            const doneNow = frame >= at;
            return (
              <g key={task}>
                <rect
                  x={964}
                  y={240 + i * 120}
                  width={232}
                  height={96}
                  rx={16}
                  fill={doneNow ? '#E2F4EF' : '#F6F1F8'}
                />
                <Text
                  x={984}
                  y={298 + i * 120}
                  size={24}
                  weight={700}
                  decoration={doneNow ? 'line-through' : undefined}
                >
                  {task}
                </Text>
                {doneNow && <Tick x={1164} y={288 + i * 120} at={at} r={18} />}
              </g>
            );
          })}
        </Card>
      </Slide>
      <Slide at={b.helpdesk} dy={50}>
        <Card x={1240} y={150} w={280} h={520}>
          <Text x={1268} y={208} size={28} weight={700}>
            Helpdesk
          </Text>
          <rect x={1264} y={240} width={232} height={200} rx={16} fill="#EAF1FA" />
          <Text x={1284} y={290} size={22} color={C.soft} weight={600}>
            {BOUTIQUE}
          </Text>
          <Text x={1284} y={330} size={24} weight={700}>
            Where is my
          </Text>
          <Text x={1284} y={362} size={24} weight={700}>
            order?
          </Text>
          {frame >= b.track ? (
            <Pop at={b.track} x={1380} y={500}>
              <Chip x={1290} y={476} text="Solved" fill={C.teal} color="#fff" size={26} />
            </Pop>
          ) : (
            <Chip x={1290} y={476} text="Open" fill="#FFE1CE" color={C.deep} size={26} />
          )}
        </Card>
      </Slide>
    </Board>
  );
}

// ——— 14. Website —————————————————————————————————————————————————————

const BLOCKS = ['Banner', 'Products', 'Contact form'];

export function WebsiteScene({ b }: SceneProps) {
  const frame = useCurrentFrame();
  const drops = BLOCKS.map((_, i) => b.drag + 4 + i * 14);
  const placed = (i: number) => frame >= drops[i] + 8;
  const stops: Stop[] = [
    { f: b.drag - 8, x: 1440, y: 700 },
    ...drops.flatMap((f, i): Stop[] => [
      { f, x: 1380, y: 230 + i * 80, press: true },
      { f: f + 8, x: 980, y: [250, 400, 560][i] },
    ]),
    { f: drops[2] + 24, x: 1440, y: 720 },
  ];
  const fly = progress(frame, b.message, 20, Easing.inOut(Easing.cubic));
  const flying = frame >= b.message && fly < 1;
  return (
    <Board bg="#E2F3EF">
      <Blobs color="#CBEAE3" second="#D6EFE9" />
      <TourStrip active={['website']} />
      <AppTitle
        apps={['website']}
        name="Website"
        benefit={['Drag blocks,', 'get new deals']}
        color={C.darkTeal}
      />
      <Slide at={b.drag - 14} dy={50}>
        <Browser x={640} y={140} w={640} h={560} title="yourshop.example">
          {!placed(0) && (
            <rect
              x={664}
              y={212}
              width={592}
              height={130}
              rx={14}
              fill="none"
              stroke="#CFC2B6"
              strokeWidth={4}
              strokeDasharray="10 10"
            />
          )}
          {!placed(1) && (
            <rect
              x={664}
              y={356}
              width={592}
              height={150}
              rx={14}
              fill="none"
              stroke="#CFC2B6"
              strokeWidth={4}
              strokeDasharray="10 10"
            />
          )}
          {!placed(2) && (
            <rect
              x={664}
              y={520}
              width={592}
              height={160}
              rx={14}
              fill="none"
              stroke="#CFC2B6"
              strokeWidth={4}
              strokeDasharray="10 10"
            />
          )}
        </Browser>
      </Slide>
      {placed(0) && (
        <Pop at={drops[0] + 8} x={960} y={276}>
          <rect x={664} y={212} width={592} height={130} rx={14} fill={C.deep} />
          <Text x={692} y={270} size={36} color="#fff" weight={700}>
            {MAKER}
          </Text>
          <Text x={692} y={312} size={24} color="#fff" weight={600}>
            Kurtas made with love
          </Text>
        </Pop>
      )}
      {placed(1) && (
        <Pop at={drops[1] + 8} x={960} y={430}>
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <rect x={664 + i * 202} y={356} width={188} height={150} rx={14} fill="#FFF3EA" />
              <Kurta
                x={758 + i * 202}
                y={430}
                s={0.48}
                fill={['url(#floral)', 'url(#stripe)', 'url(#dots)'][i]}
              />
            </g>
          ))}
        </Pop>
      )}
      {placed(2) && (
        <Pop at={drops[2] + 8} x={960} y={600}>
          <rect x={664} y={520} width={592} height={160} rx={14} fill="#EAF6F3" />
          <rect x={688} y={544} width={340} height={40} rx={10} fill="#fff" />
          <rect x={688} y={596} width={340} height={60} rx={10} fill="#fff" />
          <rect x={1050} y={600} width={180} height={56} rx={28} fill={C.teal} />
          <Text x={1140} y={636} size={24} color="#fff" weight={700} anchor="middle">
            Send
          </Text>
        </Pop>
      )}
      <Slide at={b.drag - 10} dx={60}>
        <Card x={1310} y={180} w={210} h={250} fill="#fff">
          {BLOCKS.map((name, i) => (
            <g key={name} opacity={placed(i) ? 0.35 : 1}>
              <rect x={1326} y={200 + i * 76} width={178} height={60} rx={14} fill="#E2F3EF" />
              <Text x={1415} y={238 + i * 76} size={22} weight={700} anchor="middle">
                {name}
              </Text>
            </g>
          ))}
        </Card>
      </Slide>
      {flying && (
        <g
          transform={`translate(${mix(fly, 1140, 1415)} ${mix(fly, 628, 560) - Math.sin(fly * Math.PI) * 140})`}
        >
          <rect x={-46} y={-30} width={92} height={60} rx={8} fill="#fff" stroke={C.teal} strokeWidth={5} />
          <path d="M-46 -30L0 6L46 -30" fill="none" stroke={C.teal} strokeWidth={5} />
        </g>
      )}
      <Pop at={b.deal} x={1415} y={560}>
        <Card x={1310} y={470} w={210} h={180} fill="#fff">
          <rect x={1310} y={470} width={210} height={14} rx={7} fill={C.pink} />
          <Text x={1330} y={524} size={22} color={C.pink} weight={700}>
            New deal
          </Text>
          <Text x={1330} y={566} size={24} weight={700}>
            Sana Fashion
          </Text>
          <Text x={1330} y={604} size={20} color={C.soft} weight={500}>
            from your website
          </Text>
        </Card>
      </Pop>
      <Pointer stops={stops} />
    </Board>
  );
}

// ——— 15. The home screen —————————————————————————————————————————————

const BARS = [120, 170, 140, 210, 190, 250, 300];

export function HomeScene({ b, speak }: SceneProps) {
  const frame = useCurrentFrame();
  const sales = useCount(0, 18400, b.sales - 6, 30);
  return (
    <Board bg="#FFF3EA">
      <Blobs color="#FFE1CC" second="#FDE3EC" />
      <Slide at={speak - 8} dy={80}>
        <Card x={120} y={110} w={1360} h={620}>
          <path d="M120 136a26 26 0 0 1 26-26h1308a26 26 0 0 1 26 26v52H120z" fill="#F1E6DD" />
          <g transform="translate(150 122) scale(0.25)">
            <Logo id="home" x={0} y={0} scale={1} />
          </g>
          <Text x={300} y={158} size={28} weight={700}>
            Home
          </Text>
        </Card>
      </Slide>
      <Pop at={b.sales - 8} x={420} y={460}>
        <rect
          x={160}
          y={220}
          width={560}
          height={480}
          rx={22}
          fill="#FFF7F1"
          stroke="#F0E2D8"
          strokeWidth={3}
        />
        <Text x={196} y={276} size={30} color={C.soft}>
          Sales this month
        </Text>
        <Text x={196} y={344} size={62} weight={700}>
          {dollars(sales)}
        </Text>
      </Pop>
      {BARS.map((h, i) => {
        const grow = progress(frame, b.sales + i * 3, 16, Easing.out(Easing.back(1.4)));
        return (
          <rect
            key={i}
            x={200 + i * 70}
            y={670 - h * grow}
            width={46}
            height={h * grow}
            rx={10}
            fill={i === BARS.length - 1 ? C.orange : '#FFCBA8'}
          />
        );
      })}
      <Slide at={b.owed - 4} dx={80}>
        <rect x={760} y={220} width={680} height={225} rx={22} fill="#DFEAF7" />
        <Text x={796} y={278} size={30} color={C.blue}>
          Money owed to you
        </Text>
        <Text x={796} y={350} size={60} color={C.navy} weight={700}>
          $2,340
        </Text>
        <Chip x={796} y={378} text="2 late" fill={C.pink} color="#fff" size={22} />
      </Slide>
      <Slide at={b.low - 4} dx={80}>
        <rect x={760} y={475} width={680} height={225} rx={22} fill="#D6EFE9" />
        <Text x={796} y={533} size={30} color={C.darkTeal}>
          Running low
        </Text>
        <Roll x={796} y={566} w={170} h={70} print="block" />
        <Text x={996} y={600} size={30} color={C.darkTeal} weight={700}>
          Thread
        </Text>
        <Text x={996} y={640} size={26} color={C.deep} weight={700}>
          12 left
        </Text>
      </Slide>
    </Board>
  );
}

// ——— 16. Ask Oboo ————————————————————————————————————————————————————

const QUESTION = 'Aaj ki sale kitni hai?';
const ANSWER = ['Aaj ki sale $1,240 hai,', '18 orders se. Kal se 12% zyada!'];

/** The helper's orb, breathing while it talks. */
function Orb({ x, y, r, talking }: { x: number; y: number; r: number; talking: boolean }) {
  const frame = useCurrentFrame();
  const breathe = 1 + Math.sin(frame / (talking ? 3 : 9)) * (talking ? 0.08 : 0.03);
  return (
    <g transform={`translate(${x} ${y}) scale(${breathe})`}>
      {talking &&
        [0, 1, 2].map((i) => {
          const t = ((frame + i * 8) % 24) / 24;
          return (
            <circle
              key={i}
              r={r * (1 + t * 0.9)}
              fill="none"
              stroke={C.orange}
              strokeWidth={4}
              opacity={1 - t}
            />
          );
        })}
      <circle r={r} fill={C.orange} />
      <circle r={r * 0.72} cx={-r * 0.18} cy={-r * 0.2} fill={C.yellow} opacity={0.75} />
      <circle r={r * 0.4} cx={r * 0.25} cy={r * 0.22} fill={C.pink} opacity={0.6} />
    </g>
  );
}

export function AiScene({ b, speak }: SceneProps) {
  const frame = useCurrentFrame();
  const typed = Math.round(
    mix(progress(frame, speak + 4, b.ask - speak + 10, Easing.linear), 0, QUESTION.length),
  );
  const asked = frame >= b.ask + 14;
  const talking = frame >= b.answer && frame < b.answer + 70;
  return (
    <Board bg="#FFEFE4">
      <Blobs color="#FFDCC5" second="#FFE4D3" />
      <Sparkle x={300} y={250} size={34} at={b.answer} />
      <Sparkle x={1310} y={640} size={28} at={b.answer + 6} color={C.pink} />
      <Slide at={speak - 8} dy={70}>
        <Card x={380} y={110} w={840} h={620}>
          <path d="M380 136a26 26 0 0 1 26-26h788a26 26 0 0 1 26 26v74H380z" fill="#FFE1CE" />
          <Text x={500} y={170} size={36} weight={700}>
            Ask Oboo
          </Text>
          <rect x={410} y={640} width={780} height={64} rx={32} fill="#F7F0EA" />
          <Text x={440} y={682} size={28} weight={600}>
            {asked ? '' : QUESTION.slice(0, typed)}
          </Text>
          {!asked && frame % 20 < 12 && (
            <rect x={444 + typed * 13.4} y={656} width={3} height={34} fill={C.ink} />
          )}
        </Card>
      </Slide>
      <Orb x={446} y={160} r={30} talking={talking} />
      {asked && (
        <Pop at={b.ask + 14} x={1120} y={290}>
          <rect x={790} y={250} width={390} height={78} rx={39} fill={C.deep} />
          <Text x={985} y={300} size={30} color="#fff" weight={700} anchor="middle">
            {QUESTION}
          </Text>
        </Pop>
      )}
      <Pop at={b.answer} x={600} y={440}>
        <rect
          x={420}
          y={370}
          width={620}
          height={150}
          rx={30}
          fill="#FFF7F1"
          stroke="#F3DCCB"
          strokeWidth={3}
        />
        {ANSWER.map((line, i) => (
          <Text key={line} x={450} y={430 + i * 50} size={32} weight={700}>
            {line}
          </Text>
        ))}
      </Pop>
      <Pop at={b.answer + 16} x={600} y={570}>
        <Chip x={450} y={548} text="From your own figures" fill="#D6EFE9" color={C.darkTeal} size={24} />
      </Pop>
    </Board>
  );
}

// ——— 17. Safe and separate ———————————————————————————————————————————

const COMPANIES: [string, string][] = [
  [MAKER, C.orange],
  [BOUTIQUE, C.pink],
  ['Sana Fashion', C.teal],
];
const ROLES = ['Owner', 'Sales', 'Accountant'];
const CODE = '482913';

export function SafeScene({ b, speak }: SceneProps) {
  const frame = useCurrentFrame();
  const digits = Math.round(mix(progress(frame, b.code - 6, 22, Easing.linear), 0, CODE.length));
  return (
    <Board bg="#E6ECF7">
      <Blobs color="#D3DDF0" second="#DCE4F3" />
      {COMPANIES.map(([name, color], i) => {
        const x = 130 + i * 300;
        const locked = frame >= b.locked + i * 6;
        const shackle = locked ? 0 : -22;
        return (
          <Slide key={name} at={speak + i * 4} dy={60}>
            <Card x={x} y={170} w={260} h={330}>
              <rect x={x} y={170} width={260} height={70} rx={26} fill={color} />
              <rect x={x} y={214} width={260} height={26} fill={color} />
              <Text
                x={x + 130}
                y={216}
                size={24}
                color={i === 0 ? '#fff' : '#fff'}
                weight={700}
                anchor="middle"
              >
                {name}
              </Text>
              {[0, 1, 2].map((r) => (
                <rect
                  key={r}
                  x={x + 30}
                  y={270 + r * 36}
                  width={200 - r * 40}
                  height={18}
                  rx={9}
                  fill="#EFE6DE"
                />
              ))}
              <g transform={`translate(${x + 130} 440)`}>
                <path
                  d={`M-22 ${-10 + shackle}v-18a22 22 0 0 1 44 0v18`}
                  fill="none"
                  stroke={C.navy}
                  strokeWidth={9}
                />
                <rect x={-34} y={-12} width={68} height={54} rx={12} fill={locked ? C.navy : '#8DA3C4'} />
                <circle cy={12} r={7} fill="#fff" />
              </g>
            </Card>
          </Slide>
        );
      })}
      {ROLES.map((role, i) => (
        <Pop key={role} at={b.roles + i * 5} x={220 + i * 230} y={600}>
          <Chip
            x={130 + i * 230}
            y={576}
            text={role}
            fill={['#FFE1CE', '#FADCE7', '#D6EFE9'][i]}
            color={C.ink}
            size={28}
          />
        </Pop>
      ))}
      <Slide at={b.code - 14} dx={90}>
        <Card x={1060} y={170} w={420} h={430}>
          <Text x={1270} y={240} size={30} weight={700} anchor="middle">
            Two-step sign-in
          </Text>
          <Text x={1270} y={284} size={22} color={C.soft} weight={500} anchor="middle">
            Code from your phone
          </Text>
          {CODE.split('').map((d, i) => (
            <g key={i}>
              <rect
                x={1092 + i * 62}
                y={320}
                width={50}
                height={70}
                rx={12}
                fill={i < digits ? '#FFE1CE' : '#F4EEE8'}
              />
              {i < digits && (
                <Text x={1117 + i * 62} y={368} size={36} weight={700} anchor="middle">
                  {d}
                </Text>
              )}
            </g>
          ))}
          <g transform="translate(1270 500)">
            <path
              d="M0 -60L50 -40V0C50 30 28 50 0 62C-28 50 -50 30 -50 0V-40Z"
              fill={frame >= b.code + 18 ? C.teal : '#C9D3E3'}
            />
          </g>
          {frame >= b.code + 18 && <Tick x={1270} y={500} at={b.code + 18} r={26} color={C.darkTeal} />}
        </Card>
      </Slide>
    </Board>
  );
}

// ——— 18. A clothing manufacturer ——————————————————————————————————————

export function ExIntroScene({ b, speak }: SceneProps) {
  const frame = useCurrentFrame();
  const puff = (i: number) => ((frame + i * 14) % 42) / 42;
  return (
    <Board bg={C.deep}>
      <circle cx={1420} cy={120} r={300} fill="#C9520F" />
      <circle cx={120} cy={820} r={240} fill="#A63B03" />
      <Slide at={speak - 6} dx={-60}>
        <Text x={120} y={250} size={40} color="#fff" weight={600}>
          Example
        </Text>
        <Text x={120} y={340} size={78} color="#fff" weight={700}>
          A clothing
        </Text>
        <Text x={120} y={430} size={78} color="#fff" weight={700}>
          manufacturer
        </Text>
      </Slide>
      <Pop at={b.maker} x={300} y={520}>
        <rect x={120} y={480} width={420} height={80} rx={40} fill="#fff" />
        <Text x={330} y={533} size={36} weight={700} anchor="middle">
          {MAKER}
        </Text>
      </Pop>
      <Slide at={b.maker + 6} dy={10}>
        <Text x={120} y={620} size={28} color="#fff" weight={600} font={HAND}>
          (a made-up company)
        </Text>
      </Slide>
      {/* The factory. */}
      <Pop at={speak} x={1150} y={520}>
        {[0, 1, 2].map((i) => (
          <circle
            key={i}
            cx={1380 + puff(i) * 40}
            cy={240 - puff(i) * 130}
            r={24 + puff(i) * 26}
            fill="#fff"
            opacity={0.7 * (1 - puff(i))}
          />
        ))}
        <rect x={1350} y={250} width={60} height={170} fill="#7A2C02" />
        <path d="M820 420L940 340V420L1060 340V420L1180 340V420L1300 340V420H1460V700H820Z" fill="#FFF3EA" />
        <rect x={820} y={680} width={640} height={20} fill="#E3CBB8" />
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x={860 + i * 150} y={470} width={100} height={90} rx={10} fill="#FBD6BF" />
        ))}
        <rect x={1080} y={590} width={120} height={110} rx={10} fill={C.orange} />
        <Kurta x={1340} y={610} s={0.5} />
        <Roll x={860} y={600} w={150} h={70} print="floral" />
      </Pop>
    </Board>
  );
}

// ——— 19. The order comes in ———————————————————————————————————————————

export function ExOrderScene({ b, done, label }: SceneProps) {
  const frame = useCurrentFrame();
  const arrow = progress(frame, b.deal - 4, 12);
  const arrow2 = progress(frame, b.quote - 4, 12);
  const stamp = popAt(frame, 30, b.confirmed + 6, 8);
  const dim = progress(frame, done, 8);
  return (
    <Board bg="#FDE3EC">
      <Blobs color="#F9CEDD" second="#FBDAE5" />
      <Slide at={14} dy={120}>
        <Phone x={110} y={140} scale={0.95}>
          <rect x={16} y={34} width={268} height={70} rx={28} fill={C.pink} />
          <rect x={16} y={74} width={268} height={30} fill={C.pink} />
          <Text x={150} y={82} size={24} color="#fff" weight={700} anchor="middle">
            {BOUTIQUE}
          </Text>
        </Phone>
      </Slide>
      <Pop at={b.kurtas - 10} x={160} y={330}>
        <path
          d="M140 270a20 20 0 0 1 20-20h220a20 20 0 0 1 20 20v120a20 20 0 0 1-20 20H180l-40 30z"
          fill="#F7C6D7"
        />
        <Text x={164} y={308} size={28} weight={700}>
          Salam! We need
        </Text>
        <Text x={164} y={346} size={28} weight={700}>
          {`${KURTAS} kurtas`}
        </Text>
        <Text x={164} y={384} size={28} weight={700}>
          for Eid, please.
        </Text>
      </Pop>
      <path
        d="M440 330C480 280 520 280 560 300"
        fill="none"
        stroke={C.pink}
        strokeWidth={8}
        strokeDasharray="4 16"
        strokeLinecap="round"
        opacity={arrow}
      />
      <Pop at={b.deal} x={720} y={300}>
        <Card x={570} y={200} w={330} h={200}>
          <rect x={570} y={200} width={330} height={16} rx={8} fill={C.yellow} />
          <Text x={596} y={250} size={22} color={C.pink} weight={700}>
            Deal
          </Text>
          <Text x={596} y={292} size={28} weight={700}>
            {BOUTIQUE}
          </Text>
          <Text x={596} y={330} size={24} color={C.soft} weight={500}>{`${KURTAS} kurtas`}</Text>
          <Text x={596} y={374} size={32} color={C.deep} weight={700}>
            {ORDER_TOTAL}
          </Text>
        </Card>
      </Pop>
      <path
        d="M910 300C950 250 990 250 1020 280"
        fill="none"
        stroke={C.pink}
        strokeWidth={8}
        strokeDasharray="4 16"
        strokeLinecap="round"
        opacity={arrow2}
      />
      <Pop at={b.quote} x={1240} y={400}>
        <Sheet
          x={1030}
          y={150}
          w={460}
          h={430}
          head="Quotation"
          color={C.deep}
          rows={[[`${KURTAS} Kurtas × ${dollars(KURTA_PRICE)}`, ORDER_TOTAL]]}
          total={ORDER_TOTAL}
        />
      </Pop>
      <g transform={`translate(1260 470) scale(${stamp}) rotate(-10)`} opacity={Math.min(1, stamp * 2)}>
        <rect x={-180} y={-48} width={360} height={96} rx={16} fill="#fff" opacity={0.85} />
        <rect x={-180} y={-48} width={360} height={96} rx={16} fill="none" stroke={C.teal} strokeWidth={9} />
        <Text x={0} y={20} size={56} color={C.teal} weight={700} anchor="middle">
          CONFIRMED
        </Text>
      </g>
      <rect width={1600} height={900} fill={C.cream} opacity={dim * 0.55} />
      <DoneBadge at={done} label={label} />
    </Board>
  );
}

// ——— 20. The kurtas are made ———————————————————————————————————————————

export function ExMakeScene({ b, done, label, speak }: SceneProps) {
  const frame = useCurrentFrame();
  const fabric = useCount(1000, 500, b.fabric, 40);
  const made = useCount(0, KURTAS, b.make, 50);
  const turn = frame >= b.fabric ? (frame - b.fabric) * 7 : 0;
  const stack = Math.min(5, Math.floor(made / 40));
  const dim = progress(frame, done, 8);
  return (
    <Board bg="#FFE9DB">
      <Blobs color="#FFD6BC" second="#FFE0CC" />
      <Slide at={speak - 6} dx={-80}>
        <Card x={110} y={170} w={380} h={420}>
          <Text x={140} y={232} size={30} weight={700}>
            Fabric in stock
          </Text>
          <Roll x={150} y={270} w={300} h={110} print="floral" />
          <rect x={140} y={420} width={320} height={30} rx={15} fill="#F3E6DC" />
          <rect x={140} y={420} width={320 * (fabric / 1000)} height={30} rx={15} fill={C.orange} />
          <Text x={140} y={520} size={52} weight={700}>
            {`${fabric.toLocaleString('en-US')} m`}
          </Text>
        </Card>
      </Slide>
      <Pop at={speak} x={800} y={380}>
        <rect x={660} y={260} width={280} height={260} rx={34} fill={C.orange} />
        <g transform={`translate(760 360) rotate(${turn})`}>
          {Array.from({ length: 8 }, (_, i) => (
            <rect
              key={i}
              x={-8}
              y={-56}
              width={16}
              height={18}
              rx={4}
              fill="#fff"
              transform={`rotate(${i * 45})`}
            />
          ))}
          <circle r={44} fill="#fff" />
          <circle r={18} fill={C.orange} />
        </g>
        <g transform={`translate(850 440) rotate(${-turn * 1.3})`}>
          {Array.from({ length: 8 }, (_, i) => (
            <rect
              key={i}
              x={-6}
              y={-40}
              width={12}
              height={14}
              rx={3}
              fill={C.yellow}
              transform={`rotate(${i * 45})`}
            />
          ))}
          <circle r={30} fill={C.yellow} />
          <circle r={12} fill={C.orange} />
        </g>
        <Text x={800} y={566} size={28} weight={700} anchor="middle">
          Making
        </Text>
      </Pop>
      <Slide at={b.make - 6} dx={80}>
        <Card x={1060} y={170} w={430} h={420}>
          <Text x={1090} y={232} size={30} weight={700}>
            Kurtas made
          </Text>
          {Array.from({ length: stack }, (_, i) => (
            <Kurta
              key={i}
              x={1170 + (i % 3) * 110}
              y={330 + Math.floor(i / 3) * 70}
              s={0.5}
              fill={['url(#floral)', 'url(#stripe)', 'url(#dots)'][i % 3]}
            />
          ))}
          <Text x={1090} y={540} size={56} weight={700} color={C.deep}>
            {`${made} / ${KURTAS}`}
          </Text>
        </Card>
      </Slide>
      <Pop at={b.stock} x={1275} y={650}>
        <Chip x={1120} y={628} text={`Stock: ${KURTAS} kurtas`} fill={C.teal} color="#fff" size={28} />
      </Pop>
      <rect width={1600} height={900} fill={C.cream} opacity={dim * 0.55} />
      <DoneBadge at={done} label={label} />
    </Board>
  );
}

// ——— 21. Shipped, invoiced, paid ——————————————————————————————————————

export function ExShipScene({ b }: SceneProps) {
  const frame = useCurrentFrame();
  const drive = progress(frame, b.ship, 44, Easing.in(Easing.cubic));
  const fly = progress(frame, b.invoice, 20, Easing.inOut(Easing.cubic));
  const money = useCount(0, KURTAS * KURTA_PRICE, b.money + 6, 26);
  const paid = frame >= b.money + 32;
  return (
    <Board bg="#DDF2EE">
      <Blobs color="#C7E9E2" second="#D2EEE8" />
      <rect x={0} y={640} width={1600} height={90} fill="#BFD9D3" />
      <path d="M0 685h1600" stroke="#fff" strokeWidth={8} strokeDasharray="50 40" />
      {/* The boutique. */}
      <Pop at={14} x={1340} y={420}>
        <rect x={1180} y={300} width={320} height={340} fill="#fff" />
        <path d="M1160 300h360l-30-80h-300z" fill={C.pink} />
        <path
          d="M1180 300h40v30a20 20 0 0 1-40 0zM1260 300h40v30a20 20 0 0 1-40 0zM1340 300h40v30a20 20 0 0 1-40 0zM1420 300h40v30a20 20 0 0 1-40 0z"
          fill="#F7C6D7"
        />
        <Text x={1340} y={270} size={28} color="#fff" weight={700} anchor="middle">
          {BOUTIQUE}
        </Text>
        <rect x={1300} y={480} width={80} height={160} fill="#F7C6D7" />
        <rect x={1200} y={380} width={80} height={80} fill="#DDF2EE" />
        <rect x={1400} y={380} width={80} height={80} fill="#DDF2EE" />
      </Pop>
      {/* The van with the kurtas. */}
      <g transform={`translate(${mix(drive, 0, 900)} 0)`} opacity={1 - progress(frame, b.ship + 40, 6)}>
        <rect x={120} y={500} width={260} height={150} rx={16} fill={C.teal} />
        <path d="M380 540h80l50 56v54h-130z" fill={C.darkTeal} />
        <rect x={396} y={552} width={56} height={40} rx={6} fill="#CBEAE3" />
        <circle cx={190} cy={660} r={30} fill={C.ink} />
        <circle cx={450} cy={660} r={30} fill={C.ink} />
        <Kurta x={210} y={570} s={0.42} />
        <Kurta x={290} y={570} s={0.42} fill="url(#stripe)" />
        <Text x={250} y={636} size={22} color="#fff" weight={700} anchor="middle">
          {`${KURTAS} kurtas`}
        </Text>
      </g>
      {/* The invoice flies to the boutique. */}
      {frame >= b.invoice - 10 && fly < 1 && (
        <g
          transform={`translate(${mix(fly, 380, 1300)} ${mix(fly, 260, 380) - Math.sin(fly * Math.PI) * 120}) rotate(${fly * 15})`}
        >
          <rect
            x={-80}
            y={-56}
            width={160}
            height={112}
            rx={12}
            fill="#fff"
            stroke={C.navy}
            strokeWidth={5}
          />
          <Text x={0} y={-12} size={22} color={C.navy} weight={700} anchor="middle">
            Invoice
          </Text>
          <Text x={0} y={26} size={26} color={C.navy} weight={700} anchor="middle">
            {ORDER_TOTAL}
          </Text>
        </g>
      )}
      {/* What has happened so far. */}
      <Pop at={b.ship + 44} x={880} y={330}>
        <Chip x={760} y={306} text="Delivered" fill="#fff" color={C.darkTeal} size={28} />
        <Tick x={1000} y={330} at={b.ship + 48} r={20} />
      </Pop>
      <Pop at={b.invoice + 22} x={880} y={420}>
        <Chip x={760} y={396} text="Invoice sent" fill="#fff" color={C.navy} size={28} />
        <Tick x={1050} y={420} at={b.invoice + 26} r={20} />
      </Pop>
      {/* The money comes in. */}
      {[0, 1, 2].map((i) => {
        const t = progress(frame, b.money + i * 6, 18, Easing.inOut(Easing.quad));
        const shown = frame >= b.money + i * 6 && t < 1;
        return shown ? (
          <Coin key={i} x={mix(t, 1280, 520)} y={mix(t, 400, 280) - Math.sin(t * Math.PI) * 100} r={34} />
        ) : null;
      })}
      <Pop at={b.money - 4} x={380} y={260}>
        <Card x={200} y={170} w={380} h={190}>
          <Text x={230} y={226} size={28} color={C.soft} weight={600}>
            Money in
          </Text>
          <Text x={230} y={300} size={60} weight={700} color={C.darkTeal}>
            {dollars(money)}
          </Text>
          {paid && <Tick x={530} y={220} at={b.money + 32} r={24} />}
        </Card>
      </Pop>
    </Board>
  );
}

// ——— 22. The whole month on one screen ——————————————————————————————————

export function ExHomeScene({ b, speak }: SceneProps) {
  const frame = useCurrentFrame();
  const MONTH = [60, 90, 75, 120, 100, 150, 130, 180, 160, 210, 240, 280];
  return (
    <Board bg="#FFF3EA">
      <Blobs color="#FFE1CC" second="#E0EEF9" />
      <Slide at={speak - 8} dy={70}>
        <Card x={120} y={120} w={1360} h={600}>
          <path d="M120 146a26 26 0 0 1 26-26h1308a26 26 0 0 1 26 26v56H120z" fill="#F1E6DD" />
          <Text x={156} y={172} size={30} weight={700}>
            {`${MAKER} · This month`}
          </Text>
          <rect x={160} y={230} width={760} height={450} rx={22} fill="#FFF7F1" />
          <Text x={196} y={286} size={30} color={C.soft}>
            Sales
          </Text>
          <Text x={196} y={352} size={60} weight={700}>
            $18,400
          </Text>
        </Card>
      </Slide>
      {MONTH.map((h, i) => {
        const grow = progress(frame, b.month - 10 + i * 2, 14, Easing.out(Easing.back(1.3)));
        return (
          <rect
            key={i}
            x={200 + i * 58}
            y={650 - h * grow}
            width={38}
            height={h * grow}
            rx={8}
            fill={i === MONTH.length - 1 ? C.orange : '#FFCBA8'}
          />
        );
      })}
      {[
        ['Money in', '$16,060', '#D6EFE9', C.darkTeal],
        ['Profit', '$5,200', '#FFF1C9', C.deep],
        ['Books', 'Balanced', '#DFEAF7', C.navy],
      ].map(([title, value, fill, color], i) => (
        <Slide key={title} at={speak + 4 + i * 6} dx={70}>
          <rect x={960} y={230 + i * 155} width={480} height={135} rx={22} fill={fill} />
          <Text x={994} y={282 + i * 155} size={28} color={color}>
            {title}
          </Text>
          <Text x={994} y={340 + i * 155} size={46} color={color} weight={700}>
            {value}
          </Text>
          {i === 2 && <Tick x={1390} y={297 + i * 155} at={speak + 16} r={28} />}
        </Slide>
      ))}
    </Board>
  );
}

// ——— 23. The end ——————————————————————————————————————————————————————

const NOTES = [C.orange, C.pink, C.teal, C.blue, C.yellow];

export function EndScene({ b }: SceneProps) {
  const frame = useCurrentFrame();
  const gather = popAt(frame, 30, 14, 14);
  const write = progress(frame, 24, 20);
  const line = progress(frame, b.line, 16);
  const note = progress(frame, b.du + 40, 16);
  const du = DU_STEPS.map((s) => b.du + Math.round(s * 30));
  return (
    <Board bg={C.cream}>
      <Blobs color="#FFE4D1" second="#FDE3EC" />
      {[C.pink, C.yellow, C.teal, C.blue].map((color, i) => (
        <Thread
          key={color}
          color={color}
          at={i * 3}
          width={14}
          d={`M${1150 + i * 40} -20C${1250 + i * 40} 200 ${1500 - i * 30} 260 1640 ${300 + i * 50}`}
        />
      ))}
      <Logo id="end" x={800 - 195 * 2.4} y={150} scale={2.4} gather={gather} write={write} />
      <g opacity={line} transform={`translate(0 ${(1 - line) * 20})`}>
        <Text x={800} y={520} size={64} weight={700} anchor="middle" font={HAND}>
          One place for your whole business
        </Text>
      </g>
      {/* Five dots hop, one on each sung "du". */}
      {NOTES.map((color, i) => {
        const t = frame - du[i];
        const length = i === 4 ? 18 : 8;
        const hop = t >= 0 && t < length ? Math.sin((t / length) * Math.PI) : 0;
        const shown = frame >= du[0] - 8 ? 1 : 0;
        return (
          <circle
            key={color}
            cx={680 + i * 60}
            cy={620 - hop * (i === 4 ? 70 : 46)}
            r={20}
            fill={color}
            opacity={shown}
          />
        );
      })}
      <g opacity={note}>
        <Text x={800} y={700} size={26} color={C.soft} weight={500} anchor="middle">
          {`${MAKER}, ${BOUTIQUE} and every figure here are made up.`}
        </Text>
      </g>
      {[0, 1, 2, 3].map((i) => (
        <Sparkle
          key={i}
          x={[300, 1300, 380, 1220][i]}
          y={[200, 220, 470, 470][i]}
          size={28}
          at={du[i]}
          color={NOTES[i]}
        />
      ))}
    </Board>
  );
}
