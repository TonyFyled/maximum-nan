// World-building toolkit: tiling noise, GPU-baked maps, ground/sky shader preludes, static geometry packer, squashable instances, text decals.
import * as THREE from 'three';
import { U, BEND_GLSL, toon, ink } from '../materials.js';
import { makeRng, TAU, clamp } from '../../core/rng.js';

export const col = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);

// ---------- colour script ----------
const LC = ['sun', 'sky', 'ground', 'rim', 'fog', 'ink'], LN = ['rimAmt', 'fogNear', 'fogFar', 'bend'], LU = { sun: 'uSunCol', sky: 'uSky', ground: 'uGround', rim: 'uRim', fog: 'uFog', ink: 'uInk', rimAmt: 'uRimAmt', fogNear: 'uFogNear', fogFar: 'uFogFar', bend: 'uBend' };
export function mkLook(l) { const o = { sunDir: new THREE.Vector3(...l.sunDir).normalize() }; for (const k of LC) o[k] = new THREE.Color(l[k] ?? 0x140a1e); for (const k of LN) o[k] = l[k]; return o; }
export function mixLook(o, a, b, k) { o.sunDir.copy(a.sunDir).lerp(b.sunDir, k).normalize(); for (const c of LC) o[c].copy(a[c]).lerp(b[c], k); for (const n of LN) o[n] = a[n] + (b[n] - a[n]) * k; return o; }
export function useLook(l) { U.uSun.value.copy(l.sunDir); for (const c of LC) U[LU[c]].value.copy(l[c]); for (const n of LN) U[LU[n]].value = l[n]; }

