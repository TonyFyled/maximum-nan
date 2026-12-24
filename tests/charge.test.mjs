import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../src/sim/index.js';
import { ENEMIES } from '../src/core/data.js';
import { run } from './util.mjs';

test('charger telegraphs take turns: never more than 3 (stage 0) or 4 at once', () => {
  for (let stage = 0; stage < 5; stage++) { let peak = 0; const G = createSim({ seed: 6, stage, crowd: 350, stageT: 60, god: true, autoLevel: false, weapons: [['needles', 1]] }); run(G, 12, (g) => { let n = 0; for (const e of g.enemies) if (e.alive && e.state === 'windup' && ENEMIES[e.type].arch === 'charger') n++; peak = Math.max(peak, n); assert.ok(n <= (stage ? 4 : 3), `stage ${stage}: ${n}`); }); assert.ok(peak > 0, 'chargers do charge on stage ' + stage); }
});
