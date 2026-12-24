// Character modelling kit on top of render/geo.js: smooth normals, warps, surface decals, bones (Nan), vertex motions (enemies).
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { merge } from '../geo.js';
import { toon, ink } from '../materials.js';

const V3 = THREE.Vector3, M4 = THREE.Matrix4;
const mm = new M4(), ee = new THREE.Euler();

/** A painted part. Field-compatible with geo.js parts, so merge() accepts it. */
export class A {
  constructor(g, col = '#fff') {
    this.g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(this.g.attributes)) if (k !== 'position' && k !== 'normal') this.g.deleteAttribute(k);
    this.col = new THREE.Color(col); this.glow = 0; this.inked = true; this.thk = 1; this.bone = null; this.mot = null; this.paint = null;
  }
  _m(m) { this.g.applyMatrix4(m); if (this.mot) { this.mot.p.applyMatrix4(m); this.mot.a.transformDirection(m); } return this; }
  at(x = 0, y = 0, z = 0) { return this._m(mm.makeTranslation(x, y, z)); }
  rot(x = 0, y = 0, z = 0, o = 'XYZ') { return this._m(mm.makeRotationFromEuler(ee.set(x, y, z, o))); }
  scl(x = 1, y = x, z = x) { return this._m(mm.makeScale(x, y, z)); }
  c(col) { this.col = new THREE.Color(col); return this; }
  lit(v = 1) { this.glow = v; return this; }
  grad(top, bottom) { this.top = new THREE.Color(top); this.bottom = new THREE.Color(bottom); return this; }
  /** per-vertex colour (x,y,z)->colour string/Color, resolved at build */
  dye(fn) { this.paint = fn; return this; }
  noInk() { this.inked = false; return this; }
  ink(t) { this.thk = t; return this; }
  /** bone index, or [a, b, (x,y,z)->weight of b] */
  b(bone) { this.bone = bone; return this; }
  /** vertex motion: mode 'spin'|'swing'|'chomp'|'sway'|'pulse'|'blink', about pivot + axis */
  mv(mode, pivot, axis, amp = 1, freq = 1, phase = 0) { this.mot = { m: MODES[mode], p: new V3(...pivot), a: new V3(...axis).normalize(), amp, freq, ph: phase }; return this; }
  flat() { this.g.deleteAttribute('normal'); this.g.computeVertexNormals(); return this; }
  soft(crease = 70) { softNormals(this.g, crease); return this; }
  /** move every vertex: fn(v: Vector3) mutates; smooth normals are rebuilt */
  warp(fn, crease = 75) { const p = this.g.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } p.needsUpdate = true; this.g.deleteAttribute('normal'); this.g.computeVertexNormals(); return crease ? this.soft(crease) : this; }
  clone() { const q = Object.create(A.prototype); Object.assign(q, this); q.g = this.g.clone(); if (this.mot) q.mot = { ...this.mot, p: this.mot.p.clone(), a: this.mot.a.clone() }; return q; }
  mirror() {
    const q = this.clone(); q.g.applyMatrix4(mm.makeScale(-1, 1, 1)); const at = q.g.attributes;
    for (const k of Object.keys(at)) { const { array: r, itemSize: s } = at[k]; for (let i = 0; i < r.length; i += s * 3) for (let j = 0; j < s; j++) { const t = r[i + s + j]; r[i + s + j] = r[i + 2 * s + j]; r[i + 2 * s + j] = t; } }
    if (q.mot) { q.mot.p.x *= -1; q.mot.a.y *= -1; q.mot.a.z *= -1; } return q;
  }
}
const MODES = { none: 0, spin: 1, swing: 2, chomp: 3, sway: 4, pulse: 5, blink: 6 };

