// Wave director: keeps the crowd at a target size that climbs through the stage, and stages set pieces on top.
import { ENEMIES } from '../core/data.js';
import { TAU, clamp } from '../core/rng.js';
import { len, addZone } from './ctx.js';
import { spawnEnemy, march, around } from './enemies.js';

// [stage progress 0..1, target alive]
const POP0 = [[0, 16], [0.1, 34], [0.25, 75], [0.45, 145], [0.62, 240], [0.85, 335], [1, 370]];
const POP = [[0, 60], [0.12, 120], [0.3, 210], [0.5, 300], [0.75, 390], [1, 445]];
const curve = (T, u) => { for (let i = 1; i < T.length; i++) if (u <= T[i][0]) { const [a, x] = T[i - 1], [b, y] = T[i]; return x + ((y - x) * (u - a)) / (b - a); } return T[T.length - 1][1]; };
/** opts.crowd is a floor under the curve (trailer shots, screenshots) */
export const popTarget = (G, t = G.stageT) => Math.max(G._.crowd, curve(G.stage || G.loop ? POP : POP0, clamp(t / G.stageDef.dur, 0, 1)));

const CAP = { swarmer: 999, flyer: 70, ranged: 20, charger: 34, tank: 20, puller: 3 }, UNLOCK = [0, 0.1, 0.28, 0.48];
const WEIGHT = { swarmer: 1, flyer: 0.2, ranged: 0.055, charger: 0.075, tank: 0.04, puller: 0.012 };

/** SECOND CUP: she arrives fully armed, so every stage starts from the last stage's toughness and doubles per loop */
const loopMul = (G) => (G.loop ? (ENEMIES.wisp.hp / ENEMIES[G.stageDef.foes[0]].hp) * Math.pow(2, G.loop) : 1);

export function resetDirector(G) { const S = G._, r = S.rng; S.loopMul = loopMul(G); S.dir = { acc: 0, piece: G.stage || G.loop ? 7 : 16, elite: G.stage || G.loop ? 11 : 24, last: -1, refill: 0 }; r(); }

/** stage progress as far as the enemy mix is concerned: a forced crowd shows off the whole cast */
const mix = (G) => Math.max(G._.crowd ? 0.6 : 0, clamp(G.stageT / G.stageDef.dur, 0, 1));
const roomy = (G) => { const S = G._; return S.en.n > 26; };
function pickType(G, u) {
  const S = G._, F = G.stageDef.foes; let sum = 0; const w = S.wts || (S.wts = [0, 0, 0, 0]);
  for (let i = 0; i < 4; i++) { const a = ENEMIES[F[i]].arch; w[i] = (G.stage || G.loop ? u + 0.06 : u) >= UNLOCK[i] && (S.count[F[i]] || 0) < CAP[a] ? WEIGHT[a] : 0; if (i > 0 && w[i]) w[i] *= 0.8 + u * 0.7; sum += w[i]; }
  let q = S.rng() * sum; for (let i = 0; i < 4; i++) if ((q -= w[i]) <= 0) return F[i]; return F[0];
}
/** scatter a ready-made crowd (used when a sim is created mid-stage) */
export function populate(G, n) {
  const S = G._, u = mix(G); for (let i = 0; i < n && S.en.n > 20; i++) { const a = S.rng() * TAU, { x, z } = around(G, a, 8 + 21 * Math.sqrt(S.rng())); const e = spawnEnemy(G, pickType(G, u), x, z); if (e) { e.spawnT = 1; e.t = S.rng() * 4; } } G.enemiesAlive = S.en.used;
}

