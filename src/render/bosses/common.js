// Shared boss toolkit: patched toon material (painted detail, glowing cracks, chunk break-up), rig parts, 2-bone IK limbs, springs, death light show.
import * as THREE from 'three';
import { toon, ink, U, BEND_GLSL } from '../materials.js';
import { merge, part } from '../geo.js';
import { makeRng, clamp, damp, TAU } from '../../core/rng.js';
import { BOSSES } from '../../core/data.js';
import { introClock } from '../../core/introClock.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _n = V(), _q = new THREE.Quaternion(), _eu = new THREE.Euler(), DOWN = V(0, -1, 0);
export const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const pulse = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));

// ---------------------------------------------------------------- baked tiling detail map: R voronoi edge distance, G cell id, B equalised fbm, A equalised fine noise
let DET = null;
export function detailTex() {
  if (DET) return DET;
  const N = 512, C = 8, r = makeRng(4242), px = new Float32Array(C * C), py = new Float32Array(C * C), id = new Float32Array(C * C);
  for (let i = 0; i < C * C; i++) { px[i] = r() * 0.9 + 0.05; py[i] = r() * 0.9 + 0.05; id[i] = r(); }
  const out = new Uint8Array(N * N * 4), w = (v, m) => ((v % m) + m) % m;
  const lat = (n) => Float32Array.from({ length: n * n }, () => r());
  const oct = [[4, 0.5], [8, 0.27], [16, 0.15], [32, 0.08]].map(([n, a]) => [n, a, lat(n)]), fin = [[48, 0.6], [96, 0.4]].map(([n, a]) => [n, a, lat(n)]);
  const vn = (n, L, x, y) => { const fx = x * n, fy = y * n, ix = Math.floor(fx), iy = Math.floor(fy); let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const x0 = ix % n, x1 = (ix + 1) % n, y0 = (iy % n) * n, y1 = ((iy + 1) % n) * n; return (L[y0 + x0] * (1 - u) + L[y0 + x1] * u) * (1 - v) + (L[y1 + x0] * (1 - u) + L[y1 + x1] * u) * v; };
  const B = new Float32Array(N * N), A = new Float32Array(N * N);
  for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o++) {
    const x = i / N, y = j / N; for (const [n, a, L] of oct) B[o] += a * vn(n, L, x, y); for (const [n, a, L] of fin) A[o] += a * vn(n, L, x, y);
    const gx = x * C, gy = y * C, cx = Math.floor(gx), cy = Math.floor(gy), fx = gx - cx, fy = gy - cy; let bd = 9, bx = 0, by = 0, bi = 0, bj = 0, k = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const c = w(cy + dj, C) * C + w(cx + di, C), rx = di + px[c] - fx, ry = dj + py[c] - fy, d = rx * rx + ry * ry; if (d < bd) { bd = d; bx = rx; by = ry; bi = di; bj = dj; k = c; } }
    let e = 9; for (let dj = bj - 1; dj <= bj + 1; dj++) for (let di = bi - 1; di <= bi + 1; di++) { if (di === bi && dj === bj) continue; const c = w(cy + dj, C) * C + w(cx + di, C), rx = di + px[c] - fx, ry = dj + py[c] - fy, qx = rx - bx, qy = ry - by, l = Math.hypot(qx, qy); e = Math.min(e, ((bx + rx) * 0.5 * qx + (by + ry) * 0.5 * qy) / l); }
    out[o * 4] = clamp(e * 2, 0, 1) * 255; out[o * 4 + 1] = id[k] * 255;
  }
  const eq = (F, ch) => { const s = Float32Array.from(F).sort(), Q = 256, th = new Float32Array(Q); for (let i = 0; i < Q; i++) th[i] = s[Math.floor((i / Q) * s.length)]; for (let i = 0; i < F.length; i++) { let lo = 0, hi = Q; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (F[i] >= th[m]) lo = m; else hi = m; } out[i * 4 + ch] = lo; } };
  eq(B, 2); eq(A, 3);
  DET = new THREE.DataTexture(out, N, N, THREE.RGBAFormat); DET.wrapS = DET.wrapT = THREE.RepeatWrapping; DET.magFilter = THREE.LinearFilter; DET.minFilter = THREE.LinearMipmapLinearFilter; DET.generateMipmaps = true; DET.anisotropy = 4; DET.needsUpdate = true;
  return DET;
}
export const DET_GLSL = /* glsl */`
  uniform sampler2D uDet;
  vec4 det(vec3 p, vec3 n, float s){          // dominant-axis projection, seam-free gradients
    vec3 a = abs(n), dx = dFdx(p) * s, dy = dFdy(p) * s; p *= s;
    if (a.y > a.x && a.y > a.z) return textureGrad(uDet, p.xz, dx.xz, dy.xz);
    if (a.x > a.z) return textureGrad(uDet, p.zy + .37, dx.zy, dy.zy);
    return textureGrad(uDet, p.xy + .71, dx.xy, dy.xy);
  }`;
