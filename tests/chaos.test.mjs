import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../src/sim/index.js';
import { WEAPONS } from '../src/core/data.js';
import { LINES } from '../src/core/lines.js';
import { run, sane } from './util.mjs';

test('no NaN positions, pools intact, overlapping voice lines impossible: all-OVERKILL chaos on every stage', () => {
  const ids = Object.keys(WEAPONS); for (let stage = 0; stage < 5; stage++) for (const half of [ids.slice(0, 4), ids.slice(4)]) {
    const G = createSim({ seed: 9, stage, stageT: 50, god: true, weapons: half.map((w) => [w, 6]), maxNan: 8, ult: 1 }); let line = null; const seen = new Set();
    run(G, 45, (g, i) => { if (i % 10 === 0) sane(g, 'chaos' + stage); for (const e of g.events) { if (e.type === 'say') { assert.ok(LINES[e.id]); assert.equal(g.say.id, e.id); } if (e.type === 'shoot') seen.add(e.w); if (e.type === 'bingo') seen.add('bingo'); } line = g.say; }, 45);   // 45fps is the longest frame the sim takes in a single substep
    for (const w of half) assert.ok(w === 'handbag' ? G.shots.some((s) => s.alive && s.kind === 'handbag') || G.mode !== 'playing' : seen.has(w), w + ' fired'); assert.ok(line === null || line.dur > 0);
  }
});
