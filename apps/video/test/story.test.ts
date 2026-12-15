import { describe, expect, it } from 'vitest';
import {
  FPS,
  SCENES,
  STARTS,
  STOCK_AFTER,
  SUBTOTAL,
  TAX,
  TOTAL,
  TOTAL_FRAMES,
  dollars,
  frames,
} from '../src/story';

describe('the promo video story', () => {
  it('lasts exactly 30 seconds, with no gaps between scenes', () => {
    expect(TOTAL_FRAMES).toBe(30 * FPS);
    SCENES.forEach((scene, i) => {
      if (i > 0) expect(STARTS[i]).toBe(STARTS[i - 1] + frames(SCENES[i - 1].seconds));
      expect(Number.isInteger(scene.seconds * FPS)).toBe(true);
    });
  });

  it('has a voice line in every scene, short enough to say in time', () => {
    for (const scene of SCENES) {
      const words = scene.voice.split(/\s+/).length;
      expect(words).toBeGreaterThan(0);
      // About three words a second is the fastest a calm voice reads.
      expect(words / scene.seconds).toBeLessThanOrEqual(3);
    }
  });

  it('adds the order up the way Oboo does', () => {
    expect(SUBTOTAL).toBe(1000);
    expect(TAX).toBe(170);
    expect(dollars(TOTAL)).toBe('$1,170.00');
    expect(STOCK_AFTER).toBe(950);
  });

  it('starts and ends on the logo, ending with the sung du-du', () => {
    expect(SCENES[0].key).toBe('logo');
    expect(SCENES.at(-1)!.key).toBe('end');
    expect(SCENES.at(-1)!.voice).toMatch(/Du-du-du-du-du!$/);
  });
});