function softNormals(g, crease) {
  const p = g.attributes.position.array, n = p.length / 3, cos = Math.cos(crease * Math.PI / 180), map = new Map(), fn = new Float32Array(n), F = [];
  const a = new V3(), b = new V3(), c = new V3();
  for (let i = 0; i < n; i += 3) { a.fromArray(p, i * 3); b.fromArray(p, i * 3 + 3).sub(a); c.fromArray(p, i * 3 + 6).sub(a); const w = b.clone().cross(c); const l = w.length() || 1e-9; F.push({ x: w.x, y: w.y, z: w.z, l }); }
  const key = (i) => `${Math.round(p[i * 3] * 2000)},${Math.round(p[i * 3 + 1] * 2000)},${Math.round(p[i * 3 + 2] * 2000)}`;
  for (let i = 0; i < n; i++) { const k = key(i); let v = map.get(k); if (!v) map.set(k, (v = [])); v.push((i / 3) | 0); }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const f = F[(i / 3) | 0]; let x = 0, y = 0, z = 0; for (const j of map.get(key(i))) { const q = F[j]; if ((f.x * q.x + f.y * q.y + f.z * q.z) / (f.l * q.l) >= cos || q === f) { x += q.x; y += q.y; z += q.z; } } const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l; }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}

// ---------- primitives ----------
/** global tessellation multiplier: models are built once at 1 (close-ups) and once lower (gameplay distance) */
export const LOD = { q: 1 };
const sg = (n, min) => (LOD.q >= 1 ? n : Math.min(n, Math.max(min, Math.round(n * LOD.q))));
export const mk = (g, c) => new A(g, c);
export const box = (w, h, d, c) => mk(new THREE.BoxGeometry(w, h, d), c);
export const sph = (r, c, ws = 14, hs = 10) => mk(new THREE.SphereGeometry(r, sg(ws, 6), sg(hs, 4)), c);
export const ico = (r, c, det = 1) => mk(new THREE.IcosahedronGeometry(r, LOD.q < 1 ? 0 : det), c).soft(180);
export const rock = (r, c, det = 1) => mk(new THREE.IcosahedronGeometry(r, det), c);
export const cyl = (rt, rb, h, c, seg = 12, open = false) => mk(new THREE.CylinderGeometry(rt, rb, h, sg(seg, 5), 1, open), c);
export const cone = (r, h, c, seg = 12, hs = 1) => mk(new THREE.ConeGeometry(r, h, sg(seg, 4), hs), c);
export const torus = (r, t, c, a = 8, b = 18, arc = Math.PI * 2) => mk(new THREE.TorusGeometry(r, t, sg(a, 3), sg(b, 7), arc), c);
export const caps = (r, h, c, a = 4, b = 10) => mk(new THREE.CapsuleGeometry(r, h, sg(a, 2), sg(b, 6)), c);
export const lathe = (pts, c, seg = 16) => {   // winding fixed so the closed profile always faces outward
  const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), sg(seg, 8)), p = g.attributes.position, ix = g.index.array; let vol = 0; const a = new V3(), b = new V3(), q = new V3(); g.computeBoundingBox(); const m = g.boundingBox.getCenter(new V3());
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]).sub(m); b.fromBufferAttribute(p, ix[i + 1]).sub(m); q.fromBufferAttribute(p, ix[i + 2]).sub(m); vol += a.dot(b.cross(q)); }
  if (vol < 0) for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; }
  return mk(g, c).soft(50); };
export const tube = (pts, r, c, seg = 16, rs = 6) => mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p))), sg(seg, Math.min(seg, 4)), r, sg(rs, 3)), c);
export const disc = (r, c, seg = 12) => mk(new THREE.CircleGeometry(r, sg(seg, 5)), c);
export const quad = (w, h, c) => mk(new THREE.PlaneGeometry(w, h), c);
export const extrude = (s2, depth, c, bevel = 0) => mk(new THREE.ExtrudeGeometry(new THREE.Shape(s2.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 4 }), c).at(0, 0, -depth / 2);
/** superellipsoid: e = 1 ellipsoid ... 0.3 rounded box. Smooth normals. */
export const blob = (rx, ry, rz, c, e = 1, ws = 16, hs = 10) => { const f = (v) => Math.sign(v) * Math.pow(Math.abs(v), e); return mk(new THREE.SphereGeometry(1, sg(ws, 6), sg(hs, 4)), c).warp((v) => { if (e !== 1) { const h = Math.hypot(v.x, v.z), k = h > 1e-6 ? f(h) / h : 0; const cx = h > 1e-6 ? v.x / h : 0, cz = h > 1e-6 ? v.z / h : 0; v.set(f(cx) * h * k, f(v.y), f(cz) * h * k); } v.set(v.x * rx, v.y * ry, v.z * rz); }, 80); };
/** tapered tube: r(t) for t 0..1 */
export const horn = (pts, rad, c, seg = 10, rs = 8) => { seg = sg(seg, Math.min(seg, 4)); rs = sg(rs, 4); const curve = new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p))), g = new THREE.TubeGeometry(curve, seg, 1, rs, false), p = g.attributes.position, q = new V3(); for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, q); const r = rad(i / seg); for (let j = 0; j <= rs; j++) { const k = i * (rs + 1) + j; p.setXYZ(k, q.x + (p.getX(k) - q.x) * r, q.y + (p.getY(k) - q.y) * r, q.z + (p.getZ(k) - q.z) * r); } } g.deleteAttribute('normal'); return mk(g, c).soft(80); };
/** one part out of many same-colour parts */
export function fuse(ps) { let n = 0; for (const p of ps) n += p.g.attributes.position.array.length; const P = new Float32Array(n), N = new Float32Array(n); let o = 0; for (const p of ps) { P.set(p.g.attributes.position.array, o); N.set(p.g.attributes.normal.array, o); o += p.g.attributes.position.array.length; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); const q = ps[0].clone(); q.g = g; return q; }