// ---------- one shared tiling noise texture: R smooth fbm, G fine fbm, B voronoi F1, A voronoi F2-F1 (crisp cell walls when thresholded) ----------
let _noise = null;
export function noiseTex() {
  if (_noise) return _noise; const S = 256, r = makeRng(4242);
  const perlin = (n) => { const gx = new Float32Array(n * n), gy = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { const a = r() * TAU; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    const f = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    return (u, v) => { u *= n; v *= n; const x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y, X = x % n, Y = y % n, X1 = (X + 1) % n, Y1 = (Y + 1) % n, sx = f(fx), sy = f(fy); const d = (i, j, a, b) => gx[j * n + i] * a + gy[j * n + i] * b; const p = d(X, Y, fx, fy), q = d(X1, Y, fx - 1, fy), s = d(X, Y1, fx, fy - 1), t = d(X1, Y1, fx - 1, fy - 1); return (p + (q - p) * sx) * (1 - sy) + (s + (t - s) * sx) * sy; }; };
  const oR = [4, 8, 16, 32, 64].map(perlin), oG = [24, 48, 96].map(perlin), C = 16, cx = new Float32Array(C * C), cy = new Float32Array(C * C); for (let i = 0; i < C * C; i++) { cx[i] = 0.12 + r() * 0.76; cy[i] = 0.12 + r() * 0.76; }
  const f = [new Float32Array(S * S), new Float32Array(S * S), new Float32Array(S * S), new Float32Array(S * S)];
  for (let j = 0, k = 0; j < S; j++) for (let i = 0; i < S; i++, k++) {
    const u = i / S, v = j / S; let a = 1, s = 0; for (const o of oR) { s += a * o(u, v); a *= 0.5; } f[0][k] = s; a = 1; s = 0; for (const o of oG) { s += a * o(u, v); a *= 0.55; } f[1][k] = s;
    const px = u * C, py = v * C, X = Math.floor(px), Y = Math.floor(py); let d1 = 9, d2 = 9; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const q = ((Y + y + C) % C) * C + ((X + x + C) % C), d = Math.hypot(X + x + cx[q] - px, Y + y + cy[q] - py); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    f[2][k] = d1; f[3][k] = d2 - d1;
  }
  const out = new Uint8Array(S * S * 4); f.forEach((F, c) => { let lo = 9, hi = -9; for (const v of F) { lo = Math.min(lo, v); hi = Math.max(hi, v); } if (c >= 2) lo = 0; if (c === 3) hi = 1; for (let i = 0; i < F.length; i++) out[i * 4 + c] = Math.round(clamp((F[i] - lo) / (hi - lo), 0, 1) * 255); });
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return (_noise = t);
}

// ---------- GLSL ----------
export const COMMON = /* glsl */`
  uniform vec3 uSun, uSunCol, uSky, uGround, uRim, uFog, uInk; uniform float uTime, uFogNear, uFogFar; uniform sampler2D tN;
  #define TAU 6.2831853
  float PX;                                                            // size of one pixel in pattern units; set by main()
  float sat(float x){ return clamp(x, 0., 1.); }
  float h11(float n){ return fract(sin(n * 127.1) * 43758.5453); }
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
  float fill(float d){ return sat(.5 - d / PX); }                      // antialiased inside of a signed distance
  float line(float d, float w){ return fill(abs(d) - w) * min(1., 2. * w / PX); }
  mat2 rot(float a){ float s = sin(a), c = cos(a); return mat2(c, s, -s, c); }
  vec4 N(vec2 p){ return texture2D(tN, p); }
  float box2(vec2 p, vec2 b){ vec2 d = abs(p) - b; return max(d.x, d.y); }
  float ss(float a, float b, float x){ return smoothstep(a, b, x); }
  float toonBand(float ndl){ return smoothstep(-.03, .03, ndl) * .62 + smoothstep(.52, .58, ndl) * .38; }
  vec3 lit(vec3 base, vec3 n, float sh){ return base * (mix(uGround, uSky, n.y * .5 + .5) * .75 + uSunCol * toonBand(dot(n, uSun)) * sh); }`;

const uni = (o) => { const u = { ...U, tN: { value: noiseTex() } }; for (const k in o) u[k] = o[k] && o[k].isShared ? o[k] : { value: o[k] }; return u; };
export const shared = (value) => ({ value, isShared: true });          // uniform object reused by several materials

/** Ground: polar disc to the horizon. `frag` defines `vec3 ground(vec2 p)` (p = local xz) returning linear HDR; may set GA (alpha -> discard) */
export function groundMesh(frag, uniforms, { R = 260, segs = 128, step = 3, inner = 72, y = -0.04, height = null } = {}) {
  const rs = [0]; let r = 0, d = step; while (r < R) { if (r >= inner) d *= 1.16; r = Math.min(R, r + d); rs.push(r); }
  const P = [], I = []; for (const q of rs) for (let i = 0; i <= segs; i++) { const a = (i / segs) * TAU, x = Math.sin(a) * q, z = Math.cos(a) * q; P.push(x, y + (height ? height(x, z, q) : 0), z); }
  for (let j = 0; j < rs.length - 1; j++) for (let i = 0; i < segs; i++) { const a = j * (segs + 1) + i, b = a + segs + 1; if (j) I.push(a, b, a + 1); I.push(a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({ uniforms: uni({ uClip: 1e5, uEdge: new THREE.Color(0, 0, 0), ...uniforms }), side: THREE.DoubleSide,
    vertexShader: `${BEND_GLSL} varying vec3 vW, vN; varying vec2 vP; varying float vY; void main(){ vP = position.xz; vY = position.y; vN = normal; vec4 w = modelMatrix * vec4(position, 1.); w.xyz = bend(w.xyz); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${COMMON} uniform float uClip; uniform vec3 uEdge; varying vec3 vW, vN; varying vec2 vP; varying float vY; float GA = 1., FOGK = 1.; vec3 VD;
      ${frag}
      void main(){ vec3 V = vW - cameraPosition; float dist = length(V); VD = V / dist; PX = max(length(dFdx(vP)), length(dFdy(vP))) * .8 + 1e-5;
        float ce = 0.; if (uClip < 9e4) { ce = length(vP) * (1. + .10 * (N(vP * .006).r - .5)); if (ce > uClip) discard; }
        vec3 c = ground(vP); if (GA < .5) discard;
        c = mix(c, uFog, ss(uFogNear, uFogFar, dist) * FOGK);
        if (ce > 0.) { float k = ss(uClip * .90, uClip, ce); c = mix(c, uEdge, k * k); }
        gl_FragColor = vec4(c, 1.); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 900; return mesh;
}

/** Sky dome, drawn last among opaques at the far plane so hidden pixels are free. `frag` defines `vec3 sky(vec3 D, float h, float az)`:
 *  h = elevation above the *apparent* (bent-world) horizon, az = 0 toward -Z, + to the right. EL = true elevation. */
export function skyMesh(frag, uniforms) {
  const m = new THREE.ShaderMaterial({ uniforms: uni({ uWipe: 0, uEdge: new THREE.Color(1, 1, 1), ...uniforms }), side: THREE.BackSide, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 100., 1.); gl_Position = p.xyww; }`,
    fragmentShader: `${COMMON} ${BEND_GLSL} uniform float uWipe; uniform vec3 uEdge; varying vec3 vD; float EL;
      ${frag}
      void main(){ vec3 D = normalize(vD); float hl = max(length(D.xz), 1e-4); vec2 u = D.xz / hl, q = cameraPosition.xz - uFocus.xz; EL = atan(D.y, hl); PX = max(length(dFdx(D)), length(dFdy(D))) + 1e-6;
        float mh = -2. * uBend * dot(q, u) - 2. * sqrt(uBend * max(cameraPosition.y + uBend * dot(q, q), 0.)); float h = EL - atan(mh);
        vec3 c = sky(D, h, atan(D.x, -D.z)); float al = 1.;
        if (uWipe > 0.) { float e = mix(1.75, -.75, uWipe), k = EL + (N(D.xz * .4 + uTime * .03).r - .5) * .35; al = ss(e + .06, e - .06, k); c += uEdge * exp(-abs(k - e) * 9.) * 1.4; al = max(al, exp(-abs(k - e) * 12.) * .85); }
        gl_FragColor = vec4(c, al); }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m); mesh.frustumCulled = false; mesh.renderOrder = 1000; return mesh;
}
/** Free-form world shader (bent, with vP local pos, vUv, fog available as FOGF). opts: {vert: 'body that may modify p', vdecl, additive} */
export function fxMat(frag, uniforms, { vdecl = '', vert = '', additive = true, side = THREE.DoubleSide, transparent = true, depthWrite = false, bent = true, head = '' } = {}) {
  return new THREE.ShaderMaterial({ uniforms: uni(uniforms), side, transparent, depthWrite, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `${BEND_GLSL} uniform float uTime; varying vec3 vW, vL, vN; varying vec2 vUv; ${vdecl} ${head} void main(){ vec3 p = position; vUv = uv; vN = normal; vec4 cc = vec4(0.); ${vert} vL = p;
      #ifdef USE_INSTANCING
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.); vN = mat3(instanceMatrix) * vN;
      #else
        vec4 w = modelMatrix * vec4(p, 1.);
      #endif
      ${bent ? 'w.xyz = bend(w.xyz);' : ''} vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${COMMON} varying vec3 vW, vL, vN; varying vec2 vUv; ${vdecl.replace(/attribute[^;]*;/g, '')} ${frag}` });
}

// ---------- baking ----------
const _bs = new THREE.Scene(), _bc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), _bq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); _bs.add(_bq);
function withTarget(renderer, rt, fn) { const o = renderer.getRenderTarget(), ac = renderer.autoClear, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setRenderTarget(rt); renderer.autoClear = false; fn(); renderer.setRenderTarget(o); renderer.autoClear = ac; renderer.setClearColor(cc, ca); }
/** Run a (heavy, one-off) fragment shader into a texture. `frag` defines `vec4 bake(vec2 uv)`. */
export function bakeMap(renderer, frag, size, uniforms = {}, { type = THREE.HalfFloatType, wrap = THREE.ClampToEdgeWrapping } = {}) {
  const rt = new THREE.WebGLRenderTarget(size, size, { type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, wrapS: wrap, wrapT: wrap, anisotropy: 4 });
  const m = new THREE.ShaderMaterial({ uniforms: uni(uniforms), depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `${COMMON} varying vec2 v; ${frag} void main(){ PX = 1. / ${size}.; gl_FragColor = bake(v); }` });
  _bq.material = m; withTarget(renderer, rt, () => renderer.render(_bs, _bc)); m.dispose(); return rt;
}
/** Top-down static shadow map of meshes: R = sun shadow (1 lit, 0 dark), G = soft contact occlusion. Covers +-size around the origin. */
export function bakeShadow(renderer, meshes, dir, size, res = 1024, soft = 1.4) {
  const mk = () => new THREE.WebGLRenderTarget(res, res, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, samples: 4 });
  const raw = mk(), d = new THREE.Vector3(...dir); const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true,
    uniforms: { k: { value: new THREE.Vector3(d.x / d.y, d.z / d.y, size) }, on: { value: new THREE.Vector4(0, 1, 1, 1) } }, vertexShader: `uniform vec3 k; void main(){ vec4 w = vec4(position, 1.);
      #ifdef USE_INSTANCING
        w = instanceMatrix * w;
      #endif
      w = modelMatrix * w; vec2 q = w.xz - max(w.y, 0.) * k.xy; gl_Position = vec4(q / k.z, 0., 1.); }`, fragmentShader: 'uniform vec4 on; void main(){ gl_FragColor = on; }' });
  const sc = new THREE.Scene(); for (const m of meshes) { const c = m.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, mat, m.count) : new THREE.Mesh(m.geometry, mat); if (m.isInstancedMesh) c.instanceMatrix = m.instanceMatrix; c.frustumCulled = false; sc.add(c); }
  withTarget(renderer, raw, () => { renderer.setClearColor(0xffffff, 1); renderer.clear(true, false, false); renderer.render(sc, _bc); mat.uniforms.on.value.set(1, 0, 1, 1); mat.uniforms.k.value.x = mat.uniforms.k.value.y = 0; mat.uniformsNeedUpdate = true; renderer.render(sc, _bc); });
  const out = bakeMap(renderer, `uniform sampler2D t; vec4 bake(vec2 u){ vec2 e = vec2(1. / ${res}.); float r = 0., g = 0.; for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { vec2 o = vec2(i, j); r += texture2D(t, u + o * e * ${soft.toFixed(2)} * .33).r; g += texture2D(t, u + o * e * ${(soft * 1.6).toFixed(2)}).g; } return vec4(r / 49., g / 49., 0., 1.); }`, res, { t: raw.texture }, { type: THREE.UnsignedByteType });
  raw.dispose(); mat.dispose(); return out;
}
export function readMap(renderer, rt) { const n = rt.width, b = rt.texture.type === THREE.HalfFloatType ? new Uint16Array(n * n * 4) : new Uint8Array(n * n * 4); renderer.readRenderTargetPixels(rt, 0, 0, n, n, b); const h = THREE.DataUtils.fromHalfFloat, f = rt.texture.type === THREE.HalfFloatType ? (i) => h(b[i]) : (i) => b[i] / 255; return (u, v, c = 0) => f((clamp(Math.floor(v * n), 0, n - 1) * n + clamp(Math.floor(u * n), 0, n - 1)) * 4 + c); }

// ---------- static geometry packer ----------
export const K1 = '#ff00ff', K2 = '#00ffff', K3 = '#00ff00', K4 = '#0000ff';  // key colours in kit models, swapped per placement
const KEYS = [K1, K2, K3, K4].map((k) => new THREE.Color(k)), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n3 = new THREE.Matrix3(), _c = new THREE.Color();
/** items: [{g, x,y,z, rx,ry,rz, s | sx,sy,sz, k:[c1,c2,c3,c4] (key colour swaps), tint, mot:[bobAmp, speed, spin, sway], piv:[x,y,z] local}] -> one BufferGeometry */
export function pack(items) {
  let n = 0; for (const i of items) n += i.g.attributes.position.count; const any = items.some((i) => i.mot);
  const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n * 3), G = new Float32Array(n), V = any ? new Float32Array(n * 3) : null, M = any ? new Float32Array(n * 4) : null; let o = 0;
  for (const it of items) {
    const a = it.g.attributes, c = a.position.count, s = it.s ?? 1; _m.compose(_p.set(it.x || 0, it.y || 0, it.z || 0), _q.setFromEuler(_e.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ')), _s.set(it.sx ?? s, it.sy ?? s, it.sz ?? s)); _n3.getNormalMatrix(_m); const e = _m.elements, q = _n3.elements;
    const kc = it.k && it.k.map((k) => (k ? new THREE.Color(k) : null)), tint = it.tint && new THREE.Color(it.tint), ap = a.position.array, an = a.normal.array, as = a.smoothN.array, ac = a.color.array, ag = a.glow.array;
    if (it.mot) _p.set(...(it.piv || [0, 0, 0])).applyMatrix4(_m);
    for (let i = 0; i < c; i++) { const j = i * 3, k = (o + i) * 3, x = ap[j], y = ap[j + 1], z = ap[j + 2]; P[k] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      for (const [src, dst] of [[an, Nn], [as, S]]) { const nx = src[j], ny = src[j + 1], nz = src[j + 2], X = q[0] * nx + q[3] * ny + q[6] * nz, Y = q[1] * nx + q[4] * ny + q[7] * nz, Z = q[2] * nx + q[5] * ny + q[8] * nz, l = Math.hypot(X, Y, Z) || 1; dst[k] = X / l; dst[k + 1] = Y / l; dst[k + 2] = Z / l; }
      _c.setRGB(ac[j], ac[j + 1], ac[j + 2]); if (kc) for (let t = 0; t < kc.length; t++) if (kc[t] && Math.abs(_c.r - KEYS[t].r) + Math.abs(_c.g - KEYS[t].g) + Math.abs(_c.b - KEYS[t].b) < 0.02) { _c.copy(kc[t]); break; } if (tint) _c.multiply(tint);
      C[k] = _c.r; C[k + 1] = _c.g; C[k + 2] = _c.b; G[o + i] = ag[i]; if (any && it.mot) { V[k] = _p.x; V[k + 1] = _p.y; V[k + 2] = _p.z; M.set(it.mot, (o + i) * 4); } }
    o += c;
  }
  const g = new THREE.BufferGeometry(); const A = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(a, s)); A('position', P, 3); A('normal', Nn, 3); A('color', C, 3); A('smoothN', S, 3); A('glow', G, 1); if (any) { A('aPiv', V, 3); A('aMot', M, 4); } return g;
}
/** Text-replace patches on a toon()/ink() material */
export function patch(m, { vert = [], frag = [], uniforms = {} }) { for (const [a, b] of vert) { if (!m.vertexShader.includes(a)) throw new Error('patch vert: ' + a); m.vertexShader = m.vertexShader.replace(a, b); } for (const [a, b] of frag) { if (m.defines.OUTLINE) break; if (!m.fragmentShader.includes(a)) throw new Error('patch frag: ' + a); m.fragmentShader = m.fragmentShader.replace(a, b); } for (const k in uniforms) m.uniforms[k] = uniforms[k]?.isShared ? uniforms[k] : { value: uniforms[k] }; return m; }
const MOT = [[`varying vec3 vN, vCol, vW;`, `varying vec3 vN, vCol, vW; attribute vec3 aPiv; attribute vec4 aMot;
  mat3 motR(){ float ph = dot(aPiv, vec3(1.7, 2.3, 3.1)), a = aMot.z * uTime, w = aMot.w * sin(uTime * aMot.y + ph), v = aMot.w * .6 * cos(uTime * aMot.y * .77 + ph * 1.3); float s = sin(a), c = cos(a), s1 = sin(w), c1 = cos(w), s2 = sin(v), c2 = cos(v); return mat3(c1, s1, 0., -s1, c1, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., c2, s2, 0., -s2, c2) * mat3(c, 0., -s, 0., 1., 0., s, 0., c); }`],
  [`vec3 p = position, n = normal;`, `mat3 mR = motR(); vec3 p = aPiv + mR * (position - aPiv) + vec3(0., aMot.x * sin(uTime * aMot.y * .8 + dot(aPiv, vec3(.7, .3, 1.1))), 0.), n = mR * normal;`]];
/** Add a packed geometry as toon + ink meshes. opts: {outline, thick, flat (no bend, for things in the sky), fog:[near,far], glowMul, frag/vert patches} */
export function addProps(root, geo, { outline = true, thick = 0.06, sky = false, fog = null, glowMul = 1, vert = [], frag = [], uniforms = {}, side } = {}) {
  const mot = !!geo.attributes.aMot, out = []; const fix = (m) => { patch(m, { vert: [...(mot ? MOT : []), ...(sky ? [['w.xyz = bend(w.xyz);', '']] : []), ...vert.filter((v) => !m.defines.OUTLINE || v[2])], frag, uniforms }); if (mot && m.defines.OUTLINE) m.vertexShader = m.vertexShader.replace('mat3(m) * smoothN', 'mat3(m) * (mR * smoothN)'); if (fog) { m.uniforms.uFogNear = { value: fog[0] }; m.uniforms.uFogFar = { value: fog[1] }; } return m; };
  const a = new THREE.Mesh(geo, fix(toon({ vertexColors: true, glow: true, glowMul, side }))); a.frustumCulled = false; root.add(a); out.push(a); if (outline) { const b = new THREE.Mesh(geo, fix(ink({ thick }))); b.frustumCulled = false; root.add(b); out.push(b); } return out;
}

/** Use the welded normals for shading too (round, not faceted) */
export const smooth = (g) => { g.attributes.normal.array.set(g.attributes.smoothN.array); return g; };

// ---------- instanced props that get flattened when Nan (or a boss) drives over them ----------
const _f = new THREE.Matrix4();
export class Field {
  /** items [{x,y,z,ry,sx,sy,sz,c}]; whiteTint: instance colour only tints near-white vertices */
  constructor(root, geo, items, { outline = false, thick = 0.05, mat = null, flat = 0.12, spread = 1.25, reach = 1.5, whiteTint = false, squash = true, glowMul = 1, regrow = 0 } = {}) {
    this.items = items; this.regrow = regrow; this.angle = 0; this.down = []; this.flat = flat; this.spread = spread; this.reach = reach; this.on = squash; this.st = new Float32Array(items.length); this.live = []; this.grid = new Map(); const n = items.length;
    const m = mat || toon({ vertexColors: true, glow: true, glowMul }); if (whiteTint) patch(m, { vert: [['vCol *= instanceColor;', 'if (min(vCol.r, min(vCol.g, vCol.b)) > .8) vCol *= instanceColor;']] });
    this.mesh = new THREE.InstancedMesh(geo, m, n); this.mesh.frustumCulled = false; if (items.some((i) => i.c)) { this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); items.forEach((it, i) => it.c && this.mesh.setColorAt(i, _c.set(it.c))); }
    items.forEach((it, i) => { this.write(i, 0); const k = this.key(it.x, it.z); let l = this.grid.get(k); if (!l) this.grid.set(k, (l = [])); l.push(i); }); root.add(this.mesh);
    if (outline) { this.line = new THREE.InstancedMesh(geo, ink({ thick }), n); this.line.instanceMatrix = this.mesh.instanceMatrix; this.line.frustumCulled = false; root.add(this.line); }
  }
  key(x, z) { return (Math.floor(x / 4) + 512) * 1024 + Math.floor(z / 4) + 512; }
  write(i, k) { const t = this.items[i], s = t.s ?? 1, sx = t.sx ?? s, sy = t.sy ?? s, sz = t.sz ?? s, w = 1 + (this.spread - 1) * k; _f.compose(_p.set(t.x, t.y || 0, t.z), _q.setFromEuler(_e.set(0, (t.ry || 0) + k * 0.25, 0)), _s.set(sx * w, sy * (1 - (1 - this.flat) * k), sz * w)); this.mesh.setMatrixAt(i, _f); }
  hit(x, z, r, instant) { if (!this.on) return; if (this.angle) { const c = Math.cos(-this.angle), s = Math.sin(-this.angle), X = x * c + z * s; z = z * c - x * s; x = X; } const q = Math.ceil(r / 4); for (let a = -q; a <= q; a++) for (let b = -q; b <= q; b++) { const l = this.grid.get(this.key(x + a * 4, z + b * 4)); if (l) for (const i of l) { const t = this.items[i]; if (this.st[i] === 0 && Math.hypot(t.x - x, t.z - z) < r) { if (instant) { this.st[i] = 1; this.write(i, 1); this.mesh.instanceMatrix.needsUpdate = true; } else { this.st[i] = 1e-4; this.live.push(i); } } } } }
  update(G, dt) {
    if (!this.on) return; const p = G.player; if (G.mode !== 'title' && G.mode !== 'intro') { this.hit(p.x, p.z, this.reach); const b = G.boss; if (b && b.y < 2) this.hit(b.x, b.z, b.r * 0.8); }
    if (this.live.length) { for (let j = this.live.length - 1; j >= 0; j--) { const i = this.live[j], t = (this.st[i] = Math.min(1, this.st[i] + dt * 3.4)), k = t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * 11); this.write(i, k); if (t >= 1) { if (this.regrow) this.down.push([i, this.regrow]); this.live[j] = this.live[this.live.length - 1]; this.live.pop(); } } this.mesh.instanceMatrix.needsUpdate = true; }
    if (this.down.length) { for (let j = this.down.length - 1; j >= 0; j--) { const d = this.down[j]; if ((d[1] -= dt) < 1) { const k = Math.max(0, d[1]); this.write(d[0], k * k); this.mesh.instanceMatrix.needsUpdate = true; if (d[1] <= 0) { this.st[d[0]] = 0; this.down.splice(j, 1); } } } }
  }
  reset() { this.live.length = this.down.length = 0; for (let i = 0; i < this.st.length; i++) if (this.st[i]) { this.st[i] = 0; this.write(i, 0); } this.mesh.instanceMatrix.needsUpdate = true; }
}

// ---------- painted text decals (atlas canvas) ----------
export function paintTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; const go = () => { x.clearRect(0, 0, w, h); draw(x); t.needsUpdate = true; }; go(); const f = '40px "Luckiest Guy"'; try { if (document.fonts && !document.fonts.check(f)) document.fonts.load(f).then(go); } catch { /* fallback font */ } return t; }
/** quads: [{x,y,z,ry,w,h,u:[x0,y0,x1,y1] px in atlas, up:bool}] lying on the ground (or upright if up) */
export function decals(quads, W, H, sub = 6) {
  const P = [], T = [], I = []; for (const q of quads) { const b = P.length / 3, c = Math.cos(q.ry || 0), s = Math.sin(q.ry || 0); for (let j = 0; j <= sub; j++) for (let i = 0; i <= sub; i++) { const u = i / sub, v = j / sub, x = (u - 0.5) * q.w, z = (v - 0.5) * q.h; P.push(q.x + x * c + (q.up ? 0 : z * s), (q.y ?? 0.012) + (q.up ? -z : 0), q.z - x * s + (q.up ? 0 : z * c)); T.push((q.u[0] + (q.u[2] - q.u[0]) * u) / W, 1 - (q.u[1] + (q.u[3] - q.u[1]) * v) / H); }
    for (let j = 0; j < sub; j++) for (let i = 0; i < sub; i++) { const a = b + j * (sub + 1) + i, d = a + sub + 1; I.push(a, d, a + 1, a + 1, d, d + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setIndex(I); return g;
}
/** Arena edge: a ribbon at G.arenaR. frag: `vec4 edge(float a, float y, float len)` a = angle 0..TAU, y = 0..1 up, len = arc length in units */
export function edgeRing(frag, uniforms, height = 2, additive = true) {
  const seg = 180, P = [], T = [], I = []; for (let i = 0; i <= seg; i++) for (let j = 0; j <= 1; j++) { const a = (i / seg) * TAU; P.push(Math.sin(a), j * height, Math.cos(a)); T.push(i / seg, j); } for (let i = 0; i < seg; i++) { const a = i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setIndex(I);
  const uR = shared(60), m = new THREE.Mesh(g, fxMat(`${frag} void main(){ float a = vUv.x * TAU; PX = fwidth(vUv.x) * TAU * uR + 1e-5; vec4 c = edge(a, vUv.y, a * uR); if (c.a < .004) discard; gl_FragColor = c; }`, { ...uniforms, uR }, { vdecl: 'uniform float uR;', vert: 'p.xz *= uR;', additive })); m.frustumCulled = false; m.uR = uR; return m;
}
