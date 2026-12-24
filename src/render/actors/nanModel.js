// Nan and her scooter, modelled in rest pose. One geometry, ~50 bones, two draw calls. Faces +Z, wheels on y = 0, ~2.6 tall.
import * as THREE from 'three';
import { box, sph, ico, cyl, cone, torus, caps, lathe, tube, disc, quad, extrude, blob, horn, text, fuse, hit, stick, mk, build, LOD } from './kit.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const HC = [0, 2.05, -0.18];                                  // head centre
export const SH = 0.37, SY = 1.55, SZ = -0.34, UL = 0.34, FL = 0.34; // shoulder position, arm lengths
const EX = 0.162, EY = 0.05, EZ = 0.232;                             // eye centre, head-local
const R = '#e5142f', RD = '#a90c2c', CREAM = '#fff1d2', CHR = '#dbe6f7', CHD = '#8d9bc0', BLK = '#2b2440', PINK = '#ff2a86', PINKD = '#d3126a', SKIN = '#ffcfac', SKIND = '#ec9c80', HAIR = '#f6f1ff', DRESS = '#a9f0e4', GOLD = '#ffc02e', RIM = '#33124f';

// name, parent, pivot
export const BONES = [
  ['CH', null, 0, .35, -.2], ['ST', 'CH', 0, .6, .78],
  ['WRL', null, .47, .3, -.55], ['WRR', null, -.47, .3, -.55], ['WFL', null, .36, .25, .8], ['WFR', null, -.36, .25, .8],
  ['FL', 'CH', .66, .74, -1.02], ['FR', 'CH', -.66, .74, -1.02], ['KT', 'CH', 0, 1.0, -1.02],
  ['FG1', 'CH', .36, .9, -.98], ['FG2', 'FG1', .36, 2.62, -1.12], ['CAT', 'ST', 0, 1.18, 1.05],
  ['PV', 'CH', 0, 1.02, -.36], ['TOR', 'PV', 0, 1.08, -.36], ['HD', 'TOR', 0, 1.72, -.26],
  ['MF', 'HD', 0, HC[1] - .27, HC[2] + .34], ['MS', 'HD', 0, HC[1] - .27, HC[2] + .34], ['MO', 'HD', 0, HC[1] - .27, HC[2] + .33],
  ['BRL', 'HD', .165, HC[1] + .25, HC[2] + .33], ['BRR', 'HD', -.165, HC[1] + .25, HC[2] + .33],
  ['EYL', 'HD', EX, HC[1] + EY, HC[2] + EZ], ['EYR', 'HD', -EX, HC[1] + EY, HC[2] + EZ],
  ['LDL', 'HD', EX, HC[1] + EY, HC[2] + EZ], ['LDR', 'HD', -EX, HC[1] + EY, HC[2] + EZ],
  ['GLL', 'HD', EX, HC[1] + EY, HC[2] + EZ + .165], ['GLR', 'HD', -EX, HC[1] + EY, HC[2] + EZ + .165],
  ['STAR', 'HD', EX + .13, HC[1] + EY + .13, HC[2] + EZ + .2],
  ...Array.from({ length: 10 }, (_, i) => ['C' + i, 'HD', 0, 0, 0]),
  ['UAL', null, SH, SY, SZ], ['FAL', null, SH, SY - UL, SZ], ['HNL', null, SH, SY - UL - FL, SZ],
  ['UAR', null, -SH, SY, SZ], ['FAR', null, -SH, SY - UL, SZ], ['HNR', null, -SH, SY - UL - FL, SZ],
  ['CUP', null, 0, 0, 0], ['SAU', null, 0, 0, 0],
  ['K1', 'CH', 0, .45, 1.16], ['K1B', 'CH', -.52, .8, -.35], ['K2', 'CH', .5, 1.28, -.86], ['K2B', 'CH', 0, .62, 0], ['K3', 'HD', 0, HC[1] + .4, HC[2] - .02], ['K4', 'TOR', 0, 1.6, -.36], ['K4B', 'HD', 0, HC[1] + .5, HC[2]],
];
export const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const pivot = (n, x, y, z) => { const b = BONES[BI[n]]; b[2] = x; b[3] = y; b[4] = z; };

const rbox = (w, h, d, c, r = .04, s = 1) => mk(new RoundedBoxGeometry(w, h, d, s, r), c);
const two = (p) => [p, p.mirror()];
const on = (name, ps) => { for (const p of [ps].flat(Infinity)) if (p && p.bone == null) p.b(BI[name]); return ps; };
const flower = (r, petal, mid, n = 5) => { const a = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; a.push(disc(r * .55, petal, 7).at(Math.cos(t) * r * .58, Math.sin(t) * r * .58, i % 2 * .0015)); } return [fuse(a).noInk(), disc(r * .38, mid, 7).at(0, 0, .004).noInk()]; };
const starPts = (n, r, k) => Array.from({ length: n * 2 }, (_, i) => { const a = i / (n * 2) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r * k : r; return [Math.cos(a) * q, Math.sin(a) * q]; });