// stroke lettering out of flat quads (2 tris a stroke), facing +z, height 1
const F = { A: [[0, 0, .35, 1], [.35, 1, .7, 0], [.15, .35, .55, .35]], N: [[0, 0, 0, 1], [0, 1, .65, 0], [.65, 0, .65, 1]], T: [[0, 1, .7, 1], [.35, 0, .35, 1]], X: [[0, 0, .65, 1], [0, 1, .65, 0]], I: [[.1, 0, .1, 1]], E: [[0, 0, 0, 1], [0, 1, .55, 1], [0, .5, .45, .5], [0, 0, .55, 0]], W: [[0, 1, .2, 0], [.2, 0, .4, .7], [.4, .7, .6, 0], [.6, 0, .8, 1]], S: [[.6, 1, .05, .9], [.05, .9, .05, .55], [.05, .55, .6, .45], [.6, .45, .6, .1], [.6, .1, 0, 0]], O: [[0, 0, 0, 1], [0, 1, .6, 1], [.6, 1, .6, 0], [.6, 0, 0, 0]], P: [[0, 0, 0, 1], [0, 1, .55, .95], [.55, .95, .55, .5], [.55, .5, 0, .45]], 1: [[.1, .75, .35, 1], [.35, 1, .35, 0]], 3: [[0, 1, .6, 1], [.6, 1, .25, .55], [.25, .55, .6, .3], [.6, .3, .3, 0], [.3, 0, 0, .1]], 7: [[0, 1, .6, 1], [.6, 1, .2, 0]], '!': [[.1, .35, .1, 1], [.1, 0, .1, .12]], Z: [[0, 1, .6, 1], [.6, 1, 0, 0], [0, 0, .6, 0]], ' ': [] };
const FW = { I: .2, W: .8, '!': .2, 1: .45, ' ': .4 };
export function text(str, h, col, w = 0.17) {
  const q = []; let x = 0; for (const ch of str) { for (const [x0, y0, x1, y1] of F[ch] || []) { const L = Math.hypot(x1 - x0, y1 - y0) + w * 0.9; q.push(quad(L, w, col).rot(0, 0, Math.atan2(y1 - y0, x1 - x0)).at(x + (x0 + x1) / 2, (y0 + y1) / 2 - .5, q.length * 0.002)); } x += (FW[ch] ?? .65) + .28; }
  return fuse(q).at(-(x - .28) / 2, 0, 0).scl(h, h, h).noInk();
}

