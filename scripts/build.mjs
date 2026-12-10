// Builds www/ for the phone apps: the web app, the native bridge and the pose tracker, so the camera works offline.
import { cp, mkdir, rm, readFile, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';

const MODEL = 'https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite/resolve/main/pose_landmarker_lite.task';
const SHA = '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a';
const cache = '.cache/pose_landmarker_lite.task', skipModel = process.argv.includes('--no-model');

await rm('www', { recursive: true, force: true });
await cp('web', 'www', { recursive: true });
await rm('www/sw.js', { force: true });
await mkdir('www/pose/wasm', { recursive: true });
const mp = 'node_modules/@mediapipe/tasks-vision/';
await cp(mp + 'vision_bundle.mjs', 'www/pose/vision_bundle.js');
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) await cp(mp + 'wasm/' + f, 'www/pose/wasm/' + f);
await cp(mp + 'LICENSE', 'www/pose/LICENSE');

if (!skipModel) {
  let have = await access(cache).then(() => true, () => false);
  if (!have) { const r = await fetch(MODEL); if (!r.ok) throw new Error('Pose model download failed: ' + r.status); await mkdir('.cache', { recursive: true }); await writeFile(cache, Buffer.from(await r.arrayBuffer())) }
  const bytes = await readFile(cache), got = createHash('sha256').update(bytes).digest('hex');
  if (got !== SHA) { await rm(cache); throw new Error(`Pose model checksum does not match.\n expected ${SHA}\n got      ${got}`) }
  await writeFile('www/pose/pose_landmarker_lite.task', bytes);
}

await build({ entryPoints: ['src/native.js'], bundle: true, minify: true, format: 'iife', target: ['chrome100', 'safari15'], outfile: 'www/native.js' });
let html = await readFile('www/index.html', 'utf8');
const put = (a, b) => { if (!html.includes(a)) throw new Error('index.html changed: ' + a); html = html.replace(a, b) };
put('<link rel="manifest" href="./manifest.webmanifest">\n', '');
put('<script src="./icons.js"></script>', `<script>${skipModel ? '' : 'window.TEMPO_POSE="./pose/"'}</script>\n<script src="./native.js"></script>\n<script src="./icons.js"></script>`);
await writeFile('www/index.html', html);
console.log('www/ is ready' + (skipModel ? ' (without the pose model)' : ''));
