// The horde: spawning, six archetype brains, crowd separation, enemy bullets and telegraph zones.
import { ENEMIES } from '../core/data.js';
import { TAU, angDiff, clamp } from '../core/rng.js';
import { len, emit, shake, addZone, inZone, filterInPlace } from './ctx.js';
import { hurtPlayer, removeEnemy, hitEnemy } from './combat.js';
import { bingoStrike } from './weapons.js';

const MASS = { swarmer: 1, flyer: 0.8, ranged: 2, charger: 2.2, tank: 5, puller: 7 };
/** mode: 0 normal brain, 1 marching (formation: straight line along sx,sz for `st` seconds), 2 falling out of the sky */
export function spawnEnemy(G, type, x, z, o) {
  const S = G._, e = S.en.take(); if (!e) return null; const d = ENEMIES[type], el = !!(o && o.elite), r = S.rng;
  const u = Math.min(1, G.stageT / G.stageDef.dur), hpm = (1 + 0.45 * u) * S.heat * S.loopMul;
  e.type = type; e.uid = S.uid++; e.d = d; e.x = x; e.z = z; e.y0 = d.y; e.y = d.y; e.r = d.r; e.scale = el ? 1.8 : 1; e.rr = d.r * e.scale; e.elite = el; e.maxHp = e.hp = d.hp * hpm * (el ? 15 : 1);
  e.spd = d.spd * r.range(0.84, 1.16) * (el ? 0.85 : 1) * (1 + 0.12 * G.loop); e.dmg = d.dmg * (el ? 1.5 : 1) * (1 + 0.35 * G.loop); e.xp = el ? 14 + d.xp * 5 : d.xp; e.pts = (el ? 500 : 10) * d.xp; e.mass = MASS[d.arch] * (el ? 6 : 1);
  e.vx = e.vz = e.kx = e.kz = 0; e.rot = Math.atan2(G.player.x - x, G.player.z - z); e.flash = 0; e.t = 0; e.state = ''; e.spawnT = 0; e.ph = r() * TAU; e.cd = r.range(0.6, 2.6); e.st = 0; e.mode = 0; e.zone = null; e.bagT = e.doiT = 0; e.dashId = 0; e.zapId = 0; e.flank = r.range(-0.55, 0.55); e.sx = e.sz = 0; e.fall = 0;
  S.count[type] = (S.count[type] || 0) + 1; return e;
}
export function march(e, ang, secs, spd) { e.mode = 1; e.sx = Math.sin(ang); e.sz = Math.cos(ang); e.st = secs; e.spd = spd; e.rot = ang; e.state = 'charge'; }

