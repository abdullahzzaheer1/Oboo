import { describe, expect, it } from 'vitest';
import { CUES, EFFECTS, MUSIC_VOLUME, allCues, musicVolume, voiceSpans } from '../src/sound';
import { FPS, SCENES, STARTS, TOTAL_FRAMES, WIPE, frames, sceneFrom, voiceFrom } from '../src/story';

describe('the sound of the promo video', () => {
  it('plays every effect inside its own scene and inside the video', () => {
    SCENES.forEach((scene, i) => {
      const length = frames(scene.seconds) + (i === 0 ? 0 : WIPE);
      for (const cue of CUES[scene.key]) {
        expect(cue.at).toBeGreaterThanOrEqual(0);
        expect(cue.at).toBeLessThan(length);
        expect(EFFECTS[cue.effect]).toBeTruthy();
        if (cue.volume !== undefined) {
          expect(cue.volume).toBeGreaterThan(0);
          expect(cue.volume).toBeLessThanOrEqual(1);
        }
      }
    });
    for (const cue of allCues()) {
      expect(cue.frame).toBeGreaterThanOrEqual(0);
      expect(cue.frame).toBeLessThan(TOTAL_FRAMES);
    }
  });

  it('opens every scene after the first with a whoosh, as its wipe starts', () => {
    SCENES.slice(1).forEach((scene) => {
      expect(CUES[scene.key].some((cue) => cue.at === 0 && cue.effect === 'whoosh')).toBe(true);
    });
  });

  it('starts each line when its scene is in, and the last one with its wipe', () => {
    expect(sceneFrom(0)).toBe(0);
    SCENES.forEach((_, i) => {
      if (i > 0) expect(sceneFrom(i)).toBe(STARTS[i] - WIPE);
      expect(voiceFrom(i)).toBe(i === SCENES.length - 1 ? STARTS[i] - WIPE : STARTS[i]);
    });
  });

  it('never lets two lines overlap while each fits its scene', () => {
    // The most each line may last: up to the next line, or the end of the video.
    const next = (i: number) => (i + 1 < SCENES.length ? voiceFrom(i + 1) : TOTAL_FRAMES);
    const room = SCENES.map((_, i) => (next(i) - voiceFrom(i)) / FPS);
    const spans = voiceSpans(Object.fromEntries(SCENES.map((s, i) => [s.key, room[i] - 0.1])));
    spans.forEach(([from, to], i) => {
      expect(to).toBeGreaterThan(from);
      if (i > 0) expect(from).toBeGreaterThanOrEqual(spans[i - 1][1]);
    });
    expect(spans.at(-1)![1]).toBeLessThanOrEqual(TOTAL_FRAMES);
  });

  it('keeps the music under the voice and fades it in and out', () => {
    const spans = voiceSpans({ message: 3 });
    const [from, to] = spans[0];
    expect(musicVolume(0, spans)).toBe(0);
    expect(musicVolume(TOTAL_FRAMES, spans)).toBe(0);
    expect(musicVolume(from + 10, spans)).toBeCloseTo(MUSIC_VOLUME.underVoice);
    expect(musicVolume(to + 30, spans)).toBeCloseTo(MUSIC_VOLUME.open);
    // It dips gently, not all at once.
    const before = musicVolume(from - 4, spans);
    expect(before).toBeLessThan(MUSIC_VOLUME.open);
    expect(before).toBeGreaterThan(MUSIC_VOLUME.underVoice);
    for (let frame = 0; frame <= TOTAL_FRAMES; frame++) {
      expect(musicVolume(frame, spans)).toBeLessThanOrEqual(MUSIC_VOLUME.open);
    }
  });
});
