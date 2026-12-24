import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../src/sim/index.js';
import { run, hash } from './util.mjs';

test('determinism: same seed, same 60 seconds, bit for bit', () => {
  const o = { seed: 42, stage: 1, startAt: 'playing', stageT: 30 }, a = hash(run(createSim(o), 60)), b = hash(run(createSim(o), 60)), c = hash(run(createSim({ ...o, seed: 43 }), 60)); assert.equal(a, b); assert.notEqual(a, c);
});

test('frame rate independence: 30fps and 144fps both survive a minute with similar kill counts', () => {
  const k = [30, 144].map((fps) => run(createSim({ seed: 8, stage: 1, stageT: 40, god: true, autoLevel: false }), 40, null, fps).stats.kills); assert.ok(Math.abs(k[0] - k[1]) / k[0] < 0.4, k.join(' vs '));
});
