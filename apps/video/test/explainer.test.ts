import { describe, expect, it } from 'vitest';
import { EFFECTS, MUSIC_FROM, MUSIC_VOLUME, allCues, cuesOf, musicVolume, voiceSpans } from '../src/explainer/sound';
import {
  DONE,
  FPS,
  SCENES,
  TOTAL_FRAMES,
  WIPE,
  beatFrames,
  doneAt,
  lineFrames,
  sceneFrom,
  sceneLength,
  speakAt,
} from '../src/explainer/story';

describe('the two-minute explainer', () => {
  it('lasts about two minutes', () => {
    expect(TOTAL_FRAMES / FPS).toBeGreaterThan(115);
    expect(TOTAL_FRAMES / FPS).toBeLessThan(135);
  });

  it('plays every take from start to end, in order, without skipping a word', () => {
    for (const part of ['A', 'B', 'C', 'D'] as const) {
      const cuts = SCENES.filter((s) => s.part === part);
      expect(cuts[0].from).toBe(0);
      cuts.forEach((scene, i) => {
        expect(scene.to).toBeGreaterThan(scene.from);
        if (i > 0) expect(scene.from).toBe(cuts[i - 1].to);
      });
    }
  });

  it('starts every line after its scene is in and ends it, and its "done", inside the scene', () => {
    SCENES.forEach((scene, i) => {
      const own = sceneLength(scene, i) + (i === 0 ? 0 : WIPE);
      expect(speakAt(i)).toBeGreaterThanOrEqual(i === 0 ? 0 : WIPE);
      expect(speakAt(i) + lineFrames(scene)).toBeLessThanOrEqual(own);
      if (scene.done) expect(doneAt(i) + DONE.hit).toBeLessThan(own);
      for (const at of Object.values(beatFrames(i))) {
        expect(at).toBeGreaterThanOrEqual(speakAt(i));
        expect(at).toBeLessThanOrEqual(speakAt(i) + lineFrames(scene));
      }
    });
  });

  it('never lets the voice, or a "done", talk over another', () => {
    const spans = voiceSpans().sort((a, b) => a[0] - b[0]);
    spans.forEach(([from, to], i) => {
      expect(to).toBeGreaterThan(from);
      if (i > 0) expect(from).toBeGreaterThanOrEqual(spans[i - 1][1]);
    });
    expect(spans.at(-1)![1]).toBeLessThanOrEqual(TOTAL_FRAMES);
  });

  it('plays every effect inside its own scene and inside the video', () => {
    SCENES.forEach((scene, i) => {
      const own = sceneLength(scene, i) + (i === 0 ? 0 : WIPE);
      for (const cue of cuesOf(i)) {
        expect(cue.at).toBeGreaterThanOrEqual(0);
        expect(cue.at).toBeLessThan(own);
        expect(EFFECTS[cue.effect]).toBeTruthy();
        if (cue.volume !== undefined) expect(cue.volume).toBeLessThanOrEqual(1);
      }
    });
    for (const cue of allCues()) {
      expect(cue.frame).toBeGreaterThanOrEqual(sceneFrom(0));
      expect(cue.frame).toBeLessThan(TOTAL_FRAMES);
    }
  });

  it('keeps the music under the voice, and starts its beat on the first wipe', () => {
    const spans = voiceSpans();
    const [from, to] = spans[1];
    expect(musicVolume(from + 10, spans)).toBeCloseTo(MUSIC_VOLUME.underVoice);
    expect(musicVolume(to + 9, spans)).toBeGreaterThan(MUSIC_VOLUME.underVoice);
    expect(musicVolume(TOTAL_FRAMES, spans)).toBe(0);
    expect(MUSIC_FROM).toBeGreaterThanOrEqual(0);
  });
});