export function updateDirector(G, dt) {
  const S = G._, D = S.dir, p = G.player, u = mix(G), r = S.rng;
  if (G.boss) {                                                                          // boss fights: a trickle of small fry keeps the combo (and the kettle) alive
    const want = 26 + G.stage * 7 + G.boss.phase * 8; if (S.addBurst > 0) { S.addBurst--; const a = r() * TAU, q = around(G, a, r.range(19, 26)); spawnEnemy(G, G.stageDef.foes[r() < 0.8 ? 0 : 1], q.x, q.z); }
    D.acc += dt * (5 + G.stage * 1.2); while (D.acc >= 5) { D.acc -= 5; if (G.enemiesAlive < want) { const a = r() * TAU; for (let i = 0; i < 5; i++) { const q = around(G, a + r.range(-0.2, 0.2), r.range(24, 29)); spawnEnemy(G, G.stageDef.foes[r() < 0.78 ? 0 : 1], q.x, q.z); } } } return;
  }
  // "heat": the horde quietly toughens up while she is mopping the floor with it, and eases off when she is in trouble. An OVERKILL still buys ~15s of empty lawn.
  const target = popTarget(G), full = G.enemiesAlive / target, hp = p.hp / p.maxHp; if (G.stageT > 6 || S.crowd) { const k = hp < 0.4 ? -0.07 : S.crowd && full < 0.85 ? 0.35 * (0.95 - full) : full < 0.68 ? 0.085 * (0.68 - full) : full > 0.88 ? -0.12 * (full - 0.88) : 0; S.heat = clamp(S.heat * Math.exp(k * dt), 0.2, 1e6); }
  // trickle, in clumps, biased to where she is heading
  const lack = (G.stage || G.loop || S.crowd ? target : Math.min(target, 34 + G.stats.kills * 0.8)) - G.enemiesAlive, rate = clamp(lack * (S.crowd ? 0.7 : 0.27), 0, (S.crowd ? 90 : G.stage || G.loop ? 36 : 9) + u * (G.stage ? 45 : 58) + G.loop * 15) * (hp < 0.45 ? 0.35 : D.refill > 0 ? 2 : 1); D.refill = p.ultT > 0 ? 3 : D.refill - dt; D.acc = Math.min(40, D.acc + rate * dt);
  const clump = 5 + Math.floor(u * 8); while (D.acc >= clump) {
    D.acc -= clump; const v = len(p.vx, p.vz), a = v > 4 && r() < 0.6 ? Math.atan2(p.vx, p.vz) + r.range(-1.2, 1.2) : r() * TAU, near = !G.stage && G.stageT < 9 ? 17 : 24; const type = pickType(G, u), solo = ENEMIES[type].arch !== 'swarmer' && ENEMIES[type].arch !== 'flyer';
    for (let i = 0; i < clump; i++) { const q = around(G, a + r.range(-0.26, 0.26), near + r() * 6); spawnEnemy(G, solo && i > 0 ? G.stageDef.foes[0] : type, q.x, q.z); }
  }
  if (G.stageT > G.stageDef.dur - 4) return;                                             // let the last set piece breathe before the boss
  if ((D.elite -= dt) <= 0) { D.elite = 13.5 + r() * 3; elite(G, u); }
  if ((D.piece -= dt) <= 0) { D.piece = 10.5 + r() * 3 - G.loop; let k; do k = r.int(0, 3); while (k === D.last); D.last = k; if (roomy(G)) PIECES[k](G, u); }
}
function elite(G, u) {
  const S = G._, F = G.stageDef.foes, r = S.rng, a = r() * TAU, i = u < 0.2 ? 0 : r.int(0, u < 0.45 ? 2 : 3), q = around(G, a, 25), x = q.x, z = q.z, e = spawnEnemy(G, F[i], x, z, { elite: true }); if (!e) return;
  for (let k = 0; k < 12; k++) spawnEnemy(G, F[0], x + Math.sin((k / 12) * TAU) * 3.4, z + Math.cos((k / 12) * TAU) * 3.4);
}
const PIECES = [
  function ringAmbush(G, u) { const S = G._, p = G.player, n = 26 + Math.floor(u * 34), a0 = S.rng() * TAU; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU, x = p.x + Math.sin(a) * 19, z = p.z + Math.cos(a) * 19; if (len(x, z) > G.arenaR + 9) continue; const e = spawnEnemy(G, G.stageDef.foes[0], x, z); if (e) e.flank = 0.5; } },
  function stampede(G) {                                                                 // a wall of the heavy stuff thunders straight across the screen
    const S = G._, p = G.player, F = G.stageDef.foes, type = F.find((f) => ENEMIES[f].arch === 'charger' && ENEMIES[f].r > 1.2) || F.find((f) => ENEMIES[f].arch === 'charger') || F[0], d = ENEMIES[type], a = S.rng() * TAU, s = Math.sin(a), c = Math.cos(a), n = 7 + Math.min(3, G.stage), gap = d.r * 2.5, W = n * gap;
    addZone(G, { kind: 'danger', shape: 'line', x: p.x - s * 30, z: p.z - c * 30, ang: a, len: 60, w: W, dur: 1.5, dmg: 0, silent: true, march: true });
    for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * gap + (row ? gap / 2 : 0), e = spawnEnemy(G, row ? F[0] : type, p.x - s * (47 + row * 5) + c * o, p.z - c * (47 + row * 5) - s * o); if (e) march(e, a, 4.0, 21); } },
  function pincer(G, u) { const S = G._, a = S.rng() * TAU, n = 16 + Math.floor(u * 18); for (const q of [a, a + Math.PI]) for (let i = 0; i < n; i++) { const e = spawnEnemy(G, G.stageDef.foes[0], 0, 0); if (!e) return; const w = around(G, q + S.rng.range(-0.34, 0.34), 25 + (i % 4) * 1.8); e.x = w.x; e.z = w.z; e.flank = 0; e.spd *= 1.15; } },
  function flyby(G, u) {                                                                 // a V of flyers (or whatever is lightest) sweeps over, then turns back in
    const S = G._, p = G.player, F = G.stageDef.foes, type = F.find((f) => ENEMIES[f].arch === 'flyer') || F[0], a = S.rng() * TAU, s = Math.sin(a), c = Math.cos(a), n = 13 + Math.floor(u * 12); for (let i = 0; i < n; i++) { const k = i % 2 ? (i + 1) / 2 : -i / 2, back = Math.abs(k) * 1.7, e = spawnEnemy(G, type, p.x - s * (31 + back) + c * k * 2.1, p.z - c * (31 + back) - s * k * 2.1); if (e) march(e, a, 2.6, 19); } },
];
