// The arsenal. Tables are indexed [lvl-1]; index 5 is the OVERKILL form.
import { TAU, angDiff, clamp } from '../core/rng.js';
import { len, emit, addZone, shake, filterInPlace } from './ctx.js';
import { hitEnemy, hitBoss, areaDamage } from './combat.js';
import { say, PRI } from './voice.js';

export const W = {
  needles:  { cd: [0.36, 0.33, 0.30, 0.27, 0.24, 0.085], n: [1, 2, 3, 4, 5, 9], dmg: [10, 11, 13, 16, 20, 26], pierce: [0, 0, 1, 1, 2, 2] },
  teapot:   { cd: [3.4, 3.1, 2.8, 2.5, 2.2, 0.9], dur: [1.1, 1.3, 1.5, 1.8, 2.1, 4.6], w: [1.7, 2.0, 2.4, 2.8, 3.3, 5.4], dps: [95, 120, 155, 195, 250, 430], len: [30, 32, 34, 36, 38, 48] },
  handbag:  { n: [1, 2, 3, 3, 4, 5], n2: 8, R: [3.7, 3.9, 4.2, 4.6, 5.0, 5.4], R2: 10.4, om: [3.4, 3.6, 3.8, 4.0, 4.3, 4.4], dmg: [17, 20, 25, 32, 40, 80], scale: [1, 1.08, 1.18, 1.32, 1.48, 2.3] },
  cats:     { cd: [1.9, 1.75, 1.6, 1.45, 1.3, 1.15], n: [1, 2, 2, 3, 4, 14], dmg: [32, 37, 45, 55, 68, 125], r: [2.7, 2.9, 3.2, 3.5, 3.9, 4.7] },
  dentures: { cd: [1.7, 1.6, 1.5, 1.35, 1.2, 0.85], n: [1, 1, 2, 2, 3, 5], b: [4, 5, 6, 7, 9, 9], dmg: [19, 23, 28, 34, 42, 60] },
  doily:    { cd: [1.9, 1.8, 1.7, 1.6, 1.45, 1.5], n: [1, 1, 2, 2, 3, 9], dmg: [18, 23, 28, 34, 42, 78], range: [12, 13, 14.5, 16, 18, 24], scale: [1, 1.15, 1.3, 1.5, 1.75, 3] },
  bingo:    { cd: [3.0, 2.8, 2.6, 2.4, 2.1, 2.5], n: [3, 4, 5, 6, 8, 25], dmg: [48, 58, 70, 86, 108, 240], r: [2.6, 2.75, 2.9, 3.1, 3.4, 3.2] },
  yarn:     { cd: [1.35, 1.25, 1.15, 1.0, 0.85, 0.42], n: [4, 5, 7, 9, 12, 28], dmg: [21, 25, 30, 37, 47, 78] },
};
const SHOT_Y = 1.5, REACH = 40;

export function shoot(G, w, kind, x, z, ang, spd, o) {
  const s = G._.sh.take(); if (!s) return null; const S = G._;
  s.kind = kind; s.w = w; s.x = x; s.z = z; s.y = SHOT_Y; s.y0 = SHOT_Y; s.vx = Math.sin(ang) * spd; s.vz = Math.cos(ang) * spd; s.rot = ang; s.spd = spd; s.t = 0; s.ph = S.rng() * TAU; s.tgt = -1; s.tuid = 0; s.last = -1; s.ret = false; s.hom = 0; s.pierce = 0; s.split = 0; s.n = 0; s.blast = 0; s.ang = ang; s.rad = 0; s.dur = 1; s.tx = s.tz = s.ty = 0;
  s.r = o.r * S.big; s.scale = (o.scale || 1) * S.big; s.life = o.life; s.dmg = o.dmg; s.ok = !!o.ok; return s;
}
const target = (G, S, e) => e && e.alive;
const randomEnemy = (G, x, z, r) => { const S = G._, E = G.enemies; for (let i = 0; i < 14; i++) { const e = E[(S.rng() * E.length) | 0]; if (e.alive && len(e.x - x, e.z - z) < r) return e; } return S.grid.nearest(E, x, z, r); };
/** centre of a dense patch near (x,z): sample a few enemies, keep the one with most neighbours */
function cluster(G, x, z, r, rad, out) {
  const S = G._; let bn = -1; out.x = x; out.z = z; for (let i = 0; i < 5; i++) { const e = randomEnemy(G, x, z, r); if (!e) break; const n = S.grid.query(G.enemies, e.x, e.z, rad, S.q2); if (n > bn) { bn = n; out.x = e.x; out.z = e.z; } } if (G.boss && (bn < 5 || S.rng() < 0.45)) { out.x = G.boss.x; out.z = G.boss.z; return true; } return bn >= 0;
}
const C = { x: 0, z: 0 };

