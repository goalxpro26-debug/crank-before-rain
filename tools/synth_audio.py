#!/usr/bin/env python3
"""Crank Before Rain audio: numpy-synthesized originals only.

Plucked-string storm loops (an original pattern, no copied
melody) and step/trade/splash/lamp/crank SFX.
22050 Hz mono 16-bit WAV into sounds/wav/, plus .sound files
and sounds/sounds.go.
"""
import os
import wave

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WAV = os.path.join(ROOT, "sounds", "wav")
os.makedirs(WAV, exist_ok=True)
SR = 22050
rng = np.random.default_rng(38)


def t_axis(dur):
    return np.arange(int(dur * SR)) / SR


def write_wav(name, x, peak=0.89, loop=False):
    x = np.asarray(x, dtype=np.float64)
    m = np.max(np.abs(x)) if len(x) else 0
    if m > 0:
        x = x * (peak / m)
    if not loop and len(x) > 400:
        fi, fo = int(0.003 * SR), int(0.01 * SR)
        x[:fi] *= np.linspace(0, 1, fi)
        x[-fo:] *= np.linspace(1, 0, fo)
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    path = os.path.join(WAV, name + ".wav")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(name, "%.2fs" % (len(pcm) / SR), os.path.getsize(path))
    return path


def mix_into(buf, sig, start, wrap=False):
    n = len(buf)
    if wrap:
        idx = (start + np.arange(len(sig))) % n
        np.add.at(buf, idx, sig)
    else:
        end = min(n, start + len(sig))
        if end > start:
            buf[start:end] += sig[:end - start]


def pluck(freq, dur=0.9):
    t = t_axis(dur)
    x = np.zeros_like(t)
    for k in range(1, 7):
        amp = 1.0 / k ** 1.6
        x += amp * np.sin(2 * np.pi * freq * k * t) \
            * np.exp(-t / (0.55 / k ** 0.7))
    x += 0.2 * rng.standard_normal(len(t)) * np.exp(-t / 0.008)
    return x * 0.8


def tone(freq, dur, tau=0.18, harmonics=(1.0, 0.35, 0.12)):
    t = t_axis(dur)
    x = np.zeros_like(t)
    for k, amp in enumerate(harmonics, 1):
        x += amp * np.sin(2 * np.pi * freq * k * t)
    return x * np.exp(-t / tau)


def noise_burst(dur, tau, lowpass=0.25):
    n = int(dur * SR)
    x = rng.standard_normal(n)
    y = np.zeros(n)
    a = lowpass
    acc = 0.0
    for i in range(n):
        acc += a * (x[i] - acc)
        y[i] = acc
    return y * np.exp(-t_axis(dur) / tau)


def ratchet(clicks=5, dur=0.32, base=1900.0):
    buf = np.zeros(int(dur * SR))
    for i in range(clicks):
        start = int(i * dur / clicks * SR)
        sig = noise_burst(0.05, 0.012, 0.7) \
            + 0.5 * tone(base + i * 90, 0.05, 0.012)
        mix_into(buf, sig, start)
    return buf


def steam(dur=0.9):
    x = noise_burst(dur, 0.35, 0.12)
    t = t_axis(dur)
    return x * np.sin(np.pi * t / dur) ** 0.8


def thud(dur=0.32):
    t = t_axis(dur)
    x = np.sin(2 * np.pi * (72 - 26 * t / dur) * t)
    x += 0.5 * noise_burst(dur, 0.05, 0.2)
    return x * np.exp(-t / 0.09)


def slide_rumble(dur=0.34):
    buf = noise_burst(dur, 0.16, 0.10) * 1.4
    mix_into(buf, ratchet(6, dur, 900) * 0.5, 0)
    mix_into(buf, thud(0.2) * 0.6, int((dur - 0.18) * SR))
    return buf


def chime(freqs, step=0.09, dur=0.9):
    buf = np.zeros(int(dur * SR))
    for i, f in enumerate(freqs):
        mix_into(buf, tone(f, dur - i * step, 0.3), int(i * step * SR))
    return buf


def bgm(bpm, progression, melody, name):
    """8 bars of plucked chords + bass + soft percussion."""
    beat = 60.0 / bpm
    bars = len(progression)
    total = bars * 4 * beat
    buf = np.zeros(int(total * SR))
    for bar, (bass, chord) in enumerate(progression):
        t0 = bar * 4 * beat
        for b in range(4):
            start = int((t0 + b * beat) * SR)
            if b in (0, 2):
                mix_into(buf, pluck(bass, 1.2) * 0.9, start, wrap=True)
            if b in (1, 3):
                for f in chord:
                    mix_into(buf, pluck(f, 0.7) * 0.42, start,
                             wrap=True)
        # soft shaker eighths + clave-ish wood clicks
        for e in range(8):
            start = int((t0 + e * beat / 2) * SR)
            mix_into(buf, noise_burst(0.07, 0.03, 0.55) * 0.30,
                     start, wrap=True)
        for e in (0, 3, 6):
            start = int((t0 + e * beat / 2) * SR)
            mix_into(buf, tone(1500, 0.07, 0.025) * 0.5, start,
                     wrap=True)
    for beat_pos, freq in melody:
        start = int(beat_pos * beat * SR)
        mix_into(buf, pluck(freq, 1.0) * 0.75, start, wrap=True)
    write_wav(name, buf, peak=0.72, loop=True)


