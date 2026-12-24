// VFX director: turns G.events and G state into particles, floor paint, volumes, ribbons and debris.
//   particles.js  flat shapes (1 draw call)      ground.js  floor-hugging paint (1)      volumes.js  walls + beams (3)
//   ribbons.js    lightning + trails (1)         debris.js  tumbling 3D bits             projectiles.js  every flying object
//   teapot.js + ultimate.js  the reason we are all here                                  post.js  the lens
import { clamp, lerp, makeRng, ease, TAU } from '../../core/rng.js';
import { RANKS } from '../../core/data.js';
import { V, C, makeGlyphs } from './util.js';
import { Particles, SH, MODE, def } from './particles.js';
import { Ground, GR } from './ground.js';
import { Walls, WL, Tubes, TB } from './volumes.js';
import { Ribbons, RB, Trail } from './ribbons.js';
import { Debris, DB } from './debris.js';
import { createProjectiles } from './projectiles.js';
import { createUltimate } from './ultimate.js';

const FOE = { gnome: ['#ff3340', '#3f8bff'], pigeon: ['#a9b4dc', '#8d5cff'], flamingo: ['#ff62ac', '#ffc4de'], bin: ['#36b45c', '#a8e04a'], taxi: ['#ffcf2e', '#4a4460'], heli: ['#ff5a3c', '#ffffff'], tank: ['#9aad48', '#ffb52e'], bus: ['#ff2a34', '#ffe600'], alien: ['#74ff52', '#b05cff'], ufo: ['#2ee6ff', '#dfe6ff'], satellite: ['#ffc93c', '#4a86ff'], asteroid: ['#d0915c', '#ff7a2e'], imp: ['#ff8a1e', '#ffe600'], comet: ['#8fecff', '#ffffff'], planetoid: ['#3fd8b4', '#ff7ab8'], sunspot: ['#ff5a1e', '#a81430'], wisp: ['#b05cff', '#2ee6ff'], galaxy: ['#ff3df2', '#59a8ff'], blackhole: ['#8a3fff', '#ff8a1e'], quasar: ['#2ee6ff', '#ffffff'] };
const WCOL = { needle: '#ff5fa2', teapot: '#ffb52e', tea: '#ffb52e', handbag: '#c07aff', cat: '#ff9a3c', denture: '#7df0e8', doily: '#fff3d6', bingo: '#4de06a', yarn: '#59a8ff', dash: '#ff8a1e', ult: '#ffb52e' };
const wcol = (w) => WCOL[w] || WCOL[(w || '').replace(/s$/, '')] || '#ffe08a';
const STAGE_DUST = [['#d9bf8a', '#fff3d0'], ['#b9bdd6', '#f4f6ff'], ['#e0b878', '#d8f4ff'], ['#ff9a4a', '#ffe9a0'], ['#a87aee', '#c8f4ff']];
const RCOL = ['#ffffff', '#ffe600', '#2ee6ff', '#ff2e88', '#7dff8a', '#ffb52e'];

