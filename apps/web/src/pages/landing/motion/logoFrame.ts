/**
 * The frame around a film. The four logo pieces fly in and meet, then slide out to hold the corners of the
 * picture while the film opens between them. On the big film the Oboo lettering joins them for a moment.
 */
import { mix, part } from './timeline';

export const FRAME_WIDTH = 1280;
export const FRAME_HEIGHT = 780;
/** The film sits this far inside the frame. */
export const FRAME_EDGE = 40;

/** Size of the pieces when they hold the corners. */
const SMALL = 0.42;
const right = FRAME_WIDTH - FRAME_EDGE;
const bottom = FRAME_HEIGHT - FRAME_EDGE;
const at = (edge: number, inside: number) => edge - inside * SMALL;

/** For each piece: its place at the corner, and where it flies in from (x, y, degrees). */
const PIECES = {
  tl: { corner: [at(FRAME_EDGE, 132), at(FRAME_EDGE, 176)], from: [-700, -500, -150] },
  bl: { corner: [at(FRAME_EDGE, 132), at(bottom, 348)], from: [-700, 520, 120] },
  br: { corner: [at(right, 304), at(bottom, 348)], from: [700, 520, -130] },
  tr: { corner: [at(right, 348), at(FRAME_EDGE, 132)], from: [700, -520, 150] },
} as const;

export class LogoFrame {
  /** How far the frame is open, 0..1. */
  opened = 0;
  private pieces;
  private letters;
  private window;

  constructor(private figure: HTMLElement) {
    this.pieces = Object.entries(PIECES).map(([corner, place]) => ({
      el: figure.querySelector<SVGElement>(`[data-frame] [data-corner="${corner}"]`)!,
      ...place,
    }));
    this.letters = [...figure.querySelectorAll<SVGElement>('[data-lettering] path')];
    this.window = figure.querySelector('clipPath rect')!;
    this.open(0);
  }

  open(p: number) {
    this.opened = p;
    const lettering = this.letters.length > 0;
    const phone = innerWidth < 700;
    const together = phone ? 1.5 : 1;
    const beside = phone ? 0.8 : 0.62;
    // aside: the pieces make room for the lettering. out: they slide to the corners.
    const aside = lettering ? part(p, 0.34, 0.46) * (1 - part(p, 0.7, 0.78)) : 0;
    const out = lettering ? part(p, 0.75, 0.98) : part(p, 0.5, 1);
    const size = mix(together, beside, aside);
    const left = mix(640 - 240 * size, 640 - 780 * size, aside);
    const top = 390 - 240 * size;

    this.pieces.forEach(({ el, corner, from }, i) => {
      const delay = i * (lettering ? 0.03 : 0.05);
      const landed = part(p, delay, delay + (lettering ? 0.22 : 0.3), 'out');
      const scale = mix(size, SMALL, out);
      const centre = 240 * scale;
      const x = mix(left, corner[0], out) + (1 - landed) * from[0];
      const y = mix(top, corner[1], out) + (1 - landed) * from[1];
      el.style.transform =
        `translate(${x + centre}px,${y + centre}px) rotate(${(1 - landed) * from[2]}deg) ` +
        `translate(${-centre}px,${-centre}px) scale(${scale})`;
      el.style.opacity = String(Math.min(1, landed * 2.5));
    });

    this.letters.forEach((el, i) => {
      const leave = 0.62 + (3 - i) * 0.012;
      const shown =
        part(p, 0.4 + i * 0.025, 0.5 + i * 0.025, 'out') * (1 - part(p, leave, leave + 0.05, 'in'));
      el.style.transform = `translate(${640 - 780 * beside}px,${390 - 240 * beside + (1 - shown) * 70}px) scale(${beside})`;
      el.style.opacity = String(shown);
    });

    const x = mix(FRAME_WIDTH / 2, FRAME_EDGE, out);
    const y = mix(FRAME_HEIGHT / 2, FRAME_EDGE, out);
    this.window.setAttribute('x', String(x));
    this.window.setAttribute('y', String(y));
    this.window.setAttribute('width', String(FRAME_WIDTH - 2 * x));
    this.window.setAttribute('height', String(FRAME_HEIGHT - 2 * y));
    this.figure.toggleAttribute('data-open', out > 0.9);
  }
}
