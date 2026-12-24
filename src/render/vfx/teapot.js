// THE TEAPOTS. One per stage, body radius 1, spout along +x. Built once at boot.
import * as THREE from 'three';
import { toon, ink } from '../materials.js';
import { box, sph, cone, torus, lathe, tube, merge, ico } from '../geo.js';

const HP = Math.PI / 2;
export const TIP = [[1.98, 0.72], [1.98, 0.72], [2.12, 1.0], [1.98, 0.72], [1.98, 0.72]];   // spout mouth, local xy, per variant
const rose = (a, y, s, c, r) => { const x = Math.sin(a) * r, z = Math.cos(a) * r; const P = (g) => g.rot(0, a, 0).at(x, y, z); return [P(sph(0.17 * s, c, 9, 7).scl(1, 1, 0.45)), P(torus(0.1 * s, 0.035 * s, '#ffd0e4', 4, 9).at(0, 0, 0.07 * s)), P(sph(0.05 * s, '#fff0b0', 6, 5).at(0, 0, 0.09 * s).lit(0.4)), ...[0.9, 2.4, 4.1].map((q) => P(sph(0.1 * s, '#3fbf6a', 7, 5).scl(1.5, 0.7, 0.35).rot(0, 0, q).at(Math.cos(q) * 0.21 * s, Math.sin(q) * 0.21 * s, -0.01)))]; };

