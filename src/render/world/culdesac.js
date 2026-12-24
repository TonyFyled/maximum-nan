// STAGE 0: golden-hour English suburbia. Tuesday, 3:02pm (it is always golden hour on Nan's street).
import * as THREE from 'three';
import { makeRng, TAU } from '../../core/rng.js';
import { box, sph, ico, cyl, cone, torus, merge } from '../geo.js';
import { mkLook, col, groundMesh, skyMesh, bakeShadow, pack, addProps, Field, decals, paintTex, fxMat, edgeRing } from './lib.js';
import * as kit from './kit.js';

const PLOTS = 18, W = TAU / PLOTS;
const at = (a, r, o = {}) => ({ x: Math.sin(a) * r, z: Math.cos(a) * r, ry: a + Math.PI, ...o });   // on the ring, facing the middle
const local = (k, x, y) => { const a = k * W; return [Math.sin(a) * y + Math.cos(a) * x, Math.cos(a) * y - Math.sin(a) * x]; };  // plot space (x sideways, y outward) -> world
const hills = (x, z, r) => { if (r < 100) return 0; const k = Math.min(1, (r - 100) / 60), a = Math.atan2(x, z), road = Math.exp(-Math.pow((Math.PI - Math.abs(a)) * 5, 2)); return k * k * (3 - 2 * k) * (19 + 11 * Math.sin(a * 3 + 1.3) + 8 * Math.sin(a * 7 + r * 0.02) + 5 * Math.sin(a * 13 + 2)) * (1 - 0.72 * road) + (r - 100) * 0.05; };

