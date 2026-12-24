// UI toolkit: palette, sprite cache (everything pretty is pre-rendered once per scale), comic lettering, number atlases, panel shapes.
// All coordinates are "virtual units": the canvas is always 1080 units tall.
import { clamp, lerp, TAU } from '../core/rng.js';

export const INK = '#140a1e', PINK = '#ff2e88', AMBER = '#ffb52e', CYAN = '#2ee6ff', YEL = '#ffe600', CREAM = '#fff6e0', PLUM = '#3b1257', RED = '#ff3b3b', LIME = '#8dff57';
export const FB = 'Bangers', FL = '"Luckiest Guy"', FW = '"Bowlby One"';

// ---------- easing ----------
export const E = {
  out: (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3),
  in: (t) => Math.pow(clamp(t, 0, 1), 3),
  expo: (t) => (t >= 1 ? 1 : t <= 0 ? 0 : 1 - Math.pow(2, -10 * t)),
  inOut: (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); },
  back: (t, k = 1.70158) => { t = clamp(t, 0, 1); return 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2); },
  elastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -9 * t) * Math.sin(((t * 9 - 0.75) * TAU) / 3) + 1),
  slam: (t, from = 2.6) => { t = clamp(t, 0, 1); return t < 0.55 ? lerp(from, 0.92, Math.pow(t / 0.55, 2)) : lerp(0.92, 1, E.back((t - 0.55) / 0.45, 3)); },   // big -> smack -> settle
};
export const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
export const wob = (t, s = 0) => Math.sin(t * 2.1 + s * 1.7) * 0.6 + Math.sin(t * 3.7 + s * 4.1) * 0.4;    // smooth cheap noise, -1..1
export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const num0 = (v) => (Number.isFinite(v) ? v : 0);

// ---------- sprite cache ----------
export const K = { s: 1, frame: 0, px: 0 };
const cache = new Map(), LIMIT = 90e6;
export const mkCanvas = (w, h) => { const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.ceil(w)); cv.height = Math.max(1, Math.ceil(h)); return cv; };
export function clearCache() { for (const e of cache.values()) e.cv.width = 0; cache.clear(); atlases.clear(); wraps.clear(); caps.clear(); K.px = 0; }
export function beginFrame(s) { if (Math.abs(s - K.s) > 1e-6) { clearCache(); K.s = s; } K.frame++; if (K.px > LIMIT) { for (const [k, e] of cache) if (K.frame - e.f > 90) { K.px -= e.cv.width * e.cv.height; e.cv.width = 0; cache.delete(k); } } }
/** Cached offscreen drawing. `fn(x)` draws in a w*h box (virtual units) with `pad` bleed. q = extra resolution when it will be drawn enlarged. */
export function spr(key, w, h, pad, fn, q = 1) {
  let e = cache.get(key); if (e) { e.f = K.frame; return e; }
  const R = K.s * q, cv = mkCanvas((w + pad * 2) * R, (h + pad * 2) * R), x = cv.getContext('2d'); x.lineJoin = x.lineCap = 'round';
  x.setTransform(R, 0, 0, R, pad * R, pad * R); fn(x, R); e = { cv, w, h, pad, W: w + pad * 2, H: h + pad * 2, f: K.frame }; K.px += cv.width * cv.height; cache.set(key, e); return e;
}
export function blit(c, e, x, y, sx = 1, rot = 0, al = 1, ax = 0.5, ay = 0.5, sy = sx) {
  if (al <= 0.003 || !sx || !sy) return; const ga = c.globalAlpha; if (al < 1) c.globalAlpha = ga * al;
  if (rot === 0 && sx === 1 && sy === 1) c.drawImage(e.cv, x - ax * e.w - e.pad, y - ay * e.h - e.pad, e.W, e.H);
  else { c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(sx, sy); c.drawImage(e.cv, -ax * e.w - e.pad, -ay * e.h - e.pad, e.W, e.H); c.restore(); }
  if (al < 1) c.globalAlpha = ga;
}

