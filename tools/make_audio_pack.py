#!/usr/bin/env python3
"""ShweQuiz audio pack generator — all music/SFX synthesized from scratch
(no copyrighted material). Renders WAV -> MP3 (ffmpeg) -> base64 data URIs
in assets/js/audio-pack.js (text-only GitHub push, same pattern as images.js).

Usage: python3 tools/make_audio_pack.py
"""
import base64, json, os, subprocess, sys, tempfile
import numpy as np
from scipy import signal

SR = 44100
rng = np.random.default_rng(20261218)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def mf(m):
    return 440.0 * 2 ** ((m - 69) / 12)


class Track:
    def __init__(self, dur):
        self.n = int(dur * SR)
        self.x = np.zeros((self.n, 2))

    def add(self, sig, t, pan=0.0, amp=1.0):
        i = int(t * SR)
        if i >= self.n:
            return
        sig = sig[: self.n - i] * amp
        l = np.cos((pan + 1) * np.pi / 4)
        r = np.sin((pan + 1) * np.pi / 4)
        self.x[i:i + len(sig), 0] += sig * l
        self.x[i:i + len(sig), 1] += sig * r


def env(n, a, d, sustain=None):
    t = np.arange(n) / SR
    e = np.minimum(1.0, t / max(a, 1e-4))
    if sustain is None:
        e *= np.exp(-t / max(d, 1e-3))
    else:
        e *= sustain + (1 - sustain) * np.exp(-t / max(d, 1e-3))
    return e


