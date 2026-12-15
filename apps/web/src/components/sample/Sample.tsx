/**
 * The sample company: a made-up pottery shop to try every app in. Opening it fills it while a window ticks the
 * steps off; inside it a strip says it is made up; removing it asks first. Only owners and admins see these.
 */
import '@fontsource/kalam/latin-700.css';
import {
  SAMPLE_NAME,
  SAMPLE_PERMISSION,
  SAMPLE_SHORT_NAME,
  sampleSteps,
  type SampleState,
} from '@oboo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import { api, errorMessage } from '../../lib/api';
import { useSession, type Me } from '../../lib/session';
import { Band } from '../screens/Band';
import { Scene } from '../screens/scenes';
import { useToast } from '../toast';
import { Button, Modal } from '../ui';
import './sample.css';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Starts on the home screen of the company the session is in now. Everything loaded before belonged to the other
 * company: it is forgotten, and what is on screen loads again. The session itself is set, not dropped, so that
 * everything that shows it follows at once.
 */
export function useEnterCompany() {
  const { setMe } = useSession();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return (me: Me) => {
    setMe(me);
    navigate('/');
    void queryClient.resetQueries({ predicate: (query) => query.queryKey[0] !== 'me' });
  };
}

/** Moves the person to another of their companies and starts on its home screen. */
export function useSwitchCompany() {
  const enter = useEnterCompany();
  return async (tenantId: string) => enter(await api.post<Me>('/auth/switch-company', { tenantId }));
}

/** Whether this person may open the sample shop from where they are now. */
export function useCanOpenSample() {
  const { me, can } = useSession();
  return !!me?.tenant && !me.tenant.sample && can(SAMPLE_PERMISSION);
}

