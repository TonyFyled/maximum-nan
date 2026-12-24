// The MAXIMUM NAN logo: custom polygon lettering, a teacup for the A's counter, two knitting needles through the lot.
import { clamp, lerp, TAU } from '../core/rng.js';
import { INK, PINK, AMBER, CYAN, YEL, CREAM, P, spr, blit, dots, vgrad, inked, star, E, seg, wob, K, rr } from './kit.js';
export const LOGO_W = 1180, LOGO_H = 640;
const GL = {
  M: [118, [0, 0, 36, 0, 59, 40, 82, 0, 118, 0, 118, 100, 84, 100, 84, 56, 66, 86, 52, 86, 34, 56, 34, 100, 0, 100]],
  A: [106, [30, 0, 76, 0, 106, 100, 70, 100, 65, 83, 41, 83, 36, 100, 0, 100], [53, 26, 60, 60, 46, 60]],
  X: [108, [0, 0, 39, 0, 54, 27, 69, 0, 108, 0, 77, 50, 108, 100, 69, 100, 54, 73, 39, 100, 0, 100, 31, 50]],
  I: [36, [0, 0, 36, 0, 36, 100, 0, 100]],
  U: [106, [0, 0, 36, 0, 36, 62, 43, 72, 63, 72, 70, 62, 70, 0, 106, 0, 106, 70, 90, 93, 74, 100, 32, 100, 16, 93, 0, 70]],
  a: [122, [34, 0, 90, 0, 122, 100, 86, 100, 82, 86, 40, 86, 36, 100, 0, 100]],
  N: [112, [0, 0, 35, 0, 76, 52, 76, 0, 112, 0, 112, 100, 78, 100, 36, 47, 36, 100, 0, 100]],
};
// ---- layout: build warped outlines once, in logo space (origin = centre)
function build() {
  const out = []; const word = (str, W, gap, warp, row) => { const tot = [...str].reduce((a, ch) => a + GL[ch][0] + gap, -gap); let X = 0; for (const ch of str) { const [w, ...rings] = GL[ch]; const pts = rings.map((r) => { const q = []; for (let i = 0; i < r.length; i += 2) q.push(...warp(((X + r[i]) / tot) * 2 - 1, r[i + 1] / 100, W)); return q; }); const xs = pts[0].filter((_, i) => !(i % 2)), ys = pts[0].filter((_, i) => i % 2); const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys); out.push({ ch, row, cx, cy, w: bw, h: bh, pts: pts.map((q) => q.map((v, i) => v - (i % 2 ? cy - bh / 2 : cx - bw / 2))), y0: cy - bh / 2 }); X += w + gap; } };
  word('MAXIMUM', 1120, 9, (u, v, W) => { const top = -300 + 34 * u * u, bot = -112 + 74 * u * u; return [(u * W) / 2 - (v - 0.5) * 34, lerp(top, bot, v)]; }, 0);
  word('NaN', 940, 13, (u, v, W) => { const top = -92 + 10 * u, bot = 250 - 16 * u * u; return [(u * W) / 2 * (0.94 + 0.08 * v) - (v - 0.5) * 60, lerp(top, bot, v)]; }, 1);
  return out;
}
let LT = null;
const trace = (c, rings) => { c.beginPath(); for (const r of rings) { for (let i = 0; i < r.length; i += 2) i ? c.lineTo(r[i], r[i + 1]) : c.moveTo(r[0], r[1]); c.closePath(); } };
const DX = 0.55, D0 = 30, D1 = 46;
function back(g, i, q) { const D = g.row ? D1 : D0, big = g.row ? 1.25 : 1; return spr('lgB' + i, g.w, g.h, D + 40 * big, (c) => { const n = 12, outer = [g.pts[0]]; c.lineJoin = 'round';
  trace(c, outer); c.strokeStyle = c.fillStyle = INK; for (let k = n; k >= 0; k--) { c.save(); c.translate((D * DX * k) / n, (D * k) / n); c.lineWidth = 46 * big; trace(c, outer); c.stroke(); c.fill(); c.restore(); }
  for (let k = n; k >= 1; k--) { c.save(); c.translate((D * DX * k) / n, (D * k) / n); c.strokeStyle = c.fillStyle = k > n * 0.55 ? (g.row ? '#1573d8' : '#8a1fb8') : g.row ? CYAN : '#d92f9e'; c.lineWidth = 28 * big; trace(c, outer); c.stroke(); c.fill(); c.restore(); }
  trace(c, outer); c.strokeStyle = INK; c.lineWidth = 34 * big; c.stroke(); c.strokeStyle = CREAM; c.lineWidth = 26 * big; c.stroke(); c.strokeStyle = INK; c.lineWidth = 10 * big; c.stroke(); c.fillStyle = INK; c.fill(); }, q); }
