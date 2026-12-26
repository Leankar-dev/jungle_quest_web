"""Sintetiza todo o áudio do jogo (domínio público, sem amostras de terceiros).

Uso: python 07-audio.py <pasta-de-saida> [music|ambience|sfx]     Requer: pip install numpy soundfile
Os sons contínuos (música/ambiente) repetem sem estalo: o fim é misturado com o começo.
"""
import sys
from pathlib import Path
import numpy as np
import soundfile as sf

SR = 44100
OUT = Path(sys.argv[1]) / "audio"
ONLY = sys.argv[2] if len(sys.argv) > 2 else None
rng = np.random.default_rng(42)
t_ = lambda d: np.arange(int(d * SR)) / SR


def save(kind, name, x, peak=0.85):
    (OUT / kind).mkdir(parents=True, exist_ok=True)
    x = np.asarray(x) / (np.max(np.abs(x)) + 1e-9) * peak
    sf.write(OUT / kind / f"{name}.mp3", x.T if x.ndim == 2 else x, SR, format="MP3", subtype="MPEG_LAYER_III")
    if kind == "sfx":
        return
    # MP3 acrescenta silêncio nas pontas; OGG não. Por isso os laços tocam em OGG, com MP3 de reserva.
    with sf.SoundFile(OUT / kind / f"{name}.ogg", "w", SR, x.shape[0] if x.ndim == 2 else 1, format="OGG", subtype="VORBIS", compression_level=0.6) as f:
        for i in range(0, x.shape[-1], SR):  # em blocos: a libsndfile falha com escritas muito longas
            f.write(x[..., i : i + SR].T)


def band(n, lo, hi, tilt=0.0):
    """Ruído filtrado no domínio da frequência; por ser periódico, já repete sem emenda."""
    f = np.fft.rfftfreq(n, 1 / SR)
    s = rng.normal(size=f.size) + 1j * rng.normal(size=f.size)
    s *= 1 / (1 + (f / hi) ** 6) * (1 - 1 / (1 + (f / max(lo, 1)) ** 4)) * (np.maximum(f, 20) / 1000) ** tilt
    x = np.fft.irfft(s, n)
    return x / np.std(x)


def slow(n, cycles, lo=0.0, hi=1.0):
    """Modulação lenta e periódica entre lo e hi."""
    p = np.arange(n) / n * 2 * np.pi
    m = sum(np.sin(p * k + rng.uniform(0, 6.28)) / (i + 1) for i, k in enumerate(cycles))
    m = (m - m.min()) / (np.ptp(m) + 1e-9)
    return lo + m * (hi - lo)


def env(d, a=0.005, r=None, curve=5):
    t = t_(d)
    return np.minimum(1, t / a) * np.exp(-curve * t / d) * np.minimum(1, (d - t) / (r or d * 0.15))


def sweep(f0, f1, d, k=1.0):
    t = t_(d)
    return np.sin(2 * np.pi * np.cumsum(f0 + (f1 - f0) * (t / d) ** k) / SR)


def add(buf, x, at, gain=1.0, pan=0.0):
    """Soma x no buffer circular estéreo a partir de `at` segundos."""
    i = (int(at * SR) + np.arange(x.size)) % buf.shape[1]
    np.add.at(buf[0], i, x * gain * np.sqrt((1 - pan) / 2))
    np.add.at(buf[1], i, x * gain * np.sqrt((1 + pan) / 2))


def reverb(buf, size=2.2, wet=0.3):
    n = buf.shape[1]
    out = []
    for c in range(2):
        ir = np.zeros(n)
        m = min(n, int(size * SR))
        ir[:m] = rng.normal(size=m) * np.exp(-6 * np.arange(m) / m)
        y = np.fft.irfft(np.fft.rfft(buf[c]) * np.fft.rfft(ir / np.sqrt(np.sum(ir**2))), n)  # convolução circular
        out.append(buf[c] * (1 - wet) + y * wet)
    return np.stack(out)