const BREAK_DECL = /* glsl */`
  attribute vec4 chunk; uniform float uBreakT, uBreakV, uBreakG; uniform vec3 uBreakO; varying vec3 vOP, vON;
  mat3 rotAx(vec3 a, float t){ float c = cos(t), s = sin(t), k = 1. - c; return mat3(c+a.x*a.x*k, a.y*a.x*k+a.z*s, a.z*a.x*k-a.y*s, a.x*a.y*k-a.z*s, c+a.y*a.y*k, a.z*a.y*k+a.x*s, a.x*a.z*k+a.y*s, a.y*a.z*k-a.x*s, c+a.z*a.z*k); }`;
const BREAK_A = /* glsl */`
    mat3 BR = mat3(1.); vec3 bd = vec3(0.);
    if (uBreakT > 0.) {
      float r = chunk.w, r2 = fract(r * 17.3), r3 = fract(r * 91.7), bt = max(0., uBreakT - r2 * .12);
      BR = rotAx(normalize(vec3(r - .5, r2 - .5, r3 - .5) + .01), bt * (2. + 7. * r3));
      p = chunk.xyz + BR * (p - chunk.xyz) * (1. - smoothstep(.55 + r * .35, 1.0 + r * .25, bt)); n = BR * n;
      vec3 wc = (m * vec4(chunk.xyz, 1.)).xyz, dir = normalize(wc - uBreakO + (vec3(r, r2, r3) - .5) * 1.5);
      bd = dir * uBreakV * (.45 + r * .9) * (1. - exp(-bt * 1.9)) / 1.9; bd.y += bt * uBreakV * .18 * r2 - uBreakG * bt * bt;
    }
    vec4 w = m * vec4(p, 1.); w.xyz += bd;`;
const CRACK = /* glsl */`
      vec3 xEm = vec3(0.); float spec = 0.;
      if (!gl_FrontFacing && uBreakT > 0.) { base = uInner * .1; xEm = uInner * (.25 + .9 * exp(-uBreakT * 2.2)); }
      else {
      /*DETAIL*/
      if (uCrack > 0.) {
        vec4 k = det(vOP, vON, CRS); float on = smoothstep(-.05, .05, uCrack - k.b), wd = .05 + .05 * uCrack;
        base *= 1. - .85 * on * smoothstep(wd + .05, wd, k.r);
        xEm += uCrackCol * on * smoothstep(wd, wd * .3, k.r) * (.75 + .25 * sin(uTime * 9. + k.g * 6.));
      } }`;
/** toon() plus: object-space `det()` detail snippet (may edit `base`, `n`, `spec` 0..1, `xEm`), vertex snippet (may edit p, n), cracks and break-up driven by shared rig uniforms S. */
export function surf(S, o = {}) {
  const m = o.outline ? ink(o) : toon({ vertexColors: true, glow: true, ...o });
  Object.assign(m.uniforms, S, o.uniforms || {}); m.defines.CRS = (o.crackScale ?? 0.09).toFixed(4);
  const decl = `uniform float uBreakT, uCrack, uTime; uniform vec3 uCrackCol, uInner; varying vec3 vOP, vON; ${DET_GLSL} ${o.decl || ''}`;
  m.vertexShader = m.vertexShader.replace('void main(){', BREAK_DECL + (o.vdecl || '') + '\n void main(){')
    .replace('vec3 p = position, n = normal;', `vec3 p = position, n = normal; vOP = position; vON = normal; ${o.vert || ''}`)
    .replace('vec4 w = m * vec4(p, 1.);', BREAK_A).replace('mat3(m) * smoothN', 'mat3(m) * BR * smoothN');
  if (o.outline) { if (o.inkGlsl) m.fragmentShader = m.fragmentShader.replace('void main(){', decl + '\n void main(){').replace('gl_FragColor = vec4(mix(uInk, uFog, f), 1.);', o.inkGlsl); return m; }
  m.fragmentShader = m.fragmentShader.replace('void main(){', decl + '\n void main(){')
    .replace('vec3 base = vCol * uColor;', 'vec3 base = vCol * uColor;' + CRACK.replace('/*DETAIL*/', o.detail || ''))
    .replace('vec3 em = uEmissive;', `vec3 em = uEmissive + xEm + uSunCol * spec * smoothstep(${(o.specLo ?? 0.955).toFixed(3)}, ${((o.specLo ?? 0.955) + 0.012).toFixed(3)}, dot(n, normalize(uSun + V)));`);
  if (o.post) m.fragmentShader = m.fragmentShader.replace('c = mix(c, uFog, f);', o.post + '\n c = mix(c, uFog, f);');
  return m;
}

