/**
 * The scripts for the homepage films. Names such as '.truck' are classes in the drawings in ../art.
 * Numbers are, in order: the second a move starts, then how many seconds it takes.
 */
import type { Timeline } from './timeline';

interface Film {
  /** Seconds in one loop. */
  length: number;
  /** The second that tells the story in one picture, for people who prefer less motion. */
  still: number;
  script: (f: Timeline) => void;
}

const whole = (value: number) => String(Math.round(value));
const wholeDollars = (value: number) => '$' + Math.round(value).toLocaleString('en-US');

/** When each step of the sale starts. The last number is the closing scene. */
export const SALE_STEPS = { deal: 0, quote: 4.6, delivery: 9, invoice: 14, payment: 18.4, end: 22.8 };

function sale(f: Timeline) {
  const { deal, quote, delivery, invoice, payment, end } = SALE_STEPS;
  [deal, quote, delivery, invoice, payment, end].forEach((at, i) => {
    const scene = `.scene-${i + 1}`;
    if (i > 0) {
      f.set(scene, { x: 1230 }).to(scene, { x: 0 }, at, 0.75);
      f.to(`.scene-${i}`, { x: -420 }, at, 0.75);
    }
    f.set(`${scene} .caption`, { x: -60, opacity: 0 });
    f.to(`${scene} .caption`, { x: 0, opacity: 1 }, at + 0.35, 0.6, 'out');
  });
  const flash = (scene: number, at: number) =>
    f
      .set(`.scene-${scene} .burst`, { scale: 0.5, opacity: 0 })
      .to(`.scene-${scene} .burst`, { opacity: 1, scale: 1 }, at, 0.22, 'out')
      .to(`.scene-${scene} .burst`, { opacity: 0, scale: 1.3 }, at + 0.22, 0.38, 'linear');

  // 1. A question becomes a deal, and the deal is dragged to Won.
  f.pop('.customer', 0.3).pop('.question', 0.75);
  f.set('.column', { y: 560 }).to('.column', { y: 0 }, 0.35, 0.7, 'out', 0.12);
  f.to('.question', { x: 400, y: 80, scale: 0.4 }, 1.9, 0.55).to('.question', { opacity: 0 }, 2.4, 0.08);
  f.pop('.deal', 2.38).set('.hand', { x: 360, y: 320, opacity: 0 });
  f.to('.hand', { opacity: 1 }, 2.5, 0.2, 'linear').to('.hand', { x: 0, y: 0 }, 2.5, 0.5, 'out');
  f.to('.deal', { x: 424, rotate: 5 }, 3.1, 0.75).to('.hand', { x: 424 }, 3.1, 0.75);
  f.to('.deal', { rotate: 0 }, 3.8, 0.3, 'back').to('.hand', { x: 520, y: 260, opacity: 0 }, 4, 0.5, 'in');
  flash(1, 3.85);

  // 2. The quotation fills in and is stamped.
  f.set('.sheet', { y: 620, rotate: -4 }).to('.sheet', { y: 0, rotate: 0 }, 4.95, 0.75, 'out');
  f.set('.row', { x: -50, opacity: 0 }).to('.row', { x: 0, opacity: 1 }, 5.6, 0.45, 'out', 0.28);
  f.count('.total', 0, 585, 6.2, 0.9);
  f.set('.stamp', { y: -660 }).to('.stamp', { y: 0 }, 7.2, 0.3, 'in').to('.stamp', { y: -660 }, 7.75, 0.55);
  f.to('.sheet', { scale: 0.965 }, 7.48, 0.08, 'out').to('.sheet', { scale: 1 }, 7.6, 0.4, 'back');
  f.set('.confirmed', { opacity: 0 }).to('.confirmed', { opacity: 1 }, 7.48, 0.02, 'linear');
  flash(2, 7.5);

  // 3. The mugs are packed. Six of the fifteen drawn leave, as 40 of 100 do.
  f.set('.truck', { x: 560 }).to('.truck', { x: 0 }, 9.7, 1.1, 'out');
  f.all('.leaving').forEach((mug, i) => {
    f.hop(mug, Number(mug.dataset.x), Number(mug.dataset.y), 150, 10 + i * 0.17, 0.62);
    f.to(mug, { opacity: 0 }, 10.6 + i * 0.17, 0.04, 'linear');
  });
  f.count('.in-stock', 100, 60, 10.2, 1.4, whole);
  f.set('.lid', { opacity: 0, y: -30 }).to('.lid', { opacity: 1, y: 0 }, 11.65, 0.25, 'out');
  f.hop('.crate', 245, -58, 130, 12, 0.6);
  f.to('.truck', { y: 8 }, 12.58, 0.08, 'out').to('.truck', { y: 0 }, 12.66, 0.25, 'back');
  f.to('.truck', { x: 640 }, 13, 1.05, 'in').to('.crate', { x: 885 }, 13, 1.05, 'in');
  f.to('.truck .wheel', { rotate: 900 }, 13, 1.05, 'in');

  // 4. The invoice copies the order line by line.
  f.set('.order', { y: 640 }).to('.order', { y: 0 }, 14.3, 0.7, 'out');
  f.set('.invoice', { x: 580 }).to('.invoice', { x: 0 }, 14.45, 0.7, 'out');
  f.hop('.line', 470, 0, 90, 15.3, 0.7, 0.28).count('.due', 0, 585, 16.3, 0.7).pop('.posted', 17.2);

  // 5. The payment levels the scale.
  f.set('.coin', { y: -420, opacity: 0 }).to('.coin', { opacity: 1 }, 19.2, 0.05, 'linear', 0.22);
  f.to('.coin', { y: 0 }, 19.2, 0.5, 'in', 0.22);
  f.set('.beam', { rotate: -13 })
    .to('.beam', { rotate: 4 }, 20.5, 0.45)
    .to('.beam', { rotate: 0 }, 20.95, 0.6, 'back');
  f.set('.hang', { rotate: 13 })
    .to('.hang', { rotate: -4 }, 20.5, 0.45)
    .to('.hang', { rotate: 0 }, 20.95, 0.6, 'back');
  f.pop('.paid', 21.1);
  flash(5, 21.35);

  // 6. All five steps on one thread, then back to the first scene.
  f.set('.join', { drawn: 0 }).to('.join', { drawn: 1 }, 23.5, 1.1).pop('.bead', 23.4, 0.2);
  f.set('.say', { y: 40, opacity: 0 }).to('.say', { y: 0, opacity: 1 }, 24.5, 0.6, 'out', 0.25);
  f.set('.again', { x: 1230 }).to('.again', { x: 0 }, 27.1, 0.75).to('.scene-6', { x: -420 }, 27.1, 0.75);
}

