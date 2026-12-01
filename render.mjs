// Frame-exact renderer: loads a film, calls window.seek(t) per frame, pipes PNGs to ffmpeg.
//   node render.mjs                       full render → out/film.mp4 (H.264 yuv420p, CRF 16)
//   node render.mjs --sheet               contact sheet, one frame per beat → out/sheet.png
//   node render.mjs --frame 4.2           one full-size frame → out/poster.png
//   options: --film index.html --fps 60 --sub 4 --dur 15 --audio audio/mix.wav --out out/film.mp4
//   --sub N renders N subframes per output frame and averages them (motion blur); --sub 1 turns it off
//   --from 6 --dur 3 renders only film seconds 6–9 (audio is offset to match)
//   --format 9:16 | 1:1 | 4:5 | 16:9, or a list "9:16,1:1,16:9" (each output gets a _1x1-style suffix)
//   --size 1280x720 for any other size; --scale 0.5 draws the same layout at half resolution
//     (animatic: --format 16:9 --scale 0.5 → 960x540). The film must build its canvas with stage().
//   Audio defaults to audio/mix.wav when it exists (see mix.mjs); --audio none renders silent.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const SHEET = args.includes('--sheet');
const FRAME = opt('frame', null);
const FILM = resolve(opt('film', 'index.html'));
const FPS = Number(opt('fps', 60));
const SUB = Math.max(1, Number(opt('sub', 4)));
const SCALE = Number(opt('scale', 1));
const FROM = Number(opt('from', 0));
const audioArg = opt('audio', existsSync('audio/mix.wav') ? 'audio/mix.wav' : 'none');
const AUDIO = audioArg === 'none' ? null : audioArg;
const OUT = opt('out', SHEET ? 'out/sheet.png' : FRAME ? 'out/poster.png' : 'out/film.mp4');
mkdirSync('out', { recursive: true });

const FORMATS = { '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350], '16:9': [1920, 1080] };
const targets = opt('size') ? [{ tag: opt('size'), wh: opt('size').split('x').map(Number) }]
  : opt('format') ? opt('format').split(',').map((f) => {
      if (!FORMATS[f]) throw new Error(`unknown format "${f}"; use ${Object.keys(FORMATS).join(', ')} or --size WxH`);
      return { tag: f.replace(':', 'x'), wh: FORMATS[f] };
    })
  : [{ tag: null, wh: null }];                       // the film's own default size
const outFor = (tag) => (targets.length > 1 ? OUT.replace(/(\.\w+)$/, `_${tag}$1`) : OUT);

function ffmpeg(ffArgs) {
  const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...ffArgs], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((ok, fail) => p.on('close', (c) => (c ? fail(new Error(`ffmpeg exited ${c}`)) : ok())));
  return { stdin: p.stdin, done };
}
const write = (stream, buf) => new Promise((ok) => (stream.write(buf) ? ok() : stream.once('drain', ok)));

const browser = await chromium.launch();
for (const { tag, wh } of targets) {
  const out = outFor(tag);
  const q = new URLSearchParams({ ...(wh && { w: wh[0], h: wh[1] }), ...(SCALE !== 1 && { scale: SCALE }) });
  const page = await browser.newPage();
  await page.goto(pathToFileURL(FILM).href + (q.size ? `?${q}` : ''));
  // A film with images exposes window.ready (decoded images, loaded FontFaces); others only need the fonts
  await page.evaluate(async () => { await document.fonts.ready; await window.ready; });
  const { cw, ch, DUR } = await page.evaluate(() => ({ cw: document.querySelector('canvas').width, ch: document.querySelector('canvas').height, DUR }));
  if (wh && cw !== Math.round(wh[0] * SCALE)) throw new Error(`film ignored ?w=${wh[0]} (canvas is ${cw}px wide): build the canvas with stage() from lib/motion.js`);
  const dur = Number(opt('dur', DUR - FROM));

  const grab = async (t) => {
    const b64 = await page.evaluate((t) => { window.seek(t); return document.querySelector('canvas').toDataURL('image/png').slice(22); }, t);
    return Buffer.from(b64, 'base64');
  };

  if (FRAME) {
    writeFileSync(out, await grab(Number(FRAME)));
    console.log(`frame t=${FRAME} ${cw}x${ch} → ${out}`);
  } else if (SHEET) {
    // One frame per beat from beats.json; fall back to one per second until the grid exists
    const times = existsSync('beats.json') ? JSON.parse(readFileSync('beats.json', 'utf8')).beats.filter((b) => b >= FROM && b < FROM + dur)
      : Array.from({ length: Math.ceil(dur) }, (_, i) => FROM + i + 0.5);
    const cols = 6, rows = Math.ceil(times.length / cols), tw = Math.round(cw / 4), th = Math.round(ch / 4);
    const ff = ffmpeg(['-f', 'image2pipe', '-c:v', 'png', '-i', '-', '-vf',
      `scale=${tw}:${th},drawtext=fontfile='C\\:/Windows/Fonts/arial.ttf':text='%{eif\\:n\\:d}':x=12:y=12:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6,tile=${cols}x${rows}:padding=6:color=0x333333`,
      '-frames:v', '1', out]);
    for (const t of times) await write(ff.stdin, await grab(t));
    ff.stdin.end(); await ff.done;
    console.log(`sheet ${cw}x${ch}: ${times.length} frames at t=${times.map((t) => t.toFixed(2)).join(', ')} → ${out}`);
  } else {
    // tmix averages SUB consecutive subframes; select keeps the last of each group
    const rate = FPS * SUB, n = Math.round(dur * rate);
    const blur = SUB > 1 ? ['-vf', `tmix=frames=${SUB},select='eq(mod(n\\,${SUB})\\,${SUB - 1})',setpts=N/${FPS}/TB`] : [];
    const ff = ffmpeg(['-f', 'image2pipe', '-framerate', String(rate), '-c:v', 'png', '-i', '-',
      // apad + -t: audio shorter than the film (sparse SFX) is padded with silence, longer is cut
      ...(AUDIO ? ['-ss', String(FROM), '-i', AUDIO, '-af', 'apad', '-c:a', 'aac', '-b:a', '256k'] : []), '-t', String(dur),
      ...blur, '-r', String(FPS),
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
    for (let i = 0; i < n; i++) {
      await write(ff.stdin, await grab(FROM + i / rate));
      if (i % rate === 0) process.stdout.write(`\r${tag ?? ''} ${FROM + i / rate}s / ${FROM + dur}s`);
    }
    ff.stdin.end(); await ff.done;
    console.log(`\rrendered ${cw}x${ch}, ${n / SUB} frames (${SUB}× subframes) at ${FPS} fps${AUDIO ? ' + ' + AUDIO : ''} → ${out}`);
  }
  await page.close();
}
await browser.close();
