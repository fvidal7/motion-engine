// Synthesized score: piseiro / forró eletrônico, 128 bpm, 8 bars = 15 s exactly.
//   node score.mjs audio/track.wav
// Bar 1 opens on an impact (the hook), bars 2–6 groove, bar 7 breaks down with a riser,
// bar 8 is one final stab that rings out. Seeded noise only, so every run writes the same file.
import { writeFileSync } from 'node:fs';

const SR = 48000, BPM = 128, BEAT = 60 / BPM, S16 = BEAT / 4, BAR = BEAT * 4, LEN = 15;
const N = Math.round(LEN * SR);
const L = new Float32Array(N), R = new Float32Array(N);

let seed = 7; const noise = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2147483648 - 1;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const TAU = 2 * Math.PI;

// Render fn(t, i) for len seconds at time t0, panned -1..1, into the stereo bus
function add(t0, len, pan, fn) {
  const s0 = Math.round(t0 * SR), gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < len * SR && s0 + i < N; i++) {
    if (s0 + i < 0) continue;
    const v = fn(i / SR, i); L[s0 + i] += v * gl; R[s0 + i] += v * gr;
  }
}
const lowpass = (cut) => { let y = 0; const a = 1 - Math.exp(-TAU * cut / SR); return (x) => (y += a * (x - y)); };
const highpass = (cut) => { const lp = lowpass(cut); return (x) => x - lp(x); };

// ---- voices -------------------------------------------------------------------------------
const kick = (t0, amp = 1) => add(t0, 0.45, 0, (t) => {
  const ph = TAU * (45 * t + 85 * (1 - Math.exp(-t * 28)) / 28);       // pitch sweeps 130 → 45 Hz
  return (Math.sin(ph) * Math.exp(-t * 7) + 0.3 * Math.exp(-t * 400) * Math.sin(TAU * 1800 * t)) * amp * 0.95;
});
const zabumba = (t0, amp = 1) => { const lp = lowpass(900); add(t0, 0.3, -0.1, (t) =>
  (Math.sin(TAU * (72 * t + 30 * (1 - Math.exp(-t * 20)) / 20)) * Math.exp(-t * 11) + lp(noise()) * 0.5 * Math.exp(-t * 40)) * amp * 0.7); };
const clap = (t0, amp = 1) => { const hp = highpass(900), lp = lowpass(4000); add(t0, 0.25, 0.15, (t) => {
  const env = Math.exp(-t * 22) + (t < 0.03 ? Math.exp(-((t % 0.01) * 300)) * 0.6 : 0);
  return lp(hp(noise())) * env * amp * 0.45; }); };
const triangle = (t0, open, amp = 1) => add(t0, open ? 0.5 : 0.08, 0.45, (t) => {
  const d = open ? 7 : 55;
  return (Math.sin(TAU * 4240 * t) + 0.6 * Math.sin(TAU * 6110 * t) + 0.4 * Math.sin(TAU * 8930 * t)) * Math.exp(-t * d) * amp * 0.07;
});
const bass = (t0, m, len, amp = 1) => { const lp = lowpass(420); const f = hz(m); add(t0, len + 0.05, 0, (t) => {
  const saw = 2 * ((f * t) % 1) - 1, sub = Math.sin(TAU * f * t);
  const env = Math.min(1, t * 400) * Math.exp(-t * 4) * (t < len ? 1 : Math.exp(-(t - len) * 120));
  return (lp(saw) * 0.8 + sub * 0.6) * env * amp * 0.55; }); };
// "Teclado": pulse lead with vibrato, the forró accordion stand-in. Dry + dotted-eighth echo.
const lead = (t0, m, len, amp = 1) => { const lp = lowpass(3200); const f = hz(m);
  const voice = (t) => { const vib = 1 + 0.006 * Math.sin(TAU * 5.5 * t) * Math.min(1, t * 6);
    const ph = (f * vib * t) % 1, pulse = ph < 0.32 ? 1 : -1, saw = 2 * ((f * 1.004 * t) % 1) - 1;
    const env = Math.min(1, t * 300) * (0.55 + 0.45 * Math.exp(-t * 10)) * (t < len ? 1 : Math.exp(-(t - len) * 60));
    return lp(pulse * 0.6 + saw * 0.4) * env * amp * 0.16; };
  add(t0, len + 0.1, -0.25, voice);
  add(t0 + BEAT * 0.75, len + 0.1, 0.5, (t) => voice(t) * 0.32);
  add(t0 + BEAT * 1.5, len + 0.1, -0.6, (t) => voice(t) * 0.14);
};
const stab = (t0, notes, len, amp = 1) => { for (const [k, m] of notes.entries()) for (const det of [-0.08, 0.08]) {
  const lp = lowpass(2600), f = hz(m + det);
  add(t0, len, det < 0 ? -0.5 : 0.5, (t) => lp(2 * ((f * t + k * 0.13) % 1) - 1) * Math.min(1, t * 500) * Math.exp(-t * 2.2) * amp * 0.07); } };
