// One draw call for every flat shape in the game. Instances are written once at birth; the vertex shader flies them.
// Slots [0, IMM) are "immediate": rewritten every frame (shot glows, trails, flames). Slots [IMM, IMM+RING) are fire-and-forget.
import * as THREE from 'three';
import { BASE, BEND_GLSL, GLSL_COMMON, premul } from './util.js';

const names = ['GLOW', 'STAR', 'STREAK', 'RING', 'PUFF', 'SHARD', 'DROP', 'PETAL', 'PAW', 'HEART', 'STEAM', 'BURST', 'GLINT', 'CONFETTI', 'LACE', 'YARN', 'FLAME', 'DANGER', 'YARNBALL', 'GLYPH', 'RAYS', 'FEATHER', 'SPLASH', 'SWOOSH', 'BUBBLE', 'SHAFT'];
export const SH = Object.fromEntries(names.map((n, i) => [n, i]));
export const MODE = { FACE: 0, FLY: 1, FLAT: 2, SEG: 3, UP: 4 };   // billboard | stretched along velocity | lying on the ground | from p to p+vel | billboard around world up

const VERT = /* glsl */`
  attribute vec4 i0, i1, i2, i3, i4, i5, i6;   // pos,birth | vel,life | col,add | col2,hdr | size0,size1,rot,rotV | shape,mode,drag,grav | seed,stretch,fadeStart,floor
  uniform float uClock; ${BEND_GLSL}
  varying vec2 vUv; flat varying vec2 vL; flat varying vec4 vC; flat varying vec3 vD; flat varying vec4 vP; flat varying vec2 vQ;
  void main(){
    float t = uClock - i0.w, k = t / i1.w;
    if (i1.w <= 0. || k < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
    float drag = i5.z, e = drag > .001 ? (1. - exp(-drag * t)) / drag : t; int mode = int(i5.y + .5);
    vec3 c = i0.xyz, v = i1.xyz;
    if (mode != 3) { c += v * e; v *= exp(-drag * t); c.y -= .5 * i5.w * t * t; v.y -= i5.w * t; if (c.y < i6.w) { c.y = i6.w; v.y = 0.; } }
    float g = 1. - k, s = mix(i4.x, i4.y, i4.y > i4.x ? 1. - g * g * g : k * k);
    float rot = i4.z + i4.w * e, cr = cos(rot), sr = sin(rot); vec2 q = position.xy;
    vUv = q; vQ = vec2(1., 1.);
    vec3 w;
    if (mode == 2) { vec2 r = vec2(cr * q.x + sr * q.y, -sr * q.x + cr * q.y) * s; w = bend(c + vec3(r.x, 0., r.y)); vL = vec2(cr * -.6 - sr * -.8, sr * -.6 + cr * -.8); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }
    else if (mode == 1 || mode == 3) {
      vec3 a, b; float half_ = s;
      if (mode == 3) { a = bend(c); b = bend(c + v); } else { vec3 m = bend(c); float len = min(length(v) * i6.y, 40. * s) + s * .5; vec3 d = normalize(v + vec3(0., 1e-4, 0.)); a = m - d * len; b = m; }
      vec4 va = viewMatrix * vec4(a, 1.), vb = viewMatrix * vec4(b, 1.); vec3 d = vb.xyz - va.xyz; float L = length(d); d /= max(L, 1e-4);
      vec3 side = cross(d, normalize(va.xyz + vb.xyz)); float sl = length(side); side = sl > .02 ? side / sl : vec3(0., 1., 0.);
      float u = q.x * .5 + .5; vec3 p = mix(va.xyz, vb.xyz, u) + side * q.y * half_ + d * q.x * half_ * (mode == 1 ? .5 : 0.);
      vQ = vec2(max(L / max(half_, 1e-3), 1.), L); vL = vec2(-.6, .8); gl_Position = projectionMatrix * vec4(p, 1.);
    } else {
      vec4 m = viewMatrix * vec4(bend(c), 1.); if (i5.x < 10.5) s = min(s, max(-m.z, 0.) * .14);     // nothing small may fill the lens
      if (mode == 4) { vec3 upv = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); m.xyz += vec3(1., 0., 0.) * q.x * s + upv * (q.y + 1.) * s * i6.y; vL = vec2(-.6, .8); }
      else { vec2 r = vec2(cr * q.x - sr * q.y, sr * q.x + cr * q.y); m.xy += r * s; vL = vec2(cr * -.6 + sr * .8, -sr * -.6 + cr * .8); if (i5.x > 10.5 && i5.x < 11.5 && s > 2.5) m.xyz *= 1. - min(s * .9 / length(m.xyz), .4); }     // big bursts slide toward the lens so the floor never slices them
      gl_Position = projectionMatrix * m;
    }
    float ramp = smoothstep(.0, .55, k);
    vC = vec4(i2.rgb, i2.w); vD = i3.rgb * i3.w; vP = vec4(i5.x, k, i6.x, 1. - smoothstep(i6.z, 1., k));
  }`;

