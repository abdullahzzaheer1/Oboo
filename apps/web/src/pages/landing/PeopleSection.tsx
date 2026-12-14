import type { ModuleKey } from '@oboo/shared';
import { useLayoutEffect, useRef, useState } from 'react';
import { AppIcon } from '../../components/AppIcon';
import { Swipe, type BrushColor } from './Brush';
import { usePlayback } from './motion/hooks';
import { PlayButton } from './PlayButton';

/** Made-up shopkeepers. Each has a portrait and a picture of their work in art/trades. */
const TRADES: { key: string; name: string; app: ModuleKey; color: BrushColor }[] = [
  { key: 'baker', name: 'baker', app: 'inventory', color: 'peach' },
  { key: 'tailor', name: 'tailor', app: 'sales', color: 'rose' },
  { key: 'mechanic', name: 'mechanic', app: 'purchase', color: 'yellow' },
  { key: 'florist', name: 'florist', app: 'products', color: 'mint' },
  { key: 'bookseller', name: 'bookseller', app: 'contacts', color: 'sky' },
  { key: 'barista', name: 'café owner', app: 'accounting', color: 'peach' },
  { key: 'pharmacist', name: 'pharmacist', app: 'inventory', color: 'mint' },
  { key: 'carpenter', name: 'carpenter', app: 'purchase', color: 'peach' },
  { key: 'potter', name: 'potter', app: 'sales', color: 'yellow' },
  { key: 'grocer', name: 'grocer', app: 'products', color: 'mint' },
  { key: 'jeweller', name: 'jeweller', app: 'accounting', color: 'rose' },
  { key: 'electrician', name: 'electrician', app: 'crm', color: 'sky' },
];
const ART = import.meta.glob<string>('./art/trades/*.svg', { eager: true, import: 'default' });

const PER_ROW = TRADES.length / 2;
const ROWS = [TRADES.slice(0, PER_ROW), TRADES.slice(PER_ROW)];
/** Each row is drawn three times, so it has no end on either side of the screen. */
const COPIES = [0, 1, 2];
/** Seconds for a row to move on by one shop. */
const PACE = 5;
const LOOP = PACE * PER_ROW;

/** Which shop of a row is in the middle of the screen. The rows move in opposite directions, half a shop apart. */
const middleOf = (row: number, time: number) =>
  row === 0 ? (time / PACE) % PER_ROW : PER_ROW - ((time / PACE + 0.5) % PER_ROW);

/** The shop nearest to the middle, as an index in TRADES. The rows take turns. */
const shopAt = (time: number) => {
  const row = Math.round((time / PACE) * 2) % 2;
  return row * PER_ROW + (Math.round(middleOf(row, time)) % PER_ROW);
};

/** One block of the logo (brand/oboo-mark.svg), for the corner that has no picture. */
const BLOCK = 'M0 24A24 24 0 0 1 24 0H40V21H27A6 6 0 0 0 21 27V40H0Z';

/** Four tiles that form the Oboo logo: the person, their work, an app they would use and a plain block. */
function Shop({ trade, turn, active }: { trade: (typeof TRADES)[number]; turn: number; active: boolean }) {
  const tiles = [
    <img key="person" src={ART[`./art/trades/${trade.key}.svg`]} alt="" />,
    <img key="work" src={ART[`./art/trades/${trade.key}-work.svg`]} alt="" />,
    <svg key="block" viewBox="0 0 40 40">
      <path d={BLOCK} fill={`var(--lp-${trade.color})`} />
    </svg>,
    <AppIcon key="app" moduleKey={trade.app} />,
  ];
  // Start from another corner each time, so the people don't stand in a straight line.
  const placed = tiles.map((_, i) => tiles[(i + turn) % tiles.length]);
  return (
    <div className="lp-shop" data-active={active ? '' : undefined}>
      {placed.map((tile, i) => (
        <div key={i} className="lp-tile">
          {tile}
        </div>
      ))}
    </div>
  );
}

/** Two rows of shopkeepers pass by, and the headline names the one in the middle. */
export function PeopleSection() {
  const time = useRef(0);
  const rows = useRef<HTMLDivElement[]>([]);
  const [shown, setShown] = useState(0);

  const draw = () => {
    rows.current.forEach((row, i) => {
      const place = PER_ROW + middleOf(i, time.current);
      row.style.transform = `translateX(calc(var(--step) * ${(-place).toFixed(4)}))`;
    });
    setShown(shopAt(time.current));
  };
  const { ref, playing, toggle } = usePlayback<HTMLElement>((seconds) => {
    time.current = (time.current + seconds) % LOOP;
    draw();
  });
  useLayoutEffect(draw, []);

  const row = (index: number) => (
    <div className="lp-street" aria-hidden>
      <div
        ref={(el) => {
          if (el) rows.current[index] = el;
        }}
      >
        {COPIES.flatMap((copy) =>
          ROWS[index]!.map((trade, i) => (
            <Shop
              key={`${copy} ${trade.key}`}
              trade={trade}
              turn={(i * 3 + index) % 4}
              active={TRADES[shown] === trade}
            />
          )),
        )}
      </div>
    </div>
  );

  const { name, color } = TRADES[shown]!;
  return (
    <section ref={ref} className="lp-people" id="people">
      {row(0)}
      <div className="lp-wrap">
        <h2>
          <span className="sr-only">Made for people who have better things to do than paperwork</span>
          <span aria-hidden>
            Made for{' '}
            <span key={name} className="lp-redraw">
              <Swipe color={color}>the {name}</Swipe>
            </span>
          </span>
        </h2>
        <p className="lp-sub" aria-hidden>
          who has better things to do than paperwork
        </p>
        {/* Keep this line until the portraits are of real customers who have agreed to be shown. */}
        <p className="lp-small">
          We drew these people. Oboo is new, so the first real face here could be yours.
        </p>
      </div>
      {row(1)}
      <PlayButton playing={playing} onClick={toggle} />
    </section>
  );
}
