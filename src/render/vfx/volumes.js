// Two instanced volume families: WALLS (open cylinders: dust walls, light pillars, auras, vortices, tea tsunamis) and TUBES (bezier tubes: every beam and the torrent).
import * as THREE from 'three';
import { BEND_GLSL, GLSL_COMMON, premul, Inst, BASE } from './util.js';

export const WL = { DUST: 0, PILLAR: 1, TEA: 2, STEAM: 3, AURA: 4, VORTEX: 5 };
const WV = /* glsl */`
  attribute vec4 i0, i1, i2, i3;     // x,y,z,type | radius,height,flare,k | col,alpha | col2,seed
  ${BEND_GLSL}
  flat varying vec4 vC, vD; varying vec3 vP; flat varying float vT, vR, vH; varying float vF;
  void main(){
    float v = position.y, a = position.x * 6.2831853; float R = i1.x * (1. + i1.z * v * v); vec3 b = bend(vec3(i0.x + sin(a) * R, i0.y, i0.z + cos(a) * R)); b.y += v * i1.y;
    vP = vec3(position.x, v, i1.w); vC = i2; vD = i3; vT = i0.w; vR = i1.x; vH = i1.y; vec3 n = vec3(sin(a), 0., cos(a)); vec3 e = cameraPosition - b; e.y = 0.; vF = dot(n, normalize(e));
    gl_Position = projectionMatrix * viewMatrix * vec4(b, 1.);
  }`;