// ---------- shapes ----------
const paths = new Map();
export const P = (d) => { let p = paths.get(d); if (!p) paths.set(d, (p = new Path2D(d))); return p; };
export function para(c, x, y, w, h, lean = 0) { const k = lean / 2; c.beginPath(); c.moveTo(x + k, y); c.lineTo(x + w + k, y); c.lineTo(x + w - k, y + h); c.lineTo(x - k, y + h); c.closePath(); }
export function poly(c, pts) { c.beginPath(); for (let i = 0; i < pts.length; i += 2) i ? c.lineTo(pts[i], pts[i + 1]) : c.moveTo(pts[0], pts[1]); c.closePath(); }
export function rr(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
export function star(c, x, y, r1, r2, n, rot = 0, jit = 0) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU, r = (i % 2 ? r2 : r1) * (1 - jit * hash(i * 3.3 + n)); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); }
export function rays(c, x, y, r, n, rot = 0, duty = 0.5) { c.beginPath(); for (let i = 0; i < n; i++) { const a = rot + (i / n) * TAU, b = a + (TAU / n) * duty; c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); c.closePath(); } }
/** Halftone: dots whose radius ramps r0 -> r1 along angle `ang` across the box. For use inside sprites only. */
export function dots(c, x, y, w, h, col, gap, r0, r1, ang = Math.PI / 2) {
  c.fillStyle = col; c.beginPath(); const ca = Math.cos(ang), sa = Math.sin(ang), L = Math.abs(ca) * w + Math.abs(sa) * h, cx = x + w / 2, cy = y + h / 2; let row = 0;
  for (let j = y; j <= y + h + gap; j += gap * 0.5, row++) for (let i = x + (row % 2) * gap * 0.5; i <= x + w + gap; i += gap) { const u = clamp(((i - cx) * ca + (j - cy) * sa) / L + 0.5, 0, 1), r = lerp(r0, r1, u) * gap; if (r > 0.02 * gap) { c.moveTo(i + r, j); c.arc(i, j, r, 0, TAU); } }
  c.fill();
}
export function inked(c, fill, lw = 6, ink = INK) { if (fill) { c.fillStyle = fill; c.fill(); } if (lw) { c.lineWidth = lw; c.strokeStyle = ink; c.stroke(); } }
export const vgrad = (c, y0, y1, ...st) => { const g = c.createLinearGradient(0, y0, 0, y1); st.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (st.length - 1), s))); return g; };
/** Tea-tin label panel sprite: skewed slab with drop slab, ink outline, halftone edge, optional inner pinstripe. */
export function panel(key, w, h, o = {}) {
  const { fill = CREAM, lean = 24, drop = 12, dropCol = INK, lw = 7, half = null, pin = null, half2 = null, gap = 16 } = o;
  return spr('pn|' + key + '|' + w + '|' + h, w, h, Math.abs(lean) / 2 + drop + lw + 4, (c) => {
    if (drop) { para(c, drop * 0.8, drop, w, h, lean); inked(c, dropCol, lw, INK); }
    para(c, 0, 0, w, h, lean); c.fillStyle = Array.isArray(fill) ? vgrad(c, 0, h, ...fill) : fill; c.fill();
    c.save(); para(c, 0, 0, w, h, lean); c.clip(); if (half) dots(c, -lean, h * 0.35, w + lean * 2, h * 0.65, half, gap, 0, 0.62); if (half2) dots(c, w * 0.45, -10, w * 0.6, h + 20, half2, gap, 0, 0.6, 0); c.restore();
    if (pin) { para(c, 11, 11, w - 22, h - 22, lean * ((h - 22) / h)); inked(c, null, 3, pin); }
    para(c, 0, 0, w, h, lean); inked(c, null, lw);
  });
}

// ---------- lettering ----------
/* style: {id, f font, fill: colour | [stops], sw outline (rel. to size), ol: second outline colour, ow, ext extrusion depth, ec extrusion colour, dx, skew, half: halftone colour, shine} */
export const sty = (id, o) => ({ id, f: FB, fill: '#fff', sw: 0.085, ol: null, ow: 0.05, ext: 0.08, ec: null, dx: 0.6, skew: 0, half: null, shine: 0, ls: 0, ...o });
const mc = mkCanvas(4, 4).getContext('2d'), caps = new Map(), wraps = new Map(), atlases = new Map();
export const capH = (f) => { let v = caps.get(f); if (!v) { mc.font = '200px ' + f; v = mc.measureText('H').actualBoundingBoxAscent / 200 || 0.72; caps.set(f, v); } return v; };
export function measure(str, f, size) { mc.font = '200px ' + f; return (mc.measureText(str).width * size) / 200; }
export function wrap(str, f, size, maxW) {
  const k = f + size + '|' + maxW + '|' + str; let r = wraps.get(k); if (r) return r; r = []; let line = '';
  for (const w of str.split(' ')) { const t = line ? line + ' ' + w : w; if (line && measure(t, f, size) > maxW) { r.push(line); line = w; } else line = t; } if (line) r.push(line); if (wraps.size > 400) wraps.clear(); wraps.set(k, r); return r;
}
/** Largest size (<= size) at which str wraps into at most `n` lines of maxW */
export function fitLines(str, f, size, maxW, n) { for (let s = size; s > 10; s = Math.floor(s * 0.93)) { const l = wrap(str, f, s, maxW); if (l.length <= n && l.every((q) => measure(q, f, s) <= maxW)) return { size: s, lines: l }; } return { size: 10, lines: wrap(str, f, 10, maxW) }; }

