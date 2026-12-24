import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../src/sim/index.js';
import { STAGES, BOSSES } from '../src/core/data.js';
import { run } from './util.mjs';

test('each boss uses all of its named attacks, telegraphs before it hurts, and changes phase', () => {
  for (let stage = 0; stage < 5; stage++) {
    const G = createSim({ seed: 3, stage, startAt: 'boss', god: true, autoLevel: false, weapons: [['needles', 3]] }), id = STAGES[stage].boss, used = new Set(), phases = [], wind = {}; run(G, 100, (g) => { for (const e of g.events) { if (e.type === 'bossAttack') used.add(e.attack); if (e.type === 'bossPhase') phases.push(e.phase); } if (g.boss) { const b = g.boss; if (BOSSES[id].attacks.includes(b.state)) wind[b.state] = Math.max(wind[b.state] || 0, b.wind); if (b.phase < 2 && g.mode === 'playing') b.hp = Math.min(b.hp, b.maxHp * (0.99 - 0.33 * Math.floor(g.boss.phase + g.modeT / 40))); } }, 45);
    assert.deepEqual([...used].sort(), [...BOSSES[id].attacks].sort(), id); for (const a of used) assert.equal(wind[a], 1, a + ' winds up fully'); assert.ok(phases.includes(1) && phases.includes(2), id + ' phases ' + phases);
  }
});
