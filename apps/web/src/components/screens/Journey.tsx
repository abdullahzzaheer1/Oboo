import { Ban, Check } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { Road, Stop } from './steps';

export type Rider = 'van' | 'truck' | 'scooter' | 'coin';

const Wheels = ({ a, b }: { a: number; b: number }) => (
  <>
    {[a, b].map((x) => (
      <g key={x}>
        <circle cx={x} cy="35" r="6.5" fill="#140b05" />
        <circle cx={x} cy="35" r="2.6" fill="#fff" />
      </g>
    ))}
  </>
);

/** Who travels along the road: your van for a sale, the vendor's truck for a purchase, the customer's scooter for a deal. */
const RIDERS: Record<Rider, ReactNode> = {
  van: (
    <>
      <path d="M0 12a4 4 0 0 1 4-4h34v27H0z" fill="#f26a1b" />
      <path d="M0 27h38v8H0z" fill="#b94305" />
      <path d="M38 14h12l9 10v11H38z" fill="#b94305" />
      <path d="M42 18h7l5 6H42z" fill="#d6e6f6" />
      <path d="M8 18h20" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      <Wheels a={13} b={46} />
    </>
  ),
  truck: (
    <>
      <path d="M22 4h38v31H22z" fill="#1d5fa6" />
      <path d="M22 26h38v9H22z" fill="#123e6e" />
      <path d="M21 14H10L1 24v11h20z" fill="#123e6e" />
      <path d="M17 18h-6l-5 6h11z" fill="#d6e6f6" />
      <rect x="34" y="10" width="14" height="13" rx="2" fill="#f5b301" />
      <Wheels a={13} b={48} />
    </>
  ),
  scooter: (
    <>
      <path
        d="M8 35c0-9 5-12 13-12h14l8-12h6"
        fill="none"
        stroke="#c93a73"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M43 13l7 21" stroke="#8f2450" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M6 24h18v-4H8z" fill="#2a1608" />
      <path
        d="M14 20c-1-9 2-14 8-14s8 5 9 10l7 1"
        fill="none"
        stroke="#1d5fa6"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17 19l10 3 2 10"
        fill="none"
        stroke="#2a1608"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="-4" r="7.5" fill="#f5b301" />
      <path d="M24 -4h8a8 8 0 0 1-7 5z" fill="#e9b48a" />
      <Wheels a={11} b={50} />
    </>
  ),
  coin: (
    <>
      <circle cx="30" cy="20" r="21" fill="#b98200" />
      <circle cx="28" cy="20" r="20" fill="#f5b301" />
      <circle cx="28" cy="20" r="14.5" fill="none" stroke="#b98200" strokeWidth="2.5" />
      <path
        d="M33 14c-2-3-10-3-10 2 0 6 11 3 11 8.5 0 5-9 5-11.5 1M28 9v22"
        fill="none"
        stroke="#7a5200"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
};

const PAPER = ['#f26a1b', '#f5b301', '#c93a73', '#0e8577', '#1d5fa6'];
const Confetti = () => (
  <span className="sc-party" aria-hidden>
    {Array.from({ length: 14 }, (_, n) => (
      <i
        key={n}
        style={
          {
            '--turn': `${n * 26}deg`,
            '--far': `${46 + (n % 3) * 16}px`,
            background: PAPER[n % PAPER.length],
          } as CSSProperties
        }
      />
    ))}
  </span>
);

/**
 * The steps of a record as stops along a road. When half of an invoice is paid, the rider stands half way to
 * the next stop.
 */
export function Journey({
  road: { stops, at, part, stopped },
  rider,
  onPick,
  label,
}: {
  road: Road;
  rider: Rider;
  onPick?: (key: string) => void;
  label: string;
}) {
  const place = ((at + part + 0.5) / stops.length) * 100;
  const inside = (stop: Stop, i: number) => (
    <>
      <span className="sc-label">{stop.label}</span>
      <span className="sc-when">{stop.when}</span>
      <span
        className="sc-sign"
        style={{ '--c': stop.color, '--on': stop.ink ? '#2a1608' : '#fff' } as CSSProperties}
      >
        <stop.icon className="size-5" aria-hidden />
        {i === at && i === stops.length - 1 && !stopped && <Confetti />}
        {stop.done && i !== at && <Check className="sc-tick" strokeWidth={4} aria-hidden />}
      </span>
    </>
  );
  return (
    <div
      className="sc-journey"
      style={{ '--n': stops.length, '--at': place } as CSSProperties}
      data-stopped={stopped ? '' : undefined}
    >
      <p className="sc-now">
        Step {at + 1} of {stops.length}: <b>{stopped ?? stops[at]?.label}</b>
      </p>
      <ol className="sc-stops" aria-label={label}>
        {stops.map((stop, i) => (
          <li
            key={stop.key}
            data-done={stop.done ? '' : undefined}
            aria-current={i === at ? 'step' : undefined}
          >
            {onPick ? (
              <button type="button" onClick={() => onPick(stop.key)} title={`Move to ${stop.label}`}>
                {inside(stop, i)}
              </button>
            ) : (
              <div>{inside(stop, i)}</div>
            )}
            <span className="sr-only">{stop.done ? 'done' : 'not yet'}</span>
          </li>
        ))}
      </ol>
      <div className="sc-road" aria-hidden>
        <span className="sc-done" />
        <div className="sc-track">
          {stopped ? (
            <span className="sc-barrier">
              <Ban className="size-4" strokeWidth={3} />
              {stopped}
            </span>
          ) : (
            <svg className="sc-rider" viewBox="0 -14 62 56">
              {RIDERS[rider]}
            </svg>
          )}
        </div>
      </div>
    </div>
  );
}

/** The same steps as small blocks, for a row in a list. */
export function MiniSteps({ road: { stops, at, part, stopped } }: { road: Road }) {
  return (
    <span className="sc-mini" data-stopped={stopped ? '' : undefined}>
      <b>
        {stopped ?? stops[at]?.label}
        {part > 0 && ', part paid'}
      </b>
      <span aria-hidden>
        {stops.map((s) => (
          <i key={s.key} style={s.done && !stopped ? { background: s.color } : undefined} />
        ))}
      </span>
    </span>
  );
}
