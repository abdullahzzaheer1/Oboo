import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/kalam/latin-700.css';
import { BRAND, DEFAULT_INDUSTRY, type ModuleKey } from '@oboo/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { AppIcon } from '../../components/AppIcon';
import { Logo } from '../../components/Logo';
import { cx } from '../../components/ui';
import doorsArt from './art/doors.svg';
import keepArt from './art/keep.svg';
import sanaArt from './art/sana.svg';
import wallsArt from './art/walls.svg';
import { AppsSection, COMING, READY } from './AppsSection';
import { Belt } from './Belt';
import { BrushLink, Circled, DriftLines, Rays, Swipe, Ticks, Underline, type DriftLine } from './Brush';
import { BusinessPicker } from './BusinessPicker';
import { ClosingSection } from './ClosingSection';
import { FilmPlayer } from './FilmPlayer';
import { Footer } from './Footer';
import type { FilmName } from './motion/films';
import { useBrushStrokes } from './motion/hooks';
import { PeopleSection } from './PeopleSection';
import { PictureIcons } from './PictureIcons';
import { SaleScene } from './SaleScene';
import { VoiceGuide } from './VoiceGuide';
import './landing.css';

const QUOTE_LINES: DriftLine[] = [
  { x: 70, y: 12, length: 40, thickness: 10, color: 'yellow', speed: -0.4 },
  { x: 86, y: 22, length: 20, thickness: 15, color: 'pink', speed: -0.6 },
  { x: -12, y: 94, length: 46, thickness: 10, color: 'teal', speed: 0.4 },
  { x: 62, y: 96.5, length: 50, thickness: 8, color: 'blue', speed: -0.35 },
];

const PROMISES = [
  {
    art: wallsArt,
    title: 'Each company sees only its own data',
    text: 'Records are kept apart by company in the database itself.',
  },
  {
    art: doorsArt,
    title: 'People see what their role allows',
    text: 'Owner, admin, manager, user or viewer. A log records important actions.',
  },
  {
    art: keepArt,
    title: 'Removing an app keeps its data',
    text: 'Switch the app back on later and your records are still there.',
  },
];

/** A coloured section with words on one side and a film on the other. */
function FilmSection({
  tone,
  flat,
  flip,
  title,
  children,
  film,
  label,
}: {
  tone: 'pink' | 'teal' | 'yellow';
  /** No round top, so it doesn't cover the end of the section before it. */
  flat?: boolean;
  /** Puts the film on the left. */
  flip?: boolean;
  title: ReactNode;
  children: ReactNode;
  film: FilmName & ModuleKey;
  label: string;
}) {
  return (
    <section id={film} className={cx('lp-section lp-under', `lp-${tone}`, !flat && 'lp-card')} data-draw>
      <div className={flip ? 'lp-wrap lp-two lp-two-flip' : 'lp-wrap lp-two'}>
        <div className="lp-rise">
          <AppIcon moduleKey={film} className="lp-app" />
          <h2>{title}</h2>
          <p className="lp-lead">{children}</p>
        </div>
        <FilmPlayer film={film} label={label} />
      </div>
    </section>
  );
}

