#!/usr/bin/env python3
"""Original music bed + sound effects for the reel, synthesised from scratch (no samples, no licensed music).

    python3 audio.py events.json out.wav          # events.json is exported by render.mjs
    python3 audio.py events.json out.wav --no-music     (sound effects only)
    python3 audio.py events.json out.wav --no-sfx       (music only)

The cue sheet comes from reel.js (window.AUDIO_EVENTS), so every sound is timed from the same
constants that drive the picture. Output: 48 kHz stereo, normalised to -14 LUFS like the other reels.
Needs: python3, numpy, scipy, ffmpeg.
"""
import json, subprocess, sys, tempfile, os
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 48000
rng = np.random.default_rng(11)
BPM = 120.0
BEAT = 60.0 / BPM            # 0.5 s
BAR = 4 * BEAT               # 2.0 s; bar 0 starts at t = -1, so a bar starts at 3.0 (the drop) and at 27.0 (the finale)
BAR0 = -1.0


# ---------------------------------------------------------------- tiny DSP toolkit
def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12.0)

def T(n):
    return np.arange(int(n)) / SR

def lp(x, f, o=2):
    return signal.sosfilt(signal.butter(o, min(f, SR * .45), 'low', fs=SR, output='sos'), x)

def hp(x, f, o=2):
    return signal.sosfilt(signal.butter(o, f, 'high', fs=SR, output='sos'), x)

def bp(x, lo, hi, o=2):
    return signal.sosfilt(signal.butter(o, [lo, min(hi, SR * .45)], 'band', fs=SR, output='sos'), x)

def env(n, tau, attack=.002):
    t = T(n)
    return np.exp(-t / tau) * np.minimum(1.0, t / max(attack, 1e-4))

def plus(*xs):
    """sum arrays of different lengths (zero-padded)"""
    out = np.zeros(max(len(x) for x in xs))
    for x in xs:
        out[:len(x)] += x
    return out

def put(out, x, start=0.0, gain=1.0):
    """add x into out at `start` seconds, clipped to the buffer"""
    i = int(start * SR); m = min(len(x), len(out) - i)
    if m > 0 and i >= 0:
        out[i:i + m] += x[:m] * gain

def noise(n):
    return rng.standard_normal(int(n))