// ---------------------------------------------------------------- geometry helpers
/** deform a painted part: fn(v:Vector3) mutates v. Then smooth normals (crease in cos). */
export function def(p, fn, crease = 0.3) { const a = p.g.attributes.position; for (let i = 0; i < a.count; i++) { _a.fromBufferAttribute(a, i); fn(_a); a.setXYZ(i, _a.x, _a.y, _a.z); } return sm(p, crease); }
/** position-hashed smooth normals with crease angle */
export function sm(p, crease = 0.3) {
  p.sm = true;
  const g = p.g, a = g.attributes.position; g.computeVertexNormals(); const n = g.attributes.normal, map = new Map(), src = n.array.slice();
  const key = (i) => `${Math.round(a.getX(i) * 300)},${Math.round(a.getY(i) * 300)},${Math.round(a.getZ(i) * 300)}`, K = new Array(a.count);
  for (let i = 0; i < a.count; i++) { const k = (K[i] = key(i)); let l = map.get(k); if (!l) map.set(k, (l = [])); l.push(i); }
  for (let i = 0; i < a.count; i++) { const x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2]; let sx = 0, sy = 0, sz = 0; for (const j of map.get(K[i])) { const X = src[j * 3], Y = src[j * 3 + 1], Z = src[j * 3 + 2]; if (X * x + Y * y + Z * z > crease) { sx += X; sy += Y; sz += Z; } } const l = Math.hypot(sx, sy, sz) || 1; n.setXYZ(i, sx / l, sy / l, sz / l); }
  return p;
}
/** torus lying flat (axis = Y), optional post-shape fn */
export const ring = (r, t, c, a = 8, b = 40, fn) => def(part(new THREE.TorusGeometry(r, t, a, b), c).rot(Math.PI / 2, 0, 0), fn || (() => {}));
/** colour a part per vertex: fn(x,y,z,nx,ny,nz, outColor) */
export const tint = (p, fn) => { p.tint = fn; return p; };
/** parametric surface part: fn(u,v,out:Vector3), u,v in 0..1 */
export function grid(nu, nv, fn, col, flip = false, crease = 0.2) {
  const pos = [], P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { fn(i / nu, j / nv, _a.set(0, 0, 0)); P.push(_a.x, _a.y, _a.z); }
  const at = (i, j) => (j * (nu + 1) + i) * 3, pu = (k) => pos.push(P[k], P[k + 1], P[k + 2]);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), T = flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]; for (let t = 0; t < 6; t += 3) { const [x, y, z] = [T[t], T[t + 1], T[t + 2]]; const same = (p, q) => Math.abs(P[p] - P[q]) + Math.abs(P[p + 1] - P[q + 1]) + Math.abs(P[p + 2] - P[q + 2]) < 1e-6; if (same(x, y) || same(y, z) || same(x, z)) continue; pu(x); pu(y); pu(z); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); return sm(part(g, col), crease);
}
const tc = new THREE.Color();
export function fuse(parts, chunkSize = 1.6) {
  for (const q of parts) if (!q.sm) sm(q, 0.6);
  const g = merge(parts), c = g.attributes.color, p = g.attributes.position, n = g.attributes.normal; let o = 0;
  for (const q of parts) { const k = q.g.attributes.position.count; if (q.tint) for (let i = o; i < o + k; i++) { tc.setRGB(c.getX(i), c.getY(i), c.getZ(i)); q.tint(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), tc); c.setXYZ(i, tc.r, tc.g, tc.b); } o += k; }
  const ch = new Float32Array(p.count * 4), cells = new Map(), s = chunkSize;
  const T = p.count / 3, ck = new Array(T); for (let t = 0; t < T; t++) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { x += p.getX(t * 3 + k) / 3; y += p.getY(t * 3 + k) / 3; z += p.getZ(t * 3 + k) / 3; } const wb = Math.sin(y * 1.9 + z) * 0.3; const id = `${Math.floor(x / s + wb)},${Math.floor(y / s + Math.sin(x * 2.3) * 0.3)},${Math.floor(z / s - wb)}`; let e = cells.get(id); if (!e) cells.set(id, (e = [0, 0, 0, 0, hash(cells.size + 1)])); e[0] += x; e[1] += y; e[2] += z; e[3]++; ck[t] = e; }
  for (let t = 0; t < T; t++) { const e = ck[t]; for (let k = 0; k < 3; k++) { const q = (t * 3 + k) * 4; ch[q] = e[0] / e[3]; ch[q + 1] = e[1] / e[3]; ch[q + 2] = e[2] / e[3]; ch[q + 3] = e[4]; } }
  g.setAttribute('chunk', new THREE.BufferAttribute(ch, 4)); return g;
}
/** 2D shape mirrored in x: pts for the right side from bottom to top */
export const mir = (pts) => [...pts, ...pts.slice().reverse().map(([x, y]) => [-x, y])];
export const col = (c) => new THREE.Color(c);
/** hair/flame lock: tapered lathe hanging down -Y from origin, curling toward +Z */
export function lock(len, r, c, { curl = 0.5, side = 0, seg = 8, rings = 6, tip = 0.02, bulge = 0.32 } = {}) {
  return grid(seg, rings, (u, v, o) => { const a = u * TAU, w = v < bulge ? Math.sin((v / bulge) * Math.PI * 0.5) * 0.72 + 0.28 : Math.pow(1 - (v - bulge) / (1 - bulge), 0.8), R = Math.max(tip, r * w) * (v === 0 ? 0.01 : v === 1 ? 0.01 : 1); o.set(Math.cos(a) * R + side * v * v * len, -v * len, Math.sin(a) * R * 0.8 + curl * v * v * len); }, c, false, -0.5);
}
export function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.redraw = () => { x.clearRect(0, 0, w, h); draw(x, w, h); t.needsUpdate = true; }; return t; }

