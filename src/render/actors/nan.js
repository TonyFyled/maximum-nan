// Nan's rig: pose targets per game mode -> smoothed channels -> bones. Everything reads G only and is driven by dt (deterministic).
import * as THREE from 'three';
import { clamp, lerp, damp, ease, angDiff, TAU } from '../../core/rng.js';
import { ULT_DUR } from '../../core/state.js';
import { U, BEND_GLSL } from '../materials.js';
import { Crowd } from '../instanced.js';
import { buildNan, BONES, BI, HC, SH, SY, SZ, UL, FL } from './nanModel.js';
import { rigMats, build, ico, horn, extrude } from './kit.js';

const V = THREE.Vector3, M = THREE.Matrix4, NB = BONES.length, EPS = 1e-4;
const bump = (t, a, b, f = 0.15) => clamp((t - a) / f, 0, 1) * clamp((b - t) / f, 0, 1);      // soft 0-1-0 window
const seg = (t, a, b) => ease.inOut(clamp((t - a) / (b - a), 0, 1));
const wob = (t, s = 0) => Math.sin(t * 1.3 + s) * 0.5 + Math.sin(t * 2.17 + s * 3.1) * 0.3 + Math.sin(t * 3.7 + s * 1.7) * 0.2;

// channels: every animatable number, with smoothing speed
const CH = { lean: 9, pitch: 12, wheelie: 16, lift: 7, bob: 30, steer: 14, torY: 16, torX: 11, torZ: 11, hdY: 16, hdX: 13, hdZ: 11, neck: 14, brow: 16, browZ: 14, lid: 26, lidZ: 16, eyeX: 20, eyeY: 20, glare: 16, star: 24, mF: 26, mS: 20, mO: 26, moW: 26, flame: 16, hair: 9, cup: 18, sau: 18, cupT: 10, glow: 9, sit: 8, sx: 18, sy: 18, pvX: 10,
  lx: 20, ly: 20, lz: 20, rx: 20, ry: 20, rz: 20, lp: 12, rp: 12, wl: 14, wr: 14, eyeG: 14 };
const KEYS = Object.keys(CH);