const GROUND = /* glsl */`
  uniform sampler2D tS; uniform float uS;
  const float PW = TAU / ${PLOTS}.;
  vec3 grass(vec2 p, float dir, float hue, float wid){ vec2 q = rot(dir) * p; float s = q.x / wid, f = abs(fract(s) - .5) - .25; float st = fill(f * wid); vec3 a = mix(vec3(.21,.43,.055), vec3(.30,.50,.06), hue), b = a * vec3(.74, .80, .72);
    vec3 c = mix(a, b, st); float n = N(p * .035).r, g = N(p * .30).g; c *= .82 + .36 * n; c *= mix(1., .86, ss(.60, .66, g)); return c; }
  float daisy(vec2 p, float cell, float dens, out float id){ vec2 i = floor(p / cell), f = p - (i + .5) * cell; vec2 o = h22(i) - .5; id = h21(i + 7.); vec2 d = f - o * cell * .7; float k = N(i * cell * .02 + .3).r; return id < dens * ss(.42, .62, k) ? length(d) : 9.; }
  vec3 slabs(vec2 q, vec2 sz, vec3 c){ vec2 g = q / sz; g.x += .5 * mod(floor(g.y), 2.); vec2 i = floor(g), f = (fract(g) - .5) * sz; float e = box2(f, sz * .5); float h = h21(i); c *= .90 + .2 * h; return mix(c, c * .62, fill(-e - .055)); }
  vec3 crazy(vec2 p, vec3 a, vec3 b){ vec4 v = N(p * .042); float h = N(floor(p * .8) * .13).g; return mix(mix(a, b, ss(.35, .65, N(p * .09).r)) * (.88 + .3 * v.b), vec3(.17, .26, .06), sat(.5 - (v.a - .085) / max(fwidth(v.a), 1e-4))); }
  vec3 tarmac(vec2 p, float r, float a){ vec3 c = vec3(.165, .138, .205); float n = N(p * .02).r, g = N(p * .55).g; c *= .84 + .34 * n; c = mix(c, c * 1.35, ss(.66, .72, g)); c = mix(c, c * .78, ss(.30, .24, g));
    vec2 i = floor(p / 13. + .37), f = p - (i + .5 - .37) * 13.; float h = h21(i + 3.); if (h > .62) { vec2 q = rot(h * 9.) * (f - (h22(i) - .5) * 4.); float d = box2(q, vec2(1.2 + 2. * h, 1.1)); c = mix(c, c * .70, fill(d)); c = mix(c, c * .5, line(d, .05)); }
    float cr = N(p * .021 + .4).a; c *= 1. - .35 * sat(.5 - (cr - .012) / max(fwidth(cr), 1e-4)); return c; }
  vec3 ground(vec2 p){
    float r = length(p), a = atan(p.x, p.y); vec3 sm = texture2D(tS, p / (2. * uS) + .5).rgb; if (max(abs(p.x), abs(p.y)) > uS * .99) sm = vec3(1.);
    float cx = p.y < 0. ? abs(p.x) : 1e3, k = floor(a / PW + .5), da = a - k * PW, id = h11(k + 3.7), id2 = h11(k * 1.7 + 9.1); vec2 q = vec2(r * sin(da), r * cos(da));
    float road = min(max(13.7 - r, r - 27.), max(cx - 6.4, 13.7 - r)); vec3 paint = vec3(.92, .82, .60), c;
    if (road < 0.) {                                                                 // ---- road
      c = tarmac(p, r, a); float wear = .55 + .45 * ss(.35, .5, N(p * .17).g);
      if (r < 27.) { float dash = max(abs(r - 20.35) - .13, (abs(fract(a * 14. / TAU) - .5) - .22) * r * TAU / 14.); c = mix(c, paint, fill(dash) * wear); float sk = min(abs(length(p - vec2(8., 19.)) - 6.2), abs(length(p - vec2(8.3, 19.4)) - 7.7)); c *= 1. - .38 * ss(.45, .1, sk) * ss(.3, .6, N(p * .05).r); }
      else { float dash = max(cx - .12, abs(fract(p.y / 5.) - .5) * 5. - 1.3); c = mix(c, paint, fill(dash) * wear * step(p.y, -44.)); float z = p.y + 37.; if (abs(z) < 3.4) { float s = max(abs(fract(p.x / 1.83 + .25) - .5) * 1.83 - .46, max(abs(z) - 2.5, cx - 6.)); c = mix(c, vec3(1., .95, .80), fill(s) * (.7 + .3 * wear)); } float zz = min(abs(p.y + 33.6), abs(p.y + 40.4)); c = mix(c, paint, fill(max(zz - .12, abs(fract(p.x / 1.1) - .5) * 1.1 - .3)) * wear); }
      if (r > 26. || r < 27.) c = mix(c, vec3(.95, .62, .06), (line(road + .75, .07) + line(road + 1.1, .07)) * wear * .9);
      c *= .86 + .14 * ss(0., -2.2, road);
    } else if (r < 13.7) {                                                           // ---- floral clock island
      float e = 13.7 - r; c = grass(p, .6, .55, 1.7);
      if (e < .55) { c = vec3(.72, .60, .47) * (.93 + .14 * step(.5, fract(a * 30. / TAU))); c = mix(c, c * .6, fill(abs(fract(a * 30. / TAU) - .5) * r * TAU / 30. - .04)); }
      float bed = abs(r - 10.3) - 1.05; if (bed < .16) c = bed > 0. ? vec3(.85, .74, .58) : vec3(.20, .095, .055) * (.75 + .5 * N(p * .4).g);
      if (r < 6.6) { float rim = 6.6 - r; c = rim < .28 ? vec3(.85, .74, .58) : grass(p, 0., 1., 99.) * 1.12; float h = a * 12. / TAU + .0, hh = abs(fract(h + .5) - .5) * r * TAU / 12., q12 = mod(floor(h + .5) + 12., 3.); float mk = max(hh - (q12 < .5 ? .30 : .15), abs(r - 5.2) - (q12 < .5 ? .75 : .45)); c = mix(c, q12 < .5 ? vec3(.93, .12, .30) : vec3(.98, .84, .30), fill(mk)); }
      if (e < 1.2) c *= .8 + .2 * ss(.55, 1.2, e);
    } else if (road < 3.9) {                                                         // ---- kerb + pavement
      vec2 s = r < 40. && cx > 10.5 ? vec2(a * 29.3, r) : p.yx; if (road < .5) { c = vec3(.74, .64, .53); c = mix(c, c * .6, fill(abs(fract(s.x / 2.1) - .5) * 2.1 - 1.01 + .0 < 0. ? 1. : -1.)); c *= .9 + .15 * ss(.0, .16, road); } else c = slabs(s, vec2(1.75, 1.12), vec3(.60, .49, .42)) * (.88 + .24 * N(p * .05).r);
    } else if (r < 64.) {                                                            // ---- eighteen front gardens
      float bd = r * sin(PW * .5 - abs(da)), sd = id2 > .5 ? 1. : -1.; q.x *= sd; float ty = floor(id * 5.); float dir = k * PW + (id2 - .5) * 1.4;
      c = grass(p, dir, id2, 1.55 + id);
      if (ty == 1.) { float g = N(p * .8).g; c = vec3(.66, .50, .30) * (.74 + .5 * g); float sp = length(vec2(q.x + 1.5 + sin(q.y * .3) * 1.6, (fract(q.y / 2.4) - .5) * 2.4)); c = mix(c, vec3(.62, .55, .52) * (.9 + .2 * h11(floor(q.y / 2.4))), fill(sp - .85)); }
      else if (ty == 2.) { float w; float d = daisy(p, 1.05, .9, w); c = grass(p, dir, .1, 99.) * .98; c = mix(c, w > .42 ? vec3(1., .96, .84) : w > .2 ? vec3(1., .72, .10) : vec3(1., .34, .52), fill(d - .13)); c = mix(c, vec3(.95, .6, .05), fill(d - .05) * step(.42, w)); }
      else if (ty == 3.) { float d = length((q - vec2(-1.5, 45.)) * vec2(1., .72)) - 5.2 + .9 * (N(p * .06).r - .5); if (d < 0.) c = crazy(p, vec3(.66, .47, .34), vec3(.52, .47, .52)); c = mix(c, c * .55, line(d, .12)); }
      else if (ty == 4.) { float d = box2(q - vec2(-1.8, 45.), vec2(3.6, 6.)); if (d < 0.) { float s = abs(fract(q.x / 1.8) - .5) * 1.8; c = vec3(.21, .105, .062) * (.7 + .6 * N(p * .4).g) * (.72 + .5 * ss(.1, .7, s)); vec2 v = vec2(s, (fract(q.y / 1.25 + .5 * mod(floor(q.x / 1.8), 2.)) - .5) * 1.25); float lf = length(v) - .36 - .09 * sin(atan(v.x, v.y) * 5.); c = mix(c, mix(vec3(.16, .40, .10), vec3(.36, .55, .16), h11(floor(q.x / 1.8))), fill(lf)); c = mix(c, vec3(.55, .70, .30), fill(length(v) - .13)); } c = mix(c, vec3(.45, .26, .14), line(d, .16)); }
      float dv = abs(q.x - 5.2 - (r - 31.) * .10) - 2.35; if (dv < .2 && ty != 2.) { vec2 b = vec2(q.y, q.x); float wv = floor(b.x / 1.); c = slabs(b, vec2(.98, .46), mix(vec3(.50, .23, .15), vec3(.56, .36, .24), id2)); if (dv > 0.) c = vec3(.68, .56, .45); if (id > .8 && abs(dv + 2.35) < .5) c = grass(p, dir, id2, 9.) ; }
      float be = bd - .55; if (be < 0. && road > 4.6) { c = vec3(.19, .10, .06) * (.7 + .6 * N(p * .5).g); }
      if (r > 59.4) c = slabs(vec2(a * 61., r), vec2(1.6, 1.1), vec3(.55, .45, .39));
      { float w; float d = daisy(p + 31., 1.5, .5, w); if (ty == 0.) c = mix(c, vec3(.95, .86, .62), fill(d - .07) * .8); }
    } else if (r < 100.) { c = grass(p, k * PW, id, 2.4) * .92; if (cx < 6.4) c = tarmac(p, r, a); else if (cx < 10.3) c = slabs(p.yx, vec2(1.75, 1.12), vec3(.60, .49, .42)); }
    else { vec2 g = p * .032 + .25 * (N(p * .0016).rg - .5) * 6.; vec2 i = floor(g), f = fract(g) - .5; float h = h21(i); vec3 A = vec3(.30, .47, .07), B = vec3(.66, .50, .11), C = vec3(.17, .34, .07); c = h < .4 ? A : h < .7 ? B : C; float s = abs(fract(dot(p, vec2(sin(h * 9.), cos(h * 9.))) / 3.2) - .5); c *= .86 + .2 * ss(.2, .3, s); float e = .5 - max(abs(f.x), abs(f.y)); c = mix(c, vec3(.07, .17, .05), ss(.055, .04, e + .02 * N(p * .05).g)); if (cx < 6.4) c = tarmac(p, r, a); }
    float sh = mix(.0, 1., sm.r); c *= mix(.62, 1., sm.g);
    vec3 n = normalize(vec3(vN.x, max(vN.y, .2), vN.z)); if (r < 100.) n = vec3(0., 1., 0.);
    float cl = ss(.62, .40, N(p * .0042 + vec2(uTime * .0022, 0.)).r); sh *= mix(.72, 1., cl);                     // slow cloud shadows
    return lit(c, n, sh);
  }`;

