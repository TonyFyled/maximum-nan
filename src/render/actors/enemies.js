// All 20 enemies + pickups + crowns + shadows + launched corpses. One instanced draw (plus one ink draw) per type; empty types cost nothing.
import * as THREE from 'three';
import { makeRng, clamp, damp, ease } from '../../core/rng.js';
import { ENEMIES, MAX_ENEMIES } from '../../core/data.js';
import { U, BEND_GLSL } from '../materials.js';
import { MODELS } from './enemyModels.js';
import { build, herdMats, LOD, box, blob, torus, disc, extrude, cone, ico, cyl, sph } from './kit.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
const MAX_DEAD = 120;

/** Crowd with a per-instance animation phase (iFx.w) and coloured outline (iAct.rgb) */
class Herd {
  constructor(scene, model, max, o = {}) {
    this.max = max; this.n = 0; const inst = (n, k) => new THREE.InstancedBufferAttribute(new Float32Array(max * n).fill(k || 0), n).setUsage(THREE.DynamicDrawUsage);
    this.mat = inst(16); this.fx = inst(4); this.act = inst(4); this.col = inst(3, 1); this.attrs = [this.mat, this.fx, this.act, this.col]; const ms = herdMats({ motion: !!model.solid.attributes.aMot, thick: o.thick, toon: o.toon }); this.meshes = [];
    const add = (geo, mat) => { geo.setAttribute('iFx', this.fx); geo.setAttribute('iAct', this.act); const m = new THREE.InstancedMesh(geo, mat, 0); m.instanceMatrix = this.mat; m.instanceColor = this.col; m.count = 0; m.visible = false; m.frustumCulled = false; scene.add(m); this.meshes.push(m); return m; };
    add(model.solid, ms.solid); if (model.line && o.outline !== false) add(model.line, ms.line).instanceColor = null;
  }
  begin() { this.n = 0; }
  add(x, y, z, rx, ry, rz, sx, sy, sz, flash, glow, tint, tintAmt, ph, ar = 0, ag = 0, ab = 0, act = 0) {
    if (this.n >= this.max) return; const i = this.n++; M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz)); M.toArray(this.mat.array, i * 16);
    this.fx.setXYZW(i, flash, glow, tint == null ? 0 : tintAmt, ph); this.act.setXYZW(i, ar, ag, ab, act); if (tint != null) { C.set(tint); this.col.setXYZ(i, C.r, C.g, C.b); }
  }
  end() { const n = this.n; for (const m of this.meshes) { m.count = n; m.visible = n > 0; } if (n) for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
}

