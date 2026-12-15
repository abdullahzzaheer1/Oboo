import { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, Sequence, continueRender, delayRender, staticFile } from 'remotion';
import { SceneView } from './scenes';
import { FPS, SCENES, STARTS, frames, type Scene } from './story';
import { C, Subtitle, Wipe } from './ui';

/** What scripts/voice.mjs wrote: one clip per scene, and whose voice it is. */
export interface Voice {
  /** `duAt`: the second, inside its clip, at which the sung "Du-du" starts. */
  clips: Partial<Record<Scene['key'], { file: string; seconds: number; duAt?: number }>>;
  /** Credit the voice service asks for, such as "Voice by ElevenLabs" on its free plan. */
  credit: string | null;
}
export interface PromoProps {
  voice: Voice | null;
  [key: string]: unknown;
}

/** Frames in which a scene opens over the one before. */
const WIPE = 12;
const FONTS = ['400 40px Barlow', '500 40px Barlow', '600 40px Barlow', '700 40px Barlow', '700 40px Kalam'];

function useFonts() {
  const [handle] = useState(() => delayRender('Loading fonts'));
  useEffect(() => {
    Promise.all(FONTS.map((font) => document.fonts.load(font))).then(() => continueRender(handle));
  }, [handle]);
}

export function Promo({ voice }: PromoProps) {
  useFonts();
  return (
    <AbsoluteFill style={{ background: C.cream }}>
      {SCENES.map((scene, i) => {
        const early = i === 0 ? 0 : WIPE;
        const clip = voice?.clips[scene.key];
        // The last line starts with the wipe, so the sung du-du ends before the video does.
        const speakAt = i === SCENES.length - 1 ? 0 : early;
        return (
          <Sequence
            key={scene.key}
            name={scene.key}
            from={STARTS[i] - early}
            durationInFrames={frames(scene.seconds) + early}
          >
            <Wipe length={early || 1}>
              <SceneView
                scene={scene}
                credit={voice?.credit ?? null}
                duAt={clip?.duAt === undefined ? undefined : speakAt + Math.round(clip.duAt * FPS)}
              />
              <Sequence from={early}>
                <Subtitle text={scene.voice} />
              </Sequence>
            </Wipe>
            {clip && (
              <Sequence from={speakAt}>
                <Audio src={staticFile(clip.file)} />
              </Sequence>
            )}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}
