// CPU-built camera-facing strips: woolly lightning, handbag swooshes, golden trails. One draw call.
import * as THREE from 'three';
import { BEND_GLSL, GLSL_COMMON, premul } from './util.js';
import { makeRng } from '../../core/rng.js';

export const RB = { WOOL: 0, SWOOSH: 1, GOLD: 2, CORE: 3 };
const VERT = /* glsl */`
  attribute vec4 aCol, aHot; attribute vec3 aUv; ${BEND_GLSL} varying vec4 vC, vD; varying vec3 vU;
  void main(){ vC = aCol; vD = aHot; vU = aUv; vec4 v = viewMatrix * vec4(bend(position), 1.); gl_Position = projectionMatrix * v; }`;
const FRAG = /* glsl */`
  ${GLSL_COMMON} varying vec4 vC, vD; varying vec3 vU;         // u along (world units), v -1..1, z: 0..1 fraction along
  void main(){ int ty = int(vD.w + .5); float y = abs(vU.y); vec3 c = vC.rgb; float a = vC.a, add = 0.; float px = max(fwidth(vU.y), 1e-4);
    if (ty == 0) { float tw = fract(vU.x * 2.2 + vU.y * .55); float fz = .12 * h1(floor(vU.x * 14.) + step(0., vU.y) * 7.); float d = y - (.86 - fz); a *= clamp(.5 - d / px, 0., 1.); c = mix(vC.rgb, vD.rgb, step(.5, tw)); c = mix(c, vD.rgb * 1.35, step(y, .16)); c = mix(c, uInk, smoothstep(-.3, -.24, d)); }
    else if (ty == 1) { float d = 1. - y; float z = vU.z; a *= smoothstep(0., .25, d) * z * z; c = mix(vC.rgb, vD.rgb, z * smoothstep(.3, 1., d)); add = .5; }
    else if (ty == 2) { float z = vU.z; float w = z; float s = step(.6, fract(vU.x * .7 + y * .5 - uClock * 3.)); a *= smoothstep(1., .82, y) * smoothstep(0., .4, z); c = mix(vC.rgb, vD.rgb, max(s * .7, step(y, .3))); add = .35; }
    else { a *= smoothstep(1., .5, y); c = mix(vC.rgb, vD.rgb, smoothstep(.6, .1, y)); add = 1.; }
    a *= clearNan(ty == 2 ? .8 : .25); if (a < .004) discard; gl_FragColor = vec4(c * a, a * (1. - add)); }`;

