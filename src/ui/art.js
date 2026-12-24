// Hand-drawn vector art: 8 weapon icons, 6 passives, HUD gizmos, 5 boss emblems (100-unit box) and Nan's portrait (400-unit box, 3 moods).
import { TAU } from '../core/rng.js';
import { INK, PINK, AMBER, CYAN, YEL, CREAM, RED, FL, P, spr, blit, star, rays, dots, rr, vgrad, inked, hash } from './kit.js';

/** fill a path, paint shading clipped inside it, then ink the outline */
function S(c, d, fill, sh = null, lw = 5) { const p = typeof d === 'string' ? P(d) : d; c.fillStyle = fill; c.fill(p); if (sh) { c.save(); c.clip(p); for (let i = 0; i < sh.length; i += 2) { c.fillStyle = sh[i]; const q = sh[i + 1]; typeof q === 'function' ? q(c) : c.fill(typeof q === 'string' ? P(q) : q); } c.restore(); } if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(p); } }
const L = (c, d, col, lw) => { c.strokeStyle = col; c.lineWidth = lw; c.stroke(P(d)); };
const O = (c, x, y, r, fill, lw = 5, ry = r) => { c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, TAU); inked(c, fill, lw); };
const tube = (c, d, col, w, ink = 4.5) => { L(c, d, INK, w + ink * 2); L(c, d, col, w); };
const hi = 'rgba(255,255,255,.55)', dk = 'rgba(40,0,60,.28)';
const flame = (c, x, y, s, rot = 0) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); S(c, 'M-14 0 C-18 16 -8 20 -10 32 C-3 28 -2 38 0 46 C3 38 3 28 10 32 C8 20 18 16 14 0 Z', '#ff6a1f', ['#ffe600', 'M-7 0 C-9 10 -4 14 -4 22 C-1 20 0 24 0 30 C1 24 1 20 4 22 C4 14 9 10 7 0 Z'], 4); c.restore(); };

const needle = (c, x1, y1, x2, y2, col) => { L(c, `M${x1} ${y1} L${x2} ${y2}`, INK, 14); L(c, `M${x1} ${y1} L${x2} ${y2}`, col, 6); const g = Math.atan2(y2 - y1, x2 - x1); L(c, `M${x1 + 1.5} ${y1 - 1.5} L${x2 - 8 * Math.cos(g) + 1.5} ${y2 - 8 * Math.sin(g) - 1.5}`, 'rgba(255,255,255,.7)', 1.8); O(c, x1, y1, 9, YEL, 4.5); O(c, x1 - 2.5, y1 - 2.5, 2.4, '#fff', 0); };
export function stitches(c, x, y, w, h, s, col, alt) { c.lineWidth = s * 0.34; c.lineCap = 'round'; for (let j = 0; j * s * 0.8 < h; j++) { c.strokeStyle = alt && j % 4 > 1 ? alt : col; c.beginPath(); for (let i = 0; i * s < w; i++) { const X = x + i * s + s / 2, Y = y + j * s * 0.8; c.moveTo(X - s * 0.32, Y); c.lineTo(X, Y + s * 0.55); c.lineTo(X + s * 0.32, Y); } c.stroke(); } }

