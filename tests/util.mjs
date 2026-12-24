// Shared helpers for the sim tests.
import assert from 'node:assert/strict';
import { stepSim, botInput } from '../src/sim/index.js';
import { ENEMIES, ESHOT_KINDS, PICKUP_KINDS, ZONE_KINDS, MAX_ENEMIES, MAX_SHOTS, MAX_ESHOTS, MAX_PICKUPS } from '../src/core/data.js';

export const RD = 1 / 60;
/** run `secs` of real time with the bot, calling fn(G) after each step */
export function run(G, secs, fn, fps = 60) { for (let i = 0, n = Math.round(secs * fps); i < n; i++) { const inp = botInput(G); stepSim(G, inp, G.timeScale / fps, 1 / fps); fn?.(G, i); } return G; }
/** FNV over the raw bits of every number in the public state */
export function hash(G) { const f = new Float64Array(1), u = new Uint32Array(f.buffer); let h = 2166136261; const eat = (v) => { if (typeof v === 'number') { f[0] = v; h = Math.imul(h ^ u[0], 16777619); h = Math.imul(h ^ u[1], 16777619); } else if (typeof v === 'string') for (let i = 0; i < v.length; i++) h = Math.imul(h ^ v.charCodeAt(i), 16777619); }; const walk = (o, d) => { if (o && typeof o === 'object') { if (d < 5) for (const k of Object.keys(o)) walk(o[k], d + 1); } else eat(o); }; const { stageDef, ...rest } = G; for (const k of Object.keys(rest)) walk(rest[k], 0); return h >>> 0; }
const finite = (...v) => v.every(Number.isFinite);
export function sane(G, tag) {
  const p = G.player; assert.ok(finite(p.x, p.z, p.vx, p.vz, p.face, p.aim, p.hp, p.ult), `player ${tag}`); assert.ok(Math.hypot(p.x, p.z) <= 61, `player in arena ${tag}`); assert.ok(p.ult >= 0 && p.ult <= 1);
  for (const e of G.enemies) if (e.alive) { assert.ok(finite(e.x, e.y, e.z, e.vx, e.vz, e.rot, e.hp), `enemy ${e.type} ${tag}`); assert.ok(ENEMIES[e.type]); assert.ok(e.spawnT >= 0 && e.spawnT <= 1); }
  for (const s of G.shots) if (s.alive) assert.ok(finite(s.x, s.y, s.z, s.rot, s.r, s.scale), `shot ${s.kind} ${tag}`);
  for (const s of G.eshots) if (s.alive) { assert.ok(finite(s.x, s.y, s.z, s.rot), `eshot ${tag}`); assert.ok(ESHOT_KINDS.includes(s.kind)); }
  for (const s of G.pickups) if (s.alive) { assert.ok(finite(s.x, s.z), `pickup ${tag}`); assert.ok(PICKUP_KINDS.includes(s.kind)); }
  for (const z of G.zones) { assert.ok(ZONE_KINDS.includes(z.kind)); assert.ok(['circle', 'line', 'ring'].includes(z.shape)); assert.ok(finite(z.x, z.z, z.r, z.r2, z.ang, z.len, z.w, z.t, z.dur), `zone ${tag}`); }
  for (const b of G.beams) assert.ok(finite(b.x, b.y, b.z, b.ang, b.len, b.w, b.t, b.dur) && ['tea', 'flare', 'shades', 'quasar'].includes(b.kind), `beam ${tag}`);
  if (G.boss) assert.ok(finite(G.boss.x, G.boss.y, G.boss.z, G.boss.rot, G.boss.wind, G.boss.hp) && G.boss.wind >= 0 && G.boss.wind <= 1, `boss ${tag}`);
  assert.equal(G.enemies.length, MAX_ENEMIES); assert.equal(G.shots.length, MAX_SHOTS); assert.equal(G.eshots.length, MAX_ESHOTS); assert.equal(G.pickups.length, MAX_PICKUPS);
}