function crm(f: Timeline) {
  const columnX = [270, 600, 930] as const;
  const slotY = [474, 560, 646] as const;
  const value = [120, 900, 500, 180];
  const totals = [0, 0, 0];
  const add = (column: number, amount: number, at: number) => {
    const before = totals[column]!;
    totals[column] = before + amount;
    f.count(`.total-${column}`, before, before + amount, at, 0.35, wholeDollars);
  };
  const cards = f.all('.card');
  const enquiries = f.all('.enquiry');

  f.set('.magnet', { y: -320 }).to('.magnet', { y: 0 }, 0.1, 0.7, 'back');
  f.set('.stage', { y: 360 }).to('.stage', { y: 0 }, 0.2, 0.6, 'out', 0.1);

  // Each enquiry is pulled to the magnet, turns into a card and drops into New: [second, slot].
  [[0.9, 0] as const, [1.8, 1] as const, [2.7, 2] as const, [5.3, 1] as const].forEach(([at, slot], i) => {
    const enquiry = enquiries[i]!;
    const card = cards[i]!;
    const x = Number(enquiry.dataset.x);
    f.set(enquiry, { x, y: Number(enquiry.dataset.y), opacity: 0, rotate: x < 0 ? -12 : 12 });
    f.to(enquiry, { opacity: 1 }, at, 0.1, 'linear').to(
      enquiry,
      { x: 0, y: 0, scale: 0.5, rotate: 0 },
      at,
      0.7,
      'in',
    );
    f.to(enquiry, { opacity: 0 }, at + 0.68, 0.06, 'linear');
    f.set(card, { x: 600, y: 320, scale: 0.5, opacity: 0 }).to(
      card,
      { opacity: 1 },
      at + 0.68,
      0.06,
      'linear',
    );
    f.to(card, { scale: 1 }, at + 0.74, 0.5, 'out').to(
      card,
      { x: columnX[0], y: slotY[slot] },
      at + 0.78,
      0.55,
    );
    f.to('.magnet', { y: 12 }, at + 0.62, 0.1, 'out').to('.magnet', { y: 0 }, at + 0.72, 0.25, 'out');
    if (i < 3) add(0, value[i]!, at + 1.15);
  });

  // Two cards move to Talking, and one of them is won.
  const drag = (card: SVGElement, x: number, y: number, at: number) => {
    f.to(card, { rotate: 5, scale: 1.06 }, at, 0.15, 'out').to(card, { x, y }, at + 0.1, 0.55);
    f.to(card, { rotate: 0, scale: 1 }, at + 0.62, 0.25, 'back');
  };
  drag(cards[2]!, columnX[1], slotY[0], 4.1);
  add(0, -500, 4.2);
  add(1, 500, 4.6);
  drag(cards[1]!, columnX[1], slotY[1], 4.8);
  add(0, -900, 4.9);
  add(1, 900, 5.3);
  add(0, value[3]!, 6.45);
  drag(cards[2]!, columnX[2], slotY[0], 6.7);
  add(1, -500, 6.8);
  add(2, 500, 7.2);
  f.to(cards[1]!, { y: slotY[0] }, 7.25, 0.4);
  f.all('.confetti').forEach((bit, i) => {
    const angle = (i / 11) * Math.PI - Math.PI;
    const x = Math.cos(angle) * 210;
    const y = Math.sin(angle) * 210;
    f.set(bit, { opacity: 0 }).to(bit, { opacity: 1 }, 7.3, 0.04, 'linear');
    f.to(bit, { x, y, rotate: i * 80 }, 7.3, 0.7, 'out').to(bit, { y: y + 130, opacity: 0 }, 7.95, 0.6, 'in');
  });

  f.to('.card', { opacity: 0 }, 9.1, 0.25, 'linear');
  f.to('.stage', { y: 360 }, 9.15, 0.45, 'in', 0.05).to('.magnet', { y: -320 }, 9.15, 0.45, 'in');
}

