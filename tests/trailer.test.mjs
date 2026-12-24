import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../src/sim/index.js';
import { ENEMIES } from '../src/core/data.js';
import { run, sane } from './util.mjs';

test('trailer sims: prewarm builds a crowd even at stageT 0, `crowd` holds it, and the kettle pours at once', () => {
  for (const o of [{ stage: 0, weapons: [['needles', 4], ['cats', 4]], prewarm: 6 }, { stage: 1, weapons: [['needles', 5], ['bingo', 4]], prewarm: 6 }, { stage: 3, crowd: 320, weapons: [['needles', 6], ['cats', 6]], prewarm: 6 }]) {
    const G = createSim({ seed: 3, startAt: 'playing', ult: 1, god: true, autoLevel: false, ...o }), tag = 'stage ' + o.stage; assert.ok(G.enemiesAlive >= (o.crowd ? 280 : 150), `${tag} alive ${G.enemiesAlive}`); let t = 0, at = -1, slow = 0, n = 0;
    run(G, 8, (g) => { t += 1 / 60; assert.notEqual(g.mode, 'levelup'); for (const e of g.events) { assert.notEqual(e.type, 'levelup'); if (e.type === 'ult' && at < 0) at = t; } if (g.mode === 'playing') { n++; if (Math.hypot(g.player.vx, g.player.vz) < 4) slow++; } }); assert.ok(at > 0 && at < 1, `${tag} ult at ${at}`); assert.ok(slow / n < 0.08, `${tag} bot idles ${slow}/${n}`);
  }
});

test('second cup: loop 1 and 2 run, hit harder, and take more killing', () => {
  const hp = [0, 1, 2].map((loop) => { const G = createSim({ seed: 4, loop, stage: 0, stageT: 40, god: true }); const e = G.enemies.find((q) => q.alive && q.type === 'gnome' && !q.elite); const v = e.maxHp; run(G, 25, (g, i) => i % 20 || sane(g, 'loop' + loop)); assert.ok(G.mode !== 'dead'); return v; }); assert.ok(hp[1] >= ENEMIES.wisp.hp && hp[2] > hp[1] * 1.5, hp.join(' < '));
  const b = [0, 1, 2].map((loop) => createSim({ seed: 4, loop, stage: 2, startAt: 'boss' }).boss.maxHp); assert.ok(b[0] < b[1] && b[1] < b[2]);
});