# ---------- Instrumentos ----------
hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def pluck(m, d=1.6, bright=0.5):
    t, f = t_(d), hz(m)
    return sum(np.sin(2 * np.pi * f * k * t * (1 + 0.0004 * k * k)) * bright ** (k - 1) * np.exp(-t * (2.2 + k * 1.6)) for k in range(1, 7)) * np.minimum(1, t / 0.003)


def flute(m, d):
    t, f = t_(d), hz(m)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t / 0.4)
    p = 2 * np.pi * np.cumsum(f * vib) / SR
    e = np.minimum(1, t / 0.07) * np.minimum(1, (d - t) / 0.12)
    return (np.sin(p) + 0.28 * np.sin(2 * p) + 0.08 * np.sin(3 * p) + 0.05 * band(t.size, f, f * 3)) * e


def pad(m, d):
    t, f = t_(d), hz(m)
    x = sum(np.sin(2 * np.pi * f * k * det * t + rng.uniform(0, 6)) / k**1.6 for k in range(1, 6) for det in (0.996, 1.0, 1.004))
    return x * np.minimum(1, t / (d * 0.3)) * np.minimum(1, (d - t) / (d * 0.3))


def drum(f=70, d=0.5, noise=0.15):
    return sweep(f * 2.1, f, d, 0.25) * env(d, 0.002, curve=7) + noise * band(int(d * SR), 200, 2500) * env(d, 0.001, curve=30)


def shaker(d=0.09, lo=5000, hi=11000):
    return band(int(d * SR), lo, hi) * env(d, 0.01, curve=6) * 0.3


def track(name, bpm, bars, chords, scale, density, drums, lead, seed, wet=0.3):
    """Música simples: acordes + arpejo + melodia sorteada na escala + percussão, em laço."""
    r = np.random.default_rng(seed)
    beat = 60 / bpm
    buf = np.zeros((2, int(bars * 4 * beat * SR)))
    melody = [r.choice(len(scale)) for _ in range(8)]  # motivo que se repete: dá identidade ao tema
    for b in range(bars):
        root, kind = chords[b % len(chords)]
        t0 = b * 4 * beat
        for m in kind:
            add(buf, pad(root + m, 4 * beat * 1.25), t0, 0.05, r.uniform(-0.5, 0.5))
        add(buf, pluck(root - 12, 2.5, 0.4), t0, 0.45)
        add(buf, pluck(root - 12 + (7 if b % 2 else 0), 2.0, 0.4), t0 + 2.5 * beat, 0.3)
        for s in range(8):
            if r.random() < density:
                add(buf, pluck(root + 12 + kind[(s * 2 + b) % len(kind)], 1.3), t0 + s * beat / 2, 0.16 + 0.06 * (s % 4 == 0), 0.45 if s % 2 else -0.45)
        for s, vel in enumerate(drums):
            if vel:
                add(buf, drum(62 if vel > 0.6 else 105, 0.45), t0 + s * beat / 4, vel * 0.55, -0.1 if s % 3 else 0.1)
            if drums and s % 2 == 0:
                add(buf, shaker(), t0 + s * beat / 4, 0.12 + 0.08 * (s % 4 == 2), 0.3)
        if lead and b % 8 >= 2:
            pos = 0.0
            for k in range(4):
                d = [1, 0.5, 1.5, 1][(k + b) % 4]
                if r.random() < 0.8:
                    note = scale[(melody[(k + (b % 2) * 4) % 8] + (r.integers(-1, 2) if b % 4 == 3 else 0)) % len(scale)]
                    add(buf, flute(lead + note, d * beat * 1.05), t0 + pos * beat, 0.13, 0.15)
                pos += d
    save("music", name, reverb(buf, wet=wet))