/** soft fake shadows: one instanced quad batch */
function createShadows(scene, max) {
  const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { ...U },
    vertexShader: `${BEND_GLSL} varying vec2 q; varying float a, f; uniform float uFogNear, uFogFar; void main(){ q = position.xz; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); a = instanceColor.r; w.xyz = bend(w.xyz); f = smoothstep(uFogNear, uFogFar, distance(cameraPosition, w.xyz)); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: 'varying vec2 q; varying float a, f; uniform vec3 uInk; void main(){ float d = dot(q, q); if (d > 1.) discard; gl_FragColor = vec4(uInk * .6, a * (1. - f) * smoothstep(1., .35, d)); }' }), max);
  m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.renderOrder = 1; m.count = 0; scene.add(m); let n = 0;
  return { begin() { n = 0; }, add(x, z, r, h, k = 1, rz = r, ry = 0) { if (n >= max) return; const f = 1 / (1 + h * 0.16); M.compose(P.set(x, 0.05, z), Q.setFromEuler(E.set(0, ry, 0, 'YXZ')), S.set(r * (0.75 + 0.25 * f), 1, rz * (0.75 + 0.25 * f))); m.setMatrixAt(n, M); m.instanceColor.array[n * 3] = 0.52 * k * f; n++; },
    end() { m.count = n; m.visible = n > 0; if (n) for (const a of [m.instanceMatrix, m.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } } };
}

export function createEnemies(ctx) {
  const { scene, camera, renderer } = ctx; const herds = {}, close = {}, tris = {};   // herds: gameplay detail. close: used per instance when it is big on screen
  const make = (m, q) => { LOD.q = q; try { return build(m.parts()); } finally { LOD.q = 1; } };
  for (const k of Object.keys(ENEMIES)) { const m = MODELS[k], lo = make(m, m.q ?? 0.42), hi = make(m, 1); tris[k] = [hi.tris, lo.tris]; herds[k] = new Herd(scene, lo, MAX_ENEMIES + MAX_DEAD); close[k] = new Herd(scene, hi, MAX_ENEMIES + MAX_DEAD); }
  const crownPts = []; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; crownPts.push(cone(.13, .36, '#ffd21e', 4).at(0, .28, .36).rot(0, a, 0).lit(.5), ico(.055, i % 2 ? '#ff2e88' : '#2ee6ff', 0).at(0, .5, .36).rot(0, a, 0).lit(1.6).noInk()); }
  const crown = new Herd(scene, build([cyl(.42, .38, .2, '#ffc01e', 12, true).lit(.5), cyl(.36, .4, .2, '#a8650a', 12, true).scl(-1, 1, 1).noInk(), torus(.4, .04, '#fff1b0', 5, 14).rot(Math.PI / 2, 0, 0).at(0, -.08, 0).lit(.6).noInk(), ...crownPts]), 60);
  const shadows = createShadows(scene, MAX_ENEMIES + 16);
  // pickups
  const pk = {
    xp: build([box(.44, .44, .44, '#35dcff').warp((v) => { v.multiplyScalar(1 - .06 * Math.sin(v.x * 40)); }, 20).lit(.55), box(.3, .3, .452, '#d8fbff').lit(.8).noInk(), box(.452, .3, .3, '#d8fbff').lit(.8).noInk(), box(.3, .452, .3, '#d8fbff').lit(.8).noInk()]),
    xpBig: build([blob(.34, .4, .16, '#ffb52e', .4, 12, 8).lit(.7), blob(.2, .24, .172, '#fff0b0', .5, 10, 6).lit(1).noInk(), cyl(.012, .012, .36, '#fff6e0', 4).rot(0, 0, -.5).at(.1, .55, 0).lit(.6).ink(.5), box(.2, .2, .04, '#ff2e88').rot(0, 0, .2).at(.22, .74, 0).lit(.6)]),
    biscuit: build([blob(.62, .13, .44, '#f0b04e', .32, 14, 6).at(0, .13, 0), blob(.585, .075, .41, '#fff3c4', .32, 14, 5).lit(.25), blob(.62, .13, .44, '#f0b04e', .32, 14, 6).at(0, -.13, 0), torus(.3, .035, '#c97b22', 4, 14).scl(1.25, .8, 1).rot(Math.PI / 2, 0, 0).at(0, .255, 0).noInk(), extrude([[0, .12], [.17, 0], [0, -.12], [-.17, 0]], .04, '#c97b22').rot(Math.PI / 2, 0, 0).at(0, .262, 0).noInk(), ...[[-.5, .32], [.5, .32], [-.5, -.32], [.5, -.32]].map(([x, z]) => ico(.045, '#c97b22', 0).at(x, .25, z).noInk())]),
    magnet: build([torus(.4, .15, '#ff2740', 8, 14, Math.PI).lit(.3), ...[-1, 1].flatMap((s) => [cyl(.15, .15, .28, '#ff2740', 8).at(s * .4, -.14, 0).lit(.3), cyl(.155, .155, .2, '#eef4ff', 8).at(s * .4, -.36, 0).lit(.3)]), extrude([[-.05, .16], [.09, .02], [.0, .02], [.07, -.16], [-.09, .02], [0, .02]], .04, '#ffe600').at(0, -.62, 0).lit(1.6).noInk()]),
  };
  for (const k of Object.keys(pk)) { tris[k] = pk[k].tris; pk[k] = new Herd(scene, pk[k], k === 'xp' ? 500 : 120); }
  void disc; void sph;

  // per-slot smoothing (contract gives no "time in state")
  const act = new Float32Array(MAX_ENEMIES), uid = new Int32Array(MAX_ENEMIES).fill(-1), yaw = new Float32Array(MAX_ENEMIES), bank = new Float32Array(MAX_ENEMIES);
  let rng = makeRng(77), ci = 0; const dead = Array.from({ length: MAX_DEAD }, () => ({ on: false, type: 'gnome', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, s: 1, t: 0, dur: 1, ph: 0, elite: false }));
  const RED = 0xff3010, GOLD = 0xffd45e;

  return {
    herds, close, tris, pk,
    update(view) {
      const { G, events, t } = view, sdt = ctx.app?.paused ? 0 : view.simDt, p = G.player;
      if (view.reset) { rng = makeRng(77); for (const d of dead) d.on = false; uid.fill(-1); }
      for (const k in herds) { herds[k].begin(); close[k].begin(); } crown.begin(); const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, near = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360)) / 110, near2 = near * near, pick = (ty, x, y, z) => ((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 < near2 ? close : herds)[ty]; shadows.begin();
      // Nan
      { const lift = Math.max(0, p.y) + (p.ultT > 0 ? 2.2 : 0); shadows.add(p.x, p.z, 0.95, lift, 1.1, 1.55, p.face); }
      for (const e of G.enemies) {
        if (!e.alive) continue; const m = MODELS[e.type]; if (!m) continue; const i = e.slot;
        const target = e.state === 'windup' ? -1 : e.state === 'charge' ? 1 : 0; if (uid[i] !== e.uid) { uid[i] = e.uid; act[i] = target; yaw[i] = e.rot; bank[i] = 0; }
        act[i] = damp(act[i], target, target < 0 ? 9 : 16, sdt); let dy = (e.rot - yaw[i]) % 6.28319; if (dy > 3.14159) dy -= 6.28319; if (dy < -3.14159) dy += 6.28319; bank[i] = damp(bank[i], clamp(-dy * 6, -0.5, 0.5), 8, sdt); yaw[i] = e.rot;
        const a = act[i], wu = Math.max(0, -a), chg = Math.max(0, a), u = (e.uid * 0.6180339) % 1, T = e.t, mv = clamp(Math.hypot(e.vx, e.vz) / 6, 0, 1.6); const rate = m.rate * (0.9 + 0.2 * u) * (1 + chg * 1.2);
        let x = e.x, y = e.y, z = e.z, rx = m.up ?? 0, rz = 0, sx = 1, sy = 1, sz = 1, ph = T * rate + u * 6.283, mouth = 0, ry = e.rot, shy = e.y, glow = 0;
        switch (m.gait) {
          case 'hop': { const q = ph, h = Math.abs(Math.sin(q)); y += h * 0.34; rz = Math.sin(q) * 0.13; rx += 0.1 * mv; const sq = Math.pow(1 - h, 3) * 0.2; sy = 1 - sq + h * 0.06; sx = sz = 1 + sq * 0.7; break; }
          case 'pogo': { const h = Math.abs(Math.sin(ph)); y += h * h * 1.0; rx += Math.cos(ph * 2) * 0.12; rz = Math.sin(ph * 0.5) * 0.16; const sq = Math.pow(1 - h, 4) * 0.26; sy = 1 - sq + h * 0.05; sx = sz = 1 + sq * 0.5; break; }
          case 'waddle': { rz = Math.sin(ph) * 0.13; y += Math.abs(Math.sin(ph)) * 0.16; ry += Math.sin(ph) * 0.12; sy = 1 + Math.sin(ph * 2) * 0.04; mouth = Math.max(0, a) * 0.9 + wu * 0.25 * (0.5 + 0.5 * Math.sin(T * 40)); break; }
          case 'car': { const j = Math.sin(T * 23 + u * 9); y += Math.abs(Math.sin(ph * 0.55)) * 0.09; rz = j * 0.025 + bank[i] * 0.5; rx += Math.sin(ph * 0.55) * 0.045 - 0.05 * mv; sy = 1 + j * 0.02; break; }
          case 'tank': { rx += Math.sin(ph * 0.5) * 0.05; y += Math.abs(Math.sin(ph * 0.5)) * 0.05; if (e.state === 'fire') { rx += -0.22; sz = 0.86; sy = 1.08; } break; }
          case 'bird': { y += Math.sin(ph) * 0.16; rx += 0.12 + 0.2 * mv; rz = bank[i] * 1.2 + Math.sin(T * 2.1 + u * 6) * 0.18; break; }
          case 'heli': { y += Math.sin(T * 2.4 + u * 6) * 0.22; rx += 0.16 * mv; rz = bank[i] + Math.sin(T * 1.7 + u * 6) * 0.12; break; }
          case 'hover': { y += Math.sin(T * 2.2 + u * 6) * 0.2; rx += Math.sin(T * 2.9 + u * 6) * 0.12 + 0.12 * mv; rz = Math.cos(T * 2.5 + u * 6) * 0.14; if (e.state === 'fire') { sy = 0.82; sx = sz = 1.12; } break; }
          case 'flap': { y += Math.sin(ph + 1.2) * 0.2; rx += 0.1; rz = bank[i] + Math.sin(T * 1.6 + u * 6) * 0.2; break; }
          case 'rock': { y += Math.sin(T * 1.8 + u * 6) * 0.14; rx += Math.sin(T * 1.3 + u * 6) * 0.1; rz = Math.sin(T * 1.7 + u * 6) * 0.14; break; }
          case 'planet': { y += Math.sin(T * 1.5 + u * 6) * 0.16; rz = Math.sin(T * 1.9 + u * 6) * 0.12; const b = Math.sin(T * 3.1 + u * 6) * 0.025; sy = 1 + b; sx = sz = 1 - b; break; }
          case 'spin': { y += Math.sin(T * 2.1 + u * 6) * 0.15; rz = Math.sin(T * 1.4 + u * 6) * 0.22; glow = 0.15 + 0.15 * Math.sin(T * 6 + u * 6); break; }
          case 'hole': { y += Math.sin(T * 1.2 + u * 6) * 0.14; rz = Math.sin(T * 0.9 + u * 6) * 0.1; const b = 1 + 0.05 * Math.sin(T * 5); sx = sy = sz = b; break; }
          case 'quasar': { y += Math.sin(T * 2 + u * 6) * 0.16; rz = Math.sin(T * 1.5 + u * 6) * 0.2; rx += Math.cos(T * 1.2 + u * 6) * 0.12; break; }
          default: { y += Math.sin(T * 3 + u * 6) * 0.18; rz = Math.sin(T * 2.3 + u * 6) * 0.14; rx += 0.1 * mv; }
        }
        // pop-in with overshoot, wind-up shiver + lean back, charge stretch, squash on hit
        const pop = e.spawnT < 1 ? Math.max(0.001, ease.outBack(clamp(e.spawnT, 0, 1))) : 1; if (e.spawnT < 1) { sy *= 0.7 + 0.3 * pop + 0.45 * Math.sin(Math.PI * clamp(e.spawnT, 0, 1)); y += (1 - e.spawnT) * 0.6; }
        rx += -0.32 * wu + 0.24 * chg; sy *= 1 - 0.16 * wu - 0.12 * chg; sz *= 1 - 0.06 * wu + 0.26 * chg; sx *= 1 + 0.14 * wu - 0.08 * chg; if (wu > 0.05) { x += Math.sin(T * 71 + u * 9) * 0.07 * wu; z += Math.cos(T * 63 + u * 5) * 0.07 * wu; }
        const f = clamp(e.flash, 0, 1), k = e.scale * pop * (1 + f * 0.12); sy *= 1 - f * 0.14; sx *= 1 + f * 0.1; sz *= 1 + f * 0.1;
        let tint = null, ta = 0, ar = 0, ag = 0, ab = 0; if (e.elite) { tint = GOLD; ta = 0.35; glow += 0.22; ar = 2.4; ag = 1.35; ab = 0.12; } if (m.line) { ar = m.line[0]; ag = m.line[1]; ab = m.line[2]; }
        if (wu > 0.05) { const b = wu * (0.6 + 0.4 * Math.sin(T * 38)); tint = RED; ta = 0.62 * b; glow += 0.5 * b; ar = Math.max(ar, 2.6 * b); ag *= 1 - b; ab *= 1 - b; }
        pick(e.type, x, y, z).add(x, y, z, rx, ry, rz, sx * k, sy * k, sz * k, f * f * 0.9, glow, tint, ta, ph, ar, ag, ab, mouth);
        shadows.add(e.x, e.z, m.sh * e.scale * pop, Math.max(0, y - 0.1) + (shy > 0 ? 0.3 : 0));
        if (e.elite) { const top = y + m.h * e.scale * sy * pop + 0.35 + Math.sin(T * 3) * 0.1; crown.add(e.x + Math.sin(ry) * rx * m.h, top, e.z + Math.cos(ry) * rx * m.h, 0.08 * Math.sin(T * 2.3), T * 1.8, 0.1, pop * (0.75 + 0.3 * e.scale), pop * (0.75 + 0.3 * e.scale), pop * (0.75 + 0.3 * e.scale), 0, 0.25 + 0.25 * Math.sin(T * 7), null, 0, 0, 1.6, 0.7, 0); }
      }
      // deaths: launched, spinning, shrinking
      for (const ev of events) if (ev.type === 'kill' && MODELS[ev.etype]) {
        const d = dead[ci]; ci = (ci + 1) % MAX_DEAD; const dx = ev.x - p.x, dz = ev.z - p.z, l = Math.hypot(dx, dz) || 1, big = clamp(ev.r / 1.2, 0.6, 2.4), w = rng.range(-0.5, 0.5), c = Math.cos(w), s = Math.sin(w), nx = (dx * c - dz * s) / l, nz = (dx * s + dz * c) / l, k = (ev.w === 'dash' ? 1.7 : ev.w === 'ult' ? 1.3 : 1) / Math.sqrt(big), def = ENEMIES[ev.etype];
        d.on = true; d.type = ev.etype; d.x = ev.x; d.z = ev.z; d.y = Math.max(def.y, ev.y - def.r); d.vx = nx * rng.range(7, 13) * k; d.vz = nz * rng.range(7, 13) * k; d.vy = rng.range(11, 17) * Math.sqrt(k) * (ev.w === 'ult' ? 1.4 : 1); d.ry = Math.atan2(-dx, -dz); d.rx = d.rz = 0; d.wx = -rng.range(7, 15) * k; d.wy = rng.range(-8, 8); d.wz = rng.range(-7, 7); d.s = ev.elite ? 1.8 : 1; d.elite = !!ev.elite; d.t = 0; d.dur = rng.range(0.55, 0.8) * (0.9 + 0.2 * big); d.ph = rng.range(0, 20);
      }
      for (const d of dead) { if (!d.on) continue; d.t += sdt; if (d.t >= d.dur) { d.on = false; continue; } const m = MODELS[d.type], q = d.t / d.dur; d.vy -= 34 * sdt; d.x += d.vx * sdt; d.y += d.vy * sdt; d.z += d.vz * sdt; if (d.y < 0 && d.vy < 0) { d.y = 0; d.vy *= -0.5; } d.rx += d.wx * sdt; d.ry += d.wy * sdt; d.rz += d.wz * sdt;
        const hc = m.h * 0.45 * d.s, st = 1 + 0.5 * Math.exp(-d.t * 14), k = d.s * (q < 0.5 ? 1 : 1 - ease.inOut((q - 0.5) / 0.5)) * (1 + 0.15 * Math.exp(-d.t * 10)); if (k < 0.02) continue;
        E.set(d.rx, d.ry, d.rz, 'YXZ'); P.set(0, hc, 0).applyEuler(E); const fl = clamp(1 - d.t / 0.09, 0, 1); pick(d.type, d.x, d.y, d.z).add(d.x - P.x, d.y + hc - P.y, d.z - P.z, d.rx, d.ry, d.rz, k / Math.sqrt(st), k * st, k / Math.sqrt(st), fl, 0.1, 0xffb0a0, 0.35, d.ph + d.t * 40, 0, 0, 0, 0.7); }
      for (const k in herds) { herds[k].end(); close[k].end(); } crown.end();
      // pickups
      for (const k in pk) pk[k].begin();
      for (const o of G.pickups) { if (!o.alive) continue; const h = pk[o.kind]; if (!h) continue; const u = (o.slot * 0.618) % 1, pop = o.t < 0.35 ? Math.max(0.01, ease.outBack(o.t / 0.35)) : 1, b = Math.sin(o.t * 4 + u * 6.28), pu = 0.5 + 0.5 * Math.sin(t * 6 + u * 6.28), y = o.y + b * 0.14 + (o.t < 0.35 ? Math.sin((o.t / 0.35) * Math.PI) * 0.8 : 0), sp = o.mag ? 9 : 2.6, st = o.mag ? 1.25 : 1;
        if (o.kind === 'xp') h.add(o.x, y, o.z, 0.5, o.t * sp + u * 6, 0.4, pop, pop, pop * st, 0, 0.1 + 0.35 * pu, null, 0, 0); else if (o.kind === 'xpBig') h.add(o.x, y + 0.15, o.z, -0.25, o.t * sp + u * 6, 0.12 * b, pop * 1.25, pop * 1.25, pop * 1.25, 0, 0.1 + 0.45 * pu, null, 0, 0, 0.9, 0.45, 0); else if (o.kind === 'biscuit') h.add(o.x, y + 0.2, o.z, 0.75, Math.sin(o.t * 1.6) * 0.7, 0.1 * b, pop * 1.15, pop * 1.15, pop * 1.15, 0, 0.08 + 0.2 * pu, null, 0, 0, 1.3 * pu, 0.55 * pu, 0.05); else h.add(o.x, y + 0.55, o.z, -0.2, o.t * sp * 0.7, 0.2 * b, pop * 1.1, pop * 1.1, pop * 1.1, 0, 0.1 + 0.3 * pu, null, 0, 0, 0.2, 0.9 * pu, 1.3 * pu);
        if (o.kind !== 'xp') shadows.add(o.x, o.z, 0.45, 0.6, 0.8); }
      for (const k in pk) pk[k].end(); shadows.end();
    },
  };
}