export function updateEnemies(G, dt) {
  const S = G._, p = G.player, E = G.enemies, passive = G.mode !== 'playing'; let alive = 0, wind = 0; S.chargeGap -= dt;                       // at most a handful of chargers may telegraph at once, one after another
  const kd = Math.exp(-6 * dt); S.etok = Math.min(6 + G.stage * 2, S.etok + dt * (2.2 + G.stage * 0.9) * (G.boss ? 0.35 : 1));
  for (let i = 0; i < E.length; i++) {
    const e = E[i]; if (!e.alive) continue; alive++; e.t += dt; if (e.spawnT < 1) e.spawnT = Math.min(1, e.spawnT + dt * 3.2); if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 7); if (e.bagT > 0) e.bagT -= dt; if (e.doiT > 0) e.doiT -= dt;
    if (e.mode === 2) { e.fall += 60 * dt; e.y -= e.fall * dt; if (e.y <= e.y0) { e.y = e.y0; e.mode = 0; e.cd = 0.5; } continue; }
    let dx = p.x - e.x, dz = p.z - e.z, d = len(dx, dz) || 1; const arch = e.d.arch; let wx = 0, wz = 0, k = 7, face = true;
    if (e.mode === 1) {                                                                   // marching in formation
      wx = e.sx * e.spd; wz = e.sz * e.spd; k = 20; face = false; if ((e.st -= dt) <= 0) { e.mode = 0; e.state = ''; e.spd = e.d.spd * S.rng.range(0.84, 1.16); e.cd = 1.5; }
    } else {
      if (!e.elite && e.t > 2.5 && !passive && !G.boss && (dx > 28 || dx < -28 || dz > 27 || dz < -18)) { recycle(G, e); dx = p.x - e.x; dz = p.z - e.z; d = len(dx, dz) || 1; }
      const nx = dx / d, nz = dz / d;
      switch (arch) {
        case 'swarmer': { const f = d > 5 ? e.flank * Math.min(1, d / 16) : 0, hop = 0.82 + 0.3 * Math.sin(e.t * 7 + e.ph); wx = (nx + nz * f) * e.spd * hop; wz = (nz - nx * f) * e.spd * hop; break; }
        case 'flyer': { // carries momentum: overshoots, banks, comes back round
          k = 1.9; const s = Math.sin(e.t * 2.3 + e.ph) * 0.75; wx = (nx + nz * s) * e.spd * 1.25; wz = (nz - nx * s) * e.spd * 1.25; face = false; e.y = e.y0 + Math.sin(e.t * 3 + e.ph) * 0.4; break; }
        case 'tank': wx = nx * e.spd; wz = nz * e.spd; k = 4; break;
        case 'ranged': {
          const want = e.elite ? 13 : 12.5 + (e.uid % 5) * 1.3, q = clamp((d - want) / 3, -1, 1), o = (e.uid & 1 ? 1 : -1) * 0.55; wx = (nx * q + nz * o) * e.spd; wz = (nz * q - nx * o) * e.spd; k = 4; e.cd -= dt;
          if (e.state === 'windup') { wx *= 0.15; wz *= 0.15; if ((e.st -= dt) <= 0) { fire(G, e, nx, nz); e.state = 'fire'; e.st = 0.35; } } else if (e.state === 'fire') { if ((e.st -= dt) <= 0) e.state = ''; }
          else if (e.cd <= 0 && d < 24 && S.etok >= 1 && !passive) { S.etok -= e.elite ? 2 : 1; e.state = 'windup'; e.st = 0.6; e.cd = S.rng.range(2.6, 4.2) * (e.elite ? 0.6 : 1); } break;
        }
        case 'charger': {
          e.cd -= dt;
          if (e.state === 'windup') { wind++; k = 12; if (e.st > 0.22) { e.sx = nx; e.sz = nz; if (e.zone) { e.zone.ang = Math.atan2(nx, nz); e.zone.x = e.x; e.zone.z = e.z; } } if ((e.st -= dt) <= 0) { e.state = 'charge'; e.st = e.elite ? 0.95 : 0.75; e.zone = null; } }
          else if (e.state === 'charge') { const s = e.elite ? 31 : 25 + G.stage; wx = e.sx * s; wz = e.sz * s; k = 14; face = false; if ((e.st -= dt) <= 0) { e.state = ''; e.cd = S.rng.range(1.6, 3.2); } }
          else { wx = nx * e.spd; wz = nz * e.spd; if (e.cd <= 0 && d < 14 && d > 4 && !passive) { if (S.windups >= (G.stage ? 4 : 3) || S.chargeGap > 0) { e.cd = S.rng.range(0.15, 0.6); break; } S.windups++; S.chargeGap = 0.2; e.state = 'windup'; e.st = 0.72; e.sx = nx; e.sz = nz; if (e.rr >= 1.4) e.zone = addZone(G, { kind: 'danger', shape: 'line', x: e.x, z: e.z, ang: Math.atan2(nx, nz), len: e.elite ? 28 : 19, w: e.rr * 2, dur: 0.72, dmg: 0, silent: true, dead: false }); } } break;
        }
        case 'puller': {
          wx = nx * e.spd; wz = nz * e.spd; k = 2.5; e.cd -= dt; e.y = e.y0 + Math.sin(e.t * 1.6 + e.ph) * 0.3; const R = 9.5 * (e.elite ? 1.35 : 1);
          if (e.zone) { e.zone.x = e.x; e.zone.z = e.z; e.state = 'fire'; if (e.zone.dead || e.zone.t >= e.zone.dur) { e.zone = null; e.state = ''; e.cd = 2.6; } else if (d < R && !passive) { const f = (e.elite ? 8.5 : 6.4) * (1 - 0.45 * (d / R)); S.pullX -= nx * f; S.pullZ -= nz * f; } }
          else if (e.cd <= 0 && d < 17 && !passive) e.zone = addZone(G, { kind: 'pull', shape: 'circle', x: e.x, z: e.z, r: R, dur: 5.5, dmg: 0, silent: true, dead: false }); break;
        }
      }
      if (passive && d < 5) { wx *= -0.3; wz *= -0.3; }
    }
    const q = 1 - Math.exp(-k * dt); e.vx += (wx - e.vx) * q; e.vz += (wz - e.vz) * q; e.x += (e.vx + e.kx) * dt; e.z += (e.vz + e.kz) * dt; e.kx *= kd; e.kz *= kd;
    const m = 82; if (e.x > m) e.x = m; else if (e.x < -m) e.x = -m; if (e.z > m) e.z = m; else if (e.z < -m) e.z = -m;
    const fa = face ? Math.atan2(dx, dz) : Math.atan2(e.vx, e.vz); e.rot += angDiff(e.rot, fa) * Math.min(1, dt * (e.state === 'windup' ? 14 : 8));
    // contact
    const reach = e.rr + 0.75; if (d < reach && !passive) {
      const nx = dx / d, nz = dz / d; if (p.dash.t <= 0) { const o = (reach - d) * Math.min(1, dt * 14); e.x -= nx * o; e.z -= nz * o; if (e.spawnT >= 0.6 && hurtPlayer(G, e.dmg * (e.state === 'charge' ? 1.25 : 1), e.x, e.z)) { if (arch !== 'tank') { e.kx -= (nx * 9) / e.mass; e.kz -= (nz * 9) / e.mass; } } }
    }
  }
  G.enemiesAlive = alive; S.windups = wind;
}
/** left behind? Reappear ahead of her, just off-screen. New uid so renderers treat it as a new body. */
function recycle(G, e) {
  const S = G._, p = G.player, v = len(p.vx, p.vz), q = around(G, (v > 3 ? Math.atan2(p.vx, p.vz) : S.rng() * TAU) + S.rng.range(-1.5, 1.5), S.rng.range(24, 29)); if (e.zone) { e.zone.dead = true; e.zone = null; }
  e.x = q.x; e.z = q.z; e.uid = S.uid++; e.spawnT = 0; e.t = 0; e.state = ''; e.vx = e.vz = e.kx = e.kz = 0; e.cd = 1.2;
}
const P = { x: 0, z: 0 };
/** a point about `r` from Nan at angle a, squashed to hug the edge of what the gameplay camera sees (it looks from +z, so the near side is much closer), nudged back inside the slightly padded arena. Returns a shared object. */
export function around(G, a, r) {
  const p = G.player, R = G.arenaR + 9, s = Math.sin(a), c = Math.cos(a), k = 1 - 0.36 * Math.max(0, c); let x = p.x + s * r * 0.95, z = p.z + c * r * k; const l = len(x, z);
  if (l > R) { x *= R / l; z *= R / l; if (len(x - p.x, z - p.z) < 16) { x = p.x - s * r * 0.95; z = p.z - c * r * (1 - 0.36 * Math.max(0, -c)); } } P.x = x; P.z = z; return P;
}

