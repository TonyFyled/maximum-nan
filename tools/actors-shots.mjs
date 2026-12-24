// Shot lists for actors-sheet.mjs
const clear = 'for (const e of G.enemies) e.alive = false; for (const e of G.pickups) e.alive = false; for (const e of G.shots) e.alive = false; for (const e of G.eshots) e.alive = false; G.zones.length = 0; G.beams.length = 0;';
const title = { startAt: 'title' }, play = (o = {}) => ({ startAt: 'playing', god: true, ...o });
const hero = [2.6, 1.9, 5.2, 0, 1.45, 0, 38], close = [0.5, 2.2, 3.1, 0, 1.95, 0, 28];
const at = (n, sim, t, cam) => ({ n: n + ' ' + t, sim, f: Math.round(t * 60), cam });
// every enemy on its own tile: pin one instance in front of the camera and tick its clock
const FOES = ['gnome', 'pigeon', 'flamingo', 'bin', 'taxi', 'heli', 'tank', 'bus', 'alien', 'ufo', 'satellite', 'asteroid', 'imp', 'comet', 'planetoid', 'sunspot', 'wisp', 'galaxy', 'blackhole', 'quasar'];
const pin = (type, o = {}) => `G.player.y = -60; const D = window.__E || (window.__E = {}); G.enemies.forEach((e, j) => { e.alive = j < 1; }); const e = G.enemies[0]; Object.assign(e, { type: '${type}', uid: 3, x: 0, z: ${o.z ?? 0}, y: ${o.y ?? 'e.y'}, rot: ${o.rot ?? 0.45}, scale: ${o.scale ?? 1}, elite: ${!!o.elite}, spawnT: 1, vx: 0, vz: 5, state: '${o.state ?? ''}', flash: ${o.flash ?? 0}, t: i / 60 + 1 });`;
const Y = { pigeon: 1.6, heli: 3.2, ufo: 3, satellite: 2.4, asteroid: .8, imp: .4, comet: 1, planetoid: 1.4, sunspot: 1.2, wisp: .8, galaxy: 1, blackhole: 1.6, quasar: 1.6 };
const SZ = { gnome: 1, pigeon: .9, flamingo: 1.3, bin: 1.3, taxi: 1.1, heli: 1.4, tank: 1.3, bus: 1.8, alien: 1, ufo: 1.5, satellite: 1.5, asteroid: 1.8, imp: 1, comet: 1.5, planetoid: 2.1, sunspot: 1.3, wisp: 1, galaxy: 1.8, blackhole: 1.9, quasar: 1.7 };
const foeShots = (dirY, dirZ, o = {}) => FOES.map((f) => { const y = (Y[f] || 0) + SZ[f] * .85 * (o.k ?? 1), d = SZ[f] * 4.6; return { n: f, sim: { startAt: 'title' }, pre: pin(f, { y: Y[f] || 0, ...o }), f: o.f ?? 14, cam: [0, y + d * dirY, d * dirZ, 0, y, 0, 34] }; });
const pick1 = (kind) => `G.player.y = -60; G.enemies.forEach((e) => { e.alive = false; }); G.pickups.forEach((e, j) => { e.alive = j < 1; }); Object.assign(G.pickups[0], { kind: '${kind}', x: 0, y: .6, z: 0, t: i / 60 + .6, mag: false });`;
export const SETS = {
  pickups: ['xp', 'xpBig', 'biscuit', 'magnet'].flatMap((k) => [{ n: k, sim: { startAt: 'title' }, pre: pick1(k), f: 20, cam: [0, 2.6, 3.4, 0, .8, 0, 34] }]),
  stages: [0, 1, 2, 3, 4].map((st) => ({ n: 'stage ' + st, sim: { stage: st, startAt: 'playing', god: true, seed: 3, stageT: 10 }, f: 520 })),
  deaths: [6, 40, 70, 90, 110, 130].map((f) => ({ n: 'ult+' + f, sim: { stage: 2, startAt: 'playing', god: true, seed: 3, stageT: 10, ult: 1 }, in: '({ ult: i >= 300, pick: i % 10 === 0 ? 0 : -1 })', f: 300 + f })),
  game: [0, 2, 4].flatMap((st) => [{ n: 'game ' + st, sim: { startAt: 'playing', stage: st }, f: 50, in: { mx: .6, mz: .5 }, pre: 'for (const e of G.enemies) e.alive = false;', cam: [0, 21.5, 16.4, 0, 1, 0, 14] }]).concat([{ n: 'sunspot', sim: { startAt: 'title' }, pre: pin('sunspot', { y: 1.2 }), f: 14, cam: [0, 5, 4, 0, 2.2, 0, 34] }, { n: 'sunspot back', sim: { startAt: 'title' }, pre: pin('sunspot', { y: 1.2, rot: 3.6 }), f: 14, cam: [0, 5, 4, 0, 2.2, 0, 34] }, { n: 'gnome', sim: { startAt: 'title' }, pre: pin('gnome'), f: 14, cam: [0, 2.6, 4, 0, 1.2, 0, 34] }]),
  moments: [{ n: 'bossIntro', sim: { stage: 0, startAt: 'bossIntro' }, f: 250 }, { n: 'bossDie', sim: { stage: 0, startAt: 'bossDie' }, f: 60 }, { n: 'hands', sim: { startAt: 'playing', stage: 0 }, f: 40, pre: 'for (const e of G.enemies) e.alive = false;', cam: [-1.6, 3.0, 2.6, 0, 1.5, .5, 30], rel: 1 }, { n: 'flag', sim: { startAt: 'playing', stage: 0 }, f: 40, pre: 'for (const e of G.enemies) e.alive = false;', cam: [3.2, 3.4, -3.6, 0, 1.9, -.4, 34], rel: 1 }],
  foes: foeShots(.35, .94), foesTop: foeShots(.8, .6), foesBack: foeShots(.5, -.86), foesWind: foeShots(.5, .86, { state: 'windup', f: 40 }), foesCharge: foeShots(.5, .86, { state: 'charge', rot: 1.1, f: 40 }), foesElite: foeShots(.5, .86, { elite: true, scale: 1.8, k: 1.9 }),
  nan: [
    { n: 'front', sim: title, f: 60, cam: [0.8, 2.4, 6, 0, 1.4, 0, 36] },
    { n: 'side', sim: title, f: 60, cam: [6, 2.4, 0, 0, 1.4, 0, 36] },
    { n: 'back', sim: title, f: 60, cam: [-2, 3, -6, 0, 1.4, 0, 36] },
    { n: 'face', sim: title, f: 60, cam: [0.4, 2.2, 3.2, 0, 1.95, 0, 30] },
    { n: '3/4', sim: title, f: 60, cam: [-4, 3.6, 4.4, 0, 1.3, 0, 34] },
    { n: 'top', sim: { startAt: 'playing' }, pre: clear, f: 40, cam: [0, 22.5, 16.4, 0, 1, 0, 12] },
  ],
  face: [{ n: 'face', sim: title, f: 60, cam: [0.4, 2.2, 2.6, 0, 1.95, 0, 30] }],
  intro: [0.6, 1.4, 2.0, 2.7, 3.1, 3.7, 4.8, 5.6, 6.8].map((t) => ({ n: 'intro ' + t, sim: { startAt: 'intro' }, f: Math.round(t * 60) })),
  title: [1, 4.5, 7.9, 14].map((t) => ({ n: 'title ' + t, sim: title, f: Math.round(t * 60) })),
  states: [
    { n: 'drive', sim: play(), pre: clear, f: 40, in: { mx: 0.7, mz: 0.7 }, cam: hero, rel: 1 },
    { n: 'turn', sim: play(), pre: clear, f: 40, in: '({mx: Math.sin(i*0.07), mz: Math.cos(i*0.07)})', cam: [0, 2.4, 6.5, 0, 1.3, 0, 36], rel: 1 },
    { n: 'dash early', sim: play(), pre: clear, f: 38, in: '({mx: 1, mz: 0, dash: i === 28})', cam: [5.5, 1.8, 2.6, 0, 1.3, -.3, 40], rel: 1 },
    { n: 'dash late', sim: play(), pre: clear, f: 46, in: '({mx: 1, mz: 0, dash: i === 28})', cam: [5.5, 1.8, 2.6, 0, 1.3, -.3, 40], rel: 1 },
    { n: 'hurt', sim: play(), pre: clear + 'if (i === 50) { G.player.hurtT = 0; }', f: 58, cam: hero },
    { n: 'maxNan', sim: play({ maxNan: 9 }), pre: clear, f: 70, cam: hero },
    { n: 'ult', sim: play({ ult: 1 }), pre: clear, in: '({ult: i === 5})', f: 100, cam: [2.6, 1.9, 8.2, 0, 3, 0, 44] },
    { n: 'dead', sim: { startAt: 'dead' }, f: 260, cam: hero },
    { n: 'victory', sim: { startAt: 'victory' }, f: 150, cam: hero },
  ],
  costume: [0, 1, 2, 3, 4].flatMap((s) => [{ n: 'stage ' + s, sim: play({ stage: s }), pre: clear, f: 60, cam: [2.6, 2.4, 6.6, 0, 1.6, 0, 38] }]).concat([{ n: 's4 back', sim: play({ stage: 4 }), pre: clear, f: 60, cam: [-3, 3.5, -6, 0, 1.6, 0, 38] }]),
  grow: [0.4, 0.8, 1.1, 1.7, 2.2, 3.5].map((t) => ({ n: 'scaleUp ' + t, sim: { startAt: 'scaleUp' }, f: Math.round(t * 60) })),
};
