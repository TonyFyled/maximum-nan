// STAGE 2: Planet Earth. She is standing on it. Continents, weather, a day and a night, and a very small Britain.
import * as THREE from 'three';
import { makeRng, TAU, damp } from '../../core/rng.js';
import { box, sph, ico, cyl, cone, torus, extrude, merge } from '../geo.js';
import { mkLook, col, groundMesh, skyMesh, bakeMap, readMap, bakeShadow, pack, addProps, Field, decals, paintTex, fxMat, edgeRing, patch, smooth } from './lib.js';
import { toon } from '../materials.js';

const MS = 170;
const GEO = (l) => l.map(([lo, la]) => new THREE.Vector2((lo + 3.0) * 0.6 * 2.15, -(la - 54.3) * 2.15));
const GB = GEO([[-5.7, 50], [-5.2, 49.95], [-4.1, 50.3], [-3.6, 50.2], [-3.4, 50.6], [-2.4, 50.5], [-1.3, 50.65], [-0.1, 50.8], [1, 50.9], [1.45, 51.15], [1.4, 51.4], [0.5, 51.45], [1.3, 51.85], [1.8, 52.5], [1.3, 52.95], [0.2, 52.8], [0.35, 53.2], [0.1, 53.6], [-0.1, 54.1], [-1.1, 54.65], [-1.4, 55], [-2, 55.8], [-3.2, 55.95], [-2.6, 56.3], [-2.05, 57.15], [-1.75, 57.55], [-2.1, 57.7], [-4.1, 57.5], [-3.05, 58.55], [-5, 58.6], [-5.4, 57.9], [-6.2, 57.3], [-6.2, 56.4], [-5.7, 55.3], [-4.7, 55.6], [-5, 54.7], [-3.3, 54.95], [-3.3, 54.1], [-3.1, 53.4], [-4.6, 53.35], [-4.7, 52.8], [-4.05, 52.4], [-5.3, 51.9], [-4.2, 51.6], [-3.1, 51.35], [-2.7, 51.6], [-4.1, 51.2], [-5.1, 50.45]]);
const IE = GEO([[-10, 51.6], [-8.3, 51.8], [-6.4, 52.2], [-6.1, 53.3], [-5.6, 54.4], [-6.2, 55.2], [-7.4, 55.3], [-8.4, 54.9], [-8.2, 54.4], [-10, 54.2], [-9.6, 53.4], [-9.4, 52.9], [-10.2, 52.2]]);

const NIGHT = 'float night(vec2 p){ return smoothstep(-13., -31., p.x * .94 + p.y * .34 + 6. * sin(p.y * .05)); }';
const BAKE = /* glsl */`
  uniform vec2 uGB[${GB.length}]; uniform vec2 uIE[${IE.length}]; uniform float uS;
  float gn(vec2 p){ vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 a = h22(i) * 2. - 1., b = h22(i + vec2(1., 0.)) * 2. - 1., c = h22(i + vec2(0., 1.)) * 2. - 1., d = h22(i + 1.) * 2. - 1.; return mix(mix(dot(a, f), dot(b, f - vec2(1., 0.)), u.x), mix(dot(c, f - vec2(0., 1.)), dot(d, f - 1.), u.x), u.y); }
  #define POLY(NAME, A, CNT) float NAME(vec2 p){ float d = dot(p - A[0], p - A[0]), s = 1.; for (int i = 0; i < CNT; i++) { vec2 a = A[i], b = i == 0 ? A[CNT - 1] : A[i - 1]; vec2 e = b - a, w = p - a, q = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.); d = min(d, dot(q, q)); bvec3 c = bvec3(p.y >= a.y, p.y < b.y, e.x * w.y > e.y * w.x); if (all(c) || all(not(c))) s = -s; } return s * sqrt(d); }
  POLY(sdGB, uGB, ${GB.length}) POLY(sdIE, uIE, ${IE.length})
  vec4 bake(vec2 uv){ vec2 p = (uv - .5) * 2. * uS; vec2 w = vec2(gn(p * .021 + 3.1), gn(p * .021 + 9.7)); vec2 o = vec2(41.3, 7.7);
    float dt = .5 * gn(p * .30 + 5.) + .30 * gn(p * .62) + .16 * gn(p * 1.3);
    float h = gn(p * .026 + w * .9 + o) * 1.1 + .52 * gn(p * .055 + w * 1.4 + 2.) + .26 * gn(p * .12 + w) + .13 * dt; h = h * 1.5 + .05; h -= .5 * ss(105., 150., length(p)) * 0.;
    float e = length((p - vec2(-1.5, 0.)) * vec2(1.05, .86)); h = mix(-.42 + .06 * dt, h, ss(12.5, 21., e)); if (e < 20.) { float b = min(sdGB(p), sdIE(p)); h = max(h, -b * .16 + .045 * dt); }
    float m = gn(p * .030 + 60. + w * .6) * 1.4 + .35 * gn(p * .10 + 11.); m -= .25 * abs(p.y) / 100.;
    vec2 g = vec2(dFdx(h), dFdy(h)) * ${(2048 / (2 * MS)).toFixed(4)}; float sh = dot(g, normalize(vec2(-.8, -.5))); return vec4(h, m, sh, dt); }`;

