#!/usr/bin/env python3
import subprocess
import sys
import os
import tempfile

import numpy as np
from scipy import signal

input_file = sys.argv[1] if len(sys.argv) > 1 else "finish.mp3"
output_file = sys.argv[2] if len(sys.argv) > 2 else "finish_nopiano.mp3"
sr = 48000
wlen = 8192
hop = 2048
remove_f0 = 293.66
boost_f0 = 226.6
boost_db = 6.0
floor_margin = 1.4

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


def stft(u):
    pad = wlen // 2
    u = np.concatenate([np.zeros(pad), u, np.zeros(pad)])
    npad = len(u)
    extra = (hop - (npad - wlen) % hop) % hop
    u = np.concatenate([u, np.zeros(extra)])
    nframes = (len(u) - wlen) // hop + 1
    frames = np.zeros((wlen // 2 + 1, nframes), dtype=complex)
    for i in range(nframes):
        s = i * hop
        frames[:, i] = np.fft.rfft(u[s:s + wlen] * win, wlen)
    return frames


def istft(frames):
    npad = (frames.shape[1] - 1) * hop + wlen
    acc = np.zeros(npad)
    wsum = np.zeros(npad)
    for i in range(frames.shape[1]):
        s = i * hop
        seg = np.fft.irfft(frames[:, i], wlen)[:wlen] * win
        acc[s:s + wlen] += seg
        wsum[s:s + wlen] += win ** 2
    out = acc / np.maximum(wsum, 1e-12)
    pad = wlen // 2
    return out[pad:pad + n]


freqs = np.fft.rfftfreq(wlen, 1 / sr)


def series(f0):
    hs = []
    h = 1
    while f0 * h < 9000:
        hs.append(f0 * h)
        h += 1
    return hs


def active_harmonics(f0, pmean):
    W = int(round(f0 * 0.4 / (sr / wlen)))
    half = int(round(f0 * 0.12 / (sr / wlen)))
    act = []
    for harm in series(f0):
        b = np.argmin(np.abs(fmean - harm))
        lo = max(0, b - W)
        hi = min(len(pmean), b + W + 1)
        excl = set(range(max(0, b - half), min(len(pmean), b + half + 1)))
        nb = [k for k in range(lo, hi) if k not in excl]
        if not nb:
            continue
        floor = np.median(pmean[nb])
        if pmean[b] > floor * 5:
            act.append(harm)
    return act


mono = x.mean(axis=1)
seg = mono[int(0.06 * sr):int(0.34 * sr)]
if len(seg) < wlen:
    seg = mono
fmean, pmean = signal.welch(seg, fs=sr, nperseg=min(wlen, len(seg)), nfft=wlen)
remove_harmonics = active_harmonics(remove_f0, pmean)
boost_harmonics = active_harmonics(boost_f0, pmean)
print("remove harmonics:", [f"{h:.0f}" for h in remove_harmonics])
print("boost harmonics:", [f"{h:.0f}" for h in boost_harmonics])
boost_amp = 10 ** (boost_db / 20)
print(f"boost: +{boost_db:.1f}dB ({boost_amp:.2f}x amplitude)")

out = np.zeros_like(x)
for ch in range(2):
    z = stft(x[:, ch])
    mag = np.abs(z)
    gain = np.ones_like(mag)
    W = int(round(remove_f0 * 0.4 / (sr / wlen)))
    half = int(round(remove_f0 * 0.12 / (sr / wlen)))
    peak_hw = 3
    for harm in remove_harmonics:
        win_bins = np.flatnonzero(np.abs(freqs - harm) <= 20)
        if len(win_bins) == 0:
            continue
        for frm in range(mag.shape[1]):
            b = win_bins[np.argmax(mag[win_bins, frm])]
            if mag[b, frm] < 1e-8:
                continue
            lo = max(0, b - W)
            hi = min(mag.shape[0], b + W + 1)
            excl = set(range(max(0, b - half), min(mag.shape[0], b + half + 1)))
            nb = [k for k in range(lo, hi) if k not in excl]
            if not nb:
                continue
            floor = np.median(mag[nb, frm])
            if mag[b, frm] < floor * floor_margin:
                continue
            g = floor * floor_margin / mag[b, frm]
            b0 = max(0, b - peak_hw)
            b1 = min(mag.shape[0], b + peak_hw + 1)
            gain[b0:b1, frm] = np.minimum(gain[b0:b1, frm], g)
    bw = int(round(boost_f0 * 0.2 / (sr / wlen)))
    for harm in boost_harmonics:
        win_bins = np.flatnonzero(np.abs(freqs - harm) <= 20)
        if len(win_bins) == 0:
            continue
        for frm in range(mag.shape[1]):
            b = win_bins[np.argmax(mag[win_bins, frm])]
            if mag[b, frm] < 1e-8:
                continue
            lo = max(0, b - bw)
            hi = min(mag.shape[0], b + bw + 1)
            floor = np.median(mag[lo:hi, frm])
            if mag[b, frm] < floor * 1.2:
                continue
            b0 = max(0, b - bw)
            b1 = min(mag.shape[0], b + bw + 1)
            x_axis = np.arange(b0, b1)
            ramp = 0.5 * (1 + np.cos(np.pi * (x_axis - b) / max(bw, 1)))
            gain[x_axis, frm] = np.maximum(gain[x_axis, frm], 1 + (boost_amp - 1) * ramp)
    att = (gain < 1.0).sum()
    nbo = (gain > 1.0).sum()
    print(f"channel {ch}: attenuated {int(att)}, boosted {int(nbo)} sample-frames")
    out[:, ch] = istft(z * gain)

out = np.clip(out, -1.0, 1.0)
subprocess.run(
    ["ffmpeg", "-y", "-f", "f32le", "-ar", str(sr), "-ac", "2", "-i", "-",
     "-c:a", "libmp3lame", "-q:a", "2", output_file],
    input=out.astype(np.float32).tobytes(), check=True,
)
print("done:", output_file)
