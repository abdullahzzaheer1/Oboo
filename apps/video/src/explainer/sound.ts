/**
 * The explainer's sound besides the voice: an effect whenever something moves in, the sung
 * "tu-tu-tu... done!" when a job finishes, and music under everything that steps back while the
 * voice speaks. The files are made by scripts/explainer-audio.mjs and are not kept in git.
 */
import {
  DONE,
  FPS,
  SCENES,
  TOTAL_FRAMES,
  beatFrames,
  doneAt,
  frames,
  lineFrames,
  sceneFrom,
  speakAt,
  type Scene,
} from './story';

/** How each effect was asked for from ElevenLabs, so it can be made again. */
export const EFFECTS = {
  whoosh: 'Soft airy whoosh, quick smooth swipe, light and clean',
  pop: 'Soft bubbly pop, short clean transient, playful app interface sound',
  click: 'Crisp short mouse click, clean soft plastic tap, close-mic',
  ding: 'Bright cheerful success chime, two rising bell notes, clean and warm',
  coin: 'Single coin dropping onto a pile of coins, bright metallic clink',
  stamp:
    'Punchy rubber stamp slammed down hard on paper on a wooden desk, loud close-mic thump with a crisp paper slap',
  shimmer: 'Magical sparkle shimmer, light glittering chime rising, short and bright',
  register: 'Cash register drawer opening with a bright cha-ching bell, clean and cheerful',
  notify: 'Friendly phone message notification, soft two-tone pluck, modern and clean',
  riser: 'Short bright synth riser swoosh building up quickly, modern tech interface reveal',
} as const;
export type Effect = keyof typeof EFFECTS;

export const MUSIC =
  'Bright, innovative modern tech-pop instrumental for a startup product launch. Bouncy plucked ' +
  'synths, playful mallet melodies, crisp claps and a light punchy beat around 118 BPM, warm round ' +
  'sub bass and sparkling bell arpeggios. Fresh, inspiring and friendly with polished commercial ' +
  'production that leaves room for a voice-over. Soft two-second intro, builds into a confident ' +
  'groove, a lift halfway through, a short breakdown near the end, then a final uplifting section ' +
  'and a clean ending hit.';
/** The second of the music take at which its beat comes in, put on the first wipe. */
export const MUSIC_BEAT = 4;

/** What public/explainer/explainer.json lists: paths inside public/. */
export interface ExplainerAudio {
  voice: Partial<Record<Scene['part'], string>>;
  music?: string;
  effects: Partial<Record<Effect, string>>;
  /** The three "done" stingers. */
  done: string[];
}

export interface Cue {
  /** Frame of the scene, counted from the start of its wipe. */
  at: number;
  effect: Effect;
  /** 0 to 1. */
  volume?: number;
}

/** The beats of a scene as frames, its line's first frame and its stinger's. */
interface Moments {
  b: Record<string, number>;
  speak: number;
  done: number;
}
const wipe: Cue = { at: 0, effect: 'whoosh', volume: 0.35 };
const pops = (from: number, count: number, step: number, volume = 0.25): Cue[] =>
  Array.from({ length: count }, (_, i) => ({ at: from + i * step, effect: 'pop', volume }));

