/**
 * The two-minute explainer in one list: every scene, the part of the voice it plays and the
 * moments inside that line at which things appear. The video, its sound and the test read it.
 *
 * The voice was made with ElevenLabs in four long takes (A to D) and an end line. `from` and `to`
 * are seconds inside a take, cut between words; `beats` are seconds inside the scene's own line,
 * found from the short pauses in the voice. If the voice is made again, measure these again.
 *
 * Noor Garments, Gul Boutique and every name and amount in the video are made up.
 */
export const FPS = 30;
/** Frames in which a scene opens over the one before. */
export const WIPE = 12;
/** Frames between a scene being in and its line starting. The first scene waits for its logo. */
export const LEAD = 4;
const FIRST_LEAD = 18;
/** Frames after a line before the next scene starts to open. */
export const TAIL = 12;

/**
 * The sung "tu-tu-tu... done!" that plays when a job finishes: frames of its three "tu"s and of
 * "done!", counted from the start of the stinger, and the frames it adds to its scene.
 */
export const DONE = { tu: [3, 11, 19], hit: 30, gap: 4, frames: 44 };

export type Part = 'A' | 'B' | 'C' | 'D' | 'end';

export interface Scene {
  key:
    | 'intro'
    | 'mess'
    | 'together'
    | 'setup'
    | 'contacts'
    | 'crm'
    | 'sales'
    | 'inventory'
    | 'purchase'
    | 'accounting'
    | 'pos'
    | 'manufacturing'
    | 'team'
    | 'website'
    | 'home'
    | 'ai'
    | 'safe'
    | 'exIntro'
    | 'exOrder'
    | 'exMake'
    | 'exShip'
    | 'exHome'
    | 'end';
  part: Part;
  /** Seconds inside the take. */
  from: number;
  to: number;
  /** What the voice says, also shown as the subtitle. */
  voice: string;
  /** Seconds inside the line at which something on screen should land. */
  beats?: Record<string, number>;
  /** When the job in this scene is finished: which "done" take sings, and the word on the badge. */
  done?: { take: 0 | 1 | 2; label: string };
}

export const SCENES: Scene[] = [
  {
    key: 'intro',
    part: 'A',
    from: 0,
    to: 4.12,
    voice: 'Hi! Meet Oboo, your whole business in one place.',
    beats: { meet: 0.84, whole: 1.88 },
  },
  {
    key: 'mess',
    part: 'A',
    from: 4.12,
    to: 10.36,
    voice:
      'Orders on WhatsApp, stock in a notebook, accounts in a spreadsheet… and nothing talks to each other.',
    beats: { chat: 0.05, notebook: 1.2, sheet: 2.18, nothing: 4.34 },
  },
  {
    key: 'together',
    part: 'A',
    from: 10.36,
    to: 16.84,
    voice: 'Oboo brings it all together: thirteen apps, one system. Enter it once, and every app knows.',
    beats: { apps: 2.0, system: 2.9, enter: 4.04, knows: 5.3 },
  },
  {
    key: 'setup',
    part: 'A',
    from: 16.84,
    to: 20.72,
    voice: "Pick your business, drag in the apps you need, and you're ready in minutes.",
    beats: { pick: 0.3, drag: 1.1, ready: 2.4 },
    done: { take: 0, label: 'Ready!' },
  },
  {
    key: 'contacts',
    part: 'B',
    from: 0,
    to: 4.14,
    voice: 'Contacts and Products keep every customer and item in one list.',
    beats: { customer: 1.3, item: 2.4 },
  },
  {
    key: 'crm',
    part: 'B',
    from: 4.14,
    to: 9.32,
    voice: 'CRM puts every deal on a board. Drag it forward, all the way to won!',
    beats: { board: 1.18, drag: 2.8, won: 3.72 },
    done: { take: 1, label: 'Deal won!' },
  },
  {
    key: 'sales',
    part: 'B',
    from: 9.32,
    to: 14.28,
    voice: 'Sales turns it into a quote, then an order, sent as a PDF in one tap.',
    beats: { quote: 0.9, order: 1.7, send: 2.58, tap: 3.7 },
  },
  {
    key: 'inventory',
    part: 'B',
    from: 14.28,
    to: 19.3,
    voice: 'Inventory updates your stock by itself, and warns you before anything runs out.',
    beats: { stock: 1.58, warn: 2.5 },
  },
  {
    key: 'purchase',
    part: 'B',
    from: 19.3,
    to: 22.36,
    voice: 'Purchase reorders from your suppliers, bill included.',
    beats: { order: 0.4, bill: 2.0 },
  },
  {
    key: 'accounting',
    part: 'B',
    from: 22.36,
    to: 26.8,
    voice: 'Accounting sends invoices, records payments, and keeps your books balanced.',
    beats: { invoice: 0.8, paid: 1.6, balanced: 2.7 },
  },
  {
    key: 'pos',
    part: 'C',
    from: 0,
    to: 3.96,
    voice: 'Point of Sale takes cash or card at the counter, in seconds.',
    beats: { card: 1.4, done: 2.6 },
  },
  {
    key: 'manufacturing',
    part: 'C',
    from: 3.96,
    to: 8.94,
    voice: 'Manufacturing turns raw material into finished products, with your own recipes.',
    beats: { raw: 1.2, finished: 2.34, recipe: 2.74 },
  },
  {
    key: 'team',
    part: 'C',
    from: 8.94,
    to: 13.965,
    voice: 'Employees, Projects and Helpdesk keep your team, tasks and customers on track.',
    beats: { projects: 0.72, helpdesk: 1.5, track: 3.6 },
  },
  {
    key: 'website',
    part: 'C',
    from: 13.965,
    to: 18.76,
    voice: 'And drag blocks to build your own website. Every message becomes a new deal!',
    beats: { drag: 0.5, message: 2.55, deal: 3.6 },
  },
  {
    key: 'home',
    part: 'C',
    from: 18.76,
    to: 23.0,
    voice: 'Your home screen shows sales, money owed and low stock, at a glance.',
    beats: { sales: 1.2, owed: 1.9, low: 2.5 },
  },
  {
    key: 'ai',
    part: 'C',
    from: 23.0,
    to: 28.045,
    voice: 'Or just ask: "Aaj ki sale kitni hai?" Oboo answers from your own figures.',
    beats: { ask: 1.12, answer: 2.64 },
  },
  {
    key: 'safe',
    part: 'C',
    from: 28.045,
    to: 32.4,
    voice: "And each company's data stays locked apart, with roles and two-step sign-in.",
    beats: { locked: 1.4, roles: 2.35, code: 3.2 },
  },
  {
    key: 'exIntro',
    part: 'D',
    from: 0,
    to: 3.72,
    voice: "Now, let's watch a clothing manufacturer run on Oboo!",
    beats: { maker: 1.2 },
  },
  {
    key: 'exOrder',
    part: 'D',
    from: 3.72,
    to: 9.24,
    voice: "A boutique orders two hundred kurtas. The deal becomes a quote, and it's confirmed.",
    beats: { kurtas: 1.2, deal: 2.76, quote: 3.6, confirmed: 4.4 },
    done: { take: 2, label: 'Order booked!' },
  },
  {
    key: 'exMake',
    part: 'D',
    from: 9.24,
    to: 13.95,
    voice: 'Manufacturing uses the fabric, makes all the kurtas, and updates the stock.',
    beats: { fabric: 0.9, make: 1.9, stock: 3.3 },
    done: { take: 1, label: '200 kurtas made!' },
  },
  {
    key: 'exShip',
    part: 'D',
    from: 13.95,
    to: 17.8,
    voice: 'The kurtas ship, the invoice goes out, and the money comes in.',
    beats: { ship: 0.1, invoice: 1.11, money: 2.4 },
  },
  {
    key: 'exHome',
    part: 'D',
    from: 17.8,
    to: 21.04,
    voice: 'Books balanced, and the whole month on one screen.',
    beats: { month: 1.2 },
  },
  {
    key: 'end',
    part: 'end',
    from: 0,
    to: 5.56,
    voice: 'Oboo. One place for your whole business. Du-du-du-du-du!',
    beats: { line: 1.2, du: 3.56 },
  },
];

