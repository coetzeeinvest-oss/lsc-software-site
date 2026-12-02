// Renders the reel to an mp4.
//   node render.mjs                      full render (picture + sound) -> ../../media/videos/liftme-one-combi-to-a-depot.mp4
//   node render.mjs --silent             picture only, no audio
//   node render.mjs --stills 1.5,6,12    save PNG stills of those times (seconds) into ./stills
//   node render.mjs --out some.mp4       custom output path
// Needs: node, playwright (+ chromium), ffmpeg, and for the sound python3 with numpy + scipy (see audio.py).
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const FPS = 30;
const url = pathToFileURL(path.join(here, 'index.html')).href + '?render=1';

const browser = await chromium.launch({ args: ['--force-device-scale-factor=1', '--disable-gpu-vsync'] });
async function openPage() {
  const ctx = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => { console.error('page error:', e.message); });
  page.on('console', m => { if (m.type() === 'error') console.error('console error:', m.text()); });
  await page.goto(url);
  await page.waitForFunction('window.READY === true');
  return page;
}

const stills = arg('stills');
if (stills) {
  const dir = path.join(here, 'stills'); fs.mkdirSync(dir, { recursive: true });
  const page = await openPage();
  for (const s of stills.split(',')) {
    const t = parseFloat(s);
    await page.evaluate(x => window.seek(x), t);
    await page.screenshot({ path: path.join(dir, 't' + t.toFixed(2).padStart(5, '0') + '.png') });
  }
  await browser.close();
  process.exit(0);
}

const out = path.resolve(arg('out', path.join(here, '../../media/videos/liftme-one-combi-to-a-depot.mp4')));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-'));
const probe = await openPage();
const DURATION = await probe.evaluate(() => window.T_END), TOTAL = Math.round(FPS * DURATION);
const cue = await probe.evaluate(() => window.AUDIO_EVENTS);
await probe.context().close();
const workers = Math.max(1, Math.min(os.cpus().length, 4));
console.log(`rendering ${TOTAL} frames with ${workers} workers -> ${tmp}`);

let done = 0; const t0 = Date.now();
await Promise.all(Array.from({ length: workers }, async (_, w) => {
  const page = await openPage();
  for (let i = w; i < TOTAL; i += workers) {
    await page.evaluate(x => window.seek(x), i / FPS);
    await page.screenshot({ path: path.join(tmp, 'f' + String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 96 });
    if (++done % 60 === 0) console.log(`  ${done}/${TOTAL}  (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
}));
await browser.close();

fs.mkdirSync(path.dirname(out), { recursive: true });
const silent = path.join(tmp, 'silent.mp4');
const enc = spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-i', path.join(tmp, 'f%04d.jpg'),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', String(FPS),
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', silent], { stdio: 'inherit' });
if (enc.status !== 0) { console.error('ffmpeg failed'); process.exit(1); }

let withAudio = false;
if (!process.argv.includes('--silent')) {
  const cueFile = path.join(tmp, 'events.json'), wav = path.join(tmp, 'audio.wav');
  fs.writeFileSync(cueFile, JSON.stringify(cue));
  const snd = spawnSync('python3', [path.join(here, 'audio.py'), cueFile, wav], { stdio: 'inherit' });
  if (snd.status === 0) {
    const mux = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', silent, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-shortest', out], { stdio: 'inherit' });
    withAudio = mux.status === 0;
  }
  if (!withAudio) console.error('audio step failed, writing a silent video instead (need python3 with numpy + scipy)');
}
if (!withAudio) fs.copyFileSync(silent, out);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('wrote', out, withAudio ? '(with sound)' : '(silent)');
