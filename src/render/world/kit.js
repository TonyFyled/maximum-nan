// Shared prop models. Key colours K1..K4 are swapped per placement by lib.pack({k:[...]}). Units: Nan on her scooter = 2.6 tall.
import { box, sph, ico, cyl, cone, torus, caps, extrude, tube, lathe, merge } from '../geo.js';
import { K1, K2, K3, K4 } from './lib.js';
const GL = '#ffd48a', WH = '#fff4dc', DK = '#3a2f48';
/** vertical prism from an xz outline ([x,z], counter-clockwise seen from above is fine either way) */
export const prism = (pts, h, c) => extrude(pts.map(([x, z]) => [x, -z]), h, c).rot(-Math.PI / 2, 0, 0);
const gableX = (w, d, h, c) => extrude([[-d / 2, 0], [d / 2, 0], [0, h]], w, c).rot(0, Math.PI / 2, 0).at(-w / 2, 0, 0);   // ridge along x
const TE = '#4d93ad';
const win = (w, h, x, y, z, glow = 0.75) => [box(w + 0.3, h + 0.3, 0.16, WH).at(x, y, z), box(w, h, 0.1, glow ? '#ffb84d' : TE).lit(glow || 0.12).at(x, y, z + 0.07), ...(glow ? [] : [box(w * 0.3, h * 0.94, 0.02, '#8cc6d2').at(x - w * 0.2, y, z + 0.13)]), box(0.1, h, 0.06, WH).at(x, y, z + 0.12), box(w, 0.1, 0.06, WH).at(x, y + h * 0.18, z + 0.12)];

