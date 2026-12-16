/** One small drawing for each app, on a 300 x 120 ground. Original artwork. */
import type { ModuleKey } from '@oboo/shared';
import type { ReactNode } from 'react';

const Person = ({
  x,
  y = 0,
  k = 1,
  skin,
  hair,
  top,
}: {
  x: number;
  y?: number;
  k?: number;
  skin: string;
  hair: string;
  top: string;
}) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M-30 96c0-28 10-40 30-40s30 12 30 40z" fill={top} />
    <path d="M4 56c17 1 26 13 26 40H12z" fill="#2a1608" opacity=".13" />
    <path d="M-7 44h14v14a7 7 0 0 1-14 0z" fill={skin} />
    <circle cy="34" r="17" fill={skin} />
    <path d="M-18 34c-3-24 37-28 37-2-8 0-14-3-18-8-4 6-11 9-19 10z" fill={hair} />
  </g>
);
const Box = ({
  x,
  y,
  w = 34,
  h = 30,
  c = '#e2a767',
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  c?: string;
}) => (
  <g transform={`translate(${x} ${y})`}>
    <rect width={w} height={h} rx="3" fill={c} />
    <path
      d={`M${w * 0.68} 0H${w - 3}a3 3 0 0 1 3 3v${h - 6}a3 3 0 0 1-3 3H${w * 0.68}z`}
      fill="#2a1608"
      opacity=".12"
    />
    <path d={`M${w / 2 - 4} 0h8v9h-8z`} fill="#fff3e2" />
  </g>
);
const Coins = ({ x, n }: { x: number; n: number }) => (
  <g className="sc-pile" transform={`translate(${x} 0)`}>
    {Array.from({ length: n }, (_, i) => (
      <g key={i} transform={`translate(${i % 2 ? 2 : 0} ${108 - i * 11})`}>
        <rect width="42" height="10" rx="4" fill="#f5b301" />
        <path d="M30 0h8a4 4 0 0 1 4 4v2a4 4 0 0 1-4 4h-8z" fill="#b98200" />
      </g>
    ))}
  </g>
);