function letter(x, str, st, size, w, cap, layer = 3) {   // draws str with baseline at y=cap, x=0
  const { sw, ol, ow, ext, ec, dx, skew } = st; x.lineJoin = 'round'; x.miterLimit = 2; x.font = `${size}px ${st.f}`; x.textBaseline = 'alphabetic'; if (st.ls && 'letterSpacing' in x) x.letterSpacing = st.ls * size + 'px';
  const put = (m, ox, oy) => (m ? x.strokeText(str, ox, cap + oy) : x.fillText(str, ox, cap + oy)); x.save(); x.transform(1, 0, -skew, 1, (skew * cap) / 2, 0);
  if (layer & 1 && sw > 0) {
    const o = (sw + (ol ? ow : 0)) * size, n = Math.max(1, Math.ceil(ext * size * K.s * 0.35)), D = ext * size;
    x.strokeStyle = x.fillStyle = INK; x.lineWidth = o * 2; for (let i = n; i >= 0; i--) put(1, (D * dx * i) / n, (D * i) / n);
    if (ec) { x.strokeStyle = x.fillStyle = ec; x.lineWidth = Math.max(0.5, (ol ? ow : sw * 0.35) * size * 2); for (let i = n; i >= 1; i--) put(1, (D * dx * i) / n, (D * i) / n); if (!ol) { x.strokeStyle = INK; x.lineWidth = sw * size * 2; put(1, 0, 0); } }
    if (ol) { if (ec) { x.strokeStyle = INK; x.lineWidth = o * 2; put(1, 0, 0); } x.strokeStyle = ol; x.lineWidth = (sw * 0.45 + ow) * size * 2; put(1, 0, 0); x.strokeStyle = INK; x.lineWidth = sw * 0.45 * size * 2; put(1, 0, 0); }
  }
  if (layer & 2) {
    x.fillStyle = Array.isArray(st.fill) ? vgrad(x, 0, cap, ...st.fill) : st.fill; put(0, 0, 0);
    if (st.half || st.shine) {   // decorate only the letter faces
      const R = K.s * (x.getTransform().a / K.s || 1), t = mkCanvas((w + size) * R, (cap + size) * R), y = t.getContext('2d'); y.setTransform(R, 0, 0, R, (size / 2) * R, (size / 2) * R); y.font = x.font; if (x.letterSpacing) y.letterSpacing = x.letterSpacing;
      if (st.half) dots(y, -size / 3, cap * 0.25, w + size * 0.66, cap * 0.85, st.half, size * 0.13, 0, 0.62);
      if (st.shine) { y.fillStyle = `rgba(255,255,255,${st.shine})`; y.beginPath(); y.moveTo(-size / 2, 0); y.lineTo(w + size / 2, 0); y.lineTo(w + size / 2, cap * 0.3); y.lineTo(-size / 2, cap * 0.44); y.fill(); }
      y.globalCompositeOperation = 'destination-in'; y.fillStyle = '#000'; y.fillText(str, 0, cap); x.drawImage(t, -size / 2, -size / 2, w + size, cap + size); t.width = 0;
    }
  }
  x.restore();
}
export function textSpr(str, st, size, q = 1) {
  size = Math.round(size); const k = 't|' + st.id + '|' + size + '|' + q + '|' + str; const hit = cache.get(k); if (hit) { hit.f = K.frame; return hit; }
  const w = measure(str, st.f, size) + st.ls * size * Math.max(0, str.length - 1), cap = capH(st.f) * size, pad = size * (st.sw + (st.ol ? st.ow : 0) + st.ext + 0.2 + Math.abs(st.skew) * 0.4) + 4;
  return spr(k, w, cap, pad, (x) => letter(x, str, st, size, w, cap), q);
}
/** Draw stylised text. (x,y) = anchor at vertical middle of the caps. al: 0 left, .5 centre, 1 right. max = shrink to this width. Returns drawn width. */
export function T(c, str, x, y, st, size, al = 0.5, { max = 0, sc = 1, rot = 0, a = 1, sy = 1, q = 1 } = {}) {
  if (!str) return 0; const e = textSpr(str, st, size, q); const k = max && e.w > max ? max / e.w : 1; blit(c, e, x, y, sc * k, rot, a, al, 0.5, sc * k * sy); return e.w * k * sc;
}
/** Centre-stacked multi-line text, wrapped + shrunk to fit. Returns total height. */
export function TB(c, str, x, y, st, size, maxW, lines = 2, al = 0.5, o = {}) { const f = fitLines(str, st.f, size, maxW, lines), lh = f.size * (o.lh || 1.02), h = lh * (f.lines.length - 1); f.lines.forEach((l, i) => T(c, l, x, y - (o.top ? 0 : h / 2) + i * lh, st, f.size, al, o)); return h + capH(st.f) * f.size; }

