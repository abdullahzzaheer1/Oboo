import { MODULE_MAP, type ModuleKey } from '@oboo/shared';
import type { CSSProperties, ReactNode } from 'react';
import { AppIcon } from '../../components/AppIcon';
import { APP_LOOK, art } from './look';

const PER_FLOOR = 3;
const CONFETTI = ['yellow', 'pink', 'teal', 'orange', 'blue', 'white'];

const Person = ({ app }: { app: ModuleKey }) => {
  const { person } = APP_LOOK[app];
  return <img src={art(person)} alt="" data-round={person === 'sana' || undefined} />;
};

/** The blind rolls up when an app moves in. It stays half closed for an app that isn't built yet. */
function Window({ app, delay }: { app?: ModuleKey; delay: number }) {
  return (
    <div
      className="st-window"
      data-soon={(app && MODULE_MAP[app].status === 'planned') || undefined}
      style={{ '--i': delay } as CSSProperties}
    >
      <div className="st-glass">
        {app && <Person app={app} />}
        <i className={app ? 'st-blind st-up' : 'st-blind'} />
      </div>
      {app && (
        <p>
          <AppIcon moduleKey={app} size="sm" />
          <span>{MODULE_MAP[app].name}</span>
        </p>
      )}
    </div>
  );
}

/** The window of the app that was added last, for the bar at the bottom of a phone. */
export const NewestWindow = ({ app }: { app: ModuleKey }) => (
  <div className="st-newest" style={{ '--i': 0 } as CSSProperties} aria-hidden>
    <Person app={app} />
    <i className="st-blind st-up" />
  </div>
);

const Cloud = ({ className }: { className: string }) => (
  <svg viewBox="0 0 62 32" className={`st-cloud ${className}`}>
    <path d="M14 30a12 12 0 0 1 2-24 17 17 0 0 1 31-2 13 13 0 0 1 13 26z" fill="#fff" />
  </svg>
);

const Van = () => (
  <svg className="st-van" viewBox="0 0 60 42">
    <path d="M0 12a4 4 0 0 1 4-4h34v26H0z" fill="#f26a1b" />
    <path d="M38 14h12l9 10v10H38z" fill="#fa8640" />
    <path d="M42 18h7l5 6H42z" fill="#d6e6f6" />
    <path d="M9 21h18" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    <g fill="#57504b" stroke="#fff" strokeWidth="2.5">
      <circle cx="13" cy="35" r="5" />
      <circle cx="46" cy="35" r="5" />
    </g>
  </svg>
);

/**
 * The visitor's own shop on a street: one window and one person for every app they choose. It only repeats
 * what the page says in words, so it is hidden from screen readers. `children` is the bar on the road.
 */
export function Street({
  apps,
  inside = apps.length,
  sign,
  trip = 0,
  mood,
  children,
}: {
  apps: ModuleKey[];
  /** How many of the apps have moved in. The windows of the others stay shut. */
  inside?: number;
  sign: string;
  /** The van drives up again when this changes. */
  trip?: number;
  mood?: 'painting' | 'open' | 'evening';
  children?: ReactNode;
}) {
  const floors: (ModuleKey | undefined)[][] = [];
  for (let i = 0; i < apps.length; i += PER_FLOOR)
    floors.push(Array.from({ length: PER_FLOOR }, (_, n) => (i + n < inside ? apps[i + n] : undefined)));
  const signSize = sign.length > 22 ? 4.6 : sign.length > 15 ? 6.2 : 8;
  return (
    <div className="st-street" data-mood={mood}>
      <div className="st-sky" aria-hidden>
        <svg viewBox="0 0 120 120" className="st-sun">
          <circle cx="60" cy="60" r="58" opacity=".25" />
          <circle cx="60" cy="60" r="37" />
        </svg>
        <Cloud className="st-cloud-a" />
        <Cloud className="st-cloud-b" />
        <svg viewBox="0 0 600 200" preserveAspectRatio="none" className="st-far">
          <path d="M0 200V96h62V60h74v44h60V30h84v66h52V74h66v48h58V44h76v64h68v92z" />
        </svg>
        <div
          className="st-building"
          data-many={floors.length > 3 || undefined}
          style={{ '--floors': floors.length } as CSSProperties}
        >
          <svg viewBox="0 0 340 40" className="st-roof">
            <path d="M42 40V12h30v28zM50 12V4h14v8z" fill="#742c08" />
            <path d="M262 40V6" stroke="#2a1608" strokeWidth="4" />
            <path className="st-flag" d="M264 6h40l-9 9 9 9h-40z" fill="#c93a73" />
            <path d="M4 40a6 6 0 0 1 6-8h320a6 6 0 0 1 6 8z" fill="#b94305" />
          </svg>
          <div className="st-floors">
            {floors.map((floor, f) => (
              <div className="st-floor" key={f}>
                {floor.map((app, i) => (
                  <Window
                    key={app ?? `empty-${i}`}
                    app={app}
                    // While the apps move in one by one, each window opens at once.
                    delay={mood === 'painting' ? 0 : f * PER_FLOOR + i}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="st-ground">
            <div className="st-sign">
              <div style={{ fontSize: `min(${signSize}cqw, 34px)` }}>
                <span>{sign}</span>
                {mood === 'painting' && (
                  <svg viewBox="0 0 30 60" className="st-brush">
                    <path d="M11 4a4 4 0 0 1 8 0v26h-8z" fill="#ffd257" />
                    <path d="M7 28h16v10H7z" fill="#2a1608" />
                    <path d="M7 38h16c0 9-6 11-8 20-2-9-8-11-8-20z" fill="#fff" />
                  </svg>
                )}
              </div>
            </div>
            <div className="st-awning" />
            <div className="st-front">
              <div className="st-display">
                {['grocer', 'potter', 'barista'].map((trade) => (
                  <img key={trade} src={art(`trades/${trade}-work`)} alt="" />
                ))}
              </div>
              <div className="st-door">
                <img src={art('sana')} alt="" />
                <i />
              </div>
            </div>
          </div>
        </div>
        <svg viewBox="0 0 60 110" className="st-tree">
          <path d="M30 110V60" stroke="#742c08" strokeWidth="7" strokeLinecap="round" />
          <circle cx="30" cy="36" r="28" fill="#0e8577" />
          <circle cx="20" cy="28" r="9" fill="#7fd1c3" opacity=".5" />
        </svg>
      </div>
      <div className="st-road">
        <div className="st-lane" aria-hidden>
          <Van key={trip} />
        </div>
        {children}
      </div>
      {mood === 'open' && (
        <div className="st-confetti" aria-hidden>
          {/* Scattered by multiplying, so it looks random but is the same on every render. */}
          {Array.from({ length: 34 }, (_, i) => (
            <i
              key={i}
              style={
                {
                  '--x': `${(i * 37) % 100}%`,
                  '--y': `${(i * 29) % 70}%`,
                  '--d': `${((i * 53) % 40) / 10}s`,
                  '--r': `${(i * 71) % 180}deg`,
                  background: `var(--lp-${CONFETTI[i % CONFETTI.length]})`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
