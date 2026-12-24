// Headless balance report: full bot games, several seeds in parallel.   node tools/balance.mjs [--seeds 1,2,3,4] [--god] [--sim '{"stage":2}'] [--max 1200] [--fps 60] [--clumsy 20 (frames of reaction lag + random cards)]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { makeRng } from '../src/core/rng.js';
import { createSim, stepSim, botInput } from '../src/sim/index.js';

export function playGame({ seed = 1, sim = {}, max = 1200, fps = 60, clumsy = 0 }) {
  const G = createSim({ seed, startAt: 'playing', ...sim }), rows = [], rd = 1 / fps; let row = null, real = 0, steps = 0, ms = 0, worst = 0, firstLvl = 0, lastLvl = 0, gaps = [], over = [], hurts = 0, heat = [], braw = [], bAcc = 0, bN = 0, by = {}, lag = [], crng = makeRng(seed * 31 + 5);
  const open = () => { row = { stage: G.stage, t0: real, lvl0: G.player.level, hpLow: 1, maxAlive: 0, back: 0, backN: 0, scr: 0, kills0: G.stats.kills, bossT: 0, dmg: 0, maxE: 0, ults: 0, maxNan: 0, lost: 0, shots: 0 }; rows.push(row); }; open();
  while (real < max && G.mode !== 'victory' && G.mode !== 'dead') {
    const inp = botInput(G); if (G.mode === 'bossIntro' || G.mode === 'intro') inp.skip = true;
    if (clumsy && G.mode === 'playing') { lag.push([inp.mx, inp.mz, inp.dash]); const q = lag.length > clumsy ? lag.shift() : lag[0]; [inp.mx, inp.mz] = q; inp.dash = q[2] && crng() < 0.4; } if (clumsy && inp.pick >= 0) inp.pick = Math.floor(crng() * G.choices.length);   // slow reactions, random cards
    const t = performance.now(); stepSim(G, inp, rd * G.timeScale, rd); const q = performance.now() - t; ms += q; if (steps > 600 && q > worst) worst = q; steps++; real += rd;
    if (G.mode === 'playing') { const h = G.player.hp / G.player.maxHp; if (h < row.hpLow) row.hpLow = h; if (G.enemiesAlive > row.maxAlive) row.maxAlive = G.enemiesAlive; if (G.boss) row.bossT += rd; else if (G.stageT > G.stageDef.dur * 0.5 && G.stageT < G.stageDef.dur) { row.back += G.enemiesAlive; row.backN++; for (const e of G.enemies) if (e.alive && Math.abs(e.x - G.player.x) < 21 && e.z - G.player.z < 10 && e.z - G.player.z > -19) row.scr++; } row.maxE = Math.max(row.maxE, G._.es.used); row.shots = Math.max(row.shots, G._.sh.used); }
    if (G.boss && G.mode === 'playing' && G.boss.state !== 'stagger') { bAcc += G._.bossRate * G.boss.maxHp; bN++; }
    for (const e of G.events) { if (e.type === 'bossIntro') heat.push(G._.heat); if (e.type === 'bossDie') { braw.push(Math.round((bAcc / bN) * 46)); bAcc = bN = 0; } if (e.type === 'levelup') { if (!firstLvl) firstLvl = G.t; gaps.push([G.stage, G.t - lastLvl]); lastLvl = G.t; } else if (e.type === 'stage' && e.stage !== row.stage) { close(); open(); } else if (e.type === 'overflow') over.push(e.to); else if (e.type === 'ult') row.ults++; else if (e.type === 'maxNan' && e.on) row.maxNan++; else if (e.type === 'hurt') { hurts++; row.lost += e.dmg; const k = G.boss ? G.boss.id + ':' + G.boss.state : 'crowd' + G.stage; by[k] = Math.round((by[k] || 0) + e.dmg); } }
  }
  function close() { row.t = real - row.t0; row.lvl = G.player.level; row.kills = G.stats.kills - row.kills0; row.scr = row.backN ? row.scr / row.backN : 0; row.back = row.backN ? row.back / row.backN : 0; const g = gaps.filter((x) => x[0] === row.stage).map((x) => x[1]); row.gap = g.length ? g.reduce((a, b) => a + b, 0) / g.length : 0; }
  close();
  return { by, seed, end: G.mode, real, sim: G.t, rows, heat, braw, ms: ms / steps, worst, firstLvl, over, score: String(G.score), hurts, build: G.player.weapons.map((w) => w.id + w.lvl).join(' ') + ' | ' + Object.entries(G.player.passives).map(([k, v]) => k + v).join(' '), boss: G.boss && G.boss.id + ' ' + (G.boss.hp / G.boss.maxHp).toFixed(2) };
}

if (!isMainThread && workerData?.balance) { for (const seed of workerData.seeds) parentPort.postMessage(playGame({ ...workerData.o, seed })); }
else if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; }, seeds = arg('seeds', '1,2,3,4').split(',').map(Number), sim = JSON.parse(arg('sim', '{}')); if (process.argv.includes('--god')) sim.god = true;
  const o = { sim, max: +arg('max', 1200), fps: +arg('fps', 60), clumsy: +arg('clumsy', 0) }, W = Math.min(4, seeds.length), res = [];
  await Promise.all(Array.from({ length: W }, (_, i) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { balance: true, seeds: seeds.filter((_, k) => k % W === i), o } }); w.on('message', (m) => res.push(m)); w.on('error', no); w.on('exit', ok); })));
  res.sort((a, b) => a.seed - b.seed); const f = (v, n = 0, w = 5) => v.toFixed(n).padStart(w);
  for (const r of res) { console.log(`\nseed ${r.seed}: ${r.end.toUpperCase()} after ${(r.real / 60).toFixed(1)} min  heat ${r.heat.map((h) => h.toFixed(1)).join(' ')}  bossRaw ${r.braw.join(' ')}\n  first level-up ${r.firstLvl.toFixed(1)}s  hits taken ${r.hurts}  overflow ${r.over.join('>') || '-'}  score ${r.score}  ${r.ms.toFixed(2)} ms/step (worst ${r.worst.toFixed(1)})  ${r.boss || ''}\n  ${r.build}\n  hurt by: ${Object.entries(r.by).sort((a, b) => b[1] - a[1]).slice(0, 9).map((x) => x.join(' ')).join(', ')}`);
    console.log('  stage  secs  boss  level   s/lvl  hpLow  hpLost  kills  k/s  alive(back) seen   max  eshots shots ults maxNan'); for (const q of r.rows) console.log(`  ${q.stage}     ${f(q.t)} ${f(q.bossT)}  ${String(q.lvl0).padStart(2)}>${String(q.lvl).padStart(2)}  ${f(q.gap, 1)}  ${f(q.hpLow * 100, 0, 4)}%  ${f(q.lost, 0, 5)}  ${f(q.kills)} ${f(q.kills / q.t, 1)}    ${f(q.back)}   ${f(q.scr)}  ${f(q.maxAlive)}  ${f(q.maxE)} ${f(q.shots)}   ${q.ults}     ${q.maxNan}`); }
}