// ---------- number atlases: strings that change every frame ----------
const CHARS = "0123456789.,:/+-x%!?'\u00b0\u221e ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export function atlas(st, size) {
  const k = st.id + '|' + size; let a = atlases.get(k); if (a) return a;
  const cap = capH(st.f) * size, pad = Math.ceil(size * (st.sw + (st.ol ? st.ow : 0) + st.ext + 0.12 + Math.abs(st.skew) * 0.4) + 2), R = K.s, H = Math.ceil((cap + pad * 2) * R), m = new Map(), LW = 2048; let X = 0, Y = 0;
  for (const ch of st.digits ? '0123456789.,:/+-x%\u221e ' : CHARS) { const lc = ch >= 'a' && ch <= 'z', w = ch === '\u221e' ? size * 1.0 : lc ? measure(ch, FW, size * 0.86) : measure(ch, st.f, size), pw = Math.ceil((w + pad * 2) * R) + 1; if (X + pw > LW) { X = 0; Y += H + 1; } m.set(ch, { x: X, y: Y, pw, w }); X += pw; }
  const mk = (layer) => { const cv = mkCanvas(LW, Y + H), x = cv.getContext('2d'); for (const [ch, g] of m) { x.setTransform(R, 0, 0, R, g.x + pad * R, g.y + pad * R); if (ch === '\u221e') infinity(x, st, size, cap, layer); else if (ch >= 'a' && ch <= 'z') { const s2 = size * 0.86, c2 = capH(FW) * s2; x.translate(0, cap - c2); letter(x, ch, { ...st, f: FW, half: null, shine: 0, fill: st.fill }, s2, g.w, c2, layer); } else if (ch !== ' ') letter(x, ch, { ...st, half: null }, size, g.w, cap, layer); } return cv; };
  a = { m, H, R, pad, cap, size, back: mk(1), front: mk(2), track: st.track ?? st.sw * 0.35, full() { if (!this._f) { const f = (this._f = mkCanvas(LW, Y + H)), x = f.getContext('2d'); x.drawImage(this.back, 0, 0); x.drawImage(this.front, 0, 0); } return this._f; } }; atlases.set(k, a); return a;
}
function infinity(x, st, size, cap, layer) { x.save(); x.lineJoin = x.lineCap = 'round'; const s = size, p = new Path2D(); p.moveTo(s * 0.5, cap / 2); p.bezierCurveTo(s * 0.72, -cap * 0.1, s * 1.0, cap * 0.05, s * 0.94, cap / 2); p.bezierCurveTo(s * 1.0, cap * 0.95, s * 0.72, cap * 1.1, s * 0.5, cap / 2); p.bezierCurveTo(s * 0.28, -cap * 0.1, 0, cap * 0.05, s * 0.06, cap / 2); p.bezierCurveTo(0, cap * 0.95, s * 0.28, cap * 1.1, s * 0.5, cap / 2);
  if (layer & 1) { x.strokeStyle = INK; x.lineWidth = s * (0.17 + st.sw * 2); for (let i = 4; i >= 0; i--) { x.save(); x.translate((st.ext * s * st.dx * i) / 4, (st.ext * s * i) / 4); x.stroke(p); x.restore(); } } if (layer & 2) { x.strokeStyle = Array.isArray(st.fill) ? vgrad(x, 0, cap, ...st.fill) : st.fill; x.lineWidth = s * 0.17; x.stroke(p); } x.restore(); }
