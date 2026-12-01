# Motion studio rules

## Render contract
- Every film is a pure function of time: `window.seek(t)` paints frame t.
- No CSS transitions, no setTimeout, no requestAnimationFrame in render mode,
  no state carried between frames. Seeded noise only (mulberry32), never Math.random.
- Render with `node render.mjs`, encode H.264 yuv420p, CRF 16.

## Look
- Banned defaults: centered title on gradient, everything fading in,
  corner labels and frame borders, glow on UI chrome, generic particle bursts.
- One display face, one UI face. One accent color unless the brief says otherwise.
- Every 2 to 4 seconds something new must happen on screen.

## Sound
- Score and SFX are synthesized in code unless a track is supplied.
- Place hits on the measured beat grid (beats.json). Loudness -14 LUFS.

## Project layout and pipeline
- `refs/` style references · `assets/` logos, fonts, product images · `docs/` style guide, shot list, review log
- `audio/track.wav` music · `audio/sfx.wav` · `audio/voice.wav` · `audio/mix.wav` final mix · `out/` renders
- Films build the canvas with `stage()` from `lib/motion.js` and lay out in W×H, so every format renders.
0. Store/site source: `node capture.mjs <URL> --out refs/site` (see the store-brief skill)
1. `python beats.py audio/track.wav beats.json`
2. `node sfx.mjs cues.json audio/sfx.wav`
3. `node render.mjs --format 9:16,1:1,16:9 --audio none` (animatic: `--format 16:9 --scale 0.5 --sub 1`)
4. `node mix.mjs --video out/film_9x16.mp4 --final out/final.mp4` (-14 LUFS, music ducks under voice)
5. `node check.mjs all` and `node render.mjs --frame <t>` for the poster

## Loop before you show me anything
1. Render one frame per beat as a contact sheet and LOOK at it.
2. Score it 1-10 on: hook in first 2s, readability at phone size,
   motion quality, variety, brand accuracy, sound sync.
3. Fix the 3 worst problems. Repeat until every score is 8+.
4. Only then do the full render.
