import test from 'node:test';
import assert from 'node:assert/strict';
import { playGame } from '../tools/balance.mjs';
import { run } from './util.mjs';

test('a full god-mode run reaches victory: score overflows to INFINITY, then really is NaN', () => {
  const r = playGame({ seed: 11, sim: { god: true }, max: 1500, fps: 45 }); assert.equal(r.end, 'victory'); assert.deepEqual(r.over, ['INFINITY', 'NaN']); assert.equal(r.score, 'NaN'); assert.equal(r.rows.length, 5);
});
