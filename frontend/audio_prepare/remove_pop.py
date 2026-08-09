#!/usr/bin/env python3
import subprocess
import sys
import os
import tempfile

import numpy as np
from scipy import signal

input_file = sys.argv[1] if len(sys.argv) > 1 else "8月7日.MP3"
output_file = sys.argv[2] if len(sys.argv) > 2 else "8月7日_nopop.mp3"
sr = 48000
wlen = 1024
hop = 256
bin_thr = 2.0
tap_margin = 0.03

with tempfile.NamedTemporaryFile(suffix=".raw", delete=False) as f:
    raw_path = f.name
subprocess.run(
    ["ffmpeg", "-y", "-i", input_file, "-ac", "2", "-ar", str(sr), "-f", "f32le", raw_path],
    check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)
x = np.fromfile(raw_path, dtype=np.float32)
os.unlink(raw_path)
n = len(x) // 2
x = x[: n * 2].reshape(-1, 2)

win = signal.windows.hann(wlen, sym=False)


def stft(u, wl, hp):
    pad = wl // 2
    u = np.concatenate([np.zeros(pad), u, np.zeros(pad)])
    npad = len(u)
    extra = (hp - (npad - wl) % hp) % hp
    u = np.concatenate([u, np.zeros(extra)])
    nframes = (len(u) - wl) // hp + 1
    frames = np.zeros((wl // 2 + 1, nframes), dtype=complex)
    w = signal.windows.hann(wl, sym=False)
    for i in range(nframes):
        s = i * hp
        frames[:, i] = np.fft.rfft(u[s:s + wl] * w, wl)
    return frames


def istft(frames):
    wl = (frames.shape[0] - 1) * 2
    npad = (frames.shape[1] - 1) * hop + wlen
    acc = np.zeros(npad)
    wsum = np.zeros(npad)
    w = signal.windows.hann(wlen, sym=False)
    for i in range(frames.shape[1]):
        s = i * hop
        seg = np.fft.irfft(frames[:, i], wlen)[:wlen] * w
        acc[s:s + wlen] += seg
        wsum[s:s + wlen] += w ** 2
    out = acc / np.maximum(wsum, 1e-12)
    pad = wlen // 2
    return out[pad:pad + n]


mono = x.mean(axis=1)
mag = stft(mono, 512, 128)
mags = np.abs(mag)
flux = np.zeros(mags.shape[1])
d = np.diff(mags, axis=1)
flux[1:] = np.sum(np.maximum(d, 0), axis=0)
flux[0] = flux[1]
med = np.median(flux)
mad = np.median(np.abs(flux - med))
thr = med + 6 * mad
tap_times = []
for i in range(1, len(flux) - 1):
    if flux[i] > thr and flux[i] >= flux[i - 1] and flux[i] > flux[i + 1]:
        tap_times.append(i * 128 / sr)
print("tap onsets (s):", [f"{t:.4f}" for t in tap_times])

extra = (hop - n % hop) % hop
nframes = (n + extra) // hop + 1
gating_frames = np.zeros(nframes, dtype=bool)
for t in tap_times:
    s = max(0, int((t - tap_margin) * sr / hop))
    e = min(len(gating_frames), int((t + tap_margin) * sr / hop) + 1)
    gating_frames[s:e] = True

out = np.zeros_like(x)
for ch in range(2):
    z = stft(x[:, ch], wlen, hop)
    magz = np.abs(z)
    medm = np.median(magz, axis=1, keepdims=True)
    ratio = magz / np.maximum(medm, 1e-6)
    gain = np.ones_like(magz)
    hot = (ratio > bin_thr) & gating_frames[None, :]
    if np.any(hot):
        g = np.minimum(1.0, medm / np.maximum(magz, 1e-6))
        gain[hot] = g[hot]
        for i in range(gain.shape[1]):
            if gating_frames[i]:
                gain[:, i] = np.convolve(gain[:, i], np.ones(3) / 3, mode="same")
        print(f"channel {ch}: suppressed {int(np.count_nonzero(hot))} bins in tap windows")
    out[:, ch] = istft(z * gain)

out = np.clip(out, -1.0, 1.0)
subprocess.run(
    ["ffmpeg", "-y", "-f", "f32le", "-ar", str(sr), "-ac", "2", "-i", "-",
     "-c:a", "libmp3lame", "-q:a", "2", output_file],
    input=out.astype(np.float32).tobytes(), check=True,
)
print("done:", output_file)
