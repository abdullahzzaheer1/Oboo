/** A small street of shops. The sky, the sun and the lights follow the time of day. */
function Shop({
  x,
  w,
  h,
  wall,
  stripe,
  sign,
}: {
  x: number;
  w: number;
  h: number;
  wall: string;
  stripe: string;
  sign: 'mug' | 'bread' | 'plant';
}) {
  const y = 150 - h;
  const n = 6;
  const s = w / n;
  const c = w / 2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M6 8a8 8 0 0 1 8-8h${w - 28}a8 8 0 0 1 8 8v${h - 8}H6z`} fill={wall} />
      <path
        d={`M${w * 0.66} 0h${w * 0.34 - 14}a8 8 0 0 1 8 8v${h - 8}H${w * 0.66}z`}
        fill="#2a1608"
        opacity=".1"
      />
      <circle cx={c} cy="21" r="13" fill="#fff" />
      {sign === 'mug' && (
        <path
          d={`M${c - 7} 15h9v8a3 3 0 0 1-3 3h-3a3 3 0 0 1-3-3zM${c + 2} 17h2a2.5 2.5 0 0 1 0 5h-2`}
          fill="none"
          stroke="#b94305"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
      )}
      {sign === 'bread' && <path d={`M${c - 8} 26v-5c-2-6 18-6 16 0v5z`} fill="#c98a45" />}
      {sign === 'plant' && (
        <path
          d={`M${c} 29v-8m0 2c-7 0-7-8-7-8s7 0 7 8c0-7 7-7 7-7s0 8-7 8`}
          fill="#0e8577"
          stroke="#0e8577"
          strokeWidth="2"
        />
      )}
      <rect className="hm-window" x="16" y="62" width={w * 0.4} height={h - 78} rx="4" />
      <rect x={w * 0.62} y="62" width={w * 0.24} height={h - 62} rx="3" fill="#5b2a12" />
      <circle cx={w * 0.62 + 6} cy={62 + (h - 62) / 2} r="2.2" fill="#f5b301" />
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={`M${i * s} 42h${s}v13a${s / 2} 7 0 0 1-${s} 0z`} fill={i % 2 ? '#fff' : stripe} />
      ))}
    </g>
  );
}

const Cloud = ({ x, y, k }: { x: number; y: number; k: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path className="hm-cloud" d="M14 30a12 12 0 0 1 2-24 17 17 0 0 1 31-2 13 13 0 0 1 13 26z" fill="#fff" />
  </g>
);

export function Street() {
  return (
    <svg className="hm-street" viewBox="0 0 620 176" preserveAspectRatio="xMaxYMax meet" aria-hidden>
      <g className="hm-sun">
        <circle cx="76" cy="60" r="40" opacity=".25" />
        <circle cx="76" cy="60" r="25" />
      </g>
      <g className="hm-moon">
        <path d="M92 26a27 27 0 1 0 14 40 23 23 0 0 1-14-40z" fill="#ffe9a8" />
        <path
          d="M150 26v.1M196 60v.1M30 22v.1M240 18v.1M302 12v.1M420 10v.1M560 22v.1"
          stroke="#fff"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
      <Cloud x={150} y={14} k={0.9} />
      <Cloud x={470} y={2} k={0.62} />
      <path
        className="hm-far"
        d="M-120 150V136h44V122h40V108h70V92h46v30h30V84h52v40h36V98h40v52zM430 150V70h40v24h34V58h46v40h70v52z"
      />
      <Shop x={150} w={134} h={112} wall="#f0a5c0" stripe="#c93a73" sign="bread" />
      <Shop x={292} w={150} h={128} wall="#ffcba8" stripe="#b94305" sign="mug" />
      <Shop x={450} w={132} h={108} wall="#7fd1c3" stripe="#0e8577" sign="plant" />
      <g fill="#b98148">
        <rect x="584" y="132" width="22" height="18" rx="2" />
        <rect x="588" y="118" width="17" height="14" rx="2" fill="#d9a066" />
      </g>
      <path d="M-900 150H620v26H-900z" fill="#2a1608" />
      <path d="M-890 163H610" stroke="#8a6a55" strokeWidth="3" strokeDasharray="16 14" />
      <g className="hm-van">
        <path d="M0 12a4 4 0 0 1 4-4h34v26H0z" fill="#f26a1b" />
        <path d="M38 14h12l9 10v10H38z" fill="#b94305" />
        <path d="M42 18h7l5 6H42z" fill="#d6e6f6" />
        <path d="M9 21h18" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        <g fill="#140b05">
          <circle cx="13" cy="35" r="6" />
          <circle cx="46" cy="35" r="6" />
        </g>
        <g fill="#fff">
          <circle cx="13" cy="35" r="2.5" />
          <circle cx="46" cy="35" r="2.5" />
        </g>
      </g>
    </svg>
  );
}
