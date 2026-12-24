// THE ULTIMATE: a teapot the size of a cathedral descends into frame and pours. Everything is a function of T = ULT_DUR - ultT so it slows and scrubs with the sim.
import * as THREE from 'three';
import { ULT_DUR } from '../../core/state.js';
import { clamp, lerp, ease, damp } from '../../core/rng.js';
import { createTeapots, TIP } from './teapot.js';
import { SH, MODE, def } from './particles.js';
import { GR } from './ground.js'; import { WL, TB } from './volumes.js'; import { DB } from './debris.js';
import { C } from './util.js';

const PAL = [
  { tea: C('#ff8a0e', 1.25), hot: C('#ffd766', 1.9), ink: C('#5a1a06'), flood: C('#f07a10', 0.95), fhot: C('#ffcf5a', 1.7), halo: C('#ff5fa2', 1.2), haloH: C('#fff0c0', 1.5), type: TB.TEA },
  { tea: C('#ff8a0e', 1.35), hot: C('#ffe08a', 2.1), ink: C('#5a1a06'), flood: C('#f07a10', 1.0), fhot: C('#ffd766', 1.8), halo: C('#2f6bff', 1.4), haloH: C('#ffe9a0', 1.8), type: TB.TEA },
  { tea: C('#e8820e', 1.3), hot: C('#a8f4ff', 2.0), ink: C('#2a1040'), flood: C('#d8740e', 1.0), fhot: C('#9af0ff', 1.6), halo: C('#2ee6ff', 1.4), haloH: C('#f4fbff', 1.7), type: TB.TEA },
  { tea: C('#ff5a08', 1.6), hot: C('#ffe08a', 2.6), ink: C('#6a0a04'), flood: C('#ff5a08', 1.1), fhot: C('#ffe08a', 1.6), halo: C('#ff5a08', 1.3), haloH: C('#ffe9a0', 1.5), type: TB.TEA },
  { tea: C('#8a24f0', 1.25), hot: C('#ff8af0', 1.45), ink: C('#1a0440'), flood: C('#8a4aff', 1.35), fhot: C('#ff7af0', 1.5), halo: C('#ff3df2', 1.2), haloH: C('#ffe9a0', 1.35), type: TB.GALAXY },
];
const T0 = 0.92, T1 = 3.55;