// ---------------------------------------------------------------- motion helpers
export class Spring { constructor(f = 3, z = 0.35, v = 0) { this.f = f; this.z = z; this.x = v; this.v = 0; } step(target, dt) { let n = Math.max(1, Math.ceil(dt * 120)); const h = dt / n, w = this.f * TAU; while (n-- > 0) { this.v += (w * w * (target - this.x) - 2 * this.z * w * this.v) * h; this.x += this.v * h; } return this.x; } kick(v) { this.v += v; } snap(v) { this.x = v; this.v = 0; } }
/** Named damped channels: set P.t.foo each frame, read P.c.foo after step(). */
export class Pose { constructor(rest) { this.rest = rest; this.keys = Object.keys(rest); this.t = { ...rest }; this.c = { ...rest }; } begin() { for (const k of this.keys) this.t[k] = this.rest[k]; } step(k, dt) { const q = 1 - Math.exp(-k * dt); for (const n of this.keys) this.c[n] += (this.t[n] - this.c[n]) * q; } snap() { for (const n of this.keys) this.c[n] = this.t[n]; } }

/** 2-bone limb solved in rig-root space. Segments are modelled hanging down -Y from their pivot. */
export class Limb {
  constructor(rig, frame, S, la, lb, upper, fore, hand) { Object.assign(this, { rig, frame, S: V(...S), la, lb, upper, fore, hand }); this.E = V(); this.T = V(); }
  /** target (x,y,z) in `space` (default root), pole = elbow hint direction (root space), hand euler (space) */
  solve(space, x, y, z, px, py, pz, hx = 0, hy = 0, hz = 0, follow = 0) {
    const inv = this.rig.inv, S = _b.copy(this.S).applyMatrix4(this.frame.matrixWorld).applyMatrix4(inv), T = this.T.set(x, y, z); if (space) T.applyMatrix4(space.matrixWorld).applyMatrix4(inv);
    const d = _c.subVectors(T, S); let L = d.length() || 1e-3; const mx = (this.la + this.lb) * 0.999; if (L > mx) { d.multiplyScalar(mx / L); L = mx; T.addVectors(S, d); } const mn = Math.abs(this.la - this.lb) * 1.02 + 0.05; if (L < mn) { d.multiplyScalar(mn / L); L = mn; T.addVectors(S, d); } d.divideScalar(L);
    const ca = clamp((this.la * this.la + L * L - this.lb * this.lb) / (2 * this.la * L), -1, 1), h = this.la * Math.sqrt(1 - ca * ca), pole = _d.set(px, py, pz); pole.addScaledVector(d, -pole.dot(d)).normalize();
    this.E.copy(S).addScaledVector(d, this.la * ca).addScaledVector(pole, h);
    this.upper.position.copy(S); this.upper.quaternion.setFromUnitVectors(DOWN, _e.subVectors(this.E, S).normalize());
    this.fore.position.copy(this.E); this.fore.quaternion.setFromUnitVectors(DOWN, _e.subVectors(T, this.E).normalize());
    this.hand.position.copy(T); _q.setFromEuler(_eu.set(hx, hy, hz)); if (follow) this.hand.quaternion.copy(this.fore.quaternion).multiply(_q); else if (space) { space.getWorldQuaternion(this.hand.quaternion); this.rig.group.getWorldQuaternion(_qq).invert(); this.hand.quaternion.premultiply(_qq).multiply(_q); } else this.hand.quaternion.copy(_q);
  }
}
const _qq = new THREE.Quaternion();

