// One picture from the end of each scene, to check the drawings without making the whole video.
// Usage: npm run still            (all scenes)
//        npm run still -- quote   (one scene)
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { fileURLToPath } from 'node:url';
import { SCENES, STARTS, frames } from '../src/story.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const only = process.argv[2];
const serveUrl = await bundle({ entryPoint: root + 'src/index.ts', publicDir: root + 'public' });
const composition = await selectComposition({ serveUrl, id: 'Promo', inputProps: {} });
for (const [i, scene] of SCENES.entries()) {
  if (only && scene.key !== only) continue;
  const frame = STARTS[i] + frames(scene.seconds) - (i === SCENES.length - 1 ? 1 : 14);
  const output = `${root}out/stills/${i + 1}-${scene.key}.png`;
  await renderStill({ composition, serveUrl, frame, output, inputProps: composition.props });
  console.log('still', scene.key, 'frame', frame);
}