def bl_saw(f, t, maxh=24):
    """band-limited saw: sum of harmonics below ~18 kHz"""
    nh = int(max(1, min(maxh, 18000 // max(f, 1))))
    out = np.zeros_like(t)
    for k in range(1, nh + 1):
        out += np.sin(2 * np.pi * f * k * t) / k
    return out * (2 / np.pi)

def bell(f, dur, tau, partials=((1, 1.0), (2.76, .32), (5.4, .1)), attack=.002):
    t = T(dur * SR)
    x = sum(a * np.sin(2 * np.pi * f * r * t) for r, a in partials)
    return x * env(len(t), tau, attack)

def sweep_sine(f0, f1, dur, tau, curve=.035):
    t = T(dur * SR)
    f = f1 + (f0 - f1) * np.exp(-t / curve)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * env(len(t), tau)

def sweep_noise(dur, f0, f1, nb=7, bw=1.5, sigma=.5):
    """noise whose colour rises (or falls) from f0 to f1: overlapping band-limited noises with staggered gaussian envelopes"""
    n = int(dur * SR); t = T(n); out = np.zeros(n)
    for j in range(nb):
        u = j / (nb - 1)
        fc = f0 * (f1 / f0) ** u
        band = bp(noise(n), max(60, fc / bw), fc * bw)
        out += band * np.exp(-0.5 * ((t / dur - (.15 + .7 * u)) / (sigma / nb * 1.9)) ** 2)
    return out / (np.max(np.abs(out)) + 1e-9)

def make_ir(rt60, pre=.012, tone=6500):
    n = int(rt60 * SR); t = T(n)
    ir = np.stack([noise(n) * np.exp(-6.9 * t / rt60) for _ in range(2)], 1)
    ir = np.stack([hp(lp(ir[:, c], tone), 180) for c in range(2)], 1)
    ir = np.vstack([np.zeros((int(pre * SR), 2)), ir])
    return ir / (np.sqrt(np.sum(ir ** 2)) + 1e-9)

def reverb(x, ir):
    return np.stack([signal.fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in range(2)], 1)


class Bus:
    def __init__(self, seconds):
        self.n = int(seconds * SR)
        self.dry = np.zeros((self.n, 2))
        self.wet = np.zeros((self.n, 2))

    def add(self, x, t, gain=1.0, pan=0.0, send=0.0):
        i = int(round(t * SR))
        if i >= self.n or i + len(x) <= 0:
            return
        a = max(0, -i); i0 = max(0, i); m = min(len(x) - a, self.n - i0)
        seg = x[a:a + m] * gain
        if a == 0 and m > 96:                                   # 1 ms in / 8 ms out: no clicks at the edges
            seg = seg.copy(); seg[:48] *= np.linspace(0, 1, 48)
            if m == len(x):
                k = min(int(.008 * SR), m); seg[-k:] *= np.linspace(1, 0, k)
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        self.dry[i0:i0 + m, 0] += seg * l
        self.dry[i0:i0 + m, 1] += seg * r
        if send:
            self.wet[i0:i0 + m, 0] += seg * l * send
            self.wet[i0:i0 + m, 1] += seg * r * send


# ---------------------------------------------------------------- music
CHORDS = {  # bar index % 4 -> (bass midi, pad midi list)
    0: (45, [57, 60, 64, 67]),   # Am7
    1: (41, [57, 60, 65, 69]),   # F
    2: (48, [55, 60, 64, 67]),   # C
    3: (43, [55, 59, 62, 67]),   # G
}

def bar_index(t):
    return int(np.floor((t - BAR0) / BAR))

def kick_sound():
    t = T(.4 * SR)
    f = 54 + 150 * np.exp(-t / .026)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * np.exp(-t / .13)
    x += np.sin(2 * ph) * np.exp(-t / .05) * .22
    x += hp(noise(len(t)), 1500) * np.exp(-t / .005) * .42
    return x

def hat_sound(open_=False):
    n = int((.25 if open_ else .09) * SR)
    return hp(noise(n), 7000, 3) * env(n, .11 if open_ else .022, .0005)

def clap_sound():
    n = int(.3 * SR); x = np.zeros(n)
    for d in (0, .011, .022):
        i = int(d * SR); seg = bp(noise(n - i), 1300, 3800) * env(n - i, .012)
        x[i:] += seg
    x += bp(noise(n), 1300, 3600) * env(n, .09, .02) * .7
    x += np.sin(2 * np.pi * 190 * T(n)) * env(n, .05) * .35
    return x

def pad_bar(notes, dur):
    n = int((dur + .5) * SR); t = T(n); out = np.zeros(n)
    for m in notes:
        for det in (-7, 0, 7):
            f = mtof(m) * 2 ** (det / 1200)
            out += bl_saw(f, t, 16) * .33
    e = np.minimum(1, t / .22) * np.where(t < dur, 1, np.exp(-(t - dur) / .18))
    return lp(out * e, 1700)

def pluck(f, tau=.13, bright=3200):
    n = int(.6 * SR); t = T(n)
    x = bl_saw(f, t, 14) * .7 + np.sin(2 * np.pi * f * t) * .5 + np.sin(2 * np.pi * f * 2 * t) * .15
    return lp(x * env(n, tau, .003), bright)

def bass_note(m, dur):
    n = int(dur * SR); t = T(n); f = mtof(m)
    x = np.sin(2 * np.pi * f * t) * .6 + bl_saw(f, t, 12) * .55
    e = np.minimum(1, t / .006) * (.55 + .45 * np.exp(-t / .12)) * np.where(t < dur - .05, 1, np.maximum(0, (dur - t) / .05))
    return lp(x * e, 780)

def build_music(end, ev):
    N = end + 1.2
    music = Bus(N)
    sc = Bus(N)                                    # side-chain source (kick timings)
    kicks = []

    # ----- hook (0-3s): minor pad + sparse plucks, no drums
    # ----- 3.0 drop: drums, bass, arp. 25-27: breakdown + riser. 27: finale hit.
    DROP, BREAK, FINAL = 3.0, 25.0, 27.0
    t = BAR0
    while t < end + 1:
        k = bar_index(t) % 4
        bass_m, pad = CHORDS[k]
        pad_gain = .85 if t < DROP else 1.0
        if t >= 0 or t + BAR > 0:
            ts = max(t, 0.0)
            p = pad_bar(pad, BAR - (ts - t))
            music.add(p, ts, .20 * pad_gain, 0, .35)
        t += BAR

    # drums + bass + arp on the beat grid
    b = 0
    while b * BEAT < end + .5:
        tb = b * BEAT
        in_groove = (DROP <= tb < BREAK) or (tb >= FINAL)
        bar_pos = ((tb - BAR0) % BAR) / BEAT                      # 0..3 within the bar
        k = bar_index(tb) % 4
        bass_m, pad = CHORDS[k]
        if in_groove:
            if tb < BREAK or abs(tb - FINAL) < 1e-6:
                kicks.append(tb); music.add(kick_sound(), tb, .85 if tb >= 7.2 else .75, 0, 0)
            if bar_pos in (1, 3) and tb >= 7.2 and tb < BREAK:
                music.add(clap_sound(), tb, .26, 0, .30)
            # offbeat hats (16ths once the story is rolling)
            steps = (.5,) if tb < 10.8 else (.25, .5, .75)
            for s in steps:
                if tb + s * BEAT < BREAK or tb >= FINAL:
                    music.add(hat_sound(False), tb + s * BEAT, .09 if s == .5 else .045, .2 if s == .5 else -.2, .1)
            # bass: root on 1, push on the "and" of 2, root on 3, fifth-ish lift on the "and" of 4
            pat = {0: (bass_m, 1.4), 1.5: (bass_m, .9), 2: (bass_m + 12 if k in (1, 3) else bass_m, 1.4), 3.5: (bass_m + 7, .9)}
            if bar_pos in pat:
                m, d = pat[bar_pos]
                music.add(bass_note(m, d * BEAT), tb, .52, 0, 0)
            # arpeggio on 8ths
            if tb >= DROP + 1:
                for half in (0, 1):
                    tt = tb + half * BEAT / 2
                    if tt >= BREAK and tt < FINAL: continue
                    note = pad[[0, 1, 2, 3, 2, 1, 2, 3][(int(bar_pos * 2) + half) % 8]] + 12
                    vel = .16 if tb < 7.2 else .22
                    p = pluck(mtof(note), .12, 3400 if tb < 7.2 else 4200)
                    music.add(p, tt, vel * (1.0 if half == 0 else .72), -.25 + .5 * half, .38)
        else:
            # hook: sparse pluck on the 1 and 3, soft
            if tb < DROP - .2 and tb >= .45 and bar_pos in (0, 2):
                m = pad[2] + 12
                music.add(pluck(mtof(m), .16, 2800), tb, .24, .15, .5)
        b += 1

    # riser into the drop (2.0 -> 3.0) and into the finale (25.0 -> 27.0)
    music.add(sweep_noise(1.0, 600, 7000, 8, 1.6, .9) , 2.0, .10, 0, .25)
    music.add(sweep_noise(2.0, 300, 9000, 12, 1.6, .9), BREAK, .16, 0, .25)
    tg = T(2.0 * SR)
    glide = np.sin(2 * np.pi * np.cumsum(300 + 900 * (tg / 2.0) ** 2) / SR) * (tg / 2.0) ** 2
    music.add(glide, BREAK, .05, 0, .3)
    # snare-ish fill in the last beat before the finale
    for i, tt in enumerate((26.5, 26.625, 26.75, 26.875)):
        music.add(clap_sound(), tt, .12 + .05 * i, 0, .3)

    # finale hit at 27.0: sub boom, crash, big C chord
    music.add(sweep_sine(120, 38, 1.0, .45, .12), FINAL, .75, 0, 0)
    music.add(hp(noise(int(1.8 * SR)), 3500, 2) * env(int(1.8 * SR), .8, .001), FINAL, .20, 0, .4)
    music.add(pad_bar([48, 55, 60, 64, 67, 72], 2.0), FINAL, .26, 0, .5)

    # side-chain: duck pads/arp/bass slightly on every kick
    duck = np.ones(music.n)
    for tk in kicks:
        i = int(tk * SR); L = min(int(.22 * SR), music.n - i)
        if L > 0:
            duck[i:i + L] = np.minimum(duck[i:i + L], 1 - .42 * np.exp(-T(L) / .075))
    music.dry *= duck[:, None]; music.wet *= duck[:, None]
    music.dry = np.stack([hp(music.dry[:, c], 38) for c in range(2)], 1)
    return music, kicks


# ---------------------------------------------------------------- sound effects
def whoosh(dur=.62, hi=5200, lo=260):
    return sweep_noise(dur, lo, hi, 7, 1.7, .9)

def sfx_ping(i):
    f = [1319, 1760, 1568, 1976, 1175][int(i) % 5]
    x = bell(f, .7, .2, ((1, 1), (2.01, .22), (3.0, .08)))
    x2 = bell(f * 1.335, .7, .22, ((1, 1), (2.01, .2)))
    out = np.zeros(int(.9 * SR)); put(out, x, 0, .8); put(out, x2, .095, .6)
    return out

def sfx_send():
    return sweep_sine(480, 900, .14, .05, .04) * .8

def sfx_pop(kind):
    if kind == 'pop-s':
        return sweep_sine(560, 1250, .12, .035, .02) * .55 + hp(noise(int(.12 * SR)), 5000) * env(int(.12 * SR), .004) * .05
    if kind == 'pop-big':
        x = sweep_sine(300, 640, .3, .09, .05) * .9
        return plus(x, bell(1568, .5, .15, ((1, 1), (2, .3))) * .25)
    x = sweep_sine(380, 820, .2, .055, .03) * .8
    return x + hp(noise(int(.2 * SR)), 4000) * env(int(.2 * SR), .005) * .06

def sfx_tick(i):
    n = int(.05 * SR); j = 1 + (rng.random() - .5) * .25
    return hp(noise(n), 2800) * env(n, .006, .0003) * .5 + np.sin(2 * np.pi * 2100 * j * T(n)) * env(n, .008) * .35

def sfx_mallet(i):
    f = mtof([72, 74, 76, 79, 81][int(i) % 5])
    return bell(f, .45, .13, ((1, 1), (3.9, .18), (9.2, .05))) * .8

def sfx_check():
    a = bell(1319, .3, .08, ((1, 1), (2.76, .22))); b = bell(1760, .4, .1, ((1, 1), (2.76, .22)))
    out = np.zeros(int(.6 * SR)); put(out, a, 0, .8); put(out, b, .075, 1)
    return out

def sfx_shimmer(dur):
    notes = [72, 76, 79, 84, 88, 91, 96]; n = int((dur + .5) * SR); out = np.zeros(n)
    for i, m in enumerate(notes):
        tt = i * dur / (len(notes) - 1); x = bell(mtof(m), .45, .12, ((1, 1), (2, .2), (3, .08)))
        put(out, x, tt, .45 + .08 * i)
    return out * .55

def sfx_ding():
    return plus(bell(1568, 1.0, .32, ((1, 1), (2.76, .3), (5.4, .1))) * .8, bell(2349, .8, .22, ((1, 1), (2.76, .2))) * .35)

def sfx_drop():
    x = sweep_sine(760, 300, .3, .12, .06)
    out = np.zeros(int(.6 * SR)); put(out, x)
    y = sweep_sine(560, 300, .2, .08, .05) * .5; put(out, y, .18)
    return out * .8

def sfx_click():
    n = int(.12 * SR)
    return np.sin(2 * np.pi * 170 * T(n)) * env(n, .03, .0008) * .9 + hp(noise(n), 1800) * env(n, .006, .0003) * .35

def sfx_notif():
    a = bell(1319, .9, .28, ((1, 1), (2.76, .3), (5.4, .1))); b = bell(1760, 1.0, .3, ((1, 1), (2.76, .3), (5.4, .1)))
    out = np.zeros(int(1.3 * SR)); put(out, a, 0, .8); put(out, b, .14, .8)
    return out

def sfx_success():
    out = np.zeros(int(1.3 * SR))
    for i, m in enumerate((84, 88, 91, 96)):
        x = bell(mtof(m), 1.0, .3, ((1, 1), (2.01, .25), (3, .1))); put(out, x, i * .065, .75)
    return out

def sfx_thud():
    n = int(.35 * SR)
    return lp(noise(n), 260, 2) * env(n, .07, .002) * .9 + sweep_sine(120, 55, .35, .11, .05) * .9

def sfx_ring():
    n = int(1.6 * SR); t = T(n); out = np.zeros(n)
    for start in (0, .55):
        i = int(start * SR); L = int(.36 * SR)
        x = (np.sin(2 * np.pi * 440 * t[:L]) + np.sin(2 * np.pi * 480 * t[:L])) * (.6 + .4 * np.sin(2 * np.pi * 20 * t[:L]))
        x *= np.minimum(1, t[:L] / .01) * np.minimum(1, (L / SR - t[:L]) / .03)
        out[i:i + L] += x * .45
    return lp(out, 4500)

def sfx_horn():
    out = np.zeros(int(.6 * SR))
    for st in (0, .2):
        L = int(.15 * SR); t = T(L)
        x = (bl_saw(392, t, 10) + bl_saw(494, t, 10)) * np.minimum(1, t / .008) * np.minimum(1, (L / SR - t) / .02)
        put(out, lp(x, 1800), st, .45)
    return out

def sfx_chime(level):
    sets = [(84, 88, 91, 96), (86, 91, 93, 98), (88, 91, 95, 100), (91, 95, 98, 103), (84, 88, 91, 96, 100)]
    notes = sets[int(level) % 5]; n = int(1.8 * SR); out = np.zeros(n)
    for i, m in enumerate(notes):
        x = bell(mtof(m), 1.2, .36, ((1, 1), (2.76, .26), (5.4, .09))); put(out, x, i * .06, .7)
    out += hp(noise(n), 6500) * env(n, .35, .01) * .08
    put(out, sweep_sine(150, 62, .5, .2, .08), 0, .55)
    return out

def sfx_sun():
    n = int(1.4 * SR); t = T(n); f = 330 * (3.2 ** (t / 1.4))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / 1.4) ** 2 * .25

def sfx_swish(dur):
    return sweep_noise(dur, 700, 5200, 8, 1.7, .9) * .6

def sfx_drive():
    return sweep_noise(.9, 180, 1400, 6, 1.9, .9) * .7

def sfx_arrive():
    out = sweep_noise(1.6, 150, 3200, 8, 1.8, .9) * .8
    brake = hp(noise(int(.5 * SR)), 5000) * env(int(.5 * SR), .16, .02) * .5
    o2 = np.zeros(int(2.0 * SR)); put(o2, out); put(o2, brake, 1.35)
    return o2

def build_sfx(end, evs):
    sfx = Bus(end + 1.2)
    road_on = road_off = None; road_len = 1.8
    for e in evs:
        k, t, v = e['k'], e['t'], e['v']
        if k == 'ping':     sfx.add(sfx_ping(v), t, .62, .35, .30)
        elif k == 'send':   sfx.add(sfx_send(), t, .30, .2, .1)
        elif k == 'whoosh': sfx.add(whoosh(), t - .3, .46, 0, .25)
        elif k in ('pop', 'pop-s', 'pop-big'): sfx.add(sfx_pop(k), t, .46 if k == 'pop' else (.34 if k == 'pop-s' else .5), 0, .15)
        elif k == 'tick':   sfx.add(sfx_tick(v), t, .30, .1, 0)
        elif k == 'swish':  sfx.add(sfx_swish(v), t, .42, 0, .1)
        elif k == 'chime':  sfx.add(sfx_chime(v), t, .62 if v < 4 else .80, 0, .45)
        elif k == 'drive':  sfx.add(sfx_drive(), t, .28, [-.5, 0, .5][int(v) % 3], .1)
        elif k == 'mallet': sfx.add(sfx_mallet(v), t, .36, -.2 + .1 * v, .3)
        elif k == 'check':  sfx.add(sfx_check(), t, .42, .15, .3)
        elif k == 'shimmer': sfx.add(sfx_shimmer(v), t, .38, .1, .4)
        elif k == 'ding':   sfx.add(sfx_ding(), t, .50, 0, .4)
        elif k == 'drop':   sfx.add(sfx_drop(), t, .42, 0, .2)
        elif k == 'click':  sfx.add(sfx_click(), t, .46, .25, .05)
        elif k == 'notif':  sfx.add(sfx_notif(), t, .50, -.1, .35)
        elif k == 'success': sfx.add(sfx_success(), t, .52, 0, .4)
        elif k == 'thud':   sfx.add(sfx_thud(), t, .52, -.1 + .2 * v, .1)
        elif k == 'ring':   sfx.add(sfx_ring(), t, .36, .15, .25)
        elif k == 'sun':    sfx.add(sfx_sun(), t, .30, 0, .5)
        elif k == 'arrive': sfx.add(sfx_arrive(), t, .50, -.2, .2)
        elif k == 'horn':   sfx.add(sfx_horn(), t, .50, .2, .15)
        elif k == 'road-on': road_on = t
        elif k == 'road-off': road_off = (t, v)
    # subtle road bed while the combi is rolling
    if road_on is not None and road_off is not None:
        n = int((end + 1.2) * SR); t = T(n)
        a = np.clip((t - road_on) / 1.0, 0, 1) * (1 - np.clip((t - road_off[0]) / road_off[1], 0, 1))
        brown = np.cumsum(noise(n)); brown -= np.mean(brown); brown = lp(hp(brown, 40), 180) ; brown /= (np.max(np.abs(brown)) + 1e-9)
        hiss = bp(noise(n), 900, 3200) * .08
        bed = (brown * .5 + hiss) * a
        sfx.add(bed, 0, .30, 0, 0)
    return sfx


# ---------------------------------------------------------------- mix + master
def loudnorm(src, dst, target=-14.0, tp=-1.5):
    cmd = ['ffmpeg', '-hide_banner', '-nostats', '-i', src, '-af', f'loudnorm=I={target}:TP={tp}:LRA=9:print_format=json', '-f', 'null', '-']
    out = subprocess.run(cmd, capture_output=True, text=True).stderr
    j = json.loads(out[out.rindex('{'):])
    af = (f"loudnorm=I={target}:TP={tp}:LRA=9:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
          f"measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true")
    subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-y', '-v', 'error', '-i', src, '-af', af, '-ar', '48000', '-c:a', 'pcm_s16le', dst], check=True)
    return j

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    cue = json.load(open(args[0])); out = args[1]
    music_on = '--no-music' not in sys.argv
    sfx_on = '--no-sfx' not in sys.argv
    end = float(cue['end']); evs = cue['events']
    ir_music = make_ir(1.8, .02, 5500); ir_sfx = make_ir(1.1, .008, 8000)
    sfx = build_sfx(end, evs)
    mix = (sfx.dry * .9 + reverb(sfx.wet, ir_sfx) * .9) if sfx_on else np.zeros_like(sfx.dry)
    if music_on:
        music, _ = build_music(end, evs)
        mix = mix + (music.dry + reverb(music.wet, ir_music)) * .85
    n = int(end * SR)
    mix = mix[:n]
    fade = int(.5 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 1.5          # gentle end
    mix[:int(.01 * SR)] *= np.linspace(0, 1, int(.01 * SR))[:, None]
    peak = np.max(np.abs(mix)) + 1e-9
    mix = np.tanh(mix / peak * 1.2) / np.tanh(1.2) * .9                                 # soft ceiling before mastering
    with tempfile.TemporaryDirectory() as d:
        raw = os.path.join(d, 'raw.wav')
        wavfile.write(raw, SR, mix.astype(np.float32))
        info = loudnorm(raw, out)
    print(f"audio: {end:.1f}s, {len(evs)} cues, input {info['input_i']} LUFS / TP {info['input_tp']} dB -> {out}")

if __name__ == '__main__':
    main()
