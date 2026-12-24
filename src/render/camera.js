// Camera director: chase cam, boss framing, cinematics, trauma shake, FOV punches. Reads G + events only.
import * as THREE from 'three';
import { clamp, damp, lerp, ease } from '../core/rng.js';
import { U } from './materials.js';
import { BOSSES } from '../core/data.js';
import { introDrift } from '../core/introClock.js';

export function createCamera(camera) {
  const pos = new THREE.Vector3(0, 24, 22), look = new THREE.Vector3(), want = new THREE.Vector3(), wl = new THREE.Vector3(), foc = new THREE.Vector3();
  let trauma = 0, fov = 42, punch = 0, roll = 0, dist = 27, pitch = 0.92, snap = true, cut = -1, prevMode = '';
  const n = (t, s) => Math.sin(t * 31.7 + s * 17.1) * 0.6 + Math.sin(t * 57.3 + s * 5.3) * 0.4;
  return {
    cut() { snap = true; },
    get trauma() { return trauma; },
    update(view) {
      const { G, dt, events } = view, p = G.player, b = G.boss, t = view.t;
      if (G.mode !== prevMode) { if (G.mode === 'bossIntro' || G.mode === 'title' || G.mode === 'intro' || prevMode === 'title' || prevMode === 'intro') snap = true; prevMode = G.mode; }
      for (const e of events) {
        if (e.type === 'shake') trauma = Math.min(1, trauma + e.a);
        else if (e.type === 'explode') trauma = Math.min(1, trauma + 0.05 + 0.012 * (e.r || 1));
        else if (e.type === 'strike' || e.type === 'slam') trauma = Math.min(1, trauma + 0.22);
        else if (e.type === 'hurt') { trauma = Math.min(1, trauma + 0.35); }
        else if (e.type === 'dash') punch = Math.min(1, punch + 0.5);
        else if (e.type === 'ult') { punch = 1; trauma = 1; }
        else if (e.type === 'bossDie') { trauma = 1; punch = 1; }
        else if (e.type === 'levelup') punch += 0.25;
      }
      trauma = Math.max(0, trauma - dt * 1.5); punch = damp(punch, 0, 5, dt);
      let wf = 42, k = 6, wr = 0; const mt = G.modeT;
      if (G.mode === 'title') {
        const a = t * 0.14 + 0.5; want.set(p.x + Math.sin(a) * 8.2, 2.6 + Math.sin(t * 0.3) * 0.5, p.z + Math.cos(a) * 8.2); wl.set(p.x, 1.9, p.z); wf = 38; k = 3;
      } else if (G.mode === 'intro') {                                   // slow push in on Nan's face, then whip out
        const q = clamp(mt / 6.5, 0, 1), d = lerp(9, 3.2, ease.inOut(q)), a = p.face + 0.35 - q * 0.3;
        want.set(p.x + Math.sin(a) * d, 2.3 + (1 - q) * 1.2, p.z + Math.cos(a) * d); wl.set(p.x, 1.95, p.z); wf = lerp(40, 26, q); k = 20;
      } else if (G.mode === 'bossIntro' && b) {                          // three angles: low hero shot, face close-up, Nan squaring up
        const bt = introDrift(b.id, mt);
        const h = b.h || BOSSES[b.id].h, by = b.y || 0, c = bt < 1.9 ? 0 : bt < 3.7 ? 1 : 2, cy = by > 2 ? by : h * 0.55; if (c !== cut) { cut = c; snap = true; }
        const dx = p.x - b.x, dz = p.z - b.z, base = Math.atan2(dx, dz);
        if (c === 0) { const a = base + 0.55 - bt * 0.07; want.set(b.x + Math.sin(a) * h * 1.75, 1.2 + bt * 0.8, b.z + Math.cos(a) * h * 1.75); wl.set(b.x, cy * 1.0, b.z); wf = 46; wr = 0.09; }
        else if (c === 1) { const q = bt - 1.9, a = base - 0.25 + q * 0.06; const d = h * (1.15 - q * 0.08); want.set(b.x + Math.sin(a) * d, cy + h * 0.12, b.z + Math.cos(a) * d); wl.set(b.x, cy + h * 0.1, b.z); wf = 40; wr = -0.07; }
        else { const q = bt - 3.7, a = base + 0.32 - q * 0.05; want.set(p.x + Math.sin(a) * (6.5 + q), 1.5, p.z + Math.cos(a) * (6.5 + q)); wl.set(lerp(p.x, b.x, 0.32), 2.4 + cy * 0.22, lerp(p.z, b.z, 0.32)); wf = 50; }
        k = 9;
      } else if (G.mode === 'bossDie' && b) {
        const h = b.h || 16, a = 0.4 + mt * 0.35; want.set(b.x + Math.sin(a) * h * 2.1, h * 0.7 + 3, b.z + Math.cos(a) * h * 2.1); wl.set(b.x, (b.y > 2 ? b.y : h * 0.45), b.z); wf = 46; k = 4;
      } else if (G.mode === 'scaleUp') {                                 // low heroic orbit while the old world shrinks under her
        const q = clamp(mt / 4.2, 0, 1), a = 0.5 + q * 1.6, d = lerp(9, 13, Math.sin(q * Math.PI)); want.set(p.x + Math.sin(a) * d, lerp(1.4, 8, q), p.z + Math.cos(a) * d); wl.set(p.x, 1.9, p.z); wf = 48 + Math.sin(q * Math.PI) * 14; k = 7;
      } else if (G.mode === 'victory') {
        const a = p.face + 0.5 + Math.sin(t * 0.2) * 0.25, d = 6 + Math.min(mt, 8) * 0.35; want.set(p.x + Math.sin(a) * d, 2.4 + mt * 0.05, p.z + Math.cos(a) * d); wl.set(p.x, 1.8, p.z); wf = 36; k = 2.5;
      } else {                                                           // gameplay
        let td = 27, tp = 0.92;
        wl.set(p.x + Math.sin(p.aim) * 2.0, 1, p.z + Math.cos(p.aim) * 2.0);
        if (b && b.state !== 'die') {                                    // keep the whole boss (head included) and Nan in frame; go more top-down when it is between her and the lens
          const h = b.h || 16, d = Math.hypot(b.x - p.x, b.z - p.z), front = clamp((b.z - p.z) / 16, 0, 1), tall = clamp((h + (b.y > 2 ? b.y - 6 : 0) - 14) / 14, 0, 1);
          wl.x = lerp(p.x, b.x, 0.36); wl.z = lerp(p.z, b.z, lerp(0.4, 0.2, front)); wl.y = 1 + h * lerp(0.24, 0.05, front); td = clamp(31 + d * 0.42 + h * 0.52, 38, 64) + front * 6; tp = lerp(lerp(0.74, 0.62, tall), 1.18, front);
        }
        if (p.ultT > 0) { td += 7; tp = 0.72; }
        if (p.maxNan > 0) td += 2;
        if (G.mode === 'dead') { td = 12; tp = 0.6; }
        if (view.aspect < 1) td *= 1.35;
        dist = snap ? td : damp(dist, td, 2.2, dt); pitch = snap ? tp : damp(pitch, tp, 2.2, dt);
        want.set(wl.x, wl.y + Math.sin(pitch) * dist, wl.z + Math.cos(pitch) * dist); k = 7; wr = clamp(-p.vx * 0.0014, -0.03, 0.03);
      }
      if (snap) { pos.copy(want); look.copy(wl); fov = wf; roll = wr; snap = false; }
      else { const q = 1 - Math.exp(-k * dt); pos.lerp(want, q); look.lerp(wl, q); fov = lerp(fov, wf, q); roll = lerp(roll, wr, q); }
      foc.set(p.x, 0, p.z); U.uFocus.value.copy(foc);
      const s = trauma * trauma * (dist / 27);
      camera.position.set(pos.x + n(t, 1) * s * 1.3, Math.max(0.5, pos.y + n(t, 2) * s * 1.1), pos.z + n(t, 3) * s * 1.0);
      camera.up.set(0, 1, 0); camera.lookAt(look.x + n(t, 4) * s * 0.9, look.y + n(t, 5) * s * 0.7, look.z);
      camera.rotateZ(roll + n(t, 6) * s * 0.05);
      camera.fov = fov + punch * 9; camera.aspect = view.aspect; camera.near = 0.3; camera.far = 1200; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    },
  };
}