function scooter() {
  const o = [], ch = [];
  // tub, deck, rear body
  ch.push(rbox(.9, .13, 1.5, R, .06).at(0, .36, .12), rbox(.94, .05, 1.42, CHR, .025).at(0, .3, .1), rbox(.66, .04, .62, BLK, .02).at(0, .435, .24).noInk());
  for (let i = 0; i < 5; i++) ch.push(box(.58, .018, .03, '#5b4f7d').at(0, .46, .02 + i * .11).noInk());
  const hump = blob(.42, .33, .48, R, .5, 20, 12).at(0, .66, -.56); ch.push(hump);
  ch.push(blob(.428, .05, .488, CREAM, .5, 20, 6).at(0, .72, -.56).noInk(), blob(.426, .016, .486, GOLD, .5, 20, 6).at(0, .645, -.56).noInk());
  ch.push(...two(torus(.36, .1, R, 8, 12, Math.PI).rot(0, Math.PI / 2, 0).scl(1.25, 1, 1).at(.47, .3, -.55)));
  // back end: bumper, plate, lights
  ch.push(caps(.045, .82, CHR, 3, 8).rot(0, 0, Math.PI / 2).at(0, .34, -1.1), ...two(sph(.075, CHR, 8, 6).at(.43, .34, -1.1)));
  ch.push(rbox(.5, .17, .03, GOLD, .015).at(0, .54, -1.05), text('NAN 1', .1, BLK, .2).rot(0, Math.PI, 0).at(0, .54, -1.071));
  ch.push(...two(sph(.07, '#ff3b2e', 10, 6).scl(1, 1, .6).at(.31, .76, -1.02).lit(1.6)), ...two(torus(.075, .018, CHR, 5, 12).at(.31, .76, -1.03).noInk()));
  // seat + backrest, piped, with a granny-square blanket over the back
  ch.push(blob(.43, .1, .4, '#fff0cf', .5, 16, 8).at(0, .99, -.42), blob(.437, .022, .407, GOLD, .5, 16, 6).at(0, .985, -.42).noInk(), cyl(.12, .16, .16, CHD, 10).at(0, .9, -.45));
  const br = (p) => p.rot(-.12, 0, 0).at(0, 1.34, -.84); ch.push(br(blob(.41, .34, .085, '#fff0cf', .5, 18, 10)), br(blob(.418, .347, .018, GOLD, .5, 18, 6)).noInk());
  const sq = ['#ff5fa2', '#ffcf2e', '#2fd6c8', '#8a5cff', '#ff8a3c', '#59a8ff']; ch.push(br(rbox(.62, .5, .06, '#fffaf0', .03).at(0, .1, -.075)));
  for (let i = 0; i < 6; i++) { const x = (i % 3 - 1) * .2, y = .21 - (i / 3 | 0) * .21, c1 = sq[i], c2 = sq[(i + 2) % 6]; ch.push(br(quad(.18, .18, c1).rot(0, Math.PI, 0).at(x, y, -.1075)).noInk(), br(quad(.115, .115, '#fff').rot(0, Math.PI, 0).at(x, y, -.1115)).noInk(), br(quad(.075, .075, c2).rot(0, Math.PI, .785).at(x, y, -.1155)).noInk()); }
  for (let i = 0; i < 8; i++) ch.push(br(cone(.022, .09, sq[i % 6], 5).rot(Math.PI, 0, 0).at(-.28 + i * .08, -.19, -.08)).noInk());
  // armrests
  ch.push(...two([blob(.05, .035, .2, BLK, .6, 8, 6).at(.45, 1.2, -.42)][0]), ...two(cyl(.022, .022, .24, CHR, 6).at(.45, 1.08, -.5)));
  // front cowl, bumper, headlight
  const cowl = blob(.4, .27, .27, R, .55, 20, 12).warp((v) => { v.z -= Math.max(0, v.y) * .35; }).at(0, .56, .9); ch.push(cowl);
  ch.push(blob(.405, .035, .275, CREAM, .55, 20, 6).at(0, .5, .902).noInk(), caps(.045, .72, CHR, 3, 8).rot(0, 0, Math.PI / 2).at(0, .34, 1.19), ...two(sph(.075, CHR, 8, 6).at(.38, .34, 1.19)));
  ch.push(lathe([[0, 0], [.1, .005], [.165, .06], [.185, .12], [.165, .15], [.15, .15]], CHR, 16).rot(Math.PI / 2, 0, 0).at(0, .66, 1.07), sph(.15, '#fff3b0', 14, 8).scl(1, 1, .5).at(0, .66, 1.205).lit(1.5).noInk());
  ch.push(...two(sph(.055, '#ffa51e', 8, 6).scl(1, 1, .7).at(.29, .62, 1.12).lit(1)));
  // rockets
  const rk = []; const RX = .66, RY = .74;
  rk.push(cyl(.165, .165, .74, '#fffaf2', 16).rot(Math.PI / 2, 0, 0).at(RX, RY, -.52), lathe([[0, .36], [.05, .33], [.11, .22], [.15, .1], [.165, 0]], PINK, 16).rot(Math.PI / 2, 0, 0).at(RX, RY, -.15));
  rk.push(cyl(.171, .171, .1, PINK, 16).rot(Math.PI / 2, 0, 0).at(RX, RY, -.32).noInk(), cyl(.171, .171, .05, BLK, 16).rot(Math.PI / 2, 0, 0).at(RX, RY, -.72).noInk(), cyl(.171, .171, .05, GOLD, 16).rot(Math.PI / 2, 0, 0).at(RX, RY, -.77).noInk());
  rk.push(lathe([[.1, 0], [.12, -.05], [.2, -.17], [.185, -.17], [.09, -.03]], CHD, 16).rot(Math.PI / 2, 0, 0).at(RX, RY, -.88), torus(.19, .022, CHR, 6, 16).at(RX, RY, -1.05).noInk(), disc(.1, '#ffb52e', 12).rot(0, Math.PI, 0).at(RX, RY, -.94).lit(2).noInk());
  for (let i = 0; i < 3; i++) { const a = [1.57, -.3, -2.8][i]; rk.push(extrude([[0, 0], [0, .3], [.2, -.1], [.2, -.2], [0, -.08]], .035, R, .008).rot(Math.PI / 2, 0, 0).rot(0, 0, a, 'XYZ').at(RX + Math.cos(a) * .15, RY + Math.sin(a) * .15, -.72)); }
  rk.push(box(.26, .07, .1, CHD).at(.47, RY - .02, -.4), box(.26, .07, .1, CHD).at(.47, RY - .02, -.7), sph(.03, GOLD, 6, 5).at(RX + .165, RY, -.5).noInk());
  ch.push(...rk, ...rk.map((p) => p.mirror()));
  on('CH', ch); o.push(ch);
  // flames (unit length along -z, scaled by the bone)
  for (const [n, s] of [['FL', 1], ['FR', -1]]) {
    const fl = lathe([[0, 0], [.13, -.02], [.18, -.1], [.19, -.2], [.16, -.38], [.115, -.58], [.06, -.8], [0, -1]], '#fff', 12).dye((x, y, z) => { const t = Math.min(1, -(z + 1.02)); return t < .1 ? '#ffe9a0' : t < .3 ? '#ffb01e' : t < .6 ? '#ff5a12' : '#ff1466'; }).rot(Math.PI / 2, 0, 0).at(RX * s, RY, -1.02).lit(.9).noInk();
    o.push(on(n, [fl]));
  }
  // kettle on a rear rack: the engine
  const kt = [lathe([[0, 0], [.15, 0], [.185, .05], [.17, .16], [.1, .235], [.05, .25], [0, .25]], '#2fc9d6', 14), sph(.035, CREAM, 8, 6).at(0, .28, 0), horn([[.12, .08, 0], [.22, .12, 0], [.27, .22, 0]], (t) => .05 - .025 * t, '#2fc9d6', 5, 7), torus(.13, .02, BLK, 6, 10, Math.PI).at(0, .17, 0), cyl(.187, .187, .03, CREAM, 14).at(0, .075, 0).noInk()];
  kt.forEach((p) => p.at(0, 1.0, -1.02)); o.push(on('KT', kt)); ch.push(...on('CH', [cyl(.17, .19, .05, CHR, 12).at(0, .975, -1.02), box(.1, .12, .2, CHD).at(0, .92, -.98)]));
  // flag
  const wl = 1.72, wh = tube([[.36, .9, -.98], [.36, 1.7, -1.02], [.36, 2.64, -1.12]], .013, '#fffaf2', 8, 5).ink(.6); o.push(on('FG1', [wh, sph(.035, GOLD, 8, 6).at(.36, 2.66, -1.12), cyl(.03, .035, .12, CHR, 8).at(.36, .93, -.98)]));
  const fs = []; for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6, y = 2.42, z0 = -1.115; const h0 = .19 * (1 - a), h1 = .19 * (1 - b); const g = new THREE.BufferGeometry(), L = .74, za = z0 - a * L, zb = z0 - b * L; g.setAttribute('position', new THREE.Float32BufferAttribute([0, -h0, za, 0, h0, za, 0, h1, zb, 0, -h0, za, 0, h1, zb, 0, -h1, zb], 3)); g.computeVertexNormals(); fs.push(mk(g, '#ffd814').at(.36, y, 0).lit(.45)); }
  const f1 = fuse(fs), f2 = f1.mirror().at(.72, 0, 0); f1.at(-.008, 0, 0); f2.at(.008, 0, 0); const wt = (x, y, z) => (-1.115 - z) / .74; const flg = [f1, f2, text('N', .17, PINK, .24).rot(0, Math.PI / 2, 0).at(.376, 2.42, -1.27), text('N', .17, PINK, .24).rot(0, -Math.PI / 2, 0).at(.344, 2.42, -1.27)]; flg.forEach((p) => p.b([BI.FG1, BI.FG2, wt])); o.push(flg);
  // wheels
  const wheel = (r, w) => [torus(r - .085, .085, BLK, 8, 18).scl(1, 1, w / .17).rot(0, Math.PI / 2, 0), cyl(r - .1, r - .1, w * .8, CREAM, 16).rot(0, 0, Math.PI / 2).noInk(), cyl(r * .42, r * .42, w * 1.02, CHR, 12).rot(0, 0, Math.PI / 2).noInk(), cyl(r * .2, r * .2, w * 1.12, R, 8).rot(0, 0, Math.PI / 2).noInk(), ...[0, 1, 2, 3].map((i) => box(w * .9, r * .16, r * 1.24, CHD).rot(i * Math.PI / 4, 0, 0).noInk())];
  for (const [n, x, y, z, r, w] of [['WRL', .47, .3, -.55, .3, .2], ['WRR', -.47, .3, -.55, .3, .2], ['WFL', .36, .25, .8, .25, .17], ['WFR', -.36, .25, .8, .25, .17]]) o.push(on(n, wheel(r, w).map((p) => p.at(x, y, z))));
  // steering column
  const st = [];
  st.push(blob(.17, .44, .11, R, .6, 14, 12).rot(-.32, 0, 0).at(0, 1.08, .72), blob(.1, .3, .114, CREAM, .6, 12, 8).rot(-.32, 0, 0).at(0, 1.08, .717).noInk());
  st.push(rbox(.42, .1, .2, BLK, .045).rot(.5, 0, 0).at(0, 1.47, .58), ...[-1, 0, 1].map((i) => disc(.042, ['#2ee6ff', '#ffe600', '#4de06a'][i + 1], 10).rot(-Math.PI / 2 + .5, 0, 0).at(i * .11, 1.522, .553).lit(1.2).noInk()));
  st.push(tube([[-.44, 1.46, .3], [-.3, 1.52, .46], [0, 1.5, .56], [.3, 1.52, .46], [.44, 1.46, .3]], .028, CHR, 14, 7));
  st.push(...two(caps(.042, .13, BLK, 3, 8).rot(Math.PI / 2, 0, 0).rot(.2, .75, 0).at(.42, 1.468, .33)), ...two(tube([[.3, 1.53, .47], [.4, 1.68, .52], [.47, 1.78, .5]], .014, CHR, 5, 5).ink(.6)), ...two(blob(.1, .075, .03, CHR, .9, 12, 8).at(.5, 1.82, .49)), ...two(blob(.08, .058, .01, '#9fe6ff', .9, 12, 6).at(.5, 1.82, .462).lit(.35).noInk()));
  // basket: woven bands
  const bk = []; const bz = 1.05, by = 1.0; for (let i = 0; i < 5; i++) { const s = .86 + i * .045; bk.push(blob(.3 * s, .046, .2 * s, i % 2 ? '#c98a3d' : '#e9b366', .35, 16, 6).at(0, by + .03 + i * .07, bz)); }
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 1 / Math.pow(Math.pow(Math.abs(c), 5.7) + Math.pow(Math.abs(s), 5.7), 1 / 5.7); bk.push(tube([[c * k * .262, by, bz + s * k * .172], [c * k * .315, by + .33, bz + s * k * .212]], .012, '#a86a28', 1, 4).noInk()); }
  const rimP = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 1 / Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(s), 5), 1 / 5); rimP.push([c * k * .325, by + .345, bz + s * k * .222]); } bk.push(tube(rimP, .034, '#f2c47c', 24, 6)); bk.push(blob(.3, .01, .2, '#6b3b14', .35, 12, 4).at(0, by + .3, bz).noInk());
  st.push(...bk, box(.07, .06, .22, CHR).at(0, 1.1, .86));
  // gingham cloth + teapot spout + baguette-ish knitting in the basket
  st.push(blob(.09, .09, .09, '#ff5fa2', 1, 12, 8).at(-.19, by + .37, bz - .04), torus(.088, .012, '#ffb3d3', 5, 12).rot(.5, .4, 0).at(-.19, by + .37, bz - .04).noInk(), torus(.088, .012, '#d3126a', 5, 12).rot(1.7, .2, 0).at(-.19, by + .37, bz - .04).noInk());
  for (const [rx, rz] of [[-.5, .55], [-.3, .2]]) { const e = [-Math.sin(rz) * .26, Math.cos(rz) * Math.cos(rx) * .26, Math.cos(rz) * Math.sin(rx) * .26], c = [-.2 + e[0] * .8, by + .42 + e[1] * .8, bz - .03 + e[2] * .8]; st.push(cyl(.013, .013, .5, '#2ee6ff', 6).rot(rx, 0, rz).at(...c), sph(.032, GOLD, 8, 6).at(c[0] + e[0], c[1] + e[1], c[2] + e[2])); }
  on('ST', st); o.push(st);
  // the cat (Tiddles), goggled, in the basket
  const G1 = '#ff9a35', G2 = '#e06a10', ct = []; const cx = .09, cy = by + .5, cz = bz + .02;
  const hd = blob(.17, .145, .15, G1, .95, 18, 12); ct.push(hd, ...two(cone(.068, .13, G1, 4).rot(0, .78, 0).rot(-.05, 0, -.32).at(.1, .14, .0)), ...two(cone(.04, .085, '#ffb7c8', 4).rot(0, .78, 0).rot(-.05, 0, -.32).at(.098, .136, .03)).map((p) => p.noInk()));
  ct.push(...two(blob(.052, .042, .045, '#fff6e6', 1, 10, 7).at(.035, -.05, .135).noInk()), blob(.022, .016, .016, '#ff6f91', 1, 8, 6).at(0, -.018, .172).noInk());
  ct.push(...two(blob(.038, .046, .02, '#d9ff6a', 1, 10, 8).at(.068, .025, .134).lit(.3).noInk()), ...two(blob(.011, .036, .012, BLK, 1, 6, 6).at(.066, .025, .15).noInk()), ...two(blob(.05, .02, .02, G1, 1, 8, 6).rot(0, 0, .38).at(.07, .064, .14)).map((p) => p.noInk()));
  for (const [x, r] of [[0, 0], [.055, -.25], [-.055, .25]]) ct.push(blob(.013, .05, .03, G2, 1, 6, 5).rot(-.9, 0, r).at(x, .125, .075).noInk());
  ct.push(...[-1, 1].flatMap((s) => [0, 1].map((i) => box(.12, .006, .006, '#fff').rot(0, 0, s * (.12 - i * .28)).at(s * .13, -.045 - i * .022, .14).noInk())));
  ct.push(torus(.152, .016, '#6b3b14', 5, 18).rot(1.25, 0, 0).scl(1.08, 1, 1).at(0, .085, 0).noInk(), ...two(torus(.042, .014, '#6b3b14', 6, 12).rot(-.5, .25, 0).at(.055, .118, .125).ink(.5)), ...two(blob(.038, .038, .014, '#7df0ff', 1, 10, 6).rot(-.5, .25, 0).at(.055, .118, .125).lit(.5).noInk()));
  ct.forEach((p) => p.at(cx, cy, cz)); ct.push(blob(.12, .13, .11, G1, 1, 12, 8).at(cx, by + .33, cz - .04), ...[-1, 1].map((s) => blob(.045, .04, .055, '#fff6e6', 1, 8, 6).at(cx + s * .085, by + .375, bz + .215)));
  pivot('CAT', cx, by + .3, cz); o.push(on('CAT', ct));
  return o;
}

