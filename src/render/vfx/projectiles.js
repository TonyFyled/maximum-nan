// Every flying object as a real little model, plus its trail. Player shots live in pink / amber / cyan / gold; anything hostile is red-hot with a dark rim.
import { Crowd } from '../instanced.js';
import { box, sph, cone, cyl, caps, torus, ico, lathe, tube, merge, extrude } from '../geo.js';
import { SH, MODE, def } from './particles.js';
import { RB, Trail } from './ribbons.js';
import { GR } from './ground.js';
import { C } from './util.js';

const FUR = ['#ff9a35', '#4a4260', '#c9cfdd', '#fff3e2', '#e8b27a', '#8b93ad'];
const S1 = '#9c8f88';   // stripe shade (multiplied by fur tint)

function needleGeo() { return merge([cyl(0.10, 0.10, 1.5, '#ff5fa2', 8).rot(Math.PI / 2).lit(0.9), cone(0.10, 0.5, '#ffd6ea', 8).rot(Math.PI / 2).at(0, 0, 1.0).lit(1.6), sph(0.24, '#ffb52e', 10, 8).at(0, 0, -0.78).lit(0.5), torus(0.13, 0.05, '#fff6e0', 6, 10).at(0, 0, -0.5).lit(0.4)]); }
function bagGeo() {
  const body = extrude([[-0.78, -0.52], [0.78, -0.52], [0.6, 0.45], [-0.6, 0.45]], 0.42, '#a24bff', 0.1).at(0, 0, -0.21).lit(0.12), flap = extrude([[-0.62, 0.5], [0.62, 0.5], [0.52, 0.02], [0, -0.16], [-0.52, 0.02]], 0.1, '#7a2fd0', 0.05).at(0, 0.02, 0.24).lit(0.1);
  return merge([body, flap, flap.clone().rot(0, Math.PI, 0), sph(0.17, '#ffd23e', 10, 8).at(0, -0.08, 0.42).lit(0.9), sph(0.17, '#ffd23e', 10, 8).at(0, -0.08, -0.42).lit(0.9), torus(0.42, 0.075, '#ffd23e', 6, 14, Math.PI).at(0, 0.52, 0).lit(0.5), box(1.7, 0.14, 0.62, '#5a1fa0').at(0, -0.6, 0), box(1.36, 0.12, 0.5, '#ffd23e').at(0, 0.54, 0).lit(0.5)]);
}
function catFur() {
  return merge([caps(0.36, 0.85, '#fff', 5, 12).rot(Math.PI / 2).at(0, 0, -0.05), sph(0.5, '#fff', 14, 11).scl(1.06, 0.94, 0.94).at(0, 0.16, 0.86), cone(0.23, 0.42, '#fff', 4).rot(-0.15, 0.5, 0.32).at(-0.33, 0.62, 0.8), cone(0.23, 0.42, '#fff', 4).rot(-0.15, -0.5, -0.32).at(0.33, 0.62, 0.8),
    caps(0.13, 0.55, '#fff', 4, 8).rot(Math.PI / 2 - 0.1).at(-0.25, -0.14, 1.2), caps(0.13, 0.4, '#fff', 4, 8).rot(Math.PI / 2 + 0.1).at(0.27, -0.2, 0.75), caps(0.15, 0.5, '#fff', 4, 8).rot(Math.PI / 2 - 0.12, 0, 0).at(-0.24, -0.1, -0.85), caps(0.15, 0.5, '#fff', 4, 8).rot(Math.PI / 2 + 0.06, 0, 0).at(0.24, -0.1, -0.85),
    tube([[0, 0.12, -0.7], [0.1, 0.35, -1.1], [-0.12, 0.62, -1.45], [0.14, 0.95, -1.7], [0.42, 1.05, -1.72]], 0.115, '#fff', 14, 6),
    ...[-0.38, -0.12, 0.14].map((z) => torus(0.33, 0.075, S1, 5, 12, Math.PI).at(0, 0.045, z)), box(0.09, 0.07, 0.42, S1).rot(0.25).at(0, 0.6, 0.78), box(0.08, 0.07, 0.34, S1).rot(0.25).at(-0.16, 0.57, 0.78), box(0.08, 0.07, 0.34, S1).rot(0.25).at(0.16, 0.57, 0.78)]);
}
function catKit() {
  const eye = (s) => [sph(0.135, '#d8ff5a', 9, 7).scl(1, 1.15, 0.6).at(0.2 * s, 0.24, 1.29).lit(1.1), sph(0.07, '#140a1e', 7, 6).scl(0.7, 1.5, 0.6).at(0.2 * s, 0.25, 1.36), cone(0.11, 0.25, '#ff8fb8', 4).rot(-0.1, 0, -0.32 * s).at(0.33 * s, 0.6, 0.88), box(0.42, 0.025, 0.025, '#fff').rot(0, 0.25 * s, 0.12 * s).at(0.46 * s, 0.06, 1.24).lit(0.5), box(0.42, 0.025, 0.025, '#fff').rot(0, 0.25 * s, -0.1 * s).at(0.46 * s, -0.02, 1.24).lit(0.5)];
  return merge([...eye(1), ...eye(-1), sph(0.21, '#fff', 9, 7).scl(1.15, 0.72, 0.8).at(0, 0.03, 1.27), sph(0.07, '#ff5f8f', 6, 5).at(0, 0.11, 1.43).lit(0.5), sph(0.17, '#fff', 8, 6).at(-0.25, -0.16, 1.58), sph(0.17, '#fff', 8, 6).at(0.27, -0.22, 1.05), sph(0.18, '#fff', 8, 6).at(-0.24, -0.06, -1.25), sph(0.18, '#fff', 8, 6).at(0.24, -0.08, -1.25),
    cyl(0.23, 0.23, 0.85, '#ff2e4d', 12).rot(Math.PI / 2).at(0, 0.55, -0.32).lit(0.15), cone(0.235, 0.36, '#fff6e0', 12).rot(Math.PI / 2).at(0, 0.55, 0.28), cyl(0.27, 0.19, 0.2, '#ffd23e', 12).rot(-Math.PI / 2).at(0, 0.55, -0.83).lit(0.5), box(0.05, 0.4, 0.34, '#2ee6ff').at(0, 0.88, -0.62).lit(0.3), box(0.4, 0.05, 0.34, '#2ee6ff').at(-0.34, 0.5, -0.62).lit(0.3), box(0.4, 0.05, 0.34, '#2ee6ff').at(0.34, 0.5, -0.62).lit(0.3), torus(0.39, 0.06, '#2b2140', 5, 14).at(0, 0.02, -0.1), torus(0.42, 0.075, '#ff2e88', 5, 14).at(0, 0.1, 0.5).lit(0.5)]);
}
function jaw(up) {
  const parts = [], s = up ? 1 : -1; const N = 9; for (let i = 0; i < N; i++) { const a = -1.75 + (i / (N - 1)) * 3.5, big = Math.abs(i - (N - 1) / 2) < 2; parts.push(box(0.26, big ? 0.4 : 0.32, 0.2, '#ffffff').rot(0, a, 0).at(Math.sin(a) * 0.62, 0.0, Math.cos(a) * 0.66 - 0.1).lit(0.45)); }
  parts.push(torus(0.62, 0.19, '#ff5c8d', 7, 20, Math.PI * 1.25).rot(Math.PI / 2).rot(0, Math.PI * 0.125 - Math.PI * 0.25 + 0.39, 0).at(0, s * 0.25, -0.1).lit(0.12)); if (up) parts.push(sph(0.6, '#ff7fa6', 12, 7).scl(1, 0.42, 0.95).at(0, 0.3, -0.12)); else parts.push(sph(0.34, '#ff3d6e', 10, 6).scl(1, 0.3, 1.3).at(0, -0.12, 0.05));
  return merge(parts);
}
const shellGeo = () => merge([cyl(0.3, 0.34, 0.8, '#5a1420', 12).rot(Math.PI / 2).lit(0.3), sph(0.3, '#ff2a1a', 12, 8).scl(1, 1, 1.9).at(0, 0, 0.4).lit(2.2), torus(0.34, 0.07, '#ffcf3a', 6, 14).at(0, 0, 0.0).lit(0.9), torus(0.35, 0.06, '#2a0a14', 6, 14).at(0, 0, -0.36)]);
const rockGeo = () => merge([ico(0.62, '#4a2030', 1).flat(), ico(0.4, '#ff3a14', 0).at(0.24, 0.24, 0.2).lit(2.4), ico(0.32, '#ff3a14', 0).at(-0.32, 0.2, -0.26).lit(2.4), ico(0.3, '#ff6a1e', 0).at(0.05, 0.4, -0.34).lit(2.2), ico(0.28, '#ff3a14', 0).at(-0.3, 0.28, 0.32).lit(2.4)]);
const numeral = (x0, x1, z0, z1) => { const l = Math.hypot(x1 - x0, z1 - z0); return box(0.2, 0.24, l, '#ffc83a').rot(0, Math.atan2(x1 - x0, z1 - z0), 0).at((x0 + x1) / 2, 0, (z0 + z1) / 2).lit(0.8); };
const bar = (x0, x1, z) => box(x1 - x0, 0.26, 0.15, '#ff2a1a').at((x0 + x1) / 2, 0, z).lit(1.8);
const numXII = () => merge([numeral(-0.95, -0.25, -0.5, 0.5), numeral(-0.25, -0.95, -0.5, 0.5), numeral(0.2, 0.2, -0.5, 0.5), numeral(0.65, 0.65, -0.5, 0.5), bar(-1.1, 0.85, 0.56), bar(-1.1, 0.85, -0.56)]);
const numVI = () => merge([numeral(-0.75, -0.35, 0.5, -0.5), numeral(0.05, -0.35, 0.5, -0.5), numeral(0.5, 0.5, -0.5, 0.5), bar(-0.95, 0.7, 0.56), bar(-0.95, 0.7, -0.56)]);
const shardGeo = () => merge([cone(0.26, 1.1, '#ff2a6a', 5).rot(Math.PI / 2).at(0, 0, 0.55).flat().lit(1.6), cone(0.26, 0.6, '#7a0f4a', 5).rot(-Math.PI / 2).at(0, 0, -0.3).flat().lit(0.7), cone(0.12, 0.6, '#ff8fb0', 4).rot(Math.PI / 2, 0.5, 0).at(0.26, 0, 0.1).lit(1.6), cone(0.12, 0.5, '#ff8fb0', 4).rot(Math.PI / 2, -0.6, 0).at(-0.24, 0.05, 0.0).lit(1.6)]);