MIN, MAJ, SUS = (0, 3, 7, 12), (0, 4, 7, 12), (0, 5, 7, 12)
MUSIC = {
    "menu": lambda: track("menu", 84, 12, [(50, MIN), (46, MAJ), (53, MAJ), (48, MAJ)], [0, 3, 5, 7, 10, 12], 0.6, [], 74, 1, 0.42),
    "forest": lambda: track("forest", 104, 16, [(52, MIN), (48, MAJ), (55, MAJ), (50, MAJ)], [0, 3, 5, 7, 10, 12], 0.75, [1, 0, 0, .4, 0, 0, .7, 0, .5, 0, .4, 0, .8, 0, .4, .3], 76, 2),
    "desert": lambda: track("desert", 96, 16, [(50, SUS), (51, MAJ), (50, MAJ), (48, MIN)], [0, 1, 4, 5, 7, 8, 11, 12], 0.6, [1, 0, .4, .4, 0, 0, .8, 0, .4, 0, .9, 0, 0, .4, .5, 0], 74, 3),
    "ice": lambda: track("ice", 76, 12, [(57, MIN), (53, MAJ), (48, MAJ), (55, SUS)], [0, 2, 3, 7, 10, 12], 0.85, [], 81, 4, 0.5),
    "volcano": lambda: track("volcano", 118, 16, [(48, MIN), (49, MAJ), (48, MIN), (46, MIN)], [0, 1, 3, 6, 7, 10], 0.7, [1, 0, .5, .8, 0, .5, .9, 0, 1, 0, .5, .8, 0, .6, .9, .5], 72, 5, 0.22),
    "boss": lambda: track("boss", 138, 16, [(45, MIN), (45, MIN), (46, MAJ), (44, MAJ)], [0, 1, 3, 5, 6, 7], 0.95, [1, .5, .5, 1, .5, .5, 1, .5, 1, .5, 1, .5, 1, .5, .9, .9], 69, 6, 0.18),
}


# ---------- Ambientes ----------
def ambience(name):
    n = int(24 * SR)
    stereo = lambda *a, **k: np.stack([band(n, *a, **k), band(n, *a, **k)])
    if name == "forest":
        x = stereo(200, 1800, tilt=-0.6) * slow(n, (2, 3, 5), 0.1, 0.32)
        insects = sum(np.sin(2 * np.pi * round(f * 24) / 24 * np.arange(n) / SR) * slow(n, (c,), 0, 1) ** 2 for f, c in ((4300, 170), (5150, 230), (6100, 290)))
        x = x + np.stack([insects * slow(n, (2, 5), 0, 0.05), insects * slow(n, (3, 4), 0, 0.05)])
        for _ in range(26):  # cantos de pássaros
            f, at, p = rng.uniform(1900, 4200), rng.uniform(0, 24), rng.uniform(-0.8, 0.8)
            for k in range(rng.integers(2, 6)):
                d = rng.uniform(0.06, 0.16)
                add(x, sweep(f * rng.uniform(0.9, 1.1), f * rng.uniform(1.0, 1.35), d, 0.6) * env(d, 0.012, curve=2), at + k * rng.uniform(0.13, 0.2), rng.uniform(0.1, 0.35), p)
        x = reverb(x, 1.6, 0.25)
    elif name == "desert":
        x = stereo(120, 900, tilt=-0.8) * slow(n, (2, 3, 7), 0.15, 0.9) + stereo(2500, 7000) * slow(n, (3, 5, 8), 0, 0.12)
    elif name == "ice":
        x = stereo(300, 1400, tilt=-0.3) * slow(n, (2, 5, 9), 0.1, 0.7) + stereo(700, 900) * slow(n, (3, 4, 7), 0, 0.5) + stereo(3500, 9000) * slow(n, (4, 7), 0.01, 0.1)
        for _ in range(9):
            add(x, sum(pluck(m, 1.2, 0.7) for m in (96 + rng.integers(0, 12), 103)), rng.uniform(0, 24), 0.12, rng.uniform(-0.8, 0.8))
        x = reverb(x, 2.5, 0.3)
    else:
        x = stereo(30, 130, tilt=-0.5) * slow(n, (3, 5, 11), 0.5, 1.2) + stereo(400, 2500, tilt=-0.8) * 0.12
        for _ in range(420):  # estalos do fogo
            d = rng.uniform(0.004, 0.03)
            e = env(d, 0.0005, curve=6)
            add(x, band(e.size, 1200, 8000) * e, rng.uniform(0, 24), rng.uniform(0.1, 0.8), rng.uniform(-0.9, 0.9))
        for _ in range(26):  # bolhas de lava
            d = rng.uniform(0.12, 0.3)
            add(x, sweep(rng.uniform(70, 120), rng.uniform(170, 300), d, 2) * env(d, 0.02, curve=3), rng.uniform(0, 24), rng.uniform(0.6, 1.6), rng.uniform(-0.7, 0.7))
    save("ambience", name, x, 0.7)