function inventory(f: Timeline) {
  // The lorry needs 30 plates and the shelf has 12, so the barrier stays down.
  f.pop('.plate', 0.2, 0.04).pop('.panel', 0.5);
  f.set('.lorry', { x: -520 })
    .to('.lorry', { x: 0 }, 0.9, 1.1, 'out')
    .to('.lorry .wheel', { rotate: 720 }, 0.9, 1.1, 'out');
  f.pop('.need', 2).set('.red', { opacity: 0.25 }).set('.green', { opacity: 0.25 });
  f.to('.red', { opacity: 1 }, 2.5, 0.1, 'linear').pop('.stop', 2.6);
  f.to('.lorry', { x: 10 }, 2.6, 0.06, 'linear').to('.lorry', { x: -8 }, 2.66, 0.08, 'linear');
  f.to('.lorry', { x: 0 }, 2.74, 0.1, 'linear');

  // Eighteen more arrive.
  f.set('.drop', { y: -680 })
    .to('.drop', { y: 0 }, 4.3, 0.75, 'in')
    .to('.drop', { scale: 0.94 }, 5.05, 0.08, 'out');
  f.to('.drop', { scale: 1 }, 5.13, 0.3, 'back').to('.drop', { opacity: 0 }, 5.6, 0.2, 'linear');
  f.pop('.more', 5.5, 0.04).count('.on-shelf', 12, 30, 5.5, 0.8, whole);

  // The barrier opens and the lorry leaves with all 30.
  f.to('.stop', { scale: 0, opacity: 0 }, 6.2, 0.25, 'in').pop('.go', 6.4);
  f.to('.red', { opacity: 0.25 }, 6.4, 0.1, 'linear').to('.green', { opacity: 1 }, 6.4, 0.1, 'linear');
  f.to('.barrier', { rotate: -78 }, 6.6, 0.6);
  f.to('.plate, .more', { scale: 0, opacity: 0 }, 7.2, 0.2, 'in', 0.015).count(
    '.on-shelf',
    30,
    0,
    7.2,
    0.7,
    whole,
  );
  f.to('.lorry', { x: 820 }, 7.3, 1.5, 'in').to('.lorry .wheel', { rotate: 1900 }, 7.3, 1.5, 'in');
  f.to('.barrier', { rotate: 0 }, 9, 0.5)
    .to('.go', { opacity: 0 }, 9, 0.3, 'linear')
    .to('.panel', { scale: 0 }, 9.35, 0.25, 'in');
}

