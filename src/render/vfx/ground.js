// Everything that is painted on the (curved) floor: telegraphs, bingo cells, shock rings, splats, tyre marks, floods, doily circles. One instanced, bent, grid quad.
import * as THREE from 'three';
import { BEND_GLSL, GLSL_COMMON, premul, Inst } from './util.js';

const names = ['CIRCLE', 'LINE', 'RINGZ', 'BINGO', 'PULL', 'SHOCK', 'SPLAT', 'SCORCH', 'FLOOD', 'SKID', 'SHADOW', 'LACE', 'LIGHT', 'RIPPLE', 'STAR'];
export const GR = Object.fromEntries(names.map((n, i) => [n, i]));

const VERT = /* glsl */`
  attribute vec4 i0, i1, i2, i3, i4;     // x,z,ang,y | hx,hz,type,k (0..1 progress/age) | col,alpha | col2,seed | p0..p3
  ${BEND_GLSL}
  varying vec2 vW; flat varying vec2 vH; flat varying vec4 vC, vD, vP; flat varying float vK; flat varying float vT;
  void main(){
    vec2 q = position.xy; vec2 l = q * i1.xy; float c = cos(i0.z), s = sin(i0.z);
    vec3 w = vec3(i0.x + l.x * c + l.y * s, i0.w, i0.y - l.x * s + l.y * c);          // local +y(z) points along the angle
    vW = l; vH = i1.xy; vC = i2; vD = i3; vP = i4; vT = i1.z; vK = i1.w;
    vec4 v = viewMatrix * vec4(bend(w), 1.); v.xyz *= 1. - .35 / max(length(v.xyz), 1.);   // nudged toward the camera so it wins against the floor
    gl_Position = projectionMatrix * v;
  }`;