function body() {
  const o = [], pv = [], tr = [];
  // lap and skirts
  const lap = blob(.36, .17, .42, DRESS, .7, 20, 12).at(0, 1.085, -.02), drape = blob(.335, .27, .12, DRESS, .7, 20, 12).warp((v) => { v.z += (.27 - v.y) * .12; }).at(0, .9, .32);
  pv.push(lap, drape, blob(.475, .16, .4, PINK, .65, 20, 10).at(0, 1.045, -.14), blob(.455, .235, .11, PINK, .65, 18, 10).at(0, .885, .25));
  for (let i = 0; i < 11; i++) { const a = -1.25 + i / 10 * 2.5; pv.push(sph(.036, '#fff', 7, 5).at(Math.sin(a) * .33, .645, .34 + Math.cos(a) * .08)); }
  // fluffy trim down the lap
  const fluffy = (pts, r, n) => { const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), q = new THREE.Vector3(), a = []; for (let i = 0; i < n; i++) { cv.getPointAt(i / (n - 1), q); a.push(ico(r * (1 + .18 * Math.sin(i * 2.4)), CREAM, 1).rot(i, i * 2, 0).at(q.x, q.y, q.z)); } return fuse(a); };
  pv.push(...two(fluffy([[.27, 1.2, -.02], [.31, 1.17, .22], [.315, 1.0, .40], [.31, .72, .40]], .052, 15)));
  // shins, slippers
  pv.push(...two(caps(.085, .2, '#dba487', 3, 10).rot(-.12, 0, 0).at(.15, .66, .36)), ...two(torus(.088, .014, '#c98a6e', 5, 10).rot(Math.PI / 2 - .12, 0, 0).at(.15, .6, .37)).map((p) => p.noInk()));
  const sl = blob(.115, .085, .2, '#e0243c', .8, 14, 9); const slp = [sl]; const kx = (z) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z) / .2, 2 / .8)), .4);
  for (const [z, w, c] of [[-.05, .02, '#1c6b4a'], [.04, .02, '#1c6b4a'], [.12, .012, '#1c6b4a'], [-.005, .006, '#ffe14d'], [.085, .006, '#ffe14d']]) slp.push(blob(.115 * kx(z) * 1.035, .085 * kx(z) * 1.035, w, c, .8, 14, 6).at(0, 0, z).noInk());
  for (const [x, w, c] of [[-.045, .014, '#1c6b4a'], [.045, .014, '#1c6b4a'], [0, .006, '#ffe14d']]) { const k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / .115, 2.5)), .4); slp.push(blob(w, .085 * k * 1.045, .2 * k * 1.03, c, .8, 8, 9).at(x, 0, 0).noInk()); }
  slp.push(torus(.085, .038, CREAM, 6, 12).rot(Math.PI / 2 - .3, 0, 0).at(0, .065, -.06), ico(.042, '#fff', 1).at(0, .088, .1));
  slp.forEach((p) => p.at(.165, .535, .47)); pv.push(...slp, ...slp.map((p) => p.mirror()));
  // torso: gown, dress front
  const gown = blob(.42, .4, .33, PINK, .85, 24, 16).warp((v) => { const y = v.y / .4; v.x *= 1.04 - .16 * Math.max(0, y) + .06 * Math.max(0, -y); if (v.z > 0) v.z *= 1 + .22 * Math.exp(-Math.pow((y + .1) / .5, 2)); v.z += y * .03; }).at(0, 1.36, -.38);
  const front = blob(.235, .36, .13, DRESS, .8, 18, 12).warp((v) => { v.z += .05 * Math.exp(-Math.pow((v.y - .02) / .16, 2)) * (v.z > 0 ? 1 : 0); }).at(0, 1.36, -.07);
  tr.push(gown, front); tr.push(...two(fluffy([[.1, 1.73, -.3], [.19, 1.66, -.12], [.245, 1.5, .02], [.255, 1.3, .07], [.24, 1.12, .07]], .055, 14)), fluffy([[-.12, 1.74, -.3], [-.16, 1.78, -.42], [0, 1.8, -.54], [.16, 1.78, -.42], [.12, 1.74, -.3]], .062, 11));
  tr.push(cyl(.12, .15, .2, SKIN, 12).at(0, 1.71, -.26), disc(.12, SKIN, 14).scl(1, .9, 1).rot(-.5, 0, 0).at(0, 1.68, -.035).noInk());
  // pearls: two strands, draped over whatever is in front
  for (const [w, y0, d, n, r] of [[.15, 1.67, .15, 11, .031], [.2, 1.665, .26, 15, .029]]) for (let i = 0; i < n; i++) { const u = -1 + 2 * i / (n - 1), y = y0 - d * (1 - u * u), h = hit([gown, front], [u * w, y, 2], [0, 0, -1]); if (h) tr.push(ico(r, '#fffaf2', 1).at(h.p.x, h.p.y, h.p.z + r * .55).ink(.45).lit(.15)); }
  // brooch, buttons, pocket
  const spot = (t, x, y, p, l, s) => { const h = hit(t, [x, y, 2], [0, 0, -1]); return h ? [].concat(p).map((q) => stick(q, h, l, s)) : []; };
  tr.push(...spot(gown, .3, 1.5, [disc(.05, GOLD, 12), disc(.034, '#2ee6ff', 10).at(0, 0, .006)], .03).map((p) => p.noInk()));
  // back of the gown: big embroidered teacup patch
  { const h = hit(gown, [0, 1.45, -3], [0, 0, 1]); if (h) tr.push(...[disc(.17, '#ff8cc0', 18), ...flower(.12, '#fff', GOLD, 6).map((p) => p.at(0, 0, .004))].map((p) => stick(p, h, .012).noInk())); }
  // floral dress: scattered flowers via raycast (golden-angle pattern)
  const pal = [['#ff4f8e', '#ffe14d'], ['#fffdf5', '#ffb52e'], ['#ff8a3c', '#fff'], ['#a45cff', '#ffe14d']]; let k = 0;
  const scat = (arr, target, pts, r) => { for (const [ox, oy, oz, dx, dy, dz] of pts) { const h = hit([target].flat(), [ox, oy, oz], [dx, dy, dz]); if (!h) continue; const [a, b] = pal[k % 4]; arr.push(...flower(r * (k % 3 ? 1 : 1.25), a, b).map((p) => stick(p, h, .012, k * 1.3))); const h2 = hit([target].flat(), [ox + .055, oy + (dy ? 0 : .05), oz + (dy ? .05 : 0)], [dx, dy, dz]); if (h2) arr.push(stick(disc(.014, '#26a269', 5).scl(1.6, 1, 1), h2, .01, k).noInk()); k++; } };
  scat(pv, [lap, drape], [[-.17, 2, .02, 0, -1, 0], [.02, 2, .1, 0, -1, 0], [.2, 2, 0, 0, -1, 0], [-.08, 2, .23, 0, -1, 0], [.14, 2, .24, 0, -1, 0]], .045);
  scat(pv, [lap, drape], [[-.2, 1.05, 2, 0, 0, -1], [.02, 1.02, 2, 0, 0, -1], [.2, .98, 2, 0, 0, -1], [-.1, .9, 2, 0, 0, -1], [.09, .86, 2, 0, 0, -1], [-.22, .78, 2, 0, 0, -1], [0, .74, 2, 0, 0, -1], [.22, .76, 2, 0, 0, -1]], .045);
  scat(tr, front, [[-.13, 1.46, 2, 0, 0, -1], [.11, 1.42, 2, 0, 0, -1], [-.02, 1.33, 2, 0, 0, -1], [-.15, 1.25, 2, 0, 0, -1], [.14, 1.24, 2, 0, 0, -1], [0, 1.15, 2, 0, 0, -1], [.02, 1.5, 2, 0, 0, -1]], .04);
  on('PV', pv); on('TOR', tr); o.push(pv, tr);
  // arms: authored hanging straight down from the shoulder, sleeve skinned across the elbow
  for (const [s, U, Fo, H] of [[1, 'UAL', 'FAL', 'HNL'], [-1, 'UAR', 'FAR', 'HNR']]) {
    const x = SH * s, e = SY - UL, w = e - FL; const bl = [BI[U], BI[Fo], (a, y) => { const t = Math.min(1, Math.max(0, (e + .09 - y) / .18)); return t * t * (3 - 2 * t); }];
    const slv = horn([[x, SY + .02, SZ], [x, SY - .16, SZ], [x, e, SZ], [x, w + .1, SZ], [x, w + .04, SZ]], (t) => .135 - .02 * Math.sin(t * Math.PI) + .035 * t * t, PINK, 12, 12); slv.b(bl);
    const ball = sph(.142, PINK, 14, 10).at(x, SY + .01, SZ).b(BI[U]); const fluff = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; fluff.push(ico(.055, CREAM, 1).rot(i, i, i).at(x + Math.cos(a) * .118, w + .045, SZ + Math.sin(a) * .118)); }
    o.push(slv, ball, fuse(fluff).b(BI[Fo]), cyl(.06, .055, .16, SKIN, 10).at(x, w + .02, SZ).b(BI[Fo]), disc(.12, PINKD, 12).rot(Math.PI / 2, 0, 0).at(x, w + .035, SZ).noInk().b(BI[Fo]));
    const h = [blob(.072, .08, .058, SKIN, .85, 12, 9).at(0, -.07, 0)]; for (let i = 0; i < 4; i++) { const fx = -.052 + i * .035; h.push(horn([[fx, -.12, .02], [fx, -.175, .035], [fx, -.17, .085], [fx, -.125, .1]], () => .021, SKIN, 5, 6).ink(.7), blob(.017, .02, .012, '#e8194f', 1, 6, 5).at(fx, -.122, .118).noInk()); }
    h.push(horn([[-s * .06, -.05, .02], [-s * .1, -.09, .06], [-s * .08, -.13, .1]], (t) => .026 - .006 * t, SKIN, 5, 6).ink(.7), torus(.025, .008, GOLD, 5, 8).rot(Math.PI / 2, 0, 0).at(s * .018, -.15, .035).noInk()); if (s > 0) h.push(torus(.066, .014, GOLD, 5, 12).rot(Math.PI / 2, 0, 0).at(0, 0, 0).noInk());
    h.forEach((p) => p.at(x, w, SZ).b(BI[H])); o.push(h);
  }
  return o;
}

