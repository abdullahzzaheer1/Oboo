import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/kalam/700.css';
import { Composition, staticFile } from 'remotion';
import { Promo, type PromoProps, type Voice } from './Promo';
import type { Sound } from './sound';
import { FPS, TOTAL_FRAMES } from './story';

/** A JSON file in public/, or null when it isn't there. */
async function load<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(staticFile(path));
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

/**
 * The voice and the sound are optional: without public/voice/voice.json the video is silent
 * with subtitles, and without public/sound/sound.json it has no effects or music.
 */
export function Root() {
  return (
    <Composition
      id="Promo"
      component={Promo}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1920}
      height={1080}
      defaultProps={{ voice: null, sound: null } satisfies PromoProps}
      calculateMetadata={async ({ props }) => ({
        props: {
          ...props,
          voice: await load<Voice>('voice/voice.json'),
          sound: await load<Sound>('sound/sound.json'),
        },
      })}
    />
  );
}
