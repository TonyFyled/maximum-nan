// Damage in both directions, death, loot, score, combo ranks.
import { RANKS } from '../core/data.js';
import { TAU, clamp } from '../core/rng.js';
import { len, evHit, emit, shake, hitstop } from './ctx.js';
import { say, PRI } from './voice.js';

// ---------- score: a plain double, on purpose ----------
export function addScore(G, v) {
  const was = G.score; G.score += v;
  if (!G._.inf && (G.score === Infinity || (G.score !== G.score && G.dmgScale > 1e306))) { G._.inf = true; if (was < Infinity || was !== was) { emit(G, { type: 'overflow', to: 'INFINITY' }); say(G, 'inf', PRI.big); shake(G, 0.5); } }
}

// ---------- hurting things ----------
/** dmg is a weapon's base damage; multipliers and crits are applied here. Returns true if it died. */
export function hitEnemy(G, e, dmg, w, kx = 0, kz = 0) {
  const S = G._; if (!e.alive || e.y > 14) return false;
  let d = dmg * S.dmgMul * (0.9 + S.rng() * 0.2); const crit = S.rng() < S.crit; if (crit) d *= 2.2;
  e.hp -= d; e.flash = 1; const im = 1 / e.mass; e.kx += kx * im; e.kz += kz * im; G.stats.dmg += d;
  evHit(G, e.x, e.y + e.rr, e.z, d, crit, w, false);
  if (e.hp <= 0) { killEnemy(G, e, w); return true; } return false;
}
export function hitBoss(G, dmg, w, x, z) {
  const b = G.boss, S = G._; if (!b || b.hp <= 0 || G.mode !== 'playing') return;
  let d = dmg * S.dmgMul * (0.9 + S.rng() * 0.2); const crit = S.rng() < S.crit; if (crit) d *= 2.2; if (b.state === 'stagger') d *= 1.35;
  S.bossAcc += d / b.maxHp; bossDamage(G, d * S.bossSoft, w, x, z, crit);
}
/** Compress build variance: damage-per-second relative to the par rate (a ~PAR second fight) is raised to the 0.4, so glass cannons still win faster and gentle builds still win. */
const PAR = 62;
export function paceBoss(G, dt) { const S = G._; if (dt <= 0) return; S.bossRate += (S.bossAcc / dt - S.bossRate) * (1 - Math.exp(-dt / 2.2)); S.bossAcc = 0; S.bossSoft = clamp(Math.pow(Math.max(S.bossRate * PAR, 0.05), -0.6), 0.02, 3); }
export function bossDamage(G, d, w, x, z, crit = false) {
  const b = G.boss, S = G._, final = b.id === 'heatdeath' && d >= b.hp;
  if (S.prewarming) { b.hp = Math.max(b.maxHp * 0.02, b.hp - d); return; }
  b.hp -= d; b.flash = Math.min(1, b.flash + 0.35); G.stats.dmg += d;
  if (G.combo.t < 1.5) G.combo.t = 1.5; if ((S.bossTick += 1) >= 5) { S.bossTick = 0; bumpCombo(G, 1); }
  if (final) { S.inf = true; G.score = Infinity; G.score = G.score - Infinity; G.dmgScale = Infinity; const n = G.score; evHit(G, b.x, b.y + 4, b.z, d, true, w, true); G.events[G.events.length - 1].show = n; emit(G, { type: 'overflow', to: 'NaN' }); say(G, 'nan', PRI.cine); }
  else { evHit(G, x, Math.max(2, b.y * 0.7), z, d, crit, w, true); addScore(G, d * 0.5 * G.combo.mult * G.dmgScale); }
  G.player.ult = Math.min(1, G.player.ult + (w === 'ult' ? 0 : (d / b.maxHp) * 1.25));
}
/** hit everything (boss included) inside a circle. `out` lets callers that are already walking q0 use their own scratch buffer. */
export function areaDamage(G, x, z, r, dmg, w, kb = 10, out = G._.q1) {
  const S = G._, n = S.grid.query(G.enemies, x, z, r, out); let kills = 0;
  for (let i = 0; i < n; i++) { const e = G.enemies[out[i]], dx = e.x - x, dz = e.z - z, d = len(dx, dz) || 1; if (hitEnemy(G, e, dmg, w, (dx / d) * kb, (dz / d) * kb)) kills++; }
  const b = G.boss; if (b && len(b.x - x, b.z - z) < r + b.r) hitBoss(G, dmg, w, x + (b.x - x) * 0.5, z + (b.z - z) * 0.5);
  return kills;
}

