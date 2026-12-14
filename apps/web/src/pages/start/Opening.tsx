import { MODULE_MAP, type ModuleKey } from '@oboo/shared';
import { ArrowRight } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { AppIcon } from '../../components/AppIcon';
import { Swipe } from '../landing/Brush';
import { APP_TINT } from '../../lib/apps';

const isReady = (app: ModuleKey) => MODULE_MAP[app].status === 'available';

/** A few seconds between the form and "is open": the sign is painted, then each app takes its window. */
export function MovingIn({
  company,
  apps,
  inside,
  onSkip,
}: {
  company: string;
  apps: ModuleKey[];
  /** How many have moved in. 0 while the sign is painted. */
  inside: number;
  onSkip: () => void;
}) {
  const app = inside > 0 ? apps[inside - 1] : undefined;
  return (
    <div className="st-moving" style={{ '--tint': app && APP_TINT[app] } as CSSProperties}>
      <p role="status" className="sr-only">
        Getting {company} ready
      </p>
      {/* A new key for each app, so its name is written again. */}
      <div key={app ?? 'sign'} className="st-mover icon-motion" data-app={app} aria-hidden>
        {app ? (
          <>
            <AppIcon moduleKey={app} size="lg" />
            <p className="st-big">
              <span>{MODULE_MAP[app].name}</span>
            </p>
            <p className="st-lead">{isReady(app) ? 'is moving in' : 'comes next. We keep its window.'}</p>
          </>
        ) : (
          <>
            <svg viewBox="0 0 120 120">
              <path d="M76 8a6 6 0 0 1 11 5L66 58l-11-5z" fill="#742c08" />
              <path d="M55 51l13 6-6 13-13-6z" fill="#2a1608" />
              <path d="M24 50h72v50a10 10 0 0 1-10 10H34a10 10 0 0 1-10-10z" fill="#b94305" />
              <path d="M24 66h72v22H24z" fill="#fff" />
              <path
                d="M38 77q6-7 12 0t12 0 12 0 8 0"
                fill="none"
                stroke="#c93a73"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <ellipse cx="60" cy="50" rx="40" ry="10" fill="#f5b301" />
              <path d="M30 52h14v20a7 7 0 0 1-14 0z" fill="#f5b301" />
            </svg>
            <p className="st-big">
              <span>Painting your sign</span>
            </p>
            <p className="st-lead">{company}</p>
          </>
        )}
      </div>
      <ul aria-hidden>
        {apps.map((key, i) => (
          <li key={key} data-in={i < inside || undefined}>
            <AppIcon moduleKey={key} />
          </li>
        ))}
      </ul>
      <button type="button" className="st-link" onClick={onSkip}>
        Skip
      </button>
    </div>
  );
}

const FIRST_STEPS: { app: ModuleKey; to: string; title: string; text: string }[] = [
  { app: 'products', to: '/products', title: 'Add a product', text: 'Name, price and tax' },
  { app: 'contacts', to: '/contacts', title: 'Add a customer', text: 'A name is enough to start' },
  {
    app: 'sales',
    to: '/sales',
    title: 'Write a quotation',
    text: 'It turns into an order when they say yes',
  },
];

export function IsOpen({ company, apps }: { company: string; apps: ModuleKey[] }) {
  const ready = apps.filter(isReady).length;
  const later = apps.length - ready;
  return (
    <div className="st-opened">
      <h1>
        {company} <Swipe color="yellow">is open!</Swipe>
      </h1>
      <p className="st-lead">
        {ready === 1 ? '1 app has' : `${ready} apps have`} moved in
        {later > 0 && `, and ${later} more will when we finish ${later > 1 ? 'them' : 'it'}`}. Here’s a good
        place to start.
      </p>
      <ul>
        {FIRST_STEPS.filter(({ app }) => apps.includes(app)).map(({ app, to, title, text }) => (
          <li key={app}>
            <Link to={to} className="st-app icon-motion" data-app={app}>
              <AppIcon moduleKey={app} size="lg" />
              <span>
                <strong>{title}</strong>
                <small>{text}</small>
              </span>
              <ArrowRight aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/" className="st-btn">
        Go to my Home screen
      </Link>
    </div>
  );
}