const GROUND = /* glsl */`
  uniform sampler2D tM; uniform float uMS, uR; uniform float uBend; uniform vec3 uFocus; ${NIGHT}
  vec3 ground(vec2 p){
    vec4 m = texture2D(tM, p / (2. * uMS) + .5); vec4 n4 = N(p * .11), n5 = N(p * .023 + .31); float h = m.r + (n4.g - .5) * .028; float r = length(p); float w = max(fwidth(m.r), 1e-4) * .8;
    #define ST(t) sat((h - (t)) / w + .5)
    vec3 c; float nt = night(p), wave = uTime * .35;
    if (h < .06) {                                                                  // ---- ocean: stepped like a printed globe, foam lines rolling in
      float nn = (n5.r - .5) * .10; vec3 O0 = vec3(.012, .105, .36), O1 = vec3(.014, .160, .455), O2 = vec3(.016, .255, .55), O3 = vec3(.055, .47, .62);
      c = mix(O0, O1, ss(-.02, .02, h + nn + .46)); c = mix(c, O2, ss(-.012, .012, h + nn * .6 + .24)); c = mix(c, O3, ss(-.006, .006, h + nn * .25 + .085));
      float f = fract(h * 9. - wave * .30 + n4.r * .5); float band = ss(-.24, -.03, h); float fl = ss(.055, .02, abs(f - .5)) * band * ss(.35, .55, n4.g + .12); c = mix(c, vec3(.62, .92, .98), fl * .75);
      float glx = ss(.62, .66, N(p * vec2(.05, .11) + vec2(uTime * .006, 0.)).r * .55 + N(p * vec2(.12, .21) - vec2(uTime * .01, 0.)).g * .45); c = mix(c, c * 1.35 + vec3(.01, .05, .07), glx * .7);
      vec2 g = vec2(atan(p.x, p.y) * 24. / TAU, r / 12.); float lat = min(abs(fract(g.x) - .5) * r * TAU / 24., abs(fract(g.y) - .5) * 12.); c = mix(c, c * 1.5 + .03, line(lat, .035) * .45 * ss(5., 9., r));
    } else c = vec3(0.);
    if (h > -.03) {                                                                 // ---- land
      float mo = m.g + (n5.g - .5) * .3; vec3 G0 = vec3(.27, .52, .10), G1 = vec3(.13, .38, .075), D0 = vec3(.86, .56, .22), D1 = vec3(.70, .38, .15), H = vec3(.46, .42, .17), R = vec3(.37, .28, .27), SN = vec3(.86, .93, 1.05);
      float dry = ss(-.02, .02, -.20 - mo), wet = ss(-.015, .015, mo - .10); vec3 L = mix(G0, G1, wet); L = mix(L, mix(D0, D1, ss(.45, .5, n4.r + n5.g * .3)), dry);
      L = mix(L, L * 1.14, ss(.50, .53, n4.r)); L = mix(L, H, ss(-.02, .02, h - .50 + (n5.r - .5) * .2) * (1. - dry * .8)); L = mix(L, R, ss(-.02, .02, h - .66 + (n4.r - .5) * .16)); L = mix(L, SN, ss(-.012, .012, h - .80 + (n4.r - .5) * .16));
      float ice = ss(-.05, .05, -p.y - 88. + n5.r * 40. - 16.); L = mix(L, SN * .95, ice); L *= 1. + clamp(m.b * 1.8, -.26, .22);
      vec3 sand = mix(vec3(.93, .74, .42), SN, ice); L = mix(sand, L, ST(.045)); float sf = .010 + .008 * sin(wave * 2. + n4.r * 9.); L = mix(vec3(.88, .98, 1.02), L, ST(sf)); c = mix(c, L, ST(0.)); c *= mix(1., .80, ss(-.045, -.0, h) * (1. - ST(.0)) * .0); }
    vec2 d = p - uFocus.xz; vec3 nb = normalize(vec3(2. * uBend * d.x, 1., 2. * uBend * d.y)); vec3 V = -VD;
    float cl = ss(.565, .60, N(p * .0125 + vec2(uTime * .0011, uTime * .0004)).r * .75 + N(p * .045 - vec2(uTime * .002, 0.)).r * .25); c *= mix(1., .70, cl * .8);
    float nl = dot(nb, uSun); c *= mix(uGround * .5, uSky * .62 + uSunCol * .86, ss(-.35, .72, nl));
    vec3 hv = normalize(V + uSun); if (h < 0.) { float sp = dot(nb, hv) + (n4.g - .5) * .035; c += uSunCol * (ss(.982, .986, sp) * .20 + ss(.993, .995, sp) * .45) * (1. - nt); }
    if (nt > .002) { vec3 nc = c * vec3(.13, .17, .42) + vec3(.004, .010, .050); if (h > .01) { nc += vec3(.012, .020, .050); vec2 q = p * 1.55, i = floor(q), f = q - i - .5; float den = ss(.48, .70, N(p * .028 + .6).r + .16 * ss(.3, .05, h)); float hs = h21(i); float dt = length(f - (h22(i) - .5) * .55); nc += vec3(1.7, .88, .26) * ss(.22, .08, dt) * step(1. - den * .85, hs); nc += vec3(.9, .40, .09) * ss(.55, .0, dt) * step(1. - den * .85, hs) * .22; float ed = N(p * .017).a; nc += vec3(1.1, .52, .14) * ss(.075, .0, ed) * den * .30; } c = mix(c, nc, nt); }
    c += vec3(1., .36, .10) * exp(-pow((nt - .35) * 5., 2.)) * .05;
    float fr = pow(1. - sat(dot(V, nb)), 3.); c = mix(c, vec3(.16, .62, 1.05), sat(fr * 1.05) * .92 * (.25 + .75 * ss(12., 55., length(vW - cameraPosition)))); FOGK = 0.;
    float rg = r - uR; c = mix(c, vec3(.75, 1.05, 1.15), fill(max(abs(rg) - .14, abs(fract(atan(p.x, p.y) * 90. / TAU + uTime * .1) - .5) * uR * TAU / 90. - 1.3)) * .9); c += vec3(.10, .55, .75) * exp(-abs(rg) * 1.6) * .35;
    return c;
  }`;

