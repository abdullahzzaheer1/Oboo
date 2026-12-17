import { useEffect, useMemo, useState } from 'react';
import { AbsoluteFill, Audio, Sequence, continueRender, delayRender, staticFile } from 'remotion';
import { C, LABEL, Wipe } from '../ui';
import { ExplainerScene } from './scenes';
import { EFFECT_VOLUME, MUSIC_FROM, allCues, musicVolume, voiceSpans, type ExplainerAudio } from './sound';
import { DONE, SCENES, WIPE, doneAt, frames, lineFrames, sceneFrom, sceneLength, speakAt } from './story';

export interface ExplainerProps {
  /** From public/explainer/explainer.json; without it the video is silent, with subtitles. */
  audio: ExplainerAudio | null;
  [key: string]: unknown;
}

const FONTS = ['400 40px Barlow', '500 40px Barlow', '600 40px Barlow', '700 40px Barlow', '700 40px Kalam'];
const CUES = allCues();
const SPANS = voiceSpans();

function useFonts() {
  const [handle] = useState(() => delayRender('Loading fonts'));
  useEffect(() => {
    Promise.all(FONTS.map((font) => document.fonts.load(font))).then(() => continueRender(handle));
  }, [handle]);
}

/** The spoken line, written at the bottom too, smaller than the promo's so long lines fit. */
function Caption({ text }: { text: string }) {
  return (
    <AbsoluteFill
      style={{
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: '3.4%',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          maxWidth: '90%',
          background: 'rgba(29,20,16,0.86)',
          color: '#fff',
          fontFamily: LABEL,
          fontWeight: 600,
          fontSize: 40,
          lineHeight: 1.22,
          padding: '12px 34px 14px',
          borderRadius: 40,
          textAlign: 'center',
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
}

/** A clip of the voice, cut from its long take, with a tiny fade at each end so no cut clicks. */
const edge = (frame: number, length: number) => Math.max(0, Math.min(1, frame / 2, (length - frame) / 3));

export function Explainer({ audio }: ExplainerProps) {
  useFonts();
  const music = audio?.music;
  const volume = useMemo(() => (frame: number) => musicVolume(frame + MUSIC_FROM, SPANS), []);
  return (
    <AbsoluteFill style={{ background: C.cream }}>
      {SCENES.map((scene, i) => {
        const early = i === 0 ? 0 : WIPE;
        const length = lineFrames(scene);
        const voice = audio?.voice[scene.part];
        const done = scene.done && audio?.done[scene.done.take];
        return (
          <Sequence
            key={scene.key}
            name={scene.key}
            from={sceneFrom(i)}
            durationInFrames={sceneLength(scene, i) + early}
          >
            <Wipe length={early || 1}>
              <ExplainerScene index={i} />
              <Sequence from={early + 2}>
                <Caption text={scene.voice} />
              </Sequence>
            </Wipe>
            {voice && (
              <Sequence from={speakAt(i)} durationInFrames={length} name={`voice ${scene.key}`}>
                <Audio
                  src={staticFile(voice)}
                  trimBefore={frames(scene.from)}
                  volume={(f) => edge(f, length)}
                />
              </Sequence>
            )}
            {done && (
              <Sequence from={doneAt(i)} durationInFrames={DONE.frames + 12} name="tu-tu-tu done">
                <Audio src={staticFile(done)} volume={0.95} />
              </Sequence>
            )}
          </Sequence>
        );
      })}
      {/* Effects play on the whole video, so one near the end of a scene isn't cut off. */}
      {CUES.map((cue, n) => {
        const file = audio?.effects[cue.effect];
        return (
          file && (
            <Sequence key={`${cue.scene}-${n}`} from={cue.frame} durationInFrames={60} name={cue.effect}>
              <Audio src={staticFile(file)} volume={cue.volume ?? EFFECT_VOLUME} />
            </Sequence>
          )
        );
      })}
      {music && (
        <Sequence from={MUSIC_FROM} name="music">
          <Audio src={staticFile(music)} volume={volume} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
}
