// Damage numbers: world-anchored, pooled, merged when the screen floods. Doubles until they stop being numbers.
import { fmt } from '../core/format.js';
import { clamp } from '../core/rng.js';
import { FL, INK, YEL, PINK, CYAN, sty, atlas, numW, spr, star, hash, K, E, N } from './kit.js';
const NORM = sty('dN', { f: FL, fill: ['#fff', [0.55, '#fff'], [1, '#ffd9ec']], sw: 0.13, ext: 0.09, dx: 0.4 }), CRIT = sty('dC', { f: FL, fill: ['#fffbd0', [0.45, YEL], [1, '#ff7a1a']], sw: 0.12, ext: 0.13, dx: 0.4 }), BOSS = sty('dB', { f: FL, fill: ['#ffe3a0', [1, '#ffab2e']], sw: 0.13, ext: 0.1, dx: 0.4 }), GL1 = sty('dG', { f: FL, fill: ['#fff', [1, '#ff9af0']], sw: 0.12, ext: 0.12, dx: 0.4 });
const POOL = 150, CAP = 120;
export function createDamage(ui) {
  const items = Array.from({ length: POOL }, () => ({ on: false, x: 0, y: 0, z: 0, ox: 0, vx: 0, age: 0, life: 1, val: 0, crit: false, boss: false, str: '', seed: 0, pop: 0, sx: 0, sy: 0 })), p = {}; let live = 0, seq = 0;
  const add = (e) => {
    const show = e.show, crit = !!e.crit, flood = live > CAP * 0.6; let old = null, oa = -1;
    for (const d of items) { if (!d.on) continue; if (d.age > oa) { oa = d.age; old = d; }
      if (d.age < (flood ? 0.45 : 0.16) && d.boss === !!e.boss) { const dx = d.x - e.x, dz = d.z - e.z, R = flood ? 9 : e.boss ? 3 : 1.2; if (dx * dx + dz * dz < R) { d.val += show; d.str = fmt(d.val, true); d.pop = 1; d.crit = d.crit || crit; d.age = Math.min(d.age, 0.1); return; } } }
    let d = live >= CAP ? old : items.find((i) => !i.on); if (!d) return; if (!d.on) live++; seq++;
    const h = hash(seq * 1.7); d.on = true; d.x = e.x; d.y = (e.y || 1) + (e.boss ? 1.5 : 0.6); d.z = e.z; d.ox = (h - 0.5) * (e.boss ? 150 : 26); d.vx = (hash(seq * 3.1) - 0.5) * 130; d.age = 0; d.life = crit ? 0.95 : 0.7; d.val = show; d.crit = crit; d.boss = !!e.boss; d.str = fmt(show, true); d.seed = h; d.pop = 1;
  };
  const drawOne = (c, d, at, cv, s, k) => {
    const a = d.age, u = a / d.life, big = d.crit ? 1 : 1, pop = a < 0.07 ? 0.5 + (a / 0.07) * 1.2 : 1 + 0.7 * Math.max(0, 1 - (a - 0.07) / 0.13); const sc = (pop + d.pop * 0.12) * big * (u > 0.75 ? 1 - (u - 0.75) * 1.6 : 1) * k;
    const x = d.sx + (d.ox + d.vx * a) * k, y = d.sy - (150 * a - 190 * a * a) * k - (d.crit ? 14 * k : 0), w = numW(d.str, at), S = s * sc, r = d.crit ? (d.seed - 0.5) * 0.35 : (d.seed - 0.5) * 0.12; const co = Math.cos(r) * S, si = Math.sin(r) * S;
    c.globalAlpha = u > 0.72 ? clamp((1 - u) / 0.28, 0, 1) : 1; c.setTransform(co, si, -si, co, x * s, y * s); let X = -w / 2; const yy = -at.cap / 2 - at.pad, hh = at.H / at.R;
    for (let i = 0; i < d.str.length; i++) { const g = at.m.get(d.str[i]); if (!g) continue; c.drawImage(cv, g.x, g.y, g.pw, at.H, X - at.pad, yy, g.pw / at.R, hh); X += g.w + at.track * at.size; }
  };
  return {
    add, reset() { for (const d of items) d.on = false; live = 0; }, get live() { return live; },
    update(dt) { for (const d of items) if (d.on) { d.age += dt; d.pop = Math.max(0, d.pop - dt * 8); if (d.age >= d.life) { d.on = false; live--; } } },
    draw(c, view) {
      if (!live) return; const s = K.s, k = ui.portrait ? 0.82 : ui.hk > 1 ? 1.25 : 1, m = c.getTransform(); let glitch = false, crits = 0;
      for (const d of items) if (d.on) { view.project(d.x, d.y, d.z, p); d.sx = p.x / s; d.sy = p.y / s; if (!p.vis || d.sx < -80 || d.sx > ui.VW + 80 || d.sy < -60 || d.sy > 1140) d.sx = -9999; if (d.crit) crits++; }
      if (crits) { const b = spr('dstar', 120, 120, 6, (x) => { star(x, 60, 60, 60, 34, 11, 0.2, 0.18); x.fillStyle = INK; x.fill(); star(x, 60, 60, 52, 29, 11, 0.2, 0.18); x.fillStyle = PINK; x.fill(); }); for (const d of items) if (d.on && d.crit && d.sx > -999 && d.age < 0.3) { const u = d.age / 0.3, z = E.out(u * 2.2) * 1.05 * k * s, r = d.seed * 6 + u * 0.4, co = Math.cos(r) * z, si = Math.sin(r) * z; c.globalAlpha = 1 - E.in(u); c.setTransform(co, si, -si * 0.8, co * 0.8, (d.sx + (d.ox + d.vx * d.age) * k) * s, (d.sy - (150 * d.age - 190 * d.age * d.age) * k - 14 * k) * s); c.drawImage(b.cv, -66, -66, 132, 132); } }
      for (let pass = 0; pass < 3; pass++) { const at = pass === 0 ? atlas(NORM, 32) : pass === 1 ? atlas(BOSS, 38) : atlas(CRIT, 54), cv = at.full(); for (const d of items) { if (!d.on || d.sx < -999) continue; if (!Number.isFinite(d.val)) { glitch = true; continue; } if ((d.crit ? 2 : d.boss ? 1 : 0) === pass) drawOne(c, d, at, cv, s, k); } }
      if (glitch) { const at = atlas(GL1, 58), cv = at.full(); for (const d of items) { if (!d.on || d.sx < -999 || Number.isFinite(d.val)) continue; const j = Math.floor(ui.t * 14 + d.seed * 9), gx = (hash(j) - 0.5) * 12; if (hash(j + 3) > 0.62) { const x0 = d.sx; d.sx += gx + 7; const a = d.str; c.globalCompositeOperation = 'lighter'; drawOne(c, d, at, tint(at, CYAN), s, k * 1.0); d.sx = x0 - 7; drawOne(c, d, at, tint(at, PINK), s, k); d.sx = x0; d.str = a; c.globalCompositeOperation = 'source-over'; } drawOne(c, d, at, cv, s, k * (Number.isNaN(d.val) ? 1 : 1.15)); } }
      c.setTransform(m); c.globalAlpha = 1;
    },
  };
}
const tints = new WeakMap(); function tint(at, col) { let t = tints.get(at); if (!t) tints.set(at, (t = {})); if (!t[col]) { const cv = document.createElement('canvas'); cv.width = at.front.width; cv.height = at.front.height; const x = cv.getContext('2d'); x.drawImage(at.front, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, cv.width, cv.height); t[col] = cv; } return t[col]; }
