// Boot + frame loop + input. Rendering, sim, UI and audio are separate modules that only meet here.
import * as THREE from 'three';
import { createSim, stepSim, botInput } from './sim/index.js';
import { emptyInput } from './core/state.js';
import { clamp } from './core/rng.js';
import { U, bendY } from './render/materials.js';
import { createCamera } from './render/camera.js';
import { createWorld } from './render/world/index.js';
import { createActors } from './render/actors/index.js';
import { createBosses } from './render/bosses/index.js';
import { createVfx } from './render/vfx/index.js';
import { createPost } from './render/vfx/post.js';
import { createUI } from './ui/index.js';
import * as Audio from './audio/index.js';

const summarize = Audio.summarize;
const q = new URLSearchParams(location.search);
const CAP = q.has('cap');                       // capture / test mode: no real-time loop, driven via window.__game
const gl = document.getElementById('gl'), hud = document.getElementById('hud');
const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: CAP, stencil: false });
renderer.autoClear = true; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;   // post.js does tone-map + sRGB
const c2d = hud.getContext('2d');
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.3, 1200);

const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('nan.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('nan.' + k, JSON.stringify(v)); } catch { /* sandboxed */ } } };
export const app = {
  G: createSim({ seed: 7, startAt: 'title' }),
  settings: Object.assign({ music: 0.7, sfx: 0.8, voice: 1, shake: 1, quality: 'auto', dmgNumbers: true }, CAP ? {} : store.get('settings', {})),
  best: CAP ? null : store.get('best', null),   // {score, stage, kills, time}
  paused: false, touch: false, gamepad: false, muted: false,
  start(opts = {}) { this.G = createSim({ seed: CAP ? 7 : (Date.now() & 0xffffff), startAt: 'intro', ...opts }); this.paused = false; cam.cut(); view.reset = true; },
  toTitle() { this.G = createSim({ seed: 7, startAt: 'title' }); this.paused = false; cam.cut(); view.reset = true; },
  pause(v = !this.paused) { this.paused = v; },
  saveSettings() { store.set('settings', this.settings); audio?.setVolumes(this.settings); applyQuality(); },
  saveBest(b) { this.best = b; store.set('best', b); },
  unlockAudio() { audio?.unlock(); },
};
// view: handed to every render/UI module each frame
const view = { G: app.G, t: 0, dt: 1 / 60, simDt: 0, events: [], W: 1280, H: 720, aspect: 16 / 9, quality: 1, reset: true, app, trauma: 0,
  project(x, y, z, o = {}) { _v.set(x, bendY(x, y, z), z).project(camera); o.x = (_v.x * 0.5 + 0.5) * this.W; o.y = (0.5 - _v.y * 0.5) * this.H; o.vis = _v.z < 1 && _v.z > -1; return o; } };   // -> HUD-canvas pixels
const _v = new THREE.Vector3();
const ctx = { scene, camera, renderer, U, view, app };
const cam = createCamera(camera);
const world = createWorld(ctx), actors = createActors(ctx), bosses = createBosses(ctx), vfx = createVfx(ctx), post = createPost(ctx);
const ui = createUI(app);
let audio = null; if (!CAP || q.has('audio')) audio = Audio.createAudio({ settings: app.settings });

// ---------- sizing / quality ----------
let ratio = 1;
function resize(w = innerWidth, h = innerHeight, pr) {
  ratio = pr ?? Math.min(devicePixelRatio || 1, 2) * view.quality; const W = Math.max(2, Math.round(w * ratio)), H = Math.max(2, Math.round(h * ratio));
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); post.resize(W, H);
  const hr = pr ?? Math.min(devicePixelRatio || 1, 2); hud.width = Math.round(w * hr); hud.height = Math.round(h * hr); view.W = hud.width; view.H = hud.height; view.aspect = w / h;
}
function applyQuality() { const s = app.settings.quality; view.quality = s === 'low' ? 0.6 : s === 'medium' ? 0.8 : s === 'high' ? 1 : view.quality; resize(); }

// ---------- one frame ----------
export function frame(dt, { render = true, input = null } = {}) {
  const G = (view.G = app.G); const inp = input || gather(); const frozen = app.paused;
  view.t += dt; view.dt = dt; view.simDt = frozen ? 0 : dt * G.timeScale;
  if (!frozen) stepSim(G, inp, view.simDt, dt);
  view.events = frozen ? [] : G.events.slice(); const uiEvents = ui.takeEvents?.() || []; view.events.push(...uiEvents);
  U.uTime.value = view.t;
  cam.update(view); view.trauma = cam.trauma;
  world.update(view); actors.update(view); bosses.update(view); vfx.update(view);
  if (render) { post.render(view); c2d.clearRect(0, 0, view.W, view.H); }
  ui.update?.(view); if (render) ui.draw(c2d, view);
  audio?.update(view); view.reset = false;
  return view;
}

