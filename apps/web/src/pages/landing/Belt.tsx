import { useLayoutEffect, useRef } from 'react';
import beltArt from './art/belt.svg?raw';
import { BELT_HEIGHT, BELT_LENGTH, BELT_WIDTH, beltScript, beltView } from './motion/belt';
import { usePlayback, useReducedMotion } from './motion/hooks';
import { Timeline } from './motion/timeline';
import { PlayButton } from './PlayButton';

const ART = { __html: beltArt };

/** One order rides a belt through five rooms. Under reduced motion it shows all five steps at once. */
export function Belt() {
  const calm = useReducedMotion();
  const picture = useRef<SVGSVGElement>(null);
  const timeline = useRef<Timeline | null>(null);

  const { ref, playing, toggle } = usePlayback<HTMLDivElement>((seconds) => {
    const film = timeline.current;
    if (!film) return;
    const unit = picture.current!.clientWidth / BELT_WIDTH;
    const width = Math.min(BELT_WIDTH, ref.current!.clientWidth / unit);
    film.advance(seconds);
    picture.current!.style.transform = `translateX(${(-beltView(film.time, width) * unit).toFixed(1)}px)`;
  });

  useLayoutEffect(() => {
    if (calm) return;
    const film = new Timeline(picture.current!, BELT_LENGTH);
    beltScript(film);
    film.seek(0);
    timeline.current = film;
    return () => {
      timeline.current = null;
    };
  }, [calm]);

  return (
    <div ref={ref} className="lp-belt">
      <svg
        ref={picture}
        viewBox={`0 0 ${BELT_WIDTH} ${BELT_HEIGHT}`}
        role="img"
        aria-label="One order for 40 mugs rides a belt through five rooms. In CRM the enquiry becomes a $500 deal. In Sales it is confirmed as an order. In Inventory it becomes a box and stock falls from 100 to 60. The box gets an invoice for $585. Then it is paid and the scale levels."
      >
        <g dangerouslySetInnerHTML={ART} />
      </svg>
      {!calm && <PlayButton playing={playing} onClick={toggle} />}
    </div>
  );
}
