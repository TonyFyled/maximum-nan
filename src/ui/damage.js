// Damage numbers: world-anchored, pooled, merged when the screen floods. Doubles until they stop being numbers.
import { fmt } from '../core/format.js';
import { clamp, lerp } from '../core/rng.js';
import { FL, INK, YEL, PINK, CYAN, sty, atlas, numW, spr, star, hash, K, E, N } from './kit.js';
const NORM = sty('dN', { f: FL, fill: ['#fff', [0.55, '#fff'], [1, '#ffd9ec']], sw: 0.13, ext: 0.09, dx: 0.4 }), CRIT = sty('dC', { f: FL, fill: ['#fffbd0', [0.45, YEL], [1, '#ff7a1a']], sw: 0.12, ext: 0.13, dx: 0.4 }), BOSS = sty('dB', { f: FL, fill: ['#ffe3a0', [1, '#ffab2e']], sw: 0.13, ext: 0.1, dx: 0.4 }), GL1 = sty('dG', { f: FL, fill: ['#fff', [1, '#ff9af0']], sw: 0.12, ext: 0.12, dx: 0.4 });
const POOL = 60, CAP = 56, CLEAR = 150;   // CLEAR: radius (1080-space) kept free of numbers around Nan
export function createDamage(ui) {
  const items = Array.from({ length: POOL }, () => ({ on: false, x: 0, y: 0, z: 0, ox: 0, vx: 0, age: 0, life: 1, val: 0, crit: false, boss: false, str: '', seed: 0, pop: 0, tot: 0, sx: 0, sy: 0, px: 0, py: 0 })), p = {}; let live = 0, seq = 0, avg = 0;
  const add = (e) => {
    const show = e.show, crit = !!e.crit, boss = !!e.boss, full = live / CAP, R = boss ? 4 + full * 8 : 1.6 + full * 8.5, win = 0.16 + full * 0.5; let old = null, oa = -1, near = null, nd = R * R;
    if (Number.isFinite(show)) avg += (Math.min(show, avg * 20 + 1) - avg) * 0.05;
    for (const d of items) { if (!d.on) continue; if (d.age > oa) { oa = d.age; old = d; } if (d.age < win && d.tot < 0.8 && d.boss === boss) { const dx = d.x - e.x, dz = d.z - e.z, q = dx * dx + dz * dz; if (q < nd) { nd = q; near = d; } } }
    if (near) { const d = near; d.val += show; d.str = fmt(d.val, true); d.pop = 1; d.crit = d.crit || crit; d.age = Math.min(d.age, 0.12); return; }
    if (!crit && !boss && full > 0.5 && show < avg) return;   // flooded: small change is not worth reading
    let d = live >= CAP ? old : items.find((i) => !i.on); if (!d) return; if (!d.on) live++; seq++;
    const h = hash(seq * 1.7); d.on = true; d.x = e.x; d.y = (e.y || 1) + (e.boss ? 1.5 : 0.6); d.z = e.z; d.ox = (h - 0.5) * (e.boss ? 150 : 26); d.vx = (hash(seq * 3.1) - 0.5) * 130; d.age = 0; d.life = crit ? 0.85 : 0.6; d.val = show; d.crit = crit; d.boss = !!e.boss; d.str = fmt(show, true); d.seed = h; d.pop = 1; d.tot = 0;
  };
  const nan = { x: -9999, y: 0 };
  // final HUD position; anything that would land on Nan is pushed out to the edge of her clear zone
  const place = (d, k, hw, hh) => {
    const a = d.age; let x = d.sx + (d.ox + d.vx * a) * k, y = d.sy - (150 * a - 190 * a * a) * k - (d.crit ? 14 * k : 0); const rx = CLEAR * k + hw, ry = CLEAR * k + hh; let dx = (x - nan.x) / rx, dy = (y - nan.y) / ry, q = Math.hypot(dx, dy);
    if (q < 1) { if (q < 0.08) { const t = d.seed * 6.28; dx = Math.cos(t); dy = Math.sin(t); q = 1; } x = nan.x + (dx / q) * rx; y = nan.y + (dy / q) * ry; } d.px = x; d.py = y;
  };
  const drawOne = (c, d, at, cv, s, k) => {
    const a = d.age, u = a / d.life, big = d.crit ? 1 : 1, pop = a < 0.07 ? 0.5 + (a / 0.07) * 1.2 : 1 + 0.7 * Math.max(0, 1 - (a - 0.07) / 0.13); const sc = (pop + d.pop * 0.12) * big * (u > 0.75 ? 1 - (u - 0.75) * 1.6 : 1) * k;
    const w = numW(d.str, at), S = s * sc; place(d, k, (w * sc) / 2, (at.cap * sc) / 2); const x = d.px, y = d.py, r = d.crit ? (d.seed - 0.5) * 0.35 : (d.seed - 0.5) * 0.12; const co = Math.cos(r) * S, si = Math.sin(r) * S;
    c.globalAlpha = u > 0.72 ? clamp((1 - u) / 0.28, 0, 1) : 1; c.setTransform(co, si, -si, co, x * s, y * s); let X = -w / 2; const yy = -at.cap / 2 - at.pad, hh = at.H / at.R;
    for (let i = 0; i < d.str.length; i++) { const g = at.m.get(d.str[i]); if (!g) continue; c.drawImage(cv, g.x, g.y, g.pw, at.H, X - at.pad, yy, g.pw / at.R, hh); X += g.w + at.track * at.size; }
  };
  return {
    add, reset() { for (const d of items) d.on = false; live = 0; avg = 0; }, get live() { return live; },
    update(dt) { for (const d of items) if (d.on) { d.age += dt; d.tot += dt; d.pop = Math.max(0, d.pop - dt * 8); if (d.age >= d.life) { d.on = false; live--; } } },
    draw(c, view) {
      if (!live) return; const s = K.s, k = (ui.portrait ? 0.8 : ui.hk > 1 ? 1.2 : 1) * lerp(1, 0.82, live / CAP), P = view.G.player, m = c.getTransform(); let glitch = false, crits = 0;
      if (P) { view.project(P.x, 1.4, P.z, p); nan.x = p.vis ? p.x / s : -9999; nan.y = p.y / s; }
      for (const d of items) if (d.on) { view.project(d.x, d.y, d.z, p); d.sx = p.x / s; d.sy = p.y / s; if (!p.vis || d.sx < -80 || d.sx > ui.VW + 80 || d.sy < -60 || d.sy > 1140) d.sx = -9999; if (d.crit) crits++; }
      if (crits) { const b = spr('dstar', 120, 120, 6, (x) => { star(x, 60, 60, 60, 34, 11, 0.2, 0.18); x.fillStyle = INK; x.fill(); star(x, 60, 60, 52, 29, 11, 0.2, 0.18); x.fillStyle = PINK; x.fill(); }); for (const d of items) if (d.on && d.crit && d.sx > -999 && d.age < 0.3) { place(d, k, 60 * k, 20 * k); const u = d.age / 0.3, z = E.out(u * 2.2) * 1.05 * k * s, r = d.seed * 6 + u * 0.4, co = Math.cos(r) * z, si = Math.sin(r) * z; c.globalAlpha = 1 - E.in(u); c.setTransform(co, si, -si * 0.8, co * 0.8, d.px * s, d.py * s); c.drawImage(b.cv, -66, -66, 132, 132); } }
      for (let pass = 0; pass < 3; pass++) { const at = pass === 0 ? atlas(NORM, 24) : pass === 1 ? atlas(BOSS, 34) : atlas(CRIT, 42), cv = at.full(); for (const d of items) { if (!d.on || d.sx < -999) continue; if (!Number.isFinite(d.val)) { glitch = true; continue; } if ((d.crit ? 2 : d.boss ? 1 : 0) === pass) drawOne(c, d, at, cv, s, k); } }
      if (glitch) { const at = atlas(GL1, 48), cv = at.full(); for (const d of items) { if (!d.on || d.sx < -999 || Number.isFinite(d.val)) continue; const j = Math.floor(ui.t * 14 + d.seed * 9), gx = (hash(j) - 0.5) * 12; if (hash(j + 3) > 0.62) { const x0 = d.sx; d.sx += gx + 7; const a = d.str; c.globalCompositeOperation = 'lighter'; drawOne(c, d, at, tint(at, CYAN), s, k * 1.0); d.sx = x0 - 7; drawOne(c, d, at, tint(at, PINK), s, k); d.sx = x0; d.str = a; c.globalCompositeOperation = 'source-over'; } drawOne(c, d, at, cv, s, k * (Number.isNaN(d.val) ? 1 : 1.15)); } }
      c.setTransform(m); c.globalAlpha = 1;
    },
  };
}
const tints = new WeakMap(); function tint(at, col) { let t = tints.get(at); if (!t) tints.set(at, (t = {})); if (!t[col]) { const cv = document.createElement('canvas'); cv.width = at.front.width; cv.height = at.front.height; const x = cv.getContext('2d'); x.drawImage(at.front, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, cv.width, cv.height); t[col] = cv; } return t[col]; }
