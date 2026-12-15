import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/kalam/700.css';
import { Composition, staticFile } from 'remotion';
import { Promo, type PromoProps, type Voice } from './Promo';
import { FPS, TOTAL_FRAMES } from './story';

/** The voice is optional: without public/voice/voice.json the video is silent with subtitles. */
async function loadVoice(): Promise<Voice | null> {
  try {
    const response = await fetch(staticFile('voice/voice.json'));
    return response.ok ? ((await response.json()) as Voice) : null;
  } catch {
    return null;
  }
}

export function Root() {
  return (
    <Composition
      id="Promo"
      component={Promo}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1920}
      height={1080}
      defaultProps={{ voice: null } satisfies PromoProps}
      calculateMetadata={async ({ props }) => ({ props: { ...props, voice: await loadVoice() } })}
    />
  );
}
