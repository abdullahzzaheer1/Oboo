import { useEffect, useMemo, useState } from 'react';
import { AbsoluteFill, Audio, Sequence, continueRender, delayRender, staticFile } from 'remotion';
import { SceneView } from './scenes';
import { EFFECT_VOLUME, allCues, musicVolume, voiceSpans, type Sound } from './sound';
import { FPS, SCENES, WIPE, frames, sceneFrom, voiceFrom, type Scene } from './story';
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
  /** Effects and music, from public/sound/sound.json. */
  sound: Sound | null;
  [key: string]: unknown;
}

const FONTS = ['400 40px Barlow', '500 40px Barlow', '600 40px Barlow', '700 40px Barlow', '700 40px Kalam'];
const CUES = allCues();

function useFonts() {
  const [handle] = useState(() => delayRender('Loading fonts'));
  useEffect(() => {
    Promise.all(FONTS.map((font) => document.fonts.load(font))).then(() => continueRender(handle));
  }, [handle]);
}

export function Promo({ voice, sound }: PromoProps) {
  useFonts();
  const spans = useMemo(
    () =>
      voiceSpans(
        Object.fromEntries(Object.entries(voice?.clips ?? {}).map(([key, clip]) => [key, clip.seconds])),
      ),
    [voice],
  );
  return (
    <AbsoluteFill style={{ background: C.cream }}>
      {SCENES.map((scene, i) => {
        const early = i === 0 ? 0 : WIPE;
        const clip = voice?.clips[scene.key];
        const speakAt = voiceFrom(i) - sceneFrom(i);
        return (
          <Sequence
            key={scene.key}
            name={scene.key}
            from={sceneFrom(i)}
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
      {/* Effects play on the whole video, so one near the end of a scene isn't cut off. */}
      {CUES.map((cue) => {
        const file = sound?.effects[cue.effect];
        return (
          file && (
            <Sequence key={`${cue.scene}-${cue.at}-${cue.effect}`} from={cue.frame} name={cue.effect}>
              <Audio src={staticFile(file)} volume={cue.volume ?? EFFECT_VOLUME} />
            </Sequence>
          )
        );
      })}
      {sound?.music && <Audio src={staticFile(sound.music)} volume={(frame) => musicVolume(frame, spans)} />}
    </AbsoluteFill>
  );
}