/** Opening the sample shop: `open()` starts it, `dialog` shows how far filling it got. */
export function useOpenSample(): [() => void, ReactNode] {
  const { me } = useSession();
  const switchTo = useSwitchCompany();
  const [shown, setShown] = useState(false);
  const [state, setState] = useState<SampleState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const open = async () => {
    if (running.current) return;
    running.current = true;
    setShown(true);
    setError(null);
    setState(null);
    try {
      let s = await api.post<SampleState>('/sample');
      setState(s);
      while (!s.ready) {
        // Someone (maybe this person in another tab) is doing a step: look again in a moment.
        if (s.busy) await wait(1200);
        s = await api.post<SampleState>('/sample/next');
        setState(s);
      }
      await switchTo(s.id);
      setShown(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      running.current = false;
    }
  };

  const steps = state?.steps ?? sampleSteps(me?.modules ?? []);
  const dialog = shown && (
    <Filling
      steps={steps}
      done={state?.done ?? 0}
      error={error}
      onRetry={open}
      onClose={() => setShown(false)}
    />
  );
  return [open, dialog];
}

function Filling({
  steps,
  done,
  error,
  onRetry,
  onClose,
}: {
  steps: { key: string; label: string }[];
  done: number;
  error: string | null;
  onRetry: () => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  return createPortal(
    <div className="screens sm-cover">
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sm-fill-title"
        aria-describedby="sm-fill-note"
        className="sm-fill"
      >
        <div className="sm-fill-scene">
          <Scene app="sales" />
        </div>
        <h2 id="sm-fill-title">Filling your sample shop…</h2>
        <ol className="sm-steps" aria-live="polite">
          {steps.map((step, i) => {
            const now = i === done && !error;
            const state = i < done ? 'done' : now ? 'now' : 'later';
            return (
              <li key={step.key} data-state={state}>
                <span className="sm-dot" aria-hidden>
                  {i < done && <Check className="size-4" strokeWidth={3} />}
                </span>
                {step.label}
                <span className="sr-only">{i < done ? ': done' : now ? ': being filled' : ''}</span>
              </li>
            );
          })}
        </ol>
        {error ? (
          <div role="alert" className="sm-fill-error">
            <p>{error}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={onRetry}>Try again</Button>
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <p id="sm-fill-note" className="sm-fill-note">
            This takes a few seconds. Then the sample shop opens.
          </p>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** The card on the home screen of a company that is still empty. */
export function SampleInvite() {
  const { me } = useSession();
  const [open, dialog] = useOpenSample();
  return (
    <>
      <Band
        app="sales"
        heading="h2"
        icon={false}
        title="See it full of life"
        news={
          <>
            Open a made-up pottery shop with customers, deals, orders, stock and invoices from the last 12
            months. Try every button there. <b>{me?.tenant?.name}</b> stays empty until you add your own.
          </>
        }
        actions={<Button onClick={open}>Open the sample shop</Button>}
      />
      {dialog}
    </>
  );
}

/** Removing the sample shop, after asking. */
export function useRemoveSample(): [() => void, ReactNode] {
  const { me } = useSession();
  const enter = useEnterCompany();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const origin = me?.sample?.originName ?? me?.tenant?.name ?? 'Your company';

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await api.post<Me>('/sample/remove');
      setAsking(false);
      enter(next);
      toast('The sample shop is removed.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const dialog = (
    <Modal
      open={asking}
      onClose={() => !busy && setAsking(false)}
      title="Remove the sample shop?"
      footer={
        <>
          <Button variant="secondary" onClick={() => setAsking(false)} disabled={busy}>
            Keep it
          </Button>
          <Button variant="danger" onClick={remove} loading={busy}>
            Yes, remove it
          </Button>
        </>
      }
    >
      <div className="space-y-2.5 text-[15px] leading-relaxed text-neutral-700">
        <p>
          {SAMPLE_NAME} and everything in it go away for good: its customers, orders, stock and invoices.{' '}
          <b className="text-neutral-900">{origin}</b> stays exactly as it is.
        </p>
        <p>You can open a new sample shop any time from Settings.</p>
        {error && (
          <p role="alert" className="text-rose-700">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
  return [() => setAsking(true), dialog];
}

/** Under the top bar of every page in the sample shop: it is made up, and the way back. */
export function SampleStrip() {
  const { me } = useSession();
  const switchTo = useSwitchCompany();
  const [ask, dialog] = useRemoveSample();
  const [leaving, setLeaving] = useState(false);
  const origin = me?.tenant?.sample;
  if (!origin) return null;
  return (
    <div className="sm-strip">
      <div className="sm-strip-in">
        <span className="sm-stamp">Sample shop</span>
        <p>
          {SAMPLE_SHORT_NAME} and all its customers are made up. Try anything: nothing here reaches{' '}
          <b>{origin.originName}</b>.
        </p>
        <div className="sm-strip-buttons">
          <Button
            variant="secondary"
            loading={leaving}
            onClick={async () => {
              setLeaving(true);
              try {
                await switchTo(origin.originId);
              } finally {
                setLeaving(false);
              }
            }}
          >
            Back to {origin.originName}
          </Button>
          <Button variant="secondary" className="sm-quiet" onClick={ask}>
            Remove it
          </Button>
        </div>
      </div>
      {dialog}
    </div>
  );
}

/** Settings > Company: open the sample shop, go to it, or remove it. */
export function SampleSettings() {
  const { me, can } = useSession();
  const switchTo = useSwitchCompany();
  const [open, opening] = useOpenSample();
  const [remove, removing] = useRemoveSample();
  if (!me?.tenant || !can(SAMPLE_PERMISSION)) return null;
  const inside = me.tenant.sample;
  const sample = me.sample?.ready ? me.sample : null;
  return (
    <section className="sm-settings" aria-labelledby="sm-settings-title">
      <div className="sm-settings-scene" aria-hidden>
        <Scene app="sales" />
      </div>
      <div className="sm-settings-text">
        <h2 id="sm-settings-title">Sample shop</h2>
        {inside ? (
          <p>
            You are in {SAMPLE_NAME}, a made-up pottery shop. Nothing here reaches <b>{inside.originName}</b>.
          </p>
        ) : sample ? (
          <p>
            Your sample shop, {SAMPLE_NAME}, is ready to try. Only you can see it, and nothing in it reaches{' '}
            <b>{me.tenant.name}</b>.
          </p>
        ) : (
          <p>
            A made-up pottery shop with a year of customers, deals, orders, stock and invoices, to try every
            button. <b>{me.tenant.name}</b> stays exactly as it is.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {inside ? (
            <Button variant="secondary" onClick={() => switchTo(inside.originId)}>
              Back to {inside.originName}
            </Button>
          ) : sample ? (
            <Button onClick={() => switchTo(sample.id)}>Go to the sample shop</Button>
          ) : (
            <Button onClick={open}>Open the sample shop</Button>
          )}
          {(inside || sample) && (
            <Button variant="danger" onClick={remove}>
              Remove it
            </Button>
          )}
        </div>
      </div>
      {opening}
      {removing}
    </section>
  );
}