// ---------- enemy bullets ----------
/** o: {r, scale, life, dmg, h0,h1,ang2|aim,spd2 (hang in the air from h0 to h1, then go), turn (rad/s), acc, vmax} */
export function eshoot(G, kind, x, z, ang, spd, o) {
  const s = G._.es.take(); if (!s) return null; s.kind = kind; s.x = x; s.z = z; s.y = o.y || 1.4; s.vx = Math.sin(ang) * spd; s.vz = Math.cos(ang) * spd; s.rot = ang; s.t = 0; s.life = o.life || 5; s.scale = o.scale || 1; s.r = (o.r || 0.45) * s.scale; s.dmg = o.dmg || 10;
  s.h0 = o.h0 || 0; s.h1 = o.h1 || 0; s.ang2 = o.ang2 ?? ang; s.spd2 = o.spd2 || spd; s.aim = !!o.aim; s.turn = o.turn || 0; s.acc = o.acc || 0; s.vmax = o.vmax || 99; return s;
}
function fire(G, e, nx, nz) {
  const S = G._, a = Math.atan2(nx, nz), el = e.elite, x = e.x + nx * e.rr, z = e.z + nz * e.rr, dmg = e.dmg; let kind;
  if (e.type === 'tank') { kind = 'shell'; const lead = clamp((G.player.vx * nz - G.player.vz * nx) * 0.03, -0.35, 0.35); for (let i = el ? -2 : 0; i <= (el ? 2 : 0); i++) eshoot(G, kind, x, z, a + lead + i * 0.24, 15, { dmg, scale: el ? 1.5 : 1.15, life: 2.6 }); }
  else if (e.type === 'ufo') { kind = 'plasma'; for (let i = -1; i <= 1; i++) eshoot(G, kind, x, z, a + i * 0.3, 12, { dmg, scale: el ? 1.6 : 1, life: 3 }); if (el) for (let i = 0; i < 10; i++) eshoot(G, kind, x, z, (i / 10) * TAU, 8, { dmg, life: 4 }); }
  else if (e.type === 'sunspot') { kind = 'ember'; const n = el ? 16 : 7; for (let i = 0; i < n; i++) eshoot(G, kind, x, z, a + (i / n) * TAU, 9.5, { dmg, scale: el ? 1.4 : 1, life: 3.4 }); }
  else { kind = 'quark'; if (el) { const q = S.rng() * TAU; for (let i = 0; i < 3; i++) hostileBeam(G, 'quasar', e.x, e.z, a + (i - 1) * 0.6, 34, 1.5, 0.75, 0.6, dmg, 0); } else for (let i = 0; i < 3; i++) eshoot(G, kind, x, z, a + S.rng.range(-0.05, 0.05), 11 + i * 2.6, { dmg, life: 3 }); }
  emit(G, { type: 'eshoot', kind, x, z });
}
/** telegraph line for `warn` seconds, then a damaging beam. src (optional) = object with x,z the beam sticks to; spin rad/s; track: turns toward Nan at that rate instead */
export function hostileBeam(G, kind, x, z, ang, len, w, warn, dur, dmg, spin = 0, src = null, track = 0) {
  return addZone(G, { kind: 'danger', shape: 'line', x, z, ang, len, w, dur: warn, dmg: 0, silent: true, dead: false, src, track: track * 0.8, beam: { kind, x, y: 1.9, z, ang, len, w: 0.05, t: 0, dur, hostile: true, ok: false, w0: w, dmg, spin, src, track, tick: 0, dead: false } });
}
export function updateHostileBeams(G, dt) {
  const p = G.player; for (const m of G.beams) {
    if (!m.hostile) continue; m.t += dt; if (m.src) { m.x = m.src.x; m.z = m.src.z; } if (m.track) m.ang += clamp(angDiff(m.ang, Math.atan2(p.x - m.x, p.z - m.z)), -m.track * dt, m.track * dt); m.ang += m.spin * dt;
    m.w = m.w0 * Math.max(0.05, Math.min(1, m.t / 0.12, (m.dur - m.t) / 0.18)); const s = Math.sin(m.ang), c = Math.cos(m.ang), dx = p.x - m.x, dz = p.z - m.z, a = dx * s + dz * c, q = dx * c - dz * s;
    if (a > 0 && a < m.len && Math.abs(q) < m.w / 2 + 0.35) hurtPlayer(G, m.dmg, p.x - c * Math.sign(q || 1), p.z + s * Math.sign(q || 1));
  }
}
export function updateEshots(G, dt) {
  const S = G._, p = G.player, A = G.eshots, R = G.arenaR + 14;
  for (let i = 0; i < A.length; i++) {
    const s = A[i]; if (!s.alive) continue; s.t += dt; s.life -= dt; if (s.life <= 0) { S.es.give(s); continue; }
    let f = 1; if (s.h1 > 0) { if (s.t >= s.h1) { if (s.aim) s.ang2 = Math.atan2(p.x - s.x, p.z - s.z); s.vx = Math.sin(s.ang2) * s.spd2; s.vz = Math.cos(s.ang2) * s.spd2; s.rot = s.ang2; s.h1 = 0; } else if (s.t >= s.h0) { f = Math.max(0, 1 - (s.t - s.h0) * 5); if (s.aim) s.rot += angDiff(s.rot, Math.atan2(p.x - s.x, p.z - s.z)) * Math.min(1, dt * 8); } }
    if (s.turn) { const c = Math.cos(s.turn * dt), q = Math.sin(s.turn * dt), vx = s.vx * c + s.vz * q; s.vz = s.vz * c - s.vx * q; s.vx = vx; s.rot += s.turn * dt; }
    if (s.acc) { const v = len(s.vx, s.vz) || 1, n = clamp(v + s.acc * dt, 1, s.vmax) / v; s.vx *= n; s.vz *= n; }
    s.x += s.vx * f * dt; s.z += s.vz * f * dt; const dx = s.x - p.x, dz = s.z - p.z, q = s.r * 0.8 + 0.5;
    if (dx * dx + dz * dz < q * q) { if (p.dash.t > 0) continue; if (hurtPlayer(G, s.dmg, s.x, s.z) || p.maxNan > 0) S.es.give(s); } else if (s.x * s.x + s.z * s.z > R * R) S.es.give(s);
  }
}

