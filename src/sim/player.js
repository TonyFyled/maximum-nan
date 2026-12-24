// Nan: scooter handling, dash, pickups, passives, and the kettle.
import { ULT_DUR } from '../core/state.js';
import { TAU, angDiff, clamp, damp } from '../core/rng.js';
import { len, emit, shake, hitstop, addZone } from './ctx.js';
import { say, PRI } from './voice.js';
import { hitEnemy, hitBoss, bossDamage, killEnemy, gainXp, healPlayer } from './combat.js';

export const BASE_SPD = 13, DASH_T = 0.32, DASH_SPD = 41;

/** passives -> multipliers. Call whenever passives change. */
export function applyPassives(G) {
  const S = G._, p = G.player, q = p.passives, was = p.maxHp;
  p.maxHp = 100 + 25 * (q.cardigan || 0); if (p.maxHp > was) p.hp += p.maxHp - was;
  S.moveMul = 1 + 0.1 * (q.slippers || 0); p.dash.max = 1.6 * (1 - 0.1 * (q.slippers || 0)); S.xpMul = 1 + 0.15 * (q.pension || 0); S.magR = 5 * (1 + 0.28 * (q.pension || 0));
  S.crit = 0.06 + 0.1 * (q.glasses || 0); S.baseDmg = (1 + 0.2 * (q.fruitcake || 0)); S.baseAspd = 1 + 0.14 * (q.strongtea || 0); S.regen = 0.35 + 0.15 * (q.cardigan || 0);
  refreshMuls(G);
}
export function refreshMuls(G) { const S = G._, p = G.player, m = p.maxNan > 0; S.dmgMul = S.baseDmg * G.combo.mult * (1 + 0.02 * (p.level - 1)); S.aspd = S.baseAspd * (m ? 2 : 1); S.big = m ? 1.5 : 1; }