const SKY = /* glsl */`
  uniform vec3 uSunAt;
  vec3 sky(vec3 D, float h, float az){
    float s = max(dot(D, normalize(uSunAt)), 0.);
    vec3 c = mix(vec3(1.25, .42, .07), vec3(1.25, .60, .13), ss(-.02, .08, h)); c = mix(c, vec3(1.05, .46, .22), ss(.07, .20, h)); c = mix(c, vec3(.42, .44, .56), ss(.17, .34, h)); c = mix(c, vec3(.13, .42, .70), ss(.26, .52, h)); c = mix(c, vec3(.03, .22, .58), ss(.45, 1.1, h));
    c = mix(c, vec3(1.35, .66, .12), pow(s, 5.) * .6);
    float ra = atan(D.y - normalize(uSunAt).y, dot(D.xz, vec2(-normalize(uSunAt).z, normalize(uSunAt).x)));
    float ray = ss(.1, .5, sin(ra * 18. + uTime * .05)) * ss(.72, .995, s); c += vec3(1., .62, .22) * ray * .13;
    float d = acos(min(s, 1.)); c = mix(c, vec3(1.25, .92, .52), .55 * ss(.215, .205, d)); c = mix(c, vec3(1.7, 1.25, .66), ss(.135, .128, d)); c = mix(c, vec3(3.2, 2.7, 1.7), ss(.090, .084, d));
    for (int i = 0; i < 3; i++) {                                                      // cumulus banks: three parallax layers of cut-out paper cloud
      float f = float(i), x = az + f * 1.7 + uTime * (.0016 + .0014 * f); float b = N(vec2(x * .159155, .13 + f * .31)).r; float top = (.27 - f * .075) * ss(.36, .74, b);
      float bump = abs(sin(x * 13. + b * 6.)) * .026 + abs(sin(x * 29. + f)) * .013 + abs(sin(x * 62.)) * .005; float e = top + bump * ss(.02, .12, top) - h; if (top < .02) continue;
      float m = ss(0., PX * 1.5, e); vec3 lo = mix(vec3(1.0, .46, .32), vec3(.80, .36, .46), f * .5), hi = vec3(1.18, .96, .72); vec3 k = mix(hi, vec3(1.02, .74, .54), ss(.012, .02, e)); k = mix(k, lo, ss(.045, .058, e)); k = mix(k, mix(c, vec3(1., .66, .38), .5), ss(.05, .17, e) * .85); k += vec3(.5, .25, .05) * pow(s, 6.);
      c = mix(c, k, m); }
    return c;
  }`;