const FIRE = {
  needles(G, w, L, T) {
    const p = G.player, S = G._, n = T.n[L], ok = L === 5; p.shootT = 0;
    if (ok) { w.spin = (w.spin || 0) + 0.21; for (let i = 0; i < n; i++) { const a = w.spin + (i / n) * TAU, s = shoot(G, 'needles', 'needle', p.x + Math.sin(a) * 3, p.z + Math.cos(a) * 3, a, 30, { r: 0.5, life: 1.0, dmg: T.dmg[L], scale: 1.3, ok }); if (!s) break; s.pierce = T.pierce[L]; s.hom = 3.2; } if ((w.volley = (w.volley || 0) + 1) % 3) return; }   // born 3u out: the storm has an eye, and Nan stays visible in it
    else for (let i = 0; i < n; i++) { const a = p.aim + (i - (n - 1) / 2) * 0.13 + S.rng.range(-0.03, 0.03), s = shoot(G, 'needles', 'needle', p.x + Math.sin(a) * 1.2, p.z + Math.cos(a) * 1.2, a, 35, { r: 0.4, life: 0.85, dmg: T.dmg[L] }); if (!s) break; s.pierce = T.pierce[L]; s.hom = 5; }
    emit(G, { type: 'shoot', w: 'needles', x: p.x, z: p.z, ang: p.aim, ok });
  },
  teapot(G, w, L, T) {
    const p = G.player, ok = L === 5; for (let i = 0; i < (ok ? 2 : 1); i++) G.beams.push({ kind: 'tea', x: p.x, y: 1.7, z: p.z, ang: p.aim + i * Math.PI, len: T.len[L], w: T.w[L], t: 0, dur: T.dur[L], hostile: false, ok, w0: T.w[L], dps: T.dps[L], own: w, off: i * Math.PI, spin: 0, tick: 0, dead: false });
    w.sweep = p.aim; w.dir = G._.rng.sign(); w.cd += T.dur[L] * G._.aspd; emit(G, { type: 'shoot', w: 'teapot', x: p.x, z: p.z, ang: p.aim, ok });
  },
  cats(G, w, L, T) {
    const p = G.player, S = G._, ok = L === 5, n = T.n[L]; emit(G, { type: 'shoot', w: 'cats', x: p.x, z: p.z, ang: p.aim, ok });
    if (ok) {                                                                         // carpet bombing: a stick of cats walked across the thickest crowd
      cluster(G, p.x, p.z, 26, 6, C); const a = S.rng() * TAU, sa = Math.sin(a), ca = Math.cos(a);
      for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * 3.1, side = (i % 2 ? 1 : -1) * 1.7, tx = C.x + sa * q + ca * side, tz = C.z + ca * q - sa * side; dropCat(G, tx, tz, 0.55 + i * 0.075, a, L, T); }
    }
    for (let i = 0; i < (ok ? 3 : n); i++) { const a = p.aim + (i - 1) * 0.7 + S.rng.range(-0.4, 0.4), s = shoot(G, 'cats', 'cat', p.x, p.z, a, 15, { r: 0.7, life: 3.2, dmg: T.dmg[L], scale: ok ? 1.5 : 1, ok }); if (!s) break; s.hom = 5.5; s.blast = T.r[L]; s.y0 = 1.6; G.stats.cats++; }
  },
  dentures(G, w, L, T) {
    const p = G.player, S = G._, ok = L === 5; if (ok && w.live > 110) return; for (let i = 0; i < T.n[L]; i++) { const a = p.aim + (ok ? (i / T.n[L]) * TAU : (i - (T.n[L] - 1) / 2) * 0.5), s = shoot(G, 'dentures', 'denture', p.x, p.z, a, 25, { r: 0.7, life: 4, dmg: T.dmg[L], scale: ok ? 1.4 : 1, ok }); if (!s) break; s.n = T.b[L]; s.split = ok ? 2 : 0; } emit(G, { type: 'shoot', w: 'dentures', x: p.x, z: p.z, ang: p.aim, ok });
  },
  doily(G, w, L, T) {
    const p = G.player, ok = L === 5, n = T.n[L]; w.spin = (w.spin || 0) + 0.35; for (let i = 0; i < n; i++) { const a = ok ? w.spin + (i / n) * TAU : p.aim + (i - (n - 1) / 2) * 0.55, s = shoot(G, 'doily', 'doily', p.x, p.z, a, 26, { r: 0.85 * T.scale[L], life: 6, dmg: T.dmg[L], scale: T.scale[L], ok }); if (!s) break; s.rad = T.range[L]; s.y = 1.2; } emit(G, { type: 'shoot', w: 'doily', x: p.x, z: p.z, ang: p.aim, ok });
  },
  bingo(G, w, L, T) {
    const p = G.player, S = G._, ok = L === 5, n = T.n[L], r = T.r[L] * (S.big > 1 ? 1.25 : 1), cells = [];
    const add = (x, z, dur) => { cells.push({ x, z, r }); addZone(G, { kind: 'bingo', shape: 'circle', x, z, r, dur, dmg: T.dmg[L], ok }); };
    if (ok) { cluster(G, p.x, p.z, 16, 8, C); const sp = 6.1, cx = (C.x + p.x) / 2, cz = (C.z + p.z) / 2; for (let i = 0; i < 25; i++) { const gx = (i % 5) - 2, gz = ((i / 5) | 0) - 2; add(cx + gx * sp, cz + gz * sp, 0.62 + (gx + gz + 4) * 0.075); } w.kills = 0; }
    else for (let i = 0; i < n; i++) { const e = randomEnemy(G, p.x, p.z, 21); if (!e && !G.boss) break; const boss = G.boss && (!e || S.rng() < 0.4); const x = boss ? G.boss.x + S.rng.range(-4, 4) : e.x + e.vx * 0.5, z = boss ? G.boss.z + S.rng.range(-4, 4) : e.z + e.vz * 0.5; add(x, z, 0.75 + i * 0.07); }
    if (cells.length) emit(G, { type: 'bingo', cells });
  },
  yarn(G, w, L, T) {
    const p = G.player, S = G._, ok = L === 5; let any = false;
    for (let c = 0; c < (ok ? 2 : 1); c++) {
      let e = c ? randomEnemy(G, p.x, p.z, 18) : S.grid.nearest(G.enemies, p.x, p.z, ok ? 20 : 15); const b = G.boss, bossNear = b && len(b.x - p.x, b.z - p.z) < 24 + b.r; if (!e && !bossNear) break;
      const pts = [[p.x, 1.8, p.z]]; S.zap = (S.zap || 0) + 1; if (bossNear) { pts.push([b.x, Math.max(3, b.y), b.z]); hitBoss(G, T.dmg[L] * (ok ? 5 : 1.8 + L * 0.5), 'yarn', b.x, b.z); }
      let x = p.x, z = p.z; for (let i = 0; i < T.n[L] && e; i++) { pts.push([e.x, e.y + e.rr, e.z]); e.zapId = S.zap; x = e.x; z = e.z; hitEnemy(G, e, T.dmg[L], 'yarn', 0, 0); e = nextZap(G, x, z, ok ? 10 : 7.5); }
      if (pts.length > 1) { any = true; emit(G, { type: 'zap', pts, ok }); }
    }
    if (any) { p.shootT = Math.min(p.shootT, 0.05); emit(G, { type: 'shoot', w: 'yarn', x: p.x, z: p.z, ang: p.aim, ok }); }
  },
};
function nextZap(G, x, z, r) { const S = G._, n = S.grid.query(G.enemies, x, z, r, S.q2); let best = null, bs = 1e9; for (let i = 0; i < n; i++) { const e = G.enemies[S.q2[i]]; if (e.zapId === S.zap) continue; const d = len(e.x - x, e.z - z), s = Math.abs(d - r * 0.55) + ((e.uid * 7) % 5) * 0.4; if (s < bs) { bs = s; best = e; } } return best; }   // prefers medium hops: the web spreads instead of stitching neighbours
function dropCat(G, tx, tz, delay, a, L, T) {
  const s = shoot(G, 'cats', 'cat', tx - Math.sin(a) * 9 * (0.6 + delay), tz - Math.cos(a) * 9 * (0.6 + delay), a, 9, { r: 0.8, life: 9, dmg: T.dmg[L], scale: 1.9, ok: true }); if (!s) return; s.blast = T.r[L]; s.split = -1; s.tx = tx; s.tz = tz; s.dur = 0.6 + delay; s.y0 = 16 + delay * 14; s.y = s.y0; G.stats.cats++;
}