export function updatePlayer(G, inp, dt) {
  const S = G._, p = G.player, d = p.dash;
  p.hurtT += dt; p.shootT += dt; p.inv = Math.max(0, p.inv - dt); if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + S.regen * dt);
  let mx = inp.mx || 0, mz = inp.mz || 0; const l = len(mx, mz); if (l > 1) { mx /= l; mz /= l; } const moving = l > 0.05, sp = BASE_SPD * S.moveMul * (p.maxNan > 0 ? 1.25 : 1);
  // dash
  if (d.cd > 0) d.cd = Math.max(0, d.cd - dt * (p.maxNan > 0 ? 2 : 1));
  if (inp.dash && d.cd <= 0 && d.t <= 0) {
    d.t = DASH_T; d.cd = d.max; d.ang = moving ? Math.atan2(mx, mz) : p.face; S.dashId++; S.dashHits = 0; p.inv = Math.max(p.inv, DASH_T + 0.14); emit(G, { type: 'dash', x: p.x, z: p.z, ang: d.ang });
  }
  if (d.t > 0) {
    d.t = Math.max(0, d.t - dt); const s = DASH_SPD * (0.75 + 0.25 * S.moveMul) * (p.maxNan > 0 ? 1.15 : 1) * (0.7 + 0.3 * (d.t / DASH_T)), k = 1 - Math.exp(-3 * dt);
    if (moving) d.ang += clamp(angDiff(d.ang, Math.atan2(mx, mz)), -2.4 * dt, 2.4 * dt);                        // a little steering mid-boost
    p.vx = Math.sin(d.ang) * s; p.vz = Math.cos(d.ang) * s; p.face += angDiff(p.face, d.ang) * Math.min(1, dt * 22 + k); dashPlough(G);
    if (d.t <= 0) { p.vx *= 0.55; p.vz *= 0.55; if (S.dashHits >= 9 && S.rng() < 0.3) say(G, 'bark5', PRI.bark); }
  } else {
    const k = moving ? 8.2 : 4.2; p.vx = damp(p.vx, mx * sp, k, dt); p.vz = damp(p.vz, mz * sp, k, dt);         // grip is finite on purpose: hard turns slide
    if (moving) p.face += angDiff(p.face, Math.atan2(mx, mz)) * Math.min(1, dt * 11); p.face = angDiff(0, p.face);
  }
  p.x += (p.vx + S.pullX) * dt; p.z += (p.vz + S.pullZ) * dt; S.pullX = S.pullZ = 0;
  // soft arena wall: the last 3 units push back, the edge itself is solid
  const r = len(p.x, p.z), R = G.arenaR; if (r > R - 3) { const nx = p.x / r, nz = p.z / r, q = (r - (R - 3)) / 3, out = p.vx * nx + p.vz * nz; if (out > 0) { p.vx -= nx * out * Math.min(1, q * q * dt * 30); p.vz -= nz * out * Math.min(1, q * q * dt * 30); } p.x -= nx * q * q * 9 * dt; p.z -= nz * q * q * 9 * dt; const r2 = len(p.x, p.z); if (r2 > R) { p.x *= R / r2; p.z *= R / r2; } }
  // aim: explicit, or stick with a nearby target for a moment so her torso doesn't flicker
  if (inp.aim != null) p.aim = inp.aim; else { const a = autoAim(G, dt); if (a != null) p.aim += angDiff(p.aim, a) * Math.min(1, dt * 16); else if (moving) p.aim += angDiff(p.aim, p.face) * Math.min(1, dt * 5); } p.aim = angDiff(0, p.aim);
}
function autoAim(G, dt) {
  const S = G._, p = G.player, b = G.boss; S.aimT -= dt; let t = null;
  if (S.aimUid >= 0) { const e = G.enemies[S.aimSlot]; if (e.alive && e.uid === S.aimUid && len(e.x - p.x, e.z - p.z) < 24) t = e; }
  if (!t || S.aimT <= 0) { t = S.grid.nearest(G.enemies, p.x, p.z, 26); S.aimT = 0.35; if (t) { S.aimUid = t.uid; S.aimSlot = t.slot; } else S.aimUid = -1; }
  if (b && b.state !== 'die' && (!t || len(t.x - p.x, t.z - p.z) > 6)) return Math.atan2(b.x - p.x, b.z - p.z);
  return t ? Math.atan2(t.x - p.x, t.z - p.z) : null;
}
function dashPlough(G) {
  const S = G._, p = G.player, n = S.grid.query(G.enemies, p.x + Math.sin(p.dash.ang) * 0.8, p.z + Math.cos(p.dash.ang) * 0.8, 2.3 * S.big, S.q0), pow = 34 * (1 + G.stage * 1.1) * (1 + G.loop * 2);
  for (let i = 0; i < n; i++) {
    const e = G.enemies[S.q0[i]]; if (e.dashId === S.dashId || !e.alive) continue; e.dashId = S.dashId; S.dashHits++; emit(G, { type: 'dashHit', x: e.x, z: e.z });
    const side = Math.sign((e.x - p.x) * Math.cos(p.dash.ang) - (e.z - p.z) * Math.sin(p.dash.ang)) || 1, a = p.dash.ang + side * 0.7;
    if (!e.elite && e.mass < 1.6) killEnemy(G, e, 'dash'); else hitEnemy(G, e, pow * 3, 'dash', Math.sin(a) * 34, Math.cos(a) * 34);
  }
  const b = G.boss; if (b && S.dashBoss !== S.dashId && len(b.x - p.x, b.z - p.z) < b.r + 1.4) { S.dashBoss = S.dashId; hitBoss(G, pow * 4, 'dash', p.x, p.z); emit(G, { type: 'dashHit', x: p.x, z: p.z }); shake(G, 0.2); }
}