let okN = 0, okC = 0;
export function createProjectiles(scene, fx) {
  const { ps, rb, gr } = fx;
  const crowd = (g, n, o) => new Crowd(scene, g, n, o);
  const needle = crowd(needleGeo(), 700, { thick: 0.07 }), bag = crowd(bagGeo(), 60, { thick: 0.08 }), fur = crowd(catFur(), 220, { thick: 0.075 }), kit = crowd(catKit(), 220, { thick: 0.05 }), jawU = crowd(jaw(true), 160, { thick: 0.07 }), jawL = crowd(jaw(false), 160, { thick: 0.07 });
  const shell = crowd(shellGeo(), 300, { thick: 0.09 }), rock = crowd(rockGeo(), 300, { thick: 0.09 }), n12 = crowd(numXII(), 300, { thick: 0.09 }), n6 = crowd(numVI(), 300, { thick: 0.09 }), shard = crowd(shardGeo(), 400, { thick: 0.08 });
  const all = [needle, bag, fur, kit, jawU, jawL, shell, rock, n12, n6, shard];
  const T = {
    yarn: def({ sh: SH.YARN, mode: MODE.SEG, s0: 0.2, col: '#ff2e88', hot: '#ffd0e4', hdr: 1.25, fade: 1 }), yarnG: def({ sh: SH.YARN, mode: MODE.SEG, s0: 0.3, col: '#ff8a1e', hot: '#ffe9a0', hdr: 1.15, fade: 1 }),
    glow: def({ sh: SH.GLOW, s0: 1, col: '#ffb52e', hot: '#ffffff', add: 1, fade: 1 }), flame: def({ sh: SH.FLAME, mode: MODE.SEG, s0: 0.42, col: '#ff5a10', hot: '#ffd23e', hdr: 1.6, add: 0.25, fade: 1 }), blue: def({ sh: SH.FLAME, mode: MODE.SEG, s0: 0.42, col: '#1f7bff', hot: '#7df6ff', hdr: 1.7, add: 0.3, fade: 1 }),
    smoke: def({ sh: SH.PUFF, life: 0.55, s0: 0.22, s1: 0.62, col: '#b9b2d6', hot: '#ffd9a0', hdr: 1.3, drag: 3, spin: 1, fade: 0.9 }), smokeG: def({ sh: SH.PUFF, life: 0.6, s0: 0.3, s1: 0.85, col: '#ff9a2e', hot: '#fff2b0', hdr: 1.6, drag: 3, spin: 1, fade: 0.9 }),
    lace: def({ sh: SH.LACE, mode: MODE.FLAT, s0: 1.15, col: '#8fe9ff', hot: '#fff9ea', hdr: 1.25, fade: 1 }), laceG: def({ sh: SH.LACE, mode: MODE.FLAT, s0: 1.7, col: '#ffb52e', hot: '#fffbe0', hdr: 1.7, fade: 1 }), ring: def({ sh: SH.RING, mode: MODE.FLAT, s0: 1.3, col: '#2ee6ff', hot: '#ffffff', hdr: 1.2, add: 0.7, fade: 1 }),
    danger: def({ sh: SH.DANGER, s0: 1, col: '#ff1420', m: 1.25, hot: '#ff7a1e', hdr: 1.7, fade: 1 }), dangerN: def({ sh: SH.DANGER, s0: 1, col: '#ff1420', m: 1.25, hot: '#c01018', hdr: 1, add: -1, fade: 1 }), dtail: def({ sh: SH.FLAME, mode: MODE.SEG, s0: 0.8, col: '#d4082c', hot: '#ff5a1a', hdr: 1.6, add: 0.0, fade: 1 }), swoosh: def({ sh: SH.SWOOSH, mode: MODE.SEG, s0: 0.5, col: '#ff2a50', hot: '#ffb090', hdr: 1.3, add: 0.6, fade: 1 }),
    teeth: def({ sh: SH.SWOOSH, mode: MODE.SEG, s0: 0.5, col: '#2ee6ff', hot: '#e8ffff', hdr: 1.2, add: 0.6, fade: 1 }), spark: def({ sh: SH.GLINT, life: 0.4, s0: 0.35, s1: 0.0, col: '#ffd23e', hot: '#ffffff', hdr: 2, add: 0.7, fade: 0.8 }), shadow: null,
  };
  const RIM = C('#2a0410'), red = C('#ff1420'), gold = C('#ffb52e'), bagTrails = Array.from({ length: 60 }, () => new Trail(12)); const ballCols = { plasma: [C('#ff18b0', 1.15), C('#ff7ad8', 1.15)], ember: [C('#ff2a08', 1.15), C('#ffa21e', 1.3)], quark: [C('#ff1450', 1.15), C('#ff6aa0', 1.15)], fireball: [C('#ff2a08', 1.15), C('#ffb02e', 1.35)], shell: [C('#ff1420', 1.2), C('#ff7a1e', 1.7)], rock: [C('#e01808', 1.1), C('#ff6a1e', 1.5)], numeral: [C('#ff1420', 1.2), C('#ff9a1e', 1.6)], shard: [C('#ff1468', 1.2), C('#ff8ab8', 1.7)] };
  const GOLDT = 0xffd35a, wasAlive = new Uint8Array(1000); let acc = 0;
  return {
    clear() { bagTrails.forEach((t) => t.clear()); wasAlive.fill(0); },
    update(G, dt, clock) {
      for (const c of all) c.begin(); acc += dt; const puff = acc > 0.03; if (puff) acc = 0; let nb = 0;
      okN = okC; okC = 0;                                                          // golden needles last frame: thin the trails in a full storm
      for (let i = 0; i < G.shots.length; i++) {
        const s = G.shots[i]; if (!s.alive) { wasAlive[i] = 0; continue; } const fresh = !wasAlive[i]; wasAlive[i] = 1; const z0 = s.scale || 1, z = z0 <= 1.5 ? z0 : 1.5 + (z0 - 1.5) * 0.3, sp = Math.hypot(s.vx, s.vz), ok = s.ok, sx = Math.sin(s.rot), cz = Math.cos(s.rot);
        if (s.kind === 'needle') {
          const k = (ok ? 1.35 : 1) * z; needle.add(s.x, s.y, s.z, 0, s.rot, clock * 9 + i, k, k, k, 0, ok ? 0.9 : 0.35, ok ? GOLDT : null); const storm = okN > 60; if (ok) okC++; const L = Math.min(sp * s.t, ok ? (storm ? 2.6 : 4.2) : 3.6) * z; if (!ok || !storm || i % 3 === 0) ps.put(ok ? T.yarnG : T.yarn, s.x - sx * (L + 0.7 * k), s.y, s.z - cz * (L + 0.7 * k), sx * L, 0, cz * L, z, null, null, 0, (i * 0.37) % 1);
          if (ok && (!storm || i % 3 === 1)) ps.put(T.glow, s.x, s.y, s.z, 0, 0, 0, 1.15 * k, C('#ff8a1e', 0.4), C('#ffe08a', 0.7));
        } else if (s.kind === 'cat') {
          const hi = Math.min(1, Math.max(0, (s.y - 5) / 13)), k = (ok ? 1.3 : 0.98) * z * Math.min(1, 0.4 + s.t * 5) * (1 - 0.6 * hi), wob = Math.sin(clock * 9 + i * 2) * 0.14, y = s.y + 0.15 + Math.sin(clock * 6 + i) * 0.12, roll = Math.sin(clock * 5 + i * 1.7) * 0.35; fur.add(s.x, y, s.z, -0.12 + wob * 0.6, s.rot, roll, k, k, k, 0, 0.12, FUR[i % FUR.length]); kit.add(s.x, y, s.z, -0.12 + wob * 0.6, s.rot, roll, k, k, k, 0, ok ? 0.8 : 0.1, ok ? GOLDT : null, 0.6);
          const fl = (1.5 + 0.35 * Math.sin(clock * 50 + i * 3)) * k, bx = s.x - sx * 0.9 * k, bz = s.z - cz * 0.9 * k, by = y + 0.62 * k; ps.put(ok ? T.blue : T.flame, bx, by, bz, -sx * fl, -0.1, -cz * fl, k * (ok ? 1.3 : 1), null, null, 0, (i * 0.61) % 1); if (ok) ps.put(T.glow, s.x, y, s.z, 0, 0, 0, 1.7 * k, C('#ff8a1e', 0.4), C('#ffd23e', 0.5));
          if (puff && hi < 0.15 && (!ok || (i + ((clock * 30) | 0)) % 2)) ps.spawn(ok ? T.smokeG : T.smoke, bx - sx * fl * 0.8, by, bz - cz * fl * 0.8, -sx * 2 + (ps.rnd() - 0.5) * 2, 0.6, -cz * 2 + (ps.rnd() - 0.5) * 2, Math.min(k, 1.3), 0.7 + ps.rnd() * 0.4);
        } else if (s.kind === 'denture') {
          const k = (ok ? 1.55 : 1.12) * z, ch = Math.abs(Math.sin(clock * 21 + i)), hop = Math.abs(Math.sin(clock * 10 + i)) * 0.35, y = s.y + hop; jawU.add(s.x, y + 0.12 * k, s.z, -0.15 - ch * 0.5, s.rot, 0, k, k, k, 0, ok ? 0.5 : 0.1, ok ? GOLDT : null, 0.75); jawL.add(s.x, y - 0.1 * k, s.z, 0.1 + ch * 0.42, s.rot, 0, k, k, k, 0, ok ? 0.5 : 0.1, ok ? GOLDT : null, 0.75);
          const L = Math.min(sp * s.t, 3) * z; if (L > 0.3) ps.put(T.teeth, s.x - sx * L, y, s.z - cz * L, sx * L, 0, cz * L, k * 1.1, ok ? C('#ffb52e', 1) : null, null); if (ok) ps.put(T.glow, s.x, y, s.z, 0, 0, 0, 1.4 * k, C('#ff8a1e', 0.35), C('#ffd23e', 0.45));
        } else if (s.kind === 'doily') {
          const r = clock * 15 + i; ps.put(ok ? T.laceG : T.lace, s.x, s.y, s.z, 0, 0, 0, z, null, null, r); ps.put(T.ring, s.x, s.y - 0.02, s.z, 0, 0, 0, z * (ok ? 1.5 : 1) * (1 + 0.08 * Math.sin(clock * 30 + i)), ok ? C('#ff8a1e') : null, null, 0, 0, 0.55);
          if (puff && (ok || (i + ((clock * 30) | 0)) % 2)) ps.spawn(T.spark, s.x + (ps.rnd() - 0.5) * 1.6 * z, s.y, s.z + (ps.rnd() - 0.5) * 1.6 * z, 0, 0.5, 0, 1, 1, ok ? null : C('#8fe9ff'));
        } else {                                                            // handbag
          const k = (ok ? 1.2 : 1.12) * z, tr = bagTrails[nb++ % 60]; if (fresh) tr.clear(); bag.add(s.x, s.y + 0.1, s.z, -1.0 + Math.sin(clock * 8 + i) * 0.22, Math.atan2(s.x - G.player.x, s.z - G.player.z), Math.sin(clock * 11 + i * 2) * 0.3, k, k, k, 0, ok ? 0.4 : 0.12, ok ? GOLDT : null, 0.8);
          tr.push(s.x, s.y, s.z, 0.45); rb.strip(tr.p, tr.n, 0.1, 0.72 * k, ok ? C('#ff8a1e', 1.1) : C('#a24bff', 1.0), 0.75, ok ? C('#fff0a0', 1.8) : C('#ffc2ff', 1.5), RB.SWOOSH);
        }
      }
      for (let j = nb; j < 60; j++) if (bagTrails[j].n) bagTrails[j].clear();
      for (let i = 0; i < G.eshots.length; i++) {
        const s = G.eshots[i]; if (!s.alive) continue; const z = (s.scale || 1) * Math.max(0.7, (s.r || 0.5) / 0.55), y = s.y, pop = Math.min(1, 0.3 + s.t * 7), sx = Math.sin(s.rot), cz = Math.cos(s.rot), b = ballCols[s.kind] || ballCols.shell, sd = (i * 0.37) % 1; const sp = Math.hypot(s.vx, s.vz);
        gr.put(GR.SHADOW, s.x, s.z, 0.75 * z, 0.75 * z, 0, RIM, RIM, 0.55);
        const L = Math.min(sp * s.t, sp * 0.28 + 0.5); const tail = (w, l, c, h) => { if (L > 0.25) ps.put(T.dtail, s.x - (s.vx / (sp || 1)) * 0.15, y, s.z - (s.vz / (sp || 1)) * 0.15, -(s.vx / (sp || 1)) * L * l, 0, -(s.vz / (sp || 1)) * L * l, w * z * pop, c, h, 0, sd); };
        const kd = s.kind;
        if (kd === 'shell') { tail(0.55, 1.1, null, null); ps.put(T.glow, s.x, y, s.z, 0, 0, 0, 1.5 * z, C('#ff1420', 0.8), C('#ff5a1e', 0.8)); shell.add(s.x, y, s.z, 0, s.rot, clock * 10, 1.15 * z * pop, undefined, undefined, 0, 0.2); }
        else if (kd === 'rock') { ps.put(T.dangerN, s.x, y, s.z, 0, 0, 0, 1.12 * z * pop, b[0], C('#ff5a1e', 1.4), 0, sd); rock.add(s.x, y, s.z, clock * 5 + i, i, clock * 3, 1.15 * z * pop, undefined, undefined, 0, 0.25); }
        else if (kd === 'numeral') { ps.put(T.dangerN, s.x, y - 0.2, s.z, 0, 0, 0, 1.2 * z * pop, b[0], C('#8a0a1c', 1), 0, sd); (i & 1 ? n12 : n6).add(s.x, y + 0.25, s.z, 0.35, Math.sin(clock * 5 + i) * 0.5, Math.sin(clock * 7 + i) * 0.2, 1.05 * z * pop, undefined, undefined, 0, 0.4); }
        else if (kd === 'shard') { tail(0.42, 0.9, b[0], b[1]); ps.put(T.glow, s.x, y, s.z, 0, 0, 0, 1.5 * z, C('#ff1468', 0.9), C('#ff5a90', 0.8)); shard.add(s.x, y, s.z, 0, s.rot, clock * 8 + i, 1.25 * z * pop, undefined, undefined, 0, 0.5); }
        else if (kd === 'fireball') { tail(1.0, 1.5, b[0], b[1]); ps.put(T.danger, s.x, y, s.z, 0, 0, 0, 1.15 * z * pop, b[0], b[1], 0, sd); }
        else if (kd === 'ember') { tail(0.62, 0.9, b[0], b[1]); ps.put(T.danger, s.x, y, s.z, 0, 0, 0, 0.85 * z * pop, b[0], b[1], 0, sd); }
        else if (kd === 'quark') { ps.put(T.danger, s.x, y, s.z, 0, 0, 0, 0.78 * z * pop, b[0], b[1], 0, sd); for (let q = 0; q < 3; q++) { const a = clock * 9 + i + q * 2.094; ps.put(T.danger, s.x + Math.sin(a) * 0.95 * z, y + Math.sin(a * 1.3) * 0.3, s.z + Math.cos(a) * 0.95 * z, 0, 0, 0, 0.36 * z * pop, q === 1 ? C('#ff2a08', 1.2) : b[0], C('#fff0c0', 1.4), 0, sd); } }
        else { ps.put(T.swoosh, s.x - sx * L, y, s.z - cz * L, sx * L, 0, cz * L, 0.8 * z, b[0], b[1]); ps.put(T.danger, s.x, y, s.z, 0, 0, 0, 0.98 * z * pop, b[0], b[1], 0, sd); }
      }
      for (const c of all) c.end();
    },
  };
}