/** verlet rope in world space, fixed substeps */
export class Rope {
  constructor(n, seg) { this.n = n; this.seg = seg; this.p = Array.from({ length: n }, () => V()); this.o = Array.from({ length: n }, () => V()); this.acc = 0; }
  reset(a) { for (let i = 0; i < this.n; i++) { this.p[i].set(a.x, a.y - i * this.seg, a.z); this.o[i].copy(this.p[i]); } }
  step(a, dt, g = 30, drag = 0.992, floor = 0) { this.acc = Math.min(this.acc + dt, 0.1); const h = 1 / 120; if (this.p[0].distanceToSquared(a) > 900) this.reset(a); this.p[0].copy(a); while (this.acc >= h) { this.acc -= h; for (let i = 1; i < this.n; i++) { const p = this.p[i], o = this.o[i], x = p.x, y = p.y, z = p.z; p.x += (p.x - o.x) * drag; p.y += (p.y - o.y) * drag - g * h * h; p.z += (p.z - o.z) * drag; if (p.y < floor) p.y = floor; o.set(x, y, z); } for (let k = 0; k < 8; k++) for (let i = 1; i < this.n; i++) { const A = this.p[i - 1], B = this.p[i]; _n.subVectors(B, A); const l = _n.length() || 1e-4, e = (l - this.seg) / l; if (i === 1) B.addScaledVector(_n, -e); else { const w = i === this.n - 1 ? 0.15 : 0.5; A.addScaledVector(_n, e * (1 - w)); B.addScaledVector(_n, -e * w); } } } }
}