function pot(v) {
  const T = [{ body: '#fff8ea', low: '#ffd9e6', trim: '#ff5fa2', gold: '#ffc93c', g: 0.45 }, { body: '#fffdf6', low: '#c9d8ff', trim: '#2f5bff', gold: '#ffc21e', g: 0.8 }, { body: '#8fa0c8', low: '#4c5688', trim: '#e9f2ff', gold: '#7df6ff', g: 0.9 }, { body: '#3a1420', low: '#14060e', trim: '#ff5a10', gold: '#ffb01e', g: 1.6 }, { body: '#4a22a0', low: '#170a48', trim: '#ff3df2', gold: '#ffd34a', g: 1.4 }][v]; const G = T.gold, g = T.g, L = v >= 3 ? 0.15 : 0.1, P = [];
  P.push(lathe([[0, -0.8], [0.52, -0.8], [0.66, -0.7], [0.9, -0.42], [1.02, -0.05], [0.97, 0.28], [0.8, 0.56], [0.6, 0.7], [0.5, 0.74]], T.body, 30).grad(T.body, T.low).lit(L));
  P.push(lathe([[0.56, 0.7], [0.54, 0.8], [0.36, 0.95], [0.14, 1.02], [0, 1.03]], T.body, 22).lit(L), torus(0.55, 0.06, G, 6, 26).rot(HP).at(0, 0.74, 0).lit(g), torus(0.6, 0.085, G, 6, 26).rot(HP).at(0, -0.8, 0).lit(g), torus(0.93, 0.045, G, 5, 32).rot(HP).at(0, 0.4, 0).lit(g), torus(0.965, 0.035, T.trim, 5, 32).rot(HP).at(0, 0.3, 0).lit(v >= 3 ? 2 : 0.3), torus(0.86, 0.045, G, 5, 32).rot(HP).at(0, -0.52, 0).lit(g));
  for (let i = 0; i < 4; i++) { const a = i * HP + 0.78; P.push(sph(0.13, G, 8, 6).at(Math.sin(a) * 0.55, -0.92, Math.cos(a) * 0.55).lit(g)); }
  P.push(tube([[-0.78, 0.5, 0], [-1.25, 0.78, 0], [-1.72, 0.5, 0], [-1.62, -0.05, 0], [-1.2, -0.32, 0], [-0.86, -0.36, 0]], 0.115, v === 0 ? T.trim : G, 26, 8).lit(v === 0 ? 0.2 : g * 0.7), sph(0.16, G, 8, 6).at(-1.26, 0.82, 0).lit(g));
  if (v === 2) {                                                          // Earl Grey Goose
    P.push(sph(0.36, T.body, 12, 9).at(0.86, -0.2, 0), tube([[0.8, -0.25, 0], [1.3, -0.1, 0], [1.42, 0.35, 0], [1.4, 0.75, 0], [1.6, 1.02, 0]], 0.2, '#f4f8ff', 22, 10).lit(0.25), sph(0.33, '#f4f8ff', 14, 10).scl(1.1, 0.95, 0.95).at(1.62, 1.08, 0).lit(0.25), torus(0.22, 0.05, '#2b2f55', 5, 14).rot(0, HP, 0).rot(0, 0, 0.9).at(1.41, 0.62, 0));
    P.push(cone(0.2, 0.52, '#ff9a1e', 9).rot(0, 0, -HP - 0.05).at(2.06, 1.14, 0).lit(0.7), cone(0.16, 0.42, '#ff7a10', 9).rot(0, 0, -HP - 0.5).at(1.98, 0.88, 0).lit(0.6)); for (const s of [-1, 1]) P.push(sph(0.085, '#140a1e', 8, 6).at(1.72, 1.2, 0.27 * s), sph(0.03, '#ffffff', 5, 4).at(1.76, 1.24, 0.34 * s).lit(1), box(0.24, 0.05, 0.08, '#140a1e').rot(0, 0, -0.5).at(1.74, 1.34, 0.25 * s), sph(0.5, '#e9f2ff', 10, 7).scl(1.2, 0.65, 0.22).rot(0, 0, 0.35).at(-0.1, 0.05, 0.98 * s).lit(0.2), sph(0.4, '#c9d8ff', 10, 7).scl(1.2, 0.5, 0.2).rot(0, 0, 0.5).at(-0.42, -0.02, 1.0 * s).lit(0.2));
  } else {
    P.push(sph(0.36, T.body, 12, 9).at(0.86, -0.22, 0).lit(L), tube([[0.82, -0.25, 0], [1.28, -0.16, 0], [1.46, 0.22, 0], [1.68, 0.56, 0], [1.96, 0.7, 0]], 0.2, T.body, 22, 10).lit(L), torus(0.225, 0.07, G, 6, 16).rot(0, HP, 0).rot(0, 0, 0.45).at(1.96, 0.7, 0).lit(g), torus(0.24, 0.05, G, 5, 14).rot(0, HP, 0).rot(0, 0, 0.95).at(1.44, 0.18, 0).lit(g), sph(0.15, '#fff2b0', 8, 6).at(1.98, 0.71, 0).lit(3));
  }
  if (v === 0) { for (let i = 0; i < 8; i++) P.push(...rose(i * 0.785 + 0.39, -0.1 + (i % 2) * 0.12, 1.15, i % 2 ? '#ff5fa2' : '#ff2e6e', 0.99)); P.push(sph(0.17, '#ff5fa2', 10, 8).at(0, 1.14, 0).lit(0.3), sph(0.07, G, 7, 5).at(0, 1.32, 0).lit(0.6)); }
  if (v === 1) { for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.52, X = Math.sin(a), Z = Math.cos(a); for (const [w, h, c, q] of [[0.5, 0.36, '#2f5bff', 0], [0.52, 0.1, '#ffffff', 0.03], [0.12, 0.38, '#ffffff', 0.03], [0.54, 0.055, '#ff2330', 0.05], [0.06, 0.4, '#ff2330', 0.05]]) P.push(box(w, h, 0.06, c).rot(0, a, 0).at(X * (0.99 + q), -0.06, Z * (0.99 + q)).lit(0.2)); }
    P.push(torus(0.28, 0.07, G, 6, 18).rot(HP).at(0, 1.08, 0).lit(g), sph(0.24, '#ff2342', 10, 8).at(0, 1.14, 0).lit(0.3)); for (let i = 0; i < 6; i++) { const a = i * 1.047; P.push(cone(0.09, 0.3, G, 5).at(Math.sin(a) * 0.28, 1.27, Math.cos(a) * 0.28).lit(g), sph(0.06, i % 2 ? '#ff2342' : '#2ee6ff', 6, 5).at(Math.sin(a) * 0.28, 1.45, Math.cos(a) * 0.28).lit(1.2)); } }
  if (v === 2) P.push(sph(0.15, '#7df6ff', 8, 6).at(0, 1.14, 0).lit(1.5));
  if (v === 3) { for (let i = 0; i < 12; i++) { const a = i * 0.5236; P.push(cone(0.1, 0.42, i % 2 ? '#ffd23e' : '#ff7a10', 5).rot(HP * 0.72, 0, 0).rot(0, a, 0).at(Math.sin(a) * 0.5, 1.02, Math.cos(a) * 0.5).lit(2)); } P.push(sph(0.24, '#ffe08a', 12, 9).at(0, 1.18, 0).lit(3)); for (let i = 0; i < 9; i++) { const a = i * 0.698; P.push(ico(0.15, '#ff5a10', 0).scl(1.7, 0.5, 0.35).rot(0, 0, (i % 3) - 1).rot(0, a, 0).at(Math.sin(a) * 0.98, -0.12 + ((i * 7) % 5) * 0.08 - 0.12, Math.cos(a) * 0.98).lit(3)); } }
  if (v === 4) { for (let i = 0; i < 46; i++) { const a = i * 2.39996, y = -0.62 + (i / 46) * 1.1, r = Math.sqrt(Math.max(0, 1.03 - (y + 0.05) * (y + 0.05) * 1.05)); P.push(ico(i % 5 ? 0.026 : 0.055, i % 3 ? '#ffffff' : '#7df6ff', 0).at(Math.sin(a) * r, y, Math.cos(a) * r).lit(4)); } P.push(torus(1.5, 0.06, '#ffd34a', 5, 44).rot(HP + 0.32, 0, 0.1).lit(1.6), torus(1.34, 0.05, '#ff3df2', 5, 44).rot(HP + 0.32, 0, 0.1).lit(1.8), sph(0.2, '#140a1e', 10, 8).at(0, 1.16, 0), torus(0.27, 0.04, '#ffb52e', 5, 20).rot(HP + 0.4).at(0, 1.16, 0).lit(3)); }
  return merge(P);
}

/** three rigs share one geometry (variant swapped per ult) */
export function createTeapots(scene) {
  const geos = [0, 1, 2, 3, 4].map(pot); const mat = toon({ vertexColors: true, glow: true }), line = ink({ thick: 0.16 }); mat.uniforms.uFogNear = line.uniforms.uFogNear = { value: 9998 }; mat.uniforms.uFogFar = line.uniforms.uFogFar = { value: 9999 };
  return [0, 1, 2].map(() => { const g = new THREE.Group(), a = new THREE.Mesh(geos[0], mat), b = new THREE.Mesh(geos[0], line); a.frustumCulled = b.frustumCulled = false; g.add(a, b); g.visible = false; g.rotation.order = 'YXZ'; scene.add(g); g.setVariant = (v) => { a.geometry = b.geometry = geos[v]; }; return g; });
}