const FRAG = /* glsl */`
  ${GLSL_COMMON}
  varying vec2 vUv; flat varying vec2 vL; flat varying vec4 vC; flat varying vec3 vD; flat varying vec4 vP; flat varying vec2 vQ;
  float px;                                             // uv units per pixel
  float cov(float d){ return clamp(.5 - d / px, 0., 1.); }
  float puffD(vec2 p, float s){ float a = h1(s) - .5, b = h1(s + 1.) - .5, e = h1(s + 2.) - .5; float d = length(p - vec2(a, b) * .1) - .46;          // lumpy, never a flower
    d = min(d, length(p - vec2(.46 + a * .1, -.02 + b * .3)) - .30 - .12 * e); d = min(d, length(p - vec2(.18 + b * .2, .44)) - .33 + .14 * a); d = min(d, length(p - vec2(-.38, .26 + a * .2)) - .36 - .1 * b);
    d = min(d, length(p - vec2(-.5 + e * .1, -.2)) - .22 - .12 * a); return min(d, length(p - vec2(.02 + e * .4, -.4)) - .34 + .16 * b); }
  float star(vec2 p, float n, float inner){ float a = atan(p.x, p.y) / TAU * n; float f = abs(fract(a) - .5) * 2.; float r = length(p); float e = mix(inner, .92, f); return (r - e) * .62; }
  void main(){
    int sh = int(vP.x + .5); vec2 p = vUv; float k = vP.y, seed = vP.z, fade = vP.w; vec3 col = vC.rgb, hot = vD; float add = vC.w, a = 0.; vec3 c = col;
    vec2 fw = fwidth(p); px = max(max(fw.x, fw.y), 1e-4) * 1.1; float r = length(p);
    if (sh == 0) { a = max(0., 1. - r); a *= a; c = mix(col, hot, a * a); }                                                          // soft glow
    else if (sh == 4) {                                                                                                              // cartoon puff: 3 tones, ink edge, comic dots, gets eaten from the lit side
      if (r > 1.) discard; float d = puffD(p, seed); float hr = mix(-.2, 1.25, smoothstep(.38, 1., k)); d = max(d, hr - length(p - vL * .42));
      hot *= 1.4 / max(1.4, max(hot.r, max(hot.g, hot.b))); float l = puffD(p - vL * .2, seed); float ramp = smoothstep(.30, .46, k); float heat = smoothstep(1.05, 1.35, max(hot.r, hot.g)); vec3 hb = mix(hot, hot * vec3(1.1, .30, .12), heat * smoothstep(.03, .3, k)); vec3 mid = mix(hb, col, ramp);
      vec3 lit = mix(mix(hb, vec3(1.5, 1.45, 1.2), .45), mix(col, vec3(1.), .32), ramp), sh_ = mix(hb * vec3(.95, .55, .5), col * .5 + vec3(.03, .0, .06), ramp);
      c = mix(mid, lit, step(l, -.2)); float s2 = dots(9.) * .55; c = mix(c, sh_, step(-.02 + (.33 - s2) * .42, l));
      a = cov(d); float iw = min(.08, px * uPx * 4.2) * smoothstep(1., .55, k); c = mix(c, uInk, smoothstep(-iw - px, -iw + px, d) * smoothstep(1.02, .7, k)); }
    else if (sh == 2) { float x = p.x * .5 + .5, y = abs(p.y); float w = x * x * (3. - 2. * x) * smoothstep(1., .9, x); a = clamp((w - y) / (px * 2. + .25), 0., 1.); c = mix(col, hot, smoothstep(.25, .95, x) * (1. - y)); }   // spark streak
    else if (sh == 11) {                                                                                                             // comic burst: ink, colour, hot, white; opens from the middle
      hot *= 1.4 / max(1.4, max(hot.r, max(hot.g, hot.b))); float n = 11. + floor(h1(seed) * 4.); float q = atan(p.y, p.x) / TAU * n + n; float i = floor(q), f = abs(fract(q) - .5) * 2.; i = mod(i, n);
      float sp = .72 + .28 * h1(i + seed * 7.); float e = mix(sp, .46, f); float d = (r - e) * .7; float hole = smoothstep(.42, .98, k) * 1.15; d = max(d, (e * hole - r) * .7);
      a = cov(d); float e2 = r - e * .72, e3 = r - e * (.5 - k * .25); c = mix(col, hot, cov(e2)); c = mix(c, vec3(1.8, 1.75, 1.5), cov(e3)); c = mix(c, uInk, smoothstep(-.05 - px, -.05 + px, d)); }
    else if (sh == 1) { float d = star(p, 5., .42); a = cov(d); c = mix(col, hot, step(star(p * 1.55, 5., .42), 0.)); c = mix(c, uInk, smoothstep(-.09 - px, -.09 + px, d)); }
    else if (sh == 3) { float w = .34 * (1. - k) * (1. - k) + .02; float d = abs(r - .96 + w) - w; a = cov(d); c = mix(col, hot, smoothstep(.96 - w * 1.2, .96, r)); }
    else if (sh == 5) { vec2 q = p; float d = max(abs(q.x) * .9 + q.y * .5 - .45, -q.y - .5 + q.x * .3 * (h1(seed) - .5)); a = cov(d); c = mix(col, hot, step(0., q.x + q.y * .2)); c = mix(c, uInk, smoothstep(-.12 - px, -.12 + px, d)); }
    else if (sh == 6) { float x = p.x; float rr = .52 * sqrt(max(0., 1. - pow(abs((x - .28) / .72), 2.))); rr = x < .28 ? .52 * smoothstep(-1., .28, x) : rr; float d = abs(p.y) - rr; a = cov(d * .8) * step(-1., x); c = mix(col, hot, smoothstep(.12, .1, length(p - vec2(.42, .18)))); c = mix(c, uInk, smoothstep(-.14 - px, -.14 + px, max(d, r - 1.))); }
    else if (sh == 7) { vec2 q = p * vec2(1.7, 1.); float d = length(q - vec2(0., -.05)) - .9; d = max(d, .22 - length(p - vec2(0., 1.02))); a = cov(d * .7); c = mix(hot, col, smoothstep(-.9, .7, p.y)); c = mix(c, uInk, smoothstep(-.13 - px, -.13 + px, d)); }
    else if (sh == 8) { float d = length((p - vec2(0., -.3)) * vec2(.85, 1.)) - .42; float d2 = length(p - vec2(-.62, .08)) - .19; d2 = min(d2, length(p - vec2(-.25, .52)) - .21); d2 = min(d2, length(p - vec2(.25, .52)) - .21); d2 = min(d2, length(p - vec2(.62, .08)) - .19); d = min(d, d2); a = cov(d - .08); c = mix(uInk, mix(col, hot, step(d, -.15)), cov(d)); }
    else if (sh == 9) { vec2 q = vec2(abs(p.x), p.y + .1); float d = q.x + q.y > .8 ? length(q - vec2(.4, .4)) - .5 : max((q.x - q.y - .84) * .7071, -q.y - .9); d = q.y < .4 && q.x + q.y <= .8 ? max(d, (q.x - q.y * .98 - .81) * .7071) : d; a = cov(d); c = mix(col, hot, step(length(p - vec2(-.35, .4)), .16)); c = mix(c, uInk, smoothstep(-.12 - px, -.12 + px, d)); }
    else if (sh == 10) { vec2 q = p - vec2(.1, .28); float ang = atan(q.y, q.x) / TAU; float rr = length(q); float sp = abs(fract(rr * 2.1 - ang + .25) - .5) / 2.1 - .085; float d = max(sp, rr - .62); vec2 tq = p - vec2(-.45, -.35); d = min(d, max(abs(length(tq - vec2(-.0, .62)) - .62) - .1 * smoothstep(-1., 0., p.x + .4), max(p.y - .1, -.2 - p.x - 1.)));
      a = cov(d); c = mix(col, hot, smoothstep(-.4, .5, p.y)); a *= .9; }
    else if (sh == 12) { vec2 q = abs(p); float d = sqrt(q.x) + sqrt(q.y) - 1.; a = clamp(-d * 3., 0., 1.) + max(0., .35 - r) * .8; a = min(a, 1.); c = mix(col, hot, a); }
    else if (sh == 13) { float fl = cos(seed * 40. + k * (18. + seed * 20.)); vec2 q = vec2(p.x, p.y / max(abs(fl), .12)); float d = max(abs(q.x) - .62, abs(q.y) - .38); a = cov(d * .5); c = fl > 0. ? col : hot; c = mix(c, uInk, step(-.09, d)); }
    else if (sh == 14) {                                                                                                             // doily lace
      float an = atan(p.y, p.x) / TAU; float s16 = abs(fract(an * 16.) - .5) * 2.; float edge = .9 - .1 * s16 * s16; float d = r - edge; float h = 1.;
      float f8 = fract(an * 8.) - .5, f16 = fract(an * 16.) - .5; h = min(h, length(vec2(f16 * TAU / 16. * r, r - .8)) - .055); h = min(h, length(vec2(f8 * TAU / 8. * r * .8, (r - .56) * .55)) - .078); h = min(h, abs(length(vec2(f8 * TAU / 8. * r, r - .3))) - .05); h = min(h, abs(r - .69) - .018); h = min(h, abs(r - .4) - .014); h = min(h, r - .1);
      a = cov(max(d, -h)); c = mix(col, hot, smoothstep(.2, .95, r)); c = mix(c, uInk, smoothstep(-.05, -.02, d)); }
    else if (sh == 15) {                                                                                                             // trailing yarn (u runs tail to head)
      float u = p.x * .5 + .5, L = vQ.x; float amp = .55 * (1. - u) * smoothstep(0., .25, 1. - u); float y = p.y - amp * sin(u * L * .55 + uClock * 22. + seed * 9.); float slope = amp * L * .55 * .5; float w = .36 * smoothstep(0., .1, u); float d = abs(y) / sqrt(1. + slope * slope * .12) - w; a = clamp(.5 - d / (px * 1.5), 0., 1.);
      float tw = step(.5, fract(u * L * .9 + y * 1.1)); c = mix(col, hot, tw * .8); c = mix(c, uInk, smoothstep(-.17, -.1, d)); fade *= smoothstep(0., .3, u); }
    else if (sh == 16) {                                                                                                             // rocket flame, u=1 at the nozzle
      float u = p.x * .5 + .5; float n = n1(u * 5. - uClock * 26. + seed * 31.) - .5, n3 = n1(u * 9. - uClock * 34. + seed * 17. + 40.) - .5; float y = abs(p.y + n * u * .9); float w = (.62 * sqrt(u * 1.6 + .05) * (1. - u) * 1.9 + n3 * .22 * u); w = min(w, .9);
      float d = y - w; a = clamp(.5 - d / (px * 2.), 0., 1.) * step(u, .995); c = mix(col, hot, step(y, w * .66)); c = mix(c, vec3(3.2, 3., 2.4), step(y, w * .34 * (1.15 - u))); }
    else if (sh == 17) {                                                                                                             // DANGER: dark rim, hot ring, pulsing white core
      float pu = .5 + .5 * sin(uClock * 16. + seed * 20.); float wob = .035 * sin(atan(p.y, p.x) * 7. + uClock * 12. + seed * 9.); float d = r - .84 - wob; a = cov(d); c = mix(uInk * 1.2 + col * .12, col, cov(r - .66 - wob)); c = mix(c, hot, cov(r - .46 - .05 * pu)); if (add > -.5) c = mix(c, vec3(2.1, 2., 1.8), cov(r - .24 - .07 * pu)); }
    else if (sh == 18) { float d = r - .86; a = cov(d); float l = min(abs(length(p - vec2(-.9, -.5)) - .9), min(abs(length(p - vec2(-.9, -.5)) - 1.25), min(abs(length(p - vec2(-.9, -.5)) - 1.6), abs(length(p - vec2(.9, -.8)) - .75)))); c = mix(col, hot, step(l, .07)); c = mix(c, uInk, smoothstep(-.12 - px, -.12 + px, d)); }
    else if (sh == 19) { vec2 g = p * vec2(.5, .5) + .5; float s = texture2D(uGlyph, vec2((floor(vP.z + .5) + clamp(g.x, .02, .98)) / 16., g.y)).r; float sm = smoothstep(.42, .58, s); float s2 = texture2D(uGlyph, vec2((floor(vP.z + .5) + clamp(g.x - .05, .02, .98)) / 16., g.y + .05)).r; a = max(sm, smoothstep(.3, .5, s2)); c = mix(uInk, mix(col, hot, g.y), sm); }
    else if (sh == 20) { float an = atan(p.y, p.x) / TAU; float b = smoothstep(.0, .12, abs(fract(an * 9.) - .5) - .22); a = b * smoothstep(1., .25, r) * smoothstep(.0, .25, r); c = mix(col, hot, 1. - r); }
    else if (sh == 21) { float w = .34 * sqrt(max(0., 1. - p.x * p.x)); float d = abs(p.y - .12 * p.x * p.x) - w; a = cov(d); c = mix(col, hot, step(abs(p.y - .12 * p.x * p.x), .05)); c = mix(c, uInk, smoothstep(-.1 - px, -.1 + px, d)); }
    else if (sh == 22) {                                                                                                             // crown splash (upright, base at bottom)
      float y = p.y * .5 + .5; float n = 7.; float q = (p.x * .5 + .5) * n + seed; float f = abs(fract(q) - .5) * 2.; float h = (.45 + .5 * h1(floor(q) + seed * 3.)) * (1. - p.x * p.x * .6) * sin(min(k * 1.6, 1.) * 3.14159) + .02; f = f * f * (3. - 2. * f); float e = h * mix(1., .38, f); float d = (y - e) * .6; d = max(d, abs(p.x) - .82 - y * .18); a = cov(d); c = mix(col, hot, smoothstep(0., 1., y / max(h, .01))); c = mix(c, uInk, smoothstep(-.05 - px, -.05 + px, d)); }
    else if (sh == 23) { float u = p.x * .5 + .5; float d = abs(p.y) - .9 * u; a = clamp(-d * 2.2, 0., 1.) * u * u; c = mix(col, hot, u * u * (1. - abs(p.y))); }           // motion swoosh
    else if (sh == 25) { float u = p.x * .5 + .5; float w = mix(.05, .95, u); float y = abs(p.y) / w; a = smoothstep(1., .72, y) * (1. - u) * smoothstep(0., .02, u); a *= 1.2; c = mix(col, hot, max(step(y, .42) * .8, 1. - smoothstep(.0, .3, u))); }       // god-ray, narrow end first
    else { float d = abs(r - .8) - .07; a = cov(d); a = max(a, .15 * step(r, .8)); a = max(a, cov(length(p - vec2(-.35, .4)) - .14)); c = mix(col, hot, step(.3, p.y)); }   // bubble
    a *= fade; if (sh != 17) a *= clearNan(sh == 16 || sh == 19 ? .75 : sh == 13 || sh == 1 || sh == 9 ? .5 : .10); if (a < .004) discard;
    gl_FragColor = vec4(c * a, a * (1. - max(add, 0.)));
  }`;

