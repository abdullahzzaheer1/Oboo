# Oboo promo video

A 30-second video made from code with [Remotion](https://www.remotion.dev): 1920×1080, 30 frames a second. It is not part of the app and is not published anywhere.

A made-up textile seller, Rang Textiles, gets an order for 250 metres of printed lawn from a made-up boutique, Gul Boutique. The video follows the order from quote to payment, then shows the home screen. Money is in dollars. Everything is drawn for this video; only the Oboo logo comes from the app.

## Make it

Run these from the repository root.

| Command                                  | What it does                                             |
| ---------------------------------------- | -------------------------------------------------------- |
| `npm run studio -w @oboo/video`          | Opens Remotion Studio, to watch the video and change it  |
| `npm run still -w @oboo/video`           | One picture near the end of each scene, in `out/stills/` |
| `npm run video:voice -- --list`          | Female voices the ElevenLabs key can use                 |
| `npm run video:voice -- --voice Jessica` | The voice of every scene, in `public/voice/`             |
| `npm run video`                          | Renders `out/oboo-promo-wide.mp4`                        |

The first render downloads a headless Chrome for Remotion (about 130 MB).

`out/`, `public/voice/` and `public/sound/` are not kept in git. Make them again as this page says.

## The story

[`src/story.ts`](src/story.ts) holds the whole video in one list: each scene, how long it lasts and what the voice says. The voice line is also the subtitle. The video, the voice script and the test all read this list, so a line changed there changes everywhere.

The drawings are in [`src/scenes.tsx`](src/scenes.tsx), and the shared pieces (the logo, paper, rolls of fabric, coins, subtitles) are in [`src/ui.tsx`](src/ui.tsx).

## The voice

The video plays `public/voice/<scene>.mp3` at the start of each scene, as `public/voice/voice.json` lists them:

```json
{
  "voice": "Jessica",
  "clips": {
    "logo": { "file": "voice/logo.mp3", "seconds": 1.52 },
    "end": { "file": "voice/end.wav", "seconds": 4.66, "duAt": 3.17 }
  },
  "credit": "Voice by ElevenLabs"
}
```

- Each clip must end before its scene does. Otherwise it runs over the next line. The last line starts 0.4 s early, with the wipe into the end card, so it has 4.9 s.
- A clip can be an MP3 or a WAV file.
- `duAt` is the second inside the end clip at which the sung "du-du" starts. The dots on the end card hop from then on.
- `credit` is shown on the end card. Leave it out when the voice comes from a paid plan.
- Without `voice.json` the video has subtitles and no sound.

There are two ways to make the clips with ElevenLabs:

1. **With a key.** Put `ELEVENLABS_API_KEY=` and the key in `apps/video/.env`. That file is not kept in git. The key needs **Text to Speech** and **Voices: read** access. Then run `npm run video:voice -- --voice Jessica`. It writes every clip and `voice.json`, and warns about any line that runs past its scene.
2. **With the ElevenLabs plugin for Claude Code**, signed in to the same account. This is how the current voice was made: the Jessica voice, the `eleven_v4` model, `[warmly]` before each line and `[singing]` before the du-du. Pick the take of each line that fits its scene, save it as `public/voice/<scene>.mp3`, and write `voice.json` by hand. ElevenLabs gives the time of every word, which is where `duAt` comes from. Both takes of the sung end line were 5 seconds long, so its silent first 0.24 s was cut and it was made 3% faster with the ffmpeg that comes with Remotion (`atempo=1.03`).

## Effects and music

[`src/sound.ts`](src/sound.ts) lists the short sounds that play when something moves in, and the frame of its scene at which each plays:

- a whoosh with every wipe and slide;
- a pop when a card or picture appears;
- a click and a ding for "Confirmed";
- coins, a stamp and a ding for the payment;
- a shimmer when the logo writes itself.

Under everything runs energetic, polished technology music. It steps back while the voice speaks, and fades in and out.

The files go in `public/sound/`, listed in `public/sound/sound.json`:

```json
{
  "music": "sound/music.mp3",
  "effects": {
    "whoosh": "sound/whoosh.wav",
    "pop": "sound/pop.wav",
    "ding": "sound/ding.wav",
    "click": "sound/click.wav",
    "coin": "sound/coin.wav",
    "stamp": "sound/stamp.wav",
    "shimmer": "sound/shimmer.wav"
  }
}
```

An effect that is not listed is skipped. Without `sound.json` there are no effects and no music.

They were made with the ElevenLabs plugin from the prompts in `src/sound.ts`: the effects with `eleven_text_to_sound_v3`, the music with `eleven_music_v2_5` (30 seconds, instrumental). For each effect, the take that starts at once was kept. Its silent start was cut, and every effect was brought to about the same loudness, with no peak above -3 dB, using the ffmpeg that comes with Remotion, so the volumes in `src/sound.ts` mean the same for each. The music's beat comes in 3.9 seconds into its take, so `music.mp3` starts 1.3 seconds in and the beat lands on the first wipe.

## Licences

- **Remotion** is free for one person and for companies of up to three people. A bigger company needs a company licence from remotion.pro before it renders videos.
- **ElevenLabs free plan:** what it makes may not be used commercially, and it must credit ElevenLabs. The end card does that. To use the video to sell anything, make the voice, the effects and the music again on a paid plan. Audio made on the free plan stays non-commercial after an upgrade.
- Rang Textiles, Gul Boutique and every amount are made up, and the end card says so.