/** The public homepage, for visitors who are not signed in. */
export function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const [listOpen, setListOpen] = useState(false);
  const [business, setBusiness] = useState<string | null>(null);
  const signup = business ? `/signup?business=${business}` : '/signup';
  useBrushStrokes(root);

  useEffect(() => {
    document.title = `${BRAND.name}: your whole business, in one place`;
    return () => {
      document.title = BRAND.name;
      // The next page starts at its top, not where this long one was.
      scrollTo({ top: 0, behavior: 'instant' });
    };
  }, []);

  return (
    <div ref={root} className="landing">
      <PictureIcons />
      <header className="lp-header">
        <div className="lp-wrap lp-bar">
          <a className="lp-logo" href="#top" aria-label={`${BRAND.name}, top of page`}>
            <Logo />
          </a>
          <nav aria-label="Page">
            <BrushLink to="#apps" color="yellow">
              Apps
            </BrushLink>
            <BrushLink to="#sale" color="pink" light>
              Watch a sale
            </BrushLink>
            <BrushLink to="#setup" color="teal" light>
              Setup
            </BrushLink>
            <BrushLink to="#data" color="blue" light>
              Your data
            </BrushLink>
          </nav>
          <BrushLink to="/login" color="peach">
            Sign in
          </BrushLink>
          <Link className="lp-btn" to={signup}>
            Sign up
          </Link>
        </div>
      </header>

      <main id="top">
        <section className="lp-wrap lp-hero" data-draw>
          <h1>
            Your whole business, in <Swipe color="yellow">one place</Swipe>
          </h1>
          <p className="lp-sub">
            Enter it once. <Underline color="blue">Every app</Underline> knows!
          </p>
          <p className="lp-lead">Customers, sales, stock, purchases and accounts in one system.</p>
          <div className="lp-actions">
            <Link className="lp-btn" to={signup}>
              Create a workspace
            </Link>
            <a className="lp-btn lp-btn-outline" href="#sale">
              Watch a sale
            </a>
            <p className="lp-note">
              <svg className="lp-doodle" viewBox="0 0 58 44" aria-hidden>
                <path pathLength="1" d="M54 10C34 4 16 12 7 32M5 14l1 20 18-7" />
              </svg>
              {READY.length} apps ready,
              <br />
              {COMING.length} on the way
            </p>
          </div>
        </section>
        <Belt />

        <AppsSection listOpen={listOpen} onListOpen={setListOpen} />
        <SaleScene />

        <FilmSection
          tone="pink"
          flat
          title={
            <>
              Catch <Swipe color="yellow">every enquiry</Swipe>
            </>
          }
          film="crm"
          label="Animated drawing. A magnet pulls in enquiries. Each becomes a card, and one card moves from New to Talking to Won."
        >
          Each enquiry becomes a card with a value. Move it from stage to stage, and make the quotation from
          the same card.
        </FilmSection>
        <FilmSection
          tone="teal"
          flip
          title={
            <>
              You can’t ship <Underline color="yellow">what isn’t there</Underline>
            </>
          }
          film="inventory"
          label="Animated drawing. A lorry needs 30 plates but the shelf has 12, so the gate stays shut. A box of 18 arrives, the gate opens and the lorry leaves."
        >
          The order needs 30 plates and the shelf has 12, so {BRAND.name} stops the delivery and tells you
          why. An owner can allow it if the business needs to.
        </FilmSection>
        <FilmSection
          tone="yellow"
          title={
            <>
              Every invoice lands in <Swipe color="white">the books</Swipe>
            </>
          }
          film="accounting"
          label="Animated drawing. An invoice for $585 lands in an open ledger as equal debits and credits. Then a $200 payment does the same."
        >
          Post an invoice and {BRAND.name} writes the journal entry for you. An entry that doesn’t balance
          can’t be posted.
        </FilmSection>

        <section className="lp-section lp-card lp-under lp-white" id="setup" data-draw>
          <div className="lp-wrap lp-two lp-two-flip">
            <div>
              <h2 className="lp-rise">
                <Circled color="pink">Drag in</Circled> your apps and start
              </h2>
              <p className="lp-lead lp-rise">
                Choose your kind of business and {BRAND.name} suggests a set to begin with. Add or remove apps
                at any time.
              </p>
              <BusinessPicker chosen={business ?? DEFAULT_INDUSTRY} onChoose={setBusiness} />
            </div>
            <FilmPlayer
              film="setup"
              label="Animated drawing. App icons are dragged into an empty workspace, a thread joins them, and the workspace opens."
            />
          </div>
        </section>

        <section className="lp-section lp-card lp-quote" data-draw>
          <DriftLines lines={QUOTE_LINES} />
          <figure className="lp-wrap lp-words">
            <div className="lp-face">
              <svg
                className="lp-doodle lp-scribble"
                viewBox="0 0 300 260"
                preserveAspectRatio="none"
                aria-hidden
              >
                <path pathLength="1" d="M20 60L262 22 34 104 284 78 18 152 278 138 30 206 270 196 60 242" />
              </svg>
              <img src={sanaArt} alt="Drawing of a smiling shop owner in an apron" />
              <Ticks />
            </div>
            <div>
              <blockquote>
                “I type an order once. The shelf, the invoice and the books{' '}
                <Underline color="pink">already know</Underline>.”
              </blockquote>
              {/* A made-up person. Replace her only with a real customer who has agreed to be quoted. */}
              <figcaption>
                <b>Sana</b>
                Runs Mitti Mugs, a shop we made up for this page
              </figcaption>
            </div>
          </figure>
        </section>

        <section className="lp-section" id="data" data-draw>
          <div className="lp-wrap">
            <h2 className="lp-rise">
              Your records <Swipe color="peach">stay yours</Swipe>
            </h2>
            <ul className="lp-promises">
              {PROMISES.map(({ art, title, text }) => (
                <li key={title} className="lp-rise">
                  <img src={art} alt="" />
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <PeopleSection />

        <ClosingSection>
          <h2>
            <span className="lp-rayed">
              Run it all
              <Rays className="lp-rays-top" />
            </span>
            <br />
            from{' '}
            <span className="lp-rayed">
              <Swipe color="yellow">one place</Swipe>
              <Rays className="lp-rays-side" />
            </span>
          </h2>
          <p className="lp-lead">
            This is version 0.1. Try it with sample records first, before you rely on it for your real
            accounts.
          </p>
          <div className="lp-start">
            <Link className="lp-btn lp-btn-light" to={signup}>
              Start now, it’s free
            </Link>
            <p className="lp-note">
              <svg className="lp-doodle" viewBox="0 0 58 44" aria-hidden>
                <path pathLength="1" d="M54 34C38 42 18 38 8 20M4 34L6 16l18 5" />
              </svg>
              No card needed.
              <br />
              Ready straight away.
            </p>
          </div>
        </ClosingSection>
      </main>

      <Footer signup={signup} onAllApps={() => setListOpen(true)} onBusiness={setBusiness} />
      <VoiceGuide signup={signup} />
    </div>
  );
}