/** When each effect plays. A pop comes a frame or two after its element starts to grow. */
const CUES: Record<Scene['key'], (m: Moments) => Cue[]> = {
  intro: ({ b }) => [
    { at: 0, effect: 'riser', volume: 0.4 },
    { at: 6, effect: 'pop' },
    { at: 18, effect: 'shimmer', volume: 0.4 },
    ...pops(b.whole - 7, 13, 3, 0.16),
  ],
  mess: ({ b }) => [
    wipe,
    { at: b.chat + 1, effect: 'pop', volume: 0.35 },
    ...[0, 1, 2].map((i): Cue => ({ at: b.chat + 7 + i * 7, effect: 'notify', volume: 0.3 })),
    { at: b.notebook + 1, effect: 'pop', volume: 0.4 },
    { at: b.sheet + 1, effect: 'pop', volume: 0.4 },
    { at: b.nothing + 7, effect: 'stamp', volume: 0.35 },
    { at: b.nothing + 13, effect: 'stamp', volume: 0.35 },
  ],
  together: ({ b }) => [
    wipe,
    { at: 15, effect: 'pop', volume: 0.4 },
    ...Array.from({ length: 13 }, (_, i): Cue => ({
      at: b.apps - 12 + i * 2,
      effect: 'whoosh',
      volume: 0.1,
    })),
    { at: b.apps + 1, effect: 'pop', volume: 0.35 },
    { at: b.system, effect: 'shimmer', volume: 0.4 },
    { at: b.system + 1, effect: 'pop', volume: 0.35 },
    { at: b.enter + 3, effect: 'pop', volume: 0.45 },
    { at: b.knows, effect: 'whoosh', volume: 0.35 },
    { at: b.knows + 22, effect: 'ding', volume: 0.45 },
  ],
  setup: ({ b }) => [
    wipe,
    { at: b.pick + 2, effect: 'click', volume: 0.5 },
    ...[0, 1, 2].flatMap((k): Cue[] => [
      { at: b.drag + k * 14, effect: 'click', volume: 0.4 },
      { at: b.drag + k * 14 + 10, effect: 'pop', volume: 0.4 },
    ]),
  ],
  contacts: ({ b, speak }) => [
    wipe,
    { at: 11, effect: 'pop', volume: 0.4 },
    { at: speak + 1, effect: 'whoosh', volume: 0.25 },
    ...pops(b.customer - 9, 4, 5, 0.2),
    ...pops(b.item - 5, 4, 5, 0.2),
  ],
  crm: ({ b }) => [
    wipe,
    { at: 11, effect: 'pop', volume: 0.4 },
    { at: b.board - 8, effect: 'whoosh', volume: 0.3 },
    { at: b.board + 1, effect: 'pop', volume: 0.4 },
    { at: b.drag + 2, effect: 'click', volume: 0.45 },
    { at: b.drag + 3, effect: 'whoosh', volume: 0.25 },
    { at: b.drag + 13, effect: 'whoosh', volume: 0.25 },
    { at: b.won + 5, effect: 'whoosh', volume: 0.3 },
    { at: b.won + 12, effect: 'pop', volume: 0.45 },
  ],
  sales: ({ b }) => [
    wipe,
    { at: 11, effect: 'pop', volume: 0.4 },
    { at: b.quote - 5, effect: 'pop', volume: 0.4 },
    { at: b.order + 2, effect: 'whoosh', volume: 0.3 },
    { at: b.order + 5, effect: 'pop', volume: 0.35 },
    { at: b.send + 1, effect: 'pop', volume: 0.3 },
    { at: b.tap, effect: 'click', volume: 0.5 },
    { at: b.tap + 4, effect: 'whoosh', volume: 0.35 },
    { at: b.tap + 22, effect: 'notify', volume: 0.4 },
  ],
  inventory: ({ b, speak }) => [
    wipe,
    { at: 11, effect: 'pop', volume: 0.4 },
    { at: speak - 3, effect: 'whoosh', volume: 0.25 },
    { at: b.stock + 1, effect: 'pop', volume: 0.35 },
    ...[0, 6, 12, 18].map((f): Cue => ({ at: b.stock + 4 + f, effect: 'click', volume: 0.2 })),
    { at: b.warn + 1, effect: 'notify', volume: 0.5 },
  ],
  purchase: ({ b, speak }) => [
    wipe,
    { at: 11, effect: 'pop', volume: 0.4 },
    { at: speak + 1, effect: 'pop', volume: 0.4 },
    { at: b.order + 6, effect: 'whoosh', volume: 0.4 },
    { at: b.bill - 3, effect: 'whoosh', volume: 0.25 },
    { at: b.bill + 5, effect: 'ding', volume: 0.3 },
  ],
  accounting: ({ b, speak }) => [
    wipe,
    { at: 11, effect: 'pop', volume: 0.4 },
    { at: speak + 1, effect: 'pop', volume: 0.35 },
    { at: b.invoice + 2, effect: 'whoosh', volume: 0.4 },
    ...[0, 1, 2].map((i): Cue => ({ at: b.paid + 4 + i * 6, effect: 'coin', volume: 0.4 })),
    { at: b.paid + 10, effect: 'stamp', volume: 0.5 },
    { at: b.balanced + 20, effect: 'ding', volume: 0.45 },
  ],
  pos: ({ b, speak }) => [
    wipe,
    { at: 11, effect: 'pop', volume: 0.4 },
    { at: speak + 8, effect: 'click', volume: 0.45 },
    { at: speak + 18, effect: 'click', volume: 0.45 },
    { at: b.card - 8, effect: 'whoosh', volume: 0.3 },
    { at: b.done, effect: 'register', volume: 0.55 },
  ],
  manufacturing: ({ b, speak }) => [
    wipe,
    { at: 11, effect: 'pop', volume: 0.4 },
    { at: speak + 1, effect: 'pop', volume: 0.3 },
    { at: speak + 7, effect: 'pop', volume: 0.3 },
    ...[0, 7, 14, 21, 28].map((f): Cue => ({ at: b.raw + f, effect: 'click', volume: 0.18 })),
    ...pops(b.finished + 1, 3, 5, 0.35),
    { at: b.recipe, effect: 'shimmer', volume: 0.4 },
  ],
  team: ({ b, speak }) => [
    wipe,
    { at: 11, effect: 'pop', volume: 0.35 },
    { at: speak + 1, effect: 'whoosh', volume: 0.2 },
    { at: b.projects + 1, effect: 'whoosh', volume: 0.2 },
    ...[0, 1, 2].map((i): Cue => ({ at: b.projects + 14 + i * 12, effect: 'pop', volume: 0.3 })),
    { at: b.helpdesk + 1, effect: 'whoosh', volume: 0.2 },
    { at: b.track + 1, effect: 'ding', volume: 0.4 },
  ],
  website: ({ b }) => [
    wipe,
    { at: 11, effect: 'pop', volume: 0.4 },
    ...[0, 1, 2].flatMap((i): Cue[] => [
      { at: b.drag + 4 + i * 14, effect: 'click', volume: 0.35 },
      { at: b.drag + 12 + i * 14, effect: 'pop', volume: 0.4 },
    ]),
    { at: b.message + 1, effect: 'whoosh', volume: 0.3 },
    { at: b.deal + 1, effect: 'notify', volume: 0.45 },
  ],
  home: ({ b, speak }) => [
    wipe,
    { at: speak - 6, effect: 'whoosh', volume: 0.3 },
    ...pops(b.sales + 2, 7, 3, 0.2),
    { at: b.owed - 3, effect: 'whoosh', volume: 0.3 },
    { at: b.low - 3, effect: 'whoosh', volume: 0.3 },
  ],
  ai: ({ b, speak }) => [
    wipe,
    ...[0, 4, 8, 12, 16, 20, 24].map((f): Cue => ({ at: speak + 6 + f, effect: 'click', volume: 0.15 })),
    { at: b.ask + 14, effect: 'pop', volume: 0.4 },
    { at: b.answer, effect: 'shimmer', volume: 0.45 },
    { at: b.answer + 1, effect: 'notify', volume: 0.35 },
  ],
  safe: ({ b, speak }) => [
    wipe,
    { at: speak + 1, effect: 'whoosh', volume: 0.25 },
    ...[0, 1, 2].map((i): Cue => ({ at: b.locked + i * 6, effect: 'click', volume: 0.5 })),
    ...pops(b.roles + 1, 3, 5, 0.3),
    ...[0, 4, 8, 12, 16].map((f): Cue => ({ at: b.code - 4 + f, effect: 'click', volume: 0.15 })),
    { at: b.code + 18, effect: 'ding', volume: 0.45 },
  ],
  exIntro: ({ b, speak }) => [
    wipe,
    { at: 2, effect: 'riser', volume: 0.45 },
    { at: speak + 1, effect: 'pop', volume: 0.4 },
    { at: b.maker + 1, effect: 'pop', volume: 0.45 },
    { at: b.maker + 6, effect: 'shimmer', volume: 0.4 },
  ],
  exOrder: ({ b }) => [
    wipe,
    { at: 15, effect: 'whoosh', volume: 0.25 },
    { at: b.kurtas - 9, effect: 'notify', volume: 0.45 },
    { at: b.deal + 1, effect: 'pop', volume: 0.4 },
    { at: b.quote + 1, effect: 'pop', volume: 0.4 },
    { at: b.confirmed + 6, effect: 'stamp', volume: 0.55 },
  ],
  exMake: ({ b, speak }) => [
    wipe,
    { at: speak - 4, effect: 'whoosh', volume: 0.25 },
    { at: speak + 1, effect: 'pop', volume: 0.35 },
    ...[0, 6, 12, 18, 24, 30, 36].map((f): Cue => ({ at: b.fabric + f, effect: 'click', volume: 0.16 })),
    { at: b.make - 4, effect: 'whoosh', volume: 0.25 },
    ...pops(b.make + 8, 5, 9, 0.22),
    { at: b.stock + 1, effect: 'pop', volume: 0.45 },
  ],
  exShip: ({ b }) => [
    wipe,
    { at: 15, effect: 'pop', volume: 0.35 },
    { at: b.ship + 8, effect: 'whoosh', volume: 0.45 },
    { at: b.invoice, effect: 'whoosh', volume: 0.35 },
    { at: b.money - 3, effect: 'pop', volume: 0.35 },
    ...[0, 1, 2].map((i): Cue => ({ at: b.money + 16 + i * 6, effect: 'coin', volume: 0.4 })),
    { at: b.money + 30, effect: 'register', volume: 0.55 },
  ],
  exHome: ({ b, speak }) => [
    wipe,
    { at: speak - 6, effect: 'whoosh', volume: 0.3 },
    ...[0, 1, 2].map((i): Cue => ({ at: speak + 4 + i * 6, effect: 'whoosh', volume: 0.18 })),
    { at: speak + 17, effect: 'ding', volume: 0.45 },
    ...pops(b.month - 8, 6, 4, 0.16),
  ],
  end: ({ b }) => [
    wipe,
    { at: 16, effect: 'pop', volume: 0.5 },
    { at: 24, effect: 'shimmer', volume: 0.45 },
    { at: b.line, effect: 'whoosh', volume: 0.2 },
  ],
};