/** Seconds after `du` at which each of the five sung "du"s starts. */
export const DU_STEPS = [0, 0.26, 0.52, 0.76, 1.02];
/** Frames the last scene stays after its line, with the logo and the made-up note. */
const END_HOLD = 45;

export const frames = (seconds: number) => Math.round(seconds * FPS);
export const lineFrames = (scene: Scene) => frames(scene.to - scene.from);
const leadOf = (i: number) => (i === 0 ? FIRST_LEAD : LEAD);

/** Frames each scene is on screen once it is in (its wipe comes before, over the scene before). */
export const sceneLength = (scene: Scene, i: number) =>
  leadOf(i) +
  lineFrames(scene) +
  (scene.done ? DONE.gap + DONE.frames : 0) +
  (i === SCENES.length - 1 ? END_HOLD : TAIL);

export const STARTS = SCENES.map((_, i) =>
  SCENES.slice(0, i).reduce((sum, s, j) => sum + sceneLength(s, j), 0),
);
export const TOTAL_FRAMES = SCENES.reduce((sum, s, i) => sum + sceneLength(s, i), 0);

/** Where a scene's own frames start: with its wipe, before the scene before it ends. */
export const sceneFrom = (i: number) => STARTS[i] - (i === 0 ? 0 : WIPE);
/** The frame of its own (counted from its wipe) at which a scene's line starts. */
export const speakAt = (i: number) => (i === 0 ? 0 : WIPE) + leadOf(i);
/** The frame of its own at which a scene's "done" stinger starts, if it has one. */
export const doneAt = (i: number) => speakAt(i) + lineFrames(SCENES[i]) + DONE.gap;

/** Every beat of a scene as a frame of its own. */
export function beatFrames(i: number): Record<string, number> {
  const scene = SCENES[i];
  return Object.fromEntries(
    Object.entries(scene.beats ?? {}).map(([name, seconds]) => [name, speakAt(i) + frames(seconds)]),
  );
}

/** The made-up businesses of the example. */
export const MAKER = 'Noor Garments';
export const BOUTIQUE = 'Gul Boutique';
export const KURTAS = 200;
export const KURTA_PRICE = 12;
export const dollars = (n: number) => '$' + n.toLocaleString('en-US');
