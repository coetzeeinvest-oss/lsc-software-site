#!/usr/bin/env python3
"""Synthesises the reel's soundtrack (music + sound effects, no voiceover) and
writes it as a 16-bit stereo WAV. Every sound is timed to an event in the
animation (see world.js / ui.js). 120 bpm, so one bar = 2 s.

    python3 audio.py out.wav
"""
import sys
import wave
import numpy as np

SR = 44100
DUR = 18.0
N = int(SR * DUR)
rng = np.random.default_rng(7)

dry = np.zeros((2, N))
wet = np.zeros(N)          # reverb send


# ----------------------------------------------------------------- helpers
def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def put(sig, start, gain=1.0, pan=0.0, send=0.0):
    i = int(start * SR)
    if i >= N or len(sig) == 0:
        return
    seg = sig[: N - i]
    gl = np.cos((pan + 1) * np.pi / 4) * gain
    gr = np.sin((pan + 1) * np.pi / 4) * gain
    dry[0, i:i + len(seg)] += seg * gl
    dry[1, i:i + len(seg)] += seg * gr
    wet[i:i + len(seg)] += seg * gain * send


def put_st(sl, sr_, start, gain=1.0, send=0.0):
    i = int(start * SR)
    if i >= N:
        return
    m = min(len(sl), N - i)
    dry[0, i:i + m] += sl[:m] * gain
    dry[1, i:i + m] += sr_[:m] * gain
    wet[i:i + m] += (sl[:m] + sr_[:m]) * .5 * gain * send


def tt(dur):
    return np.arange(int(dur * SR)) / SR


def env_ad(n_s, a, d):
    x = np.arange(n_s) / SR
    return np.minimum(x / max(a, 1e-4), 1.0) * np.exp(-x / d)


def fade(sig, fin=.005, fout=.02):
    n = len(sig)
    a, b = int(fin * SR), int(fout * SR)
    if a:
        sig[:a] *= np.linspace(0, 1, a)
    if b:
        sig[-b:] *= np.linspace(1, 0, b)
    return sig


def eo3(x):
    return 1 - (1 - np.clip(x, 0, 1)) ** 3


def band_noise(dur, fc0, fc1, width=1.1, curve=lambda x: x, seed=0):
    """Noise whose centre frequency sweeps from fc0 to fc1 (STFT, 50% overlap Hann)."""
    n = int(dur * SR)
    r = np.random.default_rng(seed)
    noise = r.standard_normal(n + 4096)
    blk, hop = 2048, 1024
    win = np.hanning(blk)
    f = np.fft.rfftfreq(blk, 1 / SR); f[0] = 1
    out = np.zeros(n + blk)
    for s in range(0, n, hop):
        fc = fc0 * (fc1 / fc0) ** curve(s / n)
        mask = np.exp(-.5 * (np.log2(f / fc) / width) ** 2)
        out[s:s + blk] += np.fft.irfft(np.fft.rfft(noise[s:s + blk] * win) * mask)
    out = out[:n]
    return out / (np.sqrt(np.mean(out ** 2)) + 1e-9)


def lowpass(x, fc):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / (1 + (f / fc) ** 4)
    return np.fft.irfft(X, len(x))


def highpass(x, fc):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 - 1 / (1 + (f / fc) ** 4)
    return np.fft.irfft(X, len(x))


# ----------------------------------------------------------------- instruments
def bell(freq, dur=1.6, bright=1.0):
    x = tt(dur)
    s = (np.sin(2 * np.pi * freq * x) * np.exp(-x / .55)
         + .35 * bright * np.sin(2 * np.pi * freq * 2.76 * x) * np.exp(-x / .25)
         + .18 * bright * np.sin(2 * np.pi * freq * 5.4 * x) * np.exp(-x / .12)
         + .25 * np.sin(2 * np.pi * freq * 2.0 * x) * np.exp(-x / .35))
    s *= np.minimum(x / .003, 1)
    return fade(s * .6, 0, .05)