const STARS = /* glsl */`
  vec3 stars(vec3 D, float dens){ vec3 c = vec3(0.); for (int k = 0; k < 2; k++) { float s = k == 0 ? 34. : 78.; vec3 q = D * s, i = floor(q); float h = h21(i.xy + i.z * 17.3 + float(k) * 9.); if (h > dens) { vec3 o = vec3(h22(i.xy + i.z * 3.1), h21(i.yz + 5.7)) - .5; float d = length(q - i - .5 - o * .5); float tw = .65 + .35 * sin(uTime * (1. + 3. * fract(h * 91.)) + h * 400.); vec3 t = mix(vec3(.65, .82, 1.25), vec3(1.25, .92, .66), fract(h * 57.)); c += t * tw * (k == 0 ? ss(.13, .03, d) * 1.7 + ss(.32, .0, d) * .16 : ss(.16, .05, d) * .75); } } return c; }`;
const SKY = /* glsl */`
  ${STARS}
  vec3 sky(vec3 D, float h, float az){
    vec3 c = vec3(.006, .010, .040); vec3 ax = normalize(vec3(.35, .55, .76)); float mw = dot(D, ax); float band = exp(-mw * mw * 9.); vec4 a = N(vec2(az * .159155 * 2., EL * .55 + .2)), b = N(vec2(az * .159155 * 5., EL * 1.5));
    c += band * mix(vec3(.05, .035, .22), vec3(.34, .10, .34), ss(.35, .75, a.r)) * (.30 + .9 * ss(.40, .85, a.r * .6 + b.r * .4)); c += band * vec3(.10, .30, .55) * ss(.55, .85, b.r) * .4;
    c += stars(D, .80 - band * .10) * ss(.02, .16, h);
    float sunside = .5 + .5 * sin(az - .15); vec3 atm = mix(vec3(.05, .30, 1.0), vec3(.35, .95, 1.35), sunside);
    float H = max(h, 0.); c += atm * (exp(-H * 26.) * 1.15 + exp(-H * 9.) * .34) * (.35 + .75 * sunside); c = mix(c, vec3(.95, 1.45, 1.6) * (.45 + .75 * sunside), exp(-H * 95.) * .8);
    c += vec3(1.5, .70, .22) * exp(-abs(az - 1.35) * 2.2) * exp(-H * 14.) * .9;
    for (int i = 0; i < 3; i++) {                                                      // aurora: three curtains of vertical rays over the pole
      float f = float(i), t = uTime * (.05 + .02 * f), x = az + .22 * sin(az * 3. + t * 2. + f * 2.) ; float pr = ss(.42, .66, N(vec2(x * .159155 + f * .37 + t * .05, .21 + f * .2)).r) * ss(2.3, .7, abs(az + .25 * f)); if (pr < .01) continue;
      float base = .055 + .045 * f + .035 * sin(x * 4. + t * 3. + f) + .02 * sin(x * 11. - t * 4.); float v = (h - base) / (.26 + .06 * f); float ray = N(vec2(x * 1.9 + t * .10, .5 + f * .1)).g; ray = .30 + 1.1 * ss(.35, .75, ray); float I = ss(-.03, .025, v) * exp(-max(v, 0.) * 3.2) * ray * pr;
      c += I * mix(vec3(.08, 1.25, .52), vec3(.85, .16, 1.0), ss(.0, .75, v)) * (.85 - .18 * f); }
    return c;
  }`;