const WF = /* glsl */`
  ${GLSL_COMMON}
  flat varying vec4 vC, vD; varying vec3 vP; flat varying float vT, vR, vH; varying float vF;
  float teeth(float u, float n, float s){ float q = u * n; float f = abs(fract(q) - .5) * 2.; return mix(1., .35, f) * (.55 + .45 * h1(mod(floor(q), n) + s)); }
  void main(){
    int ty = int(vT + .5); float u = vP.x, v = vP.y, k = vP.z, seed = vD.w; vec3 c = vC.rgb; float a = 0., add = 0.; float circ = vR * TAU; float px = max(fwidth(v), 1e-4);
    if (ty == 0) {                                      // jagged comic dust/energy wall
      float n = floor(clamp(circ * .55, 9., 46.)); float e = teeth(u, n, seed + floor(uClock * 11.) * .0) * (1. - k * k) ; e = max(e, teeth(u + .37, floor(n * .6), seed + 9.) * (1. - k * k) * .75); float d = v - e; a = clamp(.5 - d / px, 0., 1.);
      float q = v / max(e, .01); c = mix(vD.rgb, vC.rgb, step(.3, q)); c = mix(c, vC.rgb * .5, step(.72 - dots(8.) * .35, q)); c = mix(c, uInk, smoothstep(-.07, -.05, d)); a *= 1. - smoothstep(.7, 1., k); }
    else if (ty == 1) {                                 // pillar of light: hot in the middle, streaks falling
      float f = abs(vF); float st = n2(vec2(u * 26., v * vH * .12 + uClock * 9.)); float ed = smoothstep(.0, .55, f); float core = smoothstep(.74, .98, f + st * .3 - .16); a = ed * (.5 + .5 * st) * (1. - smoothstep(.55, 1., k)); a *= 1. - smoothstep(.5, 1., v) * .7; c = mix(vC.rgb * mix(.8, 1.15, step(.55, st)), min(vD.rgb, vec3(1.9)), core); if (vF < 0.) discard; add = .25; }
    else if (ty == 2) {                                 // tsunami of tea with a foam crest
      float w = n1p(u * floor(circ * .35) + 0., floor(circ * .35)); float e = (.62 + .38 * sin(u * TAU * floor(circ * .12) + uClock * 4.) * w) * (1. - k * k); float d = v - e; a = clamp(.5 - d / px, 0., 1.); float s = sin(u * circ * 1.1 + v * 5. - uClock * 7. + 2. * w);
      c = mix(vC.rgb * .55, vC.rgb, step(-.2, s)); c = mix(c, vD.rgb, step(.72, s)); c = mix(c, vec3(2., 1.75, 1.3), step(e * .76 + s * .03, v)); c = mix(c, uInk, smoothstep(-.09, -.07, d)); a *= 1. - smoothstep(.75, 1., k); }
    else if (ty == 3) {                                 // steam bank
      float n = floor(circ * .16) + 3.; float q = fract(u * n) - .5; float b1 = .62 + .25 * h1(mod(floor(u * n), n) + seed); float e = b1 * sqrt(max(0., 1. - q * q * 3.4)); float q2 = fract(u * n + .5) - .5; e = max(e, (.5 + .25 * h1(mod(floor(u * n + .5), n) + seed + 5.)) * sqrt(max(0., 1. - q2 * q2 * 3.4)));
      e *= sin(min(k * 1.5 + .12, 1.) * 1.5708); float d = v - e; a = clamp(.5 - d / px, 0., 1.); c = mix(vC.rgb, vD.rgb, step(e - .22 - dots(9.) * .16, v)); c = mix(c, uInk, smoothstep(-.05, -.035, d)); a *= .92 * (1. - smoothstep(.55, 1., k)); }
    else if (ty == 4) {                                 // aura licks behind the hero (front half dropped)
      if (vF > -.05) discard; float t = uClock; float n = 9.; float l = teeth(u + .02 * sin(v * 6. + t * 7.), n, floor(t * 9.) * 3. + seed); l = l * (.8 + .2 * sin(t * 23. + u * 40.)); float d = v - l; a = clamp(.5 - d / px, 0., 1.); float q = v / max(l, .01); c = mix(vD.rgb, vC.rgb, step(.42, q)); c = mix(c, vC.rgb * .6, step(.78, q)); a *= mix(.85, .35, q) * vC.a * smoothstep(-.05, -.45, vF); gl_FragColor = vec4(c * a, a * .35); return; }
    else {                                              // vortex of streaks
      float t = uClock; float g = (u * 2. + v * .55 - t * .55) * 9.; float gi = floor(g), gf = abs(fract(g) - .5) * 2.; float ph = h1(mod(gi, 18.) + seed); float al = fract(v * .9 - u * 1. - t * (.7 + ph) + ph * 7.); float w = smoothstep(al * .75, al * .75 - .12, gf) * smoothstep(0., .1, al) * step(.3, ph); float l = al * (1. - gf);
      float env = smoothstep(0., .12, v) * smoothstep(1., .55, v); a = w * env * (vF > 0. ? .22 : 1.) * vC.a; c = mix(vC.rgb, vD.rgb, smoothstep(.45, .8, l)); add = .6; }
    if (ty != 4 && ty != 5) a *= vC.a; a *= clearNan(.12); if (a < .004) discard; gl_FragColor = vec4(c * a, a * (1. - add));
  }`;