def tone(m, dur, kind="sine", amp=1.0, a=0.005, d=None, sustain=None, detune=0.0, vib=0.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = mf(m) * 2 ** (detune / 1200)
    ph = 2 * np.pi * f * t
    if vib:
        ph = ph + vib * np.sin(2 * np.pi * 5.4 * t) * np.minimum(1, t / 0.4)
    if kind == "sine":
        s = np.sin(ph)
    elif kind == "saw":
        s = 2 * ((f * t + vib * 0.02 * np.sin(2 * np.pi * 5.4 * t)) % 1) - 1
        # soften harmonics
        s = np.convolve(s, np.ones(6) / 6, mode="same")
    elif kind == "square":
        s = np.sign(np.sin(ph)) * 0.6
    elif kind == "tri":
        s = 2 * np.abs(2 * ((f * t) % 1) - 1) - 1
    else:
        s = np.sin(ph)
    return s * env(n, a, d if d is not None else dur / 2.2, sustain) * amp


def brass(tr, m, t, dur, amp=0.10, pan=0.0):
    s = sum(tone(m, dur, "saw", 1.0, a=0.045, d=dur / 1.6, sustain=0.55, detune=dt, vib=0.35)
            for dt in (-6, 0, 6)) / 3
    s += tone(m, dur, "sine", 0.5, a=0.04, d=dur / 1.6, sustain=0.55)
    tr.add(s, t, pan, amp)


def strings(tr, m, t, dur, amp=0.035, pan=0.0):
    s = sum(tone(m, dur, "saw", 1.0, a=min(0.25, dur / 3), d=dur / 1.4, sustain=0.7, detune=dt)
            for dt in (-9, -3, 3, 9)) / 4
    # fade out tail
    k = int(0.15 * SR)
    if len(s) > k:
        s[-k:] *= np.linspace(1, 0, k)
    tr.add(s, t, pan, amp)


def epiano(tr, m, t, dur=0.45, amp=0.09, pan=0.0):
    n = int(dur * SR)
    tt = np.arange(n) / SR
    f = mf(m)
    mod = np.exp(-tt / 0.09) * 1.6
    s = np.sin(2 * np.pi * f * tt + mod * np.sin(2 * np.pi * f * 2 * tt))
    tr.add(s * env(n, 0.006, dur / 2.4), t, pan, amp)


def bell(tr, m, t, dur=0.8, amp=0.08, pan=0.0):
    s = sum(tone(m + 12 * np.log2(mult), dur, "sine", g, a=0.004, d=dur / 2.6)
            for mult, g in ((1, 1), (2.76, 0.5), (5.4, 0.22)))
    tr.add(s, t, pan, amp)


def piano(tr, m, t, dur=0.9, amp=0.11, pan=0.1):
    s = sum(tone(m + 12 * np.log2(k), dur, "sine", 1 / k, a=0.004, d=dur / (1.4 + k * 0.7))
            for k in (1, 2, 3, 4))
    tr.add(s, t, pan, amp)


def bass(tr, m, t, dur=0.24, amp=0.26):
    s = tone(m, dur, "sine", 1.0, a=0.006, d=dur / 2) + tone(m + 12, dur, "tri", 0.35, a=0.006, d=dur / 2)
    tr.add(s, t, 0, amp)


def noise_sig(dur, kind="band", freq=2000, q=0.7):
    n = int(dur * SR)
    x = rng.standard_normal(n)
    if kind == "high":
        sos = signal.butter(2, freq, "highpass", fs=SR, output="sos")
    elif kind == "low":
        sos = signal.butter(2, freq, "lowpass", fs=SR, output="sos")
    else:
        sos = signal.butter(2, [freq / (1 + 1 / q), freq * (1 + 1 / q)], "bandpass", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def noise(tr, t, dur, amp, kind="band", freq=2000, q=0.7, pan=0.0):
    s = noise_sig(dur, kind, freq, q)
    s = s / (np.max(np.abs(s)) + 1e-9)
    tr.add(s * env(len(s), 0.004, dur / 2.4), t, pan, amp)


def kick(tr, t, amp=0.55):
    n = int(0.28 * SR)
    tt = np.arange(n) / SR
    f = 44 + 96 * np.exp(-tt / 0.045)
    ph = 2 * np.pi * np.cumsum(f) / SR
    tr.add(np.sin(ph) * env(n, 0.003, 0.09), t, 0, amp)
    noise(tr, t, 0.03, 0.08, "band", 3800, 0.8)


def snare(tr, t, amp=0.26, pan=0.0):
    noise(tr, t, 0.18, amp, "band", 3200, 0.55, pan)
    tr.add(tone(55, 0.1, "sine", 0.55, a=0.003, d=0.035), t, pan, amp)


def hat(tr, t, amp=0.07, open_=False):
    noise(tr, t, 0.3 if open_ else 0.055, amp, "high", 7200, pan=rng.uniform(-0.25, 0.25))


def crash(tr, t, amp=0.18):
    noise(tr, t, 1.5, amp, "high", 4600)


def timpani(tr, t, amp=0.42, m=38):
    s = sum(tone(m + 12 * np.log2(mult), 0.9, "sine", g, a=0.005, d=0.32)
            for mult, g in ((1, 1), (1.5, 0.45), (2.02, 0.2)))
    tr.add(s, t, 0, amp)


def clap(tr, t, amp=0.14, pan=0.0):
    for k in range(4):
        noise(tr, t + k * 0.016, 0.16, amp * (0.55 + 0.2 * k), "band", 1700, 0.9, pan)


def cheer(tr, t, dur, amp=0.10):
    s = noise_sig(dur, "band", 1100, 0.45)
    s = s / (np.max(np.abs(s)) + 1e-9)
    tt = np.arange(len(s)) / SR
    e = np.minimum(1, tt / 0.3) * np.minimum(1, np.maximum(0, (dur - tt) / 0.4))
    e *= 0.75 + 0.25 * np.sin(2 * np.pi * 3.1 * tt)
    tr.add(s * e, t, 0, amp)
    tt2 = t + 0.05
    while tt2 < t + dur - 0.12:
        clap(tr, tt2, amp * rng.uniform(0.8, 1.7), rng.uniform(-0.85, 0.85))
        tt2 += rng.uniform(0.04, 0.11)
    for _ in range(int(dur * 3)):
        ws = t + rng.uniform(0.15, max(0.2, dur - 0.5))
        n = int(0.32 * SR)
        t3 = np.arange(n) / SR
        f0 = rng.uniform(1900, 2600)
        f = f0 + 320 * np.sin(np.pi * t3 / 0.32)
        ph = 2 * np.pi * np.cumsum(f) / SR
        tr.add(np.sin(ph) * env(n, 0.06, 0.12), ws, rng.uniform(-0.7, 0.7), 0.026)


def whoosh(tr, t, dur=0.6, amp=0.13):
    n = int(dur * SR)
    x = rng.standard_normal(n)
    # time-varying bandpass via spectrogram-ish chunks
    out = np.zeros(n)
    chunks = 24
    for i in range(chunks):
        f = 320 * (6500 / 320) ** (i / chunks)
        sos = signal.butter(2, [f / 1.6, f * 1.6], "bandpass", fs=SR, output="sos")
        seg = signal.sosfilt(sos, x)
        a, b = i * n // chunks, (i + 1) * n // chunks
        out[a:b] = seg[a:b]
    out /= (np.max(np.abs(out)) + 1e-9)
    tt = np.arange(n) / SR
    e = np.sin(np.pi * np.minimum(1, tt / dur)) ** 1.5
    tr.add(out * e, t, 0, amp)


def harp_gliss(tr, t, m0, m1, amp=0.065):
    ms = list(range(m0, m1 + 1, 2))
    for i, m in enumerate(ms):
        bell(tr, m, t + i * 0.042, 0.75, amp, -0.55 + i / max(1, len(ms)) * 1.1)


def buzzer(tr, t, amp=0.11):
    s = tone(49, 0.6, "square", 1.0, a=0.006, d=0.5, sustain=0.7)
    sos = signal.butter(2, 1300, "lowpass", fs=SR, output="sos")
    tr.add(signal.sosfilt(sos, s), t, 0.3, amp)


def wah(tr, m, t, dur=0.46, amp=0.13):
    n = int(dur * SR)
    tt = np.arange(n) / SR
    f = mf(m) * (0.915 ** (tt / dur))
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = 2 * ((ph / (2 * np.pi)) % 1) - 1
    s = np.convolve(s, np.ones(8) / 8, mode="same")
    tr.add(s * env(n, 0.05, dur / 1.7, sustain=0.6), t, 0.3, amp)


# D-major TV theme band, 120bpm (bar = 2s) — original composition
CH = [(50, [62, 66, 69]), (47, [59, 62, 66]), (43, [55, 59, 62]), (45, [57, 61, 64])]
THEME = [74, 0, 78, 81, 83, 0, 81, 78, 76, 0, 78, 81, 86, 0, 83, 81]


def band(tr, t0, bars, energy=1.0, theme=None, chord_off=0):
    for bar in range(bars):
        root, chord = CH[(bar + chord_off) % 4]
        bt = t0 + bar * 2
        for beat in range(4):
            kick(tr, bt + beat * 0.5, 0.5 * energy)
            if beat in (1, 3):
                snare(tr, bt + beat * 0.5, 0.28 * energy)
                clap(tr, bt + beat * 0.5, 0.09 * energy, -0.4)
                clap(tr, bt + beat * 0.5, 0.09 * energy, 0.4)
        for s in range(16):
            hat(tr, bt + s * 0.125, (0.04 if s % 2 else 0.068) * energy, s == 14)
        for step, off in ((0, 0), (3, 0), (6, 12), (8, 0), (11, 7), (14, 12)):
            bass(tr, root - 12 + off, bt + step * 0.125, 0.22, 0.28 * energy)
        for e in range(0, 8, 2):
            for m in chord:
                epiano(tr, m + 12, bt + e * 0.25, 0.42, 0.05 * energy, -0.3 + (m - chord[0]) / 30)
        for m in chord:
            strings(tr, m + 12, bt, 2.0, 0.03 * energy, (m - 62) / 35)
    if theme:
        for i, m in enumerate(theme):
            if m:
                brass(tr, m, t0 + i * 0.25, 0.46, 0.105 * energy, 0.05)
                brass(tr, m - 12, t0 + i * 0.25, 0.46, 0.055 * energy, -0.12)


def reverb(x, wet=0.22, dur=1.6):
    n = int(dur * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal((n, 2)) * np.exp(-t / 0.45)[:, None]
    # darken
    sos = signal.butter(2, 5200, "lowpass", fs=SR, output="sos")
    ir = signal.sosfilt(sos, ir, axis=0)
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    out = x.copy()
    for ch in range(2):
        conv = signal.fftconvolve(x[:, ch], ir[:, ch])[: len(x)]
        out[:, ch] += conv * wet
    return out


def finish(tr, loop=False, wet=0.22, peak=0.89):
    x = reverb(tr.x, wet)
    if loop:
        # wrap reverb tail: re-render handled by caller passing extra tail; here crossfade ends
        k = int(0.05 * SR)
        fade = np.linspace(0, 1, k)[:, None]
        x[:k] = x[:k] * fade + x[-k:] * (1 - fade) * 0.0 + x[:k] * 0  # keep start clean
        x[:k] = x[:k] * (0.5 + 0.5 * fade) + x[-k:] * (0.5 - 0.5 * fade)
        x[-k:] *= np.linspace(1, 0.5, k)[:, None]
    p = np.max(np.abs(x)) + 1e-9
    return x * (peak / p)


def loop_track(dur, build, wet=0.18):
    """Render dur+tail, wrap tail into head for seamless loop."""
    tail = 2.0
    tr = Track(dur + tail)
    build(tr)
    x = reverb(tr.x, wet)
    n = int(dur * SR)
    head, rest = x[:n].copy(), x[n:]
    head[: len(rest)] += rest
    p = np.max(np.abs(head)) + 1e-9
    return head * (0.89 / p)


def build_tracks():
    tracks = {}

    # opening titles 8s
    tr = Track(8.6)
    whoosh(tr, 0.02, 0.6, 0.13); crash(tr, 0.06, 0.14); timpani(tr, 0.06, 0.38)
    band(tr, 0.1, 2, 0.98, THEME, 0)
    band(tr, 4.1, 2, 0.9, THEME, 0)
    harp_gliss(tr, 7.2, 78, 98, 0.055)
    crash(tr, 8.05, 0.12)
    tracks["opening"] = (finish(tr), 128)

    # lobby groove loop 8s (4 bars)
    def lobby_build(tr):
        for rep in range(2):
            band(tr, rep * 8, 4, 0.62, THEME[:8] if rep == 0 else None, 0)
    tracks["lobby"] = (loop_track(8.0, lobby_build), 112)

    # question tension loop 8s
    def tension_build(tr):
        for rep in range(2):
            t0 = rep * 8
            for bar in range(4):
                bt = t0 + bar * 2
                for m in (45, 52, 57, 61):
                    strings(tr, m, bt, 2.05, 0.036, (m - 54) / 42)
                for i in range(8):
                    bass(tr, 44 if i % 2 else 45, bt + i * 0.25, 0.2, 0.22)
                    if i % 2 == 0:
                        kick(tr, bt + i * 0.25, 0.24)
                for i, m in enumerate((69, 0, 73, 0, 71, 0, 68, 0)):
                    if m:
                        piano(tr, m, bt + i * 0.25, 0.95, 0.10)
    tracks["tension"] = (loop_track(8.0, tension_build, wet=0.16), 112)

    # lights-out -> host fanfare 4.2s
    tr = Track(4.4)
    timpani(tr, 0.02, 0.58, 36); crash(tr, 0.02, 0.16)
    for m in (45, 52, 57):
        brass(tr, m, 0.02, 0.95, 0.085)
    bass(tr, 33, 0.07, 1.1, 0.32)
    for i in range(16):
        strings(tr, 71 if i % 2 else 70, 0.17 + i * 0.065, 0.1, 0.028, -0.35 + (i % 4) * 0.23)
    for s, a in ((0.44, 0.36), (0.84, 0.46), (1.08, 0.56)):
        kick(tr, s, a)
    whoosh(tr, 0.57, 0.65, 0.12)
    h = 1.27
    crash(tr, h, 0.26); timpani(tr, h, 0.53)
    for m in (62, 66, 69, 74, 78):
        brass(tr, m, h, 1.7, 0.12, (m - 70) / 45)
    harp_gliss(tr, h + 0.05, 74, 100, 0.075)
    cheer(tr, h + 0.1, 2.3, 0.10)
    for i, m in enumerate((74, 78, 81, 86, 90, 86)):
        brass(tr, m, h + 0.35 + i * 0.2, 0.62, 0.105, -0.3 + i * 0.12)
    tracks["fanfare"] = (finish(tr), 128)

    # reveal sting + cheer 2.8s
    tr = Track(3.0)
    crash(tr, 0.02, 0.27); timpani(tr, 0.02, 0.57)
    for m in (62, 66, 69, 74, 78, 81):
        brass(tr, m, 0.02, 1.45, 0.12, (m - 72) / 45)
    harp_gliss(tr, 0.07, 74, 102, 0.075)
    cheer(tr, 0.12, 1.8, 0.12)
    for i, m in enumerate((86, 90, 93, 98)):
        bell(tr, m, 0.24 + i * 0.16, 0.85, 0.095, -0.4 + i * 0.27)
    tracks["reveal"] = (finish(tr), 128)

    # champion fanfare 6.5s
    tr = Track(6.8)
    crash(tr, 0.02, 0.28); timpani(tr, 0.02, 0.58)
    for m in (62, 66, 69, 74, 78, 81, 86):
        brass(tr, m, 0.02, 2.0, 0.125, (m - 74) / 45)
    harp_gliss(tr, 0.07, 74, 104, 0.085)
    cheer(tr, 0.12, 3.4, 0.13)
    band(tr, 1.0, 2, 1.0, THEME, 0)
    for i, m in enumerate((86, 90, 93, 98)):
        bell(tr, m, 1.1 + i * 0.18, 0.9, 0.10, -0.4 + i * 0.27)
    band(tr, 5.0, 1, 0.85, THEME[:8], 2)
    tracks["champion"] = (finish(tr), 128)

    # next round 2.2s
    tr = Track(2.4)
    whoosh(tr, 0.02, 0.45, 0.10); crash(tr, 0.1, 0.13)
    band(tr, 0.07, 1, 0.95, THEME[:6], 0)
    tracks["nextround"] = (finish(tr), 128)

    # regroup motif 1.8s
    tr = Track(2.0)
    for i, m in enumerate((66, 69, 74, 78, 81)):
        bell(tr, m, 0.02 + i * 0.24, 0.8, 0.085, -0.35 + i * 0.18)
        strings(tr, m - 12, 0.02 + i * 0.24, 0.85, 0.036)
    tracks["regroup"] = (finish(tr), 96)

    # ---- SFX ----
    tr = Track(0.35); bell(tr, 96, 0.01, 0.3, 0.16, 0.15)
    tracks["tick"] = (finish(tr, wet=0.08), 64)

    tr = Track(0.9)
    for i, m in enumerate((81, 86, 93)):
        bell(tr, m, 0.01 + i * 0.11, 0.6, 0.14, -0.2 + i * 0.2)
    tracks["correct"] = (finish(tr, wet=0.1), 64)

    tr = Track(0.85); buzzer(tr, 0.01, 0.20)
    tracks["wrong"] = (finish(tr, wet=0.06), 64)

    tr = Track(0.18)
    noise(tr, 0.005, 0.05, 0.25, "band", 2400, 1.2)
    bell(tr, 88, 0.005, 0.12, 0.07)
    tracks["click"] = (finish(tr, wet=0.04), 64)

    tr = Track(3.2); cheer(tr, 0.02, 3.0, 0.16)
    tracks["applause"] = (finish(tr), 96)

    tr = Track(1.1)
    noise(tr, 0.01, 0.16, 0.30, "band", 900, 0.6)   # pop
    kick(tr, 0.01, 0.35)
    harp_gliss(tr, 0.05, 86, 106, 0.07)
    tracks["confetti"] = (finish(tr, wet=0.12), 64)

    tr = Track(0.85)
    for i in range(16):
        snare(tr, 0.01 + i * 0.04, 0.05 + i * 0.018)
    crash(tr, 0.68, 0.16)
    tracks["drumroll"] = (finish(tr, wet=0.12), 64)

    tr = Track(2.1)
    for i, m in enumerate((64, 63, 62, 61)):
        wah(tr, m, 0.02 + i * 0.46, 0.46, 0.16)
    tracks["sad"] = (finish(tr), 64)

    tr = Track(0.75); whoosh(tr, 0.01, 0.65, 0.20)
    tracks["whoosh"] = (finish(tr, wet=0.1), 64)

    return tracks


def write_wav(path, x):
    import wave
    pcm = np.clip(x, -1, 1)
    pcm = (pcm * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main():
    tracks = build_tracks()
    pack, meta = {}, {}
    with tempfile.TemporaryDirectory() as td:
        for name, (x, kbps) in tracks.items():
            wav = os.path.join(td, name + ".wav")
            mp3 = os.path.join(td, name + ".mp3")
            write_wav(wav, x)
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-i", wav, "-codec:a", "libmp3lame",
                 "-b:a", f"{kbps}k", "-ar", "44100", mp3],
                check=True)
            data = open(mp3, "rb").read()
            pack[name] = "data:audio/mpeg;base64," + base64.b64encode(data).decode()
            meta[name] = {"dur": round(len(x) / SR, 2), "bytes": len(data), "kbps": kbps}
            print(f"{name:10s} {len(x)/SR:5.2f}s  {len(data)/1024:7.1f} KB  {kbps}kbps")
    out = os.path.join(ROOT, "assets/js/audio-pack.js")
    with open(out, "w") as f:
        f.write('"use strict";\n')
        f.write("/* ရွှေဉာဏ်စမ်း audio pack — music/SFX အားလုံး ကိုယ်ပိုင် synth ဖြင့် ဖန်တီးထားသည်\n")
        f.write("   (copyright မပါ)။ tools/make_audio_pack.py ဖြင့် ပြန် generate လုပ်နိုင်သည်။\n")
        f.write("   MP3 data URI များ — GitHub text push အတွက် images.js/motion.js ပုံစံအတိုင်း။ */\n")
        f.write("window.SQ_AUDIO_META=" + json.dumps(meta) + ";\n")
        f.write("window.SQ_AUDIO=" + json.dumps(pack) + ";\n")
    print("wrote", out, os.path.getsize(out), "bytes")


if __name__ == "__main__":
    main()