// ---------- decals on surfaces ----------
const _a = new V3(), _b = new V3(), _c = new V3(), ray = new THREE.Ray(), hp = new V3();
/** first hit of ray (origin, dir) on part(s): {p, n} (interpolated normal) or null */
export function hit(parts, o, d) {
  ray.origin.set(...o); ray.direction.set(...d).normalize(); let best = 1e9, r = null;
  for (const s of [].concat(parts)) { const p = s.g.attributes.position, n = s.g.attributes.normal; for (let i = 0; i < p.count; i += 3) { _a.fromBufferAttribute(p, i); _b.fromBufferAttribute(p, i + 1); _c.fromBufferAttribute(p, i + 2); if (!ray.intersectTriangle(_a, _b, _c, true, hp)) continue; const t = hp.distanceTo(ray.origin); if (t < best) { best = t; const bc = THREE.Triangle.getBarycoord(hp, _a, _b, _c, new V3()); const N = new V3().addScaledVector(_a.fromBufferAttribute(n, i), bc.x).addScaledVector(_b.fromBufferAttribute(n, i + 1), bc.y).addScaledVector(_c.fromBufferAttribute(n, i + 2), bc.z).normalize(); r = { p: hp.clone(), n: N }; } } }
  return r;
}
const Z = new V3(0, 0, 1);
/** put a +z-facing part onto a hit */
export function stick(p, h, lift = 0.006, spin = 0) { if (spin) p.rot(0, 0, spin); return p._m(new M4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, h.n))).at(h.p.x + h.n.x * lift, h.p.y + h.n.y * lift, h.p.z + h.n.z * lift); }

// ---------- building ----------
function extras(parts, g) {     // attributes geo.js does not know about, in the same vertex order
  const n = g.attributes.position.count, thk = new Float32Array(n), bn = new Float32Array(n * 3), pv = new Float32Array(n * 3), ax = new Float32Array(n * 3), mo = new Float32Array(n * 4), col = g.attributes.color, pos = g.attributes.position; let o = 0; const C = new THREE.Color();
  let hasBone = false, hasMot = false;
  for (const p of parts) { const c = p.g.attributes.position.count; for (let i = o; i < o + c; i++) {
    thk[i] = p.thk ?? 1; const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (p.paint) { C.set(p.paint(x, y, z)); col.setXYZ(i, C.r, C.g, C.b); }
    if (p.bone != null) { hasBone = true; if (Array.isArray(p.bone)) { bn[i * 3] = p.bone[0]; bn[i * 3 + 1] = p.bone[1]; bn[i * 3 + 2] = Math.min(1, Math.max(0, p.bone[2](x, y, z))); } else { bn[i * 3] = bn[i * 3 + 1] = p.bone; } }
    if (p.mot) { hasMot = true; const m = p.mot; pv.set([m.p.x, m.p.y, m.p.z], i * 3); ax.set([m.a.x, m.a.y, m.a.z], i * 3); mo.set([m.m, m.amp, m.freq, m.ph], i * 4); }
  } o += c; }
  g.setAttribute('thk', new THREE.BufferAttribute(thk, 1)); if (hasBone) g.setAttribute('bone', new THREE.BufferAttribute(bn, 3));
  if (hasMot) { g.setAttribute('aPiv', new THREE.BufferAttribute(pv, 3)); g.setAttribute('aAxis', new THREE.BufferAttribute(ax, 3)); g.setAttribute('aMot', new THREE.BufferAttribute(mo, 4)); }
  return g;
}
/** parts -> {solid, line} geometries, indexed. line only holds inked parts. */
export function build(parts) {
  parts = parts.flat(Infinity).filter(Boolean); const mkg = (ps) => mergeVertices(extras(ps, merge(ps)), 1e-4);
  const solid = mkg(parts), inked = parts.filter((p) => p.inked !== false); const line = inked.length ? mkg(inked) : null;
  if (line) { line.deleteAttribute('color'); line.deleteAttribute('glow'); }
  return { solid, line, tris: solid.index.count / 3 };
}

// ---------- shader patches on the shared toon material ----------
const must = (s, a, b) => { if (!s.includes(a)) console.warn('actors: toon shader changed, patch missed:', a); return s.replace(a, b); };
const MOTION = /* glsl */`
  attribute vec3 aPiv, aAxis; attribute vec4 aMot;   // aMot: mode, amp, freq, phase
  vec3 rotA(vec3 v, vec3 a, float t){ float c = cos(t), s = sin(t); return v * c + cross(a, v) * s + a * dot(a, v) * (1. - c); }`;
const MOVE = /* glsl */`
    { float md = aMot.x, ph = iFx.w * aMot.z + aMot.w, an = 0.;
      if (md > .5 && md < 3.5) { an = md < 1.5 ? ph : md < 2.5 ? sin(ph) * aMot.y : aMot.y * max(iAct.w, max(0., sin(ph)));
        p = rotA(p - aPiv, aAxis, an) + aPiv; n = rotA(n, aAxis, an); SN = rotA(SN, aAxis, an); }
      else if (md > 3.5 && md < 4.5) { vec3 d = p - aPiv; float h = length(d); p += (aAxis * sin(ph - h * 3.2) + cross(aAxis, vec3(0., .3, 1.)) * sin(ph * .7 - h * 2.6 + 1.7) * .6) * aMot.y * h; }
      else if (md > 4.5 && md < 5.5) { p = aPiv + (p - aPiv) * (1. + aMot.y * sin(ph)); } }`;
