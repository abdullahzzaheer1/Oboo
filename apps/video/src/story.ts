/**
 * The whole video in one list: how long each scene lasts and what the voice says in it.
 * The video, the voice script (scripts/voice.mjs) and the test all read this list.
 * Rang Textiles, Gul Boutique and every amount are made up.
 */
export const FPS = 30;

export interface Scene {
  key: 'logo' | 'message' | 'quote' | 'stock' | 'invoice' | 'payment' | 'home' | 'end';
  /** Seconds on screen. */
  seconds: number;
  /** What the voice says, also shown as the subtitle. */
  voice: string;
  /** How the voice should read the line, for the voice service. Not shown. */
  read?: string;
}

export const SCENES: Scene[] = [
  { key: 'logo', seconds: 3, voice: 'Meet Oboo.' },
  { key: 'message', seconds: 4, voice: 'A boutique wants 250 metres of printed lawn.' },
  { key: 'quote', seconds: 4, voice: "Send a quote in seconds. One tap, and it's confirmed." },
  { key: 'stock', seconds: 4, voice: 'The fabric ships, and your stock updates by itself.' },
  { key: 'invoice', seconds: 3.5, voice: 'The invoice copies the order. No typing twice.' },
  { key: 'payment', seconds: 3.5, voice: 'The money comes in, and your books balance.' },
  { key: 'home', seconds: 3.5, voice: 'And one screen shows how business is going.' },
  {
    key: 'end',
    seconds: 4.5,
    voice: 'Oboo. One place for your whole business. Du-du-du-du-du!',
    read: 'Oboo. One place for your whole business. [singing] Du-du-du-du-du!',
  },
];

export const frames = (seconds: number) => Math.round(seconds * FPS);

/** The first frame of every scene, and the total. */
export const STARTS = SCENES.map((_, i) => SCENES.slice(0, i).reduce((sum, s) => sum + frames(s.seconds), 0));
export const TOTAL_FRAMES = SCENES.reduce((sum, s) => sum + frames(s.seconds), 0);

/** Frames in which a scene opens over the one before. */
export const WIPE = 12;
/** Where a scene's own frames start: with its wipe, before the scene before it ends. */
export const sceneFrom = (i: number) => STARTS[i] - (i === 0 ? 0 : WIPE);
/**
 * Where a scene's voice line starts. Lines start when their scene is in, except the last,
 * which starts with the wipe so the sung du-du ends before the video does.
 */
export const voiceFrom = (i: number) => (i === SCENES.length - 1 ? sceneFrom(i) : STARTS[i]);

/** The made-up order that runs through every scene. */
export const ORDER = {
  seller: 'Rang Textiles',
  buyer: 'Gul Boutique',
  fabric: 'Printed lawn',
  metres: 250,
  price: 4,
  taxRate: 0.17,
  stockBefore: 1200,
};
export const SUBTOTAL = ORDER.metres * ORDER.price;
export const TAX = SUBTOTAL * ORDER.taxRate;
export const TOTAL = SUBTOTAL + TAX;
export const STOCK_AFTER = ORDER.stockBefore - ORDER.metres;

export const dollars = (n: number, cents = true) =>
  '$' +
  n.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