function face(g, i, q) { return spr('lgF' + i, g.w, g.h, 4, (c) => { const rings = g.pts; trace(c, rings); c.fillStyle = g.row ? vgrad(c, 0, g.h, [0, '#ff8fc4'], [0.42, '#ff2e88'], [0.43, '#f0187a'], [1, '#b80a63']) : vgrad(c, 0, g.h, [0, '#fffbd0'], [0.42, '#ffe600'], [0.43, '#ffc21a'], [1, '#ff7a1a']); c.fill('evenodd');
  c.save(); trace(c, rings); c.clip('evenodd'); dots(c, -10, g.h * 0.4, g.w + 20, g.h * 0.64, g.row ? 'rgba(80,0,90,.5)' : 'rgba(226,40,90,.55)', g.row ? 24 : 17, 0, 0.66);
  c.fillStyle = 'rgba(255,255,255,.5)'; const r = g.pts[0]; c.lineWidth = g.row ? 13 : 9; c.strokeStyle = 'rgba(255,255,255,.75)'; c.save(); c.translate(g.row ? 6 : 4, g.row ? 7 : 5); trace(c, rings); c.stroke(); c.restore(); c.globalCompositeOperation = 'source-over'; c.restore();
  c.save(); trace(c, rings); c.clip('evenodd'); c.lineWidth = g.row ? 9 : 7; c.strokeStyle = INK; c.stroke(); c.restore(); }, q); }
const needle = (key, col, col2, q) => spr('lgN' + key, 1330, 46, 24, (c) => { const d = 'M40 23 L1230 15 L1322 23 L1230 31 Z'; for (const [o, w] of [[12, 1], [0, 1]]) { c.save(); c.translate(o * 0.6, o); c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = 22; c.stroke(P(d)); c.beginPath(); c.arc(30, 23, 34, 0, TAU); inked(c, INK, 8); c.restore(); }
  c.fillStyle = vgrad(c, 12, 34, '#fff', [0.3, col], [1, col2]); c.lineWidth = 8; c.strokeStyle = c.fillStyle; c.stroke(P(d)); c.fill(P(d)); c.beginPath(); c.arc(30, 23, 28, 0, TAU); c.fillStyle = YEL; c.fill(); c.save(); c.clip(); c.fillStyle = '#ff9a1f'; c.beginPath(); c.arc(30, 23, 50, 0, TAU); c.arc(22, 14, 30, 0, TAU, true); c.fill('evenodd'); c.restore(); c.fillStyle = '#fff'; c.beginPath(); c.arc(21, 13, 7, 0, TAU); c.fill(); }, q);
const cup = (q) => spr('lgC', 230, 150, 20, (c) => { c.lineJoin = c.lineCap = 'round'; const h = 'M176 34 C236 22 232 104 160 96'; c.strokeStyle = INK; c.lineWidth = 36; c.stroke(P(h)); c.strokeStyle = CREAM; c.lineWidth = 17; c.stroke(P(h));
  const sau = 'M2 126 C40 118 172 118 210 126 C196 152 150 154 106 154 C62 154 16 152 2 126 Z'; c.fillStyle = CYAN; c.fill(P(sau)); c.lineWidth = 11; c.strokeStyle = INK; c.stroke(P(sau));
  const b = 'M20 16 L186 16 C190 78 164 130 106 134 C46 130 16 78 20 16 Z', p = P(b); c.fillStyle = CREAM; c.fill(p); c.save(); c.clip(p); c.fillStyle = '#e8c3b0'; c.fill(P('M150 0 L220 0 L200 150 L90 150 C150 120 158 60 150 0 Z')); c.fillStyle = PINK; c.fill(P('M0 52 L210 52 L204 74 L4 74 Z')); c.fillStyle = YEL; for (const x of [44, 78, 112, 146, 176]) { star(c, x, 63, 9, 4.5, 5, -0.3); c.fill(); } c.fillStyle = 'rgba(255,255,255,.9)'; c.fill(P('M34 26 L52 26 C52 66 58 92 74 112 C46 96 34 66 34 26 Z')); c.restore(); c.lineWidth = 12; c.strokeStyle = INK; c.stroke(p);
  c.beginPath(); c.ellipse(103, 16, 84, 15, 0, 0, TAU); c.fillStyle = '#a8431a'; c.fill(); c.save(); c.clip(); c.fillStyle = '#e07a22'; c.beginPath(); c.ellipse(92, 12, 58, 8, 0, 0, TAU); c.fill(); c.restore(); c.beginPath(); c.ellipse(103, 16, 84, 15, 0, 0, TAU); c.lineWidth = 11; c.stroke(); }, q);
