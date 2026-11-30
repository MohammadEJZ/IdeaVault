"""Generate a calm, royalty-free ambient track for the IdeaVault demo (no external assets).

Writes scripts/promo/music.wav — 48 kHz stereo, ~72 s, gentle pad + arpeggio + soft pulse.
"""
import math
import random
import wave
from pathlib import Path

import numpy as np

SR = 48000
BPM = 84
BEAT = 60.0 / BPM
BARS = 44
DURATION = BARS * 4 * BEAT
OUT = Path(__file__).resolve().parent / "music.wav"

# Dm – Bb – F – C  (vi–IV–I–V in F major), warm and unobtrusive
CHORDS = [
    [146.83, 174.61, 220.00],   # Dm  (D3 F3 A3)
    [116.54, 146.83, 174.61],   # Bb  (Bb2 D3 F3)
    [174.61, 220.00, 261.63],   # F   (F3 A3 C4)
    [130.81, 164.81, 196.00],   # C   (C3 E3 G3)
]
ARP = [0, 1, 2, 1, 2, 1, 0, 1]


def adsr(n, attack, decay, sustain, release, total):
    env = np.zeros(n)
    a = int(attack * SR)
    d = int(decay * SR)
    r = int(release * SR)
    s = max(0, n - a - d - r)
    env[:a] = np.linspace(0, 1, a, endpoint=False)
    env[a:a + d] = np.linspace(1, sustain, d, endpoint=False)
    env[a + d:a + d + s] = sustain
    env[a + d + s:] = np.linspace(sustain, 0, len(env) - (a + d + s))
    return env


def tone(freq, dur, kind="pad", gain=0.2):
    n = int(dur * SR)
    t = np.arange(n) / SR
    if kind == "pad":
        wave_ = (
            0.55 * np.sin(2 * math.pi * freq * t)
            + 0.22 * np.sin(2 * math.pi * freq * 2 * t + 0.4)
            + 0.10 * np.sin(2 * math.pi * freq * 3 * t + 0.9)
        )
        env = adsr(n, 0.9, 1.2, 0.55, 1.4, dur)
    elif kind == "pluck":
        wave_ = 0.6 * np.sin(2 * math.pi * freq * t) + 0.3 * np.sin(2 * math.pi * freq * 2.01 * t)
        env = np.exp(-t * 4.2)
    else:  # bass
        wave_ = np.sin(2 * math.pi * freq * t) + 0.2 * np.sin(2 * math.pi * freq * 0.5 * t)
        env = adsr(n, 0.05, 0.5, 0.6, 0.6, dur)
    # gentle low-pass for softness
    kernel = np.ones(24) / 24
    wave_ = np.convolve(wave_, kernel, mode="same")
    return (wave_ * env * gain).astype(np.float64)


def main():
    random.seed(7)
    total = int(DURATION * SR)
    left = np.zeros(total)
    right = np.zeros(total)

    def place(sig, at, pan=0.5):
        start = int(at * SR)
        end = min(total, start + len(sig))
        if start >= total:
            return
        seg = sig[: end - start]
        left[start:end] += seg * math.cos(pan * math.pi / 2)
        right[start:end] += seg * math.sin(pan * math.pi / 2)

    bar = 4 * BEAT
    for b in range(BARS):
        chord = CHORDS[b % 4]
        t0 = b * bar
        # pad: whole bar, slightly detuned between channels for width
        for i, f in enumerate(chord):
            place(tone(f, bar * 1.05, "pad", 0.16), t0, pan=0.32 + 0.18 * i)
        # bass on beat 1 and 3
        place(tone(chord[0] / 2, BEAT * 1.7, "bass", 0.22), t0, pan=0.5)
        place(tone(chord[0] / 2, BEAT * 1.7, "bass", 0.16), t0 + 2 * BEAT, pan=0.5)
        # arpeggio: eighth notes, quiet, panned alternately
        for step, idx in enumerate(ARP * 2):
            at = t0 + step * BEAT / 2
            f = chord[idx % 3] * 2
            jitter = random.uniform(-0.004, 0.004)
            place(tone(f * (1 + jitter), BEAT * 0.9, "pluck", 0.085), at, pan=0.5 + 0.22 * (1 if step % 2 else -1))

    # soft "pulse" every other bar for momentum
    for b in range(0, BARS, 2):
        n = int(0.22 * SR)
        t = np.arange(n) / SR
        kick = np.sin(2 * math.pi * 55 * t) * np.exp(-t * 18) * 0.16
        place(kick, b * bar, pan=0.5)

    mix = np.stack([left, right], axis=1)
    # master envelope: fade in/out, gentle limiter
    fade = int(2.0 * SR)
    env = np.ones(total)
    env[:fade] = np.linspace(0, 1, fade)
    env[-fade:] = np.linspace(1, 0, fade)
    mix *= env[:, None]
    peak = np.max(np.abs(mix)) or 1.0
    mix = mix / peak * 0.82
    mix = np.tanh(mix * 1.25) * 0.72  # soft saturation, keeps it warm

    data = (mix * 32767).astype(np.int16)
    with wave.open(str(OUT), "wb") as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(data.tobytes())
    print("music", OUT, f"{DURATION:.1f}s")


if __name__ == "__main__":
    main()