const STRIDE = 28;
/** template: everything that does not depend on the individual spawn */
export function def(o) {
  const a = new Float32Array(STRIDE), c = new THREE.Color(o.col ?? '#fff'), d = new THREE.Color(o.hot ?? o.col ?? '#fff');
  a[7] = o.life ?? 0.5; a[8] = c.r * (o.m ?? 1); a[9] = c.g * (o.m ?? 1); a[10] = c.b * (o.m ?? 1); a[11] = o.add ?? 0; a[12] = d.r; a[13] = d.g; a[14] = d.b; a[15] = o.hdr ?? 1;
  a[16] = o.s0 ?? 0.2; a[17] = o.s1 ?? a[16]; a[19] = o.spin ?? 0; a[20] = o.sh; a[21] = o.mode ?? 0; a[22] = o.drag ?? 0; a[23] = o.grav ?? 0; a[25] = o.stretch ?? 0.05; a[26] = o.fade ?? 0.6; a[27] = o.floor ?? -999;
  return a;
}

export class Particles {
  constructor(scene, ring = 5200, imm = 3000) {
    this.IMM = imm; this.RING = ring; this.max = ring + imm; this.data = new Float32Array(this.max * STRIDE); this.head = 0; this.lo = 1e9; this.hi = -1; this.wrap = false; this.ni = 0; this.pi = 0; this.up = 0; this.clock = 0; this.seed = 1; this.live = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1); this.buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 7; i++) g.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); g.instanceCount = this.max; this.buf.onUpload(() => { this.first = this.wrap = false; this.lo = 1e9; this.hi = -1; this.up = 0; });
    this.mesh = new THREE.Mesh(g, premul({ vertexShader: VERT, fragmentShader: FRAG })); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 20; scene.add(this.mesh); this.first = true;
  }
  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return ((this.seed >>> 8) & 0xffffff) / 16777216; }
  clear() { this.data.fill(0); this.first = true; this.head = 0; }
  _w(o, t, x, y, z, vx, vy, vz, size, life, col, hot, rot) {
    const d = this.data; d.set(t, o); d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = this.clock; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] *= life;
    if (col) { d[o + 8] = col.r; d[o + 9] = col.g; d[o + 10] = col.b; } if (hot) { d[o + 12] = hot.r; d[o + 13] = hot.g; d[o + 14] = hot.b; }
    d[o + 16] *= size; d[o + 17] *= size; d[o + 18] = rot; d[o + 24] = this.rnd();
  }
  /** fire and forget. size/life multiply the template. col/hot: THREE.Color overrides. delay in clock seconds */
  spawn(t, x, y, z, vx = 0, vy = 0, vz = 0, size = 1, life = 1, col = null, hot = null, rot = this.rnd() * 6.283, delay = 0) {
    const i = this.head; this.head = (this.head + 1) % this.RING; if (this.head === 0) this.wrap = true; if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
    const o = (this.IMM + i) * STRIDE; this._w(o, t, x, y, z, vx, vy, vz, size, life, col, hot, rot); if (delay) this.data[o + 3] += delay; return o;
  }
  begin() { this.ni = 0; }
  /** this frame only. For MODE.SEG (vx,vy,vz) is the segment vector. k = pretend age 0..1 */
  put(t, x, y, z, vx = 0, vy = 0, vz = 0, size = 1, col = null, hot = null, rot = 0, seed = 0, k = 0) {
    if (this.ni >= this.IMM) return -1; const o = this.ni++ * STRIDE; this._w(o, t, x, y, z, vx, vy, vz, size, 1, col, hot, rot); const L = 1000; this.data[o + 7] = L; this.data[o + 3] = this.clock - k * L - 0.0001; this.data[o + 24] = seed; return o;
  }
  /** glyph: seed channel carries the sheet index */
  glyph(o, idx) { this.data[o + 24] = idx; }
  end() {                                                            // ranges pile up until a frame is really drawn (capture tools skip draws)
    const d = this.data; for (let i = this.ni; i < this.pi; i++) d[i * STRIDE + 7] = 0; this.up = Math.max(this.up, this.ni, this.pi); this.pi = this.ni;
    this.buf.clearUpdateRanges();
    if (this.first || this.wrap) this.buf.addUpdateRange(0, d.length); else { if (this.up) this.buf.addUpdateRange(0, this.up * STRIDE); if (this.hi >= this.lo) this.buf.addUpdateRange((this.IMM + this.lo) * STRIDE, (this.hi - this.lo + 1) * STRIDE); }
    this.buf.needsUpdate = true;
  }
}
export { BASE };
