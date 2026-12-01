# python beats.py song.wav beats.json   (the animation reads this file)
# python beats.py song.wav beats.json --bpm 128   when the tempo is known (synthesized score, syncopated
#   styles the tracker halves or reads as 2/3): the period is fixed and the phase is measured from the audio.
# On Windows PowerShell, pass the output path instead of `> beats.json`: PS 5.1 redirects as UTF-16.
import sys, json, numpy as np, librosa

args = [a for a in sys.argv[1:]]
bpm_hint = float(args[args.index("--bpm") + 1]) if "--bpm" in args else None
if bpm_hint: i = args.index("--bpm"); del args[i:i + 2]

y, sr = librosa.load(args[0], sr=None, mono=True)
onset = librosa.onset.onset_strength(y=y, sr=sr)
if bpm_hint:
    # Slide a fixed grid over the onset envelope; keep the phase where the beats land on the strongest attacks
    hop, period = 512, 60 / bpm_hint
    env_t = librosa.frames_to_time(np.arange(len(onset)), sr=sr, hop_length=hop)
    dur = len(y) / sr
    phases = np.arange(0, period, 0.002)
    score = [np.interp(np.arange(p, dur, period), env_t, onset).mean() for p in phases]
    phase = phases[int(np.argmax(score))]
    beat_times = np.arange(phase, dur - 1e-6, period)
    frames = librosa.time_to_frames(beat_times, sr=sr, hop_length=hop)
    tempo = bpm_hint
else:
    tempo, frames = librosa.beat.beat_track(y=y, sr=sr, units="frames")
beats = librosa.frames_to_time(frames, sr=sr).round(3).tolist() if not bpm_hint else beat_times.round(3).tolist()

peaks = librosa.util.peak_pick(onset, pre_max=3, post_max=3, pre_avg=3,
                               post_avg=5, delta=0.5, wait=10)
# The first detected beat is not always beat 1 of the bar: pick the 4-beat phase with the strongest attacks
# With --bpm, judge by the kick band only: claps and syncopated low toms otherwise win the vote
bar_env = librosa.onset.onset_strength(y=y, sr=sr, fmax=160, n_mels=12) if bpm_hint else onset
phase = int(np.argmax([bar_env[frames[p::4]].mean() if len(frames) > p else 0 for p in range(4)]))
out = open(args[1], "w", encoding="utf-8") if len(args) > 1 else sys.stdout
json.dump({
    "bpm": float(np.atleast_1d(tempo)[0]),
    "beats": beats,                                   # state changes go here
    "downbeats": beats[phase::4],                     # big moments go here
    "hits": librosa.frames_to_time(peaks, sr=sr).round(3).tolist(),  # SFX go here
}, out, indent=1)