export function updateWeapons(G, dt) {
  const S = G._, p = G.player, busy = p.ultT > 0, any = G.enemiesAlive > 0 || (G.boss && G.boss.state !== 'die');
  for (const w of p.weapons) {
    const T = W[w.id], L = w.lvl - 1; if (w.id === 'handbag') { orbit(G, w, L, T, dt); continue; }
    if (w.cd > 0) w.cd -= dt * S.aspd; if (w.cd <= 0 && any && !busy) { w.cd = Math.max(w.cd, -0.05) + T.cd[L]; FIRE[w.id](G, w, L, T); }
  }
}
function orbit(G, w, L, T, dt) {
  const S = G._, ok = L === 5, n = T.n[L] + (ok ? T.n2 : 0); let bags = w.bags; if (!bags) bags = w.bags = [];
  for (let i = bags.length - 1; i >= 0; i--) if (!bags[i].alive || bags[i].own !== w || bags[i].ok !== ok || bags.length > n) { if (bags[i].alive && bags[i].own === w) { bags[i].own = null; S.sh.give(bags[i]); } bags.splice(i, 1); }
  const p = G.player; while (bags.length < n) { const s = shoot(G, 'handbag', 'handbag', p.x, p.z, 0, 0, { r: 0.8, life: 9, dmg: T.dmg[L], ok }); if (!s) break; s.own = w; s.rad = 0; bags.push(s); }
  w.spin = (w.spin || 0) + dt * T.om[L] * (0.6 + 0.4 * S.aspd);
  for (let i = 0; i < bags.length; i++) {
    const s = bags[i], outer = ok && i >= T.n[L], m = outer ? T.n2 : Math.min(bags.length, T.n[L]), k = outer ? i - T.n[L] : i, a = (outer ? -w.spin * 0.62 : w.spin) + (k / m) * TAU, R = (outer ? T.R2 : T.R[L]) * (S.big > 1 ? 1.2 : 1) + Math.sin(w.spin * 0.7 + i) * 0.25;
    s.rad += (R - s.rad) * Math.min(1, dt * 6); s.life = 9; s.t += dt; s.dmg = T.dmg[L]; s.scale = T.scale[L] * (outer ? 1.2 : 1) * S.big; s.r = 0.75 * s.scale; const x = p.x + Math.sin(a) * s.rad, z = p.z + Math.cos(a) * s.rad; s.vx = (x - s.x) / Math.max(dt, 1e-4); s.vz = (z - s.z) / Math.max(dt, 1e-4); s.x = x; s.z = z; s.y = 1.5; s.rot = a + (outer ? -Math.PI / 2 : Math.PI / 2);
    const c = S.grid.query(G.enemies, x, z, s.r, S.q0); for (let j = 0; j < c; j++) { const e = G.enemies[S.q0[j]]; if (!e.alive || e.bagT > 0) continue; e.bagT = 0.38; const dx = e.x - p.x, dz = e.z - p.z, d = len(dx, dz) || 1; hitEnemy(G, e, s.dmg, 'handbag', (dx / d) * 15 + s.vx * 0.2, (dz / d) * 15 + s.vz * 0.2); }
    const b = G.boss; if (b && len(b.x - x, b.z - z) < b.r + s.r && (s.n -= dt) <= 0) { s.n = 0.38; hitBoss(G, s.dmg * 1.5, 'handbag', x, z); }
  }
}