export function killEnemy(G, e, w) {
  const S = G._, p = G.player, c = G.combo; removeEnemy(G, e);
  G.stats.kills++; if (w === 'dash') G.stats.dashKills++;
  emit(G, { type: 'kill', x: e.x, y: e.y + e.rr, z: e.z, etype: e.type, elite: e.elite, w, r: e.rr });
  if (w === 'boss') return;                                                            // friendly fire from a boss entrance pays nothing
  if (w !== 'ult' || G.stats.kills % 3 === 0) bumpCombo(G, e.elite ? 10 : 1); addScore(G, e.pts * c.mult * G.dmgScale * (1 + G.loop));
  if (p.ultT <= 0 && w !== 'ult') p.ult = Math.min(1, p.ult + (e.elite ? 0.035 : 0.0016 + 0.0003 * e.xp));
  if (e.elite) {
    emit(G, { type: 'explode', x: e.x, y: 1.5, z: e.z, r: 5, kind: 'elite' }); hitstop(G, 0.07);
    const n = 8, v = Math.ceil(e.xp / n); for (let i = 0; i < n; i++) dropPickup(G, 'xpBig', e.x, e.z, v, 9);
    dropPickup(G, 'biscuit', e.x, e.z, 1, 6); if (S.rng() < 0.22) dropPickup(G, 'magnet', e.x, e.z, 1, 6);
  } else {
    dropPickup(G, e.xp >= 5 ? 'xpBig' : 'xp', e.x, e.z, e.xp, 2.5);
    const q = S.rng(); if (q < (p.hp < p.maxHp * 0.4 ? 0.016 : 0.0045)) dropPickup(G, 'biscuit', e.x, e.z, 1, 3); else if (q > 0.9993) dropPickup(G, 'magnet', e.x, e.z, 1, 3);
    if (e.d.arch === 'tank' || e.type === 'tank') S.booms.push({ x: e.x, z: e.z, r: e.rr + 2.6, dmg: e.maxHp * 0.16, t: 0.09 });
  }
}
/** take an enemy off the board without any reward or event */
export function removeEnemy(G, e) { const S = G._; if (!e.alive) return; S.en.give(e); S.count[e.type]--; if (e.zone) { e.zone.dead = true; e.zone = null; } }

/** delayed secondary explosions (kept out of the kill call so chains ripple instead of recursing) */
export function updateBooms(G, dt) {
  const B = G._.booms; let n = 0; const cnt = B.length;
  for (let i = 0; i < cnt; i++) { const b = B[i]; if ((b.t -= dt) > 0) { B[n++] = b; continue; } emit(G, { type: 'explode', x: b.x, y: 1.2, z: b.z, r: b.r, kind: 'shell' }); const q = G._.dmgMul; G._.dmgMul = 1; areaDamage(G, b.x, b.z, b.r, b.dmg, 'boom', 14, G._.q2); G._.dmgMul = q; }
  for (let i = cnt; i < B.length; i++) B[n++] = B[i]; B.length = n;
}