const crash = (t0, amp = 1) => { const hp = highpass(5000); add(t0, 2.2, 0.2, (t) => hp(noise()) * Math.exp(-t * 2.4) * amp * 0.22); };
const riser = (t0, len) => { let y = 0; add(t0, len, 0, (t) => {   // noise with an opening lowpass
  const k = t / len, a = 1 - Math.exp(-TAU * (200 + 7000 * k * k) / SR);
  return (y += a * (noise() - y)) * k * k * 0.35; }); };

// ---- arrangement ------------------------------------------------------------------------
// One chord per bar: G F C D G F (C→D break) G
const ROOT = [43, 41, 36, 38, 43, 41, 36, 43];
const CHORD = { 43: [55, 59, 62, 67], 41: [53, 57, 60, 65], 36: [52, 55, 60, 64], 38: [54, 57, 62, 66] };
const PHRASE = {
  43: [[0, 74, 2], [2, 76, 1], [3, 77, 1], [4, 76, 2], [6, 74, 2], [8, 71, 2], [10, 74, 2], [12, 72, 2], [14, 71, 2]],
  41: [[0, 72, 2], [2, 74, 1], [3, 72, 1], [4, 69, 2], [6, 72, 2], [8, 77, 2], [10, 76, 2], [12, 74, 2], [14, 72, 2]],
  36: [[0, 72, 2], [2, 76, 2], [4, 79, 3], [7, 76, 1], [8, 74, 2], [10, 72, 2], [12, 71, 2], [14, 72, 2]],
  38: [[0, 74, 2], [2, 78, 2], [4, 81, 3], [7, 78, 1], [8, 74, 2], [10, 72, 2], [12, 71, 2], [14, 69, 2]],
};
const BASS = [[0, 0, 2], [3, 0, 1], [6, 7, 2], [8, 12, 2], [11, 7, 1], [14, 0, 2]];   // [16th, semitones, length]

// Bar 1, t=0: the hook lands on an impact
kick(0, 1.2); crash(0); stab(0, CHORD[43], 1.2, 1.3); bass(0, 43, BEAT * 1.5, 1.2);

for (let bar = 0; bar < 7; bar++) {
  const b0 = bar * BAR, root = ROOT[bar], brk = bar === 6;
  for (let s = 0; s < 16; s++) {
    const t = b0 + s * S16;
    if (bar === 0 && s < 4) continue;                               // let the impact ring for a beat
    if (!brk) {
      if (s % 8 === 0) kick(t, s === 0 ? 1.1 : 0.7);                 // TUM on 1, lighter on 3
      if (s === 6 || s === 14) zabumba(t);
      if (s === 3 || s === 11) zabumba(t, 0.45);
      if (s % 8 === 4) clap(t);
    }
    if (!brk || s < 8) triangle(t, s % 4 === 2, s % 4 === 2 ? 1 : 0.6);   // tin-TIN, the forró triangle
  }
  if (!brk) for (const [s, st, len] of BASS) if (!(bar === 0 && s < 4)) bass(b0 + s * S16, root + st, len * S16);
  if (bar >= 1 && bar <= 5) for (const [s, m, len] of PHRASE[root]) lead(b0 + s * S16, m, len * S16);
  if (brk) {                                                       // breakdown: chords only, riser into the final stab
    stab(b0, CHORD[36], BEAT * 2, 0.9); stab(b0 + BEAT * 2, CHORD[38], BEAT * 2, 0.9);
    lead(b0, 72, BEAT * 1.5, 0.8); lead(b0 + BEAT * 2, 74, BEAT * 1.5, 0.8);
    riser(b0 + BEAT * 2, BEAT * 2);
  }
}
// Bar 8: final stab, everything rings out to 15 s
const END = 7 * BAR;
kick(END, 1.2); crash(END, 1.1); stab(END, CHORD[43].concat(71), LEN - END, 1.4); bass(END, 43, LEN - END - 0.1, 1.1);
lead(END, 79, BEAT * 2, 0.9); lead(END, 74, BEAT * 2, 0.6);

// ---- write: soft fade on the last 80 ms, bus saturation, peak to -1 dBFS, 16-bit stereo WAV ----
// tanh on the master tames the kick transients, so mix.mjs reaches -14 LUFS without running into -1 dBTP
for (let i = 0; i < N; i++) { const k = Math.min(1, (N - i) / (0.08 * SR)); L[i] *= k; R[i] *= k; }
let pre = 0; for (let i = 0; i < N; i++) pre = Math.max(pre, Math.abs(L[i]), Math.abs(R[i]));
const DRIVE = 1.9;
for (let i = 0; i < N; i++) { L[i] = Math.tanh(DRIVE * L[i] / pre); R[i] = Math.tanh(DRIVE * R[i] / pre); }
let peak = 0; for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = 0.891 / peak;
const b = Buffer.alloc(44 + N * 4);
b.write('RIFF', 0); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVEfmt ', 8);
b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34);
b.write('data', 36); b.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * g)) * 32767), 44 + i * 4);
  b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * g)) * 32767), 46 + i * 4);
}
writeFileSync(process.argv[2] ?? 'audio/track.wav', b);
console.log(`score: ${BPM} bpm, ${LEN}s, peak scaled ×${g.toFixed(2)} → ${process.argv[2] ?? 'audio/track.wav'}`);
