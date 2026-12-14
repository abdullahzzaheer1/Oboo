import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';

// Anything that draws on every frame uses useLayoutEffect. It stops in the same moment that React removes the
// page, so no frame can run on elements that are already gone.

const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
const watchMotion = (changed: () => void) => {
  lessMotion.addEventListener('change', changed);
  return () => lessMotion.removeEventListener('change', changed);
};

/** True for people who ask their device for less motion. They see finished pictures instead of films. */
export const useReducedMotion = () => useSyncExternalStore(watchMotion, () => lessMotion.matches);

/** Always calls the newest version of a function, without restarting the effect that uses it. */
function useLatest<T>(value: T): RefObject<T> {
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  });
  return latest;
}

/** Whether at least this much of the element is on screen. */
export function useOnScreen<T extends Element>(visible = 0) {
  const ref = useRef<T>(null);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)!;
        setOnScreen(entry.isIntersecting && entry.intersectionRatio >= visible);
      },
      { threshold: visible },
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [visible]);
  return { ref, onScreen };
}

/**
 * Calls `step` on every frame, with the seconds since the last one, while the element is on screen and not
 * paused. `visible` is how much of the element must be on screen first. Starts paused under reduced motion.
 */
export function usePlayback<T extends Element>(step: (seconds: number) => void, visible = 0) {
  const { ref, onScreen } = useOnScreen<T>(visible);
  const latest = useLatest(step);
  const calm = useReducedMotion();
  const [choice, setChoice] = useState<boolean | null>(null);
  const playing = choice ?? !calm;

  useLayoutEffect(() => {
    if (!playing || !onScreen) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      // A long gap, such as a hidden tab, counts as one short frame.
      const seconds = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      frame = requestAnimationFrame(tick);
      latest.current(seconds);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, onScreen, latest]);

  return { ref, playing, play: () => setChoice(true), toggle: () => setChoice(!playing) };
}

// One scroll position for the whole page. It trails the real one slightly, so scroll scenes glide.
interface Scene {
  element: () => HTMLElement;
  draw: (top: number, height: number) => void;
}
const scenes = new Set<Scene>();
let position = 0;
let frame = 0;
const paint = () => {
  frame = 0;
  position += (scrollY - position) * 0.14;
  if (Math.abs(scrollY - position) < 0.4) position = scrollY;
  // Measure everything first and draw after that, so the browser works out the page only once per frame.
  const behind = scrollY - position;
  const measured = [...scenes].map(({ element, draw }) => {
    const { top, height } = element().getBoundingClientRect();
    return () => draw(top + behind, height);
  });
  for (const draw of measured) draw();
  if (position !== scrollY) queue();
};
const queue = () => {
  frame ||= requestAnimationFrame(paint);
};

/**
 * Calls `draw` when the page scrolls or resizes, with the distance from the top of the screen to the top of
 * the element, and the element's height. Off under reduced motion.
 */
export function useGlide(element: Scene['element'], draw: Scene['draw']) {
  const latest = useLatest({ element, draw });
  const calm = useReducedMotion();
  useLayoutEffect(() => {
    if (calm) return;
    const scene: Scene = {
      element: () => latest.current.element(),
      draw: (top, height) => latest.current.draw(top, height),
    };
    if (scenes.size === 0) {
      position = scrollY;
      addEventListener('scroll', queue, { passive: true });
      addEventListener('resize', queue);
    }
    scenes.add(scene);
    queue();
    return () => {
      scenes.delete(scene);
      if (scenes.size > 0) return;
      removeEventListener('scroll', queue);
      removeEventListener('resize', queue);
      cancelAnimationFrame(frame);
      frame = 0;
    };
  }, [calm, latest]);
}

/** Marks each [data-draw] block when it comes into view. The brush strokes inside it then draw themselves. */
export function useBrushStrokes(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          target.setAttribute('data-drawn', '');
          observer.unobserve(target);
        }
      },
      { rootMargin: '0px 0px -25% 0px' },
    );
    for (const block of root.current!.querySelectorAll('[data-draw]')) observer.observe(block);
    return () => observer.disconnect();
  }, [root]);
}
