#!/usr/bin/env python3
"""MAXIMUM NAN voice studio: renders every line in src/core/lines.js to assets/voice/<id>.mp3.

Synthetic voices only: Kokoro-82M (Apache 2.0) stock voicepacks, no cloning of any real person.

    python3 -m venv venv && venv/bin/pip install kokoro-onnx onnx soundfile numpy scipy
    venv/bin/python tools/voices.py --models ~/.cache/maximum-nan-voices            # everything
    venv/bin/python tools/voices.py --models DIR --only bark0,v_sun                 # a few lines
    venv/bin/python tools/voices.py --models DIR --check --asr DIR/sherpa-onnx-whisper-base.en   # report (pip install sherpa-onnx)

How it works. Kokoro predicts three things before its vocoder runs: a duration per phoneme, an F0 curve (Hz) and an energy
curve. We cut the ONNX graph at those tensors into three models (A: durations, B: F0 + energy, C: vocoder), and *direct* the
performance in between: exact comic pauses, glides, tremor, shouting, whispering (F0 = 0). Character size (formants) is then a
plain resample, pre-compensated in A and B, so there is no phase vocoder anywhere. Layers (doubles, breath, sub octave) are
extra passes through C with the same timing, so they are sample-locked. Everything after that is numpy/scipy DSP.
Deterministic: same models + same script = same audio.
"""
import argparse, hashlib, json, os, re, subprocess, sys, urllib.request
from fractions import Fraction
import numpy as np
import scipy.signal as ss

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'voice')
SR = 44100
KSR = 24000          # Kokoro's rate
FRAME = 600          # samples per duration unit (25 ms); F0 and energy run at 2 per unit
URL = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/'
SHA = {'kokoro-v1.0.onnx': '7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5',
       'voices-v1.0.bin': 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d'}


# ------------------------------------------------------------------------------------------------ engine
class Engine:
    """Kokoro-82M, sliced open between the prosody predictor and the vocoder."""
    DUR, ASR, F0, EN = ('/encoder/Div_output_0', '/encoder/MatMul_1_output_0', '/encoder/Reshape_output_0', '/encoder/Reshape_1_output_0')
    DURI = '/encoder/Cast_output_0'

    def __init__(self, d, threads=2):
        import onnxruntime as rt
        os.makedirs(d, exist_ok=True)
        self.dir = d
        for f, sha in SHA.items():
            p = os.path.join(d, f)
            if not os.path.exists(p):
                print('downloading', f); urllib.request.urlretrieve(URL + f, p + '.part'); os.replace(p + '.part', p)
            if hashlib.sha256(open(p, 'rb').read()).hexdigest() != sha: sys.exit(f'{p}: checksum mismatch, delete it and retry')
        parts = [os.path.join(d, f'kokoro-split-{n}.onnx') for n in 'ABC']
        if not all(map(os.path.exists, parts)):
            import onnx, onnx.utils
            ex = onnx.utils.Extractor(onnx.shape_inference.infer_shapes(onnx.load(os.path.join(d, 'kokoro-v1.0.onnx'))))
            for p, i, o in zip(parts, (['tokens', 'style', 'speed'], ['tokens', 'style', self.DURI], [self.ASR, self.F0, self.EN, 'style']),
                               ([self.DUR], [self.ASR, self.F0, self.EN], ['audio'])):
                onnx.save(ex.extract_model(i, o), p)
        so = rt.SessionOptions(); so.intra_op_num_threads = threads; so.inter_op_num_threads = 1
        self.A, self.B, self.C = [rt.InferenceSession(p, so, providers=['CPUExecutionProvider']) for p in parts]
        self.voices = np.load(os.path.join(d, 'voices-v1.0.bin'))
        from kokoro_onnx.tokenizer import Tokenizer
        self.vocab = Tokenizer().vocab
        self.cache = os.path.join(d, 'cache'); os.makedirs(self.cache, exist_ok=True)

    def style(self, v, n):
        v = v if isinstance(v, dict) else {v: 1}
        return (sum(w * self.voices[k] for k, w in v.items()) / sum(v.values()))[n - 1].astype(np.float32)

    def durations(self, tok, st): return self.A.run(None, {'tokens': np.array([[0, *tok, 0]]), 'style': st, 'speed': np.ones(1, np.float32)})[0].ravel()

    def prosody(self, tok, st, d): return self.B.run(None, {'tokens': np.array([[0, *tok, 0]]), 'style': st, self.DURI: d.reshape(1, -1).astype(np.int64)})

    def vocode(self, a, f0, en, st):
        key = hashlib.sha1(b''.join(np.ascontiguousarray(x, np.float32).tobytes() for x in (a, f0, en, st))).hexdigest()
        p = os.path.join(self.cache, key + '.npy')
        if os.path.exists(p): return np.load(p)
        x = self.C.run(None, {self.ASR: a, self.F0: f0.reshape(1, -1).astype(np.float32), self.EN: en.reshape(1, -1).astype(np.float32), 'style': st})[0].ravel()
        np.save(p, x); return x


VOWELS = set('aeiouæɑɒɔəɚɛɜɪʊʌAIOQWYᵊːˈˌ')
FINAL = dict.fromkeys('tdkpbɡ', 2.6) | dict.fromkeys('nmŋlɹ', 4.2)      # natural length of a phrase-final consonant, in 25 ms units


class Take:
    """One directed performance. segs = [(phonemes, opts)]; opts:
       gap: silence after, s    len: duration factor    st: semitones, or (from, to) glide, or list of breakpoints
       rng: F0 range factor     en: energy offset (log units; + = louder, more pressed)    on: length factor for the first phone
    cast: v (prosody voice or blend), timbre (vocoder voice), size (formant ratio, <1 = bigger body), hz (median F0 after sizing),
       rng, len, trem (Hz, cents), fit (total speech seconds; stretches phones, never the gaps), jit (cents)."""
    def __init__(self, eng, segs, cast, seed):
        self.e, self.c = eng, cast
        size = cast.get('size', 1.0); tok, owner, pause = [], [], []
        for si, (p, o) in enumerate(segs):
            p = p.strip() + (' ' if si < len(segs) - 1 else '')
            m = re.search(r'[.,!?;:… ]+$', p); cut = m.start() if m else len(p)
            for ci, ch in enumerate(p):
                if ch not in eng.vocab: raise ValueError(f'{ch!r} in {p!r} is not in the Kokoro vocabulary')
                tok.append(eng.vocab[ch]); owner.append(si); pause.append(ci >= cut)
        self.st = eng.style(cast['v'], len(tok)); self.tst = eng.style(cast.get('timbre', cast['v']), len(tok))
        d = eng.durations(tok, self.st)
        own, pz = np.array([-1, *owner, -1]), np.array([True, *pause, True])
        chars = '^' + ''.join(p.strip() + (' ' if si < len(segs) - 1 else '') for si, (p, _) in enumerate(segs)) + '$'
        vowel = np.array([ch in VOWELS for ch in chars])
        for si, (_, o) in enumerate(segs):
            ph = np.flatnonzero((own == si) & ~pz); last = ph[-1]
            d[last] = min(d[last], 6.5 if vowel[last] else FINAL.get(chars[last], 3.5))     # Kokoro hides the trailing silence in the last phone
            k = o.get('len', 1) * cast.get('len', 1); d[ph] *= np.where(vowel[ph], k, k ** .5); d[ph[0]] *= o.get('on', 1)
        gaps = [o.get('gap', .12) if si < len(segs) - 1 else 0 for si, (_, o) in enumerate(segs)]
        phon = ~pz
        if cast.get('fit'): d[phon] *= max(.3, (cast['fit'] - sum(gaps)) / (d[phon].sum() * FRAME / KSR))
        d[phon] *= size                                              # the resample below stretches it back
        for si, g in enumerate(gaps):                                # exact pauses
            q = (own == si) & pz
            if q.any(): d[q] = (g * size * KSR / FRAME if si < len(segs) - 1 else 14) / q.sum()
        d[0], d[-1] = 14, 10
        e = np.round(np.cumsum(d)).astype(int); di = np.maximum(1, np.diff(np.r_[0, e])); edge = np.r_[0, np.cumsum(di)]
        self.a, f0, en = eng.prosody(tok, self.st, di)
        f0, en = f0.ravel().astype(float), en.ravel().astype(float)
        fo = np.repeat(own, di * 2); fz = np.repeat(pz, di * 2); n = len(f0)
        voiced = f0 > 55; med = np.median(f0[voiced & ~fz])
        s = np.zeros(n); s[voiced] = 12 * np.log2(f0[voiced] / med)
        tgt = cast.get('hz', med) / size                              # Hz as the vocoder must sing it
        rng_ = np.random.default_rng(seed)
        t = np.arange(n) * FRAME / 2 / KSR / size
        for si, (_, o) in enumerate(segs):
            i = np.flatnonzero((fo == si) & ~fz)
            if not len(i): continue
            m = slice(i[0], min(n, i[-1] + 5)); u = np.linspace(0, 1, m.stop - m.start)
            b = o.get('st', 0); b = [b, b] if np.isscalar(b) else list(b)
            sm = np.median(s[m][voiced[m]]) if voiced[m].any() else 0
            s[m] = (s[m] - sm) * o.get('rng', 1) * cast.get('rng', 1) + sm * cast.get('rng', 1) + np.interp(u, np.linspace(0, 1, len(b)), b)
            en[m] += o.get('en', 0)
        if cast.get('trem'):
            hz, ct = cast['trem']; ph = 2 * np.pi * np.cumsum(hz * (1 + .18 * np.convolve(rng_.standard_normal(n), np.ones(24) / 5, 'same'))) * (t[1] - t[0])
            s += ct / 100 * np.sin(ph) * np.clip(t / .25, .35, 1); self.tph = ph
        if cast.get('jit'): s += cast['jit'] / 100 * rng_.standard_normal(n)
        f = np.where(voiced, np.clip(tgt * 2 ** (s / 12), 45, 520), f0)
        en += cast.get('en', 0)
        # silence really is silence: Kokoro likes to mumble a stray "s" before and an "uh" after short lines
        quiet = fz.copy()
        soft = lambda ch: ch in VOWELS or ch in 'nmŋlɹ'                # these just stop; stops and fricatives need a release
        fc = np.repeat(np.arange(len(chars)), di * 2)
        for k in np.flatnonzero(np.diff(fz.astype(int)) == 1):
            sf = soft(chars[fc[k]]); quiet[k + 1:k + 1 + (0 if sf else 3)] = False
            if sf: en[max(0, k - 3):k + 1] -= np.linspace(0, 2.5, k + 1 - max(0, k - 3))
        for k in np.flatnonzero(np.diff(fz.astype(int)) == -1): quiet[max(0, k - 1):k + 1] = False; en[max(0, k - 1):k + 1] = np.minimum(en[max(0, k - 1):k + 1], 1)
        f[quiet] = 0; en[quiet] = -9
        self.f0, self.en, self.size = f, en, size
        self.t0, self.t1 = edge[1] * FRAME / KSR / size, edge[np.flatnonzero(phon)[-1] + 1] * FRAME / KSR / size
        self.segt = [(edge[np.flatnonzero((own == si) & phon)[0]] * FRAME / KSR / size - self.t0,
                      edge[np.flatnonzero((own == si) & phon)[-1] + 1] * FRAME / KSR / size - self.t0) for si in range(len(segs))]
        self.dur = self.t1 - self.t0; self.soft = [soft(chars[np.flatnonzero((own == si) & phon)[-1]]) for si in range(len(segs))]

    def render(self, st=0.0, whisper=False, timbre=None, en=0.0):
        """One pass through the vocoder, at 44.1 kHz, starting 20 ms before the first phoneme."""
        f = self.f0 * 0 if whisper else np.where(self.f0 > 55, np.maximum(self.f0 * 2 ** (st / 12), 30), self.f0)
        ts = self.tst if timbre is None else self.e.style(timbre, 40 if len(self.f0) > 240 else 20)
        x = self.e.vocode(self.a, f, self.en + en, ts).astype(float)
        r = Fraction(SR / (KSR * self.size)).limit_denominator(500)
        x = ss.resample_poly(x, r.numerator, r.denominator)
        i = int((self.t0 - .02) * SR); x = x[max(0, i):int((self.t1 + .16) * SR)]
        n = len(x)
        g = np.ones(n); w = int(.05 * SR); nxt = [a for a, _ in self.segt[1:]] + [9e9]
        for (_, b), sf, a in zip(self.segt, self.soft, nxt):          # close the mic between phrases as well as at the end
            if a - b < .07: continue
            rel = int((b + .02 + (.012 if sf else .07)) * SR); q = max(0, rel - w)
            if rel < n: g[q:rel] *= np.cos(np.linspace(0, np.pi / 2, rel - q)) ** 2; g[rel:max(rel, int(min(n, (a - .012) * SR)))] = 0
        g[:int(.012 * SR)] *= np.linspace(0, 1, int(.012 * SR)) ** 2
        return x * g

    def curve(self, y, n):
        """A per-frame curve (F0 etc.) resampled to n audio samples, aligned with render()."""
        t = (np.arange(n) / SR + self.t0 - .02) * self.size * KSR / (FRAME / 2)
        return np.interp(t, np.arange(len(y)) + .5, y)

    def phase(self, n, ratio=1.0):
        f = self.f0.copy(); v = f > 55
        f = np.interp(np.arange(len(f)), np.flatnonzero(v), f[v]) * self.size
        return 2 * np.pi * np.cumsum(self.curve(f, n) * ratio) / SR


# ------------------------------------------------------------------------------------------------ DSP
def db(x): return 10 ** (x / 20)
def fit(x, n): return x[:n] if len(x) >= n else np.pad(x, (0, n - len(x)))
def mix(*xs):
    n = max(map(len, xs)); return sum(fit(x, n) for x in xs)
def norm(x, p=.8): return x * p / max(1e-9, np.abs(x).max())
def rms(x):
    e = x[np.abs(x) > .02 * np.abs(x).max()]; return np.sqrt(np.mean(e ** 2)) if len(e) else 1e-9
def match(x, ref, g=0.0): return x * rms(ref) / rms(x) * db(g)
def hp(x, f, o=2): return ss.sosfilt(ss.butter(o, f, 'high', fs=SR, output='sos'), x)
def lp(x, f, o=2): return ss.sosfilt(ss.butter(o, f, 'low', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return ss.sosfilt(ss.butter(o, [a, b], 'band', fs=SR, output='sos'), x)

def eq(x, *bands):
    """RBJ biquads: ('pk', Hz, dB, Q) | ('ls', Hz, dB) | ('hs', Hz, dB)"""
    for k, f, g, *q in bands:
        A = 10 ** (g / 40); w = 2 * np.pi * f / SR; c, s = np.cos(w), np.sin(w); al = s / (2 * (q[0] if q else .75)); r = 2 * np.sqrt(A) * al
        if k == 'pk': b, a = [1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A]
        else:
            z = 1 if k == 'ls' else -1
            b = [A * ((A + 1) - z * (A - 1) * c + r), z * 2 * A * ((A - 1) - z * (A + 1) * c), A * ((A + 1) - z * (A - 1) * c - r)]
            a = [(A + 1) + z * (A - 1) * c + r, -z * 2 * ((A - 1) + z * (A + 1) * c), (A + 1) + z * (A - 1) * c - r]
        x = ss.lfilter(np.array(b) / a[0], np.array(a) / a[0], x)
    return x

def env(x, att=.003, rel=.08):
    h = 44; e = np.abs(np.pad(x, (0, -len(x) % h))).reshape(-1, h).max(1); o = np.zeros_like(e); y = 0.0
    ca, cr = np.exp(-h / SR / att), np.exp(-h / SR / rel)
    for i, v in enumerate(e): y = v + (y - v) * (ca if v > y else cr); o[i] = y
    return np.interp(np.arange(len(x)), np.arange(len(o)) * h + h / 2, o)

def comp(x, thr=-20, ratio=4, att=.004, rel=.09):
    """Compressor, threshold in dB below the clip's own peak."""
    x = norm(x, 1); e = 20 * np.log10(env(x, att, rel) + 1e-6); return x * db(np.minimum(0, (thr - e) * (1 - 1 / ratio)))

def sat(x, drive=2.0, bias=0.0):
    """Tube-ish saturation, 4x oversampled."""
    y = ss.resample_poly(norm(x, 1), 4, 1); y = np.tanh(y * drive + bias) - np.tanh(bias)
    return hp(ss.resample_poly(y, 1, 4)[:len(x)], 40)

def delay(x, ms):
    """Constant or per-sample delay in ms."""
    n = np.arange(len(x)); return np.interp(n - np.asarray(ms) * SR / 1000, n, x, left=0)

def hall(x, rt=1.6, pre=18, bright=5500, dark=180, wet=-12, tail=.7, seed=1, ice=False):
    """Convolution with a synthesised hall: early slaps, then a diffuse tail whose highs die first."""
    r = np.random.default_rng(seed); n = int(rt * SR); t = np.arange(n) / SR; ir = np.zeros(n)
    for lo, hi, k in ((dark, 600, 1.0), (600, 2200, .85), (2200, bright, .55 if not ice else 1.1)): ir += bp(r.standard_normal(n), lo, hi) * 10 ** (-3 * t / (rt * k))
    ir *= np.clip(t / .03, 0, 1); ir /= np.sqrt((ir ** 2).sum())
    for ms, g in ((11, .5), (19, -.42), (29, .36), (43, -.3), (61, .22)): ir[int(ms * SR / 1000)] += g
    y = ss.fftconvolve(fit(x, len(x) + int(tail * SR)), ir)[:len(x) + int(tail * SR)]
    return mix(x, delay(match(y, x, wet), pre))

def end(x, tail):
    """Natural, short fade over the last `tail` seconds."""
    n = min(len(x), int(tail * SR)); y = x.copy(); y[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 1.5; return y

def modal(x, freqs, decays, gains):
    """A bank of ringing resonators (bells, crockery) struck by the voice."""
    y = np.zeros(len(x))
    for f, d, g in zip(freqs, decays, gains):
        r = 10 ** (-3 / (d * SR)); y += g * ss.lfilter([1 - r], [1, -2 * r * np.cos(2 * np.pi * f / SR), r * r], x) * np.sin(2 * np.pi * f / SR)
    return y

def rasp(x, take, depth, noise=.0, sub=2, seed=0):
    """Vocal fry: amplitude wobble at F0/sub, plus rough low-frequency noise."""
    n = len(x); r = np.random.default_rng(seed); w = .5 + .5 * np.cos(take.phase(n, 1 / sub))
    m = 1 - depth * w
    if noise: q = lp(r.standard_normal(n), 70, 2); m *= 1 + noise * q / q.std() * .5
    return x * np.clip(m, 0, 1.6)


# ------------------------------------------------------------------------------------------------ characters
NANV = {'bf_emma': .7, 'bf_lily': .3}

def ch_nan(T, o):
    """Nan. mood: calm | hush (a private murmur) | shout"""
    mood = o.get('mood', 'calm'); x = T.render(); n = len(x)
    br = hp(T.render(whisper=True), 1200); x = mix(x, match(br, x, {'calm': -21, 'hush': -13, 'shout': -22}[mood]))
    x = x * (1 - {'calm': .10, 'hush': .08, 'shout': .06}[mood] * (.5 + .5 * np.sin(T.curve(getattr(T, 'tph', T.f0 * 0), n) + 1)))   # breathy tremolo, tied to the pitch tremor
    x = rasp(x, T, o.get('rasp', {'calm': .10, 'hush': .06, 'shout': .26}[mood]), .10 if mood == 'shout' else .04, seed=3)
    x = hp(x, 120)
    if mood == 'shout':
        x = eq(x, ('ls', 260, -3.5), ('pk', 1500, 2.5, .9), ('pk', 3200, 5, 1), ('hs', 6500, 3)); x = comp(x, -22, 6, .002, .07)
        x = mix(x * .55, match(sat(x, 3.2, .18), x) * .45); return end(hall(x, .5, 9, 6500, 300, -19, .22, 5), .2)
    x = eq(x, ('ls', 220, -2), ('pk', 850, 1.2, 1.2), ('pk', 3100, 3.6, 1), ('hs', 7000, 2.5)); x = comp(x, -20, 3.2 if mood == 'calm' else 4)
    x = mix(x * .75, match(sat(x, 1.6, .15), x) * .25); return end(hall(x, .38, 7, 6000, 300, -23, .16, 5), .16)

ANNV = {'bm_george': .55, 'bm_lewis': .45}

def ch_ann(T, o):
    """The announcer: three large men in perfect sync, one of them an octave down, in an aircraft hangar."""
    x = T.render(); n = len(x)
    a = delay(T.render(-.14, timbre='bm_lewis'), 13); b = delay(T.render(.12, timbre='bm_daniel'), 21)
    d = mix(x, match(a, x, -6), match(b, x, -8))
    d = rasp(d, T, .22, .10, seed=7); d = eq(hp(d, 45), ('ls', 160, 4), ('pk', 380, -2.5, 1), ('pk', 2600, 4.5, .8), ('hs', 5200, 5)); d = comp(d, -22, 5, .004, .1)
    d = mix(d * .6, match(sat(d, 3.0, .2), d) * .45)
    s = lp(np.sin(T.phase(n, 1)) + .7 * np.sin(T.phase(n, .5)), 150) * lp(env(lp(x, 900), .01, .09), 20); d = mix(d, match(s, d, -9))
    return end(hall(d, o.get('rt', 1.7), 24, 5000, 120, o.get('wet', -13), o.get('tail', .62), 11), o.get('tail', .62) * .9)

def ch_gnome(T, o):
    """Gnomezilla: a forty-foot terracotta throat."""
    x = T.render(); n = len(x); g = mix(x, match(delay(T.render(-.5, timbre='bm_lewis'), 9), x, -4))
    g = rasp(rasp(g, T, .5, .18, seed=2), T, .22, 0, 3); h = match(hp(T.render(whisper=True), 900), g, -13); g = mix(g, h)
    g = eq(hp(g, 48), ('ls', 170, 5), ('pk', 700, 2, 1), ('pk', 2500, 5, .8), ('hs', 5000, 4)); g = comp(g, -22, 6); g = mix(g * .45, match(sat(g, 5, .35), g) * .6)
    pot = modal(hp(g, 500), [1130, 1790, 2460, 3170, 4350], [.09, .07, .06, .05, .04], [1, .9, .8, .7, .5]); g = mix(g, match(pot, g, -11))
    s = lp(np.sign(np.sin(T.phase(n, .5))), 120, 2) * lp(env(x, .01, .08), 20); g = mix(g, match(s, g, -10))
    return end(hall(g, 1.2, 16, 4200, 110, -14, .5, 21), .45)

def ch_bell(T, o):
    """Big Benjamin: every syllable strikes thirteen tons of bronze."""
    x = T.render(); x = mix(x, match(delay(T.render(.08, timbre='bm_george'), 17), x, -6)); x = eq(hp(x, 50), ('ls', 180, 3), ('pk', 2400, 4.5, .8), ('hs', 5000, 4)); x = comp(x, -21, 5)
    x = mix(x * .65, match(sat(x, 2.6, .1), x) * .4); p = fit(x, len(x) + int(.8 * SR)); f = 164.8        # E3, as the real one
    c = ss.lfilter(np.r_[np.zeros(int(SR / f)), .62], np.r_[1, np.zeros(int(SR / f) - 1), -.80], p)        # feedback comb: talking down a bronze pipe
    b = modal(p, [f * k for k in (.5, 1, 1.19, 1.5, 2, 2.52, 2.98, 4.1, 5.43)], [1.6, 1.4, 1.1, .9, .8, .6, .5, .35, .25], [.7, 1, .9, .7, 1, .8, .7, .7, .6])
    s = np.sin(T.phase(len(x), .5)) * env(x, .01, .1); y = mix(p, match(c, x, -12), match(b, x, -11), match(lp(s, 140), x, -11))
    return end(hall(y, 1.6, 20, 4500, 110, -15, .1, 31), .75)

def ch_moon(T, o):
    """The Moon: four and a half billion years old and it has had enough."""
    x = T.render(); n = len(x); x = mix(x, match(delay(T.render(-.1, timbre='bm_george'), 19), x, -7), match(hp(T.render(whisper=True), 700), x, -14))
    x = rasp(x, T, .30, .16, seed=9) * (1 - .14 * (.5 + .5 * np.sin(T.curve(T.tph, n)))); x = eq(hp(x, 38), ('ls', 200, 5), ('pk', 2300, 5, .8), ('hs', 4500, 4)); x = comp(x, -20, 4)
    x = mix(x * .75, match(sat(x, 2.0, .15), x) * .3); s = np.sin(T.phase(n, .5)) * lp(env(x, .02, .12), 15); x = mix(x, match(s, x, -9))
    return end(hall(x, 2.4, 34, 3000, 90, -11.5, .85, 41), .8)

def ch_sun(T, o):
    """The Sun: insufferable, and it crackles."""
    x = T.render(); n = len(x); t = np.arange(n) / SR
    x = eq(hp(x, 90), ('pk', 1900, 3, .9), ('pk', 3400, 4, 1), ('hs', 6000, 4)); x = comp(x, -22, 5)
    hot = sat(sat(x, 4.5, .45), 3.0, -.2); fizz = hp(np.random.default_rng(6).standard_normal(n), 3500) * env(x, .002, .03) ** 1.3
    y = mix(x * .62, match(hot, x) * .42, match(fizz, x, -19)); w = delay(y, 2.6 + 1.9 * np.sin(2 * np.pi * 1.7 * t) + .25 * np.sin(2 * np.pi * 23 * t))   # heat haze
    y = mix(y, w * .5, match(lp(sat(x, 6), 240), x, -11)); return end(hall(y, .9, 12, 7000, 200, -16, .45, 51), .42)

def ch_heat(T, o):
    """The Heat Death: a whisper, with something an octave under it, and the echo arriving first."""
    w = T.render(whisper=True, en=.8); n = len(w); w = eq(hp(w, 180), ('pk', 2600, 4, .8), ('hs', 5500, 3)); w = comp(w, -24, 5)
    v = T.render(); v = eq(comp(rasp(v, T, .35, .1, seed=4), -20, 4), ('ls', 200, 4)); u = T.render(-12, timbre='bm_lewis'); u = lp(comp(rasp(u, T, .3, .2, 1, seed=8), -20, 4), 700)
    x = mix(w, match(v, w, -6), match(u, w, -3)); wet = hall(x, 2.6, 5, 9000, 250, 0, .95, 61, ice=True) - fit(x, n + int(.95 * SR))
    rv = hall(x[::-1], 1.1, 0, 8000, 300, 0, 0, 71, ice=True)[::-1] * (1 - np.clip(env(x, .002, .05) / env(x).max() * 1.6, 0, 1))      # reversed tail, only audible in the gaps
    return end(mix(x, match(wet, x, -11), match(rv, x, -13)), .9)

CAST = {
    'nan':   dict(fx=ch_nan, v=NANV, size=.965, hz=196, rng=1.3, trem=(5.3, 34), jit=9),
    'ann':   dict(fx=ch_ann, v=ANNV, size=.83, hz=84, rng=1.15, len=1.06, en=.5),
    'gnomezilla': dict(fx=ch_gnome, v={'am_fenrir': .5, 'bm_lewis': .5}, timbre='am_fenrir', size=.76, hz=70, rng=.9, en=.8, jit=30),
    'benjamin':   dict(fx=ch_bell, v='bm_daniel', size=.82, hz=92, rng=1.0, en=.6),
    'moon':       dict(fx=ch_moon, v={'bm_george': .6, 'am_santa': .4}, timbre={'am_santa': .6, 'bm_george': .4}, size=.75, hz=72, rng=.85, trem=(3.6, 45), jit=12),
    'sun':        dict(fx=ch_sun, v='bm_fable', size=.98, hz=132, rng=1.45, en=.3),
    'heatdeath':  dict(fx=ch_heat, v={'bm_lewis': .5, 'bf_isabella': .5}, timbre={'am_onyx': .5, 'bf_isabella': .5}, size=.86, hz=100, rng=.6),
}

# ------------------------------------------------------------------------------------------------ the performances
# Phonemes are Kokoro/misaki British IPA (A=ei I=ai W=au Y=oi Q=ou). Numbers are direction: see Take.
S = {}
def say(id, *segs, **o): S[id] = ([(s, {}) if isinstance(s, str) else s for s in segs], o)
_ = lambda p, **o: (p, o)

# cold open: small, private, then dangerous
say('intro1', _('ˈuː.', gap=.16, st=(3, -2), len=1.2), _('lˈʌvli kˈʌp ɒv tˈiː.', st=(1, 0)), mood='hush', hz=200)
say('intro2', _('ðɪs', st=0, gap=.02), _('ɪz', gap=.10), _('kˈQld.', st=(-1, -4), len=1.25, rng=.6), mood='hush', hz=182)
say('intro3', _('hˈuː.', gap=.34, st=(0, -2), rng=.5, len=1.05), _('dˈɪd.', gap=.34, st=(-1, -3), rng=.5, len=1.1), _('ðˈɪs.', st=(-2, -6), rng=.5, len=1.15), mood='hush', hz=172)
# announcer
say('title', _('mˈaksɪməm', gap=.11, st=(0, 1), len=1.1), _('nˈan!', st=(2, -3), len=1.5, en=.6, on=1.6), tail=.8, wet=-11)
say('stage0', _('stˈAʤ wˌɒn.', gap=.26), _('ðə kˈʌldəsˌak.', st=(1, -3)))
say('stage1', _('stˈAʤ tˈuː.', gap=.26), _('sˈɛntɹəl lˈʌndən.', st=(1, -3)))
say('stage2', _('stˈAʤ θɹˈiː.', gap=.26), _('ði ɪntˈIə ˈɜːθ.', st=(1, -3)))
say('stage3', _('stˈAʤ fˈɔː.', gap=.26), _('ðə sˈQlə sˈɪstəm.', st=(1, -3)))
say('stage4', _('fˈInᵊl stˈAʤ.', gap=.30), _('ˈɛvɹɪθˌɪŋ.', st=(1, -5), len=1.2))
say('b_gnomezilla', _('nˌQmzˈɪlə!', gap=.18, st=(1, -1), len=1.2, en=.4, on=1.6), _('lˈɔːd ɒv ðə lˈɔːn!', st=(1, -4)))
say('b_benjamin', _('bˈɪɡ bˈɛnʤəmɪn!', gap=.16, st=(1, -1), en=.4), _('hiː nˈQz wɒt tˈIm ɪt ˈɪz!', st=(1, -3)), fit=2.3, tail=.5)
say('b_moon', _('ðə mˈuːn!', gap=.20, st=(1, -2), len=1.15, en=.4), _('sˈɪk ɒv jɔː tˈIdz!', st=(1, -4), on=1.8))
say('b_sun', _('ðə sˈʌn!', gap=.15, st=(1, -1), en=.4), _('lˈQkᵊl stˈɑː!', gap=.13, st=(1, -1), on=1.3), _('ɡlˈQbᵊl mˈɛnɪs!', st=(2, -4)), fit=2.35, tail=.45)
say('b_heatdeath', _('ðə hˈiːt dˈɛθ', gap=.05, st=(1, 0), en=.4), _('ɒv ðə jˈuːnɪvˌɜːs!', st=(1, -4), len=1.05), fit=2.2)
say('maxnan', _('mˈaksɪməm', gap=.10, st=(1, 2), en=.5), _('nˈan!', st=(3, -1), len=1.45, en=.8, on=1.6), hz=92, tail=.6)
say('overkill', _('ˈQvəkˌɪl!', st=(3, 2, -4), len=1.25, en=.7), hz=90, tail=.6)
say('inf', _('dˈamɪʤ hɐz ɹˈiːʧt'.replace('ɐ', 'ə'), gap=.12), _('ɪnfˈɪnɪti.', st=(1, -4), len=1.12))
say('nan', _('dˈamɪʤ ɪz', gap=.03), _('nˌQ lˈɒŋɡə', gap=.02), _('ə nˈʌmbə.', st=(1, -4), len=1.1))
say('end3', _('jɔː skˈɔːɹ ɪz nˌɒt ə nˈʌmbə.', gap=.34, st=(0, -1)), _('jˈɔː nˈan', gap=.09, st=(1, 2), len=1.15, on=1.4), _('ˈɪz.', st=(0, -4), len=1.3), len=.96)
say('tr1', _('ðɪs', gap=.04), _('tjˈuːzdA.', st=(1, -5), len=1.15))
say('tr2', _('wˈɒn wˈʊmənz tˈiː', gap=.14, st=(1, 0)), _('wɛnt kˈQld.', st=(0, -4), len=1.15))
say('tr3', _('ðə jˈuːnɪvˌɜːs', gap=.12, st=(1, 0)), _('wɪl pˈA.', st=(0, -5), len=1.2))
# Nan grows
say('grow1', _('ˈuː,', gap=.20, st=(4, 0), len=1.2), _('Iv ɡɒn ˈɔːl bˈɪɡ.', st=(1, -1)))
say('grow2', _('ɪz ðat swˈɪndən?', gap=.28, st=(0, 4)), _('Im stˈandɪŋ', gap=.02), _('ɒn swˈɪndən.', st=(1, -3)))
say('grow3', _('ɪts ə bˈɪt dˈɑːk', st=(1, 0), gap=.02), _('ˌʌp hˈɪə.', st=(0, -3)))
say('grow4', _('ɹˈIt.', gap=.30, st=(1, -5), len=1.1), _('hˌuːz ɪn ʧˈɑːʤ', gap=.02, st=(1, 1)), _('ɒv ðə jˈuːnɪvˌɜːs?', st=(0, 2)))
# bosses, then Nan, unimpressed
say('v_gnomezilla', _('ɡˈɛt.', gap=.12, st=(1, 0)), _('ˈɒf.', gap=.12, st=(1, 0)), _('mˈI.', gap=.12, st=(2, 0)), _('lˈɔːn.', st=(1, -3), len=1.1), fit=2.0)
say('v_benjamin', _('jɔː tˈIm', gap=.08, st=(1, 0)), _('ɪz', gap=.03), _('ˈʌp.', st=(1, -5), len=1.25), fit=1.6)
say('v_moon', _('ˈI pˈʊl ðə stɹˈɪŋz.', gap=.20, st=(1, -2)), _('and ðə sˈiː.', st=(0, -4)), fit=2.1)
say('v_sun', _('dˈuː nˌɒt lˈʊk', gap=.04, st=(1, 1)), _('dəɹˈɛktli', gap=.03, st=(3, 0)), _('at mˈiː.', st=(1, -4)), fit=1.85)
say('v_heatdeath', _('ˈɔːl θˈɪŋz ɡˌQ kˈQld.', gap=.20, st=(0, -2)), _('jɔː tˈiː wɒz fˈɜːst.', st=(0, -3)), fit=2.3)
say('n_gnomezilla', _('Iv ɡɒt ə stɹˈɪmə', gap=.04, st=(1, 1)), _('ˈQldə ðən jˈuː.', st=(1, -3)))
say('n_benjamin', _('jɔː fˈɔː mˈɪnɪts slˈQ,', gap=.14, st=(1, -1)), _('lˈʌv.', st=(-1, -5), rng=.6))
say('n_moon', _('jˌuː wˈɒnt tə', gap=.02, st=1), _('mˈYsʧəɹˌIz.', st=(1, -3)))
say('n_sun', _('Iv ɡɒt fˈaktə fˈɪfti', gap=.12, st=(1, 1)), _('ˌand ə ɡɹˈʌʤ.', st=(0, -3), len=1.2))
say('n_heatdeath', _('sˈQ', gap=.10, st=(0, -1)), _('ɪt wɒz', gap=.02, st=0), _('jˈuː.', st=(1, -6), len=1.2), hz=178)
say('k_gnomezilla', _('and ðˈats', gap=.02, st=1), _('fɔː ðə hˈɛʤ.', st=(1, -4)))
say('k_benjamin', _('bˈɒŋ.', st=(1, -4), len=1.4, rng=.5), hz=178)
say('k_moon', _('ɡˌʊd nˈIt,', gap=.17, st=(2, 0)), _('mˈuːn.', st=(1, -4), len=1.1, on=1.5))
say('k_sun', _('tˈɜːn ðat lˈIt ˈɒf', gap=.06, st=(1, 0)), _('wɛn jʊ lˈiːv.', st=(0, -4)))
say('k_heatdeath', _('nˈW', gap=.10, st=(1, -1)), _('pˌʊt ðə kˈɛtᵊl ˈɒn.', st=(1, -3)))
# barks: she is not shouting, she is projecting
say('ult0', _('tˈiː', gap=.03, st=(5, 6), len=1.35, en=1.0), _('tˈIm!', st=(8, 2), len=1.45, en=1.0), mood='shout', hz=225)
say('ult1', _('wˈɒn lˈʌmp,', gap=.17, st=(1, 1)), _('ˈɔː', gap=.06, st=1), _('tˈuː?', st=(2, 6), len=1.25, en=.7), mood='shout', hz=212)
say('ult2', _('dɹˈɪŋk ˈʌp,', gap=.15, st=(3, 5), en=.6), _('dˈɪəz!', st=(5, -2), len=1.2, en=.6), mood='shout', hz=215)
say('rank5', _('Im nˌɒt ˈaŋɡɹi.', gap=.30, st=(0, -1), rng=.8), _('Im ʤˈʌst', gap=.05, st=0), _('dˌɪsəpˈYntɪd.', st=(1, -4)), hz=184)
say('bark0', _('mˈInd jɔː', gap=.01, st=(4, 4), en=.6), _('mˈanəz!', st=(5, -1), en=.8, len=1.1), mood='shout', hz=212)
say('bark1', _('ˈɛlbQz ˈɒf', gap=.01, st=(3, 4), en=.6), _('ðə tˈAbᵊl!', st=(5, -1), en=.8), mood='shout', hz=212)
say('bark2', _('ˌɪn mˈI dˈA,', gap=.09, st=(3, 5), en=.6), _('wiː dˈId pɹˈɒpəli!', st=(4, -1), en=.7), mood='shout', hz=208, fit=1.75)
say('bark3', _('juːl kˈaʧ jɔː dˈɛθ!', gap=.13, st=(3, 2), en=.6), _('ɒv mˈiː!', st=(3, 1), len=1.15, en=.9), mood='shout', hz=208, fit=1.7)
say('bark4', _('hˈav jʊ', gap=.01, st=(3, 3), en=.5), _('ˈiːtᵊn?', st=(4, 7), en=.9, len=1.15), mood='shout', hz=212)
say('bark5', _('ˈuː,', gap=.17, st=(5, 1), len=1.3, en=.2), _('miː hˈɪp!', st=(3, -1), en=.3, on=1.4), mood='shout', hz=205, rasp=.18)
say('bark6', _('bˈɪŋɡQ!', st=(4, 8, 1), len=1.35, en=.9), mood='shout', hz=220)
say('hurt0', _('ʧˈiːki sˈɒd!', st=(5, 3, -1), en=.7), mood='shout', hz=212)
say('dead', _('Il ʤˈʌst hav ə lˈɪtᵊl', gap=.02, st=(0, 0), rng=.8), _('sˈɪt dˌWn.', st=(0, -5), len=1.2), mood='hush', hz=180, trem=(4.8, 50))
say('end1', _('ˈuː.', gap=.26, st=(3, -2), len=1.3), _('ðats bˈɛtə.', st=(1, -3)), hz=188)
say('end2', _('lˈʌvli and wˈɔːm.', st=(1, -3), len=1.05), mood='hush', hz=184)


# ------------------------------------------------------------------------------------------------ mastering
def lufs(x):
    """ITU-R BS.1770-4 integrated loudness, mono, 44.1 kHz (clips shorter than one block count as one block)."""
    def k(f0, g, q, high):
        K = np.tan(np.pi * f0 / SR)
        if high: a0 = 1 + K / q + K * K; return [1, -2, 1], [1, 2 * (K * K - 1) / a0, (1 - K / q + K * K) / a0]
        Vh = 10 ** (g / 20); Vb = Vh ** .4996667741545416; a0 = 1 + K / q + K * K
        return [(Vh + Vb * K / q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / q + K * K) / a0], [1, 2 * (K * K - 1) / a0, (1 - K / q + K * K) / a0]
    y = ss.lfilter(*k(1681.974450955533, 3.999843853973347, .7071752369554196, False), x); y = ss.lfilter(*k(38.13547087602444, 0, .5003270373238773, True), y)
    n, h = int(.4 * SR), int(.1 * SR); y = fit(y, max(n, len(y))); p = np.array([np.mean(y[i:i + n] ** 2) for i in range(0, len(y) - n + 1, h)]) + 1e-12
    L = lambda q: -.691 + 10 * np.log10(q)
    p = p[L(p) > -70]; p = p[L(p) > L(p.mean()) - 10]; return L(p.mean())

def truepeak(x): return 20 * np.log10(np.abs(ss.resample_poly(x, 4, 1)).max() + 1e-9)

def limit(x, ceil):
    c = db(ceil); a = np.abs(ss.resample_poly(x, 4, 1)); a = np.pad(a, (0, -len(a) % 4)).reshape(-1, 4).max(1)[:len(x)]
    g = np.minimum(1, c / np.maximum(a, 1e-9)); w = int(.002 * SR); g = -ss.windows.boxcar(1)[0] * np.maximum.reduce([np.roll(-g, s) for s in range(-w, w + 1, 4)] + [-g])
    r = np.exp(-1 / (.045 * SR)); o = np.empty_like(g); y = 1.0
    for i, v in enumerate(g): y = v if v < y else 1 + (y - 1) * r if 1 + (y - 1) * r < v else v; o[i] = y
    q = np.hanning(2 * w + 1); return x * np.convolve(np.pad(o, w, 'edge'), q / q.sum(), 'valid')

def trim(x, pre=.004):
    e = np.convolve(np.abs(x), np.ones(66) / 66, 'same'); on = np.flatnonzero(e > e.max() * db(-32))[0]; i = max(0, on - int(pre * SR)); y = x[i:].copy()
    f = int(.003 * SR); y[:f] *= np.linspace(0, 1, f); return y

def master(x, target=-16.0, ceil=-2.6):
    x = trim(hp(x, 30))
    for _i in range(6): x = limit(x * db(target - lufs(x)), ceil)
    return x

def encode(x, path):
    raw = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1',
                    '-id3v2_version', '0', '-fflags', '+bitexact', path], input=raw, check=True)

def decode(path): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 's16le', '-ar', str(SR), '-ac', '1', '-'], capture_output=True, check=True).stdout, '<i2') / 32768

