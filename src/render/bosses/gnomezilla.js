// GNOMEZILLA, lord of the lawn: sixteen units of chipped ceramic, moss and resentment. Fishing rod with somebody's shed on the end of it.
import { ring, Rig, Limb, Rope, Spring, Pose, surf, lock, grid, def, sm, tint, canvasTex, col, hash, smooth, pulse, V, THREE, damp, clamp, TAU } from './common.js';
import { box, sph, cyl, cone, torus, caps, lathe, tube, ico, extrude } from '../geo.js';
import { ease } from '../../core/rng.js';

const CERAMIC = /* glsl */`
  vec4 k0 = det(vOP, vON, .055), k1 = det(vOP + 3.1, vON, .23);
  base *= .9 + .2 * smoothstep(.35, .65, k0.b);                                   // hand-painted mottling
  float bs = det(vOP * vec3(1., 3.5, 1.), vON, .12).a; base *= .955 + .09 * bs;    // brush strokes
  float ch = k0.b * .72 + k1.b * .28, c0 = smoothstep(CHIP - .014, CHIP - .006, ch), c1 = smoothstep(CHIP, CHIP + .004, ch);
  base *= 1. - .26 * smoothstep(.07, .02, det(vOP, vON, .19).r) * step(.45, k0.b); // crazed glaze
  base = mix(base, base * .3, c0); base = mix(base, vec3(.74, .40, .23) * (.8 + .35 * k1.a), c1);
  spec = .42 * (1. - c0);
  #ifdef MOSS
    float ms = n.y * .75 + (k0.b - .5) * 1.5 + (k1.b - .5) * .5 + MOSS; float m0 = smoothstep(.70, .72, ms), m1 = smoothstep(.76, .78, ms);
    base = mix(base, base * .45, m0); base = mix(base, mix(vec3(.10, .23, .04), vec3(.33, .55, .10), smoothstep(.3, .8, k1.a) * .6 + .4 * smoothstep(.8, 1.2, ms)), m1); spec *= 1. - m1;
  #endif`;
const cer = (rig, moss, chip = 0.86, o = {}) => { const m = rig.mat({ specLo: 0.966, ...o, detail: CERAMIC + (o.detail || '') }); m.defines.CHIP = chip.toFixed(3); if (moss != null) m.defines.MOSS = moss.toFixed(3); return m; };
const SKIN = '#e0a07e', SKIN2 = '#c97a5e', BLUE = '#2456c4', BLUE2 = '#16368c', RED = '#d3202c', RED2 = '#8f1020', CREAM = '#f4eee0', LEATH = '#6b3a20', LEATH2 = '#43210f', GOLD = '#e0a82e';

function miniGnome() { return [lathe([[0, 0], [0.42, 0.02], [0.38, 0.5], [0.24, 0.75], [0, 0.8]], '#2f8f4e', 12), sph(0.25, SKIN, 12, 8).at(0, 0.92, 0), lock(0.55, 0.24, CREAM, { curl: 0.1 }).at(0, 0.92, 0.12), cone(0.27, 0.62, RED, 12).at(0, 1.32, 0), sph(0.07, SKIN2, 8, 6).at(0, 0.95, 0.26), box(0.06, 0.06, 0.03, '#140a1e').at(0.1, 1.02, 0.24), box(0.06, 0.06, 0.03, '#140a1e').at(-0.1, 1.02, 0.24)]; }

