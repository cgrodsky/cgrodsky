#!/usr/bin/env python3
"""Cooking Plus - turn the sound files Cam sent into the form the game can play.

    python3 cooking-plus/tools/sounds/make_sounds.py

Reads  cooking-plus/assets/uploads/sounds/*.mp3   (the four stock sounds he picked, untouched. They are NOT
                                                   kept in git - SOURCES.md in that folder says where they
                                                   come from and what they must be called)
Writes cooking-plus/build/sounds/*.ogg            (what build_cp_pack.py puts into the resource pack)

Why this is needed: Bedrock plays .ogg / .wav / .fsb, not .mp3. A sound that should come FROM a block must
be mono (a stereo file plays at full volume everywhere). Nothing is made up here: every sample is from his files.
What is done to each file is listed in SOUNDS below. The .ogg files are kept in git, so the pack build
itself needs neither ffmpeg nor numpy. Needs: ffmpeg (with libvorbis) and numpy.
"""
import os, subprocess, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.normpath(os.path.join(HERE, "..", "..", "assets", "uploads", "sounds"))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "build", "sounds"))
SR = 44100

def read(name):
    raw = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", os.path.join(SRC, name),
                          "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], check=True, stdout=subprocess.PIPE).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)

def write(name, a, quality="5"):
    a = np.clip(a, -1.0, 1.0).astype(np.float32)
    dst = os.path.join(OUT, name)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1",
                    "-i", "-", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact",
                    "-c:a", "libvorbis", "-q:a", quality, dst], check=True, input=a.tobytes())
    print("  %-22s %6.2f s  %7d bytes" % (name, len(a) / SR, os.path.getsize(dst)))

def fade(a, t_in=0.004, t_out=0.03):
    a = a.copy(); n = int(t_in * SR); m = int(t_out * SR)
    if n: a[:n] *= np.linspace(0, 1, n)
    if m: a[-m:] *= np.linspace(1, 0, m)
    return a

def s(t): return int(round(t * SR))

def microwave(a):
    """His recording runs two minutes: a start click, the hum, the hum stopping at 121.2 s, four beeps.
    The Microwave cooks for 15 seconds. Kept: his first 13 s, then his last 6.8 s (2 s of hum, the stop,
    the beeps), joined with a 0.2 s cross-fade inside the hum. So the hum stops and the first beep comes
    exactly 15 seconds after the start - when the timer on the screen reaches 00:00."""
    cook, tail_hum, hum_stop, xf = 15.0, 2.0, 121.2, 0.2
    head = a[:s(cook - tail_hum)]
    cut = s(hum_stop - tail_hum)
    # line the 120 Hz hum of the two pieces up, so the cross-fade does not go quiet for a moment
    win = a[len(head) - s(xf):len(head)]
    best = max(range(-s(1 / 60), s(1 / 60)), key=lambda d: float(np.dot(win, a[cut + d - s(xf):cut + d])))
    cut += best
    tail = a[cut - s(xf):]
    ramp = np.linspace(0, 1, s(xf))
    out = np.concatenate([head[:-s(xf)], head[-s(xf):] * (1 - ramp) + tail[:s(xf)] * ramp, tail[s(xf):]])
    return fade(out, 0.004, 0.05)

def chops(a):
    """His file holds six separate chops with silence between them. Each chop becomes its own file, so a
    cut plays one chop (the game picks one of the six at random)."""
    loud = np.abs(a) > 0.003
    idx = np.flatnonzero(loud)
    starts = [idx[0]] + [idx[i] for i in range(1, len(idx)) if idx[i] - idx[i - 1] > s(0.35)]
    out = []
    for i, st in enumerate(starts):
        end = starts[i + 1] - s(0.05) if i + 1 < len(starts) else len(a)
        end = min(end, st + s(0.8))
        out.append(fade(a[max(0, st - s(0.02)):end], 0.003, 0.05))
    return out

def main():
    os.makedirs(OUT, exist_ok=True)
    print("writing", OUT)
    write("microwave_run.ogg", microwave(read("bretbernhoft-microwave-02-463702_2.mp3")), "4")
    write("microwave_button.ogg", fade(read("freesound_community-microwave-button-82493.mp3"), 0.002, 0.02))
    pour = read("dragon-studio-coffee-pouring-into-a-cup-467478.mp3")
    pour = pour[:s(2.75)] * 10 ** (9 / 20.0)           # the last half second is silence; his file is quiet: +9 dB (peak -3 dB)
    write("coffee_pour.ogg", fade(pour, 0.004, 0.08))
    cs = chops(read("floraphonic-knife-cut-veggies-foley-4-211705.mp3"))
    assert len(cs) == 6, len(cs)
    for i, c in enumerate(cs):
        write("knife_cut_%d.ogg" % (i + 1), c)

if __name__ == "__main__":
    sys.exit(main())