/** 1930s semi-detached pair. K1 brick, K2 upper render, K3 left door, K4 right door. 17 wide, faces +Z */
export function semi() {
  const W = 17, D = 9.5, H = 8.6, roof = '#b4543c', roof2 = '#8f3d33', p = [];
  p.push(box(W, 4.6, D, K1).at(0, 2.3, 0), box(W - 0.1, 4.2, D - 0.1, K2).at(0, 6.6, 0), box(W + 0.3, 0.3, D + 0.3, WH).at(0, 4.55, 0), box(W + 0.24, 0.5, D + 0.24, '#7d6a78').at(0, 0.25, 0));
  p.push(gableX(W + 1.4, D + 1.8, 4.7, roof).at(0, H, 0)); const sl = Math.atan2(4.7, D / 2 + 0.9);
  for (let i = 0; i < 4; i++) { const t = 0.12 + i * 0.23; p.push(box(W + 1.46, 0.14, 0.22, roof2).rot(sl, 0, 0).at(0, H + 4.7 * t + 0.03, (D / 2 + 0.9) * (1 - t) + 0.02)); }
  p.push(box(W + 1.5, 0.3, 0.5, roof2).at(0, H + 4.68, 0), box(W + 1.4, 0.22, 0.26, WH).at(0, H - 0.02, D / 2 + 0.92));
  p.push(box(2.4, 3.6, 1.5, K1).at(0, H + 4.6, -0.6), box(2.7, 0.35, 1.8, '#d9b48a').at(0, H + 6.4, -0.6)); for (const x of [-0.75, -0.25, 0.25, 0.75]) p.push(cyl(0.16, 0.22, 0.8, '#d2683f', 7).at(x, H + 6.95, -0.6));
  for (const s of [-1, 1]) {
    const bx = s * 5.3, z = D / 2; // two-storey bay with its own little gable
    p.push(prism([[bx - 2.4, z - 0.1], [bx + 2.4, z - 0.1], [bx + 1.7, z + 1.35], [bx - 1.7, z + 1.35]], 7.9, K2), prism([[bx - 2.45, z - 0.1], [bx + 2.45, z - 0.1], [bx + 1.75, z + 1.42], [bx - 1.75, z + 1.42]], 1.3, K1), prism([[bx - 2.45, z - 0.1], [bx + 2.45, z - 0.1], [bx + 1.75, z + 1.42], [bx - 1.75, z + 1.42]], 1.1, '#8a4a52').at(0, 4.1, 0));
    p.push(extrude([[-2.9, 0], [2.9, 0], [0, 2.6]], 4.4, roof).at(bx, 7.9, z - 2.7), extrude([[-2.3, 0.1], [2.3, 0.1], [0, 2.1]], 0.1, WH).at(bx, 7.95, z + 1.7), box(1.5, 0.12, 0.1, DK).at(bx, 8.55, z + 1.84), box(0.12, 1.3, 0.1, DK).at(bx, 8.9, z + 1.84));
    for (const y of [2.6, 6.5]) { p.push(...win(2.7, 1.9, bx, y, z + 1.38, y < 4 || s > 0 ? 0.75 : 0)); for (const q of [-1, 1]) p.push(box(1.05, 1.9, 0.1, y < 4 || s > 0 ? '#ffb84d' : TE).lit(y < 4 || s > 0 ? 0.6 : 0.1).rot(0, q * 1.12, 0).at(bx + q * 2.12, y, z + 0.66)); }
    const dx = s * 1.75; p.push(box(1.9, 3.1, 0.2, WH).at(dx, 1.75, z + 0.05), box(1.45, 2.75, 0.2, s < 0 ? K3 : K4).at(dx, 1.6, z + 0.12), box(0.8, 0.55, 0.1, GL).lit(0.5).at(dx, 2.5, z + 0.2), box(0.55, 0.12, 0.1, '#ffcf5a').at(dx, 1.6, z + 0.25), box(2.5, 0.25, 1.5, WH).at(dx, 3.55, z + 0.65), box(2.2, 0.3, 1.6, '#b7a3a0').at(dx, 0.15, z + 0.8), box(1.6, 0.05, 1, '#6a4a3a').at(dx, 0.32, z + 0.8));
    p.push(...win(1.5, 1.6, dx, 6.5, z + 0.04, 0), cyl(0.11, 0.11, 8.4, DK, 6).at(s * 8.2, 4.3, z + 0.15), box(0.7, 0.5, 0.2, s < 0 ? '#ffe14d' : '#4db6ff').at(s * 3.1, 7.7, z + 0.1));
    p.push(...win(1.6, 1.7, s * 4.5, 6.4, -D / 2 - 0.1).map((q) => q));
  }
  p.push(cyl(0.05, 0.05, 2.6, DK, 5).at(3.6, H + 5, 0), box(2.2, 0.08, 0.08, DK).at(3.6, H + 6.2, 0), box(0.08, 0.08, 1.2, DK).at(3, H + 6.2, 0), box(0.08, 0.08, 1.2, DK).at(4.2, H + 6.2, 0));
  return merge(p);
}
export function garage() { const p = [box(5, 3.6, 6, K1).at(0, 1.8, 0), box(5.4, 0.4, 6.4, WH).at(0, 3.7, 0), box(3.9, 2.9, 0.2, K3).at(0, 1.5, 3.02)]; for (let i = 0; i < 4; i++) p.push(box(3.9, 0.07, 0.08, DK).at(0, 0.6 + i * 0.6, 3.14)); return merge(p); }
/** boxy 1970s hatchback, K1 paint, faces +Z, 7 long */
export function car() {
  const p = [extrude([[-3.4, 0.55], [3.4, 0.55], [3.5, 1.15], [3.2, 1.55], [1.7, 1.75], [-3.2, 1.75], [-3.5, 1.3]], 2.7, K1).rot(0, -Math.PI / 2, 0).at(1.35, 0, 0)];
  p.push(extrude([[-2.9, 1.7], [1.75, 1.7], [0.75, 2.75], [-2.4, 2.75]], 2.3, '#33405e').rot(0, -Math.PI / 2, 0).at(1.15, 0, 0), box(2.2, 0.16, 2.9, K1).at(0, 2.8, -0.85)); for (const z of [1.25, -0.6, -2.55]) for (const s of [-1, 1]) p.push(box(0.1, 1.05, 0.18, K1).rot(z > 1 ? -0.7 : z < -2 ? 0.4 : 0, 0, 0).at(s * 1.13, 2.25, z));
  for (const z of [2.15, -2.15]) for (const s of [-1, 1]) p.push(cyl(0.62, 0.62, 0.4, '#241a30', 12).rot(0, 0, Math.PI / 2).at(s * 1.25, 0.62, z), cyl(0.32, 0.32, 0.44, '#d8d2e0', 8).rot(0, 0, Math.PI / 2).at(s * 1.27, 0.62, z));
  p.push(box(2.8, 0.3, 0.25, '#d8d2e0').at(0, 0.8, 3.5), box(2.8, 0.3, 0.25, '#d8d2e0').at(0, 0.8, -3.5), box(1.2, 0.3, 0.08, '#fff27a').at(0, 1.1, -3.53)); for (const s of [-1, 1]) p.push(cyl(0.24, 0.24, 0.2, '#fff6d0', 8).rot(Math.PI / 2, 0, 0).lit(0.8).at(s * 0.95, 1.2, 3.46), box(0.4, 0.3, 0.1, '#ff3b30').lit(0.8).at(s * 1, 1.25, -3.5)); return merge(p);
}
export function lamp() { return merge([cyl(0.12, 0.2, 7.4, '#3e5a56', 7).at(0, 3.7, 0), cyl(0.32, 0.4, 0.9, '#3e5a56', 8).at(0, 0.45, 0), cyl(0.55, 0.32, 1.1, '#ffdf9a', 6).lit(1.6).at(0, 7.9, 0), cone(0.8, 0.7, '#3e5a56', 6).at(0, 8.75, 0), box(1.4, 0.1, 0.1, '#3e5a56').at(0, 6.8, 0)]); }
export function belisha() { const p = []; for (let i = 0; i < 6; i++) p.push(cyl(0.13, 0.13, 0.75, i % 2 ? '#fffbea' : '#241a30', 8).at(0, 0.38 + i * 0.75, 0)); p.push(sph(0.5, '#ffa21f', 12, 8).lit(1.2).at(0, 4.9, 0)); return merge(p); }
export function tree(seed = 0, leaf = K1, leaf2 = K2) { const c = Math.cos, p = [cyl(0.35, 0.6, 4, '#7a4a3a', 7).at(0, 2, 0)]; for (let i = 0; i < 6; i++) { const a = i * 1.9 + seed, r = i === 5 ? 0 : 1.7; p.push(ico(i === 5 ? 2.5 : 1.9 + 0.4 * c(i * 3 + seed), i % 2 ? leaf : leaf2, 1).at(Math.sin(a) * r, (i === 5 ? 6.6 : 4.8) + c(a * 2) * 0.5, c(a) * r)); } return merge(p); }
export function poplar() { return merge([cyl(0.25, 0.35, 2, '#7a4a3a', 6).at(0, 1, 0), ico(1.9, K1, 1).scl(1, 2.6, 1).at(0, 6, 0)]); }
export function hedgeBlob() { return merge([ico(1.25, K1, 1).scl(1.15, 1, 0.9).at(0, 0.75, 0)]); }
export function fence() { const p = [box(3, 0.13, 0.1, '#fff').at(0, 0.32, 0), box(3, 0.13, 0.1, '#fff').at(0, 0.72, 0)]; for (let i = 0; i < 5; i++) p.push(box(0.3, 0.85, 0.12, '#fff').at(-1.2 + i * 0.6, 0.48, 0.08), box(0.21, 0.21, 0.12, '#fff').rot(0, 0, Math.PI / 4).at(-1.2 + i * 0.6, 0.91, 0.08)); return merge(p); }
export function flowers() { const p = []; const at = [[0, 0, 0.62], [0.42, 0.2, 0.45], [-0.4, 0.28, 0.5], [0.1, -0.45, 0.4], [-0.35, -0.3, 0.55], [0.45, -0.25, 0.6]]; p.push(ico(0.42, '#3f8a3a').scl(1.3, 0.5, 1.3).at(0, 0.12, 0)); for (const [x, z, h] of at) p.push(ico(0.23, '#fff').scl(1, 0.6, 1).at(x, h, z), cone(0.1, 0.13, '#ffd23e', 4).at(x, h + 0.17, z)); return merge(p); }
export function tuft(c1 = '#6fae3c', c2 = '#8fc94a') { return merge([cone(0.09, 0.55, c1, 4).rot(0.3, 0, 0.35).at(-0.1, 0.24, 0), cone(0.1, 0.7, c2, 4).at(0, 0.32, 0.05), cone(0.09, 0.5, c1, 4).rot(-0.3, 0, -0.4).at(0.12, 0.22, 0)]); }
export function washing() {
  const p = []; for (const s of [-1, 1]) p.push(cyl(0.12, 0.14, 4.6, '#b98a5e', 6).at(s * 5, 2.3, 0), box(0.12, 0.12, 1.6, '#b98a5e').at(s * 5, 4.4, 0)); p.push(box(10, 0.05, 0.05, WH).at(0, 4.35, 0));
  const shirt = (x, c) => p.push(box(1.1, 1.5, 0.1, c).at(x, 3.5, 0), box(0.55, 0.5, 0.1, c).rot(0, 0, 0.6).at(x - 0.75, 3.85, 0), box(0.55, 0.5, 0.1, c).rot(0, 0, -0.6).at(x + 0.75, 3.85, 0)); shirt(-3.6, '#5fc7ff'); shirt(3.4, '#ffe14d');
  p.push(extrude([[-0.9, 0], [0.9, 0], [1.15, -1.6], [0.2, -1.6], [0, -0.7], [-0.2, -1.6], [-1.15, -1.6]], 0.12, '#ff9ecb').at(-1.3, 4.3, 0), box(1.7, 2, 0.08, '#fff6e0').at(1.1, 3.35, 0), box(1.7, 0.3, 0.1, '#ff5f7e').at(1.1, 2.6, 0)); for (const x of [2.25, -2.5, -4.4]) p.push(box(0.28, 0.8, 0.1, '#ff6b4a').at(x, 3.9, 0)); return merge(p);
}
export function cloud(seed = 1) { const p = []; const f = (n) => { const s = Math.sin(n * 91.7 + seed * 37.1) * 43758.5; return s - Math.floor(s); }; p.push(ico(5, '#fff', 2).scl(1.5, 0.75, 1).at(0, 1.5, 0)); for (let i = 0; i < 6; i++) { const a = (i - 2.5) / 2.5; p.push(ico(2.6 + 1.7 * (1 - a * a) * f(i + 9), '#fff', 2).at(a * 9.5, 0.6 + 2.6 * (1 - a * a) + f(i) * 1.2, (f(i + 20) - 0.5) * 4)); } return merge(p); }
/** striped hot-air balloon with a teacup basket */
export function balloon() {
  const p = [], N = 12, C = ['#ff2e88', '#fff6e0']; const prof = []; for (let i = 0; i <= 12; i++) { const t = i / 12, a = t * Math.PI * 0.86; prof.push([Math.max(0.02, Math.sin(a) * 5 * (1 - t * 0.12)), 6 + Math.cos(a) * 5.4]); }
  for (let k = 0; k < N; k++) { const pts = prof, V = []; for (let i = 0; i < 12; i++) { const a0 = (k / N) * 6.2832, a1 = ((k + 1) / N) * 6.2832, am = (a0 + a1) / 2; const q = (j, a, m) => { const b = m ? 1.05 : 1; return [Math.sin(a) * pts[j][0] * b, pts[j][1], Math.cos(a) * pts[j][0] * b]; }; for (const [l, r, m0, m1] of [[a0, am, 0, 1], [am, a1, 1, 0]]) V.push(...q(i, l, m0), ...q(i + 1, l, m0), ...q(i, r, m1), ...q(i, r, m1), ...q(i + 1, l, m0), ...q(i + 1, r, m1)); } const g = raw(V, C[k % 2]), nn = g.g.attributes.normal, pp = g.g.attributes.position; for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = (pp.getY(i) - 6) * 0.9, z = pp.getZ(i), l = Math.hypot(x, y, z) || 1; nn.setXYZ(i, x / l, y / l, z / l); } p.push(g); }
  p.push(torus(1.75, 0.16, '#ffb52e', 6, 16).rot(Math.PI / 2, 0, 0).at(0, 1.2, 0)); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; p.push(cyl(0.05, 0.05, 2.4, DK, 4).at(Math.sin(a) * 1.25, 0, Math.cos(a) * 1.25)); }
  p.push(lathe([[0.02, -2.6], [0.9, -2.55], [1.5, -1.6], [1.6, -1], [1.45, -1]], '#fff6e0', 14), torus(0.55, 0.14, '#fff6e0', 6, 12).at(1.95, -1.6, 0), torus(1.55, 0.09, '#59a8ff', 5, 16).rot(Math.PI / 2, 0, 0).at(0, -1.05, 0), cone(0.35, 1.1, '#ffb52e', 7).lit(2.5).at(0, 0.6, 0)); return merge(p);
}
import * as THREE from 'three'; import { part } from '../geo.js';
export function raw(V, c, glow = 0) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.computeVertexNormals(); return part(g, c, glow); }
export function phonebox() { const r = '#e0222f', p = [box(2, 0.4, 2, r).at(0, 0.2, 0), box(2, 0.9, 2, r).at(0, 4.6, 0), box(1.7, 0.4, 1.7, r).at(0, 5.2, 0), box(1.5, 0.35, 0.1, WH).lit(0.4).at(0, 4.6, 1.02), box(1.5, 3.8, 1.5, '#ffe9b0').lit(0.5).at(0, 2.3, 0)]; for (const x of [-0.85, 0.85]) for (const z of [-0.85, 0.85]) p.push(box(0.28, 4, 0.28, r).at(x, 2.3, z)); for (let i = 1; i < 5; i++) p.push(box(1.72, 0.1, 1.72, r).at(0, 0.4 + i * 0.75, 0)); return merge(p); }
export function postbox() { const r = '#e0222f'; return merge([cyl(0.8, 0.8, 0.5, '#241a30', 14).at(0, 0.25, 0), cyl(0.72, 0.72, 2.6, r, 14).at(0, 1.7, 0), cyl(0.9, 0.9, 0.3, r, 14).at(0, 3.1, 0), cyl(0.3, 0.85, 0.35, r, 14).at(0, 3.4, 0), box(0.9, 0.16, 0.2, '#241a30').at(0, 2.7, 0.66), box(0.6, 0.7, 0.1, WH).at(0, 1.9, 0.7)]); }
export function doubleDecker() { const r = '#e3242f', p = [box(2.7, 4.3, 8, r).at(0, 2.75, 0), box(2.76, 0.25, 8.06, '#ffd48a').at(0, 2.75, 0), box(2.5, 0.2, 7.8, WH).at(0, 4.95, 0)]; for (const y of [1.95, 3.9]) { for (const s of [-1, 1]) for (let i = 0; i < 5; i++) p.push(box(0.1, 0.95, 1.25, GL).lit(0.9).at(s * 1.36, y, -3 + i * 1.5)); p.push(box(2.2, 0.95, 0.1, GL).lit(0.9).at(0, y, 4.03), box(2.2, 0.95, 0.1, GL).lit(0.9).at(0, y, -4.03)); } for (const z of [2.6, -2.6]) for (const s of [-1, 1]) p.push(cyl(0.6, 0.6, 0.4, '#241a30', 12).rot(0, 0, Math.PI / 2).at(s * 1.25, 0.6, z)); return merge(p); }