// ---------- zones: telegraphs that resolve ----------
export function updateZones(G, dt) {
  const S = G._, Z = G.zones, cnt = Z.length, p = G.player;
  for (let i = 0; i < cnt; i++) {
    const z = Z[i]; if (z.dead) continue; z.t += dt; if (z.src) { z.x = z.src.x; z.z = z.src.z; } if (z.track) z.ang += clamp(angDiff(z.ang, Math.atan2(p.x - z.x, p.z - z.z)), -z.track * dt, z.track * dt);
    if (z.kind === 'pull' && z.pull) { const dx = z.x - p.x, dz = z.z - p.z, d = len(dx, dz) || 1; const f = z.pull * clamp((d - 9) / 9, 0, 1); if (d < z.r) { S.pullX += (dx / d) * f; S.pullZ += (dz / d) * f; } }
    if (z.t < z.dur) continue; z.dead = true;
    if (z.beam) { z.beam.x = z.x; z.beam.z = z.z; z.beam.ang = z.ang; G.beams.push(z.beam); }
    if (z.kind === 'bingo') { bingoStrike(G, z); continue; } if (z.silent) continue;
    if (z.dmg > 0 && inZone(z, p.x, p.z, z.shape === 'ring' ? -0.3 : 0.2)) hurtPlayer(G, z.dmg, z.x, z.z);
    land(G, z);
  }
  filterInPlace(Z, (z) => !z.dead);
}
function land(G, z) {
  const S = G._; let x = z.x, zz = z.z, r = z.r; if (z.shape === 'line') { x += Math.sin(z.ang) * z.len * 0.5; zz += Math.cos(z.ang) * z.len * 0.5; r = Math.max(4, z.w); }
  if (z.final && G.boss) { emit(G, { type: 'slam', x: G.boss.x, z: G.boss.z, r: 34 }); return; }
  if (z.fx === 'small') emit(G, { type: 'explode', x, y: 0.8, z: zz, r, kind: 'shell' }); else emit(G, { type: 'slam', x, z: zz, r: z.shape === 'ring' ? Math.min(z.r, 24) : r });
  if (z.rocks) { const q = z.rocks, a0 = q.a ?? S.rng() * TAU; for (let i = 0; i < q.n; i++) eshoot(G, q.kind, x, zz, a0 + (i / q.n) * TAU, q.spd, { dmg: q.dmg, scale: q.scale || 1, life: q.life || 5 }); emit(G, { type: 'eshoot', kind: q.kind, x, z: zz }); }
  if (z.adds) for (let i = 0; i < z.adds; i++) spawnEnemy(G, z.addType || G.stageDef.foes[0], x + S.rng.range(-1, 1), zz + S.rng.range(-1, 1));
}
export function clearHostiles(G) { const S = G._; for (const s of G.eshots) S.es.give(s); for (const m of G.beams) if (m.hostile) m.dead = true; for (const z of G.zones) if (z.kind !== 'bingo') z.dead = true; filterInPlace(G.beams, (m) => !m.dead); filterInPlace(G.zones, (z) => !z.dead); }
export { removeEnemy };