export function createNan(ctx) {
  const { scene, camera } = ctx; const geo = buildNan(1), geoLo = buildNan(0.36);   // close-up / gameplay detail
  const uB = { value: new Float32Array(NB * 12) }, uBC = { value: new Float32Array(NB * 4).fill(1) }; for (let i = 0; i < NB; i++) uBC.value[i * 4 + 3] = 0;
  const uPull = { value: 0 };   // gameplay size: drawn as if this much nearer, so only things well in front of her can hide her
  const mats = rigMats(NB, { uB, uBC, uPull });
  const solid = new THREE.Mesh(geo.solid, mats.solid), line = new THREE.Mesh(geo.line, mats.line);
  // MAXIMUM NAN aura: the same body as a flaming back-face shell
  const uA = { value: 0 }, uC1 = { value: new THREE.Color(0xff2e88) }, uC2 = { value: new THREE.Color(0xffd23a) };
  const aura = new THREE.Mesh(geo.line, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { ...U, uPull, uB, uBC, uA, uC1, uC2 },
    vertexShader: `${BEND_GLSL} uniform float uTime, uA; attribute vec3 smoothN; varying float vH, vN; ${mats.head} void main(){ ${mats.M} vec4 w = m * vec4(position, 1.); vec3 n = normalize(mat3(m) * smoothN); float a = sin(w.x * 5.3 + w.z * 4.1 + uTime * 9.) * .5 + .5, b = sin(w.z * 7.7 - w.x * 3. - uTime * 13. + w.y * 4.) * .5 + .5; float up = smoothstep(-.2, .9, n.y); w.xyz += n * (.05 + .07 * a) * uA; w.y += up * (.08 + .4 * a * b) * uA; vH = position.y / 2.7; vN = a * b; w.xyz = bend(w.xyz); vec4 vp = viewMatrix * w; gl_Position = projectionMatrix * vp; vec4 far = projectionMatrix * (vp + vec4(normalize(vp.xyz) * 1.3 + vec3(0., 0., uPull), 0.)); gl_Position.z = far.z / far.w * gl_Position.w; }`,   // depth pushed back so it only shows around her
    fragmentShader: 'uniform vec3 uC1, uC2; uniform float uA; varying float vH, vN; void main(){ vec3 c = mix(uC1, uC2, smoothstep(.35, .5, vH * .55 + vN * .45)); gl_FragColor = vec4(c * (1.25 + vN * .9), 1.); }' }));
  // find-the-Nan: a hatched pink silhouette wherever something (a bus, nine UFOs) is in front of her. Drawn after the world and before Nan herself, so it never sees her own depth.
  const ghost = new THREE.Mesh(geoLo.line, new THREE.ShaderMaterial({ depthFunc: THREE.GreaterDepth, depthWrite: false, uniforms: { ...U, uPull, uB, uBC },
    vertexShader: `${BEND_GLSL} attribute vec3 smoothN; varying vec4 vS; ${mats.head} void main(){ ${mats.M} vec4 w = m * vec4(position, 1.); w.xyz += normalize(mat3(m) * smoothN) * .03 * min(1., length(m[0].xyz) * 2.5); w.xyz = bend(w.xyz); vec4 vp = viewMatrix * w; gl_Position = projectionMatrix * vp; vS = vec4(gl_Position.x * projectionMatrix[1][1] / projectionMatrix[0][0], gl_Position.y, 0., gl_Position.w); vec4 nr = projectionMatrix * (vp + vec4(0., 0., uPull + .4, 0.)); gl_Position.z = nr.z / nr.w * gl_Position.w; }`,
    fragmentShader: 'varying vec4 vS; void main(){ vec2 q = vS.xy / vS.w; gl_FragColor = fract((q.x + q.y) * 50.) > .5 ? vec4(.09, .01, .14, .72) : vec4(1.5, .14, .62, .95); }' }));
  // sticker edge: at gameplay size a hot pink-white rim sits outside a fatter ink line, so she reads on black space and on a white explosion alike
  const uK = { value: 0 }, uThick = mats.line.uniforms.uThick, thick0 = uThick.value, uRimAmt = (mats.solid.uniforms.uRimAmt = { value: 0.35 });
  const edge = new THREE.Mesh(geoLo.line, new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, uPull, uB, uBC, uK },
    vertexShader: `${BEND_GLSL} uniform float uK; attribute vec3 smoothN; varying float vP; ${mats.head} void main(){ ${mats.M} vec4 w = m * vec4(position, 1.); w.xyz += normalize(mat3(m) * smoothN) * uK * min(1., length(m[0].xyz) * 2.5); vP = position.y; w.xyz = bend(w.xyz); vec4 vp = viewMatrix * w; gl_Position = projectionMatrix * vp; vec4 nr = projectionMatrix * (vp + vec4(0., 0., uPull - .5, 0.)); gl_Position.z = nr.z / nr.w * gl_Position.w; }`,
    fragmentShader: 'varying float vP; void main(){ gl_FragColor = vec4(mix(vec3(1.5, .16, .62), vec3(1.7, 1.25, 1.5), smoothstep(.4, 1.5, vP)), 1.); }' }));
  // ground ring: a marker, so it ignores depth; Nan herself is drawn on top of it
  const uR = { value: new THREE.Vector4() }, ringG = new THREE.PlaneGeometry(2, 2, 6, 6); ringG.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringG, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { ...U, uR },
    vertexShader: `${BEND_GLSL} uniform vec4 uR; varying vec2 q; void main(){ q = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(bend(vec3(uR.x + q.x * 2.2, .06, uR.y + q.y * 2.2)), 1.); }`,
    fragmentShader: 'uniform vec4 uR; uniform float uTime; varying vec2 q; void main(){ float d = length(q), a = atan(q.x, q.y), w = fwidth(d); float dash = smoothstep(.02, .05, abs(fract(a * .9549 + uTime * .35) - .5) - .08); float ink = smoothstep(.70 - w, .70, d) * smoothstep(1., 1. - w, d), pink = smoothstep(.745 - w, .745, d) * smoothstep(.955, .955 - w, d), wh = smoothstep(.80 - w, .80, d) * smoothstep(.90, .90 - w, d) * dash; vec3 c = mix(vec3(.05, .01, .09), vec3(1.35, .1, .55), pink); c = mix(c, vec3(1.7, 1.45, 1.6), wh); float k = max(ink * .85, .16 * smoothstep(.7, .3, d) * step(d, .7)); gl_FragColor = vec4(d < .7 ? vec3(1.2, .12, .5) : c, k * uR.z); }' }));
  for (const m of [solid, line, aura, ghost, edge, ring]) { m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); m.material.transparent = true; } aura.visible = false;
  // order < 10: normal depth-sorted world. order > 20 (gameplay size only): after every particle and beam, so effects never bury her; solid things still hide her, and there the ghost shows.
  const ORDER = [[ghost, 0], [ring, 0.1], [edge, 0.2], [aura, 0.3], [solid, 0.4], [line, 0.5]];
  // small extras: steam, tea drops, snores
  const steam = new Crowd(scene, build([horn([[0, 0, 0], [.07, .14, .02], [-.05, .3, -.01], [.06, .46, .01], [-.02, .62, 0]], (q) => .042 * Math.sin(Math.PI * Math.min(1, q * .96 + .02)), '#ffffff', 16, 7).lit(.55)]).solid, 6, { outline: false }); steam.mesh.material.transparent = true; steam.mesh.material.uniforms.uOpacity.value = 0.8; steam.mesh.renderOrder = 4;
  const drops = new Crowd(scene, build([ico(1, '#d9701c', 1).lit(.75)]).solid, 90, { thick: 0.016 });
  const zed = new Crowd(scene, build([extrude([[-.5, .5], [.5, .5], [.5, .28], [-.12, -.28], [.5, -.28], [.5, -.5], [-.5, -.5], [-.5, -.28], [.12, .28], [-.5, .28]], .22, '#9fe6ff', .05).lit(.5)]).solid, 4);

  // rig
  const rig = new THREE.Object3D(), N = {}, inv = []; BONES.forEach(([name, par, x, y, z], i) => { const o = new THREE.Object3D(); o.rotation.order = 'YXZ'; const q = par ? BONES[BI[par]] : [0, 0, 0, 0, 0]; o.base = new V(x - q[2], y - q[3], z - q[4]); o.position.copy(o.base); (par ? N[par] : rig).add(o); N[name] = o; inv[i] = new M().makeTranslation(-x, -y, -z); });
  const S = {}, P = {}; for (const k of KEYS) S[k] = P[k] = 0;
  const st = { snap: true, mode: '', face: 0, turn: 0, tor: 0, spin: 0, dist: 0, arm: 0, thr: [9, 9], last: 9, bounceV: 0, bounce: 0, k: [0, 0, 0, 0], stage: -1, dashA: 0, talk: 0, hurt: 9, slam: 0, land: 0, ultA: 0, blink: 0 };
  const R = new M(), Rf = new M(), m1 = new M(), m2 = new M(), m3 = new M(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(), v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), sh = new V(), el = new V(), ax = new V(), hand = [new V(), new V()], cam = new V(), tmp = new V(), pole = [new V(), new V()], GR = new M(), GL = new M();
  const grip = (dx, dy, dz, zx, zy, zz) => { const y = new V(-dx, -dy, -dz).normalize(), z = new V(zx, zy, zz); z.addScaledVector(y, -z.dot(y)).normalize(); return new M().makeBasis(new V().crossVectors(y, z), y, z); };   // fingers point along d, curl towards z
  const GRIP_R = grip(0.75, 0.1, 0.65, 0.5, 0.1, -0.85), GRIP_L = grip(-0.8, 0.05, 0.55, 0, 1, 0);
  const uni = mats.solid.uniforms; uni.uFlash = { value: 0 };
  const tint = (n, r, g, b, a) => { const i = BI[n] * 4; uBC.value[i] = r; uBC.value[i + 1] = g; uBC.value[i + 2] = b; uBC.value[i + 3] = a; };

  /** two-bone IK in rig space. s = +1 left, -1 right. pole = elbow direction */
  function arm(s, T, pole, wrist, grip) {
    const U1 = s > 0 ? 'UAL' : 'UAR', F1 = s > 0 ? 'FAL' : 'FAR', H1 = s > 0 ? 'HNL' : 'HNR';
    sh.set(SH * s, SY, SZ).applyMatrix4(m3.multiplyMatrices(N.TOR.matrixWorld, inv[BI.TOR]));
    v1.subVectors(T, sh); let d = v1.length(); const reach = (UL + FL) * 0.995, str = d > reach ? d / reach : 1; const a = UL * str, b = FL * str; d = Math.max(d, 0.12); v1.normalize();
    ax.crossVectors(v1, pole); if (ax.lengthSq() < 1e-5) ax.set(1, 0, 0); ax.normalize();
    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA); v2.crossVectors(ax, v1).negate(); if (v2.dot(pole) < 0) v2.negate();
    el.copy(sh).addScaledVector(v1, a * cosA).addScaledVector(v2, a * sinA);
    v3.subVectors(sh, el).normalize(); v4.crossVectors(ax, v3); N[U1].matrixWorld.makeBasis(ax, tmp.copy(v3).multiplyScalar(str), v4).setPosition(sh);
    v3.subVectors(el, T).normalize(); v4.crossVectors(ax, v3); N[F1].matrixWorld.makeBasis(ax, tmp.copy(v3).multiplyScalar(str), v4).setPosition(el);
    m1.makeBasis(ax, v3, v4); m2.makeRotationX(wrist); N[H1].matrixWorld.multiplyMatrices(m1, m2); if (grip) N[H1].matrixWorld.copy(grip); N[H1].matrixWorld.setPosition(T);
  }

  function pose(view, dt, rt) {      // fills P (targets) from the game state
    const { G } = view, p = G.player, t = view.t, mt = G.modeT, mode = G.mode; for (const k of KEYS) P[k] = 0;
    const sp = Math.hypot(p.vx, p.vz), mv = clamp(sp / 13, 0, 1.6), combat = mode === 'playing' || mode === 'levelup' || mode === 'bossDie';
    P.sx = P.sy = 1; P.lid = -0.78; P.mF = 1; P.brow = 0.25; P.flame = 0.16 + 0.3 * mv; P.lp = P.rp = 0;
    // hands: default on the bars (rest-space points, converted to torso space by the caller through 'bar')
    let L = 'bar', Rr = 'bar';
    const set = (s, x, y, z) => { if (s > 0) { P.lx = x; P.ly = y; P.lz = z; L = ''; } else { P.rx = x; P.ry = y; P.rz = z; Rr = ''; } };
    // breathing, idle sway
    const br = Math.sin(t * 2.1); P.torX = 0.03 + br * 0.012; P.hdZ = wob(t * 0.7, 2) * 0.05; P.hdX = -0.02 + br * 0.01; P.bob = br * 0.006;
    // world -> rig yaw of the camera, for side-eyes and face-cheating
    cam.subVectors(camera.position, v1.set(p.x, p.y + 2, p.z)); const cy = angDiff(p.face, Math.atan2(cam.x, cam.z)), cp = Math.atan2(cam.y, Math.hypot(cam.x, cam.z));
    const lookCam = (k, body = 0.3) => { const y = clamp(cy, -1.15, 1.15) * k, vis = Math.abs(cy) < 2 ? 1 : 0; P.torY += y * body * vis; P.hdY += y * (0.72 - body) * vis; P.eyeX += clamp(cy - y * 0.72, -0.5, 0.5) * vis; P.eyeY += clamp(cp, -0.4, 0.4) * vis; };
    const cupAt = (x, y, z, tilt) => { P.cup = 1; P.cupT = tilt; set(-1, x, y, z); P.rp = 1; }, saucer = (x, y, z) => { P.sau = 1; set(1, x, y, z); P.lp = 1; };
    const sip = (k) => { P.hdX = lerp(P.hdX, -0.1, k); cupAt(lerp(-0.06, 0.0, k), lerp(1.4, 1.735, k), lerp(0.2, 0.3, k), k * 0.55); };

    if (combat) {
      let d = angDiff(p.face, p.aim); if (Math.abs(d) > 2.6 && Math.sign(d) !== Math.sign(st.tor || d)) d += TAU * Math.sign(st.tor); st.tor = damp(st.tor, clamp(d, -3.3, 3.3), 14, dt); d = st.tor;
      const idle = p.shootT > 1.2 && p.hurtT > 1; P.torY = clamp(d, -2.3, 2.3) * (idle ? 0.35 : 0.8); P.hdY = clamp(d - P.torY, -1.1, 1.1);
      const wd = p.face + P.torY + P.hdY, face = Math.max(0, Math.cos(angDiff(wd, Math.atan2(cam.x, cam.z)))); P.hdX = -0.1 - 0.3 * face; P.torX = 0.06 + 0.1 * mv; P.brow = 0.75; P.lid = -0.62;
      // throwing: arms alternate; each throw is wind-up -> flick -> settle
      if (!idle) for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, q = st.thr[i]; const f = q < 0.05 ? q / 0.05 : Math.exp(-(q - 0.05) * 9); const act = p.shootT < 0.8; if (!act && i === 0) continue; set(s, s * lerp(0.5, 0.2, f), lerp(1.8, 1.62, f), lerp(-0.12, 0.62, f)); P[s > 0 ? 'wl' : 'wr'] = lerp(-0.9, 0.5, f); P.torZ += s * 0.05 * f; P.hdZ += -s * 0.03 * f; }
      if (Math.abs(P.torY) > 0.9 && L === 'bar') set(1, 0.42, 1.25, 0.16); if (Math.abs(P.torY) > 0.9 && Rr === 'bar') set(-1, -0.42, 1.25, 0.16);
      if (G.combo.rank >= 4) { P.brow = 1; P.lid = -0.5; }
      if (p.dash.t > 0 || st.dashA > 0.25) { P.flame = 2.5; P.torX = 0.5; P.hdX = -0.45; P.wheelie = p.dash.t > 0 ? 0.42 : 0; P.brow = 1; L = Rr = 'bar'; P.torY *= 0.25; P.hdY *= 0.6; P.mF = 0; P.mO = 0.9; P.moW = 1.1; P.sy = 0.92; P.sx = 1.0; }
      if (p.hurtT < 0.55) { const k = 1 - p.hurtT / 0.55; P.torZ += Math.sin(p.hurtT * 34) * 0.3 * k; P.hdZ += Math.sin(p.hurtT * 34 + 1) * 0.35 * k; P.lean += Math.sin(p.hurtT * 26) * 0.16 * k; P.mF = 0; P.mO = 1; P.moW = 1; P.brow = -0.8; P.lid = -1.05; }
      if (mode === 'bossDie') { L = Rr = ''; set(1, 0.5, 1.12, -0.02); set(-1, -0.5, 1.12, -0.02); P.mF = 0; P.mS = 1; P.brow = 0.5; P.lid = -0.35; }
      if (p.maxNan > 0) { P.hair = 1; P.glow = 1; P.brow = 1.1; P.lid = -0.5; P.eyeG = 1; P.glare = 1; P.lift = 0.22 + Math.sin(t * 5) * 0.05; P.flame = Math.max(P.flame, 1.1); P.sx = P.sy = 1.1 + 0.02 * Math.sin(t * 9); if (P.mO < 0.5) { P.mF = 0; P.mS = 1; } }
      if (p.ultT > 0) { const q = ULT_DUR - p.ultT, up = seg(q, 0, 0.7) * (1 - seg(q, ULT_DUR - 0.55, ULT_DUR)); P.lift = 2.5 * up; P.torY = 0; P.hdY = 0; P.torX = -0.14 * up; P.hdX = -0.42 * up; const w = Math.sin(t * 6) * 0.05; set(1, 0.95, 1.95 + w, -0.12); set(-1, -0.95, 1.95 - w, -0.12); P.lp = P.rp = 0.6; P.wl = P.wr = 2.4; P.hair = 0.75; P.glow = 1; P.glare = 1; P.eyeG = 1; P.brow = 1; P.mF = 0; P.mO = 1; P.moW = 1.25; P.flame = 1.7; P.pitch = -0.12 * up; P.lean = Math.sin(t * 2.2) * 0.06; }
    } else if (mode === 'title') {
      const c = t % 11, k = seg(c, 3.2, 4.0) * (1 - seg(c, 5.6, 6.3)); P.brow = 0.1; P.lid = -0.52; P.mF = 0; P.mS = 0.9; lookCam(0.5 + 0.35 * seg(c, 6.8, 7.4) * (1 - seg(c, 9.6, 10.4)), 0.22); saucer(0.05, 1.27, 0.18); sip(k);
      if (k > 0.5) { P.mS = 0; P.mO = 0.35; P.moW = 0.7; P.lid = -0.42; } const g = bump(c, 7.4, 8.5, 0.2); if (c > 6.8 && c < 10) { P.brow = 0.8; P.lid = -0.4; P.mS = 0; P.mF = 1; } P.star = g; P.glare = 0;
    } else if (mode === 'intro') {                       // the cold open: lovely tea -> cold tea -> murder
      lookCam(0.6, 0.15); const k = seg(mt, 1.1, 1.55) * (1 - seg(mt, 2.98, 3.12)); saucer(0.06, 1.25, 0.2); sip(k); P.brow = -0.15; P.lid = -0.5; P.mF = 0; P.mS = 1; P.flame = 0.12;
      if (mt > 1.5 && mt < 2.45) { P.lid = 0.45; P.eyeX = 0; P.mS = 0; P.mO = 0.3; P.moW = 0.6; P.brow = -0.5; }                       // bliss
      if (mt >= 2.45 && mt < 2.95) { P.lid = -1.15; P.brow = -1.2; P.mS = 0; P.mF = 1; P.eyeX = P.eyeY = 0; P.star = 0; P.sy = 1.03; }  // ...hang on
      if (mt >= 2.95 && mt < 3.3) { P.torX = 0.24; P.hdX = 0.05; P.mF = P.mS = 0; P.mO = 1.1; P.moW = 0.85; P.lid = 0.45; P.brow = 0.4; P.cupT = 0; }   // spit
      if (mt >= 3.3 && mt < 4.35) { P.torX = 0.1; P.hdX = 0.3; P.hdY = -0.12; P.mS = 0; P.mF = 1; P.lid = -0.35; P.brow = 0.35; P.browZ = 0.2; P.eyeX = -0.12; P.eyeY = -0.42; cupAt(-0.04, 1.36, 0.24, -0.25); }                      // looks into the cup
      if (mt >= 4.35) { const j = bump(mt, 4.95, 5.2, 0.07) + bump(mt, 5.45, 5.7, 0.07) + bump(mt, 5.95, 6.3, 0.07), e = seg(mt, 6.2, 6.9); cupAt(-0.1, 1.2, 0.2, 0); saucer(0.12, 1.12, 0.18); P.eyeX = clamp(cy - P.torY - P.hdY, -0.2, 0.2); P.eyeY = 0; P.hdX = 0.06 - 0.1 * j; P.torX = 0.1 + 0.07 * j; P.mS = 0; P.mF = 1; P.brow = 1.15; P.lid = -0.36; P.glare = mt < 5.0 ? bump(mt, 4.6, 5.0, 0.12) : 0; P.star = bump(mt, 4.68, 5.15, 0.12); P.flame = 0.12 + 1.6 * e; P.hair = 0.25 * e; P.glow = 0.35 * e; P.torZ = Math.sin(t * 60) * 0.012 * e; P.hdZ = Math.sin(t * 53) * 0.014 * e; }
    } else if (mode === 'bossIntro') {
      const b = G.boss; let d = b ? angDiff(p.face, Math.atan2(b.x - p.x, b.z - p.z)) : 0; P.torY = clamp(d, -2, 2) * 0.7; P.hdY = clamp(d - P.torY, -1, 1); const q = mt - 3.7; P.brow = 1; P.lid = -0.42; P.hdX = -0.18; P.eyeY = 0.2; set(1, 0.52, 1.14, 0.0); set(-1, -0.52, 1.14, 0.0); P.lp = P.rp = 0.4;
      if (q > 0) { P.glare = bump(q, 0.45, 0.95, 0.12); P.star = bump(q, 0.5, 1.05, 0.12); if (q > 0.35) { set(-1, -0.5, 1.72, 0.12); P.wr = -1.6; } P.flame = 0.4 + 0.5 * seg(q, 0.9, 1.6); }
    } else if (mode === 'scaleUp') {                     // three growth spurts, a pose, then the new world fits around her
      const g = [0.35, 0.95, 1.55]; let s = 1; g.forEach((a, i) => { s += [0.18, 0.24, 0.34][i] * ease.outElastic(clamp((mt - a) / 0.75, 0, 1)); }); s = lerp(s, 1, ease.inOut(clamp((mt - 2.35) / 1.1, 0, 1))); const pulse = g.reduce((m, a) => m + bump(mt, a, a + 0.3, 0.06), 0); const str = g.reduce((m, a) => m + Math.exp(-Math.max(0, mt - a) * 6) * Math.sin(Math.max(0, mt - a) * 22) * (mt > a ? 1 : 0), 0);
      P.sy = s * (1 + 0.16 * str); P.sx = s * (1 - 0.1 * str); st.raw = true; P.glow = clamp(pulse + (mt < 2.6 ? 0.45 : 0.45 * (1 - seg(mt, 2.6, 3.6))), 0, 1); P.hair = P.glow * 0.7; P.brow = 0.9; P.lid = -0.55; P.mF = 0; P.mS = 1; P.hdX = -0.16; P.torX = -0.06; P.flame = 0.9; P.lift = 0.3 * bump(mt, 0.3, 3.2, 0.4);
      set(-1, -0.46, 2.35, 0.02); P.wr = -2.9; P.rp = 0.3; set(1, 0.52, 1.12, -0.02); P.lp = 0.5; lookCam(0.55, 0.3); P.star = bump(mt, 3.3, 4.0, 0.15); P.glare = 0;
      if (mt < 0.9) { P.mS = 0; P.mO = 1; P.brow = -0.9; P.lid = -1.1; set(-1, -0.7, 1.35, 0.15); set(1, 0.7, 1.35, 0.15); }
    } else if (mode === 'dead') {
      const q = seg(mt, 0.2, 1.4), sn = Math.sin(t * 1.7); P.torX = 0.34 * q + 0.03 * sn * q; P.torZ = 0.1 * q; P.hdX = (0.42 + 0.07 * sn) * q; P.hdZ = 0.34 * q; P.lid = lerp(-0.5, 0.45, q); P.brow = -0.3; P.browZ = -0.2; P.mF = 1 - q; P.mO = q * (0.45 + 0.25 * sn); P.moW = 0.6; P.sit = 0.09 * q; P.flame = 0.12 * (1 - q); set(1, 0.2, 1.2, 0.02); set(-1, -0.2, 1.2, 0.02); P.lp = P.rp = 0.5; P.lean = 0.05 * q;
    } else if (mode === 'victory') {
      const c = t % 7.5, k = seg(c, 1.0, 1.9) * (1 - seg(c, 4.2, 5.0)); lookCam(0.35, 0.2); P.brow = -0.45; P.mF = 0; P.mS = 1; P.lid = c > 1.4 && c < 6 ? 0.45 : -0.42; P.eyeX *= 0.6; P.eyeY = 0; saucer(0.05, 1.27, 0.18); sip(k); if (k > 0.5) { P.mS = 0.5; } P.hdZ = Math.sin(t * 1.1) * 0.07; P.torZ = Math.sin(t * 1.1 + 0.4) * 0.035; P.flame = 0.1;
    }
    if (G.say && G.say.who === 'nan' && G.say.t < G.say.dur * 0.85 && mode !== 'dead') { const o = Math.max(0, Math.sin(t * 17) * 0.6 + Math.sin(t * 29.3) * 0.5); if (P.cupT < 0.3) { P.mO = Math.max(P.mO * 0.6, 0.25 + 0.75 * o); P.mF = P.mS = 0; P.moW = 0.9 - 0.25 * Math.sin(t * 11.3); P.hdX += 0.04 * o; } }
    if (P.lid < 0 && !(mode === 'intro' && mt > 2.3)) { const c = (t + 0.3 * Math.floor(t / 3.1)) % 3.1; if (c < 0.13 || (c > 0.24 && c < 0.33 && Math.floor(t / 3.1) % 3 === 0)) P.lid = 0.45; }
    if (p.maxNan <= 0 && p.ultT <= 0 && mode === 'playing' && p.ult >= 1) P.hair = Math.max(P.hair, 0.12 + 0.05 * Math.sin(t * 9));
    // resolve 'bar' hands into torso space
    if (L === 'bar' || Rr === 'bar') { m1.multiplyMatrices(N.ST.matrixWorld, inv[BI.ST]); m2.multiplyMatrices(N.TOR.matrixWorld, inv[BI.TOR]).invert(); for (const s of [1, -1]) if ((s > 0 ? L : Rr) === 'bar') { v1.set(0.42 * s, 1.56, 0.27).applyMatrix4(m1).applyMatrix4(m2); if (s > 0) { P.lx = v1.x; P.ly = v1.y; P.lz = v1.z; } else { P.rx = v1.x; P.ry = v1.y; P.rz = v1.z; } P[s > 0 ? 'wl' : 'wr'] = 0.5; } }
    void rt;
  }

  return {
    tris: [geo.tris, geoLo.tris], S, st, bone(name, out) { return out.setFromMatrixPosition(m1.multiplyMatrices(Rf, N[name].matrixWorld)); },
    update(view) {
      const { G, events } = view, p = G.player, frozen = ctx.app?.paused; const cine = G.mode !== 'playing'; const dt = frozen ? 0 : cine ? view.dt * (G.mode === 'bossDie' ? clamp(G.timeScale, 0.35, 1) : 1) : view.simDt, rt = frozen ? 0 : view.dt, t = view.t;
      if (view.reset || (G.mode !== st.mode && (G.mode === 'title' || G.mode === 'intro' || G.mode === 'victory' || st.mode === 'title'))) { st.snap = true; if (view.reset) { st.k.fill(0); st.stage = -1; st.thr[0] = st.thr[1] = 9; st.hurt = 9; } } st.mode = G.mode;
      for (const e of events) {
        if (e.type === 'shoot' && st.last > 0.085) { st.arm ^= 1; if (st.arm === 0 && st.thr[0] > 1) st.arm = 1; st.thr[st.arm] = 0; st.last = 0; }
        else if (e.type === 'hurt') { st.bounceV += 2.2; st.hurt = 0; } else if (e.type === 'dash') { st.dashA = 1; st.bounceV += 1.5; } else if (e.type === 'ultEnd') st.bounceV -= 5; else if (e.type === 'levelup' || e.type === 'maxNan') st.bounceV += 3; else if (e.type === 'slam' || e.type === 'strike') st.bounceV += 0.8; else if (e.type === 'explode') st.bounceV += 0.25;
      }
      st.thr[0] += dt; st.thr[1] += dt; st.last += dt; st.hurt += dt; const wasDash = st.dashA; st.dashA = p.dash.t > 0 ? 1 : Math.max(0, st.dashA - dt * 5); if (wasDash >= 1 && st.dashA < 1) st.bounceV -= 3.2;
      // suspension spring
      st.bounceV += (-st.bounce * 160 - st.bounceV * 11) * Math.min(dt, 0.04); st.bounce = clamp(st.bounce + st.bounceV * Math.min(dt, 0.04), -0.16, 0.3);
      const df = angDiff(st.face, p.face); st.face = p.face; const sp = Math.hypot(p.vx, p.vz) * (G.mode === 'playing' ? 1 : 0); if (dt > 0) st.turn = damp(st.turn, st.snap ? 0 : clamp(df / Math.max(dt, 1e-3), -7, 7), 10, dt); st.dist += sp * dt; if (st.dist > 1e4) st.dist -= 1e4;
      st.raw = false; pose(view, dt, rt); const mv = clamp(sp / 13, 0, 2);
      P.lean += clamp(-st.turn * 0.085 * Math.min(1, mv), -0.42, 0.42); P.steer += clamp(st.turn * 0.12, -0.6, 0.6); P.hdZ += clamp(st.turn * 0.03, -0.15, 0.15);
      const adt = frozen ? 0 : cine ? rt : dt; for (const k of KEYS) S[k] = st.snap ? P[k] : damp(S[k], P[k], CH[k], adt); if (st.raw) { S.sx = P.sx; S.sy = P.sy; } st.snap = false;
      // idle engine shake + road bumps
      const eng = Math.sin(t * 47) * 0.004 + Math.sin(st.dist * 2.6) * 0.022 * Math.min(1, mv), roll = Math.sin(st.dist * 1.7) * 0.02 * Math.min(1, mv);
      const uy = p.ultT > 0 || S.lift > 0.02 ? S.lift : 0;
      // bones
      N.CH.position.copy(N.CH.base); N.CH.position.y += st.bounce + eng; N.CH.rotation.set(S.pitch - st.bounceV * 0.01, 0, S.lean + roll);
      N.ST.rotation.set(0, S.steer * 0.8 + wob(t, 5) * 0.01, 0); st.spin += (sp * dt) / 0.3;
      for (const w of ['WRL', 'WRR']) N[w].rotation.set(st.spin + (uy > 0.1 ? t * 9 : 0), 0, 0); for (const w of ['WFL', 'WFR']) N[w].rotation.set(st.spin * 1.2, S.steer * 1.1, 0);
      for (const [f, s] of [['FL', 0], ['FR', 2]]) { const fl = S.flame * (0.86 + 0.14 * Math.sin(t * 61 + s) + 0.1 * Math.sin(t * 37 + s * 3)); N[f].scale.set(0.72 + 0.3 * Math.min(1.4, S.flame) + 0.07 * Math.sin(t * 53 + s), 0.72 + 0.3 * Math.min(1.4, S.flame) + 0.07 * Math.sin(t * 43 + s), Math.max(0.03, fl)); tint(f, 1, 1, 1, 0.25 * Math.min(2, S.flame)); }
      const hot = p.ult >= 1 && !cine ? 1 : 0; N.KT.rotation.set(Math.sin(t * 41) * 0.05 * (hot + mv * 0.3), 0, Math.sin(t * 37 + 1) * 0.09 * (hot + mv * 0.25)); N.KT.scale.setScalar(1 + hot * (0.1 + 0.05 * Math.sin(t * 23))); tint('KT', 1 + hot * 0.8, 1 - hot * 0.25, 1 - hot * 0.4, hot * 0.7);
      N.FG1.rotation.set(-0.05 * mv - st.turn * 0.0 - S.torX * 0.1 + wob(t * 1.4, 1) * 0.02 - st.bounceV * 0.02, 0, -st.turn * 0.025 + wob(t, 3) * 0.02); N.FG2.rotation.set(Math.sin(t * 7) * 0.12, Math.sin(t * (6 + 5 * mv)) * (0.45 - 0.15 * Math.min(1, mv)) + 0.15 - st.turn * 0.1, 0);
      N.CAT.rotation.set(-0.05 + Math.sin(t * 2.3) * 0.05 + 0.25 * st.dashA, wob(t * 0.8, 9) * 0.5 * (1 - st.dashA) + S.torY * 0.25, Math.sin(t * 1.9) * 0.08); N.CAT.position.copy(N.CAT.base); N.CAT.position.y += st.bounce * 0.7 + Math.abs(Math.sin(st.dist * 2.6)) * 0.02 + uy * 0.03;
      N.PV.position.copy(N.PV.base); N.PV.position.y += st.bounce * 0.5 - S.sit; N.PV.rotation.set(S.pvX, 0, 0);
      N.TOR.rotation.set(S.torX, S.torY, S.torZ - S.lean * 0.4); N.TOR.scale.set(1 - S.bob, 1 + S.bob * 1.6, 1 - S.bob); N.HD.rotation.set(S.hdX - st.bounceV * 0.012, S.hdY, S.hdZ - S.lean * 0.3); const hs = 1 + S.glow * 0.03; N.HD.scale.setScalar(hs);
      for (const [a, s] of [['L', 1], ['R', -1]]) {
        const b = N['BR' + a]; b.position.copy(b.base); b.position.y += -0.075 * Math.max(0, S.brow) - 0.05 * Math.min(0, S.brow); b.position.x -= s * 0.02 * Math.max(0, S.brow); b.position.z += 0.012 * Math.max(0, S.brow); b.rotation.set(0, 0, s * (0.42 * Math.max(0, S.brow) + 0.22 * Math.min(0, S.brow)) + S.browZ);
        N['LD' + a].rotation.set(S.lid, 0, s * 0.42 * Math.max(0, S.brow) * clamp(-S.lid * 2, 0, 1), 'ZYX'); N['EY' + a].rotation.set(clamp(-S.eyeY, -0.5, 0.45), clamp(S.eyeX, -0.52, 0.52) - s * 0.05, 0, 'YXZ');
        const g = N['GL' + a], gs = Math.max(EPS, S.glare); g.scale.set(gs, gs, 1); const e = S.eyeG, pl = 0.5 + 0.5 * Math.sin(t * 11); tint('GL' + a, lerp(1, 1.7, e), lerp(1, 0.12 + 0.1 * pl, e), lerp(1, 0.4 + 0.15 * pl, e), 0.4 + 1.1 * e);
      }
      N.STAR.scale.setScalar(Math.max(EPS, S.star * 0.95)); N.STAR.rotation.set(0, 0, t * 1.5);
      N.MF.scale.setScalar(Math.max(EPS, S.mF * (S.mF > 0.5 ? 1 : 0))); N.MS.scale.setScalar(Math.max(EPS, S.mS > 0.5 && S.mF <= 0.5 ? 1 : 0)); const mo = S.mF <= 0.5 && S.mS <= 0.5 ? 1 : 0; N.MO.scale.set(Math.max(EPS, mo * (0.35 + 0.65 * S.moW)), Math.max(EPS, mo * clamp(S.mO, 0.18, 1.2)), Math.max(EPS, mo));
      for (let i = 0; i < 10; i++) { const c = N['C' + i], n = BONES[BI['C' + i]].n, j = S.hair > 0.02 ? Math.sin(t * (31 + i) + i * 2) * 0.03 * S.hair : Math.sin(t * 9 + i) * 0.004 * mv; const k = (0.02 * Math.sin(st.dist * 3 + i) * Math.min(1, mv)) * (1 - S.hair) + S.hair * (0.3 + 0.03 * Math.sin(t * 13 + i * 1.7)); c.position.copy(c.base).addScaledVector(n, Math.max(0, k)); c.rotation.set(j, j * 1.3, j * 2); const g = clamp(S.glow, 0, 1) * (0.8 + 0.2 * Math.sin(t * 8 - i)); tint('C' + i, 1 + g * 0.1, 1 - g * 0.12, 1 - g * 0.72, g * 0.55); }
      // costume: pops in with overshoot when the stage says so
      const stage = G.stage + (G.loop ? 0 : 0); for (let i = 0; i < 4; i++) { const on = stage > i; st.k[i] = on ? Math.min(2, st.k[i] + (view.reset || st.stage < 0 ? 2 : rt)) : Math.max(0, st.k[i] - rt * 4); if (!on && st.k[i] > 0.3) st.k[i] = 0.3; } st.stage = G.stage; const ks = (i) => Math.max(EPS, G.stage > i ? ease.outElastic(clamp(st.k[i] / 1.1, 0, 1)) : clamp(st.k[i] / 0.3, 0, 1));
      N.K1.scale.setScalar(ks(0)); N.K1B.scale.setScalar(ks(0)); N.K1B.rotation.z = Math.sin(t * 2.4) * 0.03 - st.turn * 0.02; N.K2.scale.setScalar(ks(1)); N.K2.rotation.y = Math.sin(t * 0.9) * 0.5; N.K2B.scale.setScalar(ks(1)); N.K2B.rotation.y = -t * 0.25; N.K2B.position.y = N.K2B.base.y + Math.sin(t * 1.3) * 0.05;
      N.K3.scale.setScalar(ks(2)); N.K3.rotation.set(Math.sin(t * 1.7) * 0.05, 0, Math.sin(t * 2.1) * 0.06 + st.turn * 0.03); N.K3.position.y = N.K3.base.y + 0.3 * S.hair + Math.max(0, st.bounce); N.K4.scale.setScalar(ks(3)); N.K4B.scale.setScalar(ks(3)); N.K4B.rotation.set(0.1, t * 1.1, 0.08);
      for (const c of ['C0', 'C1']) if (G.stage >= 3) N[c].scale.setScalar(Math.max(0.6, 1 - 0.4 * clamp(st.k[2], 0, 1))); else N[c].scale.setScalar(1);
      rig.updateMatrixWorld(true);
      // arms
      m3.multiplyMatrices(N.TOR.matrixWorld, inv[BI.TOR]); const TM = R.copy(m3);
      const cupOn = S.cup > 0.5, sauOn = S.sau > 0.5; hand[0].set(S.lx, S.ly, S.lz); hand[1].set(S.rx, S.ry, S.rz);
      if (cupOn) { q1.setFromEuler(e1.set(-S.cupT * 1.25, 0, 0)); m1.makeRotationFromQuaternion(q1); GR.multiplyMatrices(m1, GRIP_R); m2.copy(m1).multiply(m3.makeRotationY(Math.PI)).setPosition(hand[1]); N.CUP.matrixWorld.multiplyMatrices(TM, m2); hand[1].add(v1.set(-0.2, 0.1, 0).applyMatrix4(m1)).sub(v1.set(0, -0.145, 0.055).applyMatrix4(GR)); GR.premultiply(m1.extractRotation(TM)); } else N.CUP.matrixWorld.copy(TM).scale(v1.setScalar(EPS));
      if (sauOn) { m1.makeTranslation(S.lx, S.ly, S.lz); N.SAU.matrixWorld.multiplyMatrices(TM, m1); hand[0].add(v1.set(0.04, -0.012, -0.02)).sub(v1.set(0, -0.1, 0.075).applyMatrix4(GRIP_L)); GL.copy(GRIP_L).premultiply(m1.extractRotation(TM)); } else N.SAU.matrixWorld.copy(TM).scale(v1.setScalar(EPS));
      hand[0].applyMatrix4(TM); hand[1].applyMatrix4(TM);
      arm(1, hand[0], pole[0].set(0.75, -0.75 + 0.1 * S.lp, -0.6 + 0.5 * S.lp).normalize(), S.wl, sauOn ? GL : null); arm(-1, hand[1], pole[1].set(-0.75, -0.75 + 0.1 * S.rp, -0.6 + 0.5 * S.rp).normalize(), S.wr, cupOn ? GR : null);
      // root: position, heading, squash, wheelie about the back axle
      const wh = S.wheelie; Rf.makeTranslation(p.x, p.y + uy, p.z); m1.makeRotationY(p.face); Rf.multiply(m1); m1.makeScale(S.sx, S.sy, S.sx); Rf.multiply(m1); if (Math.abs(wh) > 1e-3) { Rf.multiply(m1.makeTranslation(0, 0, -0.55)).multiply(m2.makeRotationX(-wh)).multiply(m1.makeTranslation(0, 0, 0.55)); }
      const B = uB.value; for (let i = 0; i < NB; i++) { m1.multiplyMatrices(Rf, N[BONES[i][0]].matrixWorld).multiply(inv[i]); const e = m1.elements, o = i * 12; B[o] = e[0]; B[o + 1] = e[4]; B[o + 2] = e[8]; B[o + 3] = e[12]; B[o + 4] = e[1]; B[o + 5] = e[5]; B[o + 6] = e[9]; B[o + 7] = e[13]; B[o + 8] = e[2]; B[o + 9] = e[6]; B[o + 10] = e[10]; B[o + 11] = e[14]; }
      uni.uFlash.value = p.hurtT < 0.16 && G.mode === 'playing' ? 0.5 * (1 - p.hurtT / 0.16) : G.mode === 'scaleUp' ? 0.35 * Math.max(0, S.glow - 0.6) : 0;
      aura.visible = S.glow > 0.03; const far = camera.position.distanceTo(v1.set(p.x, p.y + 1.5, p.z)) * 2 * Math.tan((camera.fov * Math.PI) / 360) > ctx.renderer.domElement.height / 75, H = 2.8 / (camera.position.distanceTo(v1) * 2 * Math.tan((camera.fov * Math.PI) / 360)), small = clamp((0.3 - H) / 0.12, 0, 1) * (G.mode === 'playing' || G.mode === 'levelup' ? 1 : 0); ghost.visible = edge.visible = ring.visible = small > 0.02; for (const o of ORDER) o[0].renderOrder = o[1] + (small > 0.5 ? 30 : 2); uPull.value = small * 4.5; uK.value = small * 0.15; uThick.value = thick0 * (1 + 0.45 * small); uRimAmt.value = Math.max(U.uRimAmt.value, 0.35) + 0.45 * small; uR.value.set(p.x, p.z, small * (0.6 + 0.4 * clamp((G.enemiesAlive - 30) / 60, 0, 1)), 0); solid.geometry = far ? geoLo.solid : geo.solid; line.geometry = aura.geometry = far ? geoLo.line : geo.line; uA.value = S.glow * (0.85 + 0.15 * Math.sin(t * 17));
      // steam / spit / snores
      steam.begin(); if ((G.mode === 'victory' || G.mode === 'title') && S.cup > 0.5) { v1.setFromMatrixPosition(m1.multiplyMatrices(Rf, N.CUP.matrixWorld)); const big = G.mode === 'victory', n = big ? 5 : 2, k0 = big ? 1 : 0.6; for (let i = 0; i < n; i++) { const q = (t * 0.42 + i / n) % 1, w = Math.sin(Math.PI * Math.min(1, q * 1.02)) * k0, a = i * 2.4; steam.add(v1.x + Math.sin(a) * 0.06, v1.y + 0.13 + q * 0.42 * k0, v1.z + Math.cos(a) * 0.05, 0, a + t * 0.7, Math.sin(t * 1.3 + i) * 0.1, Math.max(EPS, w), (0.4 + 0.75 * q) * k0, Math.max(EPS, w)); } } steam.end();
      drops.begin(); if (G.mode === 'intro') { const q = G.modeT - 2.98; if (q > 0 && q < 0.95) { v1.setFromMatrixPosition(m1.multiplyMatrices(Rf, N.MO.matrixWorld)); const fx = Math.sin(p.face), fz = Math.cos(p.face); for (let i = 0; i < 90; i++) { const h = (Math.sin(i * 127.1) * 43758.5453) % 1, h2 = Math.abs((Math.sin(i * 311.7) * 24634.6345) % 1), h3 = Math.abs((Math.sin(i * 74.7) * 9137.631) % 1), u = q - (i / 90) * 0.34; if (u < 0) continue;   // a proper spit-take: a wide, sustained fan of stretched drops
          const a = h * 1.15, f = 1.5 + 2.4 * h2, vx = (fx * Math.cos(a) + fz * Math.sin(a)) * f, vz = (fz * Math.cos(a) - fx * Math.sin(a)) * f, v0 = 0.5 + 2.3 * h3, vy = v0 - 7 * u, r = (0.012 + 0.026 * h2 * h3) * Math.min(1, u * 25) * Math.min(1, (0.95 - q) * 8), st = 1.5 + 0.35 * Math.hypot(f, vy); drops.add(v1.x + vx * u, v1.y + v0 * u - 3.5 * u * u, v1.z + vz * u, -Math.atan2(vy, f), Math.atan2(vx, vz), 0, r, r, r * st); } } } drops.end();
      zed.begin(); if (G.mode === 'dead' && G.modeT > 1.3) { v1.setFromMatrixPosition(m1.multiplyMatrices(Rf, N.HD.matrixWorld)); const yaw = Math.atan2(camera.position.x - p.x, camera.position.z - p.z); for (let i = 0; i < 3; i++) { const q = ((G.modeT - 1.3) * 0.4 + i / 3) % 1; if ((G.modeT - 1.3) * 0.4 < 1 - i / 3 && q > (G.modeT - 1.3) * 0.4) continue; const r = 0.34 * Math.min(1, q * 3) * Math.min(1, (1 - q) * 5) * (0.5 + q); zed.add(v1.x + Math.cos(yaw) * (0.35 + q * 0.9 + 0.12 * Math.sin(q * 9)), v1.y + 0.75 + q * 1.7, v1.z - Math.sin(yaw) * (0.35 + q * 0.9), 0, yaw, 0.2 * Math.sin(q * 7), Math.max(EPS, r)); } } zed.end();
    },
  };
}
