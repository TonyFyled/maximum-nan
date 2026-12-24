// Five bosses. Each attack is a small script: {dur(phase), start, tick}. boss.state is the attack name, boss.wind climbs 0->1 on every wind-up and holds at 1 while the attack is live.
import { BOSSES, STAGES } from '../core/data.js';
import { TAU, angDiff, clamp, damp } from '../core/rng.js';
import { len, emit, shake, hitstop, addZone } from './ctx.js';
import { hurtPlayer, killEnemy, paceBoss } from './combat.js';
import { eshoot, hostileBeam, spawnEnemy, clearHostiles } from './enemies.js';

export function makeBoss(G) {
  const S = G._, id = STAGES[G.stage].boss, d = BOSSES[id], p = G.player; let x = p.x * 0.55, z = p.z * 0.55 - 23; const r = len(x, z), R = G.arenaR - 12; if (r > R) { x *= R / r; z *= R / r; }
  if (len(x - p.x, z - p.z) < 17) { const a = Math.atan2(-p.x, -p.z); x = p.x + Math.sin(a) * 22; z = p.z + Math.cos(a) * 22; }
  const hp = G.loop ? BOSSES.heatdeath.hp * Math.pow(2, G.loop) : d.hp;
  G.boss = { id, x, y: d.y, z, rot: Math.atan2(p.x - x, p.z - z), hp, maxHp: hp, phase: 0, state: 'enter', t: 0, dur: 5.5, wind: 0, flash: 0, r: d.r, h: d.h, seed: S.rng.int(1, 9999), vx: 0, vz: 0, bag: [], k: 0, n: 0, a: 0, x0: 0, z0: 0, tx: 0, tz: 0, c: 0, dirs: 1, last: '', y0: d.y };
  S.bossRate = 1 / 46; S.bossAcc = 0; S.bossSoft = 1; emit(G, { type: 'bossIntro', id }); return G.boss;
}
const toP = (G, b) => Math.atan2(G.player.x - b.x, G.player.z - b.z);
const setWind = (b, t, warn) => { b.wind = clamp(t / warn, 0, 1); };
/** where Nan will be in `s` seconds, kept inside the arena */
function lead(G, s, pad = 6) { const p = G.player; let x = p.x + p.vx * s, z = p.z + p.vz * s; const r = len(x, z), R = G.arenaR - pad; if (r > R) { x *= R / r; z *= R / r; } return [x, z]; }
/** true on each new multiple of `iv` (first at t=0+at); b.k counts them */
function beat(b, iv, at = 0, max = 1e9) { if (b.k < max && b.t >= at + b.k * iv) { b.k++; return true; } return false; }
const ring = (G, kind, x, z, n, spd, a0, o) => { for (let i = 0; i < n; i++) eshoot(G, kind, x, z, a0 + (i / n) * TAU, spd, o); };
const shot = (G, kind, b) => emit(G, { type: 'eshoot', kind, x: b.x, z: b.z });
const D = (G, v) => v * (1 + 0.35 * G.loop);

/** Leap/lunge onto a marked circle, `n` times, `cyc` seconds each: shared by stomp and bite */
function pounce(G, b, dt, { n, cyc, warn, r, dmg, arc, rocks, ld }) {
  const i = Math.min(n - 1, Math.floor(b.t / cyc)), q = b.t - i * cyc; if (b.t < n * cyc && b.k <= i) { b.k = i + 1; [b.tx, b.tz] = lead(G, ld, 4); b.x0 = b.x; b.z0 = b.z; addZone(G, { kind: 'danger', shape: 'circle', x: b.tx, z: b.tz, r, dur: warn, dmg: D(G, dmg), rocks: { ...rocks, dmg: D(G, rocks.dmg) } }); b.n = 0; }
  setWind(b, q, warn); const f = clamp((q - warn * 0.45) / (warn * 0.55), 0, 1), e = f * f * (3 - 2 * f); if (q < warn) { b.x = b.x0 + (b.tx - b.x0) * e; b.z = b.z0 + (b.tz - b.z0) * e; b.y = b.y0 + arc * Math.sin(f * Math.PI); } else { b.y = b.y0; if (!b.n) { b.n = 1; shake(G, 0.35); hitstop(G, 0.05); } }
}

