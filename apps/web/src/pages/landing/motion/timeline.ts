/**
 * A small animation timeline. A film is a pure function of time: `seek(t)` puts every element where it
 * belongs at second `t`, so a film can play, pause, jump to a chapter or rest on one picture.
 */
const EASE = {
  linear: (t: number) => t,
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  out: (t: number) => 1 - (1 - t) ** 4,
  in: (t: number) => t * t * t,
  /** Goes a little too far, then settles. */
  back: (t: number) => 1 + 2.5 * (t - 1) ** 3 + 1.5 * (t - 1) ** 2,
};
export type Ease = keyof typeof EASE;

/** Where an element is. `drawn` is how much of a line is visible, for paths with pathLength="1". */
interface Pose {
  x: number;
  y: number;
  scale: number;
  rotate: number;
  opacity: number;
  drawn: number;
}
const START: Pose = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, drawn: 1 };

interface Move {
  at: number;
  end: number;
  from: number;
  to: number;
  ease: Ease;
}
interface Track {
  base: Partial<Pose>;
  moves: Partial<Record<keyof Pose, Move[]>>;
  last: string;
}
interface Count {
  at: number;
  seconds: number;
  from: number;
  to: number;
  format: (value: number) => string;
}

export const mix = (from: number, to: number, p: number) => from + (to - from) * p;
export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** How far `p` has travelled from `start` to `end`, as 0..1. */
export const part = (p: number, start: number, end: number, ease: Ease = 'inOut') =>
  EASE[ease](clamp01((p - start) / (end - start)));

const dollars = (value: number) =>
  '$' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Target = string | SVGElement;

export class Timeline {
  time = 0;
  private tracks = new Map<SVGElement, Track>();
  private counts = new Map<SVGElement, Count[]>();

  constructor(
    private root: SVGElement,
    readonly length: number,
  ) {}

  all(target: Target): SVGElement[] {
    return typeof target === 'string' ? [...this.root.querySelectorAll<SVGElement>(target)] : [target];
  }

  private track(el: SVGElement): Track {
    let track = this.tracks.get(el);
    if (!track) this.tracks.set(el, (track = { base: {}, moves: {}, last: '' }));
    return track;
  }

  /** Where the elements are before their first move. */
  set(target: Target, pose: Partial<Pose>) {
    for (const el of this.all(target)) Object.assign(this.track(el).base, pose);
    return this;
  }

  /** Moves the elements to a pose, starting at second `at`. Each next element starts `stagger` later. */
  to(target: Target, pose: Partial<Pose>, at: number, seconds = 0.6, ease: Ease = 'inOut', stagger = 0) {
    this.all(target).forEach((el, i) => {
      const { base, moves } = this.track(el);
      const start = at + i * stagger;
      for (const key of Object.keys(pose) as (keyof Pose)[]) {
        const list = (moves[key] ??= []);
        const from = list.at(-1)?.to ?? base[key] ?? START[key];
        list.push({ at: start, end: start + seconds, from, to: pose[key]!, ease });
      }
    });
    return this;
  }

  /** The elements appear with a small bounce. */
  pop(target: Target, at: number, stagger = 0.08) {
    return this.set(target, { scale: 0, opacity: 0 })
      .to(target, { opacity: 1 }, at, 0.12, 'linear', stagger)
      .to(target, { scale: 1 }, at, 0.5, 'back', stagger);
  }

  /** The elements jump in an arc: sideways evenly, and up then down. */
  hop(target: Target, dx: number, dy: number, height: number, at: number, seconds: number, stagger = 0) {
    return this.to(target, { x: dx }, at, seconds, 'linear', stagger)
      .to(target, { y: dy / 2 - height }, at, seconds / 2, 'out', stagger)
      .to(target, { y: dy }, at + seconds / 2, seconds / 2, 'in', stagger);
  }

  /** Counts a number up or down in a text element. */
  count(target: Target, from: number, to: number, at: number, seconds: number, format = dollars) {
    const el = this.all(target)[0]!;
    const list = this.counts.get(el) ?? [];
    list.push({ at, seconds, from, to, format });
    this.counts.set(el, list);
    return this;
  }

  seek(time: number) {
    this.time = time;
    for (const [el, track] of this.tracks) {
      const pose = { ...START, ...track.base };
      for (const key of Object.keys(track.moves) as (keyof Pose)[]) {
        for (const move of track.moves[key]!) {
          if (time < move.at) break;
          pose[key] = mix(move.from, move.to, part(time, move.at, move.end, move.ease));
        }
      }
      const transform =
        `translate(${pose.x.toFixed(2)}px,${pose.y.toFixed(2)}px) rotate(${pose.rotate.toFixed(2)}deg) ` +
        `scale(${Math.max(pose.scale, 0.0001).toFixed(4)})`;
      const now = `${transform}|${pose.opacity.toFixed(3)}|${pose.drawn.toFixed(4)}`;
      if (now === track.last) continue;
      track.last = now;
      el.style.transform = transform;
      el.style.opacity = String(pose.opacity);
      el.style.visibility = pose.opacity <= 0.001 ? 'hidden' : '';
      if ('drawn' in track.base) {
        el.style.strokeDasharray = '1';
        el.style.strokeDashoffset = String(1.001 - pose.drawn);
      }
    }
    for (const [el, list] of this.counts) {
      const count = list.findLast((c) => time >= c.at) ?? list[0]!;
      const p = part(time, count.at, count.at + count.seconds, 'out');
      const text = count.format(mix(count.from, count.to, p));
      if (el.textContent !== text) el.textContent = text;
    }
  }

  /** Moves on by some seconds, and starts again at the end. */
  advance(seconds: number) {
    const next = this.time + seconds;
    this.seek(next >= this.length ? 0 : next);
  }
}