// ---------- loot ----------
export function dropPickup(G, kind, x, z, v = 1, scatter = 2) {
  const S = G._; const xp = kind === 'xp' || kind === 'xpBig';
  if (xp && S.pk.n < 90) {                                                             // carpet is getting thick: feed an existing gem instead
    for (let i = 0; i < 12; i++) { const k = G.pickups[(S.rng() * G.pickups.length) | 0]; if (k.alive && !k.mag && (k.kind === 'xp' || k.kind === 'xpBig')) { k.v += v; if (k.v >= 5) k.kind = 'xpBig'; return; } }
  }
  const k = S.pk.take(); if (!k) { if (xp) gainXp(G, v); return; }
  const a = S.rng() * TAU, s = S.rng() * scatter; k.kind = kind; k.x = x; k.z = z; k.y = 0.6; k.t = 0; k.mag = false; k.v = v; k.vx = Math.sin(a) * s * 2.2; k.vz = Math.cos(a) * s * 2.2;
}
export function gainXp(G, v) {
  const S = G._, p = G.player; p.xp += v * S.xpMul;
  while (p.xp >= p.xpNext) { p.xp -= p.xpNext; p.level++; p.xpNext = xpFor(p.level); if (S.autoLevel) G.pendingLevels++; }
}
/** xp needed to go from level L to L+1 */
export const xpFor = (L) => Math.round(Math.min(3.3 * L * L + 2 * L, 500) + 4 * Math.max(0, L - 12));

// ---------- Nan's turn to suffer ----------
export function hurtPlayer(G, dmg, x, z) {
  const S = G._, p = G.player; if (p.inv > 0 || p.dash.t > 0 || p.ultT > 0 || p.hp <= 0 || G.mode !== 'playing') return false;
  dmg *= 1 - 0.07 * (p.passives.cardigan || 0); if (p.maxNan > 0) dmg *= 0.12; if (S.god) dmg *= 0.3;
  dmg = Math.max(1, dmg); p.hp -= dmg; p.inv = p.maxNan > 0 ? 0.9 : 0.62; p.hurtT = 0; if (S.god) p.hp = Math.max(p.maxHp * 0.35, p.hp);
  const dx = p.x - x, dz = p.z - z, d = len(dx, dz) || 1; p.vx += (dx / d) * 9; p.vz += (dz / d) * 9;
  const n = S.grid.query(G.enemies, p.x, p.z, 4.5, S.q2); for (let i = 0; i < n; i++) { const e = G.enemies[S.q2[i]], ex = e.x - p.x, ez = e.z - p.z, l = len(ex, ez) || 1; e.kx += (ex / l) * 13 / e.mass; e.kz += (ez / l) * 13 / e.mass; }
  emit(G, { type: 'hurt', dmg }); G.combo.t = Math.max(0.6, G.combo.t - 0.8);
  if (p.hp <= 0) p.hp = 0; else if (S.hurtSay <= 0 && dmg > 5) { if (say(G, 'hurt0', PRI.bark)) S.hurtSay = 26; }
  return true;
}
export function healPlayer(G, v) { const p = G.player, was = p.hp; p.hp = Math.min(p.maxHp, p.hp + v); if (p.hp - was > 0.5) emit(G, { type: 'heal', amt: p.hp - was }); }

// ---------- combo ----------
export function bumpCombo(G, n) {
  const c = G.combo; c.n += n; c.t = c.max; if (c.n > c.best) c.best = c.n;
}
export function setRank(G, rank) {
  const c = G.combo, p = G.player; if (rank === c.rank) return; const up = rank > c.rank; c.rank = rank; c.mult = RANKS[rank].mult; emit(G, { type: 'rank', rank, name: RANKS[rank].name, up });
  if (up && rank === RANKS.length - 1) startMaxNan(G, 10); else if (up && rank === 5) say(G, 'rank5', PRI.react);
}
export function startMaxNan(G, secs) { const p = G.player, on = p.maxNan > 0; p.maxNan = secs; if (!on) { emit(G, { type: 'maxNan', on: true }); say(G, 'maxnan', PRI.big); shake(G, 0.5); hitstop(G, 0.12); } }
export function updateCombo(G, dt) {
  const c = G.combo, p = G.player;
  if (p.maxNan > 0) { p.maxNan -= dt; c.t = c.max; if (p.maxNan <= 0) { p.maxNan = 0; emit(G, { type: 'maxNan', on: false }); c.n = 0; setRank(G, 0); return; } }
  else if (c.t > 0 && (c.t -= dt) <= 0) { c.t = 0; c.n = 0; }
  let r = 0; while (r < RANKS.length - 1 && c.n >= RANKS[r + 1].n) r++; if (p.maxNan > 0) r = RANKS.length - 1; setRank(G, clamp(r, 0, RANKS.length - 1));
}