const ATK = {
  // ---------------- GNOMEZILLA ----------------
  stomp: { dur: (f) => [1, 2, 3][f] * 1.55 + 0.5, tick(G, b, dt, f) { pounce(G, b, dt, { n: f + 1, cyc: 1.55, warn: 1.15, r: 7 + f * 0.6, dmg: 20, arc: 13, ld: 0.3, rocks: { kind: 'rock', n: 10 + f * 4, spd: 9, dmg: 10, life: 4 } }); } },
  rod: { dur: (f) => [2.9, 3.3, 4.2][f], tick(G, b, dt, f) {   // casts the rod: lane after lane slapped into the lawn
    setWind(b, b.t, 1.05); const line = (a, warn) => addZone(G, { kind: 'danger', shape: 'line', x: b.x, z: b.z, ang: a, len: 44, w: 4.4, dur: warn, dmg: D(G, 16) });
    if (f === 2) { if (b.k === 0) { b.dirs = G._.rng.sign(); b.a = toP(G, b) - b.dirs * 1.0; } if (beat(b, 0.2, 0, 14)) line(b.a + b.dirs * (b.k - 1) * 0.24, 1.05); }
    else if (beat(b, 0.75, 0, 3)) { const a = toP(G, b); line(a, 1.05); if (f === 1) { line(a - 0.5, 1.05); line(a + 0.5, 1.05); } } } },
  gnomes: { dur: () => 2.6, tick(G, b, dt, f) {                // raining gnomes
    setWind(b, b.t, 0.9); if (beat(b, 0.13, 0.35, 8 + f * 5)) { const S = G._, a = S.rng() * TAU, r = b.k % 4 === 0 ? 0 : S.rng.range(4, 15), [x, z] = b.k % 4 === 0 ? lead(G, 0.5) : [G.player.x + Math.sin(a) * r, G.player.z + Math.cos(a) * r]; addZone(G, { kind: 'danger', shape: 'circle', x, z, r: 2.9, dur: 1.05, dmg: D(G, 12), fx: 'small', adds: 3, addType: 'gnome' }); } } },
  // ---------------- BIG BENJAMIN ----------------
  hands: { dur: (f) => [4.8, 5.2, 5.6][f], tick(G, b, dt, f) {  // every tick, the hands strike the next hour. Run with the clock, or cut through behind it
    const iv = [0.42, 0.34, 0.27][f]; setWind(b, b.t, 1.0); if (b.k === 0) { b.dirs = G._.rng.sign(); b.a = Math.round((toP(G, b) - b.dirs * 1.05) / (TAU / 12)) * (TAU / 12); }
    if (b.t < b.dur - 1.2 && beat(b, iv)) { const i = b.k - 1, a = b.a + b.dirs * i * (TAU / 12), z = (ang, len, w) => addZone(G, { kind: 'danger', shape: 'line', x: b.x, z: b.z, ang, len, w, dur: 1.0, dmg: D(G, 16) }); z(a, 50, 4.2); if (f >= 1) z(a + Math.PI, 50, 4.2); if (i % 3 === 0) z(b.a - b.dirs * i * (TAU / 24) + Math.PI * 0.5, 22, 7); } } },
  bong: { dur: (f) => [2.7, 3.9, 5.1][f], tick(G, b, dt, f) {   // sound waves: rings detonate outward, step into the one that just went off
    const cyc = 1.2, i = Math.min(f + 1, Math.floor(b.t / cyc)); setWind(b, b.t - i * cyc, 0.85);
    if (beat(b, cyc, 0, f + 2)) { const W = 7.5; for (let q = 0; q < 6; q++) if ((q + b.k) % 2) addZone(G, { kind: 'danger', shape: q ? 'ring' : 'circle', x: b.x, z: b.z, r: (q + 1) * W, r2: q * W, dur: 0.95 + q * 0.05, dmg: D(G, 17), fx: q > 1 ? 'small' : '' }); shake(G, 0.15); }
    if (b.n < b.k && b.t > (b.k - 1) * cyc + 0.95) { b.n = b.k; ring(G, 'numeral', b.x, b.z, 12, 9.5, (b.k * TAU) / 24, { dmg: D(G, 11), scale: 1.4, life: 5 }); shot(G, 'numeral', b); shake(G, 0.45); } } },
  charge: { dur: (f) => (f + 1) * 1.75 + 0.6, tick(G, b, dt, f) {
    const cyc = 1.75, warn = 0.95, go = 0.5, i = Math.min(f, Math.floor(b.t / cyc)), q = b.t - i * cyc; setWind(b, q, warn);
    if (b.t < (f + 1) * cyc && b.k <= i) { b.k = i + 1; const [x, z] = lead(G, 0.35, 5), a = Math.atan2(x - b.x, z - b.z), L = Math.min(len(x - b.x, z - b.z) + 11, 46); b.a = a; b.x0 = b.x; b.z0 = b.z; b.tx = b.x + Math.sin(a) * L; b.tz = b.z + Math.cos(a) * L; const r = len(b.tx, b.tz), R = G.arenaR - 4; if (r > R) { b.tx *= R / r; b.tz *= R / r; } addZone(G, { kind: 'danger', shape: 'line', x: b.x, z: b.z, ang: a, len: L + 3, w: 9, dur: warn, dmg: 0, silent: true, beam: null }); b.n = 0; }
    b.rot = b.a; if (q >= warn && q < warn + go) { const e = (q - warn) / go; b.x = b.x0 + (b.tx - b.x0) * e; b.z = b.z0 + (b.tz - b.z0) * e; b.hot = true; } else { b.hot = false; if (q >= warn + go && !b.n) { b.n = 1; b.x = b.tx; b.z = b.tz; emit(G, { type: 'slam', x: b.x, z: b.z, r: 9 }); ring(G, 'numeral', b.x, b.z, 8 + f * 4, 10, b.a, { dmg: D(G, 11), scale: 1.4, life: 4 }); shot(G, 'numeral', b); shake(G, 0.4); } } } },
  // ---------------- THE MOON ----------------
  bite: { dur: (f) => [1, 2, 3][f] * 1.5 + 0.55, tick(G, b, dt, f) { pounce(G, b, dt, { n: f + 1, cyc: 1.5, warn: 1.12, r: 8.6, dmg: 24, arc: -3.5, ld: 0.35, rocks: { kind: 'rock', n: 12 + f * 4, spd: 9.5, dmg: 13, scale: 1.2, life: 4.5 } }); } },
  tides: { dur: (f) => [5.4, 6, 6.6][f], tick(G, b, dt, f) {    // drags Nan in while walls of moon rock roll across the arena; one gap each
    setWind(b, b.t, 1.0); const S = G._, p = G.player; if (b.k === 0) { addZone(G, { kind: 'pull', shape: 'circle', x: b.x, z: b.z, r: 34, dur: b.dur - 0.4, pull: 3.6 + f * 0.6, silent: true, src: b }); b.a = Math.round(S.rng() * 4) * (TAU / 4); }
    if (b.t < b.dur - 1.6 && beat(b, [1.6, 1.45, 1.3][f], 0.5)) { b.a += (TAU / 4) * (f ? S.rng.sign() : 2 * S.rng.sign()); const a = b.a, sx = Math.sin(a), sz = Math.cos(a), gap = Math.round(S.rng.range(-2, 2)), sp = 2.7; for (let i = -10; i <= 10; i++) { if (i >= gap - 1 && i <= gap + 2) continue; eshoot(G, 'rock', p.x - sx * 27 + sz * i * sp, p.z - sz * 27 - sx * i * sp, a, 10.5, { dmg: D(G, 13), scale: 1.35, life: 5 }); } shot(G, 'rock', b); shake(G, 0.12); } } },
  craters: { dur: (f) => [3.6, 4, 4.4][f], tick(G, b, dt, f) {  // meteor shower
    setWind(b, b.t, 0.9); const S = G._; if (b.t < b.dur - 1.3 && beat(b, [0.13, 0.1, 0.08][f], 0.25)) { const aimd = b.k % 6 === 0, a = S.rng() * TAU, r = 3 + 15 * Math.sqrt(S.rng()), [x, z] = aimd ? lead(G, 0.55) : [G.player.x + Math.sin(a) * r, G.player.z + Math.cos(a) * r]; addZone(G, { kind: 'danger', shape: 'circle', x, z, r: aimd ? 4.2 : 3.1, dur: 1.1, dmg: D(G, 16), fx: 'small', rocks: aimd && f ? { kind: 'rock', n: 5 + f, spd: 8, dmg: D(G, 12), life: 2.5 } : null }); } } },
  // ---------------- THE SUN ----------------
  flare: { dur: (f) => [5.1, 5.4, 5.8][f], tick(G, b, dt, f) {  // rotating solar flares: walk with them
    setWind(b, b.t, 1.25); const n = f + 2; if (b.k === 0) { b.k = 1; b.dirs = G._.rng.sign(); const a = toP(G, b) + Math.PI / n; for (let i = 0; i < n; i++) hostileBeam(G, 'flare', b.x, b.z, a + (i / n) * TAU, 62, 3.4, 1.25, b.dur - 1.7, D(G, 18), b.dirs * [0.4, 0.46, 0.5][f], b); }
    if (b.t > 1.4 && b.t < b.dur - 0.6 && b.t > b.c) { b.c = b.t + [0.7, 0.55, 0.45][f]; const a = toP(G, b); for (let i = -1; i <= 1; i++) eshoot(G, 'fireball', b.x, b.z, a + i * 0.28, 9.5, { dmg: D(G, 13), scale: 1.2, life: 5 }); shot(G, 'fireball', b); } } },
  spots: { dur: (f) => [4.6, 5, 5.4][f], tick(G, b, dt, f) {    // pinwheels of fire, plus eruptions underfoot
    setWind(b, b.t, 0.9); const arms = 3 + f; if (b.k === 0) { b.dirs = G._.rng.sign(); b.a = G._.rng() * TAU; }
    if (b.t < b.dur - 0.7 && beat(b, [0.17, 0.16, 0.16][f], 0.9)) { b.a += b.dirs * 0.17; ring(G, 'fireball', b.x, b.z, arms, 8.6, b.a, { dmg: D(G, 13), scale: 1.25, life: 5 }); if (f === 2 && b.k % 2) ring(G, 'fireball', b.x, b.z, 3, 6.5, -b.a * 1.3, { dmg: D(G, 13), scale: 1.05, life: 5.5 }); if (b.k % 3 === 0) shot(G, 'fireball', b); }
    if (b.t > b.c && b.t < b.dur - 1.2) { b.c = b.t + 0.95 - f * 0.15; const [x, z] = lead(G, 0.5); addZone(G, { kind: 'danger', shape: 'circle', x, z, r: 4.4, dur: 1.05, dmg: D(G, 17), fx: 'small' }); } } },
  shades: { dur: (f) => [4.6, 4.9, 5.4][f], tick(G, b, dt, f) { // puts them on. Looks at you.
    setWind(b, b.t, 1.4); if (b.k === 0) { b.k = 1; const a = toP(G, b), o = (ang, w, tr, sp) => hostileBeam(G, 'shades', b.x, b.z, ang, 64, w, 1.4, b.dur - 2, D(G, 24), sp, b, tr); if (f < 2) o(a, 8 + f, [0.42, 0.52][f], 0); else { o(a + 0.62, 5.5, 0, -0.16); o(a - 0.62, 5.5, 0, 0.16); o(a + Math.PI, 7, 0, 0.45); } }
    b.rot += angDiff(b.rot, toP(G, b)) * Math.min(1, dt * 2); if (b.t > 1.7 && b.t < b.dur - 0.8 && b.t > b.c) { b.c = b.t + [1.1, 0.85, 0.7][f]; ring(G, 'fireball', b.x, b.z, 14 + f * 3, 8, b.t * 3, { dmg: D(G, 13), scale: 1.1, life: 5 }); shot(G, 'fireball', b); } } },
  // ---------------- THE HEAT DEATH OF THE UNIVERSE ----------------
  freeze: { dur: (f) => [5.2, 5.6, 6.2][f], tick(G, b, dt, f) { // time stops: shards hang in the air, then all go at once
    setWind(b, b.t, 0.9); const S = G._, p = G.player; if (b.t < b.dur - 2.0 && beat(b, [1.05, 0.95, 0.85][f], 0.35)) {
      const o = { dmg: D(G, 15), scale: 1.25, life: 5.5 }; if (b.k % 2) { const n = 26, gap = S.rng.int(0, n - 1), R = 15.5; for (let i = 0; i < n; i++) { const q = (i - gap + n) % n; if (q < 5) continue; const a = (i / n) * TAU; eshoot(G, 'shard', p.x + Math.sin(a) * R, p.z + Math.cos(a) * R, a + Math.PI, 0.01, { ...o, h0: 0, h1: 1.0, ang2: a + Math.PI, spd2: 9.5, life: 3.4 }); } }
      else { const n = 18 + f * 5, a0 = S.rng() * TAU; for (let i = 0; i < n; i++) eshoot(G, 'shard', b.x, b.z, a0 + (i / n) * TAU, 13 + (i % 3) * 4, { ...o, h0: 0.75, h1: 1.5 + (i % 3) * 0.18, aim: true, spd2: 13 }); } shot(G, 'shard', b); } } },
  entropy: { dur: (f) => [5.4, 6, 6.6][f], tick(G, b, dt, f) {  // the flower: counter-rotating spirals that bloom
    setWind(b, b.t, 0.9); if (b.k === 0) { b.dirs = G._.rng.sign(); b.a = G._.rng() * TAU; } if (b.t < b.dur - 0.7 && beat(b, [0.2, 0.19, 0.19][f], 0.9)) {
      b.a += b.dirs * 0.13; const o = { dmg: D(G, 14), scale: 1.15, life: 4.8 }; ring(G, 'shard', b.x, b.z, 4 + (f > 0 ? 1 : 0), 8.2, b.a, { ...o, turn: b.dirs * 0.22 }); if (b.k % 2) ring(G, 'shard', b.x, b.z, 4 + f, 7.2, -b.a * 1.15, { ...o, turn: -b.dirs * 0.3 });
      if (b.k % 9 === 0) ring(G, 'shard', b.x, b.z, 16 + f * 4, 5, b.a, { ...o, acc: 6, vmax: 14, scale: 0.95 }); if (b.k % 3 === 0) shot(G, 'shard', b); } } },
  collapse: { dur: (f) => [3.4, 5.9, 8.4][f], tick(G, b, dt, f) { // everything ends, except one small warm circle
    const cyc = 2.5, i = Math.min(f, Math.floor(b.t / cyc)), warn = 2.05 - f * 0.1; setWind(b, b.t - i * cyc, warn); if (b.t < (f + 1) * cyc && beat(b, cyc, 0, f + 1)) { const S = G._, p = G.player; let a = S.rng() * TAU, x = 0, z = 0; for (let q = 0; q < 12; q++, a += 1.1) { const r = 10 + f; x = p.x + Math.sin(a) * r; z = p.z + Math.cos(a) * r; if (len(x, z) < G.arenaR - 8 && len(x - b.x, z - b.z) > b.r + 4) break; } addZone(G, { kind: 'danger', shape: 'ring', x, z, r: 70, r2: 7 - f * 0.4, dur: warn, dmg: D(G, 30), final: true }); b.n = 0; }
    if (!b.n && b.t - i * cyc > warn) { b.n = 1; shake(G, 0.8); hitstop(G, 0.08); ring(G, 'shard', b.x, b.z, 20 + f * 4, 8.5, b.t, { dmg: D(G, 14), scale: 1.2, life: 4.5 }); shot(G, 'shard', b); } } },
};