export function* build(S) {
  const { root } = S, r = makeRng(303);
  S.look = mkLook({ sunDir: [0.74, 0.62, 0.32], sun: col('#fff0d2', 1.08), sky: col('#8fd0ff', 0.74), ground: col('#34409a', 0.8), rim: '#8ff0ff', rimAmt: 0.6, fog: col('#2f9cf0', 0.92), fogNear: 52, fogFar: 128, bend: S.bend, ink: '#0a1238' });
  S.edge = col('#7fe9ff'); S.clip = 150;
  const uv = { uGB: GB, uIE: IE, uS: MS }, map = bakeMap(S.renderer, BAKE, 2048, uv); yield;
  const small = bakeMap(S.renderer, BAKE, 256, uv), rd = readMap(S.renderer, small), H = (x, z) => rd(x / (2 * MS) + 0.5, z / (2 * MS) + 0.5, 0), Mo = (x, z) => rd(x / (2 * MS) + 0.5, z / (2 * MS) + 0.5, 1); small.dispose(); yield;
  const nightFix = { vert: [], frag: [['varying vec3 vN, vCol, vW;', `varying vec3 vN, vCol, vW; ${NIGHT}`], ['c += em;', 'c *= mix(vec3(1.), vec3(.20, .26, .62), night(vW.xz)); c += em * mix(.35, 1., night(vW.xz));']] };
  const mat = () => patch(toon({ vertexColors: true, glow: true }), nightFix);
  // ---- scatter from the baked height map
  const mt = [], fo = [], ci = [], py = [], ice = [];
  for (let i = 0; i < 9000; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 104, x = Math.sin(a) * q, z = Math.cos(a) * q, h = H(x, z), m = Mo(x, z), brit = Math.hypot(x, z) < 13; const far = (l, d) => l.every((o) => Math.hypot(o.x - x, o.z - z) > d);
    if (h > 0.62 && mt.length < 210) { if (far(mt, 1.7)) mt.push({ x, z, ry: r() * 6, s: r.range(0.75, 1.25) * (q > 63 ? 1.7 : 1) }); }
    else if (h > 0.1 && h < 0.55 && m > 0.12 && fo.length < 420) { if (far(fo, 1.1)) fo.push({ x, z, ry: r() * 6, s: r.range(0.7, 1.15), c: r.pick(['#ffffff', '#d6ffb0', '#b8f0c8']) }); }
    else if (h > 0.03 && h < 0.30 && !brit && ci.length < 90 && r() < 0.3) { if (far(ci, 5)) ci.push({ x, z, ry: r() * 6, s: r.range(0.7, 1.1) }); }
    else if (h > 0.12 && h < 0.6 && m < -0.26 && py.length < 7) { if (far(py, 9)) py.push({ x, z, ry: 0.5, s: r.range(0.8, 1.2) }); }
    else if (h < -0.3 && z < -48 && ice.length < 26) { if (far(ice, 6)) ice.push({ x, z, ry: r() * 6, s: r.range(0.5, 1.2) }); } }
  mt.push({ x: -2.6, z: -5.2, s: 0.55 }, { x: -1.6, z: -6.1, s: 0.45 }, { x: -1.9, z: 2.6, s: 0.4 }); ci.push({ x: 3.3, z: 5.9, s: 0.62, ry: 0.4 });
  const F = (g, l, o = {}) => { const f = new Field(root, g, l, { mat: mat(), flat: 0.12, reach: 1.6, ...o }); f.landing = 2.4; S.fields.push(f); return f; };
  const f1 = F(MOUNT(), mt, { outline: true, thick: 0.03 }), f2 = F(FOREST(), fo), f3 = F(TOWN(), ci), f4 = F(PYR(), [...py]), f5 = F(BERG(), ice); yield;
  // ---- weather: cotton-wool cloud banks she ploughs through (they grow back)
  const cg = new THREE.Group(); root.add(cg); const cl = []; for (let i = 0; i < 74; i++) { const a = r() * TAU, q = i < 34 ? r.range(12, 58) : r.range(60, 104), x = Math.sin(a) * q, z = Math.cos(a) * q; const n = r.int(2, 4), an = r() * TAU; for (let k = 0; k < n; k++) cl.push({ x: x + Math.sin(an) * k * 1.7 + r.range(-0.5, 0.5), z: z + Math.cos(an) * k * 1.7 + r.range(-0.5, 0.5), y: q > 60 ? 1.6 : 0.42, ry: r() * 6, s: r.range(0.7, 1.25) * (q > 60 ? 1.9 : 1) }); }
  const cloudMat = patch(mat(), { frag: [['vec3 amb = mix(uGround, uSky, n.y*.5+.5);', 'vec3 amb = mix(vec3(.42, .60, 1.0), vec3(.85, .95, 1.1), n.y*.5+.5);']] });
  const fc = new Field(cg, smooth(merge([ico(1.05, '#fff', 2).scl(1.2, 0.5, 1).at(0, 0, 0), ico(0.78, '#fff', 2).scl(1.1, 0.6, 1).at(1.0, 0.0, 0.3), ico(0.7, '#fff', 2).scl(1.1, 0.6, 1).at(-0.95, 0, -0.25)])), cl, { mat: cloudMat, flat: 0.02, spread: 1.9, reach: 1.9, regrow: 9 }); fc.landing = 5; S.fields.push(fc); yield;
  // ---- ships, whale, lighthouse flag, ISS, satellites
  const sea = []; const ship = SHIP(), whale = WHALE(); for (let i = 0; i < 700 && sea.length < 17; i++) { const a = r() * TAU, q = r.range(15, 96), x = Math.sin(a) * q, z = Math.cos(a) * q; if (H(x, z) > -0.34 || sea.some((o) => Math.hypot(o.x - x, o.z - z) < 13)) continue; sea.push({ g: sea.length % 6 === 4 ? whale : ship, x, z, ry: r() * TAU, s: 1, k: [r.pick(['#ff4d5e', '#ffb52e', '#fff6e0', '#2fc98a'])], mot: [0.05, 1.6, 0, 0.05] }); }
  sea.push({ g: merge([cyl(0.045, 0.045, 2.2, '#fff6e0', 6).at(0, 1.1, 0), box(1.1, 0.7, 0.04, '#fff').at(0.58, 1.8, 0), box(1.1, 0.16, 0.06, '#e8213c').at(0.58, 1.8, 0), box(0.18, 0.7, 0.06, '#e8213c').at(0.58, 1.8, 0)]), ...FLAG_AT(H), s: 0.5, mot: [0, 3, 0, 0.05] });
  addProps(root, pack(sea), { thick: 0.03, ...nightFix });
  const iss = new THREE.Group(); root.add(iss); addProps(iss, ISS(), { sky: true, thick: 0.05, fog: [200, 600] });
  // ---- chart lettering
  const tx = paintTex(1024, 512, (x) => { x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#eafcff'; x.font = '92px "Bangers"'; x.fillText('HERE BE GRANDMAS', 512, 60); x.font = '70px "Bangers"'; x.fillText('BIT OF SEA', 220, 180); x.fillText('NAN WAS HERE', 700, 180); x.fillText('THE CONTINENT', 250, 280); x.strokeStyle = '#eafcff'; x.lineWidth = 7; x.save(); x.translate(860, 380); for (let i = 0; i < 8; i++) { x.rotate(Math.PI / 4); const l = i % 2 ? 62 : 112; x.beginPath(); x.moveTo(0, -l); x.lineTo(13, -16); x.lineTo(-13, -16); x.closePath(); i % 2 ? x.stroke() : x.fill(); } x.beginPath(); x.arc(0, 0, 40, 0, 7); x.stroke(); x.restore(); });
  const used = []; const seaAt = (r0, r1, w) => { for (let i = 0; i < 1500; i++) { const a = r() * TAU, q = r.range(r0, r1), x = Math.sin(a) * q, z = Math.cos(a) * q; let ok = true; for (let k = -2; k <= 2; k++) if (H(x + (k * w) / 4, z) > -0.12) ok = false; if (ok && used.every((u) => Math.hypot(u[0] - x, u[1] - z) > 12)) { used.push([x, z]); return [x, z]; } } return null; };
  const q = []; for (const [w, h, u, a, b] of [[12, 1.9, [0, 0, 1024, 118], 17, 52], [7, 7, [720, 240, 1000, 512], 18, 50], [7, 1.6, [40, 135, 400, 225], 14, 50], [8, 1.5, [470, 135, 930, 225], 20, 54], [12, 1.9, [0, 0, 1024, 118], 30, 58]]) { const p = seaAt(a, b, w); if (p) q.push({ x: p[0], z: p[1], w, h, u, ry: 0 }); }
  if (q.length) { const m = new THREE.Mesh(decals(q, 1024, 512, 10), fxMat(`uniform sampler2D t; ${NIGHT} void main(){ vec4 k = texture2D(t, vUv); gl_FragColor = vec4(vec3(.55, .90, 1.0) * mix(1., .45, night(vL.xz)), k.a * .55); }`, { t: tx }, { additive: false })); m.renderOrder = 1; m.frustumCulled = false; root.add(m); } yield;
  S.ground = groundMesh(GROUND, { tM: map.texture, uMS: MS, uR: 60 }, { R: 165, segs: 160, step: 2.6, inner: 90 }); root.add(S.ground);
  const edge = edgeRing('vec4 edge(float a, float y, float l){ float d = abs(fract(l * .106 + uTime * .1) - .5); return vec4(vec3(.25, .95, 1.25) * pow(1. - y, 2.4) * (.20 + .45 * ss(.34, .30, d)), 1.); }', {}, 1.8); edge.renderOrder = 4; root.add(edge);
  S.sky = skyMesh(SKY, {});
  let hi = 5; S.update = (view) => { const t = view.t, G = view.G, p = G.player, R = G.stage === 2 ? G.arenaR : 60; edge.uR.value = R; S.ground.material.uniforms.uR.value = R; cg.rotation.y = fc.angle = t * 0.012;
    const low = G.boss || G.mode !== 'playing'; hi = damp(hi, low ? 15 : 4.5, 1.2, view.dt); const u = ((t * 0.021 + 0.32) % 1) * 2 - 1, X = u * 95, Z = -Math.sqrt(Math.max(0, 1 - u * u * 0.45)) * (low ? 58 : 74), b = view.app ? 0.0075 : 0; iss.position.set(p.x + X, hi - b * (X * X + Z * Z), p.z + Z); iss.rotation.set(0.5 + u * 0.3, -0.5 + u * 0.5, -u * 0.8); iss.scale.setScalar(low ? 1.35 : 1.0); };
}
const FLAG_AT = (H) => { let b = { x: -2.5, z: -3, h: -9 }; for (let i = 0; i < 24; i++) for (const q of [4.5, 5.5, 6.5]) { const a = Math.PI * (0.55 + 0.9 * (i / 23)), x = Math.sin(a) * q, z = Math.cos(a) * q, h = H(x, z); if (h > b.h) b = { x, z, h }; } return { x: b.x, z: b.z }; };   // far side of Britain, clear of the low cameras
const MOUNT = () => { const p = []; for (const [x, z, h, w] of [[0, 0, 1.5, 0.95], [0.85, 0.3, 1.05, 0.7], [-0.75, 0.4, 0.95, 0.72], [0.1, -0.8, 1.1, 0.7]]) p.push(cone(w, h, '#7d6d78', 6).flat().at(x, h / 2, z), cone(w * 0.44, h * 0.44, '#f4fbff', 6).flat().at(x, h * 0.785, z)); return merge(p); };
const FOREST = () => { const p = []; for (const [x, z, s] of [[0, 0, 1], [0.5, 0.2, 0.8], [-0.45, 0.25, 0.85], [0.15, -0.5, 0.75], [-0.3, -0.4, 0.65]]) p.push(cone(0.3 * s, 0.75 * s, s > 0.82 ? '#2f8a3c' : '#47a044', 5).at(x, 0.42 * s, z)); return merge(p); };
const TOWN = () => { const p = []; const C = ['#fff3dc', '#ffd9a8', '#f7b8a0', '#e9f2ff']; for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.28 * Math.sqrt(i) * 1.15, h = 0.75 / (1 + i * 0.28) + 0.16; p.push(box(0.26, h, 0.26, C[i % 4]).lit(0.12).at(Math.sin(a) * q, h / 2, Math.cos(a) * q), box(0.28, 0.05, 0.28, '#ff9a3c').lit(2.2).at(Math.sin(a) * q, h * 0.62, Math.cos(a) * q)); } return merge(p); };
const PYR = () => merge([cone(1.1, 1.3, '#f0b860', 4).flat().at(0, 0.65, 0), cone(0.75, 0.9, '#e5a850', 4).flat().at(1.35, 0.45, 0.5), cone(0.5, 0.6, '#f0b860', 4).flat().at(-1.1, 0.3, 0.8), cone(0.2, 0.25, '#fff0b0', 4).lit(1).at(0, 1.24, 0)]);
const BERG = () => merge([ico(1.1, '#dff6ff').scl(1.2, 0.8, 0.9).at(0, 0.35, 0), ico(0.6, '#ffffff').scl(1, 1.2, 1).at(0.6, 0.45, 0.3), cyl(1.7, 1.8, 0.06, '#6fe0ee', 9).at(0, 0, 0)]);
const SHIP = () => merge([extrude([[-0.4, -1.3], [0.4, -1.3], [0.4, 0.7], [0, 1.5], [-0.4, 0.7]], 0.42, '#ff00ff').rot(Math.PI / 2, 0, 0).at(0, 0.5, 0), box(0.74, 0.1, 2.0, '#fff6e0').at(0, 0.5, -0.25), box(0.6, 0.5, 0.5, '#fff6e0').at(0, 0.8, -0.85), cyl(0.12, 0.12, 0.4, '#ffb52e', 7).at(0, 1.2, -0.85), ...[0, 1, 2].map((i) => box(0.56, 0.28, 0.42, ['#3fb8ff', '#ff7a3a', '#5fd068'][i]).at(0, 0.68, -0.25 + i * 0.46)), ...[-1, 1].map((s) => box(0.12, 0.02, 2.8, '#d8fbff').rot(0, s * -0.32, 0).at(s * 0.75, 0.01, -1.9))]);
const WHALE = () => merge([sph(0.9, '#5f9ad8', 14, 8).scl(0.9, 0.55, 1.7).at(0, 0.05, 0), extrude([[0, 0], [0.9, 0.5], [0.7, 0], [0.9, -0.15]], 0.14, '#5f9ad8').rot(0.4, 0, 0).at(0, 0.35, -1.7), extrude([[0, 0], [-0.9, 0.5], [-0.7, 0], [-0.9, -0.15]], 0.14, '#5f9ad8').rot(0.4, 0, 0).at(0, 0.35, -1.7), cone(0.12, 0.9, '#dffaff', 6).rot(Math.PI, 0, 0).at(0, 0.95, 0.6), ico(0.2, '#dffaff').at(-0.24, 1.4, 0.6), ico(0.2, '#dffaff').at(0.24, 1.4, 0.6), torus(1.5, 0.05, '#d8fbff', 4, 18).rot(Math.PI / 2, 0, 0).scl(0.8, 1, 1.3).at(0, 0, 0)]);
const ISS = () => { const p = [cyl(0.55, 0.55, 5, '#f3ecff', 10).rot(Math.PI / 2, 0, 0), cyl(0.45, 0.45, 3, '#d8d0ee', 10).rot(0, 0, Math.PI / 2).at(0, 0, 1.2), cyl(0.45, 0.2, 0.8, '#ffb52e', 10).rot(Math.PI / 2, 0, 0).at(0, 0, -2.8), box(16, 0.35, 0.35, '#b8b0d8').at(0, 0.8, 0), sph(0.5, '#6fe0ff', 8, 6).lit(0.6).at(0, -0.4, 2.4)]; for (const x of [-7.4, -5.2, 5.2, 7.4]) for (const s of [-1, 1]) { p.push(box(1.7, 0.06, 5, '#ff9a2e').lit(0.35).at(x, 0.8, s * 3)); for (let i = 0; i < 4; i++) p.push(box(1.75, 0.09, 0.09, '#5a2c1a').at(x, 0.8, s * (1.4 + i * 1.05))); } p.push(box(1.4, 0.05, 2.2, '#fff').at(-2.6, 0.8, 1.6), box(1.4, 0.05, 2.2, '#fff').at(2.6, 0.8, 1.6)); return merge(p); };
