import { BRAND, MODULE_MAP, type ModuleKey } from '@oboo/shared';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { AppIcon } from '../../components/AppIcon';
import { Circled, Ticks, Underline } from './Brush';
import { useOnScreen } from './motion/hooks';

/** Every app, in the order of the grid, with what people use today instead. The drawings are in art/before. */
const BEFORE: Record<ModuleKey, string> = {
  crm: 'Sticky notes',
  sales: 'Typed quotes',
  inventory: 'A spreadsheet',
  accounting: 'Box of receipts',
  contacts: 'Address book',
  products: 'Price list',
  purchase: 'Phone calls',
  projects: 'Whiteboard',
  website: 'Paper flyer',
  pos: 'Cash tin',
  helpdesk: 'Full inbox',
  hr: 'Filing cabinet',
  manufacturing: 'Clipboard',
};
const APPS = Object.keys(BEFORE) as ModuleKey[];
const isReady = (key: ModuleKey) => MODULE_MAP[key].status === 'available';
export const READY = APPS.filter(isReady);
export const COMING = APPS.filter((key) => !isReady(key));

const BEFORE_ART = import.meta.glob<string>('./art/before/*.svg', { eager: true, import: 'default' });

/** The colour of the thread as it leaves each app. */
const THREAD: Record<ModuleKey, string> = {
  crm: '#c93a73',
  sales: '#b94305',
  inventory: '#0e8577',
  accounting: '#1d5fa6',
  contacts: '#1d5fa6',
  products: '#f5b301',
  purchase: '#f26a1b',
  projects: '#0e8577',
  website: '#0e8577',
  pos: '#f5b301',
  helpdesk: '#1d5fa6',
  hr: '#c93a73',
  manufacturing: '#f26a1b',
};

/** How untidily each old tool lies on the table: degrees, then pixels sideways and down. */
const UNTIDY = [
  [-7, -6, 5],
  [5, 5, -7],
  [-4, 8, 4],
  [8, -4, 8],
  [6, 7, -6],
  [-8, -8, 7],
  [4, 5, -5],
  [-6, -7, 6],
  [7, 4, -8],
  [-5, 8, -4],
  [8, -6, 7],
  [-4, 6, -6],
  [6, -5, 5],
] as const;

interface Segment {
  key: ModuleKey;
  curve: string;
}

/** Joins the icons with one thread: along the first row, back along the next, and so on. */
function threadThrough(list: HTMLElement): Segment[] {
  const rows = new Map<number, { key: ModuleKey; x: number; y: number; size: number }[]>();
  (Array.from(list.children) as HTMLElement[]).forEach((item, i) => {
    const icon = item.firstElementChild as HTMLElement;
    const row = rows.get(item.offsetTop) ?? [];
    row.push({
      key: APPS[i]!,
      x: item.offsetLeft + item.offsetWidth / 2,
      y: item.offsetTop + icon.offsetHeight / 2,
      size: icon.offsetWidth,
    });
    rows.set(item.offsetTop, row);
  });
  const points = [...rows.values()].flatMap((row, i) => {
    const backwards = i % 2 === 1;
    return (backwards ? row.reverse() : row).map((point) => ({ ...point, side: backwards ? -1 : 1 }));
  });
  return points.slice(1).map((to, i) => {
    const from = points[i]!;
    const bend = from.side * from.size * 0.95;
    const sag = from.size * 0.34;
    const middle = (from.x + to.x) / 2;
    const curve =
      from.side === to.side
        ? `C${middle} ${from.y - sag} ${middle} ${to.y + sag} ${to.x} ${to.y}`
        : `C${from.x + bend} ${from.y} ${to.x + bend} ${to.y} ${to.x} ${to.y}`;
    return { key: from.key, curve: `M${from.x} ${from.y}${curve}` };
  });
}