def pluck(freq, dur=.5):
    x = tt(dur)
    s = (np.sin(2 * np.pi * freq * x) + .45 * np.sin(2 * np.pi * freq * 2 * x) * np.exp(-x / .12)
         + .2 * np.sin(2 * np.pi * freq * 3 * x) * np.exp(-x / .07)) * np.exp(-x / .16)
    s *= np.minimum(x / .003, 1)
    return fade(s * .6, 0, .03)


def sonar(freq, dur=1.4):
    x = tt(dur)
    s = np.sin(2 * np.pi * freq * x) * np.exp(-x / .35) + .3 * np.sin(2 * np.pi * freq * 1.5 * x) * np.exp(-x / .2)
    s *= np.minimum(x / .004, 1)
    return fade(s * .7, 0, .05)


def pad_voice(freq, dur, att=.6, rel=.8):
    n = int((dur + rel) * SR)
    x = np.arange(n) / SR
    s = np.zeros(n)
    top = min(int(2400 / freq), 28)
    for det in (-.07, 0.0, .08):                       # 3 detuned voices
        f = freq * 2 ** (det / 12)
        ph = rng.uniform(0, 2 * np.pi)
        vib = 1 + .0012 * np.sin(2 * np.pi * (4.7 + det * 5) * x + ph)
        for h in range(1, top + 1):
            s += np.sin(2 * np.pi * f * h * x * vib + ph * h) / h ** 1.15
    e = np.minimum(x / att, 1) * np.where(x < dur, 1.0, np.exp(-(x - dur) / (rel / 3)))
    return s * e / 6


def kick(gain=1.0, f0=130, f1=46, dur=.5):
    x = tt(dur)
    f = f1 + (f0 - f1) * np.exp(-x / .035)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x / .17)
    s += .25 * np.sin(2 * np.pi * 2 * np.cumsum(f) / SR) * np.exp(-x / .05)
    return fade(s * gain, .001, .02)


def tick(dur=.05, hp=6500, gain=1.0):
    n = int(dur * SR)
    s = highpass(rng.standard_normal(n), hp) * np.exp(-np.arange(n) / SR / (dur / 4))
    return s / (np.max(np.abs(s)) + 1e-9) * gain


def bass(freq, dur):
    x = tt(dur + .2)
    s = np.sin(2 * np.pi * freq * x) + .35 * np.sin(2 * np.pi * freq * 2 * x) + .12 * np.sin(2 * np.pi * freq * 3 * x)
    e = np.minimum(x / .03, 1) * np.where(x < dur, np.exp(-x / 2.2), np.exp(-dur / 2.2) * np.exp(-(x - dur) / .06))
    return s * e


# ----------------------------------------------------------------- SCENE 1: the minibus (0 - 2.6 s)
def bus_sfx():
    T = 3.6
    n = int(T * SR)
    x = np.arange(n) / SR
    p = np.clip(x / 2.3, 0, 1)
    pos = -470 + 1010 * eo3(p)                                     # same curve as world.js
    vel = 1010 * 3 * (1 - p) ** 2 / 2.3 * (x < 2.3)                 # px/s
    f0 = 40 + 36 * (vel / 1300) ** .6
    ph = 2 * np.pi * np.cumsum(f0) / SR
    eng = sum(np.sin(h * ph + h) / h ** 1.25 for h in range(1, 9))
    eng *= (.6 + .4 * np.sin(2 * np.pi * (f0 / 2) * x))             # lumpy idle
    near = np.clip(1 - np.abs(pos - 540) / 1100, 0, 1)
    amp = (.32 + .68 * near) * (.55 + .45 * np.clip(vel / 900, 0, 1))
    amp = np.where(x < 2.3, amp, .36 * np.exp(-(x - 2.3) / .55))     # idles, then dies under the whoosh
    eng = eng * amp
    road = lowpass(rng.standard_normal(n), 700) * np.clip(vel / 1000, 0, 1) * 2.2 * (.3 + .7 * near)
    pass_hiss = band_noise(T, 900, 3000, 1.4, seed=3) * np.clip(vel / 1300, 0, 1) ** 1.5 * near * .5
    mono = (eng * .5 + road * .35 + pass_hiss * .55)
    pan = np.clip((pos - 540) / 540, -1, 1) * .8
    pan = np.where(x < 2.3, pan, 0)
    gl = np.cos((pan + 1) * np.pi / 4); gr = np.sin((pan + 1) * np.pi / 4)
    fo = np.clip((T - x) / .3, 0, 1)
    put_st(mono * gl * fo, mono * gr * fo, 0, .9, .12)
    # brake squeal-ish air release as it stops
    put(band_noise(.6, 4000, 2500, .6, seed=9) * np.exp(-tt(.6) / .18) * .5, 2.15, .12, 0, .2)


