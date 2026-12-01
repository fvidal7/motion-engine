// Motion primitives. Every function is a pure function of time.
// Loaded as a classic <script src> (file:// blocks ES modules), so everything lands on window;
// the tail also exports for Node when the file is imported elsewhere.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// Closed-form damped spring, 0 → 1. Pure function of time.
function spring(t, k = 170, d = 26) {
  if (t <= 0) return 0;
  const w0 = Math.sqrt(k), z = d / (2 * w0);
  if (z < 1) {
    const wd = w0 * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + (z * w0 / wd) * Math.sin(wd * t));
  }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);      // z >= 1 treated as critical
}

// Seeded noise, never Math.random: the render must be identical every run
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// keys: [[time, value], ...] sorted by time. Returns the value at t.
function track(t, keys, k = 170, d = 26) {
  let v = keys[0][1];
  for (let i = 1; i < keys.length; i++)
    v += (keys[i][1] - keys[i - 1][1]) * spring(t - keys[i][0], k, d);
  return v;
}

// A tab indicator that stretches: leading edge is stiffer than trailing edge
function indicator(t, stops) {                    // stops: [[time, x], ...]
  const lead  = track(t, stops, 320, 30);
  const trail = track(t, stops, 140, 22);
  return { left: Math.min(lead, trail), right: Math.max(lead, trail) + 120 };
}

// Text inside a morphing box: in after the morph starts, out before the next one
function swapAlpha(t, tIn, tOut) {
  return Math.min(clamp((t - tIn - 0.08) / 0.12), clamp((tOut - 0.1 - t) / 0.1));
}

// Seamless loop: pin the last frame to the first
const loopT = (t, dur) => ((t % dur) + dur) % dur;

// Canvas sized from the URL, so one film renders every format:
//   ?w=1080&h=1920 sets the layout size (render.mjs --format / --size), ?scale=0.5 draws it at lower
//   resolution (animatics). Lay out in W×H units and call frame() at the top of draw().
function stage(canvas, defW = 1080, defH = 1920) {
  const q = new URLSearchParams(location.search);
  const W = Number(q.get('w') || defW), H = Number(q.get('h') || defH), S = Number(q.get('scale') || 1);
  canvas.width = Math.round(W * S); canvas.height = Math.round(H * S);
  const g = canvas.getContext('2d');
  return { W, H, S, g, frame: () => g.setTransform(S, 0, 0, S, 0, 0) };
}

if (typeof module !== 'undefined') module.exports = { clamp, spring, rng, track, indicator, swapAlpha, loopT };