const FRAG = /* glsl */`
  ${GLSL_COMMON}
  varying vec2 vW; flat varying vec2 vH; flat varying vec4 vC, vD, vP; flat varying float vK; flat varying float vT;
  float px; float cov(float d){ return clamp(.5 - d / px, 0., 1.); }
  // red hazard paint. d: distance to the edge (neg inside), prog: 0..1 position along the sweep, ch: chevron coordinate
  vec4 hazard(float d, float prog, float ch, float k){
    float tick = step(.5, fract(ch - uClock * 1.7)); float on = step(prog, k);
    vec3 c = mix(vC.rgb * .34, vC.rgb * .62, tick); c = mix(c, mix(vC.rgb * .85, vC.rgb * 1.2 + vec3(.1, .05, .0), tick), on);
    float a = mix(mix(.60, .76, tick), .88, on);                                    // opaque enough to stay RED on grass, tarmac, moon dust and sun
    float head = smoothstep(.07, .0, abs(prog - k)) * step(prog, k + .01); c = mix(c, vD.rgb, head * .9); a = max(a, head * .95);
    float urgent = smoothstep(.72, 1., k); c += vC.rgb * urgent * .6; a = mix(a, .92, urgent * .6);
    a *= 1. - .66 * smoothstep(9., 26., vH.x);                                        // arena-sized hazards: strong edges, see-through middle, so the fight stays visible
    float ik = cov(abs(d + .07) - .07); float bw = .36; float e = cov(abs(d + .14 + bw * .5) - bw * .5); float wl = cov(abs(d + .14 + bw + .05) - .05);
    c = mix(c, vD.rgb, wl); a = max(a, wl); c = mix(c, mix(vC.rgb * 1.55, vD.rgb * 1.2, urgent * .6), e); a = max(a, e); c = mix(c, uInk, ik); a = max(a, ik); a *= cov(d); return vec4(c, a);
  }
  float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }
  void main(){
    int ty = int(vT + .5); vec2 p = vW; float r = length(p), k = vK, R = vH.x, seed = vD.w; vec2 fw = fwidth(p); px = max(length(fw) * .8, 1e-3); vec4 o = vec4(0.);
    if (ty == 0) o = hazard(r - R, r / R, r * .55 + abs(fract(atan(p.y, p.x) / TAU * floor(R * 2. + 3.)) - .5) * .9, k);
    else if (ty == 1) { vec2 d = abs(p) - vH; o = hazard(max(d.x, d.y), (p.y + vH.y) / (2. * vH.y), (abs(p.x) + -p.y) * .42, k); }
    else if (ty == 2) { float R2 = vP.x; o = hazard(max(r - R, R2 - r), (r - R2) / max(R - R2, .01), r * .5 + abs(fract(atan(p.y, p.x) / TAU * floor(R * 1.6 + 3.)) - .5) * .9, k); }
    else if (ty == 3) {                                                            // bingo card square: number, ring closing in, corner brackets
      float s = R * .9; vec2 q = abs(p); float d = max(q.x, q.y) - s; float pop = min(k * 6., 1.);
      vec3 c = mix(vC.rgb * .30, vC.rgb * .5, step(.5, fract((p.x + p.y) * .7 - uClock * .8))); float a = .5 * pop;
      vec2 g = p / s * vec2(1.05, -1.25) * 1.05; float ten = floor(vP.x / 10.), one = mod(vP.x, 10.); float cell = g.x < 0. ? ten : one; vec2 gu = vec2(g.x < 0. ? g.x + 1. : g.x, g.y * .5 + .5);
      float inn = step(abs(g.x), .98) * step(abs(g.y), .98); float t = texture2D(uGlyph, vec2((cell + clamp(gu.x, .03, .97)) / 16., gu.y)).r * inn; float gl = smoothstep(.45, .55, t); float ge = smoothstep(.2, .32, t);
      c = mix(c, uInk, ge * .85); a = max(a, ge * .8); c = mix(c, vec3(1.5, 1.45, 1.25), gl); a = max(a, gl);
      float cr = mix(1.55, .1, k) * s; float ci = cov(abs(r - cr) - .11); c = mix(c, vD.rgb, ci); a = max(a, ci * .95);
      float bd = cov(abs(d + .16) - .16); c = mix(c, vC.rgb * (1.1 + k * .8), bd); a = max(a, bd); float ik = cov(abs(d + .4) - .07); c = mix(c, uInk, ik); a = max(a, ik * .8);
      float fl = smoothstep(.82, 1., k); c = mix(c, vec3(1.6, 2.2, 1.6), fl * .8); a *= cov(d); o = vec4(c, a); }
    else if (ty == 4) {                                                            // spacetime drain
      float an = atan(p.y, p.x) / TAU; float x = r / R; float sw = fract(an * 3. + log(max(x, .02)) * 1.1 + uClock * .9); float arm = smoothstep(.5, .1, abs(sw - .5) * 2. * (.6 + x));
      float gr = fract(log(max(x, .02)) * 2.4 + uClock * 1.4); float ring = smoothstep(.12, .0, abs(gr - .5)); float spoke = smoothstep(.06, .0, abs(fract(an * 18. + log(max(x, .02)) * .55) - .5) * x);
      vec3 c = mix(vec3(.02, .0, .05), vC.rgb, arm * .85); c = mix(c, vD.rgb, max(ring, spoke) * .55 * x); float a = smoothstep(1., .75, x) * (.42 + .3 * arm + .35 * smoothstep(.5, .1, x)); c = mix(c, vD.rgb * 1.5, cov(abs(x - .97) * R - .1)); a = max(a, .8 * cov(abs(r - R * .97) - .1)); o = vec4(c, a); }
    else if (ty == 5) {                                                            // expanding shock ring (quad already scaled to final radius)
      float e = 1. - pow(1. - k, 3.); float rr = R * .97 * e; float w = R * vP.x * (1. - k) * (.4 + .6 * e) + .02; float an = atan(p.y, p.x) / TAU; float j = n1p(an * 40. + 0., 40.) * w * .9 + n1p(an * 13. + seed, 13.) * w * .5;
      float dout = r - rr, din = rr - w - j - r; float d = max(dout, din); float a = cov(d); float u = clamp((rr - r) / (w + j), 0., 1.);
      vec3 c = mix(vD.rgb, vC.rgb, smoothstep(.12, .3, u)); c = mix(c, vC.rgb * .55, step(.62, u)); c = mix(c, uInk, max(cov(abs(din + .05 * w) - .06 * w - .03), 0.)); float ik = cov(abs(dout + .02 * R) - .008 * R); a *= 1. - smoothstep(.75, 1., k); o = vec4(c, a * vC.a); }
    else if (ty == 6) {                                                            // dabber / tea splat
      float an = atan(p.y, p.x) / TAU; float e = R * (.52 + .2 * n1p(an * 9. + 0., 9.) + .26 * pow(n1p(an * 17. + 17. * floor(seed * 9.), 17.), 3.)) * (1. - pow(1. - min(k * 9., 1.), 3.));
      float d = r - e; for (int i = 0; i < 5; i++) { float f = float(i) + seed * 13.; float aa = h1(f) * TAU; float rr = R * (.72 + .2 * h1(f + 3.)); d = min(d, length(p - vec2(cos(aa), sin(aa)) * rr * min(k * 7., 1.)) - R * (.045 + .06 * h1(f + 7.))); }
      float a = cov(d); vec3 c = mix(vC.rgb, vD.rgb, step(abs(length(p - vec2(-.12, .14) * R) - e * .62), .05 * R) * step(p.x, p.y - .1 * R)); c = mix(c, uInk, 1. - cov(d + .05 * R + .05)); o = vec4(c, a * vC.a * (1. - smoothstep(.65, 1., k))); }
    else if (ty == 7) {                                                            // comic scorch star
      float an = atan(p.y, p.x) / TAU * 17. + seed * 17.; float f = abs(fract(an) - .5) * 2.; float e = R * mix(.66 + .28 * h1(mod(floor(an), 17.) + seed * 5.), .52, f); float hot = smoothstep(.35, .0, k);
      float a = cov((r - e) * .7) * .55 * (1. - smoothstep(.5, 1., k)); vec3 c = mix(uInk, vC.rgb, hot * step(r, e * .7)); o = vec4(c, a); }
    else if (ty == 8) {                                                            // incandescent tea flood: annulus p0 inner, p1 outer
      float Ri = vP.x, Ro = vP.y; float an = atan(p.y, p.x) / TAU; float wob = (n1p(an * 26. + 0., 26.) - .5) * 1.8 + sin(an * TAU * 9. + uClock * 5.) * .35; float dO = r - Ro - wob, dI = Ri + wob * .6 - r; float d = max(dO, dI); if (d > 1.) discard;
      float sw = uClock * .55 + 5. / (r + 4.) - r * .018; vec2 f = mat2(cos(sw), -sin(sw), sin(sw), cos(sw)) * p; f += 1.5 * sin(f.yx * .23 + vec2(uClock * 1.1, -uClock * .9)) + .6 * sin(f.yx * .71 - uClock * 1.9);
      float s1 = sin(f.x * .38 + 1.3 * sin(f.y * .3)), s2 = sin(f.y * .52 + 1.2 * sin(f.x * .36 + uClock)); float v = s1 * s2; float vein = smoothstep(.10, .035, abs(v)); float br = step(.62, v);
      vec3 c = mix(vC.rgb * .74, vC.rgb, smoothstep(-.03, .03, v)); c = mix(c, vC.rgb * .56, step(v, -.62)); c = mix(c, vD.rgb, max(vein * .8, br * .45)); if (vP.z > .5) { vec2 g = p * 1.6; vec2 gi = floor(g); float st = h2(gi); float tw = step(.9, st) * smoothstep(.32, .05, length(fract(g) - .5)); c = mix(c * vec3(.55, .35, .9), vec3(2.6, 2.4, 3.), tw); }
      float foam = smoothstep(-1.9, -.5, d); c = mix(c, vec3(1.9, 1.6, 1.15), step(.5, foam)); c = mix(c, uInk, smoothstep(-.32, -.2, d)); o = vec4(c, cov(d) * vC.a); }
    else if (ty == 9) {                                                            // twin tyre marks, on fire while young
      float u = (p.y + vH.y) / (2. * vH.y); float t = abs(abs(p.x) - vH.x * .62) - vH.x * .26; float tread = step(.34, fract(p.y * 2.2 + abs(p.x) * 1.5)); float a = cov(t) * mix(.35, .75, tread) * smoothstep(0., .06, u) * smoothstep(1., .94, u); float hot = smoothstep(.45, .0, k + .12 * n1(p.y * 3. + uClock * 9.));
      vec3 c = mix(uInk, vC.rgb, hot); c = mix(c, vD.rgb, step(.75, hot)); o = vec4(c, a * (1. - smoothstep(.55, 1., k))); }
    else if (ty == 10) { float x = length(p / vH); o = vec4(uInk * .6, vC.a * smoothstep(1., .55, x)); }
    else if (ty == 11) {                                                           // doily summoning circle
      float x = r / R, an = atan(p.y, p.x) / TAU + uClock * .03 * vP.x; float s24 = abs(fract(an * 24.) - .5) * 2.; float edge = .97 - .07 * s24 * s24; float arc = R * TAU; float f24 = fract(an * 24.) - .5, f12 = fract(an * 12.) - .5, f6 = fract(-an * 12. + .5) - .5; float w = max(px / R, .012);
      float d = abs(x - edge) - w; d = min(d, abs(length(vec2(f24 * TAU / 24. * x, x - .86)) - .035) - w * .6); d = min(d, abs(x - .79) - w * .8); d = min(d, abs(length(vec2(f12 * TAU / 12. * x, (x - .64) * .6)) - .075) - w * .7); d = min(d, abs(x - .5) - w); d = min(d, abs(length(vec2(f6 * TAU / 12. * x, (x - .37) * .7)) - .075) - w * .7); d = min(d, abs(x - .24) - w); d = min(d, max(abs(f12) * TAU / 12. * x - w * .4, max(.24 - x, x - .5)));
      float a = cov(d * R); a = max(a, .0); vec3 c = mix(vC.rgb, vD.rgb, a); float ap = step(x, k * 1.05); float halo = smoothstep(.05, .0, d) * .3 * smoothstep(1., .96, x); o = vec4(c * 1., max(a, halo) * vC.a * ap); o.a *= step(x, 1.); o = vec4(o.rgb, o.a); }
    else if (ty == 12) { float x = max(0., 1. - r / R); x *= x; gl_FragColor = vec4(vC.rgb * x * vC.a * clearNan(.25), 0.); return; }                                       // coloured light pool
    else if (ty == 13) { float a = 0.; vec3 c = vC.rgb; for (int i = 0; i < 3; i++) { float kk = fract(k + float(i) / 3.); a = max(a, cov(abs(r - R * kk) - .22 * (1. - kk)) * (1. - kk)); } o = vec4(mix(c, vD.rgb, a), a * vC.a); }
    else { const vec2 k1 = vec2(.809017, -.587785), k2 = vec2(-.809017, -.587785); vec2 q = vec2(abs(p.x), p.y); q -= 2. * max(dot(k1, q), 0.) * k1; q -= 2. * max(dot(k2, q), 0.) * k2; q.x = abs(q.x); q.y -= R * .96; vec2 ba = .47 * vec2(-k1.y, k1.x) - vec2(0., 1.); float hh = clamp(dot(q, ba) / dot(ba, ba), 0., R * .96); float d = length(q - ba * hh) * sign(q.y * ba.x - q.x * ba.y);
      float w = .05 * R * (1. - k); float a = cov(abs(d + w) - w); o = vec4(mix(vC.rgb, vD.rgb, .35), a * vC.a * (1. - k)); }                                          // five-pointed comic star outline
    if (o.a < .004) discard;
    gl_FragColor = vec4(o.rgb * o.a, o.a);
  }`;

