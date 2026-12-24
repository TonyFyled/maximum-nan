// Shot lists for actors-sheet.mjs
const clear = 'for (const e of G.enemies) e.alive = false; for (const e of G.pickups) e.alive = false; for (const e of G.shots) e.alive = false; for (const e of G.eshots) e.alive = false; G.zones.length = 0; G.beams.length = 0;';
const title = { startAt: 'title' }, play = (o = {}) => ({ startAt: 'playing', god: true, ...o });
const hero = [2.6, 1.9, 5.2, 0, 1.45, 0, 38], close = [0.5, 2.2, 3.1, 0, 1.95, 0, 28];
const at = (n, sim, t, cam) => ({ n: n + ' ' + t, sim, f: Math.round(t * 60), cam });
export const SETS = {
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
  dbg: ['', 'g.scene.children.forEach(m => { if (m.material?.defines?.OUTLINE) m.visible = false; });', 'g.scene.children.forEach(m => { if (m.material?.uniforms?.uA) m.scale.set(0,0,0), m.material.visible = false; });'].map((x, i) => ({ n: 'dbg' + i, sim: { startAt: 'scaleUp' }, f: 102, cam: [6, 3, 2, 0, 2.6, -1.5, 30], pre: x.replace('m.visible', 'm.material.visible') })),
};