export const cuesOf = (i: number): Cue[] =>
  CUES[SCENES[i].key]({ b: beatFrames(i), speak: speakAt(i), done: SCENES[i].done ? doneAt(i) : -1 });

/** How loud an effect plays when its cue gives no volume. */
export const EFFECT_VOLUME = 0.45;

/** Every effect as a frame of the whole video. */
export const allCues = () =>
  SCENES.flatMap((scene, i) =>
    cuesOf(i).map((cue) => ({ ...cue, scene: scene.key, frame: sceneFrom(i) + cue.at })),
  );

/** The frames in which the voice speaks or sings, [from, to), over the whole video. */
export type Spans = [number, number][];
export const voiceSpans = (): Spans =>
  SCENES.flatMap((scene, i): Spans => {
    const from = sceneFrom(i) + speakAt(i);
    const spans: Spans = [[from, from + lineFrames(scene)]];
    if (scene.done) spans.push([sceneFrom(i) + doneAt(i), sceneFrom(i) + doneAt(i) + DONE.frames]);
    return spans;
  });

/**
 * The music take is about 7 dB louder than the voice. These keep it some 11 dB under her while she
 * speaks and 3 dB under in between, so it is heard, but every word stays clear in a big room.
 */
export const MUSIC_VOLUME = { open: 0.32, underVoice: 0.12 };
const RAMP = 8;

/** How loud the music is at a frame: under the voice, faded in at the start and out at the end. */
export function musicVolume(frame: number, voice: Spans): number {
  let duck = 0;
  for (const [from, to] of voice) {
    const into = (frame - (from - RAMP)) / RAMP;
    const out = (to + RAMP - frame) / RAMP;
    duck = Math.max(duck, Math.min(1, into, out));
  }
  const level = MUSIC_VOLUME.open + (MUSIC_VOLUME.underVoice - MUSIC_VOLUME.open) * Math.max(0, duck);
  const edge = Math.min(1, frame / 10, (TOTAL_FRAMES - frame) / 45);
  return level * Math.max(0, edge);
}

/** The frame of the video at which the music starts, so its beat comes in on the first wipe. */
export const MUSIC_FROM = Math.max(0, sceneFrom(1) - frames(MUSIC_BEAT));
export { FPS };