export function* build(S) {
  const { root } = S, r = makeRng(11);
  S.look = mkLook({ sunDir: [0.62, 0.62, 0.42], sun: col('#ffdba0', 1.12), sky: col('#a9b8ff', 0.72), ground: col('#a0506e', 0.8), rim: '#ffd79a', rimAmt: 0.42, fog: col('#ffb060', 0.98), fogNear: 85, fogFar: 300, bend: S.bend, ink: '#2a1030' });
  S.edge = col('#ffcf6a');
  const SUNV = [0.42, 0.105, -0.9];
  // ---- houses + streetscape beyond the arena
  const semi = kit.semi(), garage = kit.garage(), car = kit.car(); yield;
  const trees = [kit.tree(0), kit.tree(2.1), kit.poplar()], items = []; const BR = ['#b8563f', '#a84a3e', '#c4694a', '#9c4a48'], RN = ['#f3dcb2', '#efc9a0', '#f7ead0', '#e8b99a'], DR = ['#e0355a', '#2f9db8', '#ffb52e', '#3f7d4e', '#7a4ac0', '#e8562a'], GR = [['#4f9440', '#6db04a'], ['#6f9a34', '#93b541'], ['#c98a2c', '#e0a63c'], ['#3f8048', '#58984e']], CR = ['#e8562a', '#3fa7c4', '#f2c230', '#7fae4a', '#c33a52', '#f3e6cc'];
  const house = (o) => { const i = { g: semi, k: [r.pick(BR), r.pick(RN), r.pick(DR), r.pick(DR)], s: r.range(0.95, 1.06), ...o }; items.push(i); };
  const tr = (o, sc = r.range(0.85, 1.25)) => { const g = r.pick(GR); const i = { g: r.pick(trees), k: g, ry: r() * 6, s: sc, mot: [0, r.range(0.5, 0.9), 0, 0.022], ...o }; items.push(i); };
  for (let k = 0; k < PLOTS; k++) { if (k === PLOTS / 2) continue; const a = k * W; house(at(a, 77.5 + r.range(-0.5, 1.5))); const s = r() < 0.5 ? 1 : -1; { const [x, z] = local(k, s * 12.1, 77); items.push({ g: garage, x, z, ry: a + Math.PI, k: [r.pick(BR), null, r.pick(DR)] }); }
    { const [x, z] = local(k, s * 12.1 + r.range(-0.4, 0.4), 67.5); const c = { g: car, x, z, ry: a + (r() < 0.5 ? 0 : Math.PI), k: [r.pick(CR)] }; items.push(c); }
    const [tx, tz] = local(k + 0.5, r.range(-1.5, 1.5), r.range(80, 86)); tr({ x: tx, z: tz }); if (r() < 0.7) { const [x, z] = local(k + 0.5, r.range(-4, 4), r.range(91, 98)); tr({ x, z }, r.range(1.2, 1.8)); } if (r() < 0.5) { const [x, z] = local(k, -s * 11.5, 66.8); tr({ x, z }, 0.6); }
    for (let i = 0; i < 3; i++) { const [x, z] = local(k, -s * (6.6 + i * 1.5), 65.6); items.push({ g: BIN, x, z, ry: a + Math.PI + r.range(-0.2, 0.2), k: [['#3f7d4e', '#3a6fb0', '#8a5a3a'][i]] }); } }
  yield;
  const near = items.filter((i) => i.g !== garage), nNear = items.length;   // everything past here lives on the hills: no ink, no shadows
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { house({ x: s * 20.5, z: -101 - i * 21, y: hills(s * 20.5, -101 - i * 21, Math.hypot(20.5, 101 + i * 21)) - 0.6, ry: -s * Math.PI / 2 }); }
  for (let i = 0; i < 46; i++) { const a = r() * TAU, q = r.range(118, 190), x = Math.sin(a) * q, z = Math.cos(a) * q; if (Math.abs(x) < 34 && z < 0) continue; const y = hills(x, z, q) - 0.8; if (i % 4 === 0) house({ x, y, z, ry: r() * TAU, s: 1.15 }); else tr({ x, y, z }, r.range(1.5, 2.6)); }
  { const x = -62, z = -138, y = hills(x, z, Math.hypot(x, z)) - 0.5; items.push({ g: CHURCH(), x, y, z, ry: 0.5, s: 1.5 }); }
  const gNear = pack(near); addProps(root, gNear, { thick: 0.075 }); yield;
  addProps(root, pack(items.slice(nNear)), { outline: false }); yield;
  // ---- street furniture: lamps, bunting, belisha beacons, washing lines, signs
  const st = [], lamp = kit.lamp(), LR = 63, NL = 18; for (let k = 0; k < NL; k++) { if (k === 9) continue; const a = (k + 0.5) * W; st.push({ g: lamp, ...at(a, LR) }); } st.push({ g: lamp, ...at(8.35 * W, LR) }, { g: lamp, ...at(9.65 * W, LR) });
  const bel = kit.belisha(); for (const s of [-1, 1]) for (const z of [-33, -41]) st.push({ g: bel, x: s * 7.4, z });
  const wash = kit.washing(); for (const k of [2, 6, 12, 16]) { const [x, z] = local(k + 0.48, 0, 68.5); st.push({ g: wash, x, z, ry: k * W + Math.PI + 0.1 }); }
  st.push(...items.filter((i) => i.g === garage)); const pb = kit.postbox(), ph = kit.phonebox(); { const [x, z] = local(8, 8.6, 62.4); st.push({ g: pb, x, z, ry: 8 * W + Math.PI }); const [u, v] = local(10, -8.6, 63); st.push({ g: ph, x: u, z: v, ry: 10 * W + Math.PI }); }
  { const flag = FLAGS(), CC = ['#ff2e88', '#ffe14d', '#2ec4ff', '#fff6e0', '#ff7a2e', '#5fd068']; let n = 0; for (let k = 0; k < NL; k++) { const a0 = (k - 0.5) * W, a1 = (k + 0.5) * W; const M = 12; for (let i = 0; i < M; i++) { const t = (i + 0.5) / M, a = a0 + (a1 - a0) * t, rr = LR - Math.sin(t * Math.PI) * 0.6, y = 7.1 - Math.sin(t * Math.PI) * 1.7; st.push({ g: flag, ...at(a, rr), y, k: [CC[n++ % 6]], sx: (W * LR) / M / 1.8, mot: [0, 2.6, 0, 0.16] }); } } }
  const gSt = pack(st); addProps(root, gSt, { thick: 0.05 }); yield;
  // ---- boundary hedge on a brick kerb (r 61)
  const hb = kit.hedgeBlob(), hi = []; const NH = 190; for (let i = 0; i < NH; i++) { const a = (i / NH) * TAU; if (Math.abs(a - Math.PI) < 0.115) continue; hi.push({ g: hb, ...at(a, 61.7 + r.range(-0.12, 0.12)), ry: a, k: [r.pick(['#4c8f3a', '#5aa043', '#458836', '#67ab48'])], sx: 0.95, sy: r.range(0.86, 1.1) }); }
  const gHi = pack(hi); addProps(root, gHi, { thick: 0.06 }); yield;
  // ---- knee-high, squashable garden life
  const fl = [], fe = [], tu = []; const FC = ['#ff4f9a', '#ffd23e', '#ffffff', '#ff7a3a', '#b98aff', '#ff3b52'];
  for (let i = 0; i < 84; i++) { const a = (i / 84) * TAU, ring = i % 3; fl.push({ x: Math.sin(a) * (9.6 + ring * 0.7), z: Math.cos(a) * (9.6 + ring * 0.7), ry: r() * 6, s: r.range(0.85, 1.1), c: FC[ring === 1 ? 1 : ring === 0 ? 0 : 4] }); }
  for (let k = 0; k < PLOTS; k++) { for (const s of [0]) { const a = (k + 0.5) * W; if (k === 8 || k === 9) continue; const hedge = k % 3 === 1; for (let q = 35; q < 59; q += hedge ? 1.5 : 3.05) { const o = { ...at(a, q + 1.5), ry: a + Math.PI / 2, y: 0 }; if (!hedge) fe.push(o); else if (r() < 0.8) fl.push({ x: o.x, z: o.z, ry: r() * 6, s: r.range(0.9, 1.35), c: r.pick(FC) }); } }
    if (k !== 9) for (let i = 0; i < 6; i++) { const [x, z] = local(k, r.range(-6, 6), r.range(35, 57)); if (Math.hypot(x, z) > 58 || (z < 0 && Math.abs(x) < 12)) continue; (r() < 0.45 ? fl : tu).push({ x, z, ry: r() * 6, s: r.range(0.8, 1.3), c: r.pick(FC) }); } }
  for (let i = 0; i < 26; i++) { const a = r() * TAU, q = r.range(1, 8.6); tu.push({ x: Math.sin(a) * q, z: Math.cos(a) * q, ry: r() * 6, s: r.range(0.6, 1) }); }
  S.fields.push(new Field(root, kit.flowers(), fl, { whiteTint: true, flat: 0.15 }), new Field(root, kit.fence(), fe, { outline: true, thick: 0.035, flat: 0.1, reach: 1.9 }), new Field(root, kit.tuft(), tu.map((t) => ({ ...t, c: null })), { flat: 0.2 })); yield;
  // ---- ponds, manholes, clock hands, garden clutter (flat or tiny)
  const cl = []; for (const k of [4, 13]) { const [x, z] = local(k, -1.5, 43); cl.push({ g: POND(r), x, z, ry: k }); } const mh = merge([cyl(0.75, 0.75, 0.05, '#6f6480', 16).at(0, 0, 0), torus(0.72, 0.07, '#3d3450', 4, 16).rot(Math.PI / 2, 0, 0).at(0, 0.02, 0), box(0.9, 0.06, 0.12, '#4a4060').at(0, 0.01, -0.25), box(0.9, 0.06, 0.12, '#4a4060').at(0, 0.01, 0.1)]); for (const [x, z] of [[17, 11], [-12, 19], [-20, -9], [3, -30], [16, -14]]) cl.push({ g: mh, x, z, ry: x });
  cl.push({ g: merge([box(0.42, 0.16, 4.6, '#fff6e0').at(0, 0.1, 2.0), cone(0.55, 0.9, '#fff6e0', 3).rot(Math.PI / 2, 0, 0).scl(1, 0.3, 1).at(0, 0.1, 4.5)]), x: 0, z: 0, ry: TAU * (2 / 60) }, { g: merge([box(0.6, 0.18, 2.9, '#ff2e88').at(0, 0.14, 1.2), cone(0.7, 0.9, '#ff2e88', 3).rot(Math.PI / 2, 0, 0).scl(1, 0.3, 1).at(0, 0.14, 2.9), cyl(0.5, 0.5, 0.26, '#ffcf5a', 12).at(0, 0.14, 0)]), x: 0, z: 0, ry: TAU * (3 + 2 / 60) / 12 });
  { const [x, z] = local(1, -2, 50); cl.push({ g: merge([torus(2.3, 0.42, '#38b6ff', 7, 20).rot(Math.PI / 2, 0, 0).at(0, 0.35, 0), torus(2.3, 0.36, '#fff6e0', 7, 20).rot(Math.PI / 2, 0, 0).at(0, 0.8, 0), cyl(2.2, 2.2, 0.1, '#8fe6ff', 18).lit(0.3).at(0, 0.62, 0), torus(0.45, 0.16, '#ffd23e', 6, 12).rot(Math.PI / 2, 0, 0).at(0.7, 0.75, 0.4)]), x, z }); }
  { const [x, z] = local(15, -2.5, 48); cl.push({ g: merge([torus(0.9, 0.12, '#3fae5a', 5, 18).rot(Math.PI / 2, 0, 0).at(0, 0.12, 0), torus(0.75, 0.12, '#3fae5a', 5, 18).rot(Math.PI / 2, 0, 0).at(0.1, 0.3, 0), torus(0.8, 0.12, '#35994e', 5, 18).rot(Math.PI / 2, 0, 0).at(-0.06, 0.48, 0)]), x, z }); }
  { const [x, z] = local(5, -2, 54); for (let i = 0; i < 3; i++) cl.push({ g: merge([torus(0.55, 0.06, '#fff', 5, 12, Math.PI).at(0, 0, 0)]), x: x + i * 1.6, z: z + i * 1.1, ry: 0.5 * i }); cl.push({ g: merge([sph(0.3, '#ff3b52', 10, 7).at(0, 0.3, 0)]), x: x + 1, z: z + 2 }, { g: merge([sph(0.3, '#2e9bff', 10, 7).at(0, 0.3, 0)]), x: x + 2.6, z: z + 0.4 }); }
  { const [x, z] = local(11, -2.2, 49); cl.push({ g: merge([sph(0.55, '#fff', 12, 8).at(0, 0.55, 0), ico(0.3, '#241a30').at(0, 0.85, 0.25), ico(0.25, '#241a30').at(0.4, 0.45, 0.2)]), x, z }); }
  addProps(root, pack(cl), { thick: 0.04 });
  // ---- painted lettering + chalk
  const tx = paintTex(1024, 512, (x) => { x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff2d2'; x.font = '150px "Luckiest Guy"'; x.save(); x.scale(1, 1.5); x.fillText('SLOW', 256, 88); x.restore(); x.font = '64px "Luckiest Guy"'; x.fillText('NO BALL GAMES', 256, 330); x.font = '58px "Luckiest Guy"'; x.fillText('NAN PARKING ONLY', 256, 440); const C = ['#ff8fc0', '#9fe8ff', '#ffe98a']; x.lineWidth = 7; x.font = '52px "Bangers"'; const sq = [[0, 0], [1, 0], [2, -0.5], [2, 0.5], [3, 0], [4, -0.5], [4, 0.5], [5, 0]]; sq.forEach(([a, b], i) => { x.strokeStyle = x.fillStyle = C[i % 3]; x.strokeRect(540 + a * 78, 90 + b * 78, 74, 74); x.fillText(String(i + 1), 577 + a * 78, 130 + b * 78); }); x.strokeStyle = '#ffe98a'; x.beginPath(); x.arc(620, 340, 48, 0, 7); x.stroke(); for (let i = 0; i < 9; i++) { const a = i * 0.698; x.beginPath(); x.moveTo(620 + Math.cos(a) * 60, 340 + Math.sin(a) * 60); x.lineTo(620 + Math.cos(a) * 82, 340 + Math.sin(a) * 82); x.stroke(); } x.strokeStyle = '#ff8fc0'; x.beginPath(); x.arc(860, 330, 40, 0, 7); x.moveTo(860, 370); x.lineTo(860, 450); x.moveTo(815, 400); x.lineTo(905, 400); x.moveTo(860, 450); x.lineTo(825, 495); x.moveTo(860, 450); x.lineTo(895, 495); x.stroke(); x.fillStyle = '#ff8fc0'; x.font = '44px "Bangers"'; x.fillText('NAN', 950, 340); });
  const q = [{ x: 0, z: -29.5, w: 7, h: 4.6, u: [0, 0, 512, 260], ry: 0 }, { x: 13.5, z: 15.5, w: 5.2, h: 2.9, u: [0, 0, 512, 260], ry: Math.atan2(13.5, 15.5) }, { x: Math.sin(-1.9) * 29.6, z: Math.cos(-1.9) * 29.6, w: 9.5, h: 5, u: [512, 20, 1024, 240], ry: -1.9 + Math.PI / 2 * 0 }, { x: Math.sin(1.25) * 29.4, z: Math.cos(1.25) * 29.4, w: 7, h: 3, u: [530, 270, 1024, 505], ry: 1.25 }, { x: Math.sin(-0.9) * 24.6, z: Math.cos(-0.9) * 24.6, w: 8.5, h: 1.25, u: [0, 400, 512, 478], ry: -0.9 }];
  const dm = new THREE.Mesh(decals(q, 1024, 512), fxMat('uniform sampler2D t; void main(){ vec4 k = texture2D(t, vUv); float g = ss(.30, .52, N(vL.xz * .22).g); vec3 c = lit(k.rgb * k.rgb, vec3(0., 1., 0.), 1.); gl_FragColor = vec4(c, k.a * mix(.45, .95, g)); }', { t: tx }, { additive: false })); dm.renderOrder = 1; dm.frustumCulled = false; root.add(dm); yield;
  // ---- ground (after shadows exist)
  const sh = bakeShadow(S.renderer, [new THREE.Mesh(gNear), new THREE.Mesh(gSt), new THREE.Mesh(gHi), ...S.fields.map((f) => f.mesh)], [0.80, 0.36, -0.30], 104, 2048, 1.5); yield;
  S.ground = groundMesh(GROUND, { tS: sh.texture, uS: 104 }, { R: 300, segs: 160, step: 3, inner: 72, height: hills }); root.add(S.ground); S.clip = 215;
  // ---- sky, clouds, balloon
  S.sky = skyMesh(SKY, { uSunAt: new THREE.Vector3(...SUNV).normalize() });
  const far = new THREE.Group(); root.add(far); const ci = [], cg = [kit.cloud(1), kit.cloud(2), kit.cloud(3)]; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + r.range(-0.2, 0.2), d = r.range(170, 230); ci.push({ g: cg[i % 3], x: Math.sin(a) * d, z: Math.cos(a) * d, y: r.range(38, 74), ry: a + Math.PI, s: r.range(1.1, 2.1), mot: [1.2, 0.4, 0, 0] }); }
  addProps(far, pack(ci), { sky: true, outline: false, fog: [150, 520], frag: [['vec3 amb = mix(uGround, uSky, n.y*.5+.5);', 'vec3 amb = mix(vec3(1.05, .50, .42), vec3(1.0, .84, .70), smoothstep(-.35, .35, n.y));'], ['c += uRim * rim * uRimAmt * (.4 + .6*base);', 'c = min(c, vec3(1.12, .98, .84)) + vec3(.35, .18, .05) * rim;']] });
  const bal = new THREE.Group(); far.add(bal); addProps(bal, pack([{ g: kit.balloon(), mot: [0.8, 0.5, 0.05, 0.03] }]), { sky: true, thick: 0.10, fog: [140, 600] }); bal.scale.setScalar(2.2);
  // garden boundary shimmer (only visible close up): dandelion fluff + warm motes
  const NM = 90, mg = new THREE.InstancedBufferGeometry(); { const pg = new THREE.PlaneGeometry(1, 1); mg.index = pg.index; mg.setAttribute('position', pg.attributes.position); mg.setAttribute('uv', pg.attributes.uv); mg.setAttribute('normal', pg.attributes.normal); const s = new Float32Array(NM * 4); for (let i = 0; i < NM * 4; i++) s[i] = r(); mg.setAttribute('sd', new THREE.InstancedBufferAttribute(s, 4)); mg.instanceCount = NM; }
  const mo = new THREE.Mesh(mg, fxMat('void main(){ float d = length(vUv - .5); gl_FragColor = vec4(vec3(1.25, .85, .35) * ss(.5, .12, d) * vK, 1.); }', {}, { vdecl: 'attribute vec4 sd; varying float vK;', vert: `float tt = uTime * (.25 + sd.w * .3); vec3 o = vec3((fract(sd.x + tt * .021) - .5) * 60., .4 + sd.y * 6. + sin(tt * 2. + sd.z * 40.) * .5, (fract(sd.z + tt * .013) - .5) * 60.); o.xz += uFocus.xz - mod(uFocus.xz, 60.) ; o.xz = uFocus.xz + mod(o.xz - uFocus.xz + 30., 60.) - 30.; vK = .45 + .55 * sin(uTime * 2. + sd.x * 60.); vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); p = o + (R * position.x + Up * position.y) * (.07 + .10 * sd.w);` })); mo.frustumCulled = false; mo.renderOrder = 6; root.add(mo);
  S.update = (view) => { const p = view.G.player; far.position.set(p.x * 0.85, 0, p.z * 0.85); const t = view.t; bal.position.set(-58 + Math.sin(t * 0.05) * 14, 33 + Math.sin(t * 0.21) * 2, -118 + Math.cos(t * 0.05) * 6); };
}
const BIN = merge([box(1.15, 1.75, 1.15, '#ff00ff').at(0, 1.05, 0), box(1.3, 0.2, 1.35, '#ff00ff').at(0, 2.02, 0.02), box(0.9, 0.12, 0.14, '#241a30').at(0, 1.95, -0.7), cyl(0.2, 0.2, 1.1, '#241a30', 8).rot(0, 0, Math.PI / 2).at(0, 0.2, -0.5), box(0.7, 0.5, 0.05, '#fff6e0').at(0, 1.2, 0.6)]);
const FLAGS = () => merge([box(1.8, 0.05, 0.05, '#fff6e0').at(0, 0, 0), kit.raw([-0.55, -0.02, 0.02, 0, -1.25, 0.02, 0.55, -0.02, 0.02, 0.55, -0.02, -0.02, 0, -1.25, -0.02, -0.55, -0.02, -0.02], '#ff00ff')]);
const CHURCH = () => merge([box(8, 7, 16, '#cdb99a').at(0, 3.5, 0), box(5, 15, 5, '#d8c6a6').at(0, 7.5, 10), cone(3.9, 14, '#6d6a8a', 4).rot(0, Math.PI / 4, 0).at(0, 22, 10), box(9, 0.6, 17, '#8d6a62').rot(0, 0, 0).at(0, 7.2, 0), cone(6.6, 5, '#a0564a', 4).rot(0, Math.PI / 4, 0).scl(0.95, 1, 1.9).at(0, 9.5, 0), cyl(1, 1, 0.3, '#fff6e0', 14).rot(Math.PI / 2, 0, 0).lit(0.4).at(0, 12, 12.6)]);
const POND = (r) => { const p = [cyl(3.1, 3.1, 0.06, '#3f9fb8', 20).lit(0.25).at(0, 0.0, 0), cyl(2.2, 2.2, 0.06, '#2b7fa6', 18).lit(0.2).at(-0.2, 0.02, 0.1)]; for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU; p.push(ico(0.5 + 0.18 * r(), i % 3 ? '#b9a596' : '#9a8792').scl(1.1, 0.6, 0.9).at(Math.sin(a) * 3.15, 0.12, Math.cos(a) * 3.15)); } for (const [x, z, s] of [[-1.2, 0.8, 0.6], [0.9, -1.1, 0.75], [1.3, 1, 0.45]]) p.push(cyl(s, s, 0.05, '#5fb04a', 10).at(x, 0.08, z)); p.push(ico(0.28, '#ff9ecb').at(-1.2, 0.28, 0.8)); for (const [x, z] of [[0.2, 0.9], [-0.5, -0.9]]) p.push(sph(0.2, '#ff7a1e', 7, 5).scl(1, 0.3, 2.2).at(x, 0.08, z)); return merge(p); };
