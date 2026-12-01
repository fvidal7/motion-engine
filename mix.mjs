// Mix music + SFX (+ voice) and normalize to -14 LUFS integrated, -1 dBTP (two-pass loudnorm).
//   node mix.mjs                          audio/track.wav + audio/sfx.wav (+ audio/voice.wav) → audio/mix.wav
//   node mix.mjs --video out/film.mp4     …then mux into out/final.mp4 (video copied, not re-encoded)
//   options: --track --sfx --voice <file|none>  --music-db 0 --sfx-db 0 --voice-db 0  --lufs -14
//            --out audio/mix.wav  --final out/final.mp4
// Any input may be missing; at least one must exist. With a voice track, the music ducks under it.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const pick = (name, def) => { const f = opt(name, def); return f !== 'none' && existsSync(f) ? f : null; };
const TRACK = pick('track', 'audio/track.wav'), SFX = pick('sfx', 'audio/sfx.wav'), VOICE = pick('voice', 'audio/voice.wav');
const LUFS = Number(opt('lufs', -14)), TP = -1, LRA = 11;
const OUT = opt('out', 'audio/mix.wav'), VIDEO = opt('video', null), FINAL = opt('final', 'out/final.mp4');
if (!TRACK && !SFX && !VOICE) throw new Error('nothing to mix: none of --track, --sfx, --voice exists');

function ff(a, quiet = true) {
  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-nostats', ...a], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status) throw new Error(`ffmpeg failed:\n${r.stderr.slice(-2000)}`);
  return r.stderr;
}

// Inputs → 48 kHz stereo, gain-staged; the voice keys a sidechain compressor on the music
const inputs = [], chains = [], mixIn = [];
const add = (file, label, db) => {
  const i = inputs.push('-i', file) / 2 - 1;
  chains.push(`[${i}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${db}dB[${label}]`);
};
if (TRACK) add(TRACK, 'm', Number(opt('music-db', 0)));
if (SFX) add(SFX, 's', Number(opt('sfx-db', 0)));
if (VOICE) add(VOICE, 'v', Number(opt('voice-db', 0)));
if (TRACK && VOICE) {
  // apad on the key: the compressor stops at its shortest input, which would cut the music when the voice ends
  chains.push('[v]asplit[v1][vk]', '[vk]apad[vkp]', '[m][vkp]sidechaincompress=threshold=0.05:ratio=3:attack=20:release=350[md]');
  mixIn.push('[md]', SFX && '[s]', '[v1]');
} else mixIn.push(TRACK && '[m]', SFX && '[s]', VOICE && '[v]');
const parts = mixIn.filter(Boolean);
const graph = [...chains, `${parts.join('')}amix=inputs=${parts.length}:normalize=0:duration=longest[mix]`];

// Pass 1: measure. Pass 2: apply the measured values in linear mode (no pumping), back to 48 kHz.
const measure = ff([...inputs, '-filter_complex', `${graph.join(';')};[mix]loudnorm=I=${LUFS}:TP=${TP}:LRA=${LRA}:print_format=json[o]`, '-map', '[o]', '-f', 'null', '-']);
const m = JSON.parse(measure.slice(measure.lastIndexOf('{'), measure.lastIndexOf('}') + 1));
const norm = `loudnorm=I=${LUFS}:TP=${TP}:LRA=${LRA}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
mkdirSync(dirname(OUT), { recursive: true });
ff([...inputs, '-filter_complex', `${graph.join(';')};[mix]${norm},aresample=48000[o]`, '-map', '[o]', '-c:a', 'pcm_s24le', OUT]);

// Verify what actually came out
const check = ff(['-i', OUT, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
const summary = check.slice(check.lastIndexOf('Summary:'));
const I = summary.match(/I:\s+(-?[\d.]+) LUFS/)?.[1], peak = summary.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1];
console.log(`mix: ${[TRACK, SFX, VOICE].filter(Boolean).join(' + ')}${TRACK && VOICE ? ' (music ducked under voice)' : ''}`);
console.log(`     ${I} LUFS integrated, true peak ${peak} dBTP (target ${LUFS} / ${TP}) → ${OUT}`);
if (Math.abs(Number(I) - LUFS) > 1) console.log('     ⚠ more than 1 LU off target: loudnorm fell back to dynamic mode or the mix is mostly silence');

if (VIDEO) {
  mkdirSync(dirname(FINAL), { recursive: true });
  ff(['-i', VIDEO, '-i', OUT, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', 'apad', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', FINAL]);
  console.log(`     muxed with ${VIDEO} → ${FINAL}`);
}