const ICON = {
  needles(c) {
    needle(c, 88, 11, 18, 90, CYAN);
    S(c, 'M24 32 C36 26 64 26 76 32 C73 50 76 64 80 80 C62 90 38 90 20 80 C24 64 27 50 24 32 Z', PINK, [(c.fillStyle, 'rgba(0,0,0,0)'), 'M0 0', dk, 'M58 0 L100 0 L100 100 L66 100 C70 60 66 40 58 0 Z', '#0000', (q) => { stitches(q, 20, 30, 64, 60, 12.5, '#ffc0dc', '#ffe9b0'); }]);
    needle(c, 12, 11, 82, 90, AMBER);
  },
  teapot(c) {
    tube(c, 'M74 46 C98 40 98 76 72 74', '#b5541c', 7); S(c, 'M34 72 C20 70 22 52 8 44 L16 33 C32 40 30 50 40 48 Z', '#e07a22', [hi, 'M12 36 C28 42 26 50 38 48 L38 52 C24 54 24 44 8 42 Z']);
    S(c, 'M52 36 C78 36 84 52 82 64 C80 82 68 88 52 88 C36 88 24 82 24 64 C22 50 28 36 52 36 Z', AMBER, ['#d9691a', 'M20 70 C40 84 68 80 84 50 L90 95 L20 95 Z', CREAM, 'M20 58 C40 68 66 66 86 54 L86 63 C66 75 40 77 20 67 Z', hi, 'M32 44 C36 40 42 40 46 40 C38 44 34 50 32 56 C29 54 30 48 32 44 Z']);
    for (const x of [36, 52, 68]) { c.fillStyle = PINK; star(c, x, 67 - Math.abs(x - 52) * 0.06, 4.6, 2.2, 5); c.fill(); }
    S(c, 'M34 38 C38 28 66 28 70 38 C60 43 44 43 34 38 Z', '#e07a22'); O(c, 52, 25, 6, PINK, 4.5);
    star(c, 12, 36, 20, 11, 9, 0.3); inked(c, YEL, 4); star(c, 12, 36, 11, 6, 9, 0.3); inked(c, '#fff', 0);
  },
  handbag(c) {
    tube(c, 'M30 48 C28 4 72 4 70 48', '#7a2bd1', 7);
    c.save(); c.translate(53, 30); c.rotate(0.22); S(c, 'M-17 -10 L17 -10 L17 22 L-17 22 Z', '#e2542b', ['#ff8a52', 'M-17 -10 L17 -10 L17 -5 L-17 -5 Z', 'rgba(60,0,20,.5)', 'M-17 3 L17 3 L17 5.5 L-17 5.5 Z M-1 -10 L1.5 -10 L1.5 3 L-1 3 Z']); c.restore();
    S(c, 'M18 46 L82 46 C88 60 92 74 92 84 C92 90 88 92 84 92 L16 92 C12 92 8 90 8 84 C8 74 12 60 18 46 Z', '#b05cff', ['#7a2bd1', 'M60 40 C74 60 74 80 60 95 L95 95 L95 40 Z', hi, 'M16 72 C16 64 19 56 23 52 L28 52 C24 60 22 68 22 78 Z']);
    S(c, 'M18 46 L82 46 C82 60 74 70 50 72 C26 70 18 60 18 46 Z', '#8d3ce6', [hi, 'M18 46 L82 46 L81 51 L19 51 Z']);
    O(c, 50, 71, 10, YEL, 4.5); O(c, 45, 68, 4.4, '#ffb52e', 3); O(c, 55, 68, 4.4, '#ffb52e', 3);
  },
  cats(c) {
    c.save(); c.translate(50, 50); c.rotate(0.62); c.translate(-50, -50);
    flame(c, 50, 78, 0.72); flame(c, 36, 76, 0.42, 0.15); flame(c, 64, 76, 0.42, -0.15);
    S(c, 'M34 58 L14 82 L36 80 Z M66 58 L86 82 L64 80 Z', RED); S(c, 'M32 40 L32 74 C38 84 62 84 68 74 L68 40 Z', '#ff8a3c', ['#fff1dc', 'M42 40 L58 40 L60 90 L40 90 Z', '#c9551a', 'M30 50 L42 54 L30 58 Z M30 64 L42 68 L30 72 Z M70 50 L58 54 L70 58 Z M70 64 L58 68 L70 72 Z']);
    S(c, 'M26 34 C18 26 18 10 24 4 C32 6 34 16 38 28 Z M74 34 C82 26 82 10 76 4 C68 6 66 16 62 28 Z', '#ffa35c');
    S(c, 'M24 34 L21 10 L38 19 C46 16 54 16 62 19 L79 10 L76 34 C76 48 64 54 50 54 C36 54 24 48 24 34 Z', '#ff8a3c', ['#fff1dc', 'M34 44 C36 34 64 34 66 44 C64 56 36 56 34 44 Z', '#c9551a', 'M46 14 L54 14 L51 27 L49 27 Z M36 16 L42 14 L44 24 Z M64 16 L58 14 L56 24 Z']);
    O(c, 39, 33, 6.2, '#eaff5a', 3.4, 6); O(c, 61, 33, 6.2, '#eaff5a', 3.4, 6); c.fillStyle = INK; c.beginPath(); c.ellipse(40.5, 33.5, 1.9, 4.6, 0, 0, TAU); c.ellipse(59.5, 33.5, 1.9, 4.6, 0, 0, TAU); c.fill(); L(c, 'M30 24 L46 31 M70 24 L54 31', INK, 5); S(c, 'M46 40 L54 40 L50 45 Z', PINK, null, 2.5); L(c, 'M50 45 L50 48 M50 48 C47 51 44 50 42 48 M50 48 C53 51 56 50 58 48', INK, 2.6); c.restore();
  },
  dentures(c) {
    S(c, 'M16 44 L84 44 L82 70 L18 70 Z', '#5a0f33', ['#ff5b7d', 'M28 74 C30 56 70 56 72 74 Z'], 0);
    const teeth = (y, h, up) => { const xs = [13, 25, 37.5, 50, 62.5, 75, 87]; for (let i = 0; i < 6; i++) { const b = Math.abs(i - 2.5) * (up ? -1.6 : 1.6); rr(c, xs[i] + 0.6, y - b, xs[i + 1] - xs[i] - 1.2, h, 4); inked(c, i > 3 ? '#dff6f4' : '#fff', 3.6); } };
    teeth(36, 18, true); teeth(60, 17, false);
    S(c, 'M10 44 C6 8 94 8 90 44 C74 36 26 36 10 44 Z', '#ff6f9c', ['#d93a74', 'M60 6 C84 14 86 30 90 46 L100 40 L100 0 Z', hi, 'M20 30 C24 20 36 16 46 16 C36 20 28 26 25 33 Z']);
    S(c, 'M10 70 C26 80 74 80 90 70 C92 100 8 100 10 70 Z', '#ff6f9c', ['#d93a74', 'M56 78 C74 78 84 76 90 68 L100 100 L50 100 Z', hi, 'M20 80 C26 84 34 85 40 85 C34 88 24 87 20 80 Z']);
    L(c, 'M4 54 L-2 52 M5 61 L0 63 M96 54 L102 52 M95 61 L100 63', CYAN, 3.5);
  },
  doily(c) {
    c.save(); c.translate(50, 50); const N = 12; c.beginPath(); for (let i = 0; i <= N; i++) { const a = (i / N) * TAU, b = a - TAU / N / 2; if (!i) c.moveTo(Math.cos(a) * 38, Math.sin(a) * 38); else c.quadraticCurveTo(Math.cos(b) * 58, Math.sin(b) * 58, Math.cos(a) * 38, Math.sin(a) * 38); } c.closePath(); inked(c, '#fffaf0', 5);
    c.save(); c.clip(); c.fillStyle = 'rgba(120,60,160,.22)'; c.beginPath(); c.arc(14, 16, 46, 0, TAU); c.arc(-5, -6, 46, 0, TAU, true); c.fill('evenodd'); c.restore();
    for (let i = 0; i < N; i++) { const a = ((i + 0.5) / N) * TAU; O(c, Math.cos(a) * 38.5, Math.sin(a) * 38.5, 3.4, INK, 0); } for (let i = 0; i < 8; i++) { c.save(); c.rotate((i / 8) * TAU); S(c, 'M0 -13 C7 -18 7 -26 0 -31 C-7 -26 -7 -18 0 -13 Z', '#4a2a68', null, 0); c.restore(); }
    c.beginPath(); c.arc(0, 0, 33.5, 0, TAU); c.lineWidth = 2; c.strokeStyle = '#4a2a68'; c.stroke(); c.fillStyle = PINK; star(c, 0, 0, 12, 6.5, 8); inked(c, PINK, 3.5); O(c, 0, 0, 3.4, YEL, 0); c.restore();
    L(c, 'M6 20 C10 12 14 8 20 5 M94 80 C90 88 86 92 80 95', CYAN, 4);
  },
  bingo(c) {
    L(c, 'M50 -2 L50 14 M50 86 L50 102 M-2 50 L14 50 M86 50 L102 50', INK, 12); L(c, 'M50 0 L50 14 M50 86 L50 100 M0 50 L14 50 M86 50 L100 50', RED, 5.5);
    O(c, 50, 50, 39, '#4de06a', 5); c.save(); c.beginPath(); c.arc(50, 50, 39, 0, TAU); c.clip(); c.fillStyle = '#1f9e55'; c.beginPath(); c.arc(50, 50, 60, 0, TAU); c.arc(41, 40, 42, 0, TAU, true); c.fill('evenodd'); c.restore();
    O(c, 50, 51, 25, '#fff', 4); c.beginPath(); c.arc(50, 51, 21, 0, TAU); c.lineWidth = 2; c.strokeStyle = PINK; c.stroke(); c.fillStyle = INK; c.font = `29px ${FL}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('88', 50, 62.5); S(c, 'M22 34 C26 24 34 18 44 16 C38 22 30 28 27 38 Z', 'rgba(255,255,255,.8)', null, 0);
  },
  yarn(c) {
    tube(c, 'M66 74 C80 96 96 84 88 74 C84 68 74 74 80 84', '#59a8ff', 4, 4);
    O(c, 45, 48, 37, '#59a8ff', 5); c.save(); c.beginPath(); c.arc(45, 48, 35, 0, TAU); c.clip(); c.fillStyle = '#2f6fe0'; c.beginPath(); c.arc(45, 48, 60, 0, TAU); c.arc(36, 38, 38, 0, TAU, true); c.fill('evenodd');
    L(c, 'M8 40 C26 20 56 14 82 30 M6 52 C26 32 60 26 86 44 M12 68 C30 46 62 42 88 58', '#cfe6ff', 3.6); L(c, 'M22 84 C18 60 30 44 40 34 M36 90 C32 70 42 54 52 42 M52 90 C48 76 56 62 66 50', INK, 3); L(c, 'M20 22 C30 14 42 12 50 14', '#fff', 5); c.restore();
    S(c, 'M72 26 L50 60 L64 60 L54 94 L92 48 L76 48 L88 26 Z', YEL, ['#ff9a1f', 'M76 48 L92 48 L54 94 L60 72 Z', '#fff', 'M72 26 L78 26 L58 58 L50 60 Z']);
  },
  // ---- passives
  fruitcake(c) {
    S(c, 'M10 44 L62 28 L92 46 L92 76 L40 92 L10 76 Z', '#a4562b', ['#7d3a1b', 'M40 58 L92 42 L92 80 L40 96 Z']);
    for (const [x, y, k] of [[20, 62, 0], [30, 74, 1], [32, 60, 2], [52, 72, 0], [64, 62, 1], [74, 72, 2], [84, 58, 0], [60, 80, 2], [80, 64, 1]]) O(c, x, y, 4, ['#ff3b5c', '#7dff6a', YEL][k], 2.2);
    S(c, 'M10 40 L62 22 L92 40 L92 50 C88 60 84 46 78 54 C74 66 68 52 62 58 C58 70 50 56 40 66 C34 60 30 70 24 58 C18 62 12 58 10 52 Z', '#fff8ec', ['#e6d3ee', 'M40 60 L92 42 L92 60 L40 74 Z']); L(c, 'M56 22 C58 10 66 6 74 6', INK, 4); O(c, 54, 26, 10, RED, 4.5); O(c, 50.5, 22.5, 2.8, '#fff', 0);
  },
  strongtea(c) {
    L(c, 'M64 4 L54 52', INK, 12); L(c, 'M64 4 L54 52', '#cfd8ea', 5); O(c, 65, 7, 8, '#cfd8ea', 4, 10); tube(c, 'M72 50 C98 44 96 80 70 78', CREAM, 6.5);
    S(c, 'M16 38 L76 38 L72 84 C70 92 64 94 58 94 L34 94 C28 94 22 92 20 84 Z', CREAM, ['#e3bfa0', 'M58 30 L90 30 L80 100 L50 100 C58 80 60 60 58 30 Z', AMBER, 'M10 54 L84 54 L82 72 L12 72 Z']); O(c, 46, 39, 30, '#8a3b12', 5, 8); O(c, 40, 38, 14, '#c8691f', 0, 3.4); S(c, 'M46 82 C34 74 36 60 46 66 C56 60 58 74 46 82 Z', PINK, null, 3); L(c, 'M54 39 L58 24', '#cfd8ea', 5); L(c, 'M26 26 C20 18 32 14 26 4 M42 24 C36 16 48 12 42 2', '#fff', 4);
  },
  slippers(c) {
    L(c, 'M0 34 L14 34 M-2 48 L10 48 M2 62 L12 62', CYAN, 4.5); S(c, 'M14 76 C18 88 84 90 96 78 L96 88 C84 96 18 96 14 86 Z', '#7a2b5c');
    S(c, 'M16 78 C10 60 16 30 28 28 C40 26 42 40 48 46 C64 42 92 50 96 78 C80 86 30 88 16 78 Z', '#ff7ab8', ['#d9438c', 'M10 70 C40 82 80 76 100 58 L100 95 L10 95 Z', '#fff0f7', 'M18 36 C24 28 36 28 40 38 C44 46 46 48 50 50 C40 56 24 52 18 36 Z']);
    for (const k of [0, 1]) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; O(c, 70 + Math.cos(a) * 11, 46 + Math.sin(a) * 11, 6.5, k ? '#fff' : INK, k ? 0 : 8); } O(c, 70, 46, 12, '#fff', 0); O(c, 74, 51, 7, '#f3d3ff', 0); O(c, 67, 43, 5, '#fff', 0);
  },
  cardigan(c) {
    S(c, 'M32 14 L12 26 L2 72 L18 78 L26 48 Z M68 14 L88 26 L98 72 L82 78 L74 48 Z', '#8bd450', ['#5aa52c', 'M84 20 L104 20 L104 80 L78 80 Z M2 64 L20 70 L18 82 L-2 76 Z M98 64 L80 70 L82 82 L102 76 Z']);
    S(c, 'M32 14 C40 22 60 22 68 14 L80 30 L78 90 L22 90 L20 30 Z', '#8bd450', ['#5aa52c', 'M62 10 C70 40 66 70 60 95 L90 95 L90 10 Z M16 82 L84 82 L84 95 L16 95 Z', '#fff', 'M36 12 L50 48 L64 12 Z']); L(c, 'M34 15 L50 48 L66 15 M50 48 L50 90', INK, 4.5); for (const y of [58, 70, 82]) O(c, 43, y, 3.8, YEL, 3); S(c, 'M58 60 L72 60 L71 74 L59 74 Z', '#5aa52c', null, 3.2);
  },
  glasses(c) {
    L(c, 'M8 44 C-4 80 40 98 50 82 C60 98 104 80 92 44', '#ffd21f', 3.5);
    const lens = (m) => { c.save(); if (m) { c.translate(100, 0); c.scale(-1, 1); } const d = 'M44 42 C32 34 18 34 4 24 C4 40 8 62 22 66 C36 70 46 62 44 42 Z'; S(c, d, '#bff1ff', ['#6fd3ff', 'M0 20 L60 20 L10 80 Z', '#fff', m ? 'M36 30 L28 30 L12 66 L20 68 Z' : 'M22 30 L30 32 L22 68 L14 66 Z'], 0); L(c, d, INK, 14); L(c, d, RED, 6); O(c, 7, 28, 2.6, YEL, 0); c.restore(); };
    L(c, 'M42 46 C46 40 54 40 58 46', INK, 12); L(c, 'M42 46 C46 40 54 40 58 46', RED, 5); lens(false); lens(true); c.fillStyle = '#fff'; star(c, 86, 20, 13, 3.2, 4); inked(c, '#fff', 3);
  },
  pension(c) {
    for (const [x, y] of [[64, 88], [60, 74]]) { S(c, `M${x - 32} ${y - 6} L${x - 32} ${y + 2} C${x - 32} ${y + 16} ${x + 32} ${y + 16} ${x + 32} ${y + 2} L${x + 32} ${y - 6} Z`, '#e09a12', null, 4.5); O(c, x, y - 6, 32, YEL, 4.5, 9); }
    O(c, 46, 42, 36, YEL, 5); c.save(); c.beginPath(); c.arc(46, 42, 34, 0, TAU); c.clip(); c.fillStyle = '#f0a51a'; c.beginPath(); c.arc(46, 42, 60, 0, TAU); c.arc(39, 34, 37, 0, TAU, true); c.fill('evenodd'); c.restore(); c.beginPath(); c.arc(46, 42, 27, 0, TAU); c.lineWidth = 3; c.strokeStyle = '#c77a00'; c.stroke();
    L(c, 'M58 30 C54 20 40 22 41 34 C42 44 46 52 36 60 L60 60 M33 44 L52 44', INK, 7.5); S(c, 'M18 34 C20 24 28 16 38 14 C32 20 26 26 24 36 Z', 'rgba(255,255,255,.85)', null, 0);
  },
  // ---- HUD gizmos
  boost(c) { c.save(); c.translate(50, 50); c.rotate(0.7); c.translate(-50, -50); flame(c, 50, 72, 0.85); S(c, 'M34 50 L16 74 L36 72 Z M66 50 L84 74 L64 72 Z', PINK); S(c, 'M50 2 C68 18 70 46 64 74 L36 74 C30 46 32 18 50 2 Z', RED, ['#b3122e', 'M56 0 C66 30 62 60 56 80 L80 80 L80 0 Z', CREAM, 'M30 56 L70 56 L70 64 L30 64 Z', hi, 'M42 20 C38 30 37 42 38 52 L42 52 C41 40 42 30 46 18 Z']); O(c, 50, 36, 8.5, CYAN, 4.5); O(c, 47.5, 33.5, 2.6, '#fff', 0); c.restore(); },
  skull(c) { S(c, 'M50 4 L76 56 L24 56 Z', RED, ['#b3122e', 'M50 0 L80 60 L56 60 Z']); S(c, 'M22 56 C22 50 78 50 78 56 C84 84 66 98 50 98 C34 98 16 84 22 56 Z', '#fff', ['#d9cdea', 'M60 50 L90 50 L90 100 L50 100 C62 90 64 70 60 50 Z', '#ffcfae', 'M30 54 L70 54 L66 68 L34 68 Z'], 5); L(c, 'M36 58 L44 65 M44 58 L36 65 M56 58 L64 65 M64 58 L56 65', INK, 4); },
  // ---- boss emblems
  gnomezilla(c) { S(c, 'M56 -2 C70 20 80 34 86 52 L14 52 C22 34 34 14 56 -2 Z', RED, ['#a80f2c', 'M56 -4 C64 24 64 40 58 56 L95 56 Z', hi, 'M46 10 C36 22 28 36 24 48 L31 48 C34 36 40 22 46 10 Z']); S(c, 'M10 56 C8 100 40 104 50 104 C60 104 92 100 90 56 Z', '#fff', ['#cfc2e6', 'M62 50 L95 50 L95 105 L48 105 C66 92 66 70 62 50 Z']); S(c, 'M14 50 L86 50 C88 66 76 74 50 74 C24 74 12 66 14 50 Z', '#7fd34a', ['#4a9a2c', 'M58 48 L90 48 L90 76 L54 76 Z']); O(c, 36, 60, 6, YEL, 3.4); O(c, 64, 60, 6, YEL, 3.4); O(c, 37.5, 61, 2, INK, 0); O(c, 62.5, 61, 2, INK, 0); L(c, 'M24 51 L45 60 M76 51 L55 60', INK, 5.5); O(c, 50, 70, 7.5, '#ff8f6a', 4); L(c, 'M36 84 C44 80 56 80 64 84 M40 84 L42 89 M50 82 L50 88 M60 84 L58 89', INK, 3.6); },
  benjamin(c) { S(c, 'M50 -6 L68 18 L32 18 Z', '#5f8f7a'); S(c, 'M12 16 L88 16 L88 98 L12 98 Z', '#e3b25a', ['#b57f2c', 'M68 10 L95 10 L95 100 L62 100 Z', '#fff0c4', 'M12 16 L88 16 L88 21 L12 21 Z']); O(c, 50, 57, 33, '#fffbe8', 5); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; c.lineWidth = i % 3 ? 2.5 : 4.5; c.strokeStyle = INK; c.beginPath(); c.moveTo(50 + Math.cos(a) * 29, 57 + Math.sin(a) * 29); c.lineTo(50 + Math.cos(a) * 24, 57 + Math.sin(a) * 24); c.stroke(); } O(c, 38, 54, 6, '#fff', 3.4); O(c, 62, 54, 6, '#fff', 3.4); O(c, 39.5, 55, 2.4, RED, 0); O(c, 60.5, 55, 2.4, RED, 0); L(c, 'M27 43 L46 51 M73 43 L54 51', INK, 6); L(c, 'M36 75 C40 66 60 66 64 75', INK, 5); L(c, 'M50 60 L50 66', INK, 4); },
  moon(c) { O(c, 50, 50, 45, '#f1edff', 5); c.save(); c.beginPath(); c.arc(50, 50, 43, 0, TAU); c.clip(); c.fillStyle = '#a99fd6'; c.beginPath(); c.arc(50, 50, 80, 0, TAU); c.arc(38, 42, 45, 0, TAU, true); c.fill('evenodd'); for (const [x, y, r] of [[20, 26, 9], [80, 70, 11], [66, 14, 7], [16, 66, 6]]) { c.fillStyle = '#b7addf'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#7d70b4'; c.beginPath(); c.arc(x, y, r, 2.6, 5.4); c.stroke(); } c.restore(); O(c, 35, 45, 9, YEL, 4); O(c, 65, 45, 9, YEL, 4); O(c, 37, 47, 3, INK, 0); O(c, 63, 47, 3, INK, 0); S(c, 'M20 28 L47 41 L47 47 L20 40 Z M80 28 L53 41 L53 47 L80 40 Z', '#7d70b4', null, 3.5); S(c, 'M24 66 C36 58 64 58 76 66 C74 86 26 86 24 66 Z', '#3a1152', ['#fff', 'M28 60 L34 72 L40 60 Z M42 58 L48 70 L54 58 Z M56 58 L62 70 L70 60 Z M34 88 L40 76 L46 88 Z M52 88 L58 76 L64 88 Z']); },
  sun(c) { c.save(); star(c, 50, 50, 52, 36, 14, 0.1); inked(c, '#ff6a1f', 5); c.restore(); O(c, 50, 50, 34, YEL, 4.5); c.save(); c.beginPath(); c.arc(50, 50, 32, 0, TAU); c.clip(); c.fillStyle = AMBER; c.beginPath(); c.arc(50, 50, 60, 0, TAU); c.arc(43, 42, 34, 0, TAU, true); c.fill('evenodd'); c.restore(); S(c, 'M18 38 L82 38 L80 48 C76 58 60 58 54 46 L46 46 C40 58 24 58 20 48 Z', INK, ['#5a3fd6', 'M24 40 L34 40 L28 54 L20 54 Z M58 40 L68 40 L62 54 L54 54 Z'], 4); L(c, 'M34 69 C44 76 58 74 68 63', INK, 5); L(c, 'M66 60 L72 64', INK, 4); },
  heatdeath(c) { const g = c.createRadialGradient(50, 50, 4, 50, 50, 48); g.addColorStop(0, '#05010c'); g.addColorStop(0.6, '#1b0a3d'); g.addColorStop(1, '#4a2bd1'); star(c, 50, 50, 52, 42, 17, 0.2, 0.14); inked(c, '#8fe9ff', 5); O(c, 50, 50, 39, g, 4); L(c, 'M18 34 C34 14 66 14 82 34 M22 72 C36 90 64 90 78 72', '#7a5cff', 3); L(c, 'M12 50 L24 46 L20 38 M88 52 L76 56 L80 66 M56 88 L52 78 L60 74', '#bff6ff', 3); S(c, 'M22 42 L46 52 C44 62 26 60 22 42 Z M78 42 L54 52 C56 62 74 60 78 42 Z', '#dffaff', ['#2ee6ff', 'M22 52 L80 52 L80 62 L22 62 Z'], 3); L(c, 'M32 74 L38 68 L44 74 L50 68 L56 74 L62 68 L68 74', '#dffaff', 3.5); },
};
/** icon sprite. size in virtual units */
export function icon(name, size) { return spr('ic|' + name + '|' + size, size, size, size * 0.12, (c) => { c.scale(size / 100, size / 100); (ICON[name] || ICON.skull)(c); }); }
export const ICON_NAMES = Object.keys(ICON);

// ---------------------------------------------------------------- NAN
const LENS = 'M186 190 C176 160 136 158 98 156 C84 152 74 142 66 130 C64 160 78 184 86 200 C94 232 116 244 140 242 C170 240 190 222 186 190 Z';
const mirror = (c, f) => { f(c, 0); c.save(); c.translate(400, 0); c.scale(-1, 1); f(c, 1); c.restore(); };
const SK = '#ffd0ad', SK2 = '#ee9d80', HAIR = '#fbf8ff', HAIR2 = '#c5b6e8';
function curler(c, x, y, rot, s = 1) { c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); rr(c, -44, -25, 88, 50, 16); inked(c, '#ff7ab8', 7); rr(c, -29, -29, 58, 58, 14); inked(c, HAIR, 7); c.save(); c.clip(); c.fillStyle = HAIR2; c.fillRect(-40, 8, 80, 30); c.strokeStyle = '#a996d6'; c.lineWidth = 3.5; c.beginPath(); for (const i of [-16, -2, 12]) { c.moveTo(i, -30); c.quadraticCurveTo(i + 9, 0, i, 30); } c.stroke(); c.restore(); c.fillStyle = 'rgba(255,255,255,.8)'; rr(c, -41, -17, 8, 14, 4); c.fill(); rr(c, 34, -17, 6, 14, 3); c.fill(); c.restore(); }
function steamPuff(c, x, y, k, m) { c.save(); c.translate(x, y); c.scale(m * k, k); S(c, 'M0 6 C-20 14 -34 2 -30 -12 C-52 -12 -60 -36 -44 -48 C-50 -70 -22 -84 -8 -68 C6 -86 34 -72 28 -52 C44 -44 38 -20 22 -20 C24 -4 14 4 0 6 Z', '#fff', ['#cbe9ff', 'M-60 -30 C-30 -4 10 -10 40 -40 L40 20 L-60 20 Z'], 7); c.restore(); }
/** 400x400 portrait. mood: calm | furious | content */
export function drawNan(c, mood) {
  const F = mood === 'furious', H = mood === 'content'; c.save(); c.lineJoin = c.lineCap = 'round';
  if (F) { steamPuff(c, 46, 214, 0.95, 1); steamPuff(c, 354, 214, 0.95, -1); }
  // dressing gown + neck + pearls
  S(c, 'M4 410 C8 344 70 308 132 300 L268 300 C330 308 392 344 396 410 Z', PINK, ['#c2136a', 'M250 290 C300 320 320 360 322 410 L400 410 L400 300 Z', (0, '#c2136a'), 'M4 410 C20 380 40 372 60 368 L52 410 Z', 'rgba(255,255,255,.28)', 'M40 352 C62 330 92 318 118 314 C94 328 70 344 56 366 Z'], 8);
  S(c, 'M156 258 L244 258 L254 322 C236 350 164 350 146 322 Z', SK2, null, 7);
  mirror(c, (q) => S(q, 'M146 296 C128 296 112 304 104 318 C116 356 146 392 172 410 L200 410 C200 384 160 344 146 296 Z', '#ff8ec4', ['#e0559c', 'M150 330 C160 360 180 390 200 402 L190 415 C160 400 140 366 130 330 Z', 'rgba(255,255,255,.55)', 'M116 312 L134 302 L136 310 L120 320 Z'], 7));
  for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI, x = 200 - Math.cos(a) * 62, y = 300 + Math.sin(a) * 42; O(c, x, y, 11, '#fffdf6', 5.5); O(c, x - 3, y - 3.5, 3, '#fff', 0); O(c, x + 3, y + 4, 3.4, '#d9cbe8', 0); }
  // hair mass
  S(c, 'M88 252 C52 256 34 226 46 200 C18 184 22 142 48 132 C40 92 78 62 112 72 C130 34 176 26 200 42 C224 26 270 34 288 72 C322 62 360 92 352 132 C378 142 382 184 354 200 C366 226 348 256 312 252 Z', HAIR, [HAIR2, 'M320 60 C300 120 330 190 300 260 L390 260 L390 60 Z', HAIR2, 'M20 214 C50 214 70 236 92 262 L20 262 Z']);
  // ears + earrings
  mirror(c, (q, m) => { S(q, 'M104 190 C82 176 66 196 74 218 C80 238 96 244 108 236 Z', m ? SK2 : SK, null, 7); L(q, 'M96 200 C86 200 84 212 92 222', '#c96f5c', 4); O(q, 84, 248, 12, '#fffdf6', 5.5); O(q, 80, 244, 3.5, '#fff', 0); });
  // face
  const face = 'M96 172 C92 112 140 84 200 84 C260 84 308 112 304 172 C306 214 312 244 296 270 C276 304 238 326 200 326 C162 326 124 304 104 270 C88 244 94 214 96 172 Z';
  S(c, face, SK, [SK2, 'M262 80 C284 140 276 190 288 230 C284 280 244 312 196 330 L330 330 L330 80 Z', 'rgba(226,130,110,.6)', 'M96 150 C104 126 130 108 200 106 C270 108 296 126 304 150 L310 80 L90 80 Z']);
  c.save(); c.clip(P(face)); dots(c, 214, 226, 90, 104, 'rgba(208,96,92,.5)', 11, 0, 0.6, 0.6); c.fillStyle = F ? 'rgba(255,40,40,.42)' : 'rgba(255,70,120,.36)'; c.beginPath(); c.ellipse(126, 256, 27, 17, 0.2, 0, TAU); c.ellipse(274, 256, 27, 17, -0.2, 0, TAU); c.fill(); c.restore();
  // wrinkles
  L(c, F ? 'M184 146 L190 166 M216 146 L210 166 M150 130 C170 138 184 138 192 132 M250 130 C230 138 216 138 208 132' : 'M158 124 C184 116 216 116 242 124 M170 136 C190 130 210 130 230 136', '#d17a63', 4.5);
  L(c, 'M144 252 C136 264 134 278 140 292 M256 252 C264 264 266 278 260 292', '#d17a63', 5);
  // eyes
  mirror(c, (q, m) => {
    const lens = P(LENS); q.save(); q.clip(lens); q.fillStyle = F ? '#fff3e8' : '#dff6ff'; q.fill(lens);
    if (F) { q.fillStyle = '#fff'; q.fillRect(60, 120, 140, 140); O(q, 142, 206, 21, '#ff4a1f', 6); O(q, 142, 206, 11, YEL, 0); O(q, 142, 206, 6, INK, 0); O(q, m ? 150 : 135, 198, 5, '#fff', 0); S(q, 'M50 110 L200 110 L200 212 L92 172 Z', SK2, null, 7); L(q, 'M92 236 C120 226 150 228 176 236', '#d17a63', 5); }
    else if (H) { q.fillStyle = SK; q.fillRect(50, 110, 160, 150); L(q, 'M104 212 C116 184 156 184 168 212', INK, 10); L(q, 'M102 210 L92 204 M170 210 L178 204', INK, 6); L(q, 'M112 226 C126 232 148 232 160 226', '#d17a63', 4.5); }
    else { q.fillStyle = SK; q.fillRect(50, 110, 160, 150); q.beginPath(); q.ellipse(138, 204, 33, 22, 0, 0, TAU); inked(q, '#fff', 6); q.save(); q.clip(); O(q, m ? 134 : 142, 204, 15, '#3f8fe0', 5); O(q, m ? 134 : 142, 204, 7, INK, 0); O(q, m ? 140 : 136, 197, 4.5, '#fff', 0); q.fillStyle = '#c69be0'; q.fillRect(90, 170, 100, 21); q.restore(); L(q, 'M104 200 C110 188 124 183 140 183 C156 183 166 190 172 200', INK, 7); L(q, 'M106 196 L94 188 M114 189 L106 180', INK, 5.5); L(q, 'M114 232 C128 238 148 238 160 232', '#d17a63', 4.5); }
    q.fillStyle = 'rgba(255,255,255,.62)'; q.fill(P(m ? 'M150 120 L168 120 L118 260 L100 260 Z' : 'M112 120 L134 120 L100 260 L78 260 Z')); if (!m) { q.fillStyle = 'rgba(255,255,255,.4)'; q.fill(P('M144 120 L152 120 L116 260 L108 260 Z')); } q.restore();
    L(q, LENS, INK, 25); L(q, LENS, F ? '#ff2d3f' : '#12c9c4', 12.5); L(q, 'M96 154 C122 157 158 158 176 172', 'rgba(255,255,255,.7)', 3.5); O(q, 80, 148, 5.5, YEL, 0); O(q, 94, 156, 3.4, '#fff', 0);
  });
  L(c, 'M184 196 C190 184 210 184 216 196', INK, 21); L(c, 'M184 196 C190 184 210 184 216 196', F ? '#ff2d3f' : '#12c9c4', 10);
  // nose
  S(c, 'M188 210 C182 232 166 238 172 252 C178 264 222 264 228 252 C234 238 218 232 212 210 Z', SK, [SK2, 'M208 206 C214 240 206 254 196 264 L240 264 L240 206 Z'], 0); L(c, 'M174 244 C166 254 178 264 188 258 C194 264 206 264 212 258 C222 264 234 254 226 244', INK, 6);
  // brows
  if (F) mirror(c, (q) => S(q, 'M62 112 C92 104 140 126 190 168 L184 186 C140 164 100 150 66 146 C58 136 56 120 62 112 Z', '#fff', [HAIR2, 'M60 134 C110 138 150 158 190 182 L180 190 L50 150 Z'], 8)); else mirror(c, (q) => S(q, H ? 'M92 132 C108 106 146 100 168 116 C146 114 118 118 100 138 Z' : 'M92 140 C108 116 146 112 172 128 C146 124 118 128 100 146 Z', '#fff', null, 6));
  // mouth
  if (F) { S(c, 'M136 288 C160 262 240 262 264 288 C268 306 256 318 244 314 C216 302 184 302 156 314 C144 318 132 306 136 288 Z', '#fff', ['#d5ecf2', 'M130 298 C170 286 230 286 270 298 L270 320 L130 320 Z', INK, (q) => { q.lineWidth = 4; q.strokeStyle = INK; q.beginPath(); for (let i = -4; i <= 4; i++) { q.moveTo(200 + i * 15, 262); q.lineTo(200 + i * 14, 320); } q.moveTo(130, 294); q.quadraticCurveTo(200, 276, 270, 294); q.stroke(); }], 13); L(c, 'M136 288 C160 262 240 262 264 288 C268 306 256 318 244 314 C216 302 184 302 156 314 C144 318 132 306 136 288 Z', '#ff2451', 5); }
  else if (H) { S(c, 'M146 278 C172 290 228 290 254 278 C250 306 228 318 200 318 C172 318 150 306 146 278 Z', '#8c1233', ['#fff', 'M140 272 L260 272 L252 292 C224 300 176 300 148 292 Z', '#ff7a8f', 'M168 312 C180 300 220 300 232 312 L230 330 L170 330 Z'], 8); L(c, 'M146 278 C172 290 228 290 254 278', '#ff2451', 6); L(c, 'M138 272 L150 280 M262 272 L250 280', INK, 7); }
  else { S(c, 'M164 286 C176 276 190 278 200 282 C210 278 224 276 236 286 C224 302 176 302 164 286 Z', '#ff2451', ['#b80f3c', 'M160 287 C180 292 220 292 240 287 L236 306 L164 306 Z'], 6); L(c, 'M154 284 C176 292 224 292 246 284', INK, 5); }
  // curlers over the forehead
  curler(c, 66, 122, -1.12, 0.86); curler(c, 334, 122, 1.12, 0.86); curler(c, 116, 74, -0.5, 1); curler(c, 284, 74, 0.5, 1); curler(c, 200, 52, 0, 1.12);
  if (F) { c.save(); c.translate(326, 74); c.rotate(0.2); c.scale(1.25, 1.25); const v = 'M-24 -8 C-8 -8 -8 -8 -8 -24 M8 -24 C8 -8 8 -8 24 -8 M24 8 C8 8 8 8 8 24 M-8 24 C-8 8 -8 8 -24 8'; L(c, v, INK, 17); L(c, v, '#ff2d2d', 8); c.restore(); }
  if (H) { c.save(); c.translate(306, 344); L(c, 'M-16 -44 C-26 -60 -6 -66 -16 -86 M12 -44 C2 -60 22 -66 12 -86', '#fff', 7); tube(c, 'M40 -14 C66 -18 64 22 32 20', CREAM, 9, 6); S(c, 'M-46 -34 L46 -34 C46 6 30 34 0 34 C-30 34 -46 6 -46 -34 Z', CREAM, ['#e3bfa0', 'M16 -40 L60 -40 L60 40 L-6 40 C20 20 20 -10 16 -40 Z', PINK, 'M-50 -16 L50 -16 L47 -4 L-47 -4 Z'], 7); O(c, 0, -34, 45, '#b5541c', 6, 9); S(c, 'M-66 8 C-52 -10 -28 -8 -26 6 C-14 8 -14 20 -26 22 C-24 36 -36 40 -44 36 L-70 46 L-90 28 Z', SK, null, 7); L(c, 'M-28 8 L-44 10 M-28 22 L-44 23', INK, 4.5); c.restore(); }
  c.restore();
}
export const nan = (mood, size, q = 1) => spr('nan|' + mood + '|' + size + '|' + q, size, size, size * 0.12, (c) => { c.scale(size / 400, size / 400); drawNan(c, mood); }, q);
/** moving glint across the lenses; call after blitting the portrait at (x,y) centre. k 0..1 */
export function nanGlint(c, x, y, size, k, rot = 0) { if (k <= 0 || k >= 1) return; const s = size / 400; c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.translate(-200, -200); const p = new Path2D(LENS), m = new DOMMatrix([-1, 0, 0, 1, 400, 0]); p.addPath(P(LENS), m); c.clip(p); const X = -60 + k * 480; c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.moveTo(X, 120); c.lineTo(X + 70, 120); c.lineTo(X + 10, 260); c.lineTo(X - 60, 260); c.fill(); c.beginPath(); c.moveTo(X + 88, 120); c.lineTo(X + 104, 120); c.lineTo(X + 44, 260); c.lineTo(X + 28, 260); c.fill(); c.restore(); c.save(); c.translate(x + (X * 0 + (-120 + k * 260)) * s, y - 40 * s); c.fillStyle = '#fff'; const z = Math.sin(k * Math.PI); star(c, 0, 0, 90 * s * z, 9 * s * z, 4, k); c.fill(); c.restore(); }