function head() {
  const h = [], o = [];
  const face = sph(1, SKIN, 36, 28).warp((v) => {
    const { x, y, z } = v, f = Math.max(0, z), g = (a, s) => Math.exp(-Math.pow((y - a) / s, 2)); let X = x * .365, Y = y * .41, Z = z * .355;
    X *= 1 + .2 * g(-.5, .28); Z += .04 * g(-.42, .3) * f; Z += .075 * g(-.86, .22) * Math.max(0, z + .25) * Math.max(0, 1 - Math.abs(x) * 1.7);
    Y -= .05 * g(-.62, .25) * Math.min(1, Math.abs(x) * 1.8); Z += .035 * g(.33, .13) * f;
    const s = ((Math.abs(x) - .43) ** 2 + (y - .1) ** 2) / .05; Z -= .05 * Math.exp(-s) * f; v.set(X, Y, Z);
  }, 80);
  h.push(face); const fz = (x, y) => hit(face, [x, y, 2], [0, 0, -1]); const F = (x, y, l = 0) => [x, y, fz(x, y).p.z + l];
  // nose, cheeks, wrinkles, mole
  const NOSE = '#ffb392', nose = (p) => p.dye((x, y, z) => (z > HC[2] + .515 ? '#ff9484' : z > HC[2] + .47 ? '#ffaa90' : '#ffc09f')); h.push(nose(horn([[0, .13, .3], [0, .07, .395], [0, -.015, .47], [0, -.08, .487], [0, -.112, .435], [0, -.1, .35]], (t) => .027 + .012 * t + .03 * Math.exp(-Math.pow((t - .7) / .2, 2)) - .02 * Math.max(0, t - .85) / .15, NOSE, 14, 12)).ink(.7), ...two(nose(blob(.036, .031, .04, NOSE, 1, 10, 7).at(.052, -.082, .395)).ink(.6)));
  h.push(...two(stick(blob(.088, .07, .026, '#ff8d86', 1, 14, 8), fz(.262, -.16), .004).noInk()));
  const wr = (pts, r = .0085) => tube(pts.map(([x, y]) => F(x, y, .001)), r, SKIND, 6, 5).noInk();
  h.push(...two(wr([[.1, -.13], [.15, -.2], [.165, -.285]], .0095)), ...two(wr([[.06, -.36], [.11, -.345], [.15, -.36]], .008)), wr([[-.13, .325], [-.04, .315], [.04, .315], [.13, .325]], .007), ...two(wr([[.022, .16], [.03, .215]], .008)), ...two(wr([[.09, -.145], [.16, -.158], [.235, -.14]], .007)));
  h.push(stick(blob(.017, .017, .013, '#8a4b2a', 1, 7, 5), fz(-.2, -.3), .004).noInk());
  h.push(...two(blob(.045, .085, .055, SKIN, .9, 10, 8).at(.375, -.02, -.02)), ...two(blob(.022, .05, .03, SKIND, .9, 8, 6).at(.405, -.02, .0).noInk()), ...two(sph(.03, GOLD, 8, 6).at(.395, -.115, 0).noInk()), ...two(ico(.042, '#fffaf2', 1).at(.4, -.17, 0).ink(.6)));
  // hair
  const hair = sph(1, HAIR, 26, 18).warp((v) => { const a = Math.atan2(v.x, v.z), k = 1 + .022 * Math.sin(a * 9 + v.y * 5) * (1 - v.y * v.y); v.set(v.x * .405 * k, v.y * .4 * k, v.z * .4 * k); }, 80).at(0, .1, -.1); h.push(hair);
  h.push(...two(blob(.09, .13, .1, HAIR, 1, 10, 8).at(.335, .06, .1)), ...two(blob(.08, .1, .09, HAIR, 1, 10, 8).at(.35, -.05, -.16)), blob(.24, .13, .1, HAIR, .9, 14, 8).at(0, -.16, -.36));
  // hairnet
  const net = '#c39bff'; for (let i = 0; i < 6; i++) h.push(torus(.408, .0055, net, 3, 26, Math.PI).rot(0, i / 6 * Math.PI + .26, 0).scl(1, .985, .985).at(0, .1, -.1).noInk()); for (const y of [.12, .27]) h.push(torus(.408 * Math.sqrt(1 - (y / .4) ** 2), .0055, net, 3, 30).rot(Math.PI / 2, 0, 0).at(0, .1 + y, -.1).noInk());
  // glasses
  const yaw = .13; const gl = (p, s) => p.rot(-.05, s * yaw, 0).at(s * EX, EY, EZ);
  for (const s of [1, -1]) h.push(gl(torus(.163, .027, RIM, 9, 30).at(0, 0, .105), s), gl(torus(.166, .009, '#8b52d6', 5, 30).at(0, .006, .128).noInk(), s), gl(quad(.026, .11, '#fff').rot(0, 0, -.7).at(-.06, .055, .172).lit(.6).noInk(), s), gl(quad(.012, .09, '#fff').rot(0, 0, -.7).at(-.028, .045, .173).lit(.6).noInk(), s));
  h.push(tube([[-.022, .085, .345], [0, .1, .37], [.022, .085, .345]], .02, RIM, 6, 7), ...two(tube([[.31, .1, .28], [.37, .09, .15], [.385, .05, -.03]], .017, RIM, 6, 6)), ...two(blob(.022, .03, .03, GOLD, 1, 8, 6).at(.318, .1, .285).noInk()));
  h.push(...two(tube([[.385, .04, -.02], [.44, -.14, .02], [.43, -.3, -.04], [.33, -.37, -.18]], .011, GOLD, 12, 5).ink(.5)));
  o.push(on('HD', h));
  // eyes: big and magnified
  const cap = (r, a, c, s = 18, t = 4) => mk(new THREE.SphereGeometry(r, s, t, 0, Math.PI * 2, 0, a), c).rot(Math.PI / 2, 0, 0).noInk();
  for (const [n, s] of [['EYL', 1], ['EYR', -1]]) { const e = [sph(.137, '#ffffff', 20, 14).lit(.22).noInk(), cap(.1385, .5, '#1787c9').lit(.3), cap(.1395, .42, '#4fd0ff').lit(.35), cap(.1405, .27, '#140a1e'), cap(.143, .1, '#fff', 8, 2).rot(-.24, -.26, 0).lit(1), cap(.143, .055, '#fff', 8, 2).rot(.2, .2, 0).lit(1)]; e.forEach((p) => p.at(s * EX, EY, EZ)); o.push(on(n, e)); }
  const lidc = (x, y) => (y - HC[1] - EY < .068 ? '#a884f0' : y - HC[1] - EY < .1 ? '#d9a9d6' : '#f5bd98');
  for (const [n, s] of [['LDL', 1], ['LDR', -1]]) { const l = [mk(new THREE.SphereGeometry(.146, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), '#b796f2').dye(lidc).noInk(), torus(.1462, .0115, '#3a1636', 5, 22).rot(Math.PI / 2, 0, 0).noInk()]; l.forEach((p) => p.at(s * EX, EY, EZ)); o.push(on(n, l)); }
  on('HD', [1, -1].flatMap((s) => [mk(new THREE.SphereGeometry(.1445, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#f3b794').rot(.52, 0, s * .1).at(s * EX, EY, EZ).noInk(), torus(.1447, .006, '#c97a6a', 4, 20).rot(Math.PI / 2 + .52, 0, s * .1).at(s * EX, EY, EZ).noInk()])).forEach((p) => o.push(p));
  for (const [n, s] of [['GLL', 1], ['GLR', -1]]) o.push(on(n, [disc(.15, '#d8fbff', 24).rot(0, s * yaw, 0).at(s * EX, EY, EZ + .165).lit(1).noInk()]));
  o.push(on('STAR', [extrude(starPts(4, .3, .16), .004, '#ffffff').at(EX + .13, EY + .13, EZ + .2).lit(3).noInk()]));
  // brows: wild and white
  const brow = [horn([[.03, .205, .368], [.1, .238, .398], [.19, .262, .372], [.31, .215, .262]], (t) => .03 + .024 * Math.sin(Math.min(1, t * 1.2) * Math.PI), '#ffffff', 10, 9)]; for (const [x, y, z, a, l, w] of [[.075, .243, .388, .75, .05, .032], [.125, .265, .39, .4, .066, .036], [.18, .285, .372, 0, .075, .038], [.235, .272, .335, -.45, .08, .038], [.29, .24, .285, -.95, .1, .034]]) brow.push(horn([[.015, -.035, 0], [.006, 0, .01], [0, l * .55, .006], [-.012, l, -.012]], (t) => w * Math.pow(Math.max(0, 1 - Math.pow(t, 2.2)), .8) * (.75 + .5 * Math.min(1, t * 3)), '#ffffff', 5, 7).rot(0, 0, a).at(x, y, z).ink(.8)); const BL = brow.map((p) => p.lit(.08)), BR = BL.map((p) => p.mirror()); o.push(on('BRL', BL), on('BRR', BR));
  // mouths
  const LIP = '#e8194f', DK = '#6b1230'; const mz = fz(0, -.27).p.z; const arc = (d, r, c, y0, w, l) => tube([-1, -.55, 0, .55, 1].map((u) => { const x = u * w; return [x, y0 + d * (1 - u * u), fz(x, y0 + d * (1 - u * u)).p.z + l]; }), r, c, 12, 6);
  o.push(on('MF', [arc(.045, .021, LIP, -.3, .105, .004).ink(.5), arc(.04, .021, LIP, -.327, .085, .006).ink(.5), arc(.043, .0085, DK, -.313, .125, .022).noInk()]));
  o.push(on('MS', [arc(-.05, .021, LIP, -.245, .12, .004).ink(.5), arc(-.055, .021, LIP, -.265, .095, .006).ink(.5), arc(-.052, .0085, DK, -.253, .145, .022).noInk()]));
  o.push(on('MO', [torus(.075, .022, LIP, 7, 18).scl(1.15, 1, 1).at(0, -.275, mz + .012).ink(.5), blob(.085, .073, .02, '#4a0c24', 1, 14, 9).at(0, -.275, mz + .008).noInk(), rbox(.105, .028, .02, '#fff', .008).at(0, -.232, mz + .026).noInk(), blob(.045, .025, .012, '#ff6f91', 1, 9, 6).at(0, -.318, mz + .024).noInk()]));
  // curlers
  const cd = [[0, .84, .54, .36], [0, 1, -.16, .38], [0, .72, -.72, .36], [0, .12, -1, .34], [.74, .62, .34, .3], [-.74, .62, .34, .3], [.8, .5, -.42, .3], [-.8, .5, -.42, .3], [.66, -.02, -.8, .26], [-.66, -.02, -.8, .26]];
  cd.forEach(([x, y, z, len], i) => {
    const n = new THREE.Vector3(x, y, z).normalize(), t = (i < 4 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, .15, 1)); t.addScaledVector(n, -t.dot(n)).normalize(); const u = new THREE.Vector3().crossVectors(t, n); const P = n.clone().multiplyScalar(.425).add(new THREE.Vector3(0, .1, -.1));
    const c = [cyl(.082, .082, len, '#ff4fa3', 12, true).rot(0, 0, Math.PI / 2), ...[-1, 1].flatMap((s) => [torus(.08, .017, '#ff8fc8', 6, 12).rot(0, Math.PI / 2, 0).at(s * len / 2, 0, 0), disc(.075, '#7d0f4a', 10).rot(0, s * Math.PI / 2, 0).at(s * (len / 2 - .012), 0, 0).noInk()]), blob(len * .33, .116, .116, HAIR, .55, 14, 8).at(0, .012, 0), torus(.117, .007, net, 3, 14).rot(0, Math.PI / 2, 0).at(len * .12, .012, 0).noInk(), torus(.117, .007, net, 3, 14).rot(0, Math.PI / 2, 0).at(-len * .12, .012, 0).noInk(), cone(.115, .5, HAIR, 9).at(0, -.24, 0)];
    const m = new THREE.Matrix4().makeBasis(t, n, u.negate().multiplyScalar(-1)); if (m.determinant() < 0) m.makeBasis(t, n, u.negate()); c.forEach((p) => p._m(m).at(P.x, P.y, P.z)); pivot('C' + i, P.x + HC[0], P.y + HC[1], P.z + HC[2]); BONES[BI['C' + i]].n = n; o.push(on('C' + i, c));
  });
  o.flat(Infinity).forEach((p) => p.at(...HC));
  return o;
}

function tea() {
  const cup = [lathe([[0, 0], [.055, 0], [.06, .015], [.045, .025], [.095, .06], [.125, .12], [.135, .17], [.125, .17], [.112, .12], [0, .06]], '#fffaf2', 18), torus(.05, .014, '#fffaf2', 6, 12).scl(1, 1.15, 1).at(.15, .1, 0), torus(.131, .008, GOLD, 5, 20).rot(Math.PI / 2, 0, 0).at(0, .17, 0).noInk(), disc(.119, '#c2611c', 16).rot(-Math.PI / 2, 0, 0).at(0, .14, 0).lit(.25).noInk()];
  const s = cup[0]; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + .5, h = hit(s, [Math.sin(a) * 2, .1, Math.cos(a) * 2], [-Math.sin(a), 0, -Math.cos(a)]); if (h) cup.push(...flower(.03, '#ff5fa2', GOLD).map((p) => stick(p, h, .006))); }
  const sau = [lathe([[0, 0], [.09, 0], [.21, .035], [.215, .045], [.09, .018], [0, .015]], '#fffaf2', 20), torus(.212, .008, GOLD, 5, 22).rot(Math.PI / 2, 0, 0).at(0, .042, 0).noInk(), blob(.045, .012, .03, '#d99a4e', .6, 8, 5).at(.13, .045, .04).ink(.6)];
  return [on('CUP', cup), on('SAU', sau)];
}

function costume() {
  const o = [];
  // stage 2: central London stuck to the bumper
  { const b = []; const bus = [rbox(.24, .3, .56, '#ff2f2f', .03).at(0, .15, 0), box(.246, .055, .5, '#bff0ff').at(0, .1, 0).noInk(), box(.246, .055, .5, '#bff0ff').at(0, .22, 0).noInk(), box(.2, .08, .57, '#bff0ff').at(0, .1, 0).noInk(), box(.16, .045, .575, '#ffe14d').at(0, .265, 0).lit(.6).noInk(), ...[-1, 1].flatMap((s) => [-.17, .17].map((z) => cyl(.05, .05, .03, BLK, 8).rot(0, 0, Math.PI / 2).at(s * .115, 0, z)))]; bus.forEach((p) => p.rot(.2, 1.35, .35).at(-.12, .42, 1.3)); b.push(...bus);
    b.push(cone(.075, .2, '#ff7a1e', 10).rot(0, 0, -.5).at(.36, .52, 1.22), cyl(.05, .062, .045, '#fff', 10).rot(0, 0, -.5).at(.36, .52, 1.22).noInk()); o.push(on('K1', b));
    const Y = '#ffc61e', c = [box(.06, .95, .06, Y).at(0, .47, 0), box(.05, .05, .95, Y).at(0, .93, .2), box(.12, .1, .14, '#e0243c').at(0, .9, -.2), box(.09, .1, .1, '#bff0ff').at(.02, .83, .06), box(.012, .3, .012, BLK).at(0, .76, .56).noInk(), torus(.035, .012, BLK, 4, 8).at(0, .6, .56)]; for (let i = 0; i < 6; i++) c.push(box(.064, .02, .1, '#a86a00').rot(.7 * (i % 2 ? 1 : -1), 0, 0).at(0, .1 + i * .14, 0).noInk()); c.forEach((p) => p.scl(.9).rot(0, .5, .42).at(-.5, .85, -.3)); o.push(on('K1B', c)); }
  // stage 3: satellite dish + orbiting clouds
  { const d = [lathe([[0, 0], [.12, .02], [.24, .09], [.3, .16], [.285, .16], [.22, .1], [0, .025]], '#eef2ff', 18), cyl(.012, .012, .24, CHD, 5).at(0, .14, 0), sph(.035, '#ff3b2e', 8, 6).at(0, .27, 0).lit(2)]; d.forEach((p) => p.rot(.9, .6, 0).at(.5, 1.55, -.86)); d.push(cyl(.025, .03, .32, CHR, 6).at(.5, 1.38, -.88)); o.push(on('K2', d));
    const c = []; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, r = 1.3 + .08 * Math.sin(i * 2.1); for (const [dx, dy, q] of [[0, 0, .17], [.17, -.03, .12], [-.16, -.035, .13]]) c.push(blob(q * 1.1, q * .8, q, '#ffffff', 1, 9, 6).at(dx, .5 + dy + .06 * Math.sin(i * 1.7), r).rot(0, a, 0).lit(.1)); } o.push(on('K2B', c)); }
  // stage 4: Saturn, as a hat
  { const s = [sph(.36, '#ffcf7a', 26, 22)]; const ring = (r0, r1, c, l = .1) => { const g = new THREE.RingGeometry(r0, r1, 40, 1); g.rotateX(-Math.PI / 2); const a = mk(g, c).lit(l), b = a.clone().rot(Math.PI, 0, 0); return [a.at(0, .004, 0).noInk(), b.at(0, -.004, 0).noInk()]; };
    s.push(...ring(.45, .53, '#c98dff', .3), ...ring(.54, .68, '#ffe9b8', .3), ...ring(.695, .76, '#ff8fc8', .35), torus(.765, .012, '#ff5fa2', 4, 40).rot(Math.PI / 2, 0, 0)); const t = [HC[0], HC[1] + .66, HC[2] - .04], up = [Math.sin(.3), Math.cos(.3) * Math.cos(.18), Math.cos(.3) * Math.sin(.18)]; s.forEach((q) => q.rot(.18, 0, -.3).at(...t));
    s[0].dye((x, y, z) => { const v = (x - t[0]) * up[0] + (y - t[1]) * up[1] + (z - t[2]) * up[2]; return v > .24 ? '#e88a4e' : v > .13 ? '#ffc470' : v > .05 ? '#ff9f5a' : v > -.05 ? '#ffe2a0' : v > -.14 ? '#ffb85c' : '#f0905a'; }); o.push(on('K3', s)); }
  // stage 5: galaxy shawl + star crown
  { const s = []; const sh = blob(.55, .34, .47, '#3a1a8f', .9, 30, 16).warp((v) => { const a = Math.atan2(v.x, v.z); if (v.y < 0) { v.y = -Math.abs(v.y) * (1.25 + .16 * Math.cos(a * 11)); v.x *= 1.06; v.z *= 1.1; } if (v.z > .05) { const k = Math.min(1, Math.abs(v.x) / .28); v.y += (1 - k) * .1; } }, 70).at(0, 1.47, -.4); sh.dye((x, y, z) => { const q = Math.sin(x * 9 + y * 7) + Math.sin(z * 11 - y * 5); return q > .7 ? '#c02fd0' : q > -.2 ? '#5a2fd0' : '#24107a'; }).lit(.35); s.push(sh);
    for (let i = 0; i < 34; i++) { const a = i * 2.4, y = 1.18 + ((i * 7) % 34) / 34 * .56, h = hit(sh, [Math.sin(a) * 3, y, -.4 + Math.cos(a) * 3], [-Math.sin(a), 0, -Math.cos(a)]); if (h) s.push(stick(extrude(starPts(i % 3 ? 4 : 5, i % 3 ? .038 : .055, .4), .004, i % 4 ? '#fff6c2' : '#7df0ff'), h, .014, a).lit(2).noInk()); }
    o.push(on('K4', s)); const c = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; c.push(extrude(starPts(5, i % 2 ? .07 : .11, .45), .03, i % 2 ? '#7df0ff' : '#ffe14d', .008).at(0, .0, .62).rot(0, a, 0).at(0, HC[1] + .42, HC[2] - .05).lit(1.4).ink(.6)); } o.push(on('K4B', c)); }
  return o;
}

export const _parts = () => [scooter(), body(), head(), tea(), costume()];
export const buildNan = (q = 1) => { LOD.q = q; try { return build(_parts()); } finally { LOD.q = 1; } };