# ---------- Efeitos ----------
def nz(d, lo, hi, curve=6, a=0.002, tilt=0.0):
    e = env(d, a, curve=curve)
    return band(e.size, lo, hi, tilt) * e


def mixdown(*parts):
    """parts = (inicio, sinal, ganho)"""
    out = np.zeros(max(int(a * SR) + x.size for a, x, _ in parts))
    for a, x, g in parts:
        out[int(a * SR) : int(a * SR) + x.size] += x * g
    return out


def step(lo, hi, thump, grit=0.0):
    return mixdown((0, nz(0.13, lo, hi, 7), 0.35), (0.035, nz(0.1, lo * 1.4, hi, 9), 0.18 + grit), (0, sweep(thump * 1.6, thump, 0.09) * env(0.09), 0.7))


SFX = {
    **{f"step_{w}_{i}": (lambda a=a, i=i: step(a[0] * (1 + i * 0.12), a[1] * (1 + i * 0.1), a[2] * (1 + i * 0.07), a[3]))
       for w, a in {"forest": (500, 3500, 75, 0.12), "desert": (900, 5000, 60, 0.05), "ice": (1800, 8000, 85, 0.3), "volcano": (350, 2600, 95, 0.2)}.items() for i in (1, 2, 3)},
    "jump": lambda: mixdown((0, sweep(170, 330, 0.16, 0.6) * env(0.16, 0.01, curve=3), 0.4), (0, nz(0.22, 700, 3500, 4, 0.03), 0.22)),
    "land": lambda: mixdown((0, sweep(150, 55, 0.18, 0.5) * env(0.18), 1), (0, nz(0.16, 200, 2200), 0.3)),
    "attack": lambda: nz(0.26, 900, 5200, 3, 0.07),
    "hit_enemy": lambda: mixdown((0, nz(0.22, 300, 3800, 9), 0.5), (0, sweep(260, 70, 0.2, 0.4) * env(0.2), 0.9), (0.06, nz(0.3, 900, 5000, 6), 0.18)),
    "hurt": lambda: mixdown((0, sweep(230, 120, 0.24) * env(0.24, 0.005, curve=3), 0.7), (0, nz(0.12, 300, 2000), 0.4)),
    "star": lambda: mixdown(*[(i * 0.065, pluck(m, 0.9, 0.6), 0.6) for i, m in enumerate((84, 88, 91, 96))]),
    "heart": lambda: mixdown(*[(i * 0.1, pluck(m, 0.9, 0.35), 0.6) for i, m in enumerate((72, 76, 79))]),
    "key": lambda: mixdown((0, pluck(91, 0.8, 0.8), 0.5), (0.07, pluck(98, 1.0, 0.8), 0.5), (0.02, nz(0.08, 5000, 11000), 0.1)),
    "checkpoint": lambda: mixdown(*[(i * 0.11, pluck(m, 1.8, 0.45), 0.5) for i, m in enumerate((64, 71, 76, 80))], (0, pad(52, 1.6), 0.06)),
    "portal": lambda: mixdown((0, sweep(110, 440, 1.6, 1.6) * env(1.6, 0.5, curve=1), 0.35), (0, nz(1.6, 300, 3000, 1, 0.6), 0.2), (0.7, pad(69, 1.3), 0.1)),
    "chest": lambda: mixdown((0, nz(0.4, 200, 1100, 2, 0.1) * (0.4 + 0.6 * (np.sin(2 * np.pi * 23 * t_(0.4)) > 0)), 0.3), (0.38, drum(90, 0.3), 0.7), (0.5, pluck(79, 1.2, 0.6), 0.4), (0.6, pluck(86, 1.2, 0.6), 0.4)),
    "achievement": lambda: mixdown(*[(a, pluck(m, 1.6, 0.6), 0.5) for a, m in ((0, 72), (0.12, 76), (0.24, 79), (0.36, 84), (0.36, 76))]),
    "level_complete": lambda: mixdown(*[(a, flute(m, d), 0.4) for a, m, d in ((0, 72, 0.2), (0.2, 76, 0.2), (0.4, 79, 0.2), (0.6, 84, 1.1))], (0.6, pad(60, 1.7), 0.09), (0.6, drum(65, 0.7), 0.6)),
    "game_over": lambda: mixdown(*[(a, flute(m, d), 0.4) for a, m, d in ((0, 67, 0.4), (0.4, 65, 0.4), (0.8, 63, 0.4), (1.2, 60, 1.3))], (1.2, pad(48, 1.6), 0.1)),
    "ui_hover": lambda: pluck(88, 0.12, 0.3),
    "ui_click": lambda: mixdown((0, pluck(76, 0.2, 0.4), 0.6), (0, nz(0.03, 1500, 6000), 0.2)),
    "boss_roar": lambda: np.tanh(2.6 * mixdown((0, sweep(95, 48, 1.8, 0.7) * env(1.8, 0.12, curve=1.6) * (1 + 0.6 * np.sin(2 * np.pi * 27 * t_(1.8))), 0.8), (0, nz(1.8, 120, 900, 2, 0.15), 0.4))),
    "boss_slam": lambda: mixdown((0, sweep(120, 32, 0.9, 0.3) * env(0.9, 0.002, curve=4), 1.2), (0, nz(0.7, 60, 1600, 6, tilt=-0.4), 0.4), (0.12, nz(0.9, 700, 4000, 5), 0.08)),
    "boss_throw": lambda: mixdown((0, nz(0.5, 200, 1700, 2, 0.2), 0.5), (0.1, sweep(80, 160, 0.4) * env(0.4, 0.1, curve=2), 0.5)),
    "boss_hit": lambda: mixdown((0, nz(0.35, 250, 3000, 8), 0.6), (0, sweep(190, 60, 0.35, 0.4) * env(0.35), 1), (0.1, nz(0.5, 600, 3500, 6), 0.2)),
    "boss_death": lambda: mixdown((0, sweep(110, 28, 2.4, 0.5) * env(2.4, 0.01, curve=2), 0.9), *[(a, nz(0.5, 90, 2000, 6, tilt=-0.3), 0.35) for a in (0.05, 0.4, 0.75, 1.0, 1.3, 1.8)]),
    "lava_burn": lambda: mixdown((0, nz(0.9, 2200, 9000, 3, 0.02), 0.4), (0, nz(0.5, 200, 900, 4), 0.3)),
    "ice_crack": lambda: mixdown(*[(a, nz(0.07, 1800, 9000, 9, 0.0005), g) for a, g in ((0, 0.8), (0.05, 0.4), (0.11, 0.7), (0.16, 0.3), (0.27, 0.5))], (0, pluck(100, 0.5, 0.8), 0.15)),
}

if ONLY in (None, "music"):
    for f in MUSIC.values():
        f()
if ONLY in (None, "ambience"):
    for w in ("forest", "desert", "ice", "volcano"):
        ambience(w)
if ONLY in (None, "sfx"):
    for n, f in SFX.items():
        save("sfx", n, f())
print("audio ok", ONLY or "tudo")