export function createGnomezilla(ctx) {
  const rig = new Rig(ctx, { h: 16, crackCol: '#ff9a2e', crackGlow: 2.2, breakV: 24, breakG: 10, shadow: 6.2, ink: 0.13, chunk: 1.5, seed: 11 });
  const uHat = { value: new THREE.Vector2() }, uBeard = { value: new THREE.Vector2() };
  const M = cer(rig, null), MM = cer(rig, 0.02), MH = cer(rig, -0.12, 0.85, { uniforms: { uHat }, vdecl: 'uniform vec2 uHat;', vert: 'float hq = max(0., p.y - .8) / 5.; p.xz += uHat * hq * hq * 5.;' });
  const hatInk = surf(rig.S, { outline: true, thick: 0.13, uniforms: { uHat }, vdecl: 'uniform vec2 uHat;', vert: 'float hq = max(0., p.y - .8) / 5.; p.xz += uHat * hq * hq * 5.;' });
  const bv = 'float bq = max(0., -p.y) / 5.; p.xz += uBeard * bq * bq * 5.;', MB = rig.mat({ uniforms: { uBeard }, vdecl: 'uniform vec2 uBeard;', vert: bv, detail: 'vec4 k0 = det(vOP * vec3(3.2, .5, 3.2), vON, .1); base *= .86 + .24 * smoothstep(.3, .7, k0.a); base = mix(base, base * vec3(.55, .62, .4), smoothstep(.80, .84, det(vOP, vON, .07).b));' }), beardInk = surf(rig.S, { outline: true, thick: 0.11, uniforms: { uBeard }, vdecl: 'uniform vec2 uBeard;', vert: bv });
  const plain = rig.mat({}), eyeM = rig.mat({ detail: 'spec = 1.;', specLo: 0.965 });

  // ---------- torso
  const torso = rig.pivot(rig.group, 0, 3.2, 0);
  const coat = lathe([[0, -0.75], [3.0, -0.95], [3.62, -0.85], [3.66, -0.5], [3.5, 0.3], [3.38, 1.4], [3.42, 2.4], [3.2, 3.5], [2.85, 4.5], [2.3, 5.2], [1.4, 5.65], [0, 5.75]], BLUE, 44);
  const T = [coat, ring(3.6, 0.2, '#e8d9b0', 8, 44).at(0, -0.72, 0), ring(3.4, 0.36, LEATH2, 8, 44, (v) => { v.y = v.y * 1.55 + 1.85; })];
  T.push(ring(1.95, 0.42, BLUE2, 10, 30, (v) => { v.y += 5.3 - v.z * 0.1; }));                                                     // collar
  for (const y of [0.35, 1.05, 2.75, 3.5, 4.2]) T.push(sph(0.24, GOLD, 12, 8).scl(1, 1, 0.6).at(0, y, 3.42 - Math.max(0, y - 2.4) * 0.22));
  for (const s of [-1, 1]) T.push(box(1.35, 1.05, 0.18, BLUE2).at(0, 0, 3.46).rot(0, s * 0.72, 0).at(0, 0.35, 0), box(1.45, 0.3, 0.26, '#e8d9b0').at(0, 0.5, 3.5).rot(0, s * 0.72, 0).at(0, 0.35, 0));   // pockets
  for (let i = 0; i < 9; i++) { const a = 2.2 + i * 0.24; T.push(box(0.16, 0.5, 0.1, '#a8733c').at(0, 1.85, 3.74).rot(0, a, 0)); }
  const torsoM = rig.part(torso, T, MM); torsoM.scale.set(1, 1, 0.94);
  // satellite dish belt buckle
  const dish = rig.pivot(torso, 0, 1.75, 3.55), DM = cer(rig, null, 0.9); rig.mesh(dish, [grid(26, 5, (u, v, o) => { const a = u * TAU, r = v * 1.35; o.set(Math.cos(a) * r, Math.sin(a) * r, v * v * 0.55 - 0.05); }, '#e9e6da', true), grid(26, 5, (u, v, o) => { const a = u * TAU, r = v * 1.38; o.set(Math.cos(a) * r, Math.sin(a) * r, v * v * 0.55 - 0.16); }, GOLD), torus(1.36, 0.1, GOLD, 8, 30).at(0, 0, 0.46), ...[0, 2.1, 4.2].map((a) => tube([[Math.cos(a) * 1.25, Math.sin(a) * 1.25, 0.42], [0, 0, 1.35]], 0.055, '#5a6070', 3, 5)), sph(0.24, '#2a2f3c', 10, 8).at(0, 0, 1.3), sph(0.1, '#ff3030', 8, 6).lit(3).at(0, 0, 1.52), torus(0.62, 0.035, '#b9b4a4', 5, 24).at(0, 0, 0.1)], DM);
  // shoulder garden
  const MU = []; const mush = (x, y, z, s, rz) => [lathe([[0, 0], [0.13, 0], [0.09, 0.3], [0.11, 0.5], [0, 0.5]], '#efe6d2', 9).scl(s).rot(0, 0, rz).at(x, y, z), lathe([[0, 0.38], [0.42, 0.4], [0.38, 0.62], [0.2, 0.78], [0, 0.82]], RED, 14).scl(s).rot(0, 0, rz).at(x, y, z), ...[[0.2, 0.66, 0.18], [-0.16, 0.7, 0.16], [0.02, 0.62, 0.33], [-0.24, 0.62, -0.1]].map(([a, b, c]) => sph(0.065, '#fff4e4', 6, 5).at(a, b, c).scl(s).rot(0, 0, rz).at(x, y, z))];
  MU.push(...mush(2.35, 4.95, 0.6, 1.5, -0.35), ...mush(2.75, 4.55, 1.05, 1.0, -0.6), ...mush(2.0, 5.15, -0.1, 0.8, -0.1), ...mush(-2.6, 4.7, 0.5, 0.75, 0.5));
  for (let i = 0; i < 26; i++) { const a = hash(i) * TAU, r = 0.7 * hash(i + 40); MU.push(cone(0.09, 0.5 + hash(i + 9) * 0.5, i % 3 ? '#4f9a2c' : '#83c23a', 4).rot(hash(i + 3) - 0.5, 0, hash(i + 5) - 0.5).at(2.1 + Math.cos(a) * r, 5.1 - Math.abs(Math.cos(a) * r) * 0.35, 0.2 + Math.sin(a) * r)); }
  const vine = []; for (let i = 0; i <= 26; i++) { const a = 1.0 + i * 0.12, y = -0.6 + i * 0.13; const rr = 3.62 - Math.max(0, y - 2) * 0.1; vine.push([Math.sin(a) * rr, y, Math.cos(a) * rr * 0.95]); }
  MU.push(tube(vine, 0.075, '#3d6b1f', 50, 5)); vine.forEach((q, i) => { if (i % 2) return; const a = 1.0 + i * 0.12, s = 0.32 + hash(i) * 0.2; MU.push(extrude([[0, -0.5], [0.45, -0.1], [0.3, 0.3], [0, 0.65], [-0.3, 0.3], [-0.45, -0.1]], 0.05, i % 4 ? '#5aa52e' : '#7cc53c').scl(s * 1.3).rot(0, a, (hash(i + 7) - 0.5) * 2).at(q[0] * 1.03, q[1] + 0.1, q[2] * 1.03)); });
  rig.part(torso, MU, plain, 0, 0, 0, { inked: true });

  // ---------- head
  const head = rig.pivot(torso, 0, 5.6, 0.25), H = [];
  H.push(def(sph(2.35, SKIN, 36, 26), (v) => { v.y *= 0.96; if (v.z > 0) { const k = Math.exp(-((Math.abs(v.x) - 1.1) ** 2 + (v.y + 0.35) ** 2) * 1.1); v.z += k * 0.3; const e = Math.exp(-((Math.abs(v.x) - 0.95) ** 2 + (v.y - 0.45) ** 2) * 3.2); v.z -= e * 0.35; } }).at(0, 1.5, 0));
  for (const s of [-1, 1]) H.push(sph(0.72, '#dd6a58', 18, 12).scl(1.05, 0.85, 0.55).at(s * 1.32, 1.05, 1.78), def(cone(0.6, 1.9, SKIN, 14), (v) => { v.z *= 0.45; }).rot(0, 0, -s * 1.15).at(s * 2.75, 1.85, -0.1), def(cone(0.36, 1.3, SKIN2, 12), (v) => { v.z *= 0.4; }).rot(0, 0, -s * 1.15).at(s * 2.7, 1.8, 0.12));
  for (const s of [-1, 1]) H.push(sph(0.8, '#5a2430', 18, 14).scl(1.05, 0.92, 0.5).at(s * 0.99, 2.12, 1.72));                                                        // sunken sockets
  H.push(sph(0.78, '#d9553f', 26, 20).scl(1.15, 0.92, 1).at(0, 1.18, 2.6), sph(0.4, '#cc4a38', 16, 12).at(0.6, 1.0, 2.35), sph(0.4, '#cc4a38', 16, 12).at(-0.6, 1.0, 2.35), sph(0.13, '#4a1512', 8, 6).at(0.28, 0.55, 2.85), sph(0.13, '#4a1512', 8, 6).at(-0.28, 0.55, 2.85), sph(0.15, '#e88a6a', 10, 8).at(-0.4, 1.5, 3.2));                                                           // the nose (with wart)
  rig.part(head, H, cer(rig, null, 0.93));
  rig.part(head, [def(sph(1.35, '#2a0610', 22, 16), (v) => { v.z *= 0.62; v.y *= 1.35; }).at(0, -0.45, 1.5), box(0.52, 0.75, 0.24, '#f1e4bd').rot(0.05, 0, 0.05).at(-0.29, 0.32, 2.3), box(0.48, 0.58, 0.24, '#e6d49a').rot(0.05, 0, -0.08).at(0.28, 0.4, 2.3), box(0.38, 0.45, 0.22, GOLD).at(0.78, 0.44, 2.15), box(0.36, 0.4, 0.22, '#e6d49a').at(-0.8, 0.46, 2.12)], plain);
  // eyes
  const eye = {}; for (const s of [-1, 1]) {
    const e = rig.pivot(head, s * 0.99, 2.14, 1.86); eye[s] = { e, ball: rig.part(e, [sph(0.58, '#f4efdf', 22, 16), sph(0.33, '#ff2a1e', 16, 12).lit(0.9).scl(1, 1, 0.45).at(0, 0, 0.47), sph(0.17, '#1a0410', 12, 8).scl(1, 1, 0.4).at(0, 0, 0.59), sph(0.07, '#fff', 8, 6).lit(1).at(0.12, 0.14, 0.62)], eyeM), lid: rig.part(e, [grid(18, 7, (u, v, o) => { const a = Math.PI * u, b = Math.PI * 0.5 * v; o.set(-Math.cos(a) * Math.cos(b) * 0.65, Math.sin(b) * 0.65, Math.sin(a) * Math.cos(b) * 0.65); }, SKIN2)], plain), low: rig.part(e, [grid(16, 5, (u, v, o) => { const a = Math.PI * u, b = Math.PI * 0.5 * v; o.set(Math.cos(a) * Math.cos(b) * 0.64, -Math.sin(b) * 0.64, Math.sin(a) * Math.cos(b) * 0.64); }, SKIN2)], plain) };
    const L = [[2.5, 0.5, 1.62, 0, 0.12, 0.1, CREAM], [2.1, 0.44, 1.32, 0.05, -0.12, 0.16, '#fff'], [2.2, 0.42, 1.82, 0, 0.32, -0.05, '#d8d0c4'], [1.5, 0.38, 1.1, 0.35, -0.14, 0.05, '#cfc7ba']].map(([l, r, a, x, y, z, c]) => def(lock(l, r, c, { seg: 9, rings: 8, bulge: 0.3 }).rot(0, 0, s * a).at(s * (x - 0.75), y, z), (v) => { const t = Math.max(0, s * v.x + 0.6) / 2; v.z -= t * t * 0.75; v.y += t * t * 0.35; }));
    eye[s].brow = rig.part(head, L, MB, s * 0.98, 2.78, 2.22, { inked: beardInk });
  }
  // beard on the jaw
  const jaw = rig.pivot(head, 0, 0.75, 0.4), B = []; let n = 0;
  B.push(def(sph(1.9, '#c4bdb0', 26, 16), (v) => { v.y = v.y * (v.y > 0 ? 0.35 : 1.7) - 0.35; v.z = v.z * 0.8 + 0.35; v.x *= 1.1; }));
  for (let j = 0; j < 5; j++) { const cnt = [15, 14, 12, 9, 6][j], yy = [0.35, -0.35, -1.15, -2.0, -2.8][j], sp = [1.95, 1.75, 1.5, 1.15, 0.7][j], R = [2.25, 2.2, 2.0, 1.65, 1.1][j]; for (let i = 0; i < cnt; i++, n++) { const q = cnt > 1 ? i / (cnt - 1) - 0.5 : 0, a = q * 2 * sp, L = (1.75 + 0.5 * hash(n + 2)) * (1 - Math.abs(q) * 0.55) * [0.95, 1.05, 1.1, 1.2, 1.35][j]; B.push(lock(L, 0.52 + 0.1 * hash(n), '#fff', { curl: 0.22 + 0.2 * hash(n + 5), side: (hash(n + 8) - 0.5) * 0.3, seg: 8, rings: 6 }).grad('#efe8d8', '#a79db0').rot(-0.18 - j * 0.03, a, 0).at(Math.sin(a) * R, yy + Math.abs(q) * 0.7 * (j < 3 ? 1 : 0.4), Math.cos(a) * R * 0.82 + 0.05)); } }
  const lip = def(torus(0.95, 0.2, '#b84a44', 8, 20, Math.PI), (v) => { v.y = -v.y * 0.42; }).at(0, 0.62, 2.0); B.push(lip, ...[-0.5, -0.05, 0.42].map((x, i) => box(0.4, 0.34 + 0.1 * (i % 2), 0.2, ['#e6d49a', '#f1e4bd', '#d8c27e'][i]).rot(0, 0, (i - 1) * 0.1).at(x, 0.48, 1.98)), def(sph(0.72, '#f0607a', 16, 12), (v) => { v.y *= 0.45; if (Math.abs(v.x) < 0.12) v.y -= 0.06; }).at(0, 0.42, 1.65));
  rig.mesh(jaw, B, MB, beardInk);
  // things living in the beard: a robin, a trowel, daisies
  const robin = rig.part(jaw, [sph(0.36, '#7a5636', 12, 10).scl(1, 1.05, 1.1), sph(0.27, '#ff5a22', 12, 8).at(0, -0.02, 0.17), sph(0.05, '#120810', 6, 5).at(0.14, 0.14, 0.33), sph(0.05, '#120810', 6, 5).at(-0.14, 0.14, 0.33), cone(0.07, 0.2, '#e8b030', 6).rot(1.57, 0, 0).at(0, 0.05, 0.46)], plain, 1.15, -1.35, 2.25);
  const dais = (x, y, z, s) => [...[0, 1, 2, 3, 4, 5, 6].map((i) => sph(0.16, '#fff6ee', 7, 5).scl(1.1, 0.7, 0.35).at(0.2, 0, 0).rot(0, 0, i * 0.9).scl(s).at(x, y, z)), sph(0.13, '#ffc21e', 8, 6).scl(s, s, s * 0.6).at(x, y, z + 0.05)];
  rig.part(jaw, [box(0.12, 0.9, 0.1, '#9aa3b0').rot(0.2, 0, 0.6).at(-1.05, -2.1, 2.1), extrude([[0, -0.75], [0.3, -0.2], [0.26, 0.2], [-0.26, 0.2], [-0.3, -0.2]], 0.08, '#c4ccd6').rot(0.2, 0, 0.6).at(-0.78, -2.5, 2.05), cyl(0.13, 0.15, 0.7, '#e06a1c', 8).rot(0.2, 0, 0.6).at(-1.45, -1.55, 2.0), ...dais(0.5, -2.55, 2.15, 1), ...dais(0.15, -1.2, 2.5, 0.85), ...dais(-1.75, -0.6, 1.75, 0.9)], plain);
  // moustache
  const stache = {}; for (const s of [-1, 1]) stache[s] = rig.part(head, [lock(3.1, 0.62, '#fff', { curl: 0.0, side: 0, seg: 10, rings: 9 }).grad(CREAM, '#f3ecdc').rot(0, 0, s * 1.15), lock(2.3, 0.45, '#cfc7ba', { curl: 0.1, seg: 8, rings: 7 }).rot(0, 0, s * 0.72).at(s * 0.1, -0.12, -0.12), lock(1.7, 0.4, CREAM, { seg: 8, rings: 6 }).rot(0, 0, s * 1.5).at(0, 0.18, 0.1)].map((q) => def(q, (v) => { const t = Math.abs(v.x) / 2.8; v.y += t * t * 1.5; v.z -= t * t * 1.5; })), MB, s * 0.12, 0.78, 2.55, { inked: beardInk });
  // hat (bends in the vertex shader)
  const hat = rig.pivot(head, 0, 3.0, -0.2), hatC = (y) => { const q = clamp(y / 5.6, 0, 1); return [Math.sin(q * 2.2) * 0.35 - q * q * 0.75, -q * q * 1.3]; };
  const hatR = (q) => 2.72 * Math.pow(1 - q, 0.82) + 0.16 * (1 - q) * Math.sin(q * 21);
  const cone1 = grid(40, 22, (u, v, o) => { const a = u * TAU, y = v * 5.7, [cx, cz] = hatC(y), R = Math.max(0.02, hatR(v)) * (1 + 0.035 * Math.sin(a * 3 + v * 9)); o.set(Math.cos(a) * R + cx, y - 0.1 + 0.25 * Math.sin(a * 2 + 1) * (1 - v), -Math.sin(a) * R * 0.97 + cz); }, RED).grad('#ee3038', RED2);
  const Hh = [cone1, ring(2.68, 0.38, '#b0162a', 12, 40, (v) => { v.y = v.y * 1.15 + 0.02 + 0.12 * Math.sin(Math.atan2(v.x, v.z) * 5); })];
  const onHat = (a, y, lift = 0.05) => { const [cx, cz] = hatC(y), R = hatR(y / 5.7) + lift; return [Math.sin(a) * R + cx, y - 0.1, Math.cos(a) * R + cz]; };
  const patch = (a0, y0, w, h, c, c2) => { const G2 = grid(6, 6, (u, v, o) => o.set(...onHat(a0 + (u - 0.5) * w, y0 + (v - 0.5) * h, 0.07)), c); tint(G2, (x, y, z, nx, ny, nz, o) => { const k = Math.floor((y - y0) * 5) + Math.floor(Math.atan2(x, z) * 9); if (k & 1) o.set(c2); }); Hh.push(G2); for (let i = 0; i < 16; i++) { const q = i / 16, sd = Math.floor(q * 4), f = q * 4 - sd - 0.5, [u, v] = [[f, -0.5], [0.5, f], [-f, 0.5], [-0.5, -f]][sd]; Hh.push(box(0.07, 0.22, 0.09, '#ffe9b8').rot(0, 0, sd % 2 ? 1.57 : 0).rot(0, a0 + u * w, 0).at(...onHat(a0 + u * w, y0 + v * h, 0.1))); } };
  patch(0.45, 1.9, 0.62, 1.15, '#e8b23a', '#c5482a'); patch(-1.7, 2.6, 0.7, 1.0, '#3f7fd6', '#274d9a'); patch(2.9, 1.7, 0.7, 1.2, '#4c9a4a', '#2c6a34');
  for (const [a, s] of [[-0.55, 1.25], [-0.85, 0.95], [-0.32, 0.8]]) Hh.push(...dais(0, 0, 0, s).map((q) => q.rot(0, a, 0).at(Math.sin(a) * 3.12, 0.12 + 0.1 * s, Math.cos(a) * 3.05)));
  rig.mesh(hat, Hh, MH, hatInk);
  // price tag
  const tag = rig.pivot(hat, 2.45, 0.0, 1.55); rig.mesh(tag, [tube([[0, 0.1, 0], [0.15, -0.35, 0.1], [0, -0.75, 0.05]], 0.03, '#efe6d2', 8, 4)], plain);
  const tagTex = canvasTex(512, 320, (x, w, h) => { x.fillStyle = '#ffe600'; x.beginPath(); x.moveTo(70, 6); x.lineTo(w - 6, 6); x.lineTo(w - 6, h - 6); x.lineTo(70, h - 6); x.lineTo(6, h / 2 + 60); x.lineTo(6, h / 2 - 60); x.fill(); x.lineWidth = 12; x.strokeStyle = '#140a1e'; x.stroke(); x.fillStyle = '#e0162c'; x.textAlign = 'center'; x.font = '74px "Luckiest Guy", Impact, sans-serif'; x.fillText('REDUCED', w / 2 + 20, 92); x.fillStyle = '#140a1e'; x.font = '128px "Luckiest Guy", Impact, sans-serif'; x.fillText('£4.99', w / 2 + 20, 212); x.font = '40px "Luckiest Guy", Impact, sans-serif'; x.fillText('(slightly chipped)', w / 2 + 20, 276); });
  const tg = new THREE.PlaneGeometry(1.9, 1.2, 1, 1); tg.rotateZ(-0.12); rig.label(tag, tg, tagTex, { x: 0.05, y: -1.32, z: 0.12 });
  // pigeon (with its own tiny hat)
  const pig = rig.pivot(rig.group); rig.mesh(pig, [def(sph(0.62, '#8b93a8', 18, 12), (v) => { v.z *= 1.35; if (v.z < 0) { v.y += v.z * v.z * 0.15; v.x *= 1 + v.z * 0.35; } }).at(0, 0.62, 0), sph(0.36, '#5d6fa8', 12, 10).scl(1, 1.2, 1).at(0, 1.05, 0.5), box(0.5, 0.08, 0.7, '#5a6078').rot(-0.35, 0, 0).at(0, 0.75, -1.05), sph(0.42, '#a4acc0', 12, 8).scl(0.35, 0.8, 1.5).at(0.52, 0.65, -0.1), sph(0.42, '#a4acc0', 12, 8).scl(0.35, 0.8, 1.5).at(-0.52, 0.65, -0.1), box(0.06, 0.5, 0.06, '#ff7a4a').at(0.2, 0.05, 0.1), box(0.06, 0.5, 0.06, '#ff7a4a').at(-0.2, 0.05, 0.1)], plain);
  const pigH = rig.part(pig, [sph(0.33, '#6d7894', 14, 10).at(0, 0.15, 0.05), sph(0.3, '#3f8f7a', 12, 8).scl(1, 0.5, 1).at(0, -0.1, 0.02), cone(0.1, 0.32, '#ffb03a', 6).rot(1.7, 0, 0).at(0, 0.1, 0.45), sph(0.12, '#ff8a1e', 10, 8).at(0.24, 0.22, 0.18), sph(0.12, '#ff8a1e', 10, 8).at(-0.24, 0.22, 0.18), sph(0.06, '#120810', 6, 5).at(0.32, 0.23, 0.23), sph(0.06, '#120810', 6, 5).at(-0.32, 0.23, 0.23), cone(0.26, 0.62, RED, 12).rot(-0.2, 0, 0.12).at(0, 0.68, -0.05)], plain, 0, 1.45, 0.62);

  // ---------- legs + arms
  const boot = () => [def(sph(1.25, LEATH, 24, 16), (v) => { if (v.y < -0.55) v.y = -0.55 + (v.y + 0.55) * 0.2; v.z = v.z * 1.5 + 0.75; if (v.z > 1.6) v.y += (v.z - 1.6) * 0.35; }), box(2.5, 0.34, 3.9, '#20100a').at(0, -0.72, 0.75), cyl(1.15, 1.2, 1.0, LEATH, 20).at(0, 0.5, -0.05), ring(1.17, 0.22, '#e8d9b0', 8, 22).at(0, 1.0, 0), box(2.5, 0.42, 0.5, LEATH2).at(0, 0.18, 1.15), box(0.75, 0.62, 0.2, GOLD).at(0, 0.24, 1.48), box(0.4, 0.3, 0.24, LEATH2).at(0, 0.24, 1.5)];
  const legs = {}; for (const s of [-1, 1]) legs[s] = new Limb(rig, torso, [s * 1.6, -0.35, 0], 1.45, 1.45, rig.part(rig.group, [def(caps(1.12, 1.0, '#6a4a2c', 6, 20), () => {}).at(0, -0.72, 0)], MM), rig.part(rig.group, [cyl(1.02, 0.98, 1.6, '#5c3f26', 20).at(0, -0.7, 0), box(0.8, 0.8, 0.12, '#a8733c').rot(0, 0, 0.2).at(0.1, -0.3, 1.0)], M), rig.part(rig.group, s > 0 ? [...boot(), ...mush(0.4, 0.75, 1.9, 0.9, -0.1).slice(0, 6)] : boot(), MM));
  const sleeve = () => [def(caps(0.98, 1.6, BLUE, 6, 22), (v) => { v.x *= 1 + 0.06 * Math.sin(v.y * 7); }).at(0, -1.1, 0)], fore = () => [def(caps(0.86, 1.5, BLUE, 6, 20), (v) => { const k = 1 - v.y * 0.06; v.x *= k; v.z *= k; }).at(0, -1.0, 0), cyl(1.08, 1.02, 0.6, '#e8d9b0', 22).at(0, -2.0, 0), sph(0.13, GOLD, 8, 6).at(0.9, -2.0, 0.5)];
  // fists grip along local +Y; fingers curl round the front
  const fist = (s) => [sph(0.98, SKIN, 20, 14).scl(0.95, 0.95, 0.85).at(0, 0, -0.35), ...[0.62, 0.21, -0.2, -0.6].map((y, i) => torus(0.52, 0.27, SKIN, 8, 12, Math.PI * 1.25).rot(-Math.PI / 2, 0, 0).rot(0, Math.PI + 0.5 * s, 0).at(0, y, 0.12 - (i === 3 ? 0.05 : 0))), caps(0.27, 0.6, SKIN2, 5, 10).rot(0.5, 0, s * 1.0).at(s * 0.35, 0.55, 0.62)];
  const open = (s) => [sph(0.95, SKIN, 20, 14).scl(1, 0.9, 0.62).at(0, -0.4, 0), ...[-0.62, -0.21, 0.2, 0.6].map((x, i) => caps(0.26, 0.75, SKIN, 5, 10).at(0, -0.5, 0).rot(-0.35, 0, x * 0.55).at(x, -1.0 + Math.abs(x) * 0.2, 0.05)), caps(0.28, 0.6, SKIN2, 5, 10).at(0, -0.4, 0).rot(-0.5, 0, s * 1.2).at(s * 0.7, -0.3, 0.1)];
  const armL = new Limb(rig, torso, [2.65, 4.45, 0], 2.35, 2.45, rig.part(rig.group, sleeve(), MM), rig.part(rig.group, fore(), M), rig.part(rig.group, open(-1), cer(rig, null, 0.93)));
  const armR = new Limb(rig, torso, [-2.65, 4.45, 0], 2.35, 2.45, rig.part(rig.group, sleeve(), MM), rig.part(rig.group, fore(), M), rig.part(rig.group, fist(1), cer(rig, null, 0.93)));
  // ---------- rod, line, shed
  const rod = armR.hand, RD = [cyl(0.13, 0.32, 14, '#c99b52', 10).at(0, 3.2, 0)]; for (let i = 0; i < 9; i++) RD.push(cyl(0.2 + 0.018 * (8 - i) + 0.02, 0.2 + 0.018 * (8 - i) + 0.02, 0.16, '#8a5f28', 10).at(0, -3.4 + i * 1.6, 0));
  RD.push(cyl(0.42, 0.42, 1.6, '#2a2320', 12).at(0, -3.2, 0), cyl(0.7, 0.7, 0.7, '#3b4458', 18).rot(0, 0, 1.57).at(0, 1.5, 0.75), cyl(0.85, 0.85, 0.12, '#d3202c', 18).rot(0, 0, 1.57).at(0.38, 1.5, 0.75), cyl(0.85, 0.85, 0.12, '#d3202c', 18).rot(0, 0, 1.57).at(-0.38, 1.5, 0.75), box(0.12, 0.12, 0.9, '#c4ccd6').at(0.55, 1.5, 1.05), sph(0.2, '#e8d9b0', 8, 6).at(0.62, 1.5, 1.5), torus(0.2, 0.05, '#c4ccd6', 6, 12).rot(1.57, 0, 0).at(0, 9.6, 0.3), torus(0.24, 0.05, '#c4ccd6', 6, 12).rot(1.57, 0, 0).at(0, 6.5, 0.36), sph(0.2, '#ff3030', 10, 8).at(0, 10.25, 0));
  rig.mesh(rod, RD, M);
  const rope = new Rope(7, 0.62), segG = [cyl(0.07, 0.07, 1, '#e9e6da', 6)], segs = []; for (let i = 0; i < 6; i++) { segs.push(rig.part(null, segG.map((q) => q.clone()), plain, 0, 0, 0, { inked: true })); ctx.scene.add(segs[i]); }
  const shed = rig.pivot(ctx.scene), SH = [], shedB = rig.pivot(shed, 0, -2.2, 0); for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { SH.push(box(0.34, 1.9, 0.12, i % 2 ? '#9a6a3c' : '#86582e').at(-1.22 + i * 0.35, -0.2, s * 1.0)); if (i < 6) SH.push(box(0.12, 1.9, 0.34, i % 2 ? '#7d5029' : '#8f6034').at(s * 1.35, -0.2, -0.87 + i * 0.35)); }
  for (const s of [-1, 1]) SH.push(box(3.3, 0.16, 1.55, '#4f7a52').at(0, 0, 0.62 * s).rot(s * 0.62, 0, 0).at(0, 1.1, 0), extrude([[-1.0, 0], [1.0, 0], [0, 0.72]], 0.12, '#86582e').rot(0, 1.57, 0).at(s * 1.36 - 0.06, 0.72, 0)); SH.push(cyl(0.1, 0.1, 3.4, '#2f5236', 8).rot(0, 0, 1.57).at(0, 1.52, 0), box(0.85, 1.55, 0.1, '#5a9ad0').rot(0, 0.5, 0).at(-0.78, -0.35, 1.2), sph(0.07, GOLD, 6, 5).at(-0.5, -0.35, 1.15), box(0.75, 0.7, 0.1, '#ffd66a').lit(1.1).at(0.65, 0.05, 1.05), box(0.95, 0.1, 0.16, '#f4efdf').at(0.65, -0.33, 1.08), box(0.08, 0.75, 0.14, '#f4efdf').at(0.65, 0.05, 1.08), box(0.8, 0.08, 0.14, '#f4efdf').at(0.65, 0.05, 1.08), box(0.95, 0.25, 0.3, '#b0502c').at(0.65, -0.48, 1.18), ...[0, 1, 2, 3].map((i) => sph(0.14, ['#ff5fa2', '#ffe600', '#ff5fa2', '#fff'][i], 7, 5).at(0.35 + i * 0.2, -0.28, 1.22)), box(2.9, 0.2, 2.2, '#5a4030').at(0, -1.22, 0), torus(0.34, 0.09, '#c4ccd6', 7, 16, 4.4).rot(0, 0, 1.2).at(0, 1.95, 0));
  rig.mesh(shedB, SH, rig.mat({ detail: 'base *= .82 + .3 * det(vOP * vec3(5., .8, 5.), vON, .12).a;' }));
  // clutched + thrown gnomes
  const mg = miniGnome(), minis = [0, 1, 2, 3, 4].map((i) => { const g = i ? rig.pivot(ctx.scene) : rig.pivot(ctx.scene); g.v = V(); g.t = 9; return g; }); const miniGeo = rig.mesh(minis[0], mg, M).geometry; for (let i = 1; i < 5; i++) rig.mesh(minis[i], miniGeo, M);

  rig.anchor('mouth', head, 0, 0.1, 2.6); rig.anchor('eyeL', eye[1].e, 0, 0, 0.5); rig.anchor('eyeR', eye[-1].e, 0, 0, 0.5); rig.anchor('handL', armL.hand); rig.anchor('handR', armR.hand); rig.anchor('rodTip', rod, 0, 10.2, 0); rig.anchor('core', torso, 0, 3, 0); rig.anchor('top', hat, -0.5, 5.6, -1.2); rig.anchor('footL', legs[1].hand); rig.anchor('footR', legs[-1].hand);
  rig.shedAt(1, stache[-1], -9, 14, 12); rig.shedAt(2, tag, 8, 14, 8); rig.shedAt(2, eye[1].brow, 4, 15, 14);

  const P = new Pose({ y: 0, lean: 0, side: 0, twist: 0, sq: 1, hx: 0, hy: 0, hz: 0, jaw: 0, brow: 0, lid: 0.35, lx: 4.0, ly: 1.2, lz: 1.2, lhx: 0, lhz: 0, rx: -5.0, ry: 2.5, rz: 1.2, rhx: 0, rhy: 0, rhz: 0.2, flX: 0, flY: 0, flZ: 0, frY: 0, frZ: 0, off: 0 });
  const wob = new Spring(1.6, 0.16), wobZ = new Spring(1.7, 0.16), brd = new Spring(2.2, 0.25), jig = new Spring(4, 0.3), tip = V(), qt = new THREE.Quaternion(), up = V(0, 1, 0), d = V(), hw = V(); let lastRX = 0, lastRZ = 0, lastRot = 0, thrown = false;
  return { rig, reset() { P.begin(); P.snap(); rope.reset(V(0, 14, 0)); for (const g of minis) { g.t = 9; g.visible = false; } wob.snap(0); wobZ.snap(0); },
    update(view, b) {
      const A = rig.begin(view, b), t = A.t, T = P.t, dt = A.dt; P.begin(); let k = 7;
      const br = Math.sin(t * 2.1); T.y = 0.1 * br; T.lx += 0.15 * br; T.ly += 0.2 * Math.sin(t * 1.4); T.ry += 0.12 * br; T.hy = A.look * 0.55; T.hz = 0.05 * Math.sin(t * 0.9); T.rhz = 0.2 + 0.04 * Math.sin(t * 1.1);
      if (A.st === 'move') { const s = Math.sin(t * 5.2), c = Math.cos(t * 5.2); T.flY = Math.max(0, c) * 1.3; T.flZ = s * 1.3; T.frY = Math.max(0, -c) * 1.3; T.frZ = -s * 1.3; T.y = -0.15 + 0.35 * Math.abs(c); T.side = s * 0.12; T.twist = s * 0.22; T.lz = 1.2 - s * 1.6; T.lean = 0.12; k = 14; }
      else if (A.st === 'stomp') {
        const cr = pulse(0, 0.3, 0.42, 0.52, A.wind), w = smooth(0.42, 0.62, A.wind), dn = smooth(0.82, 1, A.wind); k = 14;   // crouch, launch, knees up, boots first (the sim moves b.y)
        T.y = -1.7 * cr; T.sq = 1 - 0.12 * cr + 0.08 * w * (1 - dn); T.lean = 0.3 * cr - 0.28 * w + 0.4 * dn; T.flY = 3.2 * w * (1 - dn); T.frY = 2.2 * w * (1 - dn); T.flZ = 1.4 * w; T.frZ = 0.6 * w; T.lx = 4.4 + w; T.ly = 1.2 - 1.6 * cr + 6.2 * w; T.lz = -1.4 * cr; T.ry = 2.4 - cr + 3.2 * w; T.jaw = 0.25 * cr + 0.85 * w; T.brow = 1; T.lid = 0;
        if (A.act > 0) { const a = A.act; k = a < 0.22 ? 30 : 8; T.flY = T.frY = 0; T.flZ = 1.2; T.frZ = -1.0; T.lean = 0.4; T.y = a < 0.22 ? -1.7 : -0.4; T.sq = a < 0.22 ? 0.82 : 1; T.ly = a < 0.22 ? -1.4 : 1.2; T.lx = 5; T.ry = 0.9; T.jaw = 1; }
      } else if (A.st === 'rod') {
        const w = smooth(0, 0.9, A.wind); T.twist = -1.0 * w; T.rx = -4.6; T.ry = 2.4 + 2.2 * w; T.rz = 1.6 - 3.0 * w; T.rhx = -0.9 * w; T.rhz = 1.5 * w; T.lx = 1.5; T.lz = 3.6; T.ly = 2.5; T.lean = 0.12 * w; T.y = -0.5 * w; T.flZ = 0.9; T.frZ = -0.9; T.hy = 0.8 * w; T.brow = 1; T.jaw = 0.3 * w;
        T.twist = -0.45 * w; T.rhz = 0.5 * w;
        if (A.act > 0) { const wide = b.phase === 2 && b.dirs, a = wide ? A.act : A.act % 0.75, up = wide ? 0 : smooth(0.26, 0.62, a), done = A.act > (wide ? 2.8 : 1.9) ? 1 : 0; k = done ? 6 : up > 0 ? 13 : 38;   // one overhead slap per lane; last phase drags the rod round the fan
          let tw = 0; if (wide) { tw = b.a + b.dirs * (A.act / 0.2) * 0.24 - b.rot; tw = clamp(Math.atan2(Math.sin(tw), Math.cos(tw)), -1.7, 1.7); }
          T.twist = tw - 0.45 * up; T.rx = -2.6 - 2.0 * up; T.ry = 1.2 + 3.4 * up; T.rz = 4.6 - 6.0 * up; T.rhx = 1.38 - 2.28 * up; T.rhy = 0; T.rhz = 0.5 * up; T.lean = 0.42 * (1 - up) + 0.05 * up; T.y = -0.9 * (1 - up); T.hy = 0; T.jaw = 1 - 0.6 * up; T.lx = 3.6; T.lz = 2.4; T.ly = 1.4 + up; if (done) { T.rhx = 0; T.rhz = 0.2; T.twist = 0; T.lean = 0; T.y = 0; T.rx = -5; T.ry = 2.5; T.rz = 1.2; } }
      } else if (A.st === 'gnomes') {
        const w = smooth(0, 0.5, A.wind), w2 = smooth(0.5, 1, A.wind); T.lx = 4.0 - 2.2 * w + 1.8 * w2; T.ly = 1.2 - 0.6 * w + 7.2 * w2; T.lz = 2.4 * w * (1 - w2) - 1.6 * w2; T.lhx = -2.6 * w2; T.twist = 0.5 * w2; T.lean = 0.2 * w - 0.5 * w2; T.brow = w2; T.hy = -0.4 * w2; k = 9; T.jaw = 0.4 * w2;
        if (A.act > 0) { const a = A.act; k = 30; T.lx = 2.6; T.ly = 2.2; T.lz = 5.4; T.lhx = -1.2; T.twist = -0.55; T.lean = 0.4; T.jaw = 1; T.y = -0.4; if (a > 0.6) { k = 5; T.lean = 0; T.lx = 4; T.lz = 1.2; T.ly = 1.2; T.twist = 0; T.jaw = 0.4 + 0.3 * Math.sin(t * 14); } }
      } else if (A.st === 'stagger') { T.lean = -0.3; T.side = 0.16 * Math.sin(t * 3.2); T.hz = 0.4 * Math.sin(t * 3.2 + 1); T.hx = 0.2; T.lid = 0.75; T.brow = -0.9; T.jaw = 0.45; T.lx = 4.4; T.ly = 0.2; T.lz = 0.6; T.y = -0.6 + 0.2 * Math.sin(t * 6); T.rhz = 0.35; T.ry = 1.6; T.frZ = -1.2; k = 5; }
      else if (A.st === 'die') { const j = Math.sin(t * 41), q = clamp(rig.dieT / rig.bt, 0, 1); T.lean = -0.25 - 0.2 * q; T.hx = -0.35; T.lx = 4.6; T.ly = 5.4 + j * 0.4; T.lz = 0.4; T.rx = -4.8; T.ry = 4.4 - j * 0.4; T.jaw = 1.1; T.lid = 0; T.brow = -1; T.twist = j * 0.05; k = 8; }
      if (A.st === 'enter') {
        const q = A.it, land = 0.42; k = 12;
        if (q < land) T.off = 1; const c = clamp((q - land) / 0.75, 0, 1); T.off = Math.max(0, 1 - (q + 0.25) / (land + 0.25)) * 1; if (q >= land && c < 1) { const u = ease.inOut(clamp((c - 0.28) / 0.72, 0, 1)); T.y = -1.9 * (1 - u); T.lean = 0.55 * (1 - u); T.lx = 4.6; T.ly = -1.6 * (1 - u) + 3 * u; T.ry = 1 + 2 * u; T.hx = 0.3 * (1 - u); T.sq = 1 - 0.16 * (1 - u); k = q < land + 0.12 ? 60 : 9; }
        const roar = pulse(1.75, 2.05, 3.35, 3.8, q); if (roar > 0) { T.lean = lerpN(T.lean, -0.12 + 0.24 * smooth(2.1, 3.2, q), roar); T.hx = -0.12 * roar; T.lx = 4.4; T.ly = 2.2 + 2.6 * roar; T.lz = 1.6; T.lhx = -0.4; T.jaw = Math.max(T.jaw, roar * (0.55 + 0.65 * A.talk)); T.brow = 0.75 * roar; T.hz = 0.07 * Math.sin(q * 9) * roar; T.lid = 0.3 - 0.35 * roar; T.y += 0.12 * Math.sin(q * 23) * roar; T.rhz = 0.3; T.rx = -5.4; }
        if (q > 3.8) { T.lean = 0.16; T.brow = 0.8; T.ly = 1.5; T.lx = 4.2; T.lz = 2.2; T.hx = 0.12; T.ry = 2.6 + Math.sin(q * 3) * 0.2; }
      }
      T.jaw = Math.max(T.jaw, A.talk * 0.8); if (A.ph === 2) T.lid -= 0.12; if (A.first) P.snap(); else P.step(k, dt); const C = P.c;
      // ---- apply
      const bump = jig.step(0, dt); if (A.hurt > 0.3) jig.kick(A.hurt * dt * 9); const fall = A.st === 'enter' ? Math.max(0, 1 - A.it / 0.42) ** 0.8 * 24 : 0;
      torso.position.y = 3.2 + C.y + fall; torso.rotation.set(C.lean, C.twist, C.side); const s = 1 / Math.sqrt(C.sq); torso.scale.set(s, C.sq, s); torsoM.scale.set(1 + bump * 0.2, 1, 0.94 + bump * 0.2);
      dish.rotation.set(-0.12 + 0.1 * Math.sin(t * 1.3), Math.sin(t * 0.8) * 0.3, 0); head.rotation.set(C.hx - C.lean * 0.5, C.hy - C.twist * 0.35, C.hz - C.side * 0.6);
      jaw.position.y = 0.75 - C.jaw * 1.75; jaw.position.z = 0.4 - C.jaw * 0.1; jaw.rotation.x = C.jaw * 0.12; for (const q of [-1, 1]) { stache[q].rotation.z = q * (0.16 * C.jaw + 0.04 * Math.sin(t * 2.3 + q)); stache[q].position.y = 0.66 + C.jaw * 0.04; }
      const bl = hash(Math.floor(t / 2.7)) > 0.3 && t % 2.7 < 0.13 ? 1 : 0; for (const q of [-1, 1]) { const e = eye[q]; e.ball.rotation.set(0.05 - C.hx, clamp(A.look * 0.5 - C.hy * 0.4, -0.5, 0.5) - q * 0.12, 0); e.lid.rotation.x = -0.75 + 1.6 * Math.max(bl, C.lid); e.lid.rotation.z = q * -0.38 * Math.max(0, C.brow + 0.35); e.low.rotation.x = 0.62 - 0.35 * Math.max(0, C.brow); e.brow.rotation.z = q * (0.1 + 0.26 * C.brow); e.brow.position.y = 2.9 - 0.06 * C.brow + 0.05 * Math.sin(t * 13) * Math.max(0, C.brow - 0.8); }
      robin.rotation.set(0.1 * Math.sin(t * 7), Math.sin(t * 1.7) * 0.5, 0.1); if (dt > 0) { const dr = (b.rot - lastRot) / dt; brd.step(-C.lean * 0.9 - C.hx * 0.5, dt); wob.step(clamp(-C.twist * 0.25 - C.hz * 1.4 - dr * 0.04, -0.6, 0.6), dt); wobZ.step(clamp(-C.lean * 0.8 - C.y * 0.12 - C.hx * 0.6 + (fall ? 0.4 : 0), -0.6, 0.6), dt); lastRot = b.rot; }
      uBeard.value.set(wob.x * 0.25, brd.x * 0.3 + 0.03); uHat.value.set(wob.x, wobZ.x); tag.rotation.set(0.15 * Math.sin(t * 2.2) - brd.x * 0.4, 0.25 * Math.sin(t * 1.1), wob.x * 0.8);
      rig.group.updateMatrixWorld(true); rig.sync();
      for (const q of [-1, 1]) legs[q].solve(null, q * 1.75 + (q > 0 ? C.flX : 0), 0.92 + fall + (q > 0 ? C.flY : C.frY), (q > 0 ? C.flZ : C.frZ) + 0.1, q * 0.55, 0, 1, q > 0 ? -C.flY * 0.1 : -C.frY * 0.1, q * 0.28, 0);
      armL.solve(torso, C.lx, C.ly, C.lz, 1, -0.3, -0.7, C.lhx, 0, C.lhz, C.lhx === 0 ? 1 : 0); armR.solve(torso, C.rx, C.ry, C.rz, -1, -0.4, -0.6, C.rhx, C.rhy, C.rhz);
      // pigeon rides the hat tip
      { const y = 5.25, hq = Math.max(0, y - 0.8) / 5, [cx, cz] = hatC(y); tip.set(cx + uHat.value.x * hq * hq * 5, y - 0.02, cz + uHat.value.y * hq * hq * 5).applyMatrix4((hat.updateWorldMatrix(true, false), hat.matrixWorld)); rig.group.worldToLocal(tip); pig.position.copy(tip); pig.rotation.set(wobZ.x * 0.6, 0.6 + Math.sin(t * 0.5) * 0.7, -wob.x * 0.6); pigH.position.z = 0.62 + 0.16 * Math.sin(t * 6) * (hash(Math.floor(t)) > 0.4 ? 1 : 0); pigH.rotation.y = 0.9 * Math.sin(Math.floor(t * 1.7) * 2.4); if (rig.dieT > 0.5) { pig.position.y += (rig.dieT - 0.5) ** 2 * 7; pig.position.x += (rig.dieT - 0.5) * 3; } }
      // line + shed
      rig.group.updateMatrixWorld(true); hw.set(0, 10.25, 0).applyMatrix4(rod.matrixWorld); if (A.first || fall > 0.5) rope.reset(hw); if (dt > 0) rope.step(hw, dt, 40, A.st === 'rod' ? 0.994 : 0.978, 2.2); const vis = rig.dieT < rig.bt;
      for (let i = 0; i < 6; i++) { const a = rope.p[i], c = rope.p[i + 1], g = segs[i]; g.visible = vis; d.subVectors(c, a); const l = d.length() || 1e-4; g.position.addVectors(a, c).multiplyScalar(0.5); g.scale.set(1, l * 1.06, 1); g.quaternion.setFromUnitVectors(up, d.divideScalar(l)); }
      shed.visible = rig.dieT < 3.4; const a5 = rope.p[5], a6 = rope.p[6]; d.subVectors(a5, a6).normalize(); qt.setFromUnitVectors(up, d); shed.position.copy(a6); shed.quaternion.slerp(qt, A.first ? 1 : 1 - Math.exp(-14 * dt)); shedB.rotation.y = 0.5 + Math.sin(t * 0.7) * 0.5; 
      // gnomes in the fist, then airborne
      if (A.new) thrown = false; const holding = A.st === 'gnomes' && A.act === 0 && A.wind > 0.35; for (let i = 0; i < 5; i++) { const g = minis[i];
        if (holding) { hw.set((i - 2) * 0.62, -1.5 - (i % 2) * 0.35, 0.35 + (i % 3) * 0.2).applyMatrix4(armL.hand.matrixWorld); g.visible = true; g.position.copy(hw); g.rotation.set(Math.sin(t * 17 + i) * 0.35, b.rot + i, Math.PI * 0.0 + Math.sin(t * 13 + i * 2) * 0.35); g.scale.setScalar(1.15 * smooth(0.35, 0.6, A.wind)); g.t = 0; }
        else if (A.st === 'gnomes' && !thrown && g.t === 0) { const a = b.rot + (i - 2) * 0.24, v = 13 + 5 * hash(i); g.v.set(Math.sin(a) * v, 7 + 5 * hash(i + 3), Math.cos(a) * v); g.t = 0.001; }
        else if (g.t > 0 && g.t < 3) { g.t += dt; g.v.y -= 24 * dt; g.position.addScaledVector(g.v, dt); g.rotation.x += dt * (9 + i); g.rotation.z += dt * 5; if (g.position.y < 0.3) { g.t = 9; g.visible = false; } } else g.visible = false; }
      if (A.st === 'gnomes' && A.act > 0) thrown = true;
      rig.end(view, b, 8);
    },
  };
}
const lerpN = (a, b, t) => a + (b - a) * t;
