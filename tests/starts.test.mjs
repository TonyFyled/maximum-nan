import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, stepSim } from '../src/sim/index.js';
import { emptyInput } from '../src/core/state.js';
import { STAGES } from '../src/core/data.js';
import { RD, run, sane } from './util.mjs';

test('every startAt works, on every stage, and keeps running', () => {
  for (let stage = 0; stage < 5; stage++) for (const startAt of ['title', 'intro', 'playing', 'levelup', 'bossIntro', 'boss', 'bossDie', 'scaleUp', 'victory', 'dead']) {
    const G = createSim({ seed: 5, stage, startAt }), tag = startAt + stage, want = { boss: 'playing' }[startAt] || startAt; assert.equal(G.mode, want, tag); if (startAt === 'levelup') assert.equal(G.choices.length, 3); if (startAt.startsWith('boss')) assert.equal(G.boss.id, STAGES[stage].boss);
    stepSim(G, emptyInput(), RD, RD); assert.ok(G.events.some((e) => e.type === 'mode' && e.mode === want), tag + ': creation events reach the first step'); run(G, 5, (g, i) => i % 30 || sane(g, tag));
  }
});