function AppList({ title, apps }: { title: string; apps: ModuleKey[] }) {
  return (
    <>
      <h3>{title}</h3>
      <ul>
        {apps.map((key) => (
          <li key={key}>
            <AppIcon moduleKey={key} size="lg" />
            <span>
              <b>{MODULE_MAP[key].name}</b>
              {MODULE_MAP[key].tagline}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** All the apps on one thread. The switch swaps them for the separate paper tools they replace. */
export function AppsSection({
  listOpen,
  onListOpen,
}: {
  listOpen: boolean;
  onListOpen: (open: boolean) => void;
}) {
  const [without, setWithout] = useState(false);
  const [segments, setSegments] = useState<Segment[]>([]);
  const grid = useRef<HTMLUListElement>(null);
  const { ref: net, onScreen } = useOnScreen<HTMLDivElement>();

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => setSegments(threadThrough(grid.current!)));
    observer.observe(grid.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="lp-section lp-apps" id="apps" data-without={without ? '' : undefined}>
      <div className="lp-wrap">
        <h2 data-draw>
          <span className="lp-with">
            An app for{' '}
            <span className="lp-together">
              <Circled color="teal">each job</Circled>,
            </span>{' '}
            all on <Underline color="orange">one thread</Underline>
          </span>
          <span className="lp-without">
            The same jobs, with <Underline color="red">nothing</Underline> joined up
          </span>
        </h2>
        <p className="lp-lead" aria-live="polite">
          {without
            ? 'A customer’s new phone number is in one of these. Someone has to remember which.'
            : `Correct a phone number once, and every app has it. ${
                COMING.length
                  ? `${READY.length} apps are ready today and ${COMING.length} are coming.`
                  : `All ${READY.length} apps are ready today.`
              }`}
        </p>
        <div className="lp-try" data-draw>
          <Ticks />
          <button
            type="button"
            className="lp-switch"
            role="switch"
            aria-checked={without}
            onClick={() => setWithout(!without)}
          >
            <i />
            Imagine without {BRAND.name}
          </button>
          <svg className="lp-doodle lp-arrow" viewBox="0 0 48 40" aria-hidden>
            <path pathLength="1" d="M44 8C28 4 14 12 7 28M4 12l2 18 17-7" />
          </svg>
          <span className="lp-note" aria-hidden>
            flip it!
          </span>
        </div>
        <div ref={net} className="lp-net" data-off-screen={onScreen ? undefined : ''}>
          <svg aria-hidden>
            {segments.map(({ key, curve }, i) => (
              <path
                key={key}
                className="lp-thread"
                pathLength="1"
                style={{ '--i': i } as CSSProperties}
                stroke={THREAD[key]}
                d={curve}
              />
            ))}
            <path className="lp-flow" d={segments.map(({ curve }) => curve).join('')} />
          </svg>
          <ul ref={grid} className="lp-grid">
            {APPS.map((key, i) => {
              const [turn, x, y] = UNTIDY[i % UNTIDY.length]!;
              const untidy = { '--i': i, '--turn': `${turn}deg`, '--x': `${x}px`, '--y': `${y}px` };
              return (
                <li key={key} style={untidy as CSSProperties}>
                  <div className="lp-flip">
                    <AppIcon moduleKey={key} />
                    <img src={BEFORE_ART[`./art/before/${key}.svg`]} alt="" />
                  </div>
                  <div className="lp-name">
                    <span className="lp-now" aria-hidden={without}>
                      {MODULE_MAP[key].name}
                      {!isReady(key) && <em>Coming</em>}
                    </span>
                    <span className="lp-was" aria-hidden={!without}>
                      {BEFORE[key]}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <button
          type="button"
          className="lp-btn lp-more"
          aria-expanded={listOpen}
          aria-controls="all-apps"
          onClick={() => onListOpen(!listOpen)}
        >
          {listOpen ? 'Hide the list' : 'View all apps'}
        </button>
        <div className="lp-all" id="all-apps" data-open={listOpen ? '' : undefined}>
          <div>
            <AppList title="Ready now" apps={READY} />
            {COMING.length > 0 && <AppList title="Coming" apps={COMING} />}
          </div>
        </div>
      </div>
    </section>
  );
}