function accounting(f: Timeline) {
  f.set('.book', { y: 480 }).to('.book', { y: 0 }, 0.1, 0.8, 'out');
  const post = (entry: string, from: number, at: number) =>
    f
      .set(entry, { opacity: 0, y: from, scale: 0.8 })
      .to(entry, { opacity: 1 }, at, 0.08, 'linear', 0.22)
      .to(entry, { y: 0, scale: 1 }, at, 0.55, 'inOut', 0.22);

  // An invoice lands on both pages with the same total.
  f.set('.bill', { x: -780, y: -60, rotate: -18 }).to('.bill', { x: 0, y: 0, rotate: -4 }, 1, 0.7, 'out');
  post('.entry-1', -250, 1.9);
  f.count('.debit', 0, 585, 2.6, 0.6).count('.credit', 0, 585, 2.6, 0.8).pop('.balanced', 3.5);
  f.to('.bill', { x: 120, y: -420, rotate: 12 }, 3.9, 0.6, 'in');

  // A payment does the same.
  f.set('.cash', { x: 820, y: -60, rotate: 16 }).to('.cash', { x: 0, y: 0, rotate: 4 }, 4.5, 0.7, 'out');
  f.to('.balanced', { scale: 0 }, 5, 0.2, 'in');
  post('.entry-2', -330, 5.3);
  f.count('.debit', 585, 785, 6, 0.5)
    .count('.credit', 585, 785, 6, 0.6)
    .to('.balanced', { scale: 1 }, 6.7, 0.5, 'back');
  f.to('.cash', { x: 60, y: -420, rotate: -10 }, 7.2, 0.6, 'in');

  f.to('.entry-1, .entry-2', { opacity: 0 }, 9.2, 0.35, 'linear').to(
    '.balanced',
    { scale: 0 },
    9.2,
    0.3,
    'in',
  );
  f.to('.book', { y: 480 }, 9.35, 0.4, 'in');
}

function setup(f: Timeline) {
  f.pop('.icon', 0.2, 0.06)
    .set('.window', { y: 60, opacity: 0 })
    .to('.window', { y: 0, opacity: 1 }, 0.3, 0.6, 'out');
  f.set('.cursor', { x: -200, y: 300, opacity: 0 }).to('.cursor', { opacity: 1 }, 0.9, 0.2, 'linear');

  // The cursor picks up four apps, one after the other.
  f.all('.drag').forEach((app, i) => {
    const at = 1.1 + i * 1.15;
    const read = (key: string) => Number(app.dataset[key]);
    const [x, y, cursorX, cursorY] = [read('x'), read('y'), read('cx'), read('cy')] as const;
    f.set(app, { opacity: 0 }).to('.cursor', { x: cursorX, y: cursorY }, at, 0.35);
    f.to(app, { opacity: 1 }, at + 0.35, 0.02, 'linear').to(
      app,
      { scale: 1.15, rotate: 7 },
      at + 0.35,
      0.15,
      'out',
    );
    f.to(app, { x, y }, at + 0.45, 0.55).to('.cursor', { x: cursorX + x, y: cursorY + y }, at + 0.45, 0.55);
    f.to(app, { scale: 1, rotate: 0 }, at + 1, 0.3, 'back');
    f.set(`.ripple-${i}`, { scale: 0.6, opacity: 0 }).to(
      `.ripple-${i}`,
      { opacity: 0.9, scale: 1 },
      at + 1,
      0.12,
      'out',
    );
    f.to(`.ripple-${i}`, { opacity: 0, scale: 1.5 }, at + 1.12, 0.4, 'out');
  });

  // The thread joins them and the workspace opens.
  f.set('.wire', { drawn: 0 })
    .to('.wire', { drawn: 1 }, 5.9, 0.9)
    .to('.cursor', { x: 560, y: 515 }, 5.9, 0.6);
  f.to('.open', { scale: 0.92 }, 6.6, 0.1, 'out')
    .to('.open', { scale: 1 }, 6.7, 0.35, 'back')
    .pop('.hello', 6.9);
  f.to('.cursor', { opacity: 0 }, 7, 0.3, 'linear');
  f.to('.drag', { scale: 1.12 }, 7, 0.18, 'out', 0.07).to('.drag', { scale: 1 }, 7.18, 0.35, 'back', 0.07);

  f.to('.drag, .hello', { opacity: 0, scale: 0.4 }, 9.4, 0.35, 'in').to(
    '.wire',
    { opacity: 0 },
    9.4,
    0.3,
    'linear',
  );
  f.to('.icon', { scale: 0 }, 9.5, 0.3, 'in').to('.window', { opacity: 0 }, 9.6, 0.25, 'linear');
}

export const FILMS = {
  sale: { length: 27.9, still: 3.5, script: sale },
  crm: { length: 9.7, still: 8.7, script: crm },
  inventory: { length: 9.7, still: 3.4, script: inventory },
  accounting: { length: 9.8, still: 8, script: accounting },
  setup: { length: 9.9, still: 7.8, script: setup },
} satisfies Record<string, Film>;
export type FilmName = keyof typeof FILMS;