export function numW(str, at) { let w = 0; for (let i = 0; i < str.length; i++) w += (at.m.get(str[i])?.w ?? 0) + at.track * at.size; return w - at.track * at.size; }
export function N(c, str, x, y, st, size, al = 0.5, { max = 0, sc = 1, rot = 0, a = 1 } = {}) {
  const at = atlas(st, size), w = numW(str, at), k = sc * (max && w * sc > max ? max / (w * sc) : 1), ga = c.globalAlpha; if (a <= 0) return 0; c.save(); c.globalAlpha = ga * a; c.translate(x, y); if (rot) c.rotate(rot); if (k !== 1) c.scale(k, k);
  for (let pass = 0; pass < 2; pass++) { const cv = pass ? at.front : at.back; let X = -al * w; for (let i = 0; i < str.length; i++) { const g = at.m.get(str[i]); if (!g) continue; if (str[i] !== ' ') c.drawImage(cv, g.x, g.y, g.pw, at.H, X - at.pad, -at.cap / 2 - at.pad, g.pw / at.R, at.H / at.R); X += g.w + at.track * at.size; } } c.restore(); return w * k;
}

// ---------- shared lettering styles ----------
export const ST = {
  shout: sty('shout', { fill: ['#fffbe0', [0.45, '#ffe600'], [1, '#ff9a1f']], sw: 0.1, ext: 0.12, ec: PINK, half: 'rgba(255,46,136,.55)' }),
  pink: sty('pink', { fill: ['#ff9ac6', [0.5, PINK], [1, '#d4106a']], sw: 0.1, ext: 0.11, ec: '#7a0f5c', shine: 0.25 }),
  white: sty('white', { fill: '#fff', sw: 0.1, ext: 0.08 }),
  cream: sty('cream', { fill: CREAM, sw: 0.09, ext: 0.07 }),
  yel: sty('yel', { fill: YEL, sw: 0.1, ext: 0.08 }),
  cyan: sty('cyan', { fill: CYAN, sw: 0.1, ext: 0.08 }),
  lab: sty('lab', { f: FL, fill: CREAM, sw: 0.11, ext: 0.06 }),
  labY: sty('labY', { f: FL, fill: YEL, sw: 0.11, ext: 0.06 }),
  labP: sty('labP', { f: FL, fill: '#ff7ab8', sw: 0.11, ext: 0.06 }),
  labInk: sty('labInk', { f: FL, fill: INK, sw: 0, ext: 0 }),
  labCr: sty('labCr', { f: FL, fill: CREAM, sw: 0, ext: 0 }),
  labPk: sty('labPk', { f: FL, fill: PINK, sw: 0, ext: 0 }),
  ink: sty('ink', { fill: INK, sw: 0, ext: 0 }),
  crm: sty('crm', { fill: CREAM, sw: 0, ext: 0 }),
  heavy: sty('heavy', { f: FW, fill: [CREAM, [0.55, '#fff'], [1, '#ffd98a']], sw: 0.08, ext: 0.1, ec: PINK, skew: 0.12 }),
  heavyInk: sty('heavyInk', { f: FW, fill: INK, sw: 0, ext: 0, skew: 0.1 }),
  heavyY: sty('heavyY', { f: FW, fill: ['#fff7a8', [0.5, YEL], [1, '#ff9a1f']], sw: 0.08, ext: 0.1, ec: '#c21e5b', skew: 0.12, half: 'rgba(255,90,30,.5)' }),
  gold: sty('gold', { fill: ['#fff', [0.35, '#fff3a0'], [0.5, '#ffd21f'], [0.52, '#ff9a00'], [1, '#ffe96b']], sw: 0.1, ext: 0.12, ec: '#a8220d' }),
  score: sty('score', { f: FL, fill: ['#fff', [0.5, CREAM], [1, '#ffd98a']], sw: 0.1, ext: 0.1, dx: 0.5, skew: 0.12 }),
  numS: sty('numS', { f: FL, fill: '#fff', sw: 0.12, ext: 0.05, dx: 0.4 }),
};
/** colour-parametric style (cached by colour) */
const cst = new Map(); export function colSty(base, col, o = {}) { const k = base.id + col + (o.id || ''); let s = cst.get(k); if (!s) cst.set(k, (s = { ...base, fill: col, ...o, id: k })); return s; }
export const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = (v) => clamp(Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k), 0, 255); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
export const mix = (a, b, t) => { const p = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }, A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`; };