function steam(c, x, y, t, ph, h, w) { c.beginPath(); const n = 9; for (let i = 0; i <= n; i++) { const u = i / n, X = x + Math.sin(u * 5 - t * 3.2 + ph) * w * (0.25 + u), Y = y - u * h; i ? c.lineTo(X, Y) : c.moveTo(X, Y); } }
/** Animated logo centred on (x,y). Natural size LOGO_W x LOGO_H at scale 1. t = seconds since it should slam in (>= 1.6 is settled + idling). */
export function drawLogo(c, x, y, scale = 1, t = 9, o = {}) {
  if (t < 0) return; LT = LT || build(); const m = c.getTransform(), px = (Math.hypot(m.a, m.b) * scale) / K.s; let q = 0.25; while (q < px * 0.98) q *= 1.25;
  c.save(); c.translate(x, y); c.scale(scale, scale); c.rotate(-0.045 + wob(t * 0.35, 2) * 0.006); c.translate(0, 18);
  const nA = needle('a', CYAN, '#1573d8', q), nB = needle('b', '#ff9a1f', '#d9430f', q), ka = E.back(seg(t, 0, 0.28), 1.2), kb = E.back(seg(t, 0.1, 0.38), 1.2);
  if (ka > 0) blit(c, nA, lerp(900, 0, ka), lerp(-480, 6, ka), 1, Math.PI - 0.47 + Math.sin(t * 1.3) * 0.006); if (kb > 0) blit(c, nB, lerp(-900, 0, kb), lerp(-480, 6, kb), 1, 0.47 + Math.sin(t * 1.1 + 1) * 0.006);
  const st = LT.map((g, i) => { const t0 = g.row ? 0.4 + (i - 7) * 0.12 : 0.1 + i * 0.035, u = seg(t, t0, t0 + (g.row ? 0.22 : 0.18)); const idle = clamp(t - 1.6, 0, 1), hit = g.row ? 0 : Math.max(0, 1 - Math.abs(t - 0.54) * 9) + Math.max(0, 1 - Math.abs(t - 0.66) * 9) + Math.max(0, 1 - Math.abs(t - 0.78) * 9); return { u, s: E.slam(u, g.row ? 1.9 : 1.6) * (1 + Math.sin(t * 2.6 - i * 0.55) * 0.012 * idle), dy: Math.sin(t * 2.2 - i * 0.6) * 5 * idle - hit * 9, r: (1 - E.out(u)) * (i % 2 ? 0.5 : -0.5) + wob(t * 0.8, i) * 0.012 * idle }; });
  for (const r of [0, 1]) { if (r && t > 0.52) { const z = seg(t, 0.52, 0.92); if (z < 1) { c.save(); c.globalAlpha = 1 - z; star(c, 0, 90, 300 + 520 * E.out(z), 200 + 460 * E.out(z), 18, 0.2, 0.12); c.lineWidth = 34 * (1 - z); c.strokeStyle = CREAM; c.stroke(); c.restore(); } }
    LT.forEach((g, i) => { if (g.row === r && st[i].u > 0) blit(c, back(g, i, q), g.cx, g.cy + st[i].dy, st[i].s, st[i].r, Math.min(1, st[i].u * 4)); });
    LT.forEach((g, i) => { if (g.row === r && st[i].u > 0) blit(c, face(g, i, q), g.cx, g.cy + st[i].dy, st[i].s, st[i].r, Math.min(1, st[i].u * 4)); }); }
  const gA = LT[8], kc = E.elastic(seg(t, 0.85, 1.55)); if (kc > 0) { const cx = gA.cx + 8, cy = gA.cy + 84 + st[8].dy;
    c.lineCap = c.lineJoin = 'round'; for (let i = 0; i < 3; i++) { const al = clamp((t - 1.4) * 2, 0, 1); if (!al) break; for (const [w, col] of [[23, INK], [11, '#fff']]) { steam(c, cx - 36 + i * 34, cy - 64, t, i * 2, (i === 1 ? 128 : 92) * al, 9); c.lineWidth = w * al; c.strokeStyle = col; c.stroke(); } } blit(c, cup(q), cx + 8, cy, 0.9 * kc, Math.sin(t * 1.9) * 0.035 - 0.04); }
  const gl = ((t - 2.2) % 5) / 0.8; if (t > 2.2 && gl < 1) { const pts = [[-505, -235], [-345, 20], [420, -20], [540, -230]]; pts.forEach(([X, Y], i) => { const z = Math.sin(clamp(gl * 1.6 - i * 0.2, 0, 1) * Math.PI); if (z > 0.02) { c.fillStyle = '#fff'; star(c, X, Y, 76 * z, 8 * z, 4, 0.1 + gl); c.fill(); } }); }
  c.restore();
}