// ---------------------------------------------------------------- the rig
const BEAM_N = 14;
export class Rig {
  constructor(ctx, o) {
    this.ctx = ctx; this.o = o; this.bt = o.breakAt ?? 2.05; this.oy = 0; this._bt = 0; this._ft = 9; this._fl = 0; this.group = new THREE.Group(); this.group.visible = false; ctx.scene.add(this.group); this.inv = new THREE.Matrix4(); this.r = makeRng(o.seed || 9);
    this.S = { uDet: { value: detailTex() }, uCrack: { value: 0 }, uCrackCol: { value: col(o.crackCol || '#ff8a2e').multiplyScalar(o.crackGlow ?? 2.4) }, uInner: { value: col(o.inner || o.crackCol || '#ff8a2e').multiplyScalar(2.2) }, uBreakT: { value: 0 }, uBreakO: { value: V() }, uBreakV: { value: o.breakV ?? 26 }, uBreakG: { value: o.breakG ?? 9 }, uFlash: { value: 0 } };
    this.inkMat = surf(this.S, { outline: true, thick: o.ink ?? 0.13, inkGlsl: o.inkGlsl, uniforms: o.inkUniforms }); this.mats = []; this.anchors = {}; this._anc = []; this.sheds = []; this.crack = 0; this.dieT = -1; this.tris = 0;
    this.A = { dt: 0, t: 0, st: 'idle', it: 99, wind: 0, act: 0, ap: 0, ph: 0, talk: 0, hurt: 0, look: 0, px: 0, pz: 0, dist: 20, first: true, prev: '' }; this._ad = 1;
    this.mkBeams(o.beamCol || o.crackCol || '#ff8a2e'); this.mkShadow(o.shadow ?? 5, o.shadowCol || '#0a0418', o.shadowA ?? 0.5);
  }
  mat(o) { const m = surf(this.S, o); this.mats.push(m); return m; }
  pivot(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); (parent || this.group).add(g); return g; }
  /** new pivot group holding fused parts + ink hull */
  part(parent, parts, mat, x = 0, y = 0, z = 0, { inked = true, chunk } = {}) { const g = this.pivot(parent, x, y, z); this.mesh(g, parts, mat, inked, chunk); return g; }
  mesh(g, parts, mat, inked = true, chunk) { const geo = Array.isArray(parts) ? fuse(parts, chunk ?? this.o.chunk ?? 1.6) : parts; const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; g.add(m); g.geo = geo; this.tris += geo.attributes.position.count / 3; if (inked) { const k = new THREE.Mesh(geo, inked === true ? this.inkMat : inked); k.frustumCulled = false; g.add(k); } return m; }
  /** textured (canvas) label on its own uv geometry */
  label(parent, geo, tex, { glow = 0, detail = '', x = 0, y = 0, z = 0, cut = true, vert = '' } = {}) { const m = this.mat({ vertexColors: false, glow: false, side: THREE.DoubleSide, uniforms: { uMap: { value: tex } }, vdecl: 'varying vec2 vUv2;', vert: 'vUv2 = uv;' + vert, decl: 'uniform sampler2D uMap; varying vec2 vUv2;', detail: `vec4 tx = texture2D(uMap, vUv2); ${cut ? 'if (tx.a < .5) discard;' : ''} base = pow(tx.rgb, vec3(2.2)); xEm = base * ${glow.toFixed(2)}; ${detail}` }); const e = new THREE.Mesh(geo, m); e.position.set(x, y, z); e.frustumCulled = false; parent.add(e); (this.texs ||= []).push(tex); return e; }
  anchor(name, obj, x = 0, y = 0, z = 0) { this.anchors[name] = V(); this._anc.push([this.anchors[name], obj, V(x, y, z)]); }
  /** hide `g` from phase n on, launching it as debris */
  shedAt(phase, g, vx = 0, vy = 12, vz = 0) { this.sheds.push({ phase, g, v: V(vx, vy, vz), t: -1, home: g.parent, p: g.position.clone(), r: g.rotation.clone(), s: g.scale.clone() }); }
  mkShadow(R, c, a) { const g = new THREE.RingGeometry(0.01, 1, 40, 6); g.rotateX(-Math.PI / 2); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uBend: U.uBend, uFocus: U.uFocus, c: { value: col(c) }, a: { value: a } }, vertexShader: `${BEND_GLSL} varying float r; void main(){ r = length(position.xz); vec4 w = modelMatrix * vec4(position, 1.); w.xyz = bend(w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: 'uniform vec3 c; uniform float a; varying float r; void main(){ gl_FragColor = vec4(c, a * (smoothstep(1., .72, r) * .55 + smoothstep(.75, .3, r) * .45)); }' }); this.shadow = new THREE.Mesh(g, m); this.shadow.position.y = 0.05; this.shadow.frustumCulled = false; this.shadowR = R; this.shadowA = a; this.shadow.renderOrder = -1; this.ctx.scene.add(this.shadow); this.shadow.visible = false; }
  mkBeams(c) {
    const pos = [], at = []; for (let i = 0; i < BEAM_N; i++) { const y = 1 - (2 * (i + 0.5)) / BEAM_N, a = i * 2.399, q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q, y * 0.9 + 0.15, Math.sin(a) * q).normalize(), u = V(0, 1, 0).cross(d).normalize(), w = d.clone().cross(u), W = 0.07 + hash(i) * 0.09; for (const e of [u, w]) { const L = e.clone().multiplyScalar(W).add(d), R = e.clone().multiplyScalar(-W).add(d); pos.push(0, 0, 0, L.x, L.y, L.z, R.x, R.y, R.z); at.push(i, 0, 0, i, 1, 1, i, 1, -1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('q', new THREE.BufferAttribute(new Float32Array(at), 3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, k: { value: 0 }, f: { value: 0 }, c: { value: col(c) } }, vertexShader: `${BEND_GLSL} attribute vec3 q; uniform float k; varying vec3 vq; void main(){ vq = q; float o = smoothstep(q.x / ${BEAM_N}., q.x / ${BEAM_N}. + .22, k); vec4 w = modelMatrix * vec4(position * o * (1. + .35 * sin(q.x * 5.1 + k * 30.)), 1.); w.xyz = bend(w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: 'uniform vec3 c; uniform float f; varying vec3 vq; void main(){ float e = 1. - abs(vq.z) / max(vq.y, .001); float a = smoothstep(0., .5, e) * pow(1. - vq.y, 1.2) * f; gl_FragColor = vec4(mix(c, vec3(1.), .45 * smoothstep(.5, 1., e)) * 1.9 * a, 1.); }' });
    this.beams = new THREE.Mesh(g, m); this.beams.frustumCulled = false; this.beams.visible = false; this.ctx.scene.add(this.beams);
    const f = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, f: { value: 0 }, c: { value: col(c) } }, vertexShader: `${BEND_GLSL} varying vec3 n, v; void main(){ vec4 w = modelMatrix * vec4(position, 1.); w.xyz = bend(w.xyz); n = normalize(mat3(modelMatrix) * normal); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: 'uniform vec3 c; uniform float f; varying vec3 n, v; void main(){ float e = max(dot(normalize(n), normalize(v)), 0.); gl_FragColor = vec4(mix(c, vec3(1.), smoothstep(.55, .95, e)) * pow(e, 1.5) * f * 2.2, 1.); }' });
    this.core = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), f); this.core.visible = false; this.core.frustumCulled = false; this.ctx.scene.add(this.core);
  }
  hide() { this.group.visible = this.beams.visible = this.shadow.visible = this.core.visible = false; for (const s of this.sheds) s.g.visible = false; }
  reset() { this._ft = 9; this._fl = 0; this._bt = 0; this.A.first = true; this.dieT = -1; this.crack = 0; this.A.prev = ''; this.A.act = 0; this.S.uBreakT.value = 0; for (const m of this.mats) if (m._side !== undefined) { m.side = m._side; } for (const s of this.sheds) { s.t = -1; s.home.add(s.g); s.g.position.copy(s.p); s.g.rotation.copy(s.r); s.g.scale.copy(s.s); s.g.visible = true; } }
  /** compute animation context for this frame */
  begin(view, b) {
    const { G } = view, A = this.A, p = G.player, intro = G.mode === 'bossIntro', die = G.mode === 'bossDie' || b.state === 'die';
    if (this.texs && !this.texd && A.t > 0.02) { this.texd = true; for (const t of this.texs) t.redraw(); }   // fonts are guaranteed loaded by now
    A.dt = G.mode === 'levelup' || view.app.paused ? 0 : intro || die ? view.dt : view.simDt; A.t += A.dt; A.it = intro ? introClock(b.id, G.modeT) : 99; A.ph = b.phase; A.wind = b.wind;
    A.st = die ? 'die' : intro ? 'enter' : b.state; if (A.st !== A.prev || b.t < this._bt - 0.02 || (A.act > 0 && b.wind < 1)) { A.prev = A.st; A.act = 0; A.new = true; this._ad = 1; } else A.new = false; this._bt = b.t;   // a fresh attack OR the next wind-up of a multi-hit one
    if (b.wind >= 1 && !intro && !die) { if (A.act === 0) this._ad = Math.max(0.3, b.dur - b.t); A.act += Math.max(A.dt, 1e-5); } A.ap = clamp(A.act / this._ad, 0, 1); A.ad = this._ad;
    const dx = p.x - b.x, dz = p.z - b.z; A.px = p.x; A.pz = p.z; A.dist = Math.hypot(dx, dz); let l = Math.atan2(dx, dz) - b.rot; l = Math.atan2(Math.sin(l), Math.cos(l)); A.look = damp(A.look, clamp(l, -1.1, 1.1), 6, A.dt);
    A.say = G.say && G.say.who === 'boss' ? 1 : 0; const T = intro ? G.modeT : view.t; A.talk = A.say * (0.3 + 0.7 * Math.pow(Math.abs(Math.sin(T * 8.6 + 0.6)), 0.7) * (0.65 + 0.35 * Math.sin(T * 3.1)));
    for (const e of view.events) if (e.type === 'hit' && e.boss) A.hurt = Math.min(1, A.hurt + (e.crit ? 0.35 : 0.12)); A.hurt = damp(A.hurt, 0, 5, A.dt);
    if (die) this.dieT = this.dieT < 0 ? 0 : G.mode === 'bossDie' ? G.modeT : this.dieT + view.dt; else this.dieT = -1;
    this._ft += A.dt; if (b.flash > 0.9 && this._ft > 0.45) { this._ft = 0; this._fl = 1; } this._fl = damp(this._fl, 0, 15, A.dt); this.S.uFlash.value = die ? 0 : 0.26 * this._fl;   // under a full build b.flash never drops: pop, then cool down, so the boss keeps its colours
    const g = this.group; g.visible = true; g.position.set(b.x, this.oy = b.y - (b.y0 ?? BOSSES[b.id].y), b.z); g.rotation.set(0, b.rot, 0); g.scale.setScalar(1); return A;
  }
  /** call after posing groups that limbs hang off */
  sync() { this.group.updateMatrixWorld(true); this.inv.copy(this.group.matrixWorld).invert(); }
  end(view, b, cy) {
    const A = this.A, d = this.dieT, bt = this.bt, S = this.S; cy += this.oy;
    this.crack = damp(this.crack, d >= 0 ? 0.55 + 0.6 * clamp(d / bt, 0, 1) : b.phase === 2 ? 0.56 : b.phase === 1 ? 0.3 : 0, d >= 0 ? 6 : 3, view.dt); S.uCrack.value = this.crack < 0.01 ? 0 : this.crack;
    if (d >= 0) { const k = Math.min(1, d / bt), q = view.t * 60, sh = d < bt ? k * k * this.o.h * 0.022 : 0; this.group.position.x += Math.sin(q * 1.7) * sh; this.group.position.z += Math.cos(q * 2.3) * sh; this.group.rotation.z += Math.sin(q * 1.1) * k * 0.03; }
    if (d >= bt) { if (S.uBreakT.value <= 0) for (const m of this.mats) { m._side ??= m.side; m.side = THREE.DoubleSide; } S.uBreakT.value = d - bt + 0.001; S.uBreakO.value.set(b.x, cy - this.o.h * 0.12, b.z); } else S.uBreakT.value = 0;
    if (d >= 0) this.group.scale.setScalar(1 - 0.2 * smooth(bt - 0.42, bt, d) * (d < bt ? 1 : 0)); if (d >= bt + 1.4) this.group.visible = false;   // the vfx implosion runs over the same 0.42 s
    // light leaking out of the cracks; the vfx layer owns the big rays, the implosion and the bang, so this stays thin and gets out of the way
    this.beams.visible = d > 0.12 && d < bt - 0.35; if (this.beams.visible) { this.beams.position.set(b.x, cy, b.z); this.beams.rotation.set(d * 0.35, d * 0.9, 0); this.beams.scale.setScalar(this.o.h * 1.05); this.beams.material.uniforms.k.value = Math.min(1, d); this.beams.material.uniforms.f.value = 0.3 * smooth(0.12, 0.5, d) * (1 - smooth(bt - 0.75, bt - 0.35, d)); }
    for (const s of this.sheds) {
      if (s.t < 0) { if (b.phase >= s.phase && d < 0) { if (A.first) { s.t = 9; s.g.visible = false; continue; } s.t = 0; s.g.updateWorldMatrix(true, false); this.ctx.scene.attach(s.g); s.vel = s.v.clone().applyAxisAngle(_n.set(0, 1, 0), b.rot); } else { s.g.visible = true; continue; } }
      if (s.t < 2.2) { s.t += A.dt; s.vel.y -= 26 * A.dt; s.g.position.addScaledVector(s.vel, A.dt); if (s.g.position.y < 0.4 && s.vel.y < 0) { s.vel.y *= -0.45; s.vel.x *= 0.7; s.vel.z *= 0.7; } s.g.rotation.x += A.dt * 5; s.g.rotation.z += A.dt * 3.7; s.g.visible = true; const q = 1 - smooth(1.5, 2.2, s.t); s.g.scale.setScalar(Math.max(0.001, q)); } else s.g.visible = false;
    }
    this.shadow.visible = this.shadowA > 0 && (d < 0 || d < bt + 0.3); this.shadow.position.set(this.group.position.x, 0.06, this.group.position.z); this.shadow.scale.setScalar(this.shadowR);
    this.group.updateMatrixWorld(true); for (const [v, o, l] of this._anc) v.copy(l).applyMatrix4(o.matrixWorld);
    A.first = false; A.fx = this;
  }
}
export { V, THREE, damp, clamp, TAU };