bus_sfx()

# ----------------------------------------------------------------- music: pads + bass
CHORDS = [  # (bar start s, midi notes, bass midi, gain)
    (0, [45, 52, 57, 60], None, .50),   # Am
    (2, [41, 45, 48, 52], None, .62),   # Fmaj7
    (4, [41, 48, 57, 60], 29, .75),     # F
    (6, [43, 50, 55, 60], 31, .88),     # Gsus4  (tension)
    (8, [48, 55, 62, 64], 36, 1.0),     # Cadd9  (resolve, the dive)
    (10, [47, 50, 55, 62], 35, 1.0),    # G/B
    (12, [45, 52, 55, 60], 33, 1.0),    # Am7
    (14, [41, 48, 52, 57], 29, 1.0),    # Fmaj7
    (16, [48, 55, 64, 72], 36, 1.05),   # C  (end card)
]
for start, notes, b, g in CHORDS:
    dur = 2.0 if start < 16 else 2.0
    for m in notes:
        pv = pad_voice(mtof(m), dur, att=.7 if start < 8 else .5, rel=.9)
        put(pv, start, .11 * g, pan=(m - 55) / 40, send=.35)
    if b:
        put(bass(mtof(b), 2.0 if start < 16 else 1.6), start, .26 * g, 0, .05)

# ----------------------------------------------------------------- music: pulse, arps, hats
for k in range(10):                      # tension heartbeat: every beat from 2.5 s to 7.5 s
    put(kick(1.0), 2.5 + k * .5, .12 + .3 * k / 9, 0, .05)
for b in range(8, 17):                   # downbeat + beat 3 once the dive lands
    put(kick(1.0), float(b), .5 if b < 16 else .6, 0, .06)
for b in np.arange(10.5, 16, 1.0):       # soft rim on 2 and 4
    put(tick(.06, 2500, .5), b, .13, .2, .25)
for s in np.arange(12.0, 15.99, .25):    # light 8th hats (every .25 s = 8th at 120 bpm)
    put(tick(.03, 7500, .6), s, .07 if int(round((s - 12) / .25)) % 2 == 0 else .045, -.2, .08)

ARP_PATTERN = [0, 1, 2, 3, 2, 1, 3, 2]
arp_bus_l = np.zeros(N); arp_bus_r = np.zeros(N)


def arp_note(freq, start, gain, pan):
    sig = pluck(freq, .5)
    i = int(start * SR)
    seg = sig[: N - i]
    gl = np.cos((pan + 1) * np.pi / 4); gr = np.sin((pan + 1) * np.pi / 4)
    arp_bus_l[i:i + len(seg)] += seg * gl * gain
    arp_bus_r[i:i + len(seg)] += seg * gr * gain


