import '@fontsource/kalam/latin-700.css';
import { RECORD_APP, type ModuleKey, type RecordType } from '@oboo/shared';
import { ArrowLeft, ArrowRight, Mail, Phone, RotateCcw } from 'lucide-react';
import { Fragment, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../lib/api';
import { APP_TINT } from '../../lib/apps';
import { listPath } from '../../lib/records';
import '../../pages/landing/brush.css';
import { Button, Card, cx, EmptyState, Modal } from '../ui';
import { Face } from './follow';
import { Journey, type Rider } from './Journey';
import { NextFollowUp, Notes } from './Notes';
import { Scene } from './scenes';
import type { Road } from './steps';

/** The link above a record or a form, back to the list with the filters it had. */
export const BackLink = ({ to, children }: { to: string; children: string }) => (
  <Link
    to={listPath(to)}
    className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-neutral-700 hover:text-neutral-950"
  >
    <ArrowLeft className="size-4" aria-hidden />
    {children}
  </Link>
);

/** A list or a record that could not be loaded, for example because the link is old. */
export const Failed = ({
  error,
  retry,
  back,
  backText,
}: {
  error: unknown;
  retry: () => void;
  back?: string;
  backText?: string;
}) => (
  <>
    {back && backText && <BackLink to={back}>{backText}</BackLink>}
    <EmptyState
      title="This could not be opened"
      text={errorMessage(error)}
      action={
        <Button variant="secondary" className="h-11" onClick={retry}>
          <RotateCcw className="size-4" aria-hidden />
          Try again
        </Button>
      }
    />
  </>
);

/** The phone and the email as links, so one press starts the call or the letter. */
export const Reach = ({ phone, email }: { phone?: string | null; email?: string | null }) =>
  phone || email ? (
    <span className="sc-reach">
      {phone && (
        <a href={`tel:${phone.replace(/[^\d+*#]/g, '')}`}>
          <Phone className="size-4" aria-hidden />
          {phone}
        </a>
      )}
      {email && (
        <a href={`mailto:${email}`}>
          <Mail className="size-4" aria-hidden />
          {email}
        </a>
      )}
    </span>
  ) : null;

/** The page where an order or an invoice is written. */
export const FormPage = ({
  app,
  back,
  backText,
  title,
  children,
}: {
  app: ModuleKey;
  back: string;
  backText: string;
  title: string;
  children: ReactNode;
}) => (
  <>
    <BackLink to={back}>{backText}</BackLink>
    <section className="sc-head" style={{ '--tint': APP_TINT[app] } as CSSProperties}>
      <div className="sc-title">
        <h1>{title}</h1>
      </div>
      <Scene app={app} />
    </section>
    <Card className="p-5 sm:p-6">{children}</Card>
  </>
);

/** The one page shape of every record: its road, what comes next, the details, and the notes next to them. */
export function RecordPage({
  type,
  id,
  back,
  backText,
  title,
  sub,
  amount,
  owner,
  road,
  rider = 'van',
  onPick,
  hint,
  actions,
  children,
}: {
  type: RecordType;
  id: string;
  back: string;
  backText: string;
  title: string;
  sub: ReactNode;
  amount?: string;
  owner?: string | null;
  road?: Road;
  rider?: Rider;
  onPick?: (key: string) => void;
  /** What has to happen next, in one sentence. */
  hint?: ReactNode;
  /** The buttons for it, the most important one last. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const app = RECORD_APP[type];
  return (
    <>
      <BackLink to={back}>{backText}</BackLink>
      <section
        className={cx('sc-head', !!hint && 'sc-head-open')}
        data-road={road ? '' : undefined}
        style={{ '--tint': APP_TINT[app] } as CSSProperties}
      >
        <div className="sc-title">
          <div className="min-w-0">
            <h1>{breakable(title)}</h1>
            <div className="sc-sub">{sub}</div>
          </div>
          {(amount || owner) && (
            <p className="sc-sum">
              {amount && <b>{amount}</b>}
              <Face name={owner} />
            </p>
          )}
        </div>
        {road ? (
          <Journey road={road} rider={rider} onPick={onPick} label={`Steps of ${title}`} />
        ) : (
          <Scene app={app} />
        )}
      </section>
      {hint && (
        <div className="sc-next">
          <p>{hint}</p>
          {actions && <div className="sc-actions">{actions}</div>}
        </div>
      )}
      <NextFollowUp type={type} id={id} />
      <div className="sc-two">
        <div className="min-w-0 space-y-6">{children}</div>
        <Notes type={type} id={id} />
      </div>
    </>
  );
}

/** A long number like INV/2026/00004 may break after a slash on a small phone, not in the middle of a part. */
const breakable = (title: string) =>
  title.split('/').map((part, i, all) => (
    <Fragment key={i}>
      {part}
      {i < all.length - 1 && (
        <>
          /<wbr />
        </>
      )}
    </Fragment>
  ));

/** A white card with a title, for the details of a record. */
export const Section = ({
  title,
  side,
  children,
}: {
  title: string;
  side?: ReactNode;
  children: ReactNode;
}) => (
  <Card className="p-5 sm:p-6">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {side}
    </div>
    <div className="mt-3">{children}</div>
  </Card>
);

export interface PaperLink {
  key: string;
  to: string;
  kind: string;
  text: string;
  side: ReactNode;
}
/** Other records that belong to this one. */
export const Papers = ({ links }: { links: PaperLink[] }) => (
  <ul className="-mt-1 divide-y divide-neutral-100">
    {links.map((link) => (
      <li key={link.key}>
        <Link to={link.to} className="flex min-h-12 items-center gap-3 py-2 hover:text-brand-800">
          <span className="w-18 shrink-0 text-sm text-neutral-600">{link.kind}</span>
          <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{link.text}</span>
          <span className="shrink-0 text-right text-sm text-neutral-700">{link.side}</span>
        </Link>
      </li>
    ))}
  </ul>
);

/** The main button of the bar under the road. */
export const NextButton = ({
  children,
  onClick,
  loading,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  loading?: boolean;
  disabled?: boolean;
}) => (
  <Button className="h-11 px-5 text-base" onClick={onClick} loading={loading} disabled={disabled}>
    {children}
    <ArrowRight className="size-4" aria-hidden />
  </Button>
);

/** Puts a record away, after one question. */
export function Archive({
  what,
  text,
  busy,
  onArchive,
}: {
  what: string;
  text: string;
  busy: boolean;
  onArchive: () => void;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-neutral-100 pt-4 text-sm text-neutral-700">
      {asking ? (
        <>
          <p className="flex-[1_1_200px]">
            <b className="font-semibold">Archive this {what}?</b> {text}
          </p>
          <Button variant="secondary" className="h-11" onClick={() => setAsking(false)}>
            Keep it
          </Button>
          <Button variant="danger" className="h-11" loading={busy} onClick={onArchive}>
            Yes, archive
          </Button>
        </>
      ) : (
        <button type="button" className="sc-small" onClick={() => setAsking(true)}>
          Archive this {what}
        </button>
      )}
    </div>
  );
}

/** One question before something that cannot be undone. */
export const Ask = ({
  title,
  text,
  yes,
  busy,
  onYes,
  onClose,
}: {
  title: string;
  text: string;
  yes: string;
  busy: boolean;
  onYes: () => void;
  onClose: () => void;
}) => (
  <Modal
    open
    onClose={onClose}
    title={title}
    footer={
      <>
        <Button variant="secondary" className="h-11" onClick={onClose}>
          Keep it
        </Button>
        <Button variant="danger" className="h-11" loading={busy} onClick={onYes}>
          {yes}
        </Button>
      </>
    }
  >
    <p className="leading-relaxed text-neutral-700">{text}</p>
  </Modal>
);
