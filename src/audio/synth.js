// Pure-JS DSP toolkit. Everything the game plays is computed here into Float32Arrays (no samples, no WebAudio nodes), which means:
// it runs in a Worker (no jank), in Node (tests) and gives bit-identical results live and in the offline trailer render.
// SELF-CONTAINED on purpose: index.js ships makeSynth/makeInstruments/makeSfx to a Worker with Function.toString(), so these factories may only touch their arguments.
export function makeSynth(makeRng) {
  const SR = 48000, TAU = Math.PI * 2, { sin, exp, pow, tanh, min, max, abs, floor, ceil, PI, tan, sqrt } = Math;
  const mtof = (m) => 440 * pow(2, (m - 69) / 12);
  const cents = (c) => pow(2, c / 1200);
  const buf = (sec) => new Float32Array(max(8, ceil(sec * SR)));
  const val = (x, t) => (typeof x === 'function' ? x(t) : x);

  // ---- envelopes: all return t -> gain, all start and end at (near) zero
  const ad = (a, d) => (t) => (t < a ? t / a : exp(-(t - a) / d));
  const adsr = (a, d, s, len, r) => (t) => { const on = t < a ? t / a : s + (1 - s) * exp(-(t - a) / d); return t < len ? on : on * max(0, 1 - (t - len) / r) ** 2; };
  const line = (...p) => (t) => { for (let i = 2; i < p.length; i += 2) if (t < p[i]) { const u = (t - p[i - 2]) / (p[i] - p[i - 2]); return p[i - 1] + (p[i + 1] - p[i - 1]) * max(0, u); } return p[p.length - 1]; };   // t0,v0,t1,v1,...
  const glide = (f0, f1, tau) => (t) => f1 + (f0 - f1) * exp(-t / tau);
  const sweep = (f0, f1, d) => { const k = Math.log(f1 / f0); return (t) => f0 * exp(k * min(1, t / d)); };

  // ---- filter: zero-delay state variable
  class SVF {
    constructor(fc = 1000, q = 0.7) { this.a = 0; this.b = 0; this.set(fc, q); }
    set(fc, q = 0.7) { const g = tan(PI * min(max(fc, 10), SR * 0.45) / SR); this.k = 1 / q; this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2; return this; }
    run(x, m) { const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; return m === 0 ? v2 : m === 1 ? v1 * this.k : m === 2 ? x - this.k * v1 - v2 : x - this.k * v1; }
  }
  const MODE = { lp: 0, bp: 1, hp: 2, notch: 3 };
  /** in-place filter; fc and q may be functions of time */
  function filt(b, type, fc, q = 0.7, poles = 1) {
    const m = MODE[type], dyn = typeof fc === 'function';
    for (let p = 0; p < poles; p++) { const f = new SVF(val(fc, 0), q); for (let i = 0; i < b.length; i += 24) { if (dyn) f.set(fc(i / SR), q); const e = min(b.length, i + 24); for (let j = i; j < e; j++) b[j] = f.run(b[j], m); } }
    return b;
  }
  /** peaking boost/cut: adds g * bandpass */
  function peak(b, fc, q, g) { const f = new SVF(fc, q); for (let i = 0; i < b.length; i++) b[i] += g * f.run(b[i], 1); return b; }
  /** parallel resonators [[freq, bandwidth, gain], ...]; freq may be a function */
  function formant(b, list, dry = 0) {
    const o = new Float32Array(b.length);
    for (const [fc, bw, g] of list) { const dyn = typeof fc === 'function'; let c = val(fc, 0); const f = new SVF(c, c / bw); for (let i = 0; i < b.length; i += 32) { if (dyn) { c = fc(i / SR); f.set(c, c / bw); } const e = min(b.length, i + 32); for (let j = i; j < e; j++) o[j] += g * f.run(b[j], 1); } }
    if (dry) for (let i = 0; i < b.length; i++) o[i] += b[i] * dry; return o;
  }

  // ---- generators: all ADD into b. o = {at: start sec, d: length sec, ph, pw}
  const blep = (t, dt) => { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; };
  function osc(b, w, f, amp = 1, o = {}) {
    const st = floor((o.at || 0) * SR), en = o.d ? min(b.length, st + ceil(o.d * SR)) : b.length, dynF = typeof f === 'function', dynA = typeof amp === 'function', pw = o.pw ?? 0.5, K = 16;
    let ph = o.ph || 0, inc = val(f, 0) / SR, a = val(amp, 0), da = 0;
    for (let i = st; i < en; i += K) {
      const e = min(en, i + K), t = (i - st) / SR; if (dynF) inc = min(0.49, max(0, f(t) / SR)); if (dynA) da = (amp(t + K / SR) - a) / K;
      if (w === 'sin') for (let j = i; j < e; j++) { b[j] += sin(ph * TAU) * a; a += da; ph += inc; if (ph >= 1) ph -= 1; }
      else if (w === 'saw') for (let j = i; j < e; j++) { b[j] += (2 * ph - 1 - blep(ph, inc)) * a; a += da; ph += inc; if (ph >= 1) ph -= 1; }
      else if (w === 'sq') for (let j = i; j < e; j++) { let q = ph - pw; if (q < 0) q += 1; b[j] += ((ph < pw ? 1 : -1) + blep(ph, inc) - blep(q, inc) - (2 * pw - 1)) * a; a += da; ph += inc; if (ph >= 1) ph -= 1; }
      else for (let j = i; j < e; j++) { b[j] += (1 - 4 * abs(ph - 0.5)) * a; a += da; ph += inc; if (ph >= 1) ph -= 1; }   // tri
    }
    return b;
  }
  function noise(b, r, amp = 1, o = {}) {
    const st = floor((o.at || 0) * SR), en = o.d ? min(b.length, st + ceil(o.d * SR)) : b.length, dynA = typeof amp === 'function'; let a = val(amp, 0), da = 0;
    for (let i = st; i < en; i += 16) { const e = min(en, i + 16); if (dynA) da = (amp((i - st + 16) / SR) - a) / 16; for (let j = i; j < e; j++) { b[j] += (r() * 2 - 1) * a; a += da; } } return b;
  }
  /** filtered noise burst */
  function nz(b, r, { at = 0, d = 0.2, a = 0.001, dec = 0.05, amp = 1, type = 'bp', f = 2000, q = 0.8, poles = 1, env }) { const n = noise(buf(d), r, env || ad(a, dec)); filt(n, type, f, q, poles); fade(n, 0, 0.004); return mix(b, n, at, amp); }
  /** sum of decaying sine modes: list of [freq, amp, decay] */
  function modal(b, f0, list, { at = 0, amp = 1, a = 0.0006 } = {}) {
    const st = floor(at * SR);
    for (const [ratio, g, dec] of list) { const w = TAU * f0 * ratio / SR; if (w > 2.9) continue; const n = min(b.length - st, ceil(dec * 7 * SR)), k = exp(-1 / (dec * SR)), c = 2 * Math.cos(w); let y1 = -sin(w), y2 = -sin(2 * w), e = g * amp; const at2 = a * SR; for (let i = 0; i < n; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; b[st + i] += y * e * (i < at2 ? i / at2 : 1); e *= k; } }
    return b;
  }
  /** Karplus-Strong string. damp 0..0.5 (0.5 = dullest), pick = pluck position */
  function pluck(b, r, f, { at = 0, t60 = 1, damp = 0.3, pick = 0.13, amp = 1, exc = 0.5, lp = 9000 } = {}) {
    const P = SR / f, L = P - damp; let N = floor(L), fr = L - N; if (fr < 0.15) { N--; fr += 1; } const ap = (1 - fr) / (1 + fr), ln = new Float32Array(N), g = pow(10, (-3 * P) / SR / t60), st = floor(at * SR);
    let m = 0; for (let i = 0; i < N; i++) { const u = i / N; ln[i] = exc * (r() * 2 - 1) + (1 - exc) * (u < pick ? u / pick : 1 - (u - pick) / (1 - pick)) * 1.4; m += ln[i]; } m /= N; for (let i = 0; i < N; i++) ln[i] -= m;
    const c = 1 - exp((-TAU * lp) / SR); let s = 0; for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) { s += (ln[i] - s) * c; if (k) ln[i] = s; }
    const tmp = ln.slice(), off = max(1, floor(N * pick)); for (let i = 0; i < N; i++) ln[i] = tmp[i] - 0.8 * tmp[(i + N - off) % N];
    let p = 0, x1 = 0, y1 = 0, z1 = 0; for (let i = st; i < b.length; i++) { const x = ln[p], y = g * ((1 - damp) * x + damp * x1); x1 = x; const z = ap * y + y1 - ap * z1; y1 = y; z1 = z; ln[p] = z; b[i] += x * amp; if (++p >= N) p = 0; }
    return b;
  }

  // ---- processing
  const mix = (b, s, at = 0, g = 1) => { const o = floor(at * SR), n = min(s.length, b.length - o); for (let i = max(0, -o); i < n; i++) b[o + i] += s[i] * g; return b; };
  const gain = (b, g) => { if (typeof g === 'function') { let a = g(0); for (let i = 0; i < b.length; i += 16) { const a2 = g((i + 16) / SR), d = (a2 - a) / 16, e = min(b.length, i + 16); for (let j = i; j < e; j++) { b[j] *= a; a += d; } } } else for (let i = 0; i < b.length; i++) b[i] *= g; return b; };
  const drive = (b, g, bias = 0) => { const k = tanh(bias); for (let i = 0; i < b.length; i++) b[i] = tanh(b[i] * g + bias) - k; return b; };
  const fold = (b, g) => { for (let i = 0; i < b.length; i++) b[i] = sin(b[i] * g); return b; };
  const crush = (b, bits, hold) => { const q = pow(2, bits - 1); let h = 0; for (let i = 0; i < b.length; i++) { if (i % hold === 0) h = Math.round(b[i] * q) / q; b[i] = h; } return b; };
  const fade = (b, i0, o0) => { const a = floor(i0 * SR), z = min(b.length, floor(o0 * SR)); for (let i = 0; i < a && i < b.length; i++) b[i] *= i / a; for (let i = 0; i < z; i++) b[b.length - 1 - i] *= i / z; return b; };
  const rev = (b) => b.reverse();
  const peakOf = (chs) => { let p = 0; for (const c of chs) for (let i = 0; i < c.length; i++) { const a = abs(c[i]); if (a > p) p = a; } return p; };
  const norm = (b, p = 1) => { const k = peakOf([b]); return k > 0 ? gain(b, p / k) : b; };
  /** resample by a rate function (tape stop, doppler) */
  const warp = (b, rate, sec) => { const o = buf(sec); let p = 0; for (let i = 0; i < o.length; i++) { const k = floor(p); if (k + 1 >= b.length) break; o[i] = b[k] + (b[k + 1] - b[k]) * (p - k); p += rate(i / SR); } return o; };
  /** mono -> stereo with two slow modulated taps (ensemble width, mono-compatible) */
  function wide(b, amt = 0.5, ms = 12, hz = 0.6) {
    const L = new Float32Array(b.length), R = new Float32Array(b.length), D = (ms * SR) / 1000;
    for (let i = 0; i < b.length; i++) { const l = sin((TAU * hz * i) / SR), a = i - D * (1 + 0.25 * l), c = i - D * 1.37 * (1 - 0.25 * l), ia = floor(a), ic = floor(c); const x = ia >= 0 ? b[ia] + (b[ia + 1] - b[ia]) * (a - ia) : 0, y = ic >= 0 ? b[ic] + (b[ic + 1] - b[ic]) * (c - ic) : 0; L[i] = b[i] + amt * x; R[i] = b[i] + amt * y; }
    return [L, R];
  }
  const pan = (L, R, s, at, g, p) => { mix(L, s, at, g * Math.cos(((p + 1) * PI) / 4) * 1.414); mix(R, s, at, g * sin(((p + 1) * PI) / 4) * 1.414); };
  /** cheap baked-in room so dry hits have size */
  function room(b, r, { t = 0.18, amt = 0.25, lp = 5000, n = 14 } = {}) { const w = new Float32Array(b.length); for (let k = 0; k < n; k++) { const at = 0.004 + t * r() ** 1.5, g = (r() < 0.5 ? -1 : 1) * exp((-3.5 * at) / t) * amt; mix(w, b, at, g); } filt(w, 'lp', lp, 0.6); return mix(b, w); }
  /** finish: remove DC, trim the silent tail, de-click the ends, set the peak */
  function fin(chs, pk = 0.9, fo = 0.012, fi = 0.0004) {
    for (const c of chs) { const k = exp((-TAU * 18) / SR); let x1 = 0, y = 0; for (let i = 0; i < c.length; i++) { const x = c[i]; y = k * (y + x - x1); x1 = x; c[i] = y; } }
    const p = peakOf(chs) || 1; let n = 0; for (const c of chs) { let i = c.length - 1; while (i > 0 && abs(c[i]) < p * 0.0006) i--; n = max(n, i + 1); } n = min(chs[0].length, n + 200);
    chs = chs.map((c) => gain(fade(n < c.length ? c.slice(0, n) : c, fi, fo), pk / p)); return chs;
  }
  /** make a buffer loop seamlessly by cross-fading its tail into its head */
  function loopable(b, x = 0.25) { const n = floor(x * SR), m = b.length - n, o = b.slice(0, m); for (let i = 0; i < n; i++) { const u = i / n; o[i] = b[i] * sqrt(u) + b[m + i] * sqrt(1 - u); } return o; }
  /** stereo reverb impulse: early reflections + frequency-dependent exponential tail */
  function impulse(sec, { pre = 0.012, bright = 6500, dark = 1400, seed = 5, early = 0.5 } = {}) {
    return [0, 1].map((ch) => { const r = makeRng(seed + ch * 97), b = buf(sec + pre), n = noise(new Float32Array(b.length), r, 1); const f = new SVF(bright, 0.6), st = floor(pre * SR);
      for (let i = 0; i < b.length - st; i++) { const t = i / SR; if (i % 64 === 0) f.set(dark + (bright - dark) * exp((-3.2 * t) / sec), 0.6); b[st + i] = f.run(n[i], 0) * exp((-6.9 * t) / sec) * min(1, t / 0.02 + 0.15); }
      for (let k = 0; k < 9; k++) b[floor((pre * 0.4 + 0.055 * r()) * SR)] += early * (r() < 0.5 ? -1 : 1) * (1 - k / 12); filt(b, 'hp', 140, 0.7); let e = 0; for (const x of b) e += x * x; return gain(fade(b, 0, 0.05), 1 / sqrt(e)); });
  }
  /** K-weighted loudness (BS.1770 filters) of the loudest 100 ms, in dB */
  function loud(chs) {
    const N = floor(SR * 0.05), n = chs[0].length, e = new Float64Array(ceil(n / N) + 1);
    for (const c of chs) { let a1 = 0, a2 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const v = c[i] + 1.69065929318241 * a1 - 0.73248077421585 * a2, y = 1.53512485958697 * v - 2.69169618940638 * a1 + 1.19839281085285 * a2; a2 = a1; a1 = v; const u = y + 1.99004745483398 * b1 - 0.99007225036621 * b2, z = u - 2 * b1 + b2; b2 = b1; b1 = u; e[floor(i / N)] += z * z; } }
    let m = 0; for (let i = 0; i < e.length - 1; i++) m = max(m, e[i] + e[i + 1]); return -0.691 + 10 * Math.log10((m * (chs.length === 1 ? 2 : 1)) / (2 * N) + 1e-12);
  }
  /** set loudness to ref dB (never letting peaks run away) */
  const level = (chs, ref = -14, cap = 2.2) => { const g = min(pow(10, (ref - loud(chs)) / 20), cap / (peakOf(chs) || 1)); for (const c of chs) gain(c, g); return chs; };
  /** 48k -> 24k for dark sounds (half the memory) */
  const HB = Array.from({ length: 31 }, (_, i) => { const x = i - 15; return (x ? sin((PI * x) / 2) / (PI * x) : 0.5) * (0.42 + 0.5 * Math.cos((PI * x) / 15.5) + 0.08 * Math.cos((2 * PI * x) / 15.5)); });
  const half = (chs) => chs.map((c) => { const o = new Float32Array(ceil(c.length / 2)); for (let i = 0; i < o.length; i++) { let s = 0; for (let k = 0; k < 31; k++) { const j = 2 * i + k - 15; if (j >= 0 && j < c.length) s += c[j] * HB[k]; } o[i] = s; } return o; });
  return { loud, level, half, SR, TAU, mtof, cents, buf, val, ad, adsr, line, glide, sweep, SVF, filt, peak, formant, osc, noise, nz, modal, pluck, mix, gain, drive, fold, crush, fade, rev, norm, peakOf, warp, wide, pan, room, fin, loopable, impulse, makeRng };
}
