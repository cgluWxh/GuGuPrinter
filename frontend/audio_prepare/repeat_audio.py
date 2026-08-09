#!/usr/bin/env python3
import random
import subprocess
import sys

input_file = sys.argv[1] if len(sys.argv) > 1 else "8月7日_nopop_clip.mp3"
output_file = sys.argv[2] if len(sys.argv) > 2 else "8月7日_x10.mp3"
repeats = 15
fade = 0.03
random.seed()
sample_rate = 48000

tempos = [random.uniform(0.6, 0.8) for _ in range(repeats)]
pitches = [random.uniform(0.99, 1.01) for _ in range(repeats)]

filter_parts = []
for i, (t, p) in enumerate(zip(tempos, pitches)):
    filter_parts.append(f"[0:a]asetrate={sample_rate * p:.1f},aresample={sample_rate},atempo={t / p:.4f}[a{i}];")

prev = "a0"
for i in range(1, repeats):
    out = f"f{i}"
    filter_parts.append(f"[{prev}][a{i}]acrossfade=d={fade}:c1=tri:c2=tri[{out}];")
    prev = out

filter_graph = "".join(filter_parts)
filter_graph += f"[{prev}]aformat=sample_rates=48000[aout]"

cmd = [
    "ffmpeg", "-y", "-i", input_file,
    "-filter_complex", filter_graph,
    "-map", "[aout]",
    "-c:a", "libmp3lame", "-q:a", "2",
    output_file,
]

print("tempos:", [f"{t:.4f}" for t in tempos])
print("pitches:", [f"{p:.4f}" for p in pitches])
print("crossfade:", fade)
subprocess.run(cmd, check=True)
print("done:", output_file)