def script():
    src = open(os.path.join(ROOT, 'src/core/lines.js'), encoding='utf-8').read()
    return {i: (w, t.replace("\\'", "'")) for i, w, t in re.findall(r"(\w+):\s*\{ who: '(\w+)', text: '((?:\\'|[^'])*)'", src)}

def perform(eng, id, who):
    segs, o = S[id]; c = dict(CAST[id[2:] if who == 'boss' else who]); c.update(o)
    T = Take(eng, segs, c, int(hashlib.sha1(id.encode()).hexdigest()[:8], 16))
    for ceil in (-2.6, -3.2, -4.0):
        x = master(c['fx'](T, c), c.get('lufs', -16.0), ceil); p = os.path.join(OUT, id + '.mp3'); encode(x, p); y = decode(p)
        if truepeak(y) < -1.6: break
    return T, y


# ------------------------------------------------------------------------------------------------ checking (nobody here has ears)
NUM = {'1': 'one', '2': 'two', '3': 'three', '4': 'four', '50': 'fifty', 'deers': 'dears', 'moisturize': 'moisturise', 'your': 'youre', 'benny': 'benjamin', 'ooh': 'oo', 'oh': 'oo', 'favour': 'favor'}
def words(t):
    t = re.sub(r"[^a-z0-9 ]", '', re.sub(r'[-–]', ' ', t.lower().replace('’', "'"))); return [NUM.get(w, w) for w in t.split()]