export function updateShots(G, dt) {
  const S = G._, A = G.shots, E = G.enemies, p = G.player, b = G.boss && G.boss.state !== 'die' ? G.boss : null, g = S.grid; let teeth = 0;
  for (let i = 0; i < A.length; i++) {
    const s = A[i]; if (!s.alive || s.kind === 'handbag') continue; s.t += dt; s.life -= dt; if (s.life <= 0) { if (s.blast && s.split >= 0) boom(G, s); S.sh.give(s); continue; }
    switch (s.kind) {
      case 'needle': {
        if ((i + S.frame) % 4 === 0) { const e = g.nearest(E, s.x + s.vx * 0.12, s.z + s.vz * 0.12, 7, s.last); if (e) { s.tgt = e.slot; s.tuid = e.uid; } else s.tgt = -1; }
        steer(G, s, dt); s.x += s.vx * dt; s.z += s.vz * dt;
        const n = g.query(E, s.x, s.z, s.r, S.q0); let gone = false; for (let j = 0; j < n; j++) { const e = E[S.q0[j]]; if (e.uid === s.last) continue; s.last = e.uid; s.tgt = -1; hitEnemy(G, e, s.dmg, 'needles', s.vx * 0.13, s.vz * 0.13); if (s.pierce-- <= 0) { gone = true; break; } }
        if (!gone && b && near(b, s)) { hitBoss(G, s.dmg, 'needles', s.x, s.z); gone = true; } if (gone) S.sh.give(s); break;
      }
      case 'cat': {
        if (s.split === -1) {                                                           // bomb: falls onto (tx,tz) in `dur` seconds
          const q = Math.min(1, s.t / s.dur); s.x += (s.tx - s.x) * Math.min(1, dt / Math.max(dt, s.dur - s.t)); s.z += (s.tz - s.z) * Math.min(1, dt / Math.max(dt, s.dur - s.t)); s.y = s.y0 + (0.4 - s.y0) * q * q; if (q >= 1) { boom(G, s); S.sh.give(s); } break;
        }
        s.spd = Math.min(34, s.spd + 26 * dt); if ((i + S.frame) % 6 === 0 && !target(G, S, s.tgt >= 0 ? E[s.tgt] : null)) { const e = randomEnemy(G, s.x + s.vx * 0.4, s.z + s.vz * 0.4, 16); if (e) { s.tgt = e.slot; s.tuid = e.uid; } }
        steer(G, s, dt, b); s.x += s.vx * dt; s.z += s.vz * dt; s.y = s.y0 + Math.sin(Math.min(1, s.t / 0.9) * Math.PI) * 3;
        if (s.t > 0.12 && (g.query(E, s.x, s.z, s.r, S.q0) > 0 || (b && near(b, s)))) { boom(G, s); S.sh.give(s); } break;
      }
      case 'denture': {
        teeth++; const e = s.tgt >= 0 ? E[s.tgt] : null; if (!e || !e.alive || e.uid !== s.tuid) { const q = g.nearest(E, s.x, s.z, 13, s.last); if (q) { s.tgt = q.slot; s.tuid = q.uid; } else { s.tgt = -1; if (b) aimAt(s, b.x, b.z, 7 * dt); } }
        s.hom = 14; steer(G, s, dt); s.x += s.vx * dt; s.z += s.vz * dt; s.y = 1 + Math.abs(Math.sin(s.t * 11 + s.ph)) * 0.9;
        const n = g.query(E, s.x, s.z, s.r, S.q0); let hit = null; for (let j = 0; j < n; j++) { const q = E[S.q0[j]]; if (q.uid !== s.last) { hit = q; break; } }
        const onBoss = !hit && b && s.t > (s.tx || 0) && near(b, s); if (!hit && !onBoss) break;
        emit(G, { type: 'bounce', x: s.x, y: s.y, z: s.z }); s.tgt = -1; if (hit) { s.last = hit.uid; hitEnemy(G, hit, s.dmg, 'dentures', s.vx * 0.3, s.vz * 0.3); } else { s.last = -1; hitBoss(G, s.dmg, 'dentures', s.x, s.z); const a = Math.atan2(s.x - b.x, s.z - b.z) + S.rng.range(-0.9, 0.9); s.vx = Math.sin(a) * s.spd; s.vz = Math.cos(a) * s.spd; s.tx = s.t + 0.3; }
        if (--s.n <= 0) { S.sh.give(s); break; }
        if (s.split > 0 && teeth < 120) { s.split--; const c = shoot(G, 'dentures', 'denture', s.x, s.z, s.rot + S.rng.range(1.2, 5), 25, { r: 0.7, life: Math.min(4, s.life + 1), dmg: s.dmg, scale: 1.2, ok: s.ok }); if (c) { c.n = Math.min(s.n, 6); c.split = s.split; c.last = s.last; } }
        break;
      }
      case 'doily': {
        if (!s.ret) { s.spd -= (26 * 26) / (2 * s.rad) * dt; if (s.spd <= 0) { s.ret = true; s.spd = 0; } if (s.ok) s.ang += 1.1 * dt; s.vx = Math.sin(s.ang) * s.spd; s.vz = Math.cos(s.ang) * s.spd; }
        else { s.spd = Math.min(34, s.spd + 42 * dt); const dx = p.x - s.x, dz = p.z - s.z, d = len(dx, dz) || 1; if (d < 1.8) { S.sh.give(s); break; } s.vx = (dx / d) * s.spd; s.vz = (dz / d) * s.spd; }
        s.x += s.vx * dt; s.z += s.vz * dt; s.rot += dt * 16; const n = g.query(E, s.x, s.z, s.r, S.q0); for (let j = 0; j < n; j++) { const e = E[S.q0[j]]; if (!e.alive || e.doiT > 0) continue; e.doiT = 0.2; hitEnemy(G, e, s.dmg, 'doily', s.vx * 0.12, s.vz * 0.12); }
        if (b && near(b, s) && s.t > s.tx) { s.tx = s.t + 0.2; hitBoss(G, s.dmg, 'doily', s.x, s.z); } break;
      }
    }
  }
  for (const w of p.weapons) if (w.id === 'dentures') w.live = teeth; S.teeth = teeth;
}
const near = (b, s) => { const dx = b.x - s.x, dz = b.z - s.z, r = b.r + s.r; return dx * dx + dz * dz < r * r; };
function aimAt(s, x, z, max) { const a = Math.atan2(s.vx, s.vz), n = a + clamp(angDiff(a, Math.atan2(x - s.x, z - s.z)), -max, max); s.vx = Math.sin(n) * s.spd; s.vz = Math.cos(n) * s.spd; s.rot = n; }
function steer(G, s, dt, b) {
  if (s.tgt >= 0) { const e = G.enemies[s.tgt]; if (e.alive && e.uid === s.tuid) { aimAt(s, e.x, e.z, s.hom * dt); if (s.kind === 'needle') s.y += (Math.max(1.2, e.y + e.rr * 0.8) - s.y) * Math.min(1, dt * 10); return; } s.tgt = -1; }
  if (b) aimAt(s, b.x, b.z, s.hom * dt); else { const l = len(s.vx, s.vz) || 1; s.vx *= s.spd / l; s.vz *= s.spd / l; s.rot = Math.atan2(s.vx, s.vz); }
}
function boom(G, s) { emit(G, { type: 'explode', x: s.x, y: Math.max(0.6, s.y * 0.5), z: s.z, r: s.blast, kind: 'cat' }); areaDamage(G, s.x, s.z, s.blast, s.dmg, 'cats', 13); }