const THK = (s) => must(s, 'attribute vec3 smoothN; uniform float uThick;', 'attribute vec3 smoothN; attribute float thk; uniform float uThick;');
/** instanced enemy materials: vertex motions + coloured outline (iAct.rgb) */
export function herdMats(o = {}) {
  const pv = (m, line) => { let s = m.vertexShader; const mot = o.motion !== false;
    s = must(s, 'uniform float uTime;', `uniform float uTime; attribute vec4 iAct; ${mot ? MOTION : ''} ${line ? 'varying vec4 vAct;' : ''}`);
    if (line) s = THK(s);
    s = must(s, 'vec3 p = position, n = normal;', `vec3 p = position, n = normal; vec3 SN = ${line ? 'smoothN' : 'normal'}; ${line ? 'vAct = iAct;' : ''} ${mot ? MOVE : ''}`);
    if (line) { s = must(s, 'normalize(mat3(m) * smoothN)', 'normalize(mat3(m) * SN)'); s = must(s, 'uThick * clamp', 'uThick * thk * (1. + .7 * min(1., max(iAct.r, iAct.g))) * clamp'); m.fragmentShader = must(must(m.fragmentShader, 'void main(){', 'varying vec4 vAct; void main(){'), 'mix(uInk, uFog, f)', 'mix(uInk + vAct.rgb, uFog, f)'); }
    else if (mot) s = must(s, 'vGlow = glow;', 'vGlow = glow * (aMot.x > 5.5 ? .15 + 1.6 * step(.2, sin(iFx.w * aMot.z + aMot.w)) : 1.);');
    m.vertexShader = s; return m; };
  return { solid: pv(toon({ vertexColors: true, glow: true, fx: true, ...o.toon }), false), line: pv(ink({ fx: true, thick: o.thick }), true) };
}
/** boned (single skinned object) materials. uB: 3 vec4 rows per bone, uBC: rgb tint + a extra glow per bone */
export function rigMats(nb, uni) {
  const head = `uniform float uPull; uniform vec4 uB[${nb * 3}]; uniform vec4 uBC[${nb}]; attribute vec3 bone; mat4 bm(int i){ i *= 3; vec4 a = uB[i], b = uB[i+1], c = uB[i+2]; return mat4(a.x,b.x,c.x,0., a.y,b.y,c.y,0., a.z,b.z,c.z,0., a.w,b.w,c.w,1.); }`;
  const M = 'mat4 m = bone.z <= 0. ? bm(int(bone.x + .5)) : bone.z >= 1. ? bm(int(bone.y + .5)) : bm(int(bone.x + .5)) * (1. - bone.z) + bm(int(bone.y + .5)) * bone.z;';
  const pv = (m, line) => { let s = must(must(m.vertexShader, 'uniform float uTime;', 'uniform float uTime; ' + head), 'mat4 m = modelMatrix;', M);
    if (line) { s = must(THK(s), 'uThick * clamp', 'uThick * thk * min(1., length(m[0].xyz) * 2.5) * clamp'); } else { s = must(s, 'vCol = color;', 'vCol = color * uBC[int(bone.x + .5)].rgb;'); s = must(s, 'vGlow = glow;', 'vGlow = glow + uBC[int(bone.x + .5)].a;'); }
    s = must(s, 'gl_Position = projectionMatrix * viewMatrix * w;', 'vec4 vp = viewMatrix * w; gl_Position = projectionMatrix * vp; vec4 nr = projectionMatrix * (vp + vec4(0., 0., uPull, 0.)); gl_Position.z = nr.z / nr.w * gl_Position.w;');   // uPull: win depth fights by this many units
    m.vertexShader = s; Object.assign(m.uniforms, uni); return m; };
  return { solid: pv(toon({ vertexColors: true, glow: true }), false), line: pv(ink(), true), head, M };
}