const SCENES: Partial<Record<ModuleKey, ReactNode>> = {
  crm: (
    <>
      <g className="sc-come">
        <Person x={38} y={30} skin="#e9b48a" hair="#2a1608" top="#1d5fa6" />
        <Person x={96} y={22} k={1.05} skin="#b97a4f" hair="#140b05" top="#f5b301" />
        <Person x={150} y={34} k={0.92} skin="#f3cba6" hair="#b94305" top="#0e8577" />
      </g>
      <path d="M206 22h38a38 38 0 0 1 0 76h-38V74h38a14 14 0 0 0 0-28h-38z" fill="#c93a73" />
      <path d="M206 74h38a14 14 0 0 0 14-14h24a38 38 0 0 1-38 38h-38z" fill="#8f2450" />
      <path d="M194 22h18v24h-18zM194 74h18v24h-18z" fill="#fff" />
      <path d="M180 34h-10M180 86h-10M178 60h-14" stroke="#c93a73" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  sales: (
    <>
      <g>
        <path d="M18 52h66l6 68H12z" fill="#c93a73" />
        <path d="M62 52h22l6 68H60z" fill="#8f2450" />
        <path
          d="M36 60V44a15 15 0 0 1 30 0v16"
          fill="none"
          stroke="#8f2450"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </g>
      <path d="M104 34h74l6 86H98z" fill="#b94305" />
      <path d="M152 34h26l6 86h-34z" fill="#742c08" />
      <path
        d="M124 44V28a17 17 0 0 1 34 0v16"
        fill="none"
        stroke="#742c08"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <path
        d="M116 78l12 12 24-26"
        fill="none"
        stroke="#fff"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M198 62h56l5 58h-66z" fill="#0e8577" />
      <path d="M236 62h18l5 58h-25z" fill="#0a5f55" />
      <path
        d="M212 70V56a13 13 0 0 1 27 0v14"
        fill="none"
        stroke="#0a5f55"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <g className="sc-slip">
        <path d="M262 14h34v84l-6-6-6 6-5-6-6 6-5-6-6 6z" fill="#fff" />
        <path d="M268 28h22M268 40h22M268 52h13" stroke="#b94305" strokeWidth="4" strokeLinecap="round" />
      </g>
    </>
  ),
  inventory: (
    <>
      <Box x={24} y={22} c="#f5b301" />
      <Box x={64} y={14} w={42} h={38} />
      <Box x={136} y={24} w={38} h={28} c="#d08f4e" />
      <g className="sc-drop">
        <Box x={190} y={10} w={46} h={42} c="#e2a767" />
      </g>
      <path d="M8 52h266v9H8z" fill="#7a3d1b" />
      <Box x={18} y={78} w={48} h={42} />
      <Box x={74} y={88} c="#d08f4e" h={32} />
      <Box x={130} y={74} w={52} h={46} c="#f5b301" />
      <Box x={204} y={86} w={42} h={34} />
      <path d="M14 8h8v112h-8zM260 8h8v112h-8z" fill="#5b2a12" />
    </>
  ),
  purchase: (
    <>
      <path d="M118 22h118v78H118z" fill="#1d5fa6" />
      <path d="M118 78h118v22H118z" fill="#123e6e" />
      <path d="M114 44H84L62 70v30h52z" fill="#123e6e" />
      <path d="M104 54H88L74 71h30z" fill="#d6e6f6" />
      <rect x="154" y="36" width="44" height="32" rx="4" fill="#f5b301" />
      <path
        d="M164 52l8 8 16-16"
        fill="none"
        stroke="#2a1608"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {[92, 204].map((x) => (
        <g key={x}>
          <circle cx={x} cy="102" r="17" fill="#140b05" />
          <circle cx={x} cy="102" r="7" fill="#fff" />
        </g>
      ))}
      <g className="sc-drop">
        <Box x={252} y={56} w={30} h={28} c="#f5b301" />
      </g>
      <Box x={246} y={86} w={42} h={34} />
      <Box x={8} y={92} w={32} h={28} c="#d08f4e" />
    </>
  ),
  accounting: (
    <>
      <path d="M30 8h92v112H30z" fill="#fff" />
      <path d="M94 8h28v112H94z" fill="#1d5fa6" opacity=".1" />
      <path d="M44 30h46M44 46h62M44 62h62M44 78h38" stroke="#1d5fa6" strokeWidth="5" strokeLinecap="round" />
      <circle cx="104" cy="96" r="15" fill="#0e8577" />
      <path
        d="M97 96l5 5 9-10"
        fill="none"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Coins x={146} n={3} />
      <Coins x={196} n={6} />
      <Coins x={246} n={9} />
    </>
  ),
  contacts: (
    <>
      <Person x={40} y={26} skin="#f3cba6" hair="#5b2a12" top="#c93a73" />
      <Person x={220} y={28} k={0.96} skin="#8a5433" hair="#140b05" top="#0e8577" />
      <Person x={276} y={36} k={0.88} skin="#f3cba6" hair="#f5b301" top="#b94305" />
      <Person x={98} y={18} k={1.08} skin="#b97a4f" hair="#140b05" top="#f5b301" />
      <Person x={160} y={10} k={1.16} skin="#e9b48a" hair="#2a1608" top="#1d5fa6" />
    </>
  ),
  products: (
    <>
      <path d="M22 50h54v44a14 14 0 0 1-14 14H36a14 14 0 0 1-14-14z" fill="#1d5fa6" />
      <path d="M58 50h18v44a14 14 0 0 1-14 14h-4z" fill="#123e6e" />
      <path d="M78 60h6a13 13 0 0 1 0 27h-8" fill="none" stroke="#1d5fa6" strokeWidth="7" />
      <path d="M118 74h60l-7 34h-46z" fill="#cf4b3c" />
      <path d="M158 74h20l-7 34h-15z" fill="#8f2d21" />
      <path
        d="M148 74V44m0 14c-20 0-22-24-22-24s22 2 22 24c0-22 24-26 24-26s0 26-24 26"
        fill="#0e8577"
        stroke="#0e8577"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path d="M204 72h84c0 24-16 36-42 36s-42-12-42-36z" fill="#c98a45" />
      <path d="M262 72h26c0 24-16 36-42 36 12-6 16-20 16-36z" fill="#9a642b" />
      <g className="sc-tag">
        <path d="M226 8h30l10 12-10 12h-30z" fill="#c93a73" />
        <circle cx="254" cy="20" r="3.5" fill="#fff" />
      </g>
      <path d="M0 108h300v12H0z" fill="#7a3d1b" />
    </>
  ),
  website: (
    <>
      <rect x="96" y="10" width="164" height="104" rx="10" fill="#0e3b36" />
      <rect x="102" y="26" width="152" height="82" rx="4" fill="#fff" />
      <circle cx="108" cy="18" r="3" fill="#f26b1d" />
      <circle cx="117" cy="18" r="3" fill="#f5b301" />
      <circle cx="126" cy="18" r="3" fill="#2f9e66" />
      <rect x="108" y="32" width="140" height="28" rx="4" fill="#0e8577" />
      <path d="M116 42h60M116 51h36" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <rect x="108" y="66" width="42" height="36" rx="4" fill="#d2eee9" />
      <rect x="157" y="66" width="42" height="36" rx="4" fill="#fff0c4" />
      <g className="sc-drop">
        <rect
          x="206"
          y="66"
          width="42"
          height="36"
          rx="4"
          fill="#fbe0ea"
          stroke="#c93a73"
          strokeWidth="2.5"
          strokeDasharray="5 4"
        />
      </g>
      <Person x={50} y={22} k={1.05} skin="#b97a4f" hair="#140b05" top="#0e8577" />
      <path d="M262 60l22-10M266 78h24M262 96l22 10" stroke="#f5b301" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  hr: (
    <>
      <g className="sc-come">
        <Person x={40} y={30} skin="#e9b48a" hair="#2a1608" top="#c93a73" />
        <Person x={92} y={24} k={1.05} skin="#b97a4f" hair="#140b05" top="#1d5fa6" />
        <Person x={146} y={32} k={0.92} skin="#f3cba6" hair="#b94305" top="#f5b301" />
      </g>
      <rect x="204" y="16" width="78" height="96" rx="10" fill="#c93a73" />
      <rect x="212" y="26" width="62" height="78" rx="6" fill="#fff" />
      <circle cx="243" cy="48" r="12" fill="#fbe0ea" />
      <circle cx="243" cy="45" r="6" fill="#c93a73" />
      <path d="M232 60a11 11 0 0 1 22 0" fill="#c93a73" />
      <path d="M224 76h38M224 88h26" stroke="#f0c2d2" strokeWidth="5" strokeLinecap="round" />
      <rect x="234" y="8" width="18" height="12" rx="4" fill="#8f2450" />
    </>
  ),
  projects: (
    <>
      <rect x="90" y="12" width="196" height="100" rx="10" fill="#0e3b36" />
      {[100, 164, 228].map((x, i) => (
        <g key={x}>
          <rect x={x} y="22" width="52" height="80" rx="6" fill="#e0f3f0" />
          <rect x={x + 6} y="30" width="40" height="5" rx="2.5" fill={['#1d5fa6', '#d99a00', '#2f9e66'][i]} />
        </g>
      ))}
      <rect x="106" y="42" width="40" height="18" rx="4" fill="#fff" />
      <rect x="106" y="64" width="40" height="18" rx="4" fill="#fff" />
      <g className="sc-drop">
        <rect x="170" y="42" width="40" height="18" rx="4" fill="#fff0c4" stroke="#d99a00" strokeWidth="2" />
      </g>
      <rect x="234" y="42" width="40" height="18" rx="4" fill="#fff" />
      <path
        d="M244 51l5 5 10-10"
        stroke="#2f9e66"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Person x={40} y={24} k={1.05} skin="#e9b48a" hair="#2a1608" top="#0e8577" />
    </>
  ),
  helpdesk: (
    <>
      <Person x={46} y={26} k={1.05} skin="#b97a4f" hair="#140b05" top="#1d5fa6" />
      <path d="M30 40a24 24 0 0 1 48 0" stroke="#2a1608" strokeWidth="5" fill="none" />
      <rect x="24" y="38" width="9" height="16" rx="4" fill="#2a1608" />
      <g className="sc-tag">
        <path
          d="M120 22h92a12 12 0 0 1 12 12v30a12 12 0 0 1-12 12h-62l-18 16V76h-12a12 12 0 0 1-12-12V34a12 12 0 0 1 12-12z"
          fill="#1d5fa6"
        />
        <path d="M128 40h74M128 54h50" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      </g>
      <circle cx="252" cy="78" r="26" fill="#2f9e66" />
      <path
        d="M240 78l8 8 16-16"
        stroke="#fff"
        strokeWidth="6"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M0 108h300v12H0z" fill="#dceafa" />
    </>
  ),
  manufacturing: (
    <>
      <path d="M110 108V56l40 22V56l40 22V56l40 22v30z" fill="#c2410c" />
      <rect x="236" y="30" width="16" height="78" fill="#7c2d12" />
      <g className="sc-drop">
        <circle cx="244" cy="20" r="8" fill="#fde2cf" />
        <circle cx="256" cy="10" r="6" fill="#fde2cf" />
      </g>
      <rect x="124" y="86" width="16" height="14" rx="2" fill="#ffe2d0" />
      <rect x="164" y="86" width="16" height="14" rx="2" fill="#ffe2d0" />
      <rect x="204" y="86" width="16" height="14" rx="2" fill="#ffe2d0" />
      <g className="sc-tag">
        <rect x="262" y="84" width="26" height="22" rx="3" fill="#d99a00" />
        <path d="M262 92h26" stroke="#8a5a00" strokeWidth="3" />
      </g>
      <Person x={50} y={26} k={1.05} skin="#c98d5e" hair="#1c0f06" top="#c2410c" />
      <path d="M0 108h300v12H0z" fill="#ffe2d0" />
    </>
  ),
  pos: (
    <>
      <rect x="120" y="58" width="150" height="50" rx="8" fill="#8a5a00" />
      <rect x="150" y="22" width="70" height="44" rx="6" fill="#1f2937" />
      <rect x="157" y="29" width="56" height="22" rx="3" fill="#fde68a" />
      <path d="M165 40h40" stroke="#8a5a00" strokeWidth="4" strokeLinecap="round" />
      <g className="sc-tag">
        <path d="M232 30h26v38l-5-4-4 4-4-4-4 4-4-4-5 4z" fill="#fff" stroke="#d99a00" strokeWidth="2" />
        <path d="M238 40h14M238 48h10" stroke="#d99a00" strokeWidth="3" strokeLinecap="round" />
      </g>
      <circle cx="140" cy="80" r="9" fill="#d99a00" />
      <circle cx="140" cy="80" r="4" fill="#fde68a" />
      <Person x={48} y={26} k={1.05} skin="#e9b48a" hair="#3b1d0a" top="#d99a00" />
      <path d="M0 108h300v12H0z" fill="#fff0c4" />
    </>
  ),
};

export const Scene = ({ app }: { app: ModuleKey }) => (
  <svg className="sc-scene" viewBox="0 0 300 120" aria-hidden>
    {SCENES[app]}
  </svg>
);