function next(G, b) {
  const S = G._, A = BOSSES[b.id].attacks, d = len(b.x - G.player.x, b.z - G.player.z);
  if (b.state !== 'move' && b.state !== 'idle' || (b.state === 'idle' && d > 30)) { b.state = d > 14 ? 'move' : 'idle'; b.t = 0; b.dur = (d > 24 ? 1.5 : 0.85) - b.phase * 0.15; b.wind = 0; return; }
  if (!b.bag.length) { b.bag = A.slice(); for (let i = b.bag.length - 1; i > 0; i--) { const j = S.rng.int(0, i), q = b.bag[i]; b.bag[i] = b.bag[j]; b.bag[j] = q; } if (b.bag[b.bag.length - 1] === b.last) b.bag.reverse(); }
  const at = b.bag.pop(); b.last = at; b.state = at; b.t = 0; b.k = 0; b.n = 0; b.c = 0; b.hot = false; b.dur = ATK[at].dur(b.phase); b.wind = 0; b.y = b.y0; emit(G, { type: 'bossAttack', id: b.id, attack: at });
}

export function updateBoss(G, dt) {
  const S = G._, b = G.boss, p = G.player; if (!b) return; b.t += dt; b.flash = Math.max(0, b.flash - dt * 5);
  if (G.mode !== 'playing') return; paceBoss(G, dt); const d = len(b.x - p.x, b.z - p.z) || 1, floaty = b.y0 > 2;
  const at = ATK[b.state]; if (at) at.tick(G, b, dt, b.phase); else b.y = damp(b.y, b.y0, 6, dt);
  if (b.state !== 'charge' && b.state !== 'shades' && b.state !== 'stagger') b.rot += angDiff(b.rot, toP(G, b)) * Math.min(1, dt * 3.5);
  // drift toward a comfortable distance
  const leap = b.state === 'stomp' || b.state === 'bite' || b.state === 'charge'; let sp = b.state === 'move' ? (floaty ? 8 : 7) + b.phase * 1.5 : b.state === 'idle' ? 2.5 : b.state === 'gnomes' || b.state === 'freeze' || b.state === 'spots' || b.state === 'craters' ? 2 : 0; if (b.state === 'stagger' || leap) sp = 0;
  const want = clamp((d - (b.r + 7)) / 4, -0.4, 1), k = 1 - Math.exp(-4 * dt); b.vx += (((p.x - b.x) / d) * sp * want - b.vx) * k; b.vz += (((p.z - b.z) / d) * sp * want - b.vz) * k; if (!leap) { b.x += b.vx * dt; b.z += b.vz * dt; }
  const r = len(b.x, b.z), R = G.arenaR - 3; if (r > R) { b.x *= R / r; b.z *= R / r; }
  // body contact: floating ones only bite lower down
  const cr = b.r * (floaty ? 0.62 : 0.95) + (b.hot ? 2 : 0.4); if (b.y < b.y0 + 5 && d < cr && b.state !== 'stagger') { if (hurtPlayer(G, D(G, b.hot ? 24 : 14), b.x, b.z)) { p.vx += ((p.x - b.x) / d) * 18; p.vz += ((p.z - b.z) / d) * 18; } } if (d < b.r * 0.8 && b.y < b.y0 + 3) { const o = (b.r * 0.8 - d) * Math.min(1, dt * 8); p.x += ((p.x - b.x) / d) * o; p.z += ((p.z - b.z) / d) * o; }
  // phases
  const f = b.hp / b.maxHp, ph = f <= 1 / 3 ? 2 : f <= 2 / 3 ? 1 : 0;
  if (ph > b.phase && b.hp > 0) { b.phase = ph; b.state = 'stagger'; b.t = 0; b.dur = 1.7; b.wind = 0; b.hot = false; b.y = b.y0; b.bag.length = 0; clearHostiles(G); emit(G, { type: 'bossPhase', id: b.id, phase: ph }); emit(G, { type: 'explode', x: b.x, y: b.y + b.h * 0.35, z: b.z, r: 9, kind: 'bossPart' }); shake(G, 0.8); hitstop(G, 0.16); S.addBurst = 14 + G.stage * 4; }
  else if (b.t >= b.dur) next(G, b);
  if (b.id === 'heatdeath') heatScale(G, b, f, dt);
}
/** the overflow gag, for real: the multiplier itself inflates as the universe dies, 1e200 -> 1e308, and the doubles do the rest */
function heatScale(G, b, f, dt) {
  const q = clamp((1 - f) / 0.86, 0, 1), exp = 200 + 108 * Math.pow(q, 1.1); G.dmgScale = Math.max(G.dmgScale, exp >= 308 ? 1e308 : Math.pow(10, exp));
  G.arenaR = damp(G.arenaR, b.phase === 2 ? 38 : b.phase === 1 ? 52 : 60, 0.7, dt);
}
export function bossAlive(G) { return G.boss && G.boss.state !== 'die'; }

