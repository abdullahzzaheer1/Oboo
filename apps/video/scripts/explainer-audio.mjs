// Makes the sound files of the explainer video from the takes downloaded from ElevenLabs.
//
// The takes go in public/explainer/raw/ (see the README: voice A1, B1, C1, D1, the end line E1-E3,
// the sung "tu-tu-tu, done!" S1-S3, music M1-M3 and the effects in raw/sfx/). This script picks
// the takes named below, trims the effects and brings them to one loudness, shortens and speeds up
// the "done" stingers, and writes public/explainer/explainer.json, which the video reads.
//
//   node scripts/explainer-audio.mjs
//
// It uses the ffmpeg that comes with Remotion, so nothing else needs installing.
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public/explainer/', import.meta.url));
const raw = join(root, 'raw');
const require = createRequire(import.meta.url);
const ffmpeg = join(
  dirname(
    require.resolve(
      `@remotion/compositor-${process.platform}-${process.arch}${process.platform === 'win32' ? '-msvc' : ''}/package.json`,
    ),
  ),
  process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg',
);
const run = (args) => execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
const mp3 = ['-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k'];

/** The takes the video uses. */
const VOICE = { A: 'A1', B: 'B1', C: 'C1', D: 'D1', end: 'E3' };
const MUSIC = 'M1';
/**
 * Each effect: its take, where its sound starts (seconds of silence to cut) and how many dB to add,
 * so that the loudest moment of every effect is about -12 dB.
 */
const EFFECTS = {
  whoosh: ['whoosh-1', 0.12, 4],
  pop: ['pop-2', 0, -3],
  click: ['click-2', 0.1, 14],
  coin: ['coin-1', 0.22, 10],
  ding: ['ding-1', 0, 9],
  notify: ['notify-2', 0, 2],
  register: ['register-1', 0, 7],
  riser: ['riser-1', 0, 2],
  shimmer: ['shimmer-1', 0.04, 16],
  stamp: ['stamp-2', 0, 4],
};
/**
 * The sung "tu-tu-tu... done!" takes and the second at which "done!" starts in each. The third
 * "tu" is held for a second in the take; it is cut short with a quick fade, the "done!" follows
 * at once, and the whole stinger plays 1.2 times faster, about 1.7 s in all.
 */
const DONE = [
  ['S2', 2.15],
  ['S3', 2.22],
  ['S1', 2.15],
];
const HOLD_END = 1.15;
const FADE = 0.15;
const TEMPO = 1.2;

await mkdir(join(root, 'voice'), { recursive: true });
await mkdir(join(root, 'sfx'), { recursive: true });

const voice = {};
for (const [part, take] of Object.entries(VOICE)) {
  await copyFile(join(raw, `${take}.mp3`), join(root, 'voice', `${part}.mp3`));
  voice[part] = `explainer/voice/${part}.mp3`;
}

await copyFile(join(raw, `${MUSIC}.mp3`), join(root, 'music.mp3'));

const effects = {};
for (const [name, [take, start, gain]] of Object.entries(EFFECTS)) {
  const file = join(root, 'sfx', `${name}.mp3`);
  run(['-ss', String(start), '-i', join(raw, 'sfx', `${take}.mp3`), '-af', `volume=${gain}dB`, ...mp3, file]);
  effects[name] = `explainer/sfx/${name}.mp3`;
}

const done = DONE.map(([take, sung], i) => {
  const input = join(raw, `${take}.mp3`);
  const fade = `volume=eval=frame:volume='if(lt(t,${HOLD_END - FADE}),1,max(0,(${HOLD_END}-t)/${FADE}))'`;
  const graph =
    `[0:a]atrim=0:${HOLD_END},asetpts=PTS-STARTPTS,${fade}[tu];` +
    `[1:a]atrim=start=${sung - 0.04},asetpts=PTS-STARTPTS[done];` +
    `[tu][done]concat=n=2:v=0:a=1,atempo=${TEMPO}[out]`;
  const name = `done-${i + 1}.mp3`;
  run(['-i', input, '-i', input, '-filter_complex', graph, '-map', '[out]', ...mp3, join(root, name)]);
  return `explainer/${name}`;
});

const manifest = { voice, music: 'explainer/music.mp3', effects, done };
await writeFile(join(root, 'explainer.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Wrote', Object.keys(effects).length, 'effects,', done.length, 'stingers, voice and music.');
