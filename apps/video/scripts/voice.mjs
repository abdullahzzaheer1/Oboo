// Makes the voice of the promo video with ElevenLabs, one clip per scene of src/story.ts.
// The key comes from apps/video/.env (never saved to git). Only the script text is sent.
//
//   npm run voice -- --list               female voices you can use
//   npm run voice -- --samples            the same two lines in three voices, to choose one
//   npm run voice -- --voice "<name>"     every scene in that voice, for the video
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { SCENES } from '../src/story.ts';

const API = 'https://api.elevenlabs.io/v1';
const key = process.env.ELEVENLABS_API_KEY?.trim();
if (!key) {
  console.error('No key yet. Paste your ElevenLabs API key into apps/video/.env after ELEVENLABS_API_KEY=');
  process.exit(1);
}
const out = fileURLToPath(new URL('../public/voice/', import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => args[args.indexOf(name) + 1];

async function call(path, init = {}) {
  const response = await fetch(API + path, {
    ...init,
    headers: { 'xi-api-key': key, 'content-type': 'application/json', ...init.headers },
  });
  if (!response.ok) throw new Error(`${path}: ${response.status} ${(await response.text()).slice(0, 300)}`);
  return response.json();
}

/** Sweet, warm and lively voices first. */
const LIKED = /sweet|warm|friendly|cheerful|upbeat|bright|lively|playful|young|expressive|soft|pleasant/i;
/** ElevenLabs' own ready voices, for a key that may not read the voice list. Sweet and stylish first. */
const READY = [
  { id: 'cgSgspJ2msm6clMCkdW9', name: 'Jessica', about: 'young, playful, bright, warm', liked: true },
  { id: 'FGY2WhTYpPnrIDTdsKH5', name: 'Laura', about: 'young, upbeat, lively', liked: true },
  { id: 'pFZP5JQG7iQjIQuC4Bku', name: 'Lily', about: 'young, warm, British, velvety', liked: true },
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah', about: 'young, soft, sweet', liked: true },
  { id: 'XrExE9yKIg1WjnnlVkGX', name: 'Matilda', about: 'warm, friendly', liked: true },
  { id: 'Xb7hH8MSUJpSbSDYk0k2', name: 'Alice', about: 'confident, British', liked: false },
];
async function femaleVoices() {
  let voices;
  try {
    ({ voices } = await call('/voices'));
  } catch (error) {
    if (!String(error.message).includes('voices_read')) throw error;
    return READY;
  }
  return voices
    .filter((v) => v.labels?.gender === 'female')
    .map((v) => ({
      id: v.voice_id,
      name: v.name,
      about: Object.values(v.labels ?? {}).join(', '),
      liked: LIKED.test(JSON.stringify(v.labels) + v.description),
    }))
    .sort((a, b) => Number(b.liked) - Number(a.liked));
}

/** Speaks a line. The newer model understands [singing]; the older one gets the line without it. */
async function speak(voiceId, scene) {
  const settings = { stability: 0.4, similarity_boost: 0.8, style: 0.55, use_speaker_boost: true };
  const tries = [
    { model_id: 'eleven_v3', text: scene.read ?? scene.voice },
    { model_id: 'eleven_multilingual_v2', text: scene.voice },
  ];
  let last;
  for (const t of tries) {
    try {
      const result = await call(`/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`, {
        method: 'POST',
        body: JSON.stringify({ ...t, voice_settings: settings }),
      });
      const alignment = result.alignment ?? {};
      const ends = alignment.character_end_times_seconds ?? [];
      // When the sung "Du-du" starts, so the dots on screen can hop with it.
      const said = (alignment.characters ?? []).join('');
      const du = said.lastIndexOf('Du-du');
      return {
        audio: Buffer.from(result.audio_base64, 'base64'),
        seconds: ends.at(-1) ?? 0,
        duAt: du >= 0 ? alignment.character_start_times_seconds[du] : undefined,
        model: t.model_id,
      };
    } catch (error) {
      last = error;
    }
  }
  throw last;
}

/** The free plan asks for a credit, and its voice may not be used to sell anything. */
async function credit() {
  try {
    const { tier } = await call('/user/subscription');
    return tier === 'free' ? 'Voice by ElevenLabs' : null;
  } catch {
    return 'Voice by ElevenLabs';
  }
}

const voices = await femaleVoices();
if (flag('--list') || (!flag('--samples') && !flag('--voice'))) {
  for (const v of voices) console.log(`${v.liked ? '*' : ' '} ${v.name.padEnd(28)} ${v.about}`);
  process.exit(0);
}

await mkdir(out + 'samples', { recursive: true });
if (flag('--samples')) {
  const picks = voices.slice(0, 4);
  for (const v of picks) {
    const parts = [];
    for (const scene of [SCENES[1], SCENES.at(-1)]) parts.push((await speak(v.id, scene)).audio);
    const file = `${out}samples/${v.name.replace(/[^a-z0-9]+/gi, '-')}.mp3`;
    await writeFile(file, Buffer.concat(parts));
    console.log('sample', v.name, '→', file);
  }
  process.exit(0);
}

const wanted = value('--voice');
const voice = voices.find((v) => v.name.toLowerCase().startsWith(wanted.toLowerCase()) || v.id === wanted);
if (!voice) throw new Error(`No female voice called "${wanted}". Try npm run voice -- --list`);
const clips = {};
const tooLong = [];
for (const scene of SCENES) {
  const { audio, seconds, duAt, model } = await speak(voice.id, scene);
  const file = `voice/${scene.key}.mp3`;
  await writeFile(out + `${scene.key}.mp3`, audio);
  clips[scene.key] = {
    file,
    seconds: Math.round(seconds * 100) / 100,
    ...(duAt === undefined ? {} : { duAt }),
  };
  // The last line starts 0.4 s early, with the wipe (src/Promo.tsx).
  const room = scene.seconds + (scene === SCENES.at(-1) ? 0.4 : 0);
  if (seconds > room - 0.2)
    tooLong.push(`${scene.key}: ${seconds.toFixed(2)} s in a ${scene.seconds} s scene`);
  console.log(scene.key.padEnd(8), `${seconds.toFixed(2)} s`, model);
}
await writeFile(
  out + 'voice.json',
  JSON.stringify({ voice: voice.name, clips, credit: await credit() }, null, 2),
);
if (tooLong.length)
  console.warn('These lines run past their scene; shorten them in src/story.ts:\n  ' + tooLong.join('\n  '));
console.log('Done. Make the video with: npm run video');