/** bossDie cinematic (sim runs in slow motion around it) */
export function updateBossDie(G, rdt) {
  const S = G._, b = G.boss, t = G.modeT; b.t += rdt; b.flash = Math.max(0, b.flash - rdt * 4); b.y = Math.max(b.y0 > 2 ? b.y0 * 0.5 : 0, b.y - (b.y0 > 2 ? rdt * 0.9 : 0));
  S.dieT -= rdt; if (S.dieT <= 0 && t < 3.0) { S.dieT = Math.max(0.07, 0.3 - t * 0.075); const a = S.rng() * TAU, r = b.r * S.rng.range(0.3, 1.1); emit(G, { type: 'explode', x: b.x + Math.sin(a) * r, y: Math.max(1, (b.y0 > 2 ? b.y - b.h * 0.3 : 0) + S.rng() * b.h * 0.8), z: b.z + Math.cos(a) * r, r: S.rng.range(3, 6.5), kind: 'bossPart' }); b.flash = 1; }
  if (t > 2.85 && !S.dieBig) { S.dieBig = true; emit(G, { type: 'explode', x: b.x, y: b.y + b.h * 0.3, z: b.z, r: 20, kind: 'bossPart' }); emit(G, { type: 'slam', x: b.x, z: b.z, r: 30 }); shake(G, 1); }
  let n = 5; const wr = t * 26; for (const e of G.enemies) if (n > 0 && e.alive && len(e.x - b.x, e.z - b.z) < wr) { n--; killEnemy(G, e, 'boss'); }
}