export class Walls {
  constructor(scene, max = 48) {
    const S = 72, H = 5, pos = [], idx = []; for (let j = 0; j <= H; j++) for (let i = 0; i <= S; i++) pos.push(i / S, j / H, 0); for (let j = 0; j < H; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i; idx.push(a, a + 1, a + S + 1, a + 1, a + S + 2, a + S + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx);
    this.inst = new Inst(scene, g, max, 4, premul({ vertexShader: WV, fragmentShader: WF }), 8); this.live = []; this.free = []; for (let i = 0; i < max; i++) this.free.push({});
  }
  clear() { while (this.live.length) this.free.push(this.live.pop()); }
  /** r0 -> r1 (ease out), h0 -> h1 over life */
  add(type, x, y, z, r0, r1, h0, h1, life, col, hot, a = 1, flare = 0, delay = 0, seed = 0) {
    const w = this.free.pop() || this.live.shift(); w.type = type; w.x = x; w.y = y; w.z = z; w.r0 = r0; w.r1 = r1; w.h0 = h0; w.h1 = h1; w.t = -delay; w.life = life; w.col = col; w.hot = hot; w.a = a; w.flare = flare; w.seed = seed; this.live.push(w); return w;
  }
  begin(dt) {
    this.inst.begin(); const L = this.live; let n = 0;
    for (let i = 0; i < L.length; i++) { const w = L[i]; w.t += dt; if (w.t >= w.life) { this.free.push(w); continue; } L[n++] = w; if (w.t < 0) continue; const k = w.t / w.life, e = 1 - (1 - k) ** 3; this.put(w.type, w.x, w.y, w.z, w.r0 + (w.r1 - w.r0) * e, w.h0 + (w.h1 - w.h0) * e, k, w.col, w.hot, w.a, w.flare, w.seed); } L.length = n;
  }
  put(type, x, y, z, r, h, k, col, hot, a = 1, flare = 0, seed = 0) {
    const o = this.inst.next(); if (o < 0) return; const d = this.inst.data; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = type; d[o + 4] = r; d[o + 5] = h; d[o + 6] = flare; d[o + 7] = k; d[o + 8] = col.r; d[o + 9] = col.g; d[o + 10] = col.b; d[o + 11] = a; d[o + 12] = hot.r; d[o + 13] = hot.g; d[o + 14] = hot.b; d[o + 15] = seed;
  }
  end() { this.inst.end(); }
}

export const TB = { TEA: 0, FLARE: 1, SHADES: 2, QUASAR: 3, GALAXY: 4 };
const TV = /* glsl */`
  attribute vec4 i0, i1, i2, i3, i4, i5;   // p0,r0 | p1,r1 | p2,type | col,wob | col2,seed | inkCol,len
  uniform float uClock; ${BEND_GLSL}
  varying vec3 vN, vV; varying vec2 vU; flat varying vec4 vC, vD, vE; flat varying float vT, vS;
  void main(){
    float v = position.y, a = position.x * 6.2831853, g = 1. - v; vec3 p = i0.xyz * g * g + i1.xyz * 2. * g * v + i2.xyz * v * v; vec3 t = normalize((i1.xyz - i0.xyz) * g + (i2.xyz - i1.xyz) * v + vec3(0., 1e-4, 1e-4));
    vec3 s = normalize(cross(abs(t.y) > .95 ? vec3(0., 0., 1.) : vec3(0., 1., 0.), t)), q = cross(t, s); float R = mix(i0.w, i1.w, v); float L = i5.w;
    vS = 1. / max(i1.w, .45); float w = sin(v * L * .9 * vS - uClock * 26. + a * 2.) * .5 + sin(v * L * 1.6 * vS - uClock * 41. + a * 3. + i4.w * 9.) * .4 + sin(v * L * .5 * vS - uClock * 31.) * .5; R *= 1. + w * i3.w; R *= 1. + .55 * smoothstep(.86, 1., v) * step(.074, i3.w);
    vec3 n = s * cos(a) + q * sin(a);
    #ifdef HULL
      R += clamp(distance(cameraPosition, p) * .0042, .05, .5);
    #endif
    vec3 wp = bend(p + n * R); vN = n; vV = cameraPosition - wp; vU = vec2(position.x, v * L); vC = i3; vD = i4; vE = i5; vT = i2.w; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
  }`;
const TF = /* glsl */`
  ${GLSL_COMMON}
  varying vec3 vN, vV; varying vec2 vU; flat varying vec4 vC, vD, vE; flat varying float vT, vS;
  void main(){
    #ifdef HULL
      gl_FragColor = vec4(vE.rgb, 1.); return;
    #endif
    int ty = int(vT + .5); float f = dot(normalize(vN), normalize(vV)); float u = vU.x, y = vU.y, t = uClock; vec3 c;
    if (ty == 2) { float st = step(.5, fract(y * .16 - t * 4.)), z = step(.62, fract(y * .45 + sin(u * TAU * 2.) * .25 - t * 9.)); c = mix(vE.rgb, vC.rgb * .7, step(.2, f)); c = mix(c, vC.rgb * 1.15, step(.42, f)); c = mix(c, vD.rgb, step(.74, f + z * .1)); c = mix(c, vec3(1.9, 1.75, 1.6), step(.93, f + st * .035)); }      // sunglasses laser: black rim, crimson body, thin white-hot core
    else {
      float Y = y * vS, tt = t + vD.w * 7.; float w1 = sin(u * TAU * 3. + Y * .30 - tt * 7. + 1.2 * sin(Y * .42 - tt * 17.)), w2 = sin(u * TAU * 5. - Y * .22 - tt * 5. + 1.9 * w1), w3 = sin(Y * .8 - tt * 38. + w1 * 2.2 + u * TAU); float s = w1 * .46 + w2 * .4 + w3 * .26;
      c = mix(vC.rgb * .5, vC.rgb, smoothstep(-.42, -.36, s)); c = mix(c, vD.rgb, smoothstep(.22, .28, s)); c = mix(c, ty == 0 ? vec3(2.0, 1.85, 1.45) : vD.rgb * 1.35, smoothstep(.70, .76, s));                 // toon liquid: 4 flat tones racing along the pour
      if (ty == 1) c = mix(c, vec3(1.7, 1.1, .35), step(.93, f + s * .05)); if (ty == 3) { float rg = step(.84, fract(y * .16 - t * 2.6)); c = mix(c, vec3(.75, 1.7, 1.9), rg); }
      if (ty == 4) { vec2 g = vec2(u * 22., y * .9 - t * 14.); float st = h2(floor(g)); c = mix(c * vec3(.5, .4, 1.1) + vec3(.12, .0, .25), vec3(3.2, 3., 3.6), step(.86, st) * smoothstep(.45, .2, length(fract(g) - .5))); c = mix(c, vC.rgb, smoothstep(.3, .7, w1) * .55); }
      c *= mix(1., 1.2, smoothstep(.35, .95, f)); c = mix(c, vC.rgb * .32, smoothstep(.34, .2, f)); }
    gl_FragColor = vec4(c, 1.);
  }`;
export class Tubes {
  constructor(scene, max = 24) {
    const S = 14, H = 44, pos = [], idx = []; for (let j = 0; j <= H; j++) for (let i = 0; i <= S; i++) pos.push(i / S, j / H, 0); for (let j = 0; j < H; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i; idx.push(a, a + 1, a + S + 1, a + 1, a + S + 2, a + S + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); const uniforms = BASE;
    this.inst = new Inst(scene, g, max, 6, [new THREE.ShaderMaterial({ vertexShader: TV, fragmentShader: TF, uniforms: { ...uniforms }, side: THREE.FrontSide }), new THREE.ShaderMaterial({ defines: { HULL: 1 }, vertexShader: TV, fragmentShader: TF, uniforms: { ...uniforms }, side: THREE.BackSide })], 0);
  }
  begin() { this.inst.begin(); }
  /** bezier tube a -> c with control b. ink: outline colour */
  put(type, ax, ay, az, bx, by, bz, cx, cy, cz, r0, r1, col, hot, ink, wob = 0.1, seed = 0) {
    const o = this.inst.next(); if (o < 0) return; const d = this.inst.data; d[o] = ax; d[o + 1] = ay; d[o + 2] = az; d[o + 3] = r0; d[o + 4] = bx; d[o + 5] = by; d[o + 6] = bz; d[o + 7] = r1; d[o + 8] = cx; d[o + 9] = cy; d[o + 10] = cz; d[o + 11] = type; d[o + 12] = col.r; d[o + 13] = col.g; d[o + 14] = col.b; d[o + 15] = wob; d[o + 16] = hot.r; d[o + 17] = hot.g; d[o + 18] = hot.b; d[o + 19] = seed; d[o + 20] = ink.r; d[o + 21] = ink.g; d[o + 22] = ink.b; d[o + 23] = Math.hypot(cx - ax, cy - ay, cz - az);
  }
  end() { this.inst.end(); }
}