export function createVfx(ctx) {
  const { scene, camera } = ctx; const drawGlyphs = makeGlyphs(); let glyphsReady = false;
  const ps = new Particles(scene), gr = new Ground(scene), walls = new Walls(scene), tubes = new Tubes(scene), rb = new Ribbons(scene), debris = new Debris(scene); const rnd = () => ps.rnd(), R = (a, b) => a + (b - a) * ps.rnd(), S = (a) => (ps.rnd() - 0.5) * 2 * a;
  const fx = { ps, gr, walls, tubes, rb, debris, rnd }; const shots = createProjectiles(scene, fx), ult = createUltimate(scene, fx);
  const T = {
    burst: def({ sh: SH.BURST, life: 0.3, s0: 0.45, s1: 1, col: '#ff2e88', hot: '#ffe600', hdr: 1.5, fade: 1 }), burstL: def({ sh: SH.BURST, life: 0.5, s0: 0.35, s1: 1, col: '#ff5a10', hot: '#ffe600', hdr: 1.9, fade: 1, spin: 0.4 }),
    puff: def({ sh: SH.PUFF, life: 0.55, s0: 0.45, s1: 1.1, col: '#ffffff', hot: '#ffe08a', hdr: 1.6, drag: 4, spin: 0.8, grav: -2, fade: 0.95 }), fire: def({ sh: SH.PUFF, life: 0.8, s0: 0.4, s1: 1.25, col: '#5a2a6e', hot: '#ffc02e', hdr: 2.2, drag: 3.4, spin: 0.7, grav: -4, fade: 0.95 }), dust: def({ sh: SH.PUFF, life: 0.7, s0: 0.35, s1: 1.1, col: '#e8d6a8', hot: '#fff6e0', hdr: 1.1, drag: 3.5, spin: 0.6, grav: -1.5, fade: 0.95 }),
    streak: def({ sh: SH.STREAK, mode: MODE.FLY, life: 0.26, s0: 0.17, s1: 0.05, col: '#ffb52e', hot: '#ffffff', hdr: 2.2, add: 0.5, drag: 5, stretch: 0.045, fade: 0.8 }), streakL: def({ sh: SH.STREAK, mode: MODE.FLY, life: 0.5, s0: 0.3, s1: 0.08, col: '#ff8a1e', hot: '#fff6d0', hdr: 2.6, add: 0.5, drag: 3, stretch: 0.07, grav: 10, fade: 0.8 }),
    star: def({ sh: SH.STAR, life: 0.55, s0: 0.42, s1: 0.1, col: '#ffe600', hot: '#fffbe0', hdr: 1.4, drag: 3, spin: 6, grav: 8, fade: 0.9 }), glint: def({ sh: SH.GLINT, life: 0.22, s0: 0.75, s1: 0.1, col: '#ffd23e', hot: '#ffffff', hdr: 2.6, add: 0.8, fade: 0.9 }), glow: def({ sh: SH.GLOW, life: 0.22, s0: 1, s1: 0.4, col: '#ff8a1e', hot: '#fff0c0', hdr: 1.6, add: 1, fade: 0.2 }), glowI: def({ sh: SH.GLOW, s0: 1, col: '#ff8a1e', hot: '#fff0c0', add: 1, fade: 1 }),
    ring: def({ sh: SH.RING, life: 0.32, s0: 0.3, s1: 1.4, col: '#ff2e88', hot: '#ffffff', hdr: 2, add: 0.3, fade: 0.7 }), shard: def({ sh: SH.SHARD, mode: 0, life: 0.6, s0: 0.3, s1: 0.12, col: '#ff2e88', hot: '#ffffff', drag: 2, spin: 9, grav: 20, fade: 0.95 }), paw: def({ sh: SH.PAW, life: 0.75, s0: 0.45, s1: 0.62, col: '#ff9a3c', hot: '#ffe0b0', hdr: 1.2, drag: 3, spin: 0.5, grav: -3, fade: 0.7 }), heart: def({ sh: SH.HEART, life: 0.9, s0: 0.3, s1: 0.5, col: '#ff2e88', hot: '#ffd0e4', hdr: 1.3, drag: 2, grav: -5, fade: 0.7 }), feather: def({ sh: SH.FEATHER, life: 1.0, s0: 0.45, s1: 0.4, col: '#ffffff', hot: '#ffffff', drag: 4, spin: 2.5, grav: 3.5, fade: 0.85 }), petal: def({ sh: SH.PETAL, life: 1.2, s0: 0.3, s1: 0.25, col: '#ff5fa2', hot: '#ffe0ee', drag: 3, spin: 3, grav: 4, fade: 0.8 }),
    drop: def({ sh: SH.DROP, mode: MODE.FLY, life: 0.6, s0: 0.3, s1: 0.16, col: '#ff8a0e', m: 1.1, hot: '#fff0b0', hdr: 1.5, grav: 28, stretch: 0.018, fade: 0.95 }), curl: def({ sh: SH.STEAM, life: 0.8, s0: 0.35, s1: 0.85, col: '#efe6ff', hot: '#ffffff', hdr: 1.15, drag: 2, spin: 0.6, grav: -5, fade: 0.25 }), steam: def({ sh: SH.PUFF, life: 0.65, s0: 0.35, s1: 1.1, col: '#c8b8e8', hot: '#fff0d0', hdr: 1.2, drag: 2.5, spin: 0.8, grav: -5, fade: 0.9 }), splash: def({ sh: SH.SPLASH, mode: MODE.UP, life: 0.28, s0: 0.9, s1: 1.7, col: '#ff8a0e', m: 1.2, hot: '#fff0b0', hdr: 1.7, stretch: 0.8, fade: 0.9 }),
    conf: def({ sh: SH.CONFETTI, life: 1.7, s0: 0.3, s1: 0.28, col: '#ffe600', hot: '#ffffff', drag: 2.2, spin: 3, grav: 9, fade: 0.85, floor: 0.12 }), lace: def({ sh: SH.LACE, life: 0.9, s0: 0.3, s1: 0.95, col: '#ffb52e', hot: '#fffbe8', hdr: 1.5, drag: 1.5, spin: 4, grav: -4, fade: 0.7 }), laceF: def({ sh: SH.LACE, mode: MODE.FLAT, life: 0.9, s0: 0.4, s1: 1.3, col: '#ffb52e', hot: '#fffbe8', hdr: 1.6, drag: 0.6, spin: 5, grav: -3, fade: 0.6 }), yarnball: def({ sh: SH.YARNBALL, life: 0.7, s0: 0.38, s1: 0.3, col: '#ff5fa2', hot: '#ffd0e4', drag: 1, spin: 8, grav: 22, fade: 0.95, floor: 0.3 }),
    flame: def({ sh: SH.FLAME, mode: MODE.SEG, s0: 0.9, col: '#ff5a10', hot: '#ffd23e', hdr: 1.8, add: 0.25, fade: 1 }), wind: def({ sh: SH.SWOOSH, mode: MODE.SEG, s0: 0.1, col: '#ffffff', hot: '#ffffff', hdr: 1.4, add: 0.4, fade: 1 }), glyph: def({ sh: SH.GLYPH, life: 1.1, s0: 0.5, s1: 1.5, col: '#ff2e88', hot: '#ffe600', hdr: 1.5, drag: 2.5, spin: 0.5, fade: 0.75 }), glyphUp: def({ sh: SH.GLYPH, life: 0.7, s0: 0.6, s1: 1.3, col: '#4de06a', hot: '#ffffff', hdr: 1.6, drag: 3, fade: 0.7 }), ray: def({ sh: SH.SHAFT, mode: MODE.SEG, s0: 1, col: '#ff8a1e', hot: '#fff6d0', hdr: 2, add: 0.45, fade: 1 }), rays: def({ sh: SH.RAYS, s0: 1, col: '#ff8a1e', hot: '#ffe9a0', hdr: 1, add: 1, fade: 1 }), bubble: def({ sh: SH.BUBBLE, life: 0.8, s0: 0.2, s1: 0.4, col: '#ffd23e', hot: '#ffffff', drag: 2, grav: -6, fade: 0.8 }),
  };
  const Z = { red: C('#ff0a1a', 1.05), redHot: C('#ffd0b8', 1.35), green: C('#1fd84f', 1), greenHot: C('#d8ffd0', 1.9), pull: C('#8a3fff', 1.1), pullHot: C('#7df6ff', 1.3) };
  // ---------------- zaps ----------------
  const zaps = Array.from({ length: 18 }, () => ({ t: 9, n: 0, ok: false, seed: 0, p: new Float32Array(48 * 3) })); let zi = 0, zrng = makeRng(99), zseed = 1;
  const strands = [[C('#2468ff', 1.0), C('#6fc4ff', 1.2)], [C('#ff1f80', 1.0), C('#ff8fc4', 1.15)], [C('#18b4ff', 1.0), C('#e8fbff', 1.35)]], strandsOk = [[C('#ff7a0e', 1.15), C('#ffd76a', 1.5)], [C('#ff1f80', 1.1), C('#ff9fd0', 1.4)], [C('#ffb81e', 1.1), C('#fff3b8', 1.25)]];
  const local = () => { zseed = (Math.imul(zseed, 48271) + 11) | 0; return ((zseed >>> 7) & 0xffff) / 65536; };
  // ---------------- state ----------------
  const goldTrail = new Trail(26); let clock = 0, prev = '', emit = 0, spawned = 0, dashT = 0, bd = { on: false, x: 0, y: 0, z: 0, h: 16, r: 4, t: 0, a: false, b: false, acc: 0 }, su = { a: -1 }, skid = null, wasMax = false, crack = 0, vic = 0;

  // Load control: every big effect adds heat (cools in ~0.5s of sim time); as heat rises new effects get fewer, smaller and dimmer, so ten explosions cover about as much screen as four.
  let heat = 0, hitTok = 14, killTok = 14, ease_ = 1; const cool = (dt) => { heat *= Math.exp(-dt * 2.4); hitTok = Math.min(14, hitTok + dt * 80); killTok = Math.min(16, killTok + dt * 55); ease_ = 1 / (1 + heat * 0.16); };
  const radial = (t, n, x, y, z, v0, v1, up0, up1, size, life, col, hot, r0 = 0) => { const o = rnd() * TAU; for (let i = 0; i < n; i++) { const a = o + (i / n) * TAU + S(0.25), v = R(v0, v1), sa = Math.sin(a), ca = Math.cos(a); ps.spawn(t, x + sa * r0, y, z + ca * r0, sa * v, R(up0, up1), ca * v, size * R(0.75, 1.25), life * R(0.8, 1.2), col, hot); } };
  const chunks = (n, x, y, z, v, up, s, cols, life = 1.1) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, u = R(v * 0.4, v); debris.add(rnd, DB.CHUNK, x, y, z, Math.sin(a) * u, R(up * 0.6, up), Math.cos(a) * u, s * R(0.6, 1.2), life * R(0.8, 1.2), cols[i % cols.length]); } };
  const confetti = (n, x, y, z, v, up, size = 1, life = 1) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, u = R(v * 0.2, v); ps.spawn(T.conf, x, y, z, Math.sin(a) * u, R(up * 0.5, up), Math.cos(a) * u, size * R(0.8, 1.3), life * R(0.8, 1.2), C(RCOL[(i * 5 + (rnd() * 3)) % 6 | 0]), C('#ffffff')); } };

  let np = null;
  function explode(e, load) {
    const x = e.x, y = Math.max(0.8, e.y ?? 1), z = e.z, k = e.kind, bossy = k === 'bossPart', q0 = bossy ? 1 : ease_, near = bossy || !np ? 1 : clamp(Math.hypot(x - np.x, z - np.z) / 7, 0.55, 1), r = Math.min(e.r || 3, bossy ? 99 : 5) * lerp(0.72, 1, q0) * near; if (!bossy) { heat += clamp(r * r / 14, 0.3, 2.2); if (q0 < 0.32 && rnd() > q0 * 2.6) { ps.spawn(T.burst, x, y + 0.4, z, 0, 0, 0, r * 0.8, 1.1, C('#ff5a10'), C('#ffd23e', 1.3)); return; } } const cat = k === 'cat', tea = k === 'ult', elite = k === 'elite', bad = k === 'shell'; const a = cat ? '#ff4a10' : tea ? '#ff8a0e' : elite ? '#ff2e88' : bad ? '#c8102a' : '#ff5a10', b = bad ? '#ff8a2e' : '#ffe600';
    ps.spawn(T.burstL, x, y + 0.4, z, 0, 0, 0, r * 0.95, 0.85, C(a), C(b, 1.5)); gr.add(GR.SHOCK, x, z, r * 1.35, r * 1.35, 0.4, C(a, 1.1), C('#fff6d0', 1.5), 0.95, 0, 0.26 * q0 + 0.06, 0, rnd()); if (load < 6 && q0 > 0.6) gr.add(GR.LIGHT, x, z, r * 2, r * 2, 0.16, C(a, 0.9), C(a), 0.45);
    gr.add(GR.SCORCH, x, z, r * 0.9, r * 0.9, 1.3, C(a, 1.2), C(b), 1, 0, 0, 0, rnd()); const n = Math.max(2, Math.round(clamp(r * 1.9, 4, 10) * (load > 8 ? 0.5 : 1) * q0)); for (let i = 0; i < n; i++) { const q = (i / n) * TAU + rnd(), v = R(2, 5.5) * Math.sqrt(r); ps.spawn(tea ? T.steam : T.fire, x + Math.sin(q) * r * 0.25, y, z + Math.cos(q) * r * 0.25, Math.sin(q) * v, R(1, 5), Math.cos(q) * v, r * 0.29 * R(0.75, 1.2), R(0.65, 0.95) * lerp(0.6, 1, q0), cat ? C('#6a2f7a') : bad ? C('#3a1020') : elite ? C('#8a2ad0') : null, C(b, 2.1)); }
    radial(T.streakL, Math.round((load > 8 ? 4 : 9) * q0) + 1, x, y, z, r * 3, r * 7, 4, 14, 1 + r * 0.06, 1, C(a, 1.3), C(b, 1.7)); chunks(Math.round((load > 8 ? 2 : 5) * q0) + 1, x, y, z, 6 + r, 13, 0.34, [C(a), C(b), C('#ffffff')]);
    if (cat) for (let i = 0; i < 3; i++) { const q = rnd() * TAU; ps.spawn(T.paw, x + Math.sin(q), y + 1, z + Math.cos(q), Math.sin(q) * 5, 5, Math.cos(q) * 5, r * 0.36, 1, C(i ? '#ffb05a' : '#ff5fa2'), C('#fff0d8', 1.2), S(0.6)); }
    if (elite) { confetti(26, x, y + 1, z, 12, 17); radial(T.star, 8, x, y + 1, z, 5, 10, 6, 12, 1.5, 1.3); walls.add(WL.DUST, x, 0, z, r * 0.3, r * 1.1, 2.6, 0.8, 0.45, C('#ff2e88', 1.1), C('#ffe600', 1.8), 1, 0.2); }
    if (k === 'bossPart') { radial(T.shard, 10, x, y, z, 6, 13, 5, 13, 2.2, 1.3, C('#ffffff'), C('#ffe600')); }
  }
  function kill(e, load) {
    const p = FOE[e.etype] || ['#ff5fa2', '#ffe600'], big = e.elite ? 1.5 : 1, r = clamp((e.r || 0.8) * (e.elite ? 0.8 : 1), 0.6, 3), x = e.x, y = Math.max(0.7, e.y ?? 1), z = e.z, a = C(p[0]), b = C(p[1]); const full = --killTok > 0, lite = load > 10 || !full; heat += 0.05; if (killTok < -30) killTok = -30; if (!full && rnd() < 0.5) { ps.spawn(T.burst, x, y + 0.2, z, 0, 0, 0, r * 1.3, 0.8, a, C('#ffdf2e', 1.2)); return; }
    ps.spawn(T.burst, x, y + 0.2, z, 0, 0, 0, r * 1.85 * big, 1, a, C('#ffdf2e', 1.35)); const w = '' + e.w; const n = lite ? 2 : 4; for (let i = 0; i < n; i++) { const q = rnd() * TAU, v = R(3, 7); ps.spawn(T.puff, x + Math.sin(q) * r * 0.4, y, z + Math.cos(q) * r * 0.4, Math.sin(q) * v, R(1, 4), Math.cos(q) * v, r * R(0.55, 0.85), R(0.8, 1.15), i & 1 ? b : a, C(p[i & 1], 1.35)); }
    if (load < 26) { radial(T.streak, lite ? 2 : 5, x, y, z, 11, 20, 2, 9, 1.3, 1.1, C(p[0], 1.3), C('#ffffff', 1.6)); chunks(lite ? 1 : 3, x, y, z, 9, 14, 0.24 + r * 0.14, [a, b, C('#ffffff')], 0.9); }
    if (!lite) { if (e.etype === 'flamingo' || e.etype === 'pigeon') radial(T.feather, 5, x, y + 0.5, z, 3, 8, 3, 8, 1, 1, a, b); else if (e.etype === 'gnome' && rnd() < 0.5) radial(T.petal, 3, x, y + 0.5, z, 2, 6, 4, 8, 1, 1); else if (load < 5) radial(T.star, 2, x, y + 0.4, z, 3, 8, 6, 10, 0.9, 1);
      if (w.startsWith('needle') && rnd() < 0.25) ps.spawn(T.yarnball, x, y, z, S(6), 10, S(6), 1, 1, C(rnd() < 0.5 ? '#ff5fa2' : '#2ee6ff')); if (w.startsWith('dash')) ps.spawn(T.star, x, y + 1, z, S(5), 13, S(5), 1.7, 1.2); if (w.startsWith('doil')) ps.spawn(T.laceF, x, y, z, 0, 2, 0, 0.8, 0.7); }
  }
  function strike(e) {
    heat += 0.8; const r = e.r || 2.6, x = e.x, z = e.z, ok = e.ok, col = C(ok ? '#ffb01e' : '#22e05a', 1.25), hot = C(ok ? '#fff6c0' : '#e8ffe0', 2.6), num = 1 + Math.floor(Math.abs(Math.sin(x * 12.9 + z * 78.2) * 4375.5) % 1 * 90);
    walls.add(WL.PILLAR, x, 0, z, r * 0.95, r * 0.35, 70, 70, 0.42, col, hot, 1); walls.add(WL.PILLAR, x, 0, z, r * 0.36, r * 0.08, 70, 70, 0.34, hot, C('#ffffff', 2.4), 1); walls.add(WL.DUST, x, 0, z, r * 0.6, r * 1.5, 2.8, 0.6, 0.42, col, hot, 1, 0.25); gr.add(GR.SHOCK, x, z, r * 2.1, r * 2.1, 0.45, col, hot, 1, 0, 0.2, 0, rnd()); const dab = C(ok ? RCOL[(rnd() * 6) | 0] : ['#1fc84f', '#22d8a0', '#7ae02e'][(rnd() * 3) | 0]); gr.add(GR.SPLAT, x, z, r * 1.25, r * 1.25, 1.7, dab, C('#eaffea', 1.2), 0.92, rnd() * 6, 0, 0.04, rnd(), 0.09);
    radial(T.puff, 6, x, 0.8, z, 5, 10, 1, 4, r * 0.38, 1, C(ok ? '#ff9a1e' : '#2fc86a'), hot, r * 0.3); radial(T.streakL, 8, x, 1, z, 8, 18, 8, 18, 1.1, 1, col, hot); if (ok) confetti(8, x, 1, z, 8, 14);
    const tens = (num / 10) | 0, one = num % 10, s = r * 0.42; if (tens) ps.glyph(ps.spawn(T.glyphUp, x - s * 0.62, 2.2, z, 0, 9, 0, s, 1, col, C('#ffffff', 1.5), 0), tens); ps.glyph(ps.spawn(T.glyphUp, x + (tens ? s * 0.62 : 0), 2.2, z, 0, 9, 0, s, 1, col, C('#ffffff', 1.5), 0), one);
  }
  function slam(e, G) {
    const r = e.r || 8, x = e.x, z = e.z, du = STAGE_DUST[G.stage]; gr.add(GR.SHOCK, x, z, r * 1.08, r * 1.08, 0.5, C('#ff5a1e', 1.2), C('#fff0c0', 2.2), 1, 0, 0.17, 0, rnd()); gr.add(GR.SCORCH, x, z, r * 0.62, r * 0.62, 1.6, C('#ff5a1e', 1.2), C('#ffb52e'), 0.95, 0, 0, 0, rnd()); walls.add(WL.DUST, x, 0, z, r * 0.3, r, Math.min(3.4, 1 + r * 0.28), 0.8, 0.46, C(du[0]), C('#ffb04a', 1.7), 1, 0.2);
    const n = clamp(Math.round(r * 1.6), 8, 24); radial(T.dust, n, x, 0.6, z, r * 1.4, r * 2.6, 0.5, 3, 0.6 + r * 0.08, 1, C(du[0]), C(du[1], 1.1), r * 0.3); chunks(clamp(r | 0, 4, 12), x, 0.6, z, r * 1.2, 17, 0.5, [C(du[0]), C(du[1]), C('#6a5a78')], 1.2); radial(T.streakL, 9, x, 0.8, z, r, r * 2.4, 6, 14, 1.2, 1);
  }
  function zap(e) { const z = zaps[zi++ % zaps.length]; z.n = Math.min(e.pts.length, 48); z.t = 0; z.ok = !!e.ok; z.seed = (rnd() * 1e6) | 0; for (let i = 0; i < z.n; i++) { const p = e.pts[i]; z.p[i * 3] = p[0]; z.p[i * 3 + 1] = p[1]; z.p[i * 3 + 2] = p[2]; if (i && hitTok > 1) { hitTok -= 1.5; ps.spawn(T.burst, p[0], p[1], p[2], 0, 0, 0, 0.85, 0.8, C(e.ok ? '#ff8a0e' : '#2f7bff', 1.1), C('#ffffff', 1.4)); radial(T.streak, 2, p[0], p[1], p[2], 9, 16, 1, 7, 1, 1, C(e.ok ? '#ffb01e' : '#59a8ff', 1.3), C('#ffffff', 1.6)); if (rnd() < 0.4) ps.spawn(T.yarnball, p[0], p[1], p[2], S(5), 9, S(5), 0.8, 0.9, C(i % 2 ? '#59a8ff' : '#ff5fa2'), C('#ffffff')); } } }

  function drawZaps(dt) {
    let segs = 0; for (const z of zaps) if (z.t <= 0.3) segs += z.n; const thin = clamp(70 / Math.max(segs, 1), 0.45, 1);
    let drawn = 0; for (let q = 1; q <= zaps.length; q++) { const z = zaps[(zi - q + zaps.length * 2) % zaps.length]; if (z.t > 0.3) continue; if ((drawn += z.n) > 84) { z.t += dt; continue; } const k = z.t / 0.3, step = (z.t * 22) | 0, w = ((z.ok ? 0.3 : 0.23) * (1 - k * k * k) + 0.02) * (0.5 + 0.5 * thin), st = z.ok ? strandsOk : strands, L = thin < 0.6 ? 2 : z.ok ? 4 : 3; zseed = (z.seed + step * 7919) | 0;
      for (let i = 0; i + 1 < z.n; i++) for (let s = 0; s < L; s++) { const c = st[s % 3], o = i * 3; rb.bolt(local, z.p[o], z.p[o + 1], z.p[o + 2], z.p[o + 3], z.p[o + 4], z.p[o + 5], s === 2 ? 0.5 : 1.15, s === 2 ? w * 1.25 : w * 0.8, c[0], 1, c[1], RB.WOOL); } z.t += dt; }
  }

  function events(view) {
    const G = view.G, p = G.player, ev = view.events; let load = 0, hits = 0; for (const e of ev) if (e.type === 'kill' || e.type === 'explode' || e.type === 'ultHit') load++;
    for (const e of ev) switch (e.type) {
      case 'hit': { if (hitTok < 1) break; hitTok -= e.crit ? 2 : 1; const c = C(wcol(e.w), 1.5), y = Math.max(0.6, e.y);
        if (e.crit) { ps.spawn(T.burst, e.x, y + 0.3, e.z, 0, 0, 0, 1.45, 0.95, C('#ff2e88', 1.1), C('#ffe600', 2)); radial(T.streak, 6, e.x, y, e.z, 13, 22, 2, 9, 1.6, 1.2, C('#ffcf1e', 1.4), C('#ffffff', 1.8)); radial(T.star, 2, e.x, y, e.z, 3, 7, 7, 11, 0.85, 1); }
        else { ps.spawn(T.glint, e.x, y, e.z, 0, 0, 0, e.boss ? 1.15 : 0.85, 0.9, c, C('#ffffff', 1.7)); radial(T.streak, e.boss ? 3 : 2, e.x, y, e.z, 9, 17, 1, 7, 0.95, 0.9, c, C('#ffffff', 1.6)); } break; }
      case 'kill': kill(e, load); break;
      case 'explode': explode(e, load); break;
      case 'zap': zap(e); break;
      case 'strike': strike(e); break;
      case 'slam': slam(e, G); break;
      case 'bounce': ps.spawn(T.ring, e.x, e.y, e.z, 0, 0, 0, 1, 0.8, C('#2ee6ff', 1.2)); ps.spawn(T.star, e.x, e.y, e.z, S(4), 8, S(4), 0.8, 0.8, C('#bffcff')); break;
      case 'shoot': { const c = C(wcol(e.w), 1.4); ps.spawn(T.glint, e.x + Math.sin(e.ang) * 1.6, 1.7, e.z + Math.cos(e.ang) * 1.6, 0, 0, 0, 0.7, 0.5, c); break; }
      case 'eshoot': if (e.x || e.z) { ps.spawn(T.burst, e.x, e.y ?? 1.4, e.z, 0, 0, 0, 1.0, 0.6, C('#ff1420', 1.3), C('#ffb02e', 1.8)); } break;
      case 'hurt': radial(T.shard, 9, p.x, 1.4, p.z, 7, 13, 3, 9, 0.9, 1, C('#ff1430', 1.2), C('#ffb0b0'), 0.9); gr.add(GR.SHOCK, p.x, p.z, 4.5, 4.5, 0.35, C('#ff1430', 1.2), C('#ffd0d0', 1.8), 1, 0, 0.22, 0, rnd()); radial(T.star, 3, p.x, 2.6, p.z, 2, 5, 5, 8, 0.9, 1); break;
      case 'heal': radial(T.heart, 5, p.x, 1.6, p.z, 1.5, 4, 3, 6, 1.1, 1); break;
      case 'dash': dashT = 0; { const sx = Math.sin(e.ang), cz = Math.cos(e.ang), bx = e.x - sx * 1.6, bz = e.z - cz * 1.6; ps.spawn(T.burst, bx, 0.9, bz, 0, 0, 0, 2.3, 1.1, C('#ff5a10', 1.3), C('#ffe600', 2.2)); gr.add(GR.SHOCK, bx, bz, 4.6, 4.6, 0.36, C('#ff8a1e', 1.3), C('#ffffff', 2.4), 1, 0, 0.22, 0, rnd()); for (let i = 0; i < 9; i++) ps.spawn(T.fire, bx, 0.7, bz, -sx * R(5, 14) + S(5), R(0.5, 3.5), -cz * R(5, 14) + S(5), R(0.6, 1), R(0.7, 1)); skid = gr.add(GR.SKID, e.x, e.z, 0.95, 0.5, 2.3, C('#ff5a10', 1.8), C('#ffe08a', 2.6), 0.9, e.ang); skid.sx = e.x; skid.sz = e.z; } break;
      case 'dashHit': ps.spawn(T.burst, e.x, 1.2, e.z, 0, 0, 0, 1.9, 1, C('#ff2e88', 1.2), C('#ffe600', 2)); radial(T.streak, 6, e.x, 1.2, e.z, 12, 24, 4, 12, 1.5, 1.2); break;
      case 'pickup': { const big = e.kind !== 'xp', c = C(e.kind === 'biscuit' ? '#ffb52e' : e.kind === 'magnet' ? '#ff2e88' : '#2ee6ff', 1.4); ps.spawn(T.glint, e.x, 1.4, e.z, 0, 3, 0, big ? 1.6 : 0.7, 1.1, c); if (big) { radial(T.star, 4, e.x, 1.4, e.z, 2, 5, 4, 8, 0.8, 1, e.kind === 'xpBig' ? C('#bffcff') : null); ps.spawn(T.ring, e.x, 1.4, e.z, 0, 0, 0, 1.4, 1, c); } if (e.kind === 'biscuit') radial(T.heart, 3, e.x, 1.8, e.z, 1, 3, 3, 5, 0.9, 1); break; }
      case 'levelup': walls.add(WL.AURA, p.x, 0, p.z, 2.4, 3.2, 5, 8, 0.8, C('#ffb01e', 1.3), C('#fff2b0', 1.8), 0.7, 0.1); walls.add(WL.VORTEX, p.x, 0, p.z, 3.2, 4.4, 6, 9, 1.0, C('#ffb01e', 1.4), C('#fff2b0', 2), 0.8, 0.15); gr.add(GR.LACE, p.x, p.z, 8, 8, 1.2, C('#ff8a1e', 1.1), C('#ffe08a', 1.35), 0.95, 0, 8); gr.add(GR.SHOCK, p.x, p.z, 12, 12, 0.6, C('#ffb01e', 1.2), C('#ffffff', 2.4), 1, 0, 0.14, 0, rnd()); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, q = 2.6 + (i % 3); ps.spawn(i % 2 ? T.laceF : T.star, p.x + Math.sin(a) * q, 0.6, p.z + Math.cos(a) * q, Math.sin(a) * 2, R(5, 11), Math.cos(a) * 2, R(0.7, 1.2), 1.3); } break;
      case 'choose': if (e.overkill) { gr.add(GR.LACE, p.x, p.z, 14, 14, 1.4, C('#ff2e88', 1.3), C('#ffe600', 2.2), 1, 0, -10); gr.add(GR.SHOCK, p.x, p.z, 22, 22, 0.8, C('#ff2e88', 1.3), C('#ffffff', 2.6), 1, 0, 0.14, 0, 0.4); walls.add(WL.DUST, p.x, 0, p.z, 3, 18, 5, 1.4, 0.7, C('#ff2e88', 1.2), C('#ffe600', 2), 1, 0.2); confetti(50, p.x, 2, p.z, 16, 22); } else radial(T.star, 7, p.x, 1.5, p.z, 5, 9, 5, 10, 1, 1.1); break;
      case 'rank': if (e.up) { const c = C(RANKS[e.rank]?.color || '#ffffff', 1.2); gr.add(GR.SHOCK, p.x, p.z, 7 + e.rank * 2, 7 + e.rank * 2, 0.5, c, C('#ffffff', 1.5), 0.9, 0, 0.12, 0, rnd()); gr.add(GR.STAR, p.x, p.z, 5 + e.rank * 0.8, 5 + e.rank * 0.8, 0.7, c, C('#ffffff', 1.4), 0.9); radial(T.star, 5 + e.rank * 2, p.x, 1.6, p.z, 6, 12, 5, 11, 1.1, 1.2, C(RANKS[e.rank]?.color || '#ffffff')); } break;
      case 'maxNan': if (e.on) maxOn(p); break;
      case 'ultHit': if (load < 40 || rnd() < 0.4) { ps.spawn(T.splash, e.x, 0.1, e.z, 0, 0, 0, 1.2, 1.1); for (let i = 0; i < 3; i++) ps.spawn(T.drop, e.x, 1, e.z, S(9), R(8, 15), S(9), 1, 1); ps.spawn(T.steam, e.x, 1, e.z, S(2), 3, S(2), 1, 1); } break;
      case 'ult': gr.add(GR.LACE, p.x, p.z, 13, 13, 1.0, C('#ff8a1e', 1.2), C('#fff2b0', 2.2), 1, 0, 14); gr.add(GR.SHOCK, p.x, p.z, 26, 26, 0.8, C('#ffb01e', 1.2), C('#ffffff', 2.6), 1, 0, 0.12, 0, 0.2); radial(T.curl, 8, p.x, 1.4, p.z, 6, 12, 2, 6, 1.6, 1.3, null, null, 1.5); break;
      case 'bossStart': { const b = G.boss; if (b) { slam({ x: b.x, z: b.z, r: (b.r || 5) * 2.6 }, G); } break; }
      case 'bossPhase': { const b = G.boss; if (b) { const y = b.y || b.h * 0.5; ps.spawn(T.burstL, b.x, y, b.z, 0, 0, 0, b.h * 0.75, 1.2, C('#ff1450', 1.4), C('#ffe600', 2.4)); gr.add(GR.SHOCK, b.x, b.z, b.r * 5, b.r * 5, 0.8, C('#ff1450', 1.3), C('#ffffff', 2.6), 1, 0, 0.14, 0, rnd()); walls.add(WL.DUST, b.x, 0, b.z, b.r, b.r * 3.6, 7, 1.5, 0.75, C('#ff1450', 1.2), C('#ffb01e', 2), 1, 0.2); radial(T.streakL, 26, b.x, y, b.z, 16, 34, -4, 20, 2.2, 1.4, C('#ff1450', 1.8), C('#ffe08a', 3), b.r * 0.6); chunks(14, b.x, y, b.z, 20, 20, 0.9, [C('#ff1450'), C('#ffe600'), C('#ffffff')], 1.5); } break; }
      case 'bossDie': { const b = G.boss || {}; bd.on = true; bd.t = 0; bd.x = e.x; bd.z = e.z; bd.h = b.h || 16; bd.r = b.r || 5; bd.y = (e.y > 2 ? e.y : bd.h * 0.48); bd.a = bd.b = false; bd.acc = 0; ps.spawn(T.burstL, bd.x, bd.y, bd.z, 0, 0, 0, bd.h * 0.8, 0.9, C('#ff2e88', 1.5), C('#ffffff', 2.8)); gr.add(GR.SHOCK, bd.x, bd.z, bd.h * 1.6, bd.h * 1.6, 0.7, C('#ff2e88', 1.3), C('#ffffff', 2.6), 1, 0, 0.14, 0, 0.6); break; }
      case 'scaleUp': su.a = -1; break;
      case 'overflow': { const nan = e.to === 'NaN'; for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, v = R(10, 26), o = ps.spawn(T.glyph, p.x + Math.sin(a) * 2, 2 + rnd() * 2, p.z + Math.cos(a) * 2, Math.sin(a) * v, R(3, 12), Math.cos(a) * v, R(0.7, 1.4), 1.3, C(RCOL[1 + (i % 3)], 1.3), C('#ffffff', 1.6), S(0.5)); ps.glyph(o, nan ? [10, 11, 10][i % 3] : 12); } gr.add(GR.SHOCK, p.x, p.z, 40, 40, 1, C('#2ee6ff', 1.4), C('#ffffff', 3), 1, 0, 0.1, 0, 0.1); gr.add(GR.SHOCK, p.x, p.z, 40, 40, 1, C('#ff2e88', 1.4), C('#ffffff', 3), 1, 0, 0.1, 0.14, 0.3); break; }
      case 'dead': radial(T.curl, 10, p.x, 1.2, p.z, 1, 4, 2, 5, 1.4, 1.6); radial(T.petal, 14, p.x, 2, p.z, 2, 7, 4, 9, 1.2, 1.6); ps.spawn(T.burstL, p.x, 1.6, p.z, 0, 0, 0, 3.4, 1, C('#8a8ab8'), C('#ffffff', 1.4)); break;
      case 'victory': vic = 0; break;
      default:
    }
  }
  function maxOn(p) { gr.add(GR.LACE, p.x, p.z, 16, 16, 1.4, C('#ff3df2', 1.3), C('#ffe600', 2.4), 1, 0, 10); gr.add(GR.SHOCK, p.x, p.z, 34, 34, 0.9, C('#ff3df2', 1.3), C('#ffffff', 3), 1, 0, 0.13, 0, 0.7); walls.add(WL.DUST, p.x, 0, p.z, 3, 24, 8, 2, 0.8, C('#ff3df2', 1.2), C('#ffe600', 2.2), 1, 0.2); radial(T.streakL, 26, p.x, 1.4, p.z, 18, 34, 4, 18, 1.8, 1.3, C('#ff3df2', 1.8), C('#fff2a0', 3), 1.6); confetti(60, p.x, 2.5, p.z, 20, 24, 1.1, 1.2); }

  function beams(G, tick) {
    for (const b of G.beams) {
      const k = clamp(b.t / 0.1, 0, 1), end = clamp((b.dur - b.t) / 0.14, 0, 1), w = b.w * 0.5 * k * (0.3 + 0.7 * end) * (1 + 0.06 * Math.sin(clock * 60)), sx = Math.sin(b.ang), cz = Math.cos(b.ang), L = b.len * Math.min(1, b.t / 0.07), y = b.y ?? 1.6, off = b.kind === 'tea' ? 1.25 : 0.9, x0 = b.x + sx * off, z0 = b.z + cz * off, ex = b.x + sx * L, ez = b.z + cz * L, mx = (x0 + ex) / 2, mz = (z0 + ez) / 2, wid = Math.max(b.w, 0.8), tea = b.kind === 'tea';
      if (w < 0.02) continue; const ok = b.ok, lit = tea ? 1 : 0.55; let ty = TB.TEA, c = C(ok ? '#ff7404' : '#ff8a0e', ok ? 1.15 : 1.2), h = C(ok ? '#ffd640' : '#ffd766', ok ? 1.75 : 1.6), ink = C('#5a1a06'), y1 = y;
      if (b.kind === 'flare') { ty = TB.FLARE; c = C('#d4060e', 1.15); h = C('#ff3a0c', 1.35); ink = C('#2a0208'); } else if (b.kind === 'shades') { ty = TB.SHADES; c = C('#ff0a28', 1.2); h = C('#ff5a6a', 1.35); ink = C('#14000a'); } else if (b.kind === 'quasar') { ty = TB.QUASAR; c = C('#e01090', 1.15); h = C('#ff6ad8', 1.25); ink = C('#2a0230'); }
      if (y > 2.4) y1 = 1; tubes.put(ty, x0, y, z0, mx, (y + y1) / 2, mz, ex, y1, ez, tea ? Math.min(w * 0.2, 0.3) : w * 0.9, w, c, h, ink, tea ? 0.12 : 0.07, (b.x + b.z) % 1);
      ps.put(T.glowI, x0 + sx * 0.4, y, z0 + cz * 0.4, 0, 0, 0, Math.min(wid * 0.8, 1.7) * end, c, h); const lw = Math.min(wid * 2.1, 4.5); gr.put(GR.LIGHT, mx, mz, lw, L * 0.56, 0, c, h, 0.4 * end * lit, b.ang); gr.put(GR.LIGHT, ex, ez, Math.min(wid * 3, 7), Math.min(wid * 3, 7), 0, c, h, 0.45 * end * lit);
      if (tick) {
        if (tea) { ps.spawn(T.splash, ex + S(0.5), 0.1, ez + S(0.5), 0, 0, 0, wid * 0.7, 1, c, h); for (let i = 0; i < 3; i++) ps.spawn(T.drop, ex, y1, ez, S(9) + sx * 6, R(5, 13), S(9) + cz * 6, 1 + wid * 0.15, 1); const u = rnd() * L; if (rnd() < 0.35) ps.spawn(T.curl, b.x + sx * u, y + w, b.z + cz * u, S(1.5), 3, S(1.5), 0.9, 0.9); ps.spawn(T.steam, ex, 1.2, ez, S(5), 3, S(5), Math.min(0.6 + wid * 0.2, 1.2), 1); const v = rnd() * L; ps.spawn(T.drop, b.x + sx * v, y, b.z + cz * v, sx * 14 + cz * S(7), R(3, 8), cz * 14 - sx * S(7), 0.8, 0.8); if (rnd() < 0.35) gr.add(GR.SPLAT, ex + S(1.4), ez + S(1.4), wid * 0.9, wid * 0.9, 1.2, C('#c85a08'), C('#ffcf5a', 1.3), 0.8, rnd() * 6, 0, 0, rnd()); }
        else { ps.spawn(T.fire, ex, 1, ez, S(6), R(1, 5), S(6), 0.6 + wid * 0.25, 0.8, C('#5a1030'), h); for (let i = 0; i < 3; i++) ps.spawn(T.streakL, ex, y1, ez, S(14), R(4, 14), S(14), 1, 0.8, c, h); const v = rnd() * L; ps.spawn(T.streak, b.x + sx * v, y, b.z + cz * v, sx * 26 + S(4), S(4), cz * 26 + S(4), 1.4, 1.2, c, h); }
      }
    }
  }
  const NUM = (x, z) => 1 + (Math.floor(Math.abs(Math.sin(x * 12.9 + z * 78.2) * 4375.5) % 1 * 90));
  function zones(G) {
    for (const z of G.zones) { const k = clamp(z.t / (z.dur || 1), 0, 1), y = 0.1;
      if (z.kind === 'bingo') gr.put(GR.BINGO, z.x, z.z, z.r, z.r, k, Z.green, Z.greenHot, 1, 0, 0, NUM(z.x, z.z), 0, 0, 0, y);
      else if (z.kind === 'pull') gr.put(GR.PULL, z.x, z.z, z.r, z.r, k, Z.pull, Z.pullHot, 1, 0, 0, 0, 0, 0, 0, 0.05);
      else if (z.shape === 'line') gr.put(GR.LINE, z.x + Math.sin(z.ang) * z.len * 0.5, z.z + Math.cos(z.ang) * z.len * 0.5, z.w * 0.5, z.len * 0.5, k, Z.red, Z.redHot, 1, z.ang, 0, 0, 0, 0, 0, y);
      else if (z.shape === 'ring') gr.put(GR.RINGZ, z.x, z.z, z.r, z.r, k, Z.red, Z.redHot, 1, 0, 0, z.r2 || 0, 0, 0, 0, y); else gr.put(GR.CIRCLE, z.x, z.z, z.r, z.r, k, Z.red, Z.redHot, 1, 0, 0, 0, 0, 0, 0, y); }
  }
  function dash(p, dt, tick) {
    if (p.dash.t <= 0) { skid = null; return; } const a = p.dash.ang, sx = Math.sin(a), cz = Math.cos(a), bx = p.x - sx * 1.5, bz = p.z - cz * 1.5; dashT += dt;
    for (const s of [-1, 1]) { const ox = cz * 0.45 * s, oz = -sx * 0.45 * s, L = 3.6 + Math.sin(clock * 70 + s) * 0.6; ps.put(T.flame, bx + ox, 0.75, bz + oz, -sx * L, 0.15, -cz * L, 1, null, null, 0, 0.3 + s * 0.2); } ps.put(T.glowI, bx, 0.8, bz, 0, 0, 0, 2.2, C('#ff8a1e', 1), C('#fff0b0', 1.6));
    for (let i = 0; i < 8; i++) { const h = (i * 0.618 + Math.floor(clock * 26) * 0.37) % 1, q = (h - 0.5) * 7.5, u = ((i * 0.37 + clock * 3.1) % 1) * 9 - 6; const lx = p.x + cz * (q + Math.sign(q) * 1.1) + sx * u, lz = p.z - sx * (q + Math.sign(q) * 1.1) + cz * u; ps.put(T.wind, lx - sx * 5, 0.5 + ((i * 0.71) % 1) * 2.6, lz - cz * 5, sx * 5, 0, cz * 5, 1, C('#ffd0a0', 1), C('#ffffff', 1.6)); }
    if (skid) { const L = Math.hypot(p.x - skid.sx, p.z - skid.sz) * 0.5; skid.hz = Math.max(0.5, L); skid.x = (p.x + skid.sx) / 2; skid.z = (p.z + skid.sz) / 2; skid.t = Math.min(skid.t, 0.06); if (L > 0.2) skid.ang = Math.atan2(p.x - skid.sx, p.z - skid.sz); }
    if (tick) { ps.spawn(T.fire, bx, 0.6, bz, -sx * 6 + S(3), R(1, 3), -cz * 6 + S(3), R(0.5, 0.85), R(0.6, 0.9)); ps.spawn(T.streakL, bx, 0.7, bz, -sx * 15 + S(7), R(2, 9), -cz * 15 + S(7), 1, 0.8); if (rnd() < 0.5) ps.spawn(T.dust, p.x + S(1), 0.4, p.z + S(1), -sx * 4, 1.5, -cz * 4, 0.8, 1); }
  }
  function maxAura(p, dt, tick) {
    const on = p.maxNan > 0; if (!on) { if (goldTrail.n) { goldTrail.n = Math.max(0, goldTrail.n - 1); goldTrail.p.copyWithin(0, 3); } if (wasMax) { gr.add(GR.SHOCK, p.x, p.z, 9, 9, 0.5, C('#ff3df2'), C('#ffffff', 1.6), 1, 0, 0.12, 0, 0.5); } wasMax = false; if (!goldTrail.n) return; }
    if (on) {
      if (!wasMax) { wasMax = true; goldTrail.clear(); } const f = Math.min(1, p.maxNan / 0.6), pu = 0.5 + 0.5 * Math.sin(clock * 9); goldTrail.push(p.x, 0.75, p.z, 0.8);
      walls.put(WL.AURA, p.x, 0.05, p.z, 1.9, (5.4 + pu * 0.7) * f, 0.2, C('#ff2ed8', 1.35), C('#ffe600', 2), 0.85, 0.32, 0.2); walls.put(WL.AURA, p.x, 0.05, p.z, 1.45, (3.6 + pu) * f, 0.2, C('#ffb01e', 1.6), C('#ffffff', 2.4), 0.8, 0.3, 0.7); gr.put(GR.LIGHT, p.x, p.z, 6.5, 6.5, 0, C('#ff2ed8', 0.55), C('#fff'), 0.7 * f); gr.put(GR.LACE, p.x, p.z, 4.6 + pu * 0.3, 4.6 + pu * 0.3, 1, C('#ff3df2', 1.1), C('#ffe600', 1.7), 0.75 * f, 0, 0, 22);
      if (tick) { const a = rnd() * TAU; ps.spawn(rnd() < 0.5 ? T.star : T.glint, p.x + Math.sin(a) * 2.2, 0.3, p.z + Math.cos(a) * 2.2, Math.sin(a) * 2, R(5, 10), Math.cos(a) * 2, 0.75, 1.3, C(rnd() < 0.5 ? '#ffe600' : '#ff7af0', 1.3)); }
      crack -= dt; if (crack <= 0) { crack = R(0.1, 0.28); const z = zaps[zi++ % zaps.length], a = rnd() * TAU, b = a + S(1.4), r2 = R(2.6, 4.4); z.n = 3; z.t = 0.12; z.ok = true; z.seed = (rnd() * 1e6) | 0; z.p.set([p.x + Math.sin(a) * 1.4, R(0.4, 2.6), p.z + Math.cos(a) * 1.4, p.x + Math.sin(b) * r2, R(0.6, 3.4), p.z + Math.cos(b) * r2, p.x + Math.sin(b + 0.5) * r2 * 1.35, 0.1, p.z + Math.cos(b + 0.5) * r2 * 1.35]); }
    }
    rb.strip(goldTrail.p, goldTrail.n, 0.2, 1.05, C('#ff2e88', 1.2), 0.85, C('#ffd23e', 2), RB.GOLD);
  }
  // ---------------- boss death: ~3.5 real seconds of absolutely no restraint ----------------
  function bossDie(view, dt) {
    if (!bd.on) return; const p0 = bd.t; bd.t += view.dt; const t = bd.t, { x, y, z, h, r } = bd, B = 2.05; if (view.G.mode !== 'bossDie' && t > 0.3) { if (!bd.b) boom(); bd.on = false; return; }
    if (t < B) { const q = t / B, im = clamp((t - 1.62) / (B - 1.62), 0, 1);
      for (let i = 0; i < 13; i++) { const s0 = 0.1 + i * 0.115; if (t < s0) continue; const g = ease.outBack(clamp((t - s0) / 0.22, 0, 1)) * (1 - im), a = i * 2.39996 + t * 0.35 * (i & 1 ? 1 : -1), el = Math.sin(i * 1.7) * 0.75 + 0.18, L = h * (1.1 + 0.5 * ((i * 0.37) % 1)) * g, ce = Math.cos(el); ps.put(T.ray, x, y, z, Math.sin(a) * ce * L * 1.5, Math.sin(el) * L * 1.5, Math.cos(a) * ce * L * 1.5, h * 0.2, C(['#ff2e88', '#ffb01e', '#2ee6ff'][i % 3], 1.3), C('#fff6d8', 1.7)); }
      ps.put(T.glowI, x, y, z, 0, 0, 0, h * (0.25 + 0.35 * q) * (1 - im * 0.8), C('#ff8a1e', 0.8), C('#fff6d0', 1.6)); bd.acc -= view.dt; if (bd.acc <= 0 && !im) { bd.acc = lerp(0.13, 0.05, q); const a = rnd() * TAU, e = S(1); explode({ x: x + Math.sin(a) * r * 0.9, y: Math.max(1, y + e * h * 0.4), z: z + Math.cos(a) * r * 0.9, r: h * R(0.16, 0.28), kind: 'bossPart' }, 7); }
      if (im > 0) for (let i = 0; i < 5; i++) { const a = rnd() * TAU, e = S(1.2), d = h * R(0.9, 1.7), ce = Math.cos(e), dx = Math.sin(a) * ce, dy = Math.sin(e), dz = Math.cos(a) * ce; ps.spawn(T.streakL, x + dx * d, Math.max(0.4, y + dy * d), z + dz * d, -dx * d * 4.6, -dy * d * 4.6, -dz * d * 4.6, 1.9, 0.6, C('#ff3df2', 1.6), C('#ffffff', 2.8)); }
      if (im > 0 && p0 <= 1.62) { gr.add(GR.PULL, x, z, h * 1.4, h * 1.4, 0.45, C('#ff2e88', 1.2), C('#ffffff', 1.8), 1); walls.add(WL.VORTEX, x, 0, z, h * 1.2, h * 0.2, h * 0.6, h * 1.3, 0.44, C('#ff3df2', 1.6), C('#ffffff', 2.6), 1, 0.1); }
    } else { if (!bd.b) boom(); const u = t - B; if (u < 0.5) { ps.put(T.rays, x, y, z, 0, 0, 0, h * (1 + 1.7 * ease.outExpo(u * 2)), C('#ff8a1e', 0.9 * (1 - u * 2)), C('#fff0b0', 1.4 * (1 - u * 2)), t * 0.6); }
      if (u < 1.2 && (bd.acc -= view.dt) <= 0) { bd.acc = 0.06; const a = rnd() * TAU, d = h * R(0.3, 1.6); confetti(3, x + Math.sin(a) * d, h * 1.5, z + Math.cos(a) * d, 5, 2, h / 11, 1.6); if (rnd() < 0.6) debris.add(rnd, 1 + ((rnd() * 3.99) | 0), x + Math.sin(a) * d, h * 1.6, z + Math.cos(a) * d, S(4), 0, S(4), h / 12, 2.4); } }
  }
  function boom() {
    bd.b = true; const { x, y, z, h, r } = bd, m = h / 16; ps.spawn(T.burstL, x, y, z, 0, 0, 0, h * 1.35, 1.35, C('#ff2e88', 1.6), C('#ffe600', 2.6)); ps.spawn(T.burstL, x, y, z, 0, 0, 0, h * 0.95, 1.7, C('#2ee6ff', 1.6), C('#ffffff', 3), rnd() * 6, 0.07); ps.spawn(T.glow, x, y, z, 0, 0, 0, h * 2.1, 1.3, C('#ff8a1e', 1), C('#ffffff', 2));
    for (let i = 0; i < 3; i++) gr.add(GR.SHOCK, x, z, h * (2.6 + i * 0.7), h * (2.6 + i * 0.7), 0.95 + i * 0.1, C(['#ff2e88', '#ffb01e', '#2ee6ff'][i], 1.4), C('#ffffff', 3), 1, 0, 0.13, i * 0.13, rnd()); walls.add(WL.DUST, x, 0, z, r, h * 2.3, h * 0.85, h * 0.12, 0.95, C('#ff2e88', 1.3), C('#ffe600', 2.4), 1, 0.12); walls.add(WL.TEA, x, 0, z, r, h * 2.7, h * 0.5, h * 0.1, 1.2, C('#ff8a0e', 1.2), C('#ffe08a', 2), 1, 0.1, 0.12); walls.add(WL.PILLAR, x, 0, z, r * 0.9, r * 0.2, 110, 110, 0.8, C('#ffb01e', 1.3), C('#ffffff', 3), 0.9); gr.add(GR.SCORCH, x, z, h * 1.2, h * 1.2, 3, C('#ff5a1e', 1.4), C('#ffb52e'), 1, 0, 0, 0, 0.4);
    for (let i = 0; i < 34; i++) { const a = rnd() * TAU, e = S(1.1), v = R(9, 26) * m, ce = Math.cos(e); ps.spawn(T.fire, x + Math.sin(a) * r * 0.4, y, z + Math.cos(a) * r * 0.4, Math.sin(a) * ce * v, Math.sin(e) * v * 0.8, Math.cos(a) * ce * v, h * R(0.13, 0.24), R(1.2, 2), C(['#8a2ad0', '#c02a7a', '#5a2a8e'][i % 3]), C('#ffd23e', 2.4)); }
    for (let i = 0; i < 60; i++) { const a = rnd() * TAU, e = S(1.3), v = R(22, 60) * m, ce = Math.cos(e); ps.spawn(T.streakL, x, y, z, Math.sin(a) * ce * v, Math.sin(e) * v, Math.cos(a) * ce * v, R(1.8, 3.4) * m, 1.8, C(['#ff2e88', '#ffb01e', '#2ee6ff'][i % 3], 1.8), C('#ffffff', 3)); } chunks(60, x, y, z, 30 * m, 32, 1.2 * m, [C('#ff2e88'), C('#ffe600'), C('#2ee6ff'), C('#ffffff')], 2.4); confetti(170, x, y, z, 34 * m, 34 * m, 1.7 * m, 1.8); radial(T.drop, 40, x, y, z, 8 * m, 30 * m, 8, 30, 2.6 * m, 2); radial(T.star, 22, x, y, z, 10 * m, 26 * m, 6, 22, 3 * m, 2); for (let i = 0; i < 34; i++) { const a = rnd() * TAU, v = R(6, 26) * m; debris.add(rnd, 1 + (i % 4), x, y, z, Math.sin(a) * v, R(12, 34), Math.cos(a) * v, R(1, 1.8) * m, 2.8); }
  }
  // ---------------- Nan grows ----------------
  function scaleUp(view, dt, tick) {
    const G = view.G, p = G.player, t = G.modeT, was = su.a; su.a = t; const f = clamp(t / 0.4, 0, 1) * clamp((4.0 - t) / 0.6, 0, 1); const hot = t > 2;
    if (f > 0) { const c = C(hot ? '#ffb01e' : '#2ee6ff', 1.15), c2 = C(hot ? '#fff0b0' : '#d8fbff', 1.35); walls.put(WL.VORTEX, p.x, 0, p.z, 5.2 + Math.sin(t * 3) * 0.5, 13 * f, 0.3, c, c2, 0.8 * f, 0.7); walls.put(WL.VORTEX, p.x, 0, p.z, 3.4, 9 * f, 0.3, C('#ff2e88', 1.2), C('#ffc0dc', 1.4), 0.75 * f, 0.9); walls.put(WL.AURA, p.x, 0.02, p.z, 2.3, (4.5 + 2.5 * f) * f, 0.2, C(hot ? '#ff8a1e' : '#ff2e88', 1.15), C('#ffe9a0', 1.4), 0.7, 0.4, 0.3); gr.put(GR.LACE, p.x, p.z, 9 + t, 9 + t, 1, c, C(hot ? '#ffe08a' : '#b8f6ff', 1.2), 0.85 * f, 0, 0, 16 + t * 8); }
    if (tick && t < 3.6) { for (let i = 0; i < 3; i++) { const a = rnd() * TAU, d = R(7, 14); ps.spawn(T.streakL, p.x + Math.sin(a) * d, R(0.3, 6), p.z + Math.cos(a) * d, -Math.sin(a) * d * 1.9 + Math.cos(a) * 9, R(2, 7), -Math.cos(a) * d * 1.9 - Math.sin(a) * 9, 0.32, 1.1, C(i ? '#2ee6ff' : '#ff2e88', 1.3), C('#ffffff', 1.6)); } const a = rnd() * TAU, d = R(2.4, 6); ps.spawn(rnd() < 0.4 ? T.laceF : T.star, p.x + Math.sin(a) * d, 0.2, p.z + Math.cos(a) * d, Math.cos(a) * 6, R(6, 12), -Math.sin(a) * 6, 0.6, 1.4); if (rnd() < 0.5) debris.add(rnd, DB.CHUNK, p.x + Math.sin(a) * d * 1.5, 0.3, p.z + Math.cos(a) * d * 1.5, 0, R(9, 17), 0, 0.4, 1.4, C(STAGE_DUST[G.stage][0])); }
    const pop = (T0, big) => { if (was < T0 && t >= T0) { gr.add(GR.SHOCK, p.x, p.z, 26 * big, 26 * big, 0.85, C(big > 1.2 ? '#ffb01e' : '#2ee6ff', 1.2), C('#ffffff', 1.9), 1, 0, 0.13, 0, rnd()); gr.add(GR.SHOCK, p.x, p.z, 18 * big, 18 * big, 0.8, C('#ff2e88', 1.2), C('#ffffff', 1.7), 1, 0, 0.16, 0.12, rnd()); walls.add(WL.DUST, p.x, 0, p.z, 3.4, 30 * big, 1.5 * big, 0.8, 0.9, C(STAGE_DUST[G.stage][0]), C('#ffe600', 2), 1, 0.1); radial(T.dust, 18, p.x, 0.3, p.z, 7, 13, 0.5, 2.5, 0.75 * big, 1.1, C(STAGE_DUST[G.stage][0]), C('#ffffff', 1.1), 3); radial(T.streakL, 22, p.x, 0.8, p.z, 14, 28, 5, 18, 0.55, 1.2, C('#ffb01e', 1.4), C('#fff6d0', 1.7), 2.6); if (big > 1.2) confetti(70, p.x, 3, p.z, 20, 24, 1, 1.5); } }; pop(0.0, 0.9); pop(2.0, 1.6); pop(3.0, 1.1);
  }
  function victory(view, tick) {
    const p = view.G.player; vic += view.dt; if (!tick) return; for (let i = 0; i < 2; i++) { const a = rnd() * TAU, d = R(2.4, 9); ps.spawn(T.conf, p.x + Math.sin(a) * d, 8, p.z + Math.cos(a) * d, S(2), -1, S(2), 0.42, 2.2, C(RCOL[(rnd() * 6) | 0]), C('#ffffff')); }
    if (rnd() < 0.05) { const a = rnd() * TAU, d = R(9, 16), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, y = R(5, 9), c = C(RCOL[1 + ((rnd() * 5) | 0)], 1.5); ps.spawn(T.burst, x, y, z, 0, 0, 0, 1.6, 1.4, c, C('#ffffff', 2.4)); for (let i = 0; i < 20; i++) { const b = rnd() * TAU, e = S(1.4), v = R(6, 12); ps.spawn(T.streakL, x, y, z, Math.sin(b) * Math.cos(e) * v, Math.sin(e) * v, Math.cos(b) * Math.cos(e) * v, 0.8, 1.7, c, C('#ffffff', 2.6)); } }
  }

  return {
    ps, fx,
    update(view) {
      const G = view.G, p = G.player; if (!glyphsReady && document.fonts?.check?.("56px 'Luckiest Guy'", '0123456789')) { drawGlyphs(); glyphsReady = true; }
      if (view.reset) { ps.clear(); gr.clear(); walls.clear(); debris.clear(); shots.clear(); ult.clear(); goldTrail.clear(); for (const z of zaps) z.t = 9; bd.on = false; su.a = -1; skid = null; wasMax = false; prev = ''; clock = 0; ps.seed = (G.seed | 0) + 12345; zi = 0; emit = 0; heat = 0; hitTok = killTok = 14; }
      np = p; { const c = camera.position, d = Math.max(4, Math.hypot(c.x - p.x, c.y - 1.4, c.z - p.z)); view.project(p.x, 1.5, p.z, nanP); const calm = G.mode === 'playing' || G.mode === 'bossIntro' ? 1 : G.mode === 'levelup' ? 0.8 : 0.4; V.uNan.value.set((nanP.x / view.W) * 2 - 1, 1 - (nanP.y / view.H) * 2, (3.1 / d) * camera.projectionMatrix.elements[5], calm * (p.ultT > 0 ? 0.85 : 1)); const el = ctx.renderer.domElement; V.uRes.value.set(el.width, el.height); }
      const cine = G.mode === 'scaleUp' || G.mode === 'victory' || G.mode === 'dead' || G.mode === 'levelup'; let dt = cine ? Math.max(view.simDt, app(view)) : view.simDt; if (G.mode === 'bossDie') dt = Math.max(dt, view.dt * lerp(0.35, 1, clamp((G.modeT - 1.6) / 0.4, 0, 1)));   // slow-mo first, full speed for the finale
      cool(dt); clock += dt; ps.clock = clock; V.uClock.value = clock; V.uPx.value = Math.max(0.35, ctx.renderer.domElement.height / 1080);
      emit += dt; const tick = emit >= 1 / 40; if (tick) emit = Math.min(emit - 1 / 40, 1 / 40);
      ps.begin(); gr.begin(dt); walls.begin(dt); tubes.begin(); rb.begin(camera);
      events(view); const play = G.mode !== 'title' && G.mode !== 'intro';
      if (play) { zones(G); beams(G, tick); dash(p, dt, tick); maxAura(p, dt, tick); shots.update(G, dt, clock); } else shots.update(EMPTY, dt, clock);
      bossDie(view, dt); if (G.mode === 'scaleUp') scaleUp(view, dt, tick); else su.a = -1; if (G.mode === 'victory') victory(view, tick);
      ult.update(view, camera, dt); drawZaps(dt); debris.update(dt);
      ctx.postTick?.(view); ps.end(); gr.end(); walls.end(); tubes.end(); rb.end(); prev = G.mode;
    },
  };
}
const EMPTY = { shots: [], eshots: [] }, nanP = {};
const app = (view) => (view.app?.paused ? 0 : view.dt);