/** friendly beams: follow Nan, tick 10x a second */
export function updateBeams(G, dt) {
  const S = G._, p = G.player, E = G.enemies;
  for (const m of G.beams) {
    if (m.hostile) continue; m.t += dt; const own = m.own, L = own.lvl - 1; if (!p.weapons.includes(own) || p.ultT > 0) m.dead = true;
    if (m.ok) { if (m.off === 0) own.sweep += own.dir * dt * 1.55 * (0.5 + 0.5 * S.aspd); m.ang = own.sweep + m.off; } else m.ang += angDiff(m.ang, p.aim) * Math.min(1, dt * 7);
    m.x = p.x + Math.sin(m.ang) * 0.9; m.z = p.z + Math.cos(m.ang) * 0.9; const env = Math.min(1, m.t / 0.12, (m.dur - m.t) / 0.15); m.w = m.w0 * S.big * Math.max(0.05, env); p.shootT = Math.min(p.shootT, 0.08);
    if ((m.tick -= dt) > 0) continue; m.tick += 0.1; const s = Math.sin(m.ang), c = Math.cos(m.ang), h = m.w / 2, dmg = m.dps * 0.1;
    for (let i = 0; i < E.length; i++) { const e = E[i]; if (!e.alive) continue; const dx = e.x - m.x, dz = e.z - m.z, a = dx * s + dz * c; if (a < -1 || a > m.len) continue; const q = dx * c - dz * s; if (Math.abs(q) < h + e.rr) hitEnemy(G, e, dmg, 'teapot', s * 3.2, c * 3.2); }
    const b = G.boss; if (b && b.state !== 'die') { const dx = b.x - m.x, dz = b.z - m.z, a = dx * s + dz * c, q = dx * c - dz * s; if (a > 0 && a < m.len + b.r && Math.abs(q) < h + b.r) { const d = Math.max(1, a - b.r * 0.8); hitBoss(G, dmg, 'teapot', m.x + s * d, m.z + c * d); } }
  }
  filterInPlace(G.beams, (m) => !m.dead && m.t < m.dur);
}
/** a bingo zone just landed */
export function bingoStrike(G, z) {
  emit(G, { type: 'strike', x: z.x, z: z.z, r: z.r, ok: z.ok }); const k = areaDamage(G, z.x, z.z, z.r, z.dmg, 'bingo', 12); if (k >= 7 && G._.rng() < 0.25) say(G, 'bark6', PRI.bark);
}