// ---------- input ----------
const keys = new Set(), mouse = { x: 0, y: 0, seen: -99, down: false }, edge = { dash: false, ult: false, skip: false, pick: -1 };
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2(); let padPrev = [];
function gather() {
  const i = emptyInput(); const k = (...c) => c.some((x) => keys.has(x));
  i.mx = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0); i.mz = (k('KeyS', 'ArrowDown') ? 1 : 0) - (k('KeyW', 'ArrowUp') ? 1 : 0);
  if (!app.touch && view.t - mouse.seen < 3) { ndc.set((mouse.x / innerWidth) * 2 - 1, 1 - (mouse.y / innerHeight) * 2); ray.setFromCamera(ndc, camera); if (ray.ray.intersectPlane(ground, hit)) { const p = app.G.player; i.aim = Math.atan2(hit.x - p.x, hit.z - p.z); } }
  const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
  if (pad) { const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v), b = pad.buttons.map((x) => x.pressed), e = (n) => b[n] && !padPrev[n]; const ax = dz(pad.axes[0] || 0), az = dz(pad.axes[1] || 0); if (ax || az || b.some(Boolean)) app.gamepad = true; if (ax || az) { i.mx = ax; i.mz = az; } const rx = dz(pad.axes[2] || 0), rz = dz(pad.axes[3] || 0); if (rx || rz) i.aim = Math.atan2(rx, rz); if (e(0) || e(5)) { edge.dash = true; edge.skip = true; } if (e(1) || e(2) || e(4)) edge.ult = true; ui.pad?.({ left: e(14), right: e(15), up: e(12), down: e(13), a: e(0), b: e(1), start: e(9) }); padPrev = b; }
  const s = ui.touchInput?.(); if (s) { if (s.mx || s.mz) { i.mx = s.mx; i.mz = s.mz; } if (s.dash) { edge.dash = true; edge.skip = true; } if (s.ult) edge.ult = true; }
  const p = ui.takePick?.() ?? -1; if (p >= 0) edge.pick = p;
  const l = Math.hypot(i.mx, i.mz); if (l > 1) { i.mx /= l; i.mz /= l; }
  i.dash = edge.dash; i.ult = edge.ult; i.skip = edge.skip; i.pick = edge.pick; edge.dash = edge.ult = edge.skip = false; edge.pick = -1; return i;
}
if (!CAP) {
  addEventListener('keydown', (e) => { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); app.unlockAudio(); if (e.repeat) return; keys.add(e.code); if (ui.key?.(e)) return; if (e.code === 'Space' || e.code === 'ShiftLeft') edge.dash = true; if (e.code === 'KeyE' || e.code === 'KeyQ') edge.ult = true; if (e.code === 'Space' || e.code === 'Enter') edge.skip = true; });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); if (app.G.mode === 'playing') app.pause(true); });
  const pt = (e) => ({ x: (e.clientX / innerWidth) * view.W, y: (e.clientY / innerHeight) * view.H, id: e.pointerId, type: e.pointerType, button: e.button });
  addEventListener('pointerdown', (e) => { app.unlockAudio(); app.touch = e.pointerType === 'touch'; if (ui.pointer?.('down', pt(e))) return; if (e.pointerType === 'mouse') { if (e.button === 2) edge.ult = true; else edge.dash = true; } });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = view.t; app.touch = false; } ui.pointer?.('move', pt(e)); });
  addEventListener('pointerup', (e) => ui.pointer?.('up', pt(e))); addEventListener('pointercancel', (e) => ui.pointer?.('up', pt(e)));
  addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('resize', () => resize());
  if (app.settings.quality !== 'auto') applyQuality(); else resize();
  // adaptive resolution when quality = auto
  let last = performance.now(), slow = 0, fast = 0;
  const loop = (now) => { requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; const dt = clamp(raw, 0.001, 0.05); frame(dt);
    if (app.settings.quality === 'auto') { if (raw > 1 / 45) { slow++; fast = 0; } else { fast++; slow = Math.max(0, slow - 0.2); } if (slow > 45 && view.quality > 0.5) { view.quality -= 0.12; slow = 0; resize(); } else if (fast > 900 && view.quality < 1) { view.quality = Math.min(1, view.quality + 0.1); fast = 0; resize(); } } };
  requestAnimationFrame(loop);
}
await document.fonts?.ready;

// ---------- capture / test hooks ----------
const out = document.createElement('canvas'), o2d = out.getContext('2d', { willReadFrequently: false });
window.__game = {
  app, view, scene, camera, renderer, frame, resize, botInput, cam, createSim, U, ui, summarize,
  async init({ w = 1280, h = 720, ...sim } = {}) { await Promise.all([...(document.fonts || [])].map((f) => f.load().catch(() => 0))); resize(w, h, 1); app.G = createSim(sim); view.t = 0; view.reset = true; cam.cut(); return true; },
  /** advance n frames of 1/fps with the bot (or fixed input); only the last one is drawn */
  run(n, { fps = 60, bot = true, input = null, render = true } = {}) { let ev = []; for (let i = 0; i < n; i++) { frame(1 / fps, { render: render && i === n - 1, input: input || (bot ? botInput(app.G) : emptyInput()) }); ev = ev.concat(view.events); } return ev.length; },
  /** composite WebGL + HUD -> Blob */
  async grab(type = 'image/jpeg', quality = 0.95) { out.width = view.W; out.height = view.H; o2d.drawImage(gl, 0, 0, view.W, view.H); o2d.drawImage(hud, 0, 0); return await new Promise((r) => out.toBlob(r, type, quality)); },
};
document.body.dataset.ready = '1';
