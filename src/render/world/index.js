// World manager: builds stages lazily (spread over frames), snaps or performs the powers-of-ten scale-up transition, owns the colour script.
import * as THREE from 'three';
import { STAGES, ARENA_R } from '../../core/data.js';
import { clamp } from '../../core/rng.js';
import { mkLook, mixLook, useLook, fxMat } from './lib.js';
import * as culdesac from './culdesac.js';
import * as city from './city.js';
import * as earth from './earth.js';
import * as solar from './solar.js';
import * as universe from './universe.js';

const DEFS = [culdesac, city, earth, solar, universe];
const ZOOM = 30;                                   // how many times bigger the next world is
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function createWorld({ scene, camera, renderer }) {
  renderer.setClearColor(0x140a1e);
  const slots = DEFS.map(() => null), mixed = mkLook({ sunDir: [0, 1, 0], rimAmt: 0, fogNear: 1, fogFar: 2, bend: 0 });
  let cur = -1, next = -1, zt = 0, age = 0, zooming = false; let tiny = null;

  // ---- lazy builder: each stage module exports `function* build(S)`; one step per frame when preloading
  function begin(i) { const root = new THREE.Group(); root.visible = false; root.name = 'world' + i; scene.add(root); const S = { i, renderer, root, updates: [], fields: [], look: null, sky: null, ground: null, bend: STAGES[i].bend, done: false, warm: 0 }; S.gen = DEFS[i].build(S); return (slots[i] = S); }
  function step(S) { if (S.done) return true; if (S.gen.next().done) { S.done = true; S.gen = null; S.sky.visible = false; scene.add(S.sky); } return S.done; }
  function need(i) { const S = slots[i] || begin(i); while (!step(S)); return S; }
  // spread shader links + buffer uploads: first kick off one compile a frame, wait for the driver's threads, then touch one drawable a frame
  // (same format + sample count as the real scene target, or the driver would build every pipeline again on first sight)
  function warm(S, view) {
    const smp = (view.quality ?? 1) < 0.7 ? 0 : 4; if (!tiny || tiny.samples !== smp) { tiny?.dispose(); tiny = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: true, samples: smp }); }
    if (!S.queue) { S.queue = [S.sky]; S.root.traverse((o) => o.isMesh && S.queue.push(o)); S.w = 0; } const n = S.queue.length, k = S.w++, wait = 30;
    if (k < n) { touch(S.queue[k], true); return; } if (k < n + wait) return; if (k < 2 * n + wait) { touch(S.queue[k - n - wait], false); return; } S.warm = 1; S.queue = null;
  }
  function touch(o, compileOnly) { const v = o.visible, f = o.frustumCulled; o.visible = true; o.frustumCulled = false; const rt = renderer.getRenderTarget(); renderer.setRenderTarget(tiny); if (compileOnly) renderer.compile(o, camera); else renderer.render(o, camera); renderer.setRenderTarget(rt); o.visible = v; o.frustumCulled = f; }
  function place(S, s, sy, p, y) { S.root.position.set(p.x * (1 - s), y, p.z * (1 - s)); S.root.scale.set(s, s * sy, s); S.root.updateMatrixWorld(); }
  function show(S, on) { S.root.visible = on; S.sky.visible = on; }
  function clean(S, G) { S.root.position.set(0, 0, 0); S.root.scale.set(1, 1, 1); S.sky.material.uniforms.uWipe.value = 0; S.sky.renderOrder = 1000; if (S.ground) S.ground.material.uniforms.uClip.value = 1e5; }
  function snap(i, view) { slots.forEach((S, k) => S?.done && k !== i && show(S, false)); const S = need(i); for (const f of S.fields) f.reset(); S.reset?.(view); clean(S); show(S, true); cur = i; next = -1; age = 0; zooming = false; rings.visible = false; }

  // ---- decade rings: glowing powers-of-ten circles rushing inward while the world zooms out
  const rg = new THREE.RingGeometry(1.2, 90, 96, 22); rg.rotateX(-Math.PI / 2);
  const rings = new THREE.Mesh(rg, fxMat(`uniform float uZ, uA; uniform vec3 uC1, uC2; void main(){ vec2 p = vL.xz; float r = length(p); float a = atan(p.x, p.y);
      float l = log(r) / 1.1513 - uZ * 2.956 * 1.0; float f = fract(l), w = fwidth(l); float k = ss(.10 + w, .0, min(f, 1. - f)) ; k *= k;
      float tick = ss(.35, .5, abs(fract(a * 36. / TAU) - .5)) * ss(.24, .20, f) * step(.0, f);
      float st = N(vec2(a * 1.9, r * .012 + uZ * 1.2)).g; st = ss(.60, .86, st) * ss(3., 14., r);
      vec3 c = mix(uC1, uC2, fract(floor(l) * .5) * 2.); gl_FragColor = vec4((c * (k * 1.6 + tick * .5) + uC2 * st * .9) * uA * ss(90., 40., r) * ss(1.2, 3., r), 1.); }`, { uZ: 0, uA: 0, uC1: new THREE.Color('#ffb52e'), uC2: new THREE.Color('#ff2e88') }));
  rings.frustumCulled = false; rings.renderOrder = 5; rings.visible = false; scene.add(rings);

  function transition(view, G) {
    const t = G.modeT, p = G.player; if (!zooming) { zooming = true; next = (cur + 1) % DEFS.length; for (const e of view.events) if (e.type === 'scaleUp' && e.to !== undefined) next = e.to; if (next === cur) next = (cur + 1) % DEFS.length; const T = need(next); for (const f of T.fields) f.reset(); T.reset?.(view); clean(T); for (const f of T.fields) f.hit(p.x, p.z, f.landing ?? 2.6, true); T.edgeR = ARENA_R; T.update?.(view, T); }
    const A = slots[cur], B = slots[next], u = clamp((t - 0.42) / 2.75, 0, 1);
    const z = u < 0.55 ? 0.55 * Math.pow(u / 0.55, 2.5) : 1 - 0.45 * Math.pow((1 - u) / 0.45, 2.05);                 // log-zoom progress: slow crank, violent middle, soft landing
    const tau = Math.max(0, t - 2.95), k = Math.exp(-4.6 * tau), over = tau > 0 ? -0.115 * k * Math.sin(tau * 8.2) : 0, wob = tau > 0 ? 0.42 * k * Math.sin(tau * 12.5) : 0;
    const sB = Math.pow(ZOOM, 1 - z) * (1 + over), sA = Math.pow(ZOOM, -z) * (1 - ss(0.86, 1, z)), hop = Math.sin(clamp(t / 0.42, 0, 1) * Math.PI) * 0.05;
    place(A, Math.max(sA, 1e-4) * (1 + hop), 1 + hop * 3, p, 0.02 * ss(0, 0.1, z)); place(B, sB, Math.max(0.3, 1 + wob), p, -0.05 * (1 - ss(0.9, 1, z)));
    A.root.visible = sA > 0.004; B.root.visible = z > 0.004; B.sky.visible = true; A.sky.visible = z < 0.62;
    A.sky.renderOrder = 1001; B.sky.renderOrder = 1000; A.sky.material.uniforms.uWipe.value = Math.max(1e-4, ss(0.05, 0.62, z)); A.sky.material.uniforms.uEdge.value.copy(B.edge || B.look.rim).multiplyScalar(1.2);
    if (A.ground) { const U = A.ground.material.uniforms; U.uClip.value = z > 0.002 ? (A.clip ?? 185) : 1e5; U.uEdge.value.copy(B.edge || B.look.rim).multiplyScalar(2.2); } if (B.ground) B.ground.material.uniforms.uClip.value = 1e5;
    mixLook(mixed, A.look, B.look, ss(0.12, 0.8, z)); const mid = Math.sin(Math.PI * clamp(z * 1.05, 0, 1)); mixed.bend = mixed.bend * (1 - mid * 0.75) + 0.0004 * mid * 0.75; mixed.fogNear += 30 * mid; mixed.fogFar += 130 * mid;
    rings.visible = z > 0.001 && z < 0.999; rings.position.set(p.x, 0.10, p.z); rings.material.uniforms.uZ.value = -z; rings.material.uniforms.uA.value = ss(0, 0.1, z) * (1 - ss(0.86, 1, z)); rings.material.uniforms.uC2.value.copy(B.edge || B.look.rim); rings.material.uniforms.uC1.value.copy(A.edge || A.look.rim);
    tick(A, view); tick(B, view); useLook(mixed);
  }
  function tick(S, view) { S.age = (S.age || 0) + view.dt; S.update?.(view, S); }

  return {
    get stage() { return cur; },
    update(view) {
      const { G, dt } = view;
      if (view.reset || cur < 0) snap(G.stage, view);
      if (G.mode === 'scaleUp') { transition(view, G); return; }
      if (zooming) { const T = slots[next], O = slots[cur]; if (G.stage === next) { show(O, false); clean(O); clean(T); show(T, true); cur = next; age = 0; } else { clean(O); show(O, true); show(T, false); } zooming = false; next = -1; rings.visible = false; }
      if (G.stage !== cur) snap(G.stage, view);
      const S = slots[cur]; age += dt; for (const f of S.fields) f.update(G, view.simDt || 0); tick(S, view); useLook(S.look);
      // preload the following stage a step at a time once things have settled (never on the title screen)
      const n = cur + 1; if (n < DEFS.length && G.mode !== 'title' && age > 2.5) { const T = slots[n] || begin(n); if (!T.done) step(T); else if (!T.warm) warm(T, view); }
    },
  };
}