// ---------- pickups ----------
export function updatePickups(G, dt) {
  const S = G._, p = G.player, R = S.magR, P = G.pickups, R2 = R * R * (p.level < 3 && !G.stage ? 3.2 : 1), drag = Math.exp(-5 * dt);
  for (let i = 0; i < P.length; i++) {
    const k = P[i]; if (!k.alive) continue; k.t += dt; const dx = p.x - k.x, dz = p.z - k.z, d2 = dx * dx + dz * dz;
    if (!k.mag) { if (k.vx || k.vz) { k.x += k.vx * dt; k.z += k.vz * dt; k.vx *= drag; k.vz *= drag; if (Math.abs(k.vx) + Math.abs(k.vz) < 0.05) k.vx = k.vz = 0; } if (d2 < R2 && k.t > 0.25) { k.mag = true; k.t = 0; const d = Math.sqrt(d2) || 1; k.vx = (-dx / d) * 7; k.vz = (-dz / d) * 7; } continue; }
    const d = Math.sqrt(d2) || 1, s = Math.min(16 + k.t * 60, 62), q = 1 - Math.exp(-14 * dt); k.vx += ((dx / d) * s - k.vx) * q; k.vz += ((dz / d) * s - k.vz) * q; k.x += k.vx * dt; k.z += k.vz * dt;   // hop away, then home in
    if (d < 1.5 || d < s * dt * 1.2) {
      const kind = k.kind; S.pk.give(k); emit(G, { type: 'pickup', kind, x: p.x, y: 1.2, z: p.z });
      if (kind === 'biscuit') { G.stats.biscuits++; healPlayer(G, 14 + p.maxHp * 0.1); } else if (kind === 'magnet') magnetAll(G); else gainXp(G, k.v);
    }
  }
}
export function magnetAll(G) { for (const k of G.pickups) if (k.alive && !k.mag) { k.mag = true; k.t = 0; } }

// ---------- the ultimate ----------
const SLOW = 0.7, LAST = 3.7;                 // real seconds: slow-mo until SLOW, then waves of destruction until LAST
export function startUlt(G) {
  const S = G._, p = G.player; p.ult = 0; p.ultT = ULT_DUR; p.ultVariant = Math.min(4, G.stage); S.ultN = 0; S.ultPow = 0; p.inv = Math.max(p.inv, 0.5); emit(G, { type: 'ult', variant: p.ultVariant }); say(G, 'ult' + (S.ultSay = ((S.ultSay ?? -1) + 1) % 3), PRI.cine); shake(G, 0.4);
}
export function updateUlt(G, rdt) {
  const S = G._, p = G.player; if (p.ultT <= 0) return; const was = ULT_DUR - p.ultT; p.ultT -= rdt; const t = ULT_DUR - p.ultT;
  if (was < SLOW && t >= SLOW) { shake(G, 1); for (const s of G.eshots) S.es.give(s); G.zones.length && G.zones.forEach((z) => { if (z.kind === 'danger') z.dead = true; }); }
  if (t > SLOW) {
    const W = 26, k = Math.floor(((Math.min(t, LAST) - SLOW) / (LAST - SLOW)) * W); let budget = 26;        // expanding golden-angle spiral of impacts
    while (S.ultN <= k && S.ultN < W) {
      const i = S.ultN++, a = i * 2.39996, r = i < 1 ? 0 : 6 + 30 * Math.sqrt(i / W), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, R = 9.5; emit(G, { type: 'ultHit', x, z });
      if (i % 5 === 0) emit(G, { type: 'explode', x, y: 1, z, r: 8, kind: 'ult' });
      const n = S.grid.query(G.enemies, x, z, R, S.q0); for (let j = 0; j < n; j++) { const e = G.enemies[S.q0[j]]; if (!e.alive) continue; if (e.elite) hitEnemy(G, e, (e.maxHp * 0.55) / S.dmgMul, 'ult'); else killEnemy(G, e, 'ult'); }
      const b = G.boss; if (b && b.hp > 0 && i % 2 === 0) bossDamage(G, b.maxHp * 0.013, 'ult', b.x + Math.sin(a) * b.r * 0.6, b.z + Math.cos(a) * b.r * 0.6, true);
    }
    // and a wavefront that guarantees nothing inside the radius survives, a few at a time so it ripples
    const wr = ((t - SLOW) / (LAST - SLOW)) * 46; for (let i = 0; i < G.enemies.length && budget > 0; i++) { const e = G.enemies[i]; if (e.alive && !e.elite && len(e.x - p.x, e.z - p.z) < wr) { budget--; if (budget % 6 === 0) emit(G, { type: 'ultHit', x: e.x, z: e.z }); killEnemy(G, e, 'ult'); } }
  }
  if (p.ultT <= 0) { p.ultT = 0; p.inv = Math.max(p.inv, 0.8); emit(G, { type: 'ultEnd' }); }
}
