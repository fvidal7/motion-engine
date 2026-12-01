// QA passes on a rendered film and on the film source.
//   node check.mjs contact [video]        2 fps, 6 across            → out/contact.png
//   node check.mjs strip [video] --at 4.2 12 consecutive frames      → out/strip.png  (pops, overlaps)
//   node check.mjs phone [video]          1 fps at 360 px wide        → out/phone.png  (readability)
//   node check.mjs loop [video]           played twice back to back  → out/loop_check.mp4 (watch the seam)
//   node check.mjs determinism [--film index.html]  seek(t) cold vs after other seeks must hash the same
//   node check.mjs all [video]            everything above
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const mode = args[0] ?? 'all';
const VIDEO = args[1] && !args[1].startsWith('--') ? args[1] : 'out/final.mp4';
mkdirSync('out', { recursive: true });

function ff(...a) {
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' });
  if (r.status) throw new Error(`ffmpeg failed: ${a.join(' ')}`);
}
function duration(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  if (r.status) throw new Error(`cannot read ${file}`);
  return Number(r.stdout);
}
// Grid sized to the whole video, so long films are not cut off at 30 tiles
const grid = (fps, cols) => `tile=${cols}x${Math.ceil(duration(VIDEO) * fps / cols)}`;

const CHECKS = {
  contact: () => { ff('-i', VIDEO, '-vf', `fps=2,scale=270:-1,${grid(2, 6)}`, '-frames:v', '1', 'out/contact.png'); return 'out/contact.png'; },
  strip: () => { ff('-ss', opt('at', '4.1'), '-i', VIDEO, '-vf', 'scale=320:-1,tile=12x1', '-frames:v', '1', 'out/strip.png'); return 'out/strip.png'; },
  phone: () => { ff('-i', VIDEO, '-vf', `fps=1,scale=360:-1,${grid(1, 5)}`, '-frames:v', '1', 'out/phone.png'); return 'out/phone.png'; },
  loop: () => { ff('-stream_loop', '1', '-i', VIDEO, '-c', 'copy', 'out/loop_check.mp4'); return 'out/loop_check.mp4'; },
  async determinism() {
    const film = pathToFileURL(resolve(opt('film', 'index.html'))).href;
    const browser = await chromium.launch();
    const hashAt = async (t, before = []) => {
      const page = await browser.newPage();
      await page.goto(film); await page.evaluate(async () => { await document.fonts.ready; await window.ready; });
      for (const b of before) await page.evaluate((b) => window.seek(b), b);
      const png = await page.evaluate((t) => { window.seek(t); return document.querySelector('canvas').toDataURL('image/png'); }, t);
      await page.close();
      return createHash('md5').update(png).digest('hex');
    };
    const dur = await (async () => { const p = await browser.newPage(); await p.goto(film); const d = await p.evaluate(() => DUR); await p.close(); return d; })();
    const times = Array.from({ length: 8 }, (_, i) => +((i + 0.37) * dur / 8).toFixed(3));
    const shuffled = [...times].reverse().concat(times.map((t) => +(dur - t).toFixed(3)));   // fixed, out-of-order visits
    const bad = [];
    for (const t of times) {
      const [cold, again, warm] = [await hashAt(t), await hashAt(t), await hashAt(t, shuffled)];
      if (cold !== again) bad.push(`t=${t}: differs between two cold renders (randomness or clock)`);
      else if (cold !== warm) bad.push(`t=${t}: differs after seeking elsewhere first (state carried between frames)`);
    }
    await browser.close();
    if (bad.length) { process.exitCode = 1; return 'FAIL\n  ' + bad.join('\n  '); }
    return `PASS (${times.length} times, cold ×2 + after out-of-order seeks)`;
  },
};

const run = mode === 'all' ? Object.keys(CHECKS) : [mode];
for (const m of run) {
  if (!CHECKS[m]) { console.error(`unknown check "${m}"; use ${Object.keys(CHECKS).join(', ')}, all`); process.exit(1); }
  console.log(`${m}: ${await CHECKS[m]()}`);
}
