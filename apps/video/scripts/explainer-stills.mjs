// One picture of each explainer scene, to check the drawings without making the whole video.
// Each is taken just before the next scene opens, or on the "done!" badge for scenes that have one.
// Usage: node scripts/explainer-stills.mjs            (all scenes)
//        node scripts/explainer-stills.mjs crm sales  (some scenes)
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { fileURLToPath } from 'node:url';
import { DONE, SCENES, STARTS, doneAt, sceneFrom, sceneLength } from '../src/explainer/story.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const only = process.argv.slice(2);
const serveUrl = await bundle({ entryPoint: root + 'src/index.ts', publicDir: root + 'public' });
const composition = await selectComposition({ serveUrl, id: 'Explainer', inputProps: {} });
for (const [i, scene] of SCENES.entries()) {
  if (only.length && !only.includes(scene.key)) continue;
  const frame = scene.done
    ? sceneFrom(i) + doneAt(i) + DONE.hit + 10
    : STARTS[i] + sceneLength(scene, i) - (i === SCENES.length - 1 ? 1 : 14);
  const output = `${root}out/explainer-stills/${String(i + 1).padStart(2, '0')}-${scene.key}.png`;
  await renderStill({ composition, serveUrl, frame, output, inputProps: composition.props, scale: 0.5 });
  console.log('still', scene.key, 'frame', frame);
}
