/** The strip under the headline: one order rides a belt through five rooms. Classes are in ../art/belt.svg. */
import { mix, part, type Timeline } from './timeline';

const ROOMS = [160, 480, 800, 1120, 1440] as const;
/** When the order leaves each room, and the second it reaches the next one. */
const RIDES = [
  [2.88, 3.96],
  [6.12, 7.2],
  [9.9, 10.98],
  [12.96, 14.04],
] as const;
const LAST_RIDE = [16.74, 18] as const;

export const BELT_LENGTH = LAST_RIDE[1];
export const BELT_WIDTH = 1600;
export const BELT_HEIGHT = 430;

export function beltScript(f: Timeline) {
  for (const mover of ['.ride', '.belt']) {
    f.set(mover, { x: -90 }).to(mover, { x: ROOMS[0] }, 0, 0.9);
    RIDES.forEach(([leave, arrive], i) => f.to(mover, { x: ROOMS[i + 1]! }, leave, arrive - leave));
    f.to(mover, { x: 1710 }, LAST_RIDE[0], LAST_RIDE[1] - LAST_RIDE[0]);
  }

  // What rides on the belt: a question, a deal, an order, a box, then the invoice and the tick on that box.
  const appear = (item: string, at: number) =>
    f
      .set(item, { opacity: 0, scale: 0.6 })
      .to(item, { opacity: 1 }, at, 0.07, 'linear')
      .to(item, { scale: 1 }, at, 0.3, 'back');
  const vanish = (item: string, at: number) => f.to(item, { opacity: 0 }, at, 0.01, 'linear');
  vanish('.item-question', 1.8);
  appear('.item-deal', 1.8);
  vanish('.item-deal', 5.04);
  appear('.item-order', 5.04);
  vanish('.item-order', 8.46);
  appear('.item-box', 8.39);
  appear('.item-invoice', 12.06);
  appear('.item-paid', 15.66);
  f.set('.burst', { opacity: 0, scale: 0.5 });
  for (const at of [1.8, 5.04, 8.46, 12.06, 15.66]) {
    f.to('.burst', { scale: 0.5 }, at - 0.02, 0.01).to('.burst', { opacity: 1, scale: 0.9 }, at, 0.09, 'out');
    f.to('.burst', { opacity: 0, scale: 1.25 }, at + 0.09, 0.31, 'linear');
  }

  // Each room's machine.
  f.to('.magnet', { y: 96 }, 1.08, 0.5).to('.magnet', { y: 0 }, 1.89, 0.54);
  f.to('.stamp', { y: 196 }, 4.41, 0.59, 'in').to('.stamp', { y: 0 }, 5.15, 0.61);
  f.set('.crane', { y: -140 }).to('.crane', { y: 0 }, 7.56, 0.83).to('.crane', { y: -140 }, 8.57, 0.79);
  f.to('.crane-box', { opacity: 0 }, 8.41, 0.02).to('.crane-box', { opacity: 1 }, 17.28, 0.36, 'linear');
  f.to('.stock-before', { opacity: 0 }, 8.64, 0.09).to('.stock-before', { opacity: 1 }, 17.46, 0.18);
  f.set('.stock-after', { opacity: 0 }).to('.stock-after', { opacity: 1 }, 8.64, 0.09);
  f.to('.stock-after', { opacity: 0 }, 17.46, 0.18);
  f.set('.printout', { y: -100 })
    .to('.printout', { y: 0 }, 11.16, 0.58)
    .to('.printout', { y: 44 }, 11.88, 0.18);
  f.to('.printout', { y: -100 }, 12.06, 0.01);
  f.set('.coin', { y: -190, opacity: 0 }).to('.coin', { opacity: 1 }, 14.22, 0.05, 'linear', 0.234);
  f.to('.coin', { y: 0 }, 14.22, 0.36, 'in', 0.234).to('.coin', { opacity: 0 }, 17.46, 0.36, 'linear');
  for (const [part, tilt] of [
    ['.beam', -11],
    ['.pan', 11],
  ] as const) {
    f.set(part, { rotate: tilt }).to(part, { rotate: tilt * -0.45 }, 14.76, 0.54);
    f.to(part, { rotate: tilt * 0.27 }, 15.3, 0.27).to(part, { rotate: 0 }, 15.57, 0.27);
    f.to(part, { rotate: tilt }, 17.46, 0.54);
  }
}

/** On a narrow screen the view follows the order. Returns the left edge of the view, in drawing units. */
export function beltView(time: number, width: number) {
  const edge = (x: number) => Math.min(BELT_WIDTH - width, Math.max(0, x - width / 2));
  let at = edge(ROOMS[0]);
  RIDES.forEach(([leave, arrive], i) => {
    at = mix(at, edge(ROOMS[i + 1]!), part(time, leave, arrive));
  });
  return mix(at, edge(ROOMS[0]), part(time, ...LAST_RIDE));
}