# note helpers (Hz)
def N(semi_from_a4):
    return 440.0 * 2 ** (semi_from_a4 / 12.0)


def main():
    # SFX (12)
    click = tone(880, 0.09, 0.04) * 0.8
    mix_into(click, noise_burst(0.04, 0.012, 0.7) * 0.4, 0)
    write_wav("sfx_click", click)
    step = noise_burst(0.16, 0.06, 0.18) * 1.2
    mix_into(step, thud(0.18) * 0.5, 0)
    write_wav("sfx_step", step)
    trade = chime([N(7), N(12)], 0.08, 0.55)
    mix_into(trade, ratchet(3, 0.2, 1400) * 0.5, int(0.05 * SR))
    write_wav("sfx_trade", trade)
    write_wav("sfx_refuse", tone(196, 0.3, 0.12, (1.0, 0.6, 0.3)))
    splash = noise_burst(0.55, 0.22, 0.35)
    t = t_axis(0.55)
    write_wav("sfx_splash", splash * np.sin(np.pi * t / 0.55) ** 0.7)
    write_wav("sfx_lamp", chime([N(16), N(21)], 0.07, 0.6))
    write_wav("sfx_undo", ratchet(4, 0.24, 1000)[::-1].copy())
    write_wav("sfx_pause", tone(520, 0.16, 0.08))
    write_wav("sfx_star", chime([N(19), N(24)], 0.08, 0.6))
    write_wav("sfx_win", chime([N(0), N(4), N(7), N(12), N(16)],
                               0.11, 1.4))
    write_wav("sfx_lose", chime([N(0), N(-3), N(-7)], 0.18, 1.1))
    crank = ratchet(7, 0.5, 800)
    mix_into(crank, chime([N(12)], 0.05, 0.5), int(0.42 * SR))
    write_wav("sfx_crank", crank)
    # Music: original plucked loops on a D hijaz-flavoured
    # scale (D Eb F# G A Bb C), no copied melody. Menu slower,
    # game brisker as the storm nears.
    prog_menu = [
        (N(-26), [N(-14), N(-9), N(-5)]),
        (N(-21), [N(-9), N(-5), N(-2)]),
        (N(-24), [N(-12), N(-7), N(-4)]),
        (N(-19), [N(-7), N(-3), N(0)]),
    ] * 2
    mel_menu = [(0, N(-2)), (2, N(2)), (4, N(0)), (6, N(-2)),
                (8, N(-5)), (10, N(-2)), (12, N(3)), (14, N(2)),
                (16, N(-2)), (18, N(5)), (20, N(3)), (22, N(2)),
                (24, N(0)), (26, N(-2)), (28, N(-5)),
                (30, N(-7))]
    bgm(82, prog_menu, mel_menu, "bgm_menu")
    prog_game = [
        (N(-26), [N(-14), N(-9), N(-5)]),
        (N(-19), [N(-7), N(-3), N(0)]),
        (N(-21), [N(-9), N(-5), N(-2)]),
        (N(-16), [N(-4), N(0), N(3)]),
    ] * 2
    mel_game = [(0, N(10)), (1.5, N(7)), (3, N(5)), (4, N(7)),
                (5.5, N(10)), (7, N(12)), (8, N(10)),
                (9.5, N(7)), (11, N(5)), (12, N(3)),
                (13.5, N(5)), (15, N(7)), (16, N(10)),
                (17.5, N(14)), (19, N(12)), (20, N(10)),
                (21.5, N(7)), (23, N(5)), (24, N(7)),
                (25.5, N(10)), (27, N(12)), (28, N(10)),
                (29.5, N(7))]
    bgm(108, prog_game, mel_game, "bgm_game")
    # Defold .sound files + sounds.go
    sounds = ["bgm_menu", "bgm_game", "sfx_click", "sfx_step",
              "sfx_trade", "sfx_refuse", "sfx_splash",
              "sfx_lamp", "sfx_undo", "sfx_pause", "sfx_star",
              "sfx_win", "sfx_lose", "sfx_crank"]
    for name in sounds:
        loop = 1 if name.startswith("bgm") else 0
        group = "music" if name.startswith("bgm") else "sfx"
        gain = "0.70" if name.startswith("bgm") else "0.85"
        with open(os.path.join(ROOT, "sounds", name + ".sound"),
                  "w") as f:
            f.write('sound: "/sounds/wav/%s.wav"\nlooping: %d\n'
                    'group: "%s"\ngain: %s\npan: 0.0\nspeed: 1.0\n'
                    % (name, loop, group, gain))
    with open(os.path.join(ROOT, "sounds", "sounds.go"), "w") as f:
        f.write('components {\n  id: "audio_manager"\n'
                '  component: "/audio/audio.script"\n}\n')
        for name in sounds:
            f.write('components {\n  id: "%s"\n'
                    '  component: "/sounds/%s.sound"\n}\n'
                    % (name, name))
    print("audio done:", len(sounds), "sounds")


if __name__ == "__main__":
    main()
