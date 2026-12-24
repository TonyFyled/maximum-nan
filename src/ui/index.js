// UI root: layout, input routing, and draw order. Everything is painted on the one HUD canvas so the 4K trailer can composite it.
import { clamp, TAU } from '../core/rng.js';
import { INK, PINK, CYAN, YEL, CREAM, FB, FL, FW, K, beginFrame, clearCache, spr, blit, inked, rr, ST, T } from './kit.js';
import { createDamage } from './damage.js';
import { createHud } from './hud.js';
import { createCine } from './cine.js';
import { createLevelUp } from './levelup.js';
import { createScreens } from './screens.js';
import { drawLogo } from './logo.js';
export { drawLogo, LOGO_W, LOGO_H } from './logo.js';
export { drawNan } from './art.js';

export function createUI(app) {
  const out = []; const ui = { app, t: 0, VW: 1920, portrait: false, touch: false, hk: 1, lbH: 112, L: {}, G: app.G, pick: -1, skip: false, emit(a) { out.push({ type: 'ui', a }); } };
  const dmg = createDamage(ui), hud = createHud(ui), cine = createCine(ui), lvl = createLevelUp(ui), menu = createScreens(ui); ui.cine = cine;
  const stick = { id: -1, x0: 0, y0: 0, x: 0, y: 0, on: false }, tp = { dash: false, ult: false, dashT: 0, ultT: 0 }; let mouse = { x: 0, y: 0 };
  // fonts arrive as data: URLs but still load async; drop any sprite drawn with a fallback font
  if (document.fonts?.load) Promise.all([FB, FL, FW].map((f) => document.fonts.load('40px ' + f).catch(() => 0))).then(clearCache);

  function layout(view) {
    const s = view.H / 1080, VW = view.W / s, po = VW < 900, tch = app.touch; beginFrame(s); if (VW === ui.VW && tch === ui.touch && ui.L.hp) return; ui.VW = VW; ui.portrait = po; ui.touch = tch; const k = (ui.hk = tch && !po ? 1.35 : 1); ui.lbH = po ? 150 : 112; const L = ui.L;
    if (po) { Object.assign(L, { lvl: { x: 52, y: 24, k: 0.8 }, hp: { x: 12, y: 66, k: 0.58, w: 300 }, slot: { x: 14, y: 184, s: 42, ps: 30, up: 1 }, score: { x: VW - 16, y: 96, k: 0.72, max: 190 }, top: { x: VW / 2, y: 300, w: 380, k: 0.9 }, boss: { x: VW / 2 + 22, y: 300, w: 400, k: 0.84 }, max: { x: VW / 2, y: 388, k: 0.8 }, combo: { x: VW - 20, y: 474, k: 0.66 }, tea: { x: VW - 92, y: 1080 - 108, k: 0.78 }, boost: { x: VW - 214, y: 1080 - 72, k: 0.86 }, tag: { x: VW - 10, y: 1080 - 222, k: 0.8 }, pause: { x: VW - 34, y: 190, r: 28 }, stick: { x: 108, y: 1080 - 118, r: 74 }, sub: { x: VW / 2, y: 1080 - 316, w: VW - 30 } }); if (!tch) L.boost.y -= 30; }
    else {
      const bw = Math.min(820, VW * 0.42); Object.assign(L, { lvl: { x: 78, y: 30, k: 1 }, score: { x: VW - 40 - (tch ? 96 : 0), y: 104, k: 1, max: VW / 2 - bw / 2 - 90 - (tch ? 96 : 0) }, top: { x: VW / 2, y: 74, w: Math.min(560, VW * 0.3), k: 1 }, boss: { x: VW / 2 + 26, y: 84, w: bw, k: 1 }, max: { x: VW / 2, y: 188, k: 1 }, combo: { x: VW - 44, y: 330, k: 1 }, pause: { x: VW - 62, y: 88, r: 40 }, stick: { x: 230, y: 1080 - 230, r: 120 } });
      if (tch) Object.assign(L, { hp: { x: 26, y: 78, k: 0.94, w: 380 }, slot: { x: 34, y: 276, s: 66, ps: 46, up: 1 }, tea: { x: VW - 180, y: 1080 - 178, k: 1.3 }, boost: { x: VW - 420, y: 1080 - 116, k: 1.4 }, tag: { x: VW - 24, y: 1080 - 372, k: 1.1 }, sub: { x: VW / 2, y: 1080 - 76, w: 900 } });
      else { Object.assign(L, { hp: { x: 34, y: 1080 - 190, k: 1, w: 400 }, slot: { x: 44, y: 1080 - 284, s: 70, ps: 46, up: -1 }, tea: { x: VW - 138, y: 1080 - 134, k: 1 }, boost: { x: VW - 318, y: 1080 - 116, k: 1 }, tag: { x: VW - 30, y: 1080 - 290, k: 1 } }); const l = 34 + 150 + 400, r = VW - 318 - 60, room = Math.min(VW / 2 - l, r - VW / 2) * 2 - 30; L.sub = room > 600 ? { x: VW / 2, y: 1080 - 78, w: Math.min(900, room) } : r - l > 420 ? { x: (l + r) / 2, y: 1080 - 78, w: r - l - 30 } : { x: VW / 2, y: 1080 - 400, w: VW * 0.6 }; }
    }
  }
  const inPlay = () => app.G.mode === 'playing' && !app.paused; const cineSkip = () => (app.G.mode === 'intro' || app.G.mode === 'bossIntro') && !app.paused;
  const near = (p, q, k = 1) => Math.hypot(p.x - q.x, p.y - q.y) < q.r * k;
  function act(a) { if (menu.active()) return menu.act(a); if (app.G.mode === 'levelup') return lvl.act(a); return false; }
  function touchDraw(c) {
    const L = ui.L, m = app.G.mode; if (!ui.touch || app.paused || (m !== 'playing' && m !== 'levelup')) return;
    if (m === 'playing') { const S = L.stick, bx = stick.on ? stick.x0 : S.x, by = stick.on ? stick.y0 : S.y, r = S.r; const base = spr('stkb' + r, r * 2, r * 2, 10, (x) => { x.beginPath(); x.arc(r, r, r, 0, TAU); x.fillStyle = 'rgba(20,10,30,.38)'; x.fill(); x.lineWidth = 7; x.strokeStyle = 'rgba(255,246,224,.75)'; x.stroke(); x.fillStyle = 'rgba(255,246,224,.75)'; for (let i = 0; i < 4; i++) { x.save(); x.translate(r, r); x.rotate((i * Math.PI) / 2); x.beginPath(); x.moveTo(r * 0.8, 0); x.lineTo(r * 0.64, -r * 0.13); x.lineTo(r * 0.64, r * 0.13); x.fill(); x.restore(); } }), kb = spr('stkk' + r, r, r, 10, (x) => { x.beginPath(); x.arc(r / 2, r / 2, r / 2, 0, TAU); inked(x, PINK, 7); x.beginPath(); x.arc(r / 2, r / 2, r * 0.32, 0, TAU); x.lineWidth = 5; x.strokeStyle = '#ffb3d4'; x.stroke(); }); blit(c, base, bx, by, 1, 0, stick.on ? 1 : 0.6); const dx = stick.on ? stick.x - stick.x0 : 0, dy = stick.on ? stick.y - stick.y0 : 0, d = Math.hypot(dx, dy) || 1, q = Math.min(d, r * 0.8) / d; blit(c, kb, bx + dx * q, by + dy * q, 1, 0, stick.on ? 1 : 0.75); }
    const p = L.pause; const e = spr('pb' + p.r, p.r * 2, p.r * 2, 8, (x) => { const r = p.r; rr(x, 4, 4, r * 2 - 8, r * 2 - 8, 12); inked(x, YEL, 6); x.fillStyle = INK; x.fillRect(r * 0.62, r * 0.55, r * 0.26, r * 0.9); x.fillRect(r * 1.12, r * 0.55, r * 0.26, r * 0.9); }); blit(c, e, p.x, p.y);
  }
  return {
    ui, drawLogo,
    update(view) {
      ui.G = view.G; ui.t = view.t; layout(view); const dt = app.paused ? 0 : view.dt; if (view.reset) { dmg.reset(); ui.pick = -1; stick.on = false; stick.id = -1; }
      if (app.settings.dmgNumbers !== false) { for (const e of view.events) if (e.type === 'hit') dmg.add(e); } if (view.G.mode === 'bossIntro' || view.G.mode === 'title') dmg.reset(); dmg.update(dt); hud.update(view, dt); cine.update(view, dt); lvl.update(view, dt); menu.update(view, view.dt);
    },
    draw(c, view) {
      const s = view.H / 1080; c.save(); c.setTransform(s, 0, 0, s, 0, 0); c.globalAlpha = 1; c.lineJoin = c.lineCap = 'round'; const m = view.G.mode;
      if (m !== 'title' && m !== 'intro' && m !== 'victory') { dmg.draw(c, view); hud.draw(c, view); if (m === 'playing') touchDraw(c); } cine.draw(c, view); lvl.draw(c, view); if (m === 'levelup') touchDraw(c); menu.draw(c, view); c.restore();
    },
    key(e) {
      const k = e.code; const a = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back' }[k];
      if (menu.active()) { if (k === 'KeyP' && app.paused && !menu.M.sub) { app.pause(false); ui.emit('back'); return true; } if (a) menu.act(a); return true; }
      if (k === 'Escape' && cineSkip()) { ui.skip = true; return true; } if (k === 'Escape' || k === 'KeyP') { app.pause(true); ui.emit('select'); return true; }
      if (app.G.mode === 'levelup') { const d = ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].indexOf(k); if (d >= 0) lvl.choose(d % 3); else if (a) lvl.act(a); return true; } return false;
    },
    pointer(type, p) {
      const s = view_s(), x = p.x / s, y = p.y / s, q = { x, y }; mouse.x = x; mouse.y = y; const tch = p.type === 'touch'; if (menu.active()) return menu.pointer(type, x, y); if (app.G.mode === 'levelup') { if (tch && type === 'down' && near(q, ui.L.pause, 1.3)) { app.pause(true); return true; } return lvl.pointer(type, x, y); }
      if (cineSkip()) { if (type === 'down' && app.G.modeT > 0.6 && (tch || (x > ui.VW - 330 && y < ui.lbH + 20))) { ui.skip = true; ui.emit('select'); } return true; }
      if (!tch) return false; const L = ui.L;
      if (type === 'down') { if (near(q, L.pause, 1.35)) { app.pause(true); ui.emit('select'); return true; } if (inPlay()) { if (near(q, { ...L.tea, r: 105 * L.tea.k }, 1.05)) tp.ult = true; else if (near(q, { ...L.boost, r: 52 * L.boost.k }, 1.4)) tp.dash = true; else if (x < ui.VW * 0.55 && stick.id < 0) { stick.id = p.id; stick.on = true; stick.x0 = stick.x = x; stick.y0 = stick.y = y; } else if (x >= ui.VW * 0.55) tp.dash = true; } }
      else if (p.id === stick.id) { if (type === 'move') { stick.x = x; stick.y = y; const dx = x - stick.x0, dy = y - stick.y0, d = Math.hypot(dx, dy), r = L.stick.r; if (d > r) { stick.x0 = x - (dx / d) * r; stick.y0 = y - (dy / d) * r; } } else { stick.id = -1; stick.on = false; } } return true;
    },
    pad(b) { if (b.start) { if (app.paused) { app.pause(false); ui.emit('back'); } else if (cineSkip()) ui.skip = true; else if (!menu.active()) { app.pause(true); ui.emit('select'); } else act('ok'); return; } for (const a of ['left', 'right', 'up', 'down']) if (b[a]) act(a); if (b.a) act('ok'); if (b.b) act('back'); },
    touchInput() { const r = { mx: 0, mz: 0, dash: false, ult: false }; if (ui.skip) { ui.skip = false; r.dash = true; return r; } if (!ui.touch) return null; if (stick.on) { const d = ui.L.stick.r * 0.8, x = clamp((stick.x - stick.x0) / d, -1, 1), y = clamp((stick.y - stick.y0) / d, -1, 1); if (Math.hypot(x, y) > 0.14) { r.mx = x; r.mz = y; } } r.dash = tp.dash; r.ult = tp.ult; tp.dash = tp.ult = false; return r; },
    takePick() { const p = ui.pick; ui.pick = -1; return p; },
    takeSkip() { const s = ui.skip; ui.skip = false; return s; },
    takeEvents() { return out.splice(0); },
  };
  function view_s() { return K.s; }
}
