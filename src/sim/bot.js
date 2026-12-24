// Attract-mode / trailer driver. Samples a fan of headings, scores each against everything that could hurt, and steers like someone enjoying themselves.
import { emptyInput } from '../core/state.js';
import { TAU, angDiff, clamp } from '../core/rng.js';
import { len, inZone } from './ctx.js';
import { bestCard } from './upgrades.js';
import { BASE_SPD } from './player.js';

const N = 20, NEAR = 90, SN = Array.from({ length: N }, (_, i) => Math.sin((i / N) * TAU)), CS = Array.from({ length: N }, (_, i) => Math.cos((i / N) * TAU));
export function resetBot(G) { G._.bot = { ang: G.player.face, vx: 0, vz: 0, cost: new Float64Array(N + 1), q: new Int16Array(G.enemies.length), dashT: 1.5, pickAt: 1.6, tick: 0, want: G.player.face, wob: 0, gx: 0, gz: 0, goalT: 0, out: emptyInput(), panic: 0, ultT: 0, spin: 1, spinT: 5 }; }

export function botInput(G) {
  const S = G._, B = S.bot, p = G.player, i = B.out, r = S.brng; i.dash = i.ult = i.skip = false; i.pick = -1; i.aim = null;
  if (G.mode === 'levelup') { if (G.modeT > B.pickAt) { i.pick = bestCard(G); B.pickAt = 1.35 + r() * 0.5; } return i; }
  if (G.mode !== 'playing') { i.mx = i.mz = 0; return i; }
  const dt = Math.max(0.001, G.dt || 1 / 60), b = G.boss && G.boss.state !== 'die' ? G.boss : null; B.dashT -= dt; B.goalT -= dt; if ((B.spinT -= dt) <= 0) { B.spinT = 5 + r() * 6; B.spin = -B.spin; }
  if (B.tick++ % 3 === 0) think(G, S, B, p, b, r);
  // steer: heading eases round (tight when something is about to hit), so lines are curves, not zigzags
  const urgent = B.panic > 3; B.ang += angDiff(B.ang, B.want) * Math.min(1, dt * (urgent ? 26 : 9)); const mag = B.still ? 0.15 : 1; i.mx = Math.sin(B.ang) * mag; i.mz = Math.cos(B.ang) * mag;
  if (B.dash) { B.dash = false; if (p.dash.cd <= 0 && p.dash.t <= 0) { i.dash = true; B.ang = B.dashAng; i.mx = Math.sin(B.ang); i.mz = Math.cos(B.ang); B.dashT = 1.4 + r() * 1.5; } }
  // the kettle: at once if there is an audience, and never held for more than two seconds
  if (p.ult >= 1 && p.ultT <= 0) { B.ultT += dt; if (B.ultT > 2 || p.hp < p.maxHp * 0.35 || (b ? b.state !== 'stagger' && b.hp > b.maxHp * 0.12 : B.ultT > 0.15 && S.grid.query(G.enemies, p.x, p.z, 22, B.q) >= 40)) i.ult = true; } else B.ultT = 0;
  return i;
}
function goal(G, S, B, p, b) {                                                            // something worth driving at: biscuits when hurt, magnets, otherwise the richest patch of xp
  let bs = 0; B.gx = B.gz = 0; const low = p.hp < p.maxHp * 0.7, P = G.pickups; for (let j = 0; j < P.length; j++) { const k = P[j]; if (!k.alive || k.mag) continue; const dx = k.x - p.x, dz = k.z - p.z, d = len(dx, dz); if (d > 34 || len(k.x, k.z) > G.arenaR - 2 || (b && len(k.x - b.x, k.z - b.z) < b.r + 4)) continue; const v = k.kind === 'biscuit' ? (low ? 60 : 4) : k.kind === 'magnet' ? 45 : Math.min(8, 1 + k.v), s = v / (6 + d); if (s > bs) { bs = s; B.gx = dx / (d || 1); B.gz = dz / (d || 1); } } B.gw = clamp(bs * (G.enemiesAlive < 60 ? 4 : 2.2), 0, 2.6);
}
function think(G, S, B, p, b, r) {
  const E = G.enemies, c = B.cost; if (B.goalT <= 0) { B.goalT = 0.3; goal(G, S, B, p, b); } const sp = BASE_SPD * S.moveMul, n = Math.min(NEAR * 2, S.grid.query(E, p.x, p.z, 13, B.q)), hurtSoon = p.inv < 0.25; let best = 0, bs = 1e9, dens = 0;
  const cur = Math.atan2(p.vx, p.vz), swirl = b ? Math.atan2(p.x - b.x, p.z - b.z) + B.spin * 1.25 : cur + B.spin * 0.35;
  const hole = G.zones.some((z) => z.shape === 'ring' && z.r > 40);                            // the one situation where parking is right: the safe circle of a collapse
  for (let k = 0; k <= N; k++) {
    const still = k === N, dx = still ? 0 : SN[k], dz = still ? 0 : CS[k]; let s = still ? (hole ? 0.4 : 1e6) : 0;
    // enemies: soft field at two look-ahead times
    for (let q = 0; q < n; q++) { const e = E[B.q[q]]; for (let h = 0; h < 2; h++) { const t = h ? 0.55 : 0.22, X = p.x + dx * sp * t - (e.x + e.vx * t), Z = p.z + dz * sp * t - (e.z + e.vz * t), R = e.rr + 1.15, d2 = X * X + Z * Z; if (d2 < R * R) s += (e.state === 'charge' ? 7 : 2.6) * (h ? 0.6 : 1); else if (d2 < 40) s += (h ? 0.35 : 0.22) * (R * R) / d2; } if (e.state === 'windup' && e.d.arch === 'charger') { const X = p.x + dx * 6 - e.x, Z = p.z + dz * 6 - e.z, a = X * e.sx + Z * e.sz, w = Math.abs(X * e.sz - Z * e.sx); if (a > 0 && a < 20 && w < e.rr + 1.4) s += 2.2; } }
    // bullets: swept closest approach
    for (let q = 0; q < G.eshots.length; q++) { const o = G.eshots[q]; if (!o.alive) continue; const X = p.x - o.x, Z = p.z - o.z; if (X * X + Z * Z > 260) continue; let vx = o.vx, vz = o.vz; if (o.h1 > 0) { const w = o.h1 - o.t; if (w > 0.75) { vx = vz = 0; } else { const a = o.aim ? Math.atan2(X, Z) : o.ang2; vx = Math.sin(a) * o.spd2 * 0.6; vz = Math.cos(a) * o.spd2 * 0.6; } } const rx = dx * sp - vx, rz = dz * sp - vz, vv = rx * rx + rz * rz || 1, t = clamp(-(X * rx + Z * rz) / vv, 0, 1.2), cx = X + rx * t, cz = Z + rz * t, d = Math.sqrt(cx * cx + cz * cz), R = o.r + 0.95; if (d < R) s += (7 + o.dmg * 0.2) * (1.35 - t) * 0.85; else if (d < R + 1.1) s += 1.1 * (1.3 - t); }
    // telegraphs and beams
    for (let q = 0; q < G.zones.length; q++) { const z = G.zones[q]; if (z.kind === 'bingo') continue; if (z.kind === 'pull') { if (!z.pull) { const d = len(p.x + dx * 6 - z.x, p.z + dz * 6 - z.z); s += clamp((z.r + 1 - d) / z.r, 0, 1) * 5; } continue; } const left = z.dur - z.t, heat = left < 0.35 ? 13 : left < 0.8 ? 8 : 4.2; if (z.shape === 'ring' && z.r2 > 0 && z.r > 40) { const D0 = len(p.x - z.x, p.z - z.z), D1 = len(p.x + dx * 3 - z.x, p.z + dz * 3 - z.z); if (D1 > z.r2 - 1.8) s += 6 + (D1 - D0) * 3.5; continue; } for (let h = 1; h < 4; h++) { const L = h * 2.6; if (inZone(z, p.x + dx * L, p.z + dz * L, 1)) s += heat * (h === 1 ? 0.5 : h === 2 ? 0.4 : 0.3); } }
    for (let q = 0; q < G.beams.length; q++) { const m = G.beams[q]; if (!m.hostile) continue; for (let h = 1; h < 4; h++) { const t = h * 0.22, a = m.ang + (m.spin + (m.track ? 0.25 * Math.sign(angDiff(m.ang, Math.atan2(p.x - m.x, p.z - m.z))) : 0)) * t, sn = Math.sin(a), cs = Math.cos(a), X = p.x + dx * sp * t - m.x, Z = p.z + dz * sp * t - m.z, al = X * sn + Z * cs, w = Math.abs(X * cs - Z * sn); if (al > -1 && al < m.len && w < m.w0 / 2 + 1.7) s += 9; else if (al > 0 && w < m.w0 / 2 + 4) s += 1.6; } }
    // boss spacing, walls, taste
    const X = p.x + dx * 5, Z = p.z + dz * 5; if (b) { const d = len(X - b.x, Z - b.z), lo = b.r + 5.5; if (d < lo) s += (lo - d) * 1.9; if (b.state === 'charge' || b.state === 'stomp' || b.state === 'bite') s += d < lo + 3 ? 1.2 : 0; if (d > 21) s += (d - 21) * 0.35; }
    const w = len(X, Z); if (!b && w > 30) s += (w - 30) * 0.14; if (w > G.arenaR - 9) s += (w - G.arenaR + 9) * 0.55; if (w > G.arenaR - 2) s += 5;
    if (!still) { s -= (dx * B.gx + dz * B.gz) * B.gw; s -= Math.cos(angDiff(B.ang, (k / N) * TAU)) * 1.05; s -= Math.cos(angDiff(swirl, (k / N) * TAU)) * (b ? 0.9 : 0.35); }
    c[k] = s; if (s < bs) { bs = s; best = k; }
  }
  for (let q = 0; q < n; q++) if (E[B.q[q]].rr < 1.5) dens++;
  B.panic = bs; B.still = best === N; if (!B.still) { const l = c[(best + N - 1) % N], m = c[(best + 1) % N], o = clamp((l - m) / Math.max(0.5, l + m - 2 * bs), -0.5, 0.5); B.want = ((best + o * 0.8) / N) * TAU; }
  // dash: to escape, or because there is a tidy line of idiots in front of her
  if (p.dash.cd <= 0 && p.dash.t <= 0) {
    const escape = bs > 6.5 && hurtSoon; if (escape || (B.dashT <= 0 && dens > 9)) { let da = -1, ds = escape ? 1e9 : -5; for (let k = 0; k < N; k++) { const dx = SN[k], dz = CS[k], X = p.x + dx * 12.5, Z = p.z + dz * 12.5; if (len(X, Z) > G.arenaR - 4) continue; let s = c[k] * (escape ? 0.25 : 0.1); let hit = 0; for (let q = 0; q < n; q++) { const e = E[B.q[q]], ex = e.x - p.x, ez = e.z - p.z, a = ex * dx + ez * dz, w = Math.abs(ex * dz - ez * dx); if (a > 0.5 && a < 12 && w < 2.4) hit++; if (len(e.x - X, e.z - Z) < e.rr + 2) s += 1; } if (!escape && hit < 6) continue; s -= hit * 0.55; if (b) { const d = len(X - b.x, Z - b.z); if (d < b.r + 5) s += 14; } for (const z of G.zones) if (z.kind === 'danger') { if (z.r > 40) { if (len(X - z.x, Z - z.z) > z.r2 - 1) s += z.dur - z.t < 0.6 ? 25 : 6; } else if (inZone(z, X, Z, 1)) s += z.dur - z.t < 0.7 ? 12 : 4; } for (const m of G.beams) if (m.hostile) { const sn = Math.sin(m.ang), cs = Math.cos(m.ang), al = (X - m.x) * sn + (Z - m.z) * cs, w = Math.abs((X - m.x) * cs - (Z - m.z) * sn); if (al > 0 && w < m.w0 / 2 + 2) s += 14; } for (let q = 0; q < G.eshots.length; q++) { const o = G.eshots[q]; if (o.alive && len(o.x + o.vx * 0.35 - X, o.z + o.vz * 0.35 - Z) < 2) s += 3; } if (s < ds) { ds = s; da = k; } }
      if (da >= 0) { B.dash = true; B.dashAng = (da / N) * TAU; } }
  }
}
