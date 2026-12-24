import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, stepSim, botInput } from '../src/sim/index.js';
import { emptyInput } from '../src/core/state.js';
import { WEAPONS, STAGES, BOSSES, ENEMIES, ESHOT_KINDS, PICKUP_KINDS, ZONE_KINDS, MAX_ENEMIES, MAX_SHOTS, MAX_ESHOTS, MAX_PICKUPS } from '../src/core/data.js';
import { LINES } from '../src/core/lines.js';
import { playGame } from '../tools/balance.mjs';

const RD = 1 / 60;
/** run `secs` of real time with the bot, calling fn(G) after each step */
function run(G, secs, fn, fps = 60) { for (let i = 0, n = Math.round(secs * fps); i < n; i++) { const inp = botInput(G); stepSim(G, inp, G.timeScale / fps, 1 / fps); fn?.(G, i); } return G; }
/** FNV over the raw bits of every number in the public state */
function hash(G) { const f = new Float64Array(1), u = new Uint32Array(f.buffer); let h = 2166136261; const eat = (v) => { if (typeof v === 'number') { f[0] = v; h = Math.imul(h ^ u[0], 16777619); h = Math.imul(h ^ u[1], 16777619); } else if (typeof v === 'string') for (let i = 0; i < v.length; i++) h = Math.imul(h ^ v.charCodeAt(i), 16777619); }; const walk = (o, d) => { if (o && typeof o === 'object') { if (d < 5) for (const k of Object.keys(o)) walk(o[k], d + 1); } else eat(o); }; const { stageDef, ...rest } = G; for (const k of Object.keys(rest)) walk(rest[k], 0); return h >>> 0; }
const finite = (...v) => v.every(Number.isFinite);
function sane(G, tag) {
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

test('determinism: same seed, same 60 seconds, bit for bit', () => {
  const o = { seed: 42, stage: 1, startAt: 'playing', stageT: 30 }, a = hash(run(createSim(o), 60)), b = hash(run(createSim(o), 60)), c = hash(run(createSim({ ...o, seed: 43 }), 60)); assert.equal(a, b); assert.notEqual(a, c);
});

test('every startAt works, on every stage, and keeps running', () => {
  for (let stage = 0; stage < 5; stage++) for (const startAt of ['title', 'intro', 'playing', 'levelup', 'bossIntro', 'boss', 'bossDie', 'scaleUp', 'victory', 'dead']) {
    const G = createSim({ seed: 5, stage, startAt }), tag = startAt + stage, want = { boss: 'playing' }[startAt] || startAt; assert.equal(G.mode, want, tag); if (startAt === 'levelup') assert.equal(G.choices.length, 3); if (startAt.startsWith('boss')) assert.equal(G.boss.id, STAGES[stage].boss);
    stepSim(G, emptyInput(), RD, RD); assert.ok(G.events.some((e) => e.type === 'mode' && e.mode === want), tag + ': creation events reach the first step'); run(G, 5, (g, i) => i % 30 || sane(g, tag));
  }
});

test('opts: loadout, passives, level, ult, combo, maxNan', () => {
  const G = createSim({ stage: 2, weapons: [['cats', 6], ['yarn', 3]], passives: { fruitcake: 3 }, level: 22, ult: 0.5, combo: 200, maxNan: 6 });
  assert.deepEqual(G.player.weapons.map((w) => [w.id, w.lvl]), [['cats', 6], ['yarn', 3]]); assert.deepEqual(G.player.passives, { fruitcake: 3 }); assert.equal(G.player.level, 22); assert.equal(G.player.ult, 0.5); assert.equal(G.player.maxNan, 6); assert.ok(G.combo.n >= 200);
});

test('prewarm returns a crowded battlefield with the build intact, and autoLevel:false never interrupts', () => {
  const G = createSim({ stage: 3, startAt: 'playing', stageT: 60, weapons: [['cats', 6], ['teapot', 5]], god: true, prewarm: 10, autoLevel: false });
  assert.equal(G.mode, 'playing'); assert.ok(G.enemiesAlive > 200, 'alive ' + G.enemiesAlive); assert.deepEqual(G.player.weapons.map((w) => [w.id, w.lvl]), [['cats', 6], ['teapot', 5]]); assert.equal(G.stageT, 60); assert.equal(G.player.hp, G.player.maxHp);
  const near = G.enemies.filter((e) => e.alive && Math.hypot(e.x - G.player.x, e.z - G.player.z) < 24).length; assert.ok(near > 90, 'on screen ' + near); run(G, 20, (g) => assert.notEqual(g.mode, 'levelup')); assert.deepEqual(G.player.weapons.map((w) => w.lvl), [6, 5]);
});

test('no NaN positions, pools intact, overlapping voice lines impossible: all-OVERKILL chaos on every stage', () => {
  const ids = Object.keys(WEAPONS); for (let stage = 0; stage < 5; stage++) for (const half of [ids.slice(0, 4), ids.slice(4)]) {
    const G = createSim({ seed: 9, stage, stageT: 50, god: true, weapons: half.map((w) => [w, 6]), maxNan: 8, ult: 1 }); let line = null; const seen = new Set();
    run(G, 45, (g, i) => { if (i % 10 === 0) sane(g, 'chaos' + stage); for (const e of g.events) { if (e.type === 'say') { assert.ok(LINES[e.id]); assert.equal(g.say.id, e.id); } if (e.type === 'shoot') seen.add(e.w); if (e.type === 'bingo') seen.add('bingo'); } line = g.say; });
    for (const w of half) assert.ok(w === 'handbag' ? G.shots.some((s) => s.alive && s.kind === 'handbag') || G.mode !== 'playing' : seen.has(w), w + ' fired'); assert.ok(line === null || line.dur > 0);
  }
});

test('each boss uses all of its named attacks, telegraphs before it hurts, and changes phase', () => {
  for (let stage = 0; stage < 5; stage++) {
    const G = createSim({ seed: 3, stage, startAt: 'boss', god: true, autoLevel: false, weapons: [['needles', 3]] }), id = STAGES[stage].boss, used = new Set(), phases = [], wind = {}; run(G, 100, (g) => { for (const e of g.events) { if (e.type === 'bossAttack') used.add(e.attack); if (e.type === 'bossPhase') phases.push(e.phase); } if (g.boss) { const b = g.boss; if (BOSSES[id].attacks.includes(b.state)) wind[b.state] = Math.max(wind[b.state] || 0, b.wind); if (b.phase < 2 && g.mode === 'playing') b.hp = Math.min(b.hp, b.maxHp * (0.99 - 0.33 * Math.floor(g.boss.phase + g.modeT / 40))); } });
    assert.deepEqual([...used].sort(), [...BOSSES[id].attacks].sort(), id); for (const a of used) assert.equal(wind[a], 1, a + ' winds up fully'); assert.ok(phases.includes(1) && phases.includes(2), id + ' phases ' + phases);
  }
});

test('frame rate independence: 30fps and 144fps both survive a minute with similar kill counts', () => {
  const k = [30, 144].map((fps) => run(createSim({ seed: 8, stage: 1, stageT: 40, god: true, autoLevel: false }), 40, null, fps).stats.kills); assert.ok(Math.abs(k[0] - k[1]) / k[0] < 0.4, k.join(' vs '));
});

test('level-up cards: three distinct options, and an OVERKILL is always on the table when a weapon is ready', () => {
  for (let seed = 1; seed < 40; seed++) { const G = createSim({ seed, startAt: 'levelup', level: 15, weapons: [['needles', 5], ['cats', 2], ['yarn', 1]] }); assert.equal(G.choices.length, 3); assert.equal(new Set(G.choices.map((c) => c.id)).size, 3); assert.ok(G.choices.some((c) => c.overkill && c.id === 'needles' && c.lvl === 6)); }
  const G = createSim({ seed: 2, startAt: 'levelup', weapons: [['needles', 5]] }); stepSim(G, emptyInput(), RD, RD); const i = G.choices.findIndex((c) => c.overkill), inp = emptyInput(); inp.pick = i; stepSim(G, inp, RD, RD); assert.equal(G.mode, 'playing'); assert.equal(G.player.weapons[0].lvl, 6); assert.ok(G.events.some((e) => e.type === 'choose' && e.overkill));
});

test('skip: intro and boss intro; second cup after victory', () => {
  const s = { ...emptyInput(), skip: true }, wait = (G, n) => { for (let i = 0; i < n * 60; i++) stepSim(G, emptyInput(), RD, RD); };
  let G = createSim({ startAt: 'intro' }); wait(G, 1); stepSim(G, s, RD, RD); assert.equal(G.mode, 'playing'); assert.ok(G.events.some((e) => e.type === 'stage' && e.stage === 0));
  G = createSim({ startAt: 'bossIntro' }); wait(G, 1); stepSim(G, s, RD, RD); assert.equal(G.mode, 'playing'); assert.ok(G.events.some((e) => e.type === 'bossStart'));
  G = createSim({ startAt: 'victory' }); wait(G, 5); stepSim(G, s, RD, RD); assert.equal(G.mode, 'victory'); wait(G, 4); stepSim(G, s, RD, RD); assert.equal(G.mode, 'playing'); assert.equal(G.stage, 0); assert.equal(G.loop, 1); run(G, 10, (g) => sane(g, 'loop'));
});

test('a full god-mode run reaches victory: score overflows to INFINITY, then really is NaN', () => {
  const r = playGame({ seed: 11, sim: { god: true }, max: 1500 }); assert.equal(r.end, 'victory'); assert.deepEqual(r.over, ['INFINITY', 'NaN']); assert.equal(r.score, 'NaN'); assert.equal(r.rows.length, 5);
});
