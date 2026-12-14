import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import { LogoLetters, LogoPieces } from '../../components/Logo';
import accountingArt from './art/accounting.svg?raw';
import crmArt from './art/crm.svg?raw';
import inventoryArt from './art/inventory.svg?raw';
import saleArt from './art/sale.svg?raw';
import setupArt from './art/setup.svg?raw';
import { FILMS, type FilmName } from './motion/films';
import { usePlayback, useReducedMotion } from './motion/hooks';
import { FRAME_EDGE, FRAME_HEIGHT, FRAME_WIDTH, LogoFrame } from './motion/logoFrame';
import { Timeline } from './motion/timeline';
import { PlayButton } from './PlayButton';

// Our own files, included at build time. The objects stay the same, so React never redraws a running film.
const ART: Record<FilmName, { __html: string }> = {
  sale: { __html: saleArt },
  crm: { __html: crmArt },
  inventory: { __html: inventoryArt },
  accounting: { __html: accountingArt },
  setup: { __html: setupArt },
};

/** Seconds for the logo pieces to meet and open the film. */
const OPENING = 1.7;

export interface FilmControls {
  /** Opens the frame this far, 0..1. */
  open: (p: number) => void;
  playFrom: (time: number) => void;
}

/**
 * An animated drawing inside the four logo pieces. It plays while it is on screen. With `controls`, the page
 * opens the frame itself (the sale film follows the scroll) and the Oboo lettering joins the logo.
 */
export function FilmPlayer({
  film,
  label,
  controls,
  onTime,
}: {
  film: FilmName;
  /** What happens in the film, for people who can't see it. */
  label: string;
  controls?: Ref<FilmControls>;
  onTime?: (time: number) => void;
}) {
  const calm = useReducedMotion();
  const stage = useRef<{ frame: LogoFrame; timeline: Timeline } | null>(null);
  const byPage = controls !== undefined;

  const { ref, playing, play, toggle } = usePlayback<HTMLElement>((seconds) => {
    const { frame, timeline } = stage.current!;
    if (!byPage && frame.opened < 1) frame.open(Math.min(1, frame.opened + seconds / OPENING));
    if (frame.opened < (byPage ? 0.87 : 0.72)) return;
    timeline.advance(seconds);
    onTime?.(timeline.time);
  }, 0.35);

  useLayoutEffect(() => {
    const { length, still, script } = FILMS[film];
    const frame = new LogoFrame(ref.current!);
    const timeline = new Timeline(ref.current!.querySelector('[data-film]')!, length);
    script(timeline);
    timeline.seek(calm ? still : 0);
    if (calm) frame.open(1);
    stage.current = { frame, timeline };
    const refit = () => frame.open(frame.opened);
    addEventListener('resize', refit);
    return () => removeEventListener('resize', refit);
  }, [film, calm, ref]);

  useImperativeHandle(controls, () => ({
    open: (p) => {
      const { frame } = stage.current!;
      if (p !== frame.opened) frame.open(p);
    },
    playFrom: (time) => {
      stage.current!.timeline.seek(time);
      onTime?.(time);
      play();
    },
  }));

  return (
    <figure ref={ref} className="lp-film">
      <svg viewBox={`0 0 ${FRAME_WIDTH} ${FRAME_HEIGHT}`} role="img" aria-label={label}>
        <defs>
          <clipPath id={`film-window-${film}`}>
            <rect rx="10" />
          </clipPath>
        </defs>
        <g clipPath={`url(#film-window-${film})`}>
          <g
            data-film
            transform={`translate(${FRAME_EDGE} ${FRAME_EDGE})`}
            dangerouslySetInnerHTML={ART[film]}
          />
        </g>
        <g data-frame>
          <LogoPieces />
        </g>
        {byPage && (
          <g data-lettering>
            <LogoLetters />
          </g>
        )}
      </svg>
      <PlayButton playing={playing} onClick={toggle} />
    </figure>
  );
}