export function createUltimate(scene, fx) {
  const { ps, gr, walls, tubes, debris, rnd } = fx; const rigs = createTeapots(scene); let active = false, v = 0, last = 0, acc = 0, ring = 0, fin = false, items = 0;
  const cs = new THREE.Vector3(), look = new THREE.Vector3(), q = new THREE.Quaternion(), right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3(), tip = new THREE.Vector3(), foc = new THREE.Vector3(), at = new THREE.Vector3(); let dist = 34;
  const imp = [0, 1, 2].map(() => new THREE.Vector3());
  const D = {
    cloud: def({ sh: SH.PUFF, life: 0.95, s0: 0.5, s1: 2.6, col: '#ffb3d2', hot: '#fffbe8', hdr: 1.5, drag: 2.2, spin: 0.5, fade: 0.92 }), lace: def({ sh: SH.LACE, s0: 1, col: '#ffb52e', hot: '#fff', fade: 1 }), rays: def({ sh: SH.RAYS, s0: 1, col: '#ff8a1e', m: 0.35, hot: '#ffe9a0', hdr: 0.5, add: 1, fade: 1 }), glow: def({ sh: SH.GLOW, s0: 1, col: '#ff8a1e', hot: '#fff0b0', hdr: 1.6, add: 1, fade: 1 }),
    steam: def({ sh: SH.PUFF, life: 0.9, s0: 0.7, s1: 2.3, col: '#f0cfe0', hot: '#fffbe8', hdr: 1.35, drag: 1.6, grav: -5, spin: 0.8, fade: 0.9 }), drop: def({ sh: SH.DROP, mode: MODE.FLY, life: 0.85, s0: 0.42, s1: 0.2, col: '#ff8a0e', m: 1.2, hot: '#fff0b0', hdr: 1.6, grav: 30, stretch: 0.02, fade: 0.95 }), splash: def({ sh: SH.SPLASH, mode: MODE.UP, life: 0.34, s0: 1.8, s1: 3.6, col: '#ff8a0e', m: 1.3, hot: '#fff0b0', hdr: 1.8, stretch: 0.8, fade: 0.9 }),
    glint: def({ sh: SH.GLINT, life: 0.5, s0: 2, s1: 0.2, col: '#ffd23e', hot: '#ffffff', hdr: 3, add: 0.8, fade: 0.9 }), burst: def({ sh: SH.BURST, life: 0.42, s0: 0.5, s1: 1, col: '#ff2e88', hot: '#ffe600', hdr: 1.6, fade: 1 }), streak: def({ sh: SH.STREAK, mode: MODE.FLY, life: 0.5, s0: 0.34, s1: 0.12, col: '#ff8a1e', hot: '#fff3c0', hdr: 2.4, add: 0.6, drag: 2.5, stretch: 0.07, fade: 0.8 }), curl: def({ sh: SH.STEAM, life: 1.1, s0: 0.5, s1: 1.7, col: '#cfc4ee', hot: '#ffffff', hdr: 1.2, drag: 1, grav: -4, spin: 0.6, fade: 0.5 }), star: def({ sh: SH.GLINT, life: 0.9, s0: 0.6, s1: 0.0, col: '#ff7af0', hot: '#ffffff', hdr: 2.6, add: 0.8, drag: 1, fade: 0.9 }),
  };
  const SHADOW = C('#0a0412');
  return {
    get active() { return active; },
    clear() { active = false; for (const r of rigs) r.visible = false; },
    /** shaders + geometry touched at boot */ rigs,
    update(view, camera, dt) {
      const G = view.G, p = G.player;
      if (p.ultT <= 0) { if (active) { active = false; for (const r of rigs) r.visible = false; } dist = 0; return; }
      const T = ULT_DUR - p.ultT; if (!active) { active = true; v = clamp(p.ultVariant | 0, 0, 4); last = -1; acc = ring = items = 0; fin = false; for (const r of rigs) r.setVariant(v); foc.set(p.x, 0, p.z); dist = 0; }
      at.set(p.x, 1.5, p.z).project(camera); const lift = clamp(at.y - 0.05, 0, 0.25); const P = PAL[v], n = v === 4 ? 3 : 1, s2 = (a) => (rnd() - 0.5) * 2 * a;
      // steady frame: follow the camera but average out the shake
      const d0 = Math.hypot(camera.position.x - p.x, camera.position.y, camera.position.z - p.z); if (!dist) { cs.copy(camera.position); q.copy(camera.quaternion); dist = d0; } else { const k = 1 - Math.exp(-9 * view.dt); cs.lerp(camera.position, k); q.slerp(camera.quaternion, k); dist = damp(dist, d0, 9, view.dt); }
      right.set(1, 0, 0).applyQuaternion(q); up.set(0, 1, 0).applyQuaternion(q); fwd.set(0, 0, -1).applyQuaternion(q); foc.x = damp(foc.x, p.x, 16, dt); foc.z = damp(foc.z, p.z, 16, dt);
      const Dz = dist * 0.64, vh = 2 * Dz * 0.3839, vw = vh * view.aspect, S = Math.min(0.19 * vh, 0.2 * vw) * (n > 1 ? 0.72 : 1), wk = dist / 34;
      const inn = ease.outBack(clamp((T - 0.05) / 0.55, 0, 1)), out = clamp((T - 3.72) / 0.46, 0, 1), tilt = ease.inOut(clamp((T - 0.62) / 0.36, 0, 1)) * (1 - ease.outBack(clamp((T - T1) / 0.35, 0, 1))), pouring = T > T0 && T < T1 + 0.16;
      acc += dt; const tick = acc > 0.03; if (tick) acc -= 0.03; if (acc > 0.1) acc = 0;
      gr.put(GR.SHADOW, foc.x, foc.z - 3 * wk, 15 * wk * inn, 9 * wk * inn, 0, SHADOW, SHADOW, 0.5 * (1 - out));
      const fk = clamp((T - T0 - 0.12) / (T1 - T0), 0, 1), Ro = (4 + 42 * Math.pow(fk, 0.8)) * Math.max(1, wk * 0.8), fa = 1 - clamp((T - 3.65) / 0.5, 0, 1);
      if (T > T0 + 0.12 && fa > 0) gr.put(GR.FLOOD, foc.x, foc.z, Ro + 3, Ro + 3, 0, P.flood, P.fhot, 0.94 * fa, 0, 0, (4.6 + 1.5 * Math.sin(T * 5)) * (1 + (1 - fa) * 6), Ro, v === 4 ? 1 : 0, 0, 0.05);
      for (let i = 0; i < n; i++) {
        const g = rigs[i], lag = i * 0.09, Ti = T - lag, ink = ease.outBack(clamp((Ti - 0.05) / 0.55, 0, 1)); const sway = Math.sin(T * 1.9 + i) * 0.03; const mir = n > 1 && i === 1 ? -1 : 1; const nx = n > 1 ? [-0.03, -0.58, 0.58][i] : lerp(-0.28, -0.7, ease.inOut(fk)) + sway, ny = (n > 1 ? [0.84, 0.62, 0.62][i] : 0.65) + lift + (1 - ink) * 1.5 + Math.sin(T * 3.1 + i * 2) * 0.012;
        const dz = Dz * (n > 1 && i === 0 ? 1.12 : 1); at.copy(cs).addScaledVector(fwd, dz).addScaledVector(right, nx * vw * 0.5).addScaledVector(up, ny * vh * 0.5); const sq = 1 + 0.12 * Math.sin(Math.min(Ti, 1) * 16) * Math.exp(-Ti * 4), sc = S * ink * (1 - ease.inExpo(out)) + 1e-4;
        g.visible = Ti > 0.05 && out < 1; g.position.copy(at); g.position.y += out * out * 9; g.scale.set(mir * sc / Math.sqrt(sq), sc * sq, sc / Math.sqrt(sq)); const buzz = pouring ? 0.012 : 0; g.rotation.set(-0.42 + Math.sin(T * 41 + i) * buzz, mir * (0.32 * Math.sin(T * 1.3 + i * 2) - 0.12) + out * 5, mir * (-tilt * 0.72 + 0.09 + Math.sin(T * 37 + i) * buzz + (1 - ink) * 0.5)); g.updateMatrixWorld(true);
        if (!g.visible) continue;
        // doily halo + rays behind it
        const bx = at.x + fwd.x * 1.4 * S, by = at.y + fwd.y * 1.4 * S, bz = at.z + fwd.z * 1.4 * S, ha = ink * (1 - out); ps.put(D.rays, bx, by, bz, 0, 0, 0, S * 3.6 * ha, null, null, T * 0.35 + i); ps.put(D.lace, bx, by, bz, 0, 0, 0, S * 1.95 * ha, P.halo, P.haloH, -T * 0.7 + i);
        if (last < 0.05 + lag && T >= 0.05 + lag) { for (let c = 0; c < 22; c++) { const a = (c / 22) * 6.283, r = S * (1.2 + rnd() * 0.8), ca = Math.cos(a), sa = Math.sin(a); ps.spawn(D.cloud, at.x + right.x * ca * r + up.x * sa * r, at.y + (right.y * ca + up.y * sa) * r - S, at.z + right.z * ca * r + up.z * sa * r, right.x * ca * 9 + up.x * sa * 6, up.y * sa * 7, up.z * sa * 6, S * 0.36 * (0.7 + rnd() * 0.6), 0.8 + rnd() * 0.5); } }
        if (last < 0.66 + lag && T >= 0.66 + lag) ps.spawn(D.glint, at.x - fwd.x * S * 1.4 - right.x * S * 0.5 + up.x * S * 0.5, at.y - fwd.y * S * 1.4 + up.y * S * 0.5, at.z - fwd.z * S * 1.4 + up.z * S * 0.5, 0, 0, 0, S * 0.55, 0.8, null, null, 0);
        if (!pouring) { if (T < T0 && T > 0.66 && tick) { tip.set(TIP[v][0], TIP[v][1], 0); g.localToWorld(tip); ps.spawn(D.curl, tip.x, tip.y, tip.z, s2(1), 3, 0, 0.8 * S * 0.4, 0.7); } continue; }
        // the torrent
        tip.set(TIP[v][0], TIP[v][1], 0); g.localToWorld(tip); const q0 = clamp((T - T0 - 0.1) / (T1 - T0 - 0.1), 0, 1) * 2 - 1, qk = 0.5 + 0.5 * q0, qs = 0.5 + 0.5 * Math.sign(q0) * Math.pow(Math.abs(q0), 0.62), ia = n > 1 ? (i ? (i === 1 ? -1 : 1) * (1.85 - qk * 1.15 + Math.sin(T * 2.6) * 0.22) : Math.PI + Math.sin(T * 2.4) * 0.75) : lerp(0.72, 4.95, qs), ir = (n > 1 ? [13, 12.5, 12.5][i] : 10.5) * wk; const ix = foc.x + Math.sin(ia) * ir * 1.25, iz = foc.z + Math.cos(ia) * ir; imp[i].set(ix, 0, iz);
        const gk = clamp((T - T0) / 0.17, 0, 1), ek = clamp((T - T1) / 0.16, 0, 1), dx = mir * Math.cos(g.rotation.z) * S, dy = mir * Math.sin(g.rotation.z) * S; const cx = tip.x + dx * 1.3, cy = tip.y + dy * 0.8 + S * 0.25, cz = tip.z + S * 0.35; const ax = lerp(tip.x, ix, ek), ay = lerp(tip.y, 0, ek), az = lerp(tip.z, iz, ek), ex = lerp(tip.x, ix, gk * gk), ey = lerp(tip.y, -0.4, gk * gk), ez = lerp(tip.z, iz, gk * gk); const w = (n > 1 ? 0.62 : 1) * wk, pulse = 1 + 0.07 * Math.sin(T * 47 + i);
        tubes.put(P.type, ax, ay, az, lerp(cx, ex, ek), lerp(lerp(cy, ey, 0.12), ey, ek), lerp(cz, ez, ek), ex, ey, ez, 0.27 * S * pulse, 1.75 * w * pulse, P.tea, P.hot, P.ink, 0.075, i * 0.3);
        for (let c = 0; c < 3; c++) { const o = c * 2.094 + T * 5, u = Math.sin(o) * w, z = Math.cos(o) * w; tubes.put(P.type, ax, ay, az, lerp(cx, ex, ek) + u * 3.4, lerp(lerp(cy, ey, 0.12), ey, ek) + 1.2 * w, lerp(cz, ez, ek) + z * 3.4, ex + u * 2.6, ey, ez + z * 2.6, 0.08 * S, (0.3 + 0.12 * c) * w, P.tea, P.hot, P.ink, 0.074, 0.2 + c * 0.3); }
        ps.put(D.glow, tip.x, tip.y, tip.z, 0, 0, 0, S * 0.85, P.tea, P.hot); if (gk < 1) continue;
        gr.put(GR.LIGHT, ix, iz, 12 * w, 12 * w, 0, P.tea, P.hot, 0.8); gr.put(GR.RIPPLE, ix, iz, 7.5 * w, 7.5 * w, (T * 1.9) % 1, P.hot, P.haloH, 0.9, 0, 0);
        if (tick) {
          for (let c = 0; c < 2; c++) ps.spawn(D.splash, ix + s2(1.6 * w), 0.1, iz + s2(1.4 * w), 0, 0, 0, w * (0.8 + rnd() * 0.6), 1, P.tea, P.hot); for (let c = 0; c < 5; c++) { const a = rnd() * 6.283, u = 7 + rnd() * 12; ps.spawn(D.drop, ix, 1, iz, Math.sin(a) * u, 9 + rnd() * 13, Math.cos(a) * u, w * (0.8 + rnd()), 1, P.tea, P.hot); }
          for (let c = 0; c < 1; c++) { const a = ia + s2(1.5); ps.spawn(D.steam, ix + Math.sin(a) * 3 * w, 0.8, iz + Math.cos(a) * 3 * w, Math.sin(a) * 9, 3 + rnd() * 3, Math.cos(a) * 9, w * (0.8 + rnd() * 0.7), 0.8 + rnd() * 0.5, v === 4 ? C('#8a5ae0') : null, v === 4 ? C('#ffd0ff', 1.4) : null); }
          if (rnd() < 0.7 / (n * 1.3)) { const a = rnd() * 6.283, u = 9 + rnd() * 9; debris.add(rnd, [DB.BISCUIT, DB.CUP, DB.SUGAR, DB.SUGAR, DB.SPOON, DB.BISCUIT][(rnd() * 6) | 0], ix, 1.5, iz, Math.sin(a) * u, 13 + rnd() * 10, Math.cos(a) * u, 1 + rnd() * 0.5, 2.2); }
          if (v >= 2 && rnd() < 0.8 / n) { const a = rnd() * 6.283; ps.spawn(D.star, ix + Math.sin(a) * 4, 1 + rnd() * 6, iz + Math.cos(a) * 4, Math.sin(a) * 6, 5, Math.cos(a) * 6, 1 + rnd(), 1, v === 3 ? C('#ff8a1e', 1.5) : v === 2 ? C('#2ee6ff', 1.5) : null); }
        }
      }
      if (pouring) {
        ring -= dt; if (ring <= 0) { ring = 0.52; const o = imp[(items++) % n]; walls.add(WL.TEA, o.x, 0, o.z, 2.4 * wk, 15 * wk, 3.6 * wk, 0.8, 0.95, P.tea, P.hot, 1, 0.12); gr.add(GR.SHOCK, o.x, o.z, 13 * wk, 13 * wk, 0.55, P.tea, P.haloH, 1, 0, 0.16, 0, rnd()); }
        if (tick) { const a = 1.6 + rnd() * 3.1, r = (6 + rnd() * 20) * wk; debris.add(rnd, (rnd() * 4.99) | 0, foc.x + Math.sin(a) * r, 24, foc.z + Math.cos(a) * r, s2(4), -8, s2(4), 1.1 + rnd() * 0.7, 2); const b = rnd() * 6.283; ps.spawn(D.steam, foc.x + Math.sin(b) * Ro, 0.6, foc.z + Math.cos(b) * Ro, Math.sin(b) * 6, 4, Math.cos(b) * 6, 1.1, 1); }
      }
      if (last < T0 + 0.17 && T >= T0 + 0.17) { walls.add(WL.STEAM, foc.x, 0, foc.z, 7, 47, 3, 9, 2.7, C('#b9a6e6', 1), C('#fff4e0', 1.25), 0.95, 0.05); gr.add(GR.SHOCK, imp[0].x, imp[0].z, 22 * wk, 22 * wk, 0.7, P.tea, C('#ffffff', 2.4), 1, 0, 0.2, 0, 0.3); ps.spawn(D.burst, imp[0].x, 2, imp[0].z, 0, 0, 0, 8 * wk, 1); }
      if (!fin && T >= T1) {                                             // last drop: tidal ring from Nan outward
        fin = true; walls.add(WL.TEA, foc.x, 0, foc.z, 5, 50, 7 * wk, 2, 1.25, P.tea, P.hot, 1, 0.08); walls.add(WL.DUST, foc.x, 0, foc.z, 4, 34, 3, 1, 0.7, P.tea, P.haloH, 0.9, 0.1); gr.add(GR.SHOCK, foc.x, foc.z, 48, 48, 0.95, P.tea, C('#ffffff', 2.4), 1, 0, 0.12, 0, 0.7); gr.add(GR.LACE, foc.x, foc.z, 17 * wk, 17 * wk, 0.6, P.halo, P.haloH, 1, 0, 6);
        for (let c = 0; c < 40; c++) { const a = (c / 40) * 6.283 + rnd() * 0.2, u = 18 + rnd() * 22; ps.spawn(D.streak, foc.x + Math.sin(a) * 4, 1 + rnd() * 2, foc.z + Math.cos(a) * 4, Math.sin(a) * u, 5 + rnd() * 9, Math.cos(a) * u, 1.3, 1, P.tea, P.hot); if (c % 2) ps.spawn(D.drop, foc.x + Math.sin(a) * 5, 1, foc.z + Math.cos(a) * 5, Math.sin(a) * u * 0.6, 14 + rnd() * 10, Math.cos(a) * u * 0.6, 1.5, 1.2, P.tea, P.hot); }
      }
      if (last < 4.0 && T >= 4.0) for (let i = 0; i < n; i++) { const o = rigs[i].position; ps.spawn(D.burst, o.x, o.y, o.z, 0, 0, 0, S * 1.5, 1); ps.spawn(D.glint, o.x, o.y, o.z, 0, 0, 0, S * 0.8, 1, null, null, 0); }
      last = T;
    },
  };
}