export class Ground {
  constructor(scene, max = 220) {
    const N = 18, g = new THREE.PlaneGeometry(2, 2, N, N); g.deleteAttribute('normal'); g.deleteAttribute('uv');
    this.inst = new Inst(scene, g, max, 5, premul({ vertexShader: VERT, fragmentShader: FRAG }), 2); this.live = []; this.free = [];
    for (let i = 0; i < 160; i++) this.free.push({ type: 0, x: 0, z: 0, ang: 0, y: 0, hx: 1, hz: 1, t: 0, life: 1, col: null, hot: null, a: 1, seed: 0, p0: 0, p1: 0, p2: 0, p3: 0 });
  }
  clear() { while (this.live.length) this.free.push(this.live.pop()); }
  /** timed decal: k runs 0..1 over life (particle clock); delay supported through negative t */
  add(type, x, z, hx, hz, life, col, hot, a = 1, ang = 0, p0 = 0, delay = 0, seed = 0, y = 0.07) {
    const d = this.free.pop() || this.live.shift(); d.type = type; d.x = x; d.z = z; d.hx = hx; d.hz = hz; d.t = -delay; d.life = life; d.col = col; d.hot = hot; d.a = a; d.ang = ang; d.p0 = p0; d.p1 = d.p2 = d.p3 = 0; d.seed = seed; d.y = y; this.live.push(d); return d;
  }
  begin(dt) {
    this.inst.begin(); const L = this.live; let n = 0;
    for (let i = 0; i < L.length; i++) { const d = L[i]; d.t += dt; if (d.t >= d.life) { this.free.push(d); continue; } L[n++] = d; if (d.t >= 0) this.put(d.type, d.x, d.z, d.hx, d.hz, d.t / d.life, d.col, d.hot, d.a, d.ang, d.seed, d.p0, d.p1, d.p2, d.p3, d.y); } L.length = n;
  }
  put(type, x, z, hx, hz, k, col, hot, a = 1, ang = 0, seed = 0, p0 = 0, p1 = 0, p2 = 0, p3 = 0, y = 0.07) {
    const o = this.inst.next(); if (o < 0) return; const d = this.inst.data; d[o] = x; d[o + 1] = z; d[o + 2] = ang; d[o + 3] = y; d[o + 4] = hx; d[o + 5] = hz; d[o + 6] = type; d[o + 7] = k; d[o + 8] = col.r; d[o + 9] = col.g; d[o + 10] = col.b; d[o + 11] = a; d[o + 12] = hot.r; d[o + 13] = hot.g; d[o + 14] = hot.b; d[o + 15] = seed; d[o + 16] = p0; d[o + 17] = p1; d[o + 18] = p2; d[o + 19] = p3;
  }
  end() { this.inst.end(); }
}