for start, notes, b, g in CHORDS[2:8]:        # bars 3..8
    oct_up = 12 if start < 8 else 24
    vel0 = .16 + .10 * (start - 4) / 4 if start < 8 else .30
    for i, idx in enumerate(ARP_PATTERN):
        t0 = start + i * .25
        if 7.49 < t0 < 8.0:                    # breath before the hit
            continue
        m = notes[idx] + oct_up
        arp_note(mtof(m), t0, vel0 * (1.15 if i % 2 == 0 else .8), pan=((i % 4) - 1.5) / 2.2)
# end card shimmer
for i, m in enumerate([72, 76, 79, 84, 88]):
    arp_note(mtof(m), 16.05 + i * .09, .30 - .03 * i, pan=(i - 2) / 3)

# dotted-eighth echo on the arp bus
for dly, fb in ((.375, .42), (.75, .20), (1.125, .09)):
    k = int(dly * SR)
    arp_bus_l[k:] += arp_bus_l[:-k] * fb
    arp_bus_r[k:] += arp_bus_r[:-k] * fb * .9
dry[0] += arp_bus_l * .55; dry[1] += arp_bus_r * .55
wet += (arp_bus_l + arp_bus_r) * .5 * .35

# ----------------------------------------------------------------- SFX
# 2.55-3.95: iris pull-back whoosh (street shrinks into the marker)
w = band_noise(1.6, 250, 5200, 1.0, curve=lambda x: x ** 1.4, seed=21)
e = np.sin(np.pi * np.clip(tt(1.6) / 1.6, 0, 1)) ** 1.6
put(w * e, 2.55, .55, 0, .3)
put(sonar(659.3, 1.8), 3.95, .34, 0, .6)            # marker locks in  (E5)

# 4.9-5.9: globe zoom — sweep up
w = band_noise(1.6, 300, 7000, 1.1, curve=lambda x: x ** 1.2, seed=22)
put(w * np.sin(np.pi * np.clip(tt(1.6) / 1.6, 0, 1)) ** 1.4, 4.7, .42, 0, .3)
put(sonar(1760, .5) * .6, 5.0, .10, .3, .4)         # "Locating…" blip

# 4.7-7.25: rising tension tone
x = tt(2.55)
glide = 260 * (4.0 ** (x / 2.55))
rs = np.sin(2 * np.pi * np.cumsum(glide) / SR) + .4 * np.sin(2 * np.pi * 2 * np.cumsum(glide) / SR)
put(rs * (x / 2.55) ** 2 * .5, 4.7, .13, 0, .4)

# 7.25: lock-on — satellite receives the signal
put(bell(1318.5, 1.8), 7.25, .36, -.15, .55)         # E6
put(bell(1975.5, 1.8), 7.36, .30, .15, .55)          # B6
put(tick(.08, 4000, 1.0), 7.25, .08, 0, .2)

# 7.45-8.65: swell into the dive
w = band_noise(1.2, 400, 9000, 1.3, curve=lambda x: x ** 2.0, seed=23)
put(w * (tt(1.2) / 1.2) ** 2.0, 7.45, .62, 0, .35)
x = tt(1.2)
glide = 180 * (6.0 ** (x / 1.2))
put(np.sin(2 * np.pi * np.cumsum(glide) / SR) * (x / 1.2) ** 2.2, 7.45, .20, 0, .4)
# dish rings (descending sonar pings)
for tp, f in ((8.05, 1760.0), (8.35, 1318.5), (8.65, 1046.5)):
    put(sonar(f, 1.2), tp, .18, 0, .5)

# 8.68: impact — the phone appears
x = tt(1.6)
drop = 38 + 80 * np.exp(-x / .09)
put(np.sin(2 * np.pi * np.cumsum(drop) / SR) * np.exp(-x / .7), 8.66, .75, 0, .12)
put(lowpass(rng.standard_normal(int(.5 * SR)), 1800) * np.exp(-tt(.5) / .12), 8.66, .22, 0, .3)
for i, f in enumerate((1046.5, 1318.5, 1568.0, 1975.5, 2349.3)):      # shimmer
    put(bell(f, 2.2), 8.70 + i * .045, .16, (i - 2) / 3, .8)

