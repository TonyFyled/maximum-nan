import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, stepSim } from '../src/sim/index.js';
import { emptyInput } from '../src/core/state.js';
import { RD, run, sane } from './util.mjs';

test('opts: loadout, passives, level, ult, combo, maxNan', () => {
  const G = createSim({ stage: 2, weapons: [['cats', 6], ['yarn', 3]], passives: { fruitcake: 3 }, level: 22, ult: 0.5, combo: 200, maxNan: 6 });
  assert.deepEqual(G.player.weapons.map((w) => [w.id, w.lvl]), [['cats', 6], ['yarn', 3]]); assert.deepEqual(G.player.passives, { fruitcake: 3 }); assert.equal(G.player.level, 22); assert.equal(G.player.ult, 0.5); assert.equal(G.player.maxNan, 6); assert.ok(G.combo.n >= 200);
});

test('prewarm returns a crowded battlefield with the build intact, and autoLevel:false never interrupts', () => {
  const G = createSim({ stage: 3, startAt: 'playing', stageT: 60, weapons: [['cats', 6], ['teapot', 5]], god: true, prewarm: 10, autoLevel: false });
  assert.equal(G.mode, 'playing'); assert.ok(G.enemiesAlive > 200, 'alive ' + G.enemiesAlive); assert.deepEqual(G.player.weapons.map((w) => [w.id, w.lvl]), [['cats', 6], ['teapot', 5]]); assert.equal(G.stageT, 60); assert.equal(G.player.hp, G.player.maxHp);
  const near = G.enemies.filter((e) => e.alive && Math.hypot(e.x - G.player.x, e.z - G.player.z) < 24).length; assert.ok(near > 90, 'on screen ' + near); run(G, 20, (g) => assert.notEqual(g.mode, 'levelup')); assert.deepEqual(G.player.weapons.map((w) => w.lvl), [6, 5]);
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
