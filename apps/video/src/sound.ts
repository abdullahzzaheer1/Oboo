/**
 * The sound of the video besides the voice: a short effect when something moves in, and
 * energetic music under everything that steps back while the voice speaks.
 *
 * The files come from ElevenLabs and are not kept in git. public/sound/sound.json says which
 * ones are there; an effect without a file is skipped. Each prompt below is how its sound was
 * asked for, so it can be made again.
 */
import { FPS, SCENES, TOTAL_FRAMES, sceneFrom, voiceFrom, type Scene } from './story';

export const EFFECTS = {
  whoosh: 'Soft airy whoosh, quick smooth swipe, light and clean',
  pop: 'Soft bubbly pop, short clean transient, playful app interface sound',
  ding: 'Bright cheerful success chime, two rising bell notes, clean and warm',
  click: 'Crisp short button click, clean soft plastic tap, close-mic',
  coin: 'Single coin dropping onto a pile of coins, bright metallic clink',
  stamp:
    'Punchy rubber stamp slammed down hard on paper on a wooden desk, loud close-mic thump with a crisp paper slap',
  shimmer: 'Magical sparkle shimmer, light glittering chime rising, short and bright',
} as const;
export type Effect = keyof typeof EFFECTS;

/**
 * The take is 30 s with a rising intro; the beat comes in 3.9 s into it. music.mp3 starts 1.3 s
 * into the take, so the beat lands on the first wipe, 2.6 s into the video.
 */
export const MUSIC =
  'Energetic but refined modern technology music for a product innovation video. Driving ' +
  'electronic beat around 124 BPM with crisp hi-hats and a tight kick, pulsing synth bass, ' +
  'shimmering arpeggiated synths and airy pads. Optimistic, forward-moving and polished, clean and ' +
  'tasteful rather than aggressive, leaving room for a voice on top. A very short intro that builds ' +
  'within two seconds, steady momentum with a small lift in the middle, and a clean final hit at ' +
  'the very end.';

/** What public/sound/sound.json lists: paths inside public/. */
export interface Sound {
  music?: string;
  effects: Partial<Record<Effect, string>>;
}

export interface Cue {
  /** Frame of the scene, counted like src/scenes.tsx: from the start of its wipe. */
  at: number;
  effect: Effect;
  /** 0 to 1. */
  volume?: number;
}

const wipe: Cue = { at: 0, effect: 'whoosh' };

/** When each effect plays. A pop comes a frame or two after its element starts to grow. */
export const CUES: Record<Scene['key'], Cue[]> = {
  logo: [
    { at: 2, effect: 'whoosh', volume: 0.35 }, // the coloured threads
    { at: 16, effect: 'pop' }, // the logo's pieces meet
    { at: 34, effect: 'shimmer', volume: 0.45 }, // the name writes itself
  ],
  message: [
    wipe, // and the phone slides up
    { at: 17, effect: 'pop', volume: 0.4 }, // the fabric picture
    { at: 27, effect: 'pop' }, // the message
    { at: 31, effect: 'whoosh', volume: 0.35 }, // the deals board
    { at: 61, effect: 'pop' }, // the new deal
  ],
  quote: [
    wipe, // and the quotation drops in
    { at: 21, effect: 'pop', volume: 0.4 }, // the fabric
    { at: 45, effect: 'pop' }, // the Accept button
    { at: 77, effect: 'click' }, // the tap
    { at: 81, effect: 'ding' }, // Confirmed
  ],
  stock: [
    wipe,
    // The rolls on the rack, one after another.
    { at: 3, effect: 'pop', volume: 0.35 },
    { at: 7, effect: 'pop', volume: 0.35 },
    { at: 11, effect: 'pop', volume: 0.35 },
    { at: 15, effect: 'pop', volume: 0.35 },
    { at: 19, effect: 'pop' }, // the stock card
    { at: 23, effect: 'whoosh', volume: 0.4 }, // the van drives in
    { at: 41, effect: 'whoosh', volume: 0.3 }, // the roll goes into the van
    { at: 65, effect: 'pop', volume: 0.4 }, // and lands
    { at: 100, effect: 'whoosh' }, // the van leaves
  ],
  invoice: [
    wipe,
    { at: 17, effect: 'whoosh', volume: 0.35 }, // the invoice slides in
    { at: 43, effect: 'pop', volume: 0.3 }, // Due in 15 days
    { at: 58, effect: 'whoosh' }, // the envelope flies off
  ],
  payment: [
    wipe,
    { at: 9, effect: 'coin' }, // three coins land
    { at: 17, effect: 'coin' },
    { at: 25, effect: 'coin' },
    { at: 40, effect: 'stamp' }, // PAID
    { at: 62, effect: 'ding' }, // the scale balances
  ],
  home: [
    wipe, // and the home screen slides up
    // The sales bars grow one after another.
    ...Array.from({ length: 7 }, (_, i): Cue => ({ at: 26 + i * 4, effect: 'pop', volume: 0.3 })),
    { at: 41, effect: 'whoosh', volume: 0.3 }, // Unpaid invoices
    { at: 53, effect: 'whoosh', volume: 0.3 }, // Running low
  ],
  end: [
    wipe,
    { at: 14, effect: 'pop' }, // the logo's pieces meet
    { at: 22, effect: 'shimmer', volume: 0.45 }, // the name writes itself
  ],
};

/** How loud an effect plays when its cue gives no volume. */
export const EFFECT_VOLUME = 0.5;

/**
 * The music: under the voice, lower still while she speaks, in and out gently. The music file
 * is about 10 dB louder than the voice, so these keep it some 12 dB under the voice while she
 * speaks and 4 dB under it in between.
 */
export const MUSIC_VOLUME = { open: 0.25, underVoice: 0.1 };
const RAMP = 8;

/** The frames in which the voice speaks: [from, to) for every clip. */
export type Spans = [number, number][];

/**
 * How loud the music is at a frame of the video. It dips under the voice with a short ramp,
 * fades in over the first half second and out over the last.
 */
export function musicVolume(frame: number, voice: Spans): number {
  let duck = 0;
  for (const [from, to] of voice) {
    const into = (frame - (from - RAMP)) / RAMP;
    const out = (to + RAMP - frame) / RAMP;
    duck = Math.max(duck, Math.min(1, into, out));
  }
  const level = MUSIC_VOLUME.open + (MUSIC_VOLUME.underVoice - MUSIC_VOLUME.open) * Math.max(0, duck);
  const edge = Math.min(1, frame / 15, (TOTAL_FRAMES - frame) / 20);
  return level * Math.max(0, edge);
}

/** The frames in which each voice clip plays, from the clip lengths in seconds. */
export function voiceSpans(seconds: Partial<Record<Scene['key'], number>>): Spans {
  return SCENES.flatMap((scene, i): Spans => {
    const length = seconds[scene.key];
    return length === undefined ? [] : [[voiceFrom(i), voiceFrom(i) + Math.round(length * FPS)]];
  });
}

/** Every cue as a frame of the whole video. */
export const allCues = () =>
  SCENES.flatMap((scene, i) =>
    CUES[scene.key].map((cue) => ({ ...cue, scene: scene.key, frame: sceneFrom(i) + cue.at })),
  );