# 10.55-11.2: headline lands, 10.9 phone settles
w = band_noise(.6, 500, 2500, 1.0, curve=lambda x: x, seed=24)
put(w * np.sin(np.pi * np.clip(tt(.6) / .6, 0, 1)) ** 2, 10.4, .12, 0, .2)
x = tt(.4)
put(np.sin(2 * np.pi * np.cumsum(70 + 100 * np.exp(-x / .04)) / SR) * np.exp(-x / .1), 10.85, .40, 0, .15)
put(sonar(1568.0, .9) * .6, 10.95, .10, 0, .5)

# 11.4: trip card slides up
w = band_noise(.4, 1200, 4000, 1.0, seed=25)
put(w * np.sin(np.pi * np.clip(tt(.4) / .4, 0, 1)) ** 2, 11.35, .09, .2, .15)

# 13.3: pin reaches home, 13.45: pickup notification
put(sonar(783.99, .8), 13.28, .14, -.1, .4)
put(bell(1318.5, 1.8), 13.45, .34, -.1, .5)          # E6
put(bell(1975.5, 1.8), 13.57, .30, .1, .5)           # B6

# 15.6: arrives at school — success chime (C major triad, quick roll)
for i, f in enumerate((1046.5, 1318.5, 1568.0)):
    put(bell(f, 1.6), 15.58 + i * .08, .20, (i - 1) / 2.5, .55)

# 16.05: end card
x = tt(1.6)
put(np.sin(2 * np.pi * np.cumsum(45 + 90 * np.exp(-x / .08)) / SR) * np.exp(-x / .6), 16.0, .55, 0, .15)
put(bell(1046.5, 2.0), 16.05, .30, 0, .7)            # C6 logo ping
put(sonar(1318.5, 1.4), 16.32, .16, 0, .6)           # ring
put(sonar(1568.0, 1.4), 16.7, .10, 0, .6)

# ----------------------------------------------------------------- reverb (stereo, 2 s)
n_ir = int(2.0 * SR)
xi = np.arange(n_ir) / SR
irs = []
for s in (31, 32):
    r = np.random.default_rng(s).standard_normal(n_ir) * np.exp(-xi / .5)
    r = np.convolve(r, np.ones(3) / 3, 'same')      # darken a little
    r[: int(.012 * SR)] *= np.linspace(0, 1, int(.012 * SR))
    irs.append(r / np.sqrt(np.sum(r ** 2)))
L = N + n_ir
Wf = np.fft.rfft(wet, L)
rev = [np.fft.irfft(Wf * np.fft.rfft(ir, L), L)[:N] for ir in irs]
mix = dry.copy()
mix[0] += rev[0] * 1.25
mix[1] += rev[1] * 1.25

# ----------------------------------------------------------------- master
mix -= mix.mean(axis=1, keepdims=True)
mix = np.stack([highpass(mix[0], 38), highpass(mix[1], 38)])   # phones can't play the sub; keep the headroom
fo = np.ones(N); fo[-int(.7 * SR):] = np.linspace(1, 0, int(.7 * SR)) ** 1.5
mix *= fo
mix[:, : int(.01 * SR)] *= np.linspace(0, 1, int(.01 * SR))
# gentle soft clip then normalise to -3 dBFS peak (loudnorm in ffmpeg does the final levelling)
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
mix *= 0.7 / np.max(np.abs(mix))

out = sys.argv[1] if len(sys.argv) > 1 else 'audio.wav'
pcm = (np.clip(mix, -1, 1).T * 32767).astype('<i2')
with wave.open(out, 'wb') as wf:
    wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(SR)
    wf.writeframes(pcm.tobytes())
print('wrote', out, f'{DUR}s', 'peak', float(np.max(np.abs(mix))))
