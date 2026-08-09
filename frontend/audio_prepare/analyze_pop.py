#!/usr/bin/env python3
import subprocess
import sys
import os
import tempfile

import numpy as np

input_file = sys.argv[1] if len(sys.argv) > 1 else "8月7日.MP3"

with tempfile.NamedTemporaryFile(suffix=".raw", delete=False) as f:
    raw_path = f.name

subprocess.run(
    ["ffmpeg", "-y", "-i", input_file, "-ac", "1", "-ar", "48000", "-f", "f32le", raw_path],
    check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
)

sr = 48000
x = np.fromfile(raw_path, dtype=np.float32)
os.unlink(raw_path)

print(f"duration: {len(x) / sr:.3f}s  ({len(x)} samples)")

peak = np.max(np.abs(x))
print(f"peak amplitude: {peak:.4f}")

clipping = np.count_nonzero(np.abs(x) > 0.99)
print(f"samples > 0.99 (near clip): {clipping}")

frame = sr // 200
nframes = len(x) // frame
frm = np.arange(nframes) * frame
env = np.abs(x)
rms = np.array([np.sqrt(np.mean(env[s:s + frame] ** 2)) for s in frm])
med = np.median(rms)
mad = np.median(np.abs(rms - med))
thr = med + 4 * mad
print(f"median frame RMS: {med:.5f}  burst threshold: {thr:.5f}")

on = rms > thr
runs = []
s = 0
while s < nframes:
    if on[s]:
        e = s
        while e + 1 < nframes and on[e + 1]:
            e += 1
        runs.append((s, e))
        s = e + 1
    else:
        s += 1

groups = []
for s, e in runs:
    seg = env[s * frame:(e + 1) * frame]
    gs = s * frame + int(np.argmax(seg))
    ge = e * frame + frame
    groups.append((gs, ge))

print(f"bursts detected: {len(groups)}")
for gs, ge in groups:
    t0 = gs / sr
    t1 = ge / sr
    amp = np.max(np.abs(x[gs:ge + 2]))
    print(f"  t={t0:.4f}s -> {t1:.4f}s  amp={amp:.4f}")

if os.environ.get("PLOT"):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    t = np.arange(len(x)) / sr
    fig, ax = plt.subplots(2, 1, figsize=(12, 6), sharex=True)
    ax[0].plot(t, x, lw=0.5)
    ax[0].set_title(input_file)
    env = np.abs(x)
    ax[1].plot(t, env, lw=0.5, color="tab:orange")
    for gs, ge in groups:
        ax[0].axvspan(gs / sr, ge / sr, color="red", alpha=0.3)
    fig.tight_layout()
    out = input_file.rsplit(".", 1)[0] + "_analyze.png"
    fig.savefig(out, dpi=120)
    print("plot saved:", out)