export class Ribbons {
  constructor(scene, max = 9000) {
    this.max = max; this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.hot = new Float32Array(max * 4); this.uv = new Float32Array(max * 3); this.n = 0; this.cam = new THREE.Vector3();
    const g = (this.geo = new THREE.BufferGeometry()); this.at = [['position', this.pos, 3], ['aCol', this.col, 4], ['aHot', this.hot, 4], ['aUv', this.uv, 3]].map(([k, a, s]) => { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; });
    const idx = new Uint16Array((max / 2) * 6); for (let i = 0, o = 0; i + 3 < max; i += 2) { idx[o++] = i; idx[o++] = i + 1; idx[o++] = i + 2; idx[o++] = i + 1; idx[o++] = i + 3; idx[o++] = i + 2; } g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(g, premul({ vertexShader: VERT, fragmentShader: FRAG })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; this.mesh.matrixAutoUpdate = false; scene.add(this.mesh);
    this.tmp = new Float32Array(64 * 3);
  }
  begin(camera) { this.n = 0; this.cam.copy(camera.position); }
  _v(x, y, z, u, v, w, c, a, h, ty) { const i = this.n++; this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.col[i * 4] = c.r; this.col[i * 4 + 1] = c.g; this.col[i * 4 + 2] = c.b; this.col[i * 4 + 3] = a; this.hot[i * 4] = h.r; this.hot[i * 4 + 1] = h.g; this.hot[i * 4 + 2] = h.b; this.hot[i * 4 + 3] = ty; this.uv[i * 3] = u; this.uv[i * 3 + 1] = v; this.uv[i * 3 + 2] = w; }
  /** strip through m points in flat array p (xyz...). width tapers w0 (start) -> w1 (end) */
  strip(p, m, w0, w1, col, a, hot, ty) {
    if (m < 2 || this.n + m * 2 + 4 > this.max) return; const c = this.cam; let u = 0;
    for (let i = 0; i < m; i++) {
      const a0 = Math.max(0, i - 1) * 3, a1 = Math.min(m - 1, i + 1) * 3, o = i * 3; let tx = p[a1] - p[a0], ty_ = p[a1 + 1] - p[a0 + 1], tz = p[a1 + 2] - p[a0 + 2]; const ex = c.x - p[o], ey = c.y - p[o + 1], ez = c.z - p[o + 2];
      let sx = ty_ * ez - tz * ey, sy = tz * ex - tx * ez, sz = tx * ey - ty_ * ex; const l = Math.hypot(sx, sy, sz) || 1, z = i / (m - 1), w = (w0 + (w1 - w0) * z) / l; sx *= w; sy *= w; sz *= w;
      if (i) u += Math.hypot(p[o] - p[o - 3], p[o + 1] - p[o - 2], p[o + 2] - p[o - 1]);
      const rep = i === 0 || i === m - 1 ? 2 : 1;                                                       // doubled ends make the joins degenerate
      if (i === 0) { this._v(p[o] - sx, p[o + 1] - sy, p[o + 2] - sz, u, -1, z, col, a, hot, ty); this._v(p[o] - sx, p[o + 1] - sy, p[o + 2] - sz, u, -1, z, col, a, hot, ty); }
      this._v(p[o] - sx, p[o + 1] - sy, p[o + 2] - sz, u, -1, z, col, a, hot, ty); this._v(p[o] + sx, p[o + 1] + sy, p[o + 2] + sz, u, 1, z, col, a, hot, ty);
      if (rep === 2 && i) { this._v(p[o] + sx, p[o + 1] + sy, p[o + 2] + sz, u, 1, z, col, a, hot, ty); this._v(p[o] + sx, p[o + 1] + sy, p[o + 2] + sz, u, 1, z, col, a, hot, ty); }
    }
  }
  /** jagged woolly bolt from a to b. r: rng fn, amp: sideways chaos */
  bolt(r, ax, ay, az, bx, by, bz, amp, w, col, a, hot, ty = RB.WOOL) {
    const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(3, Math.min(14, Math.round(L * 0.7) + 2)), t = this.tmp; const dx = (bx - ax) / (L || 1), dz = (bz - az) / (L || 1);
    for (let i = 0; i <= n; i++) { const k = i / n, e = Math.sin(k * Math.PI), s = (r() - 0.5) * 2 * amp * (i && i < n ? 1 : 0), h = (r() - 0.35) * amp * (i && i < n ? 1 : 0); t[i * 3] = ax + (bx - ax) * k - dz * s; t[i * 3 + 1] = ay + (by - ay) * k + h + e * L * 0.05; t[i * 3 + 2] = az + (bz - az) * k + dx * s; }
    this.strip(t, n + 1, w, w * 0.8, col, a, hot, ty);
  }
  end() { this.geo.setDrawRange(0, Math.max(0, (this.n / 2 - 1) * 6)); this.mesh.visible = this.n > 2; if (this.n) for (const b of this.at) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * b.itemSize); b.needsUpdate = true; } }
}

/** position history for one trailing thing */
export class Trail { constructor(n = 14) { this.m = n; this.p = new Float32Array(n * 3); this.n = 0; this.acc = 0; }
  clear() { this.n = 0; }
  push(x, y, z, minD = 0.35) { const p = this.p; if (this.n > 1) { const o = (this.n - 2) * 3; if (Math.hypot(x - p[o], y - p[o + 1], z - p[o + 2]) < minD) { const q = (this.n - 1) * 3; p[q] = x; p[q + 1] = y; p[q + 2] = z; return; } } if (this.n === this.m) { p.copyWithin(0, 3); this.n--; } const o = this.n++ * 3; p[o] = x; p[o + 1] = y; p[o + 2] = z; }
}
export { makeRng };