def wer(a, b):
    a, b = words(a), words(b); d = list(range(len(b) + 1))
    for i, x in enumerate(a):
        e = d[:]; d[0] = i + 1
        for j, y in enumerate(b): d[j + 1] = min(e[j] + (x != y), e[j + 1] + 1, d[j] + 1)
    return d[-1] / max(1, len(a))

def recogniser(d):
    import sherpa_onnx
    f = {k: next(os.path.join(d, x) for x in sorted(os.listdir(d)) if k in x and 'int8' not in x) for k in ('encoder', 'decoder', 'tokens')}
    r = sherpa_onnx.OfflineRecognizer.from_whisper(num_threads=2, **f)
    def hear(x):
        x = ss.resample_poly(np.concatenate([np.zeros(SR // 3), x, np.zeros(SR // 2)]), 160, 441).astype(np.float32); s = r.create_stream(); s.accept_waveform(16000, x); r.decode_stream(s); return s.result.text.strip()
    return hear


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--models', default=os.path.expanduser('~/.cache/maximum-nan-voices')); ap.add_argument('--only', default=''); ap.add_argument('--threads', type=int, default=2)
    ap.add_argument('--check', action='store_true', help='measure the files on disk instead of rendering'); ap.add_argument('--asr', help='sherpa-onnx whisper folder, for an intelligibility check')
    a = ap.parse_args(); L = script(); os.makedirs(OUT, exist_ok=True); only = [i for i in a.only.split(',') if i]
    miss, extra = set(L) - set(S), set(S) - set(L)
    if miss or extra: sys.exit(f'script and performances disagree: missing {miss}, extra {extra}')
    ids = only or list(L)
    if not a.check:
        eng = Engine(a.models, a.threads)
        for i in ids: T, y = perform(eng, i, L[i][0]); print(f'{i:14s} speech {T.dur:4.2f}s  file {len(y) / SR:4.2f}s', flush=True)
        dur = {i: round(len(decode(os.path.join(OUT, i + '.mp3'))) / SR, 2) for i in L if os.path.exists(os.path.join(OUT, i + '.mp3'))}
        with open(os.path.join(ROOT, 'src/core/voiceDurations.js'), 'w') as f:
            f.write('// Generated by tools/voices.py: length of assets/voice/<id>.mp3 in seconds, tails included.\nexport const VOICE_DUR = ' + json.dumps(dur, separators=(', ', ': ')).replace('"', '') + ';\n')
    hear = recogniser(a.asr) if a.asr else None; ws = []
    for i in ids:
        p = os.path.join(OUT, i + '.mp3'); y = decode(p); e = np.abs(y); lead = np.flatnonzero(e > e.max() * db(-30))[0] / SR * 1000
        h = hear(y) if hear else ''; w = wer(L[i][1], h) if hear else 0; ws.append(w)
        print(f'{i:14s} {len(y) / SR:5.2f}s {os.path.getsize(p) / 1024:5.1f}k  {lufs(y):6.1f} LUFS  {truepeak(y):5.1f} dBTP  onset {lead:4.0f} ms  ' + (f'{"ok " if w == 0 else "%.2f" % w}  {L[i][1]!r} -> {h!r}' if hear else ''), flush=True)
    if hear: print(f'exact {sum(w == 0 for w in ws)}/{len(ws)}, mean WER {np.mean(ws):.3f}')
    print(f'total {sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.endswith(".mp3")) / 1e6:.2f} MB')


if __name__ == '__main__': main()
