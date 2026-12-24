// Character turntable / contact sheets of the real game renderer. node tools/actors-sheet.mjs --set <name> [--out .shots/x] [--w --h]
// Each shot: {n name, sim, f frames to run, in input, cam:[eye xyz, look xyz, fov] relative to Nan, pre: js run before every frame, post: js before the last frame}
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = createRequire('/usr/local/lib/node_modules/')('playwright'); }
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
process.argv.push('--dev'); const { bundle } = await import('./build.mjs'); const { SETS } = await import('./actors-shots.mjs');
const w = +arg('w', 800), h = +arg('h', 600), set = arg('set', 'nan'), out = path.resolve(arg('out', '.shots/' + set)), cols = +arg('cols', 3); const only = arg('only', ''); fs.mkdirSync(path.dirname(out), { recursive: true });
let shots = SETS[set]; if (only) shots = shots.filter((s) => only.split(',').includes(s.n));
const tmp = out + '.html'; fs.writeFileSync(tmp, await bundle());
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: w, height: h } });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | '))); p.on('console', (m) => { const t = m.text(); if (!/GPU stall|GL Driver/.test(t)) console.log('[' + m.type() + ']', t.slice(0, 600)); });
await p.goto('file://' + tmp + '?cap=1'); await p.waitForSelector('body[data-ready]', { timeout: 20000 }).catch(() => console.log('NOT READY'));
const info = await p.evaluate(async ({ shots, w, h, cols }) => {
  const g = window.__game, rows = Math.ceil(shots.length / cols), c = document.createElement('canvas'); c.width = w * cols; c.height = h * rows; const x = c.getContext('2d'); const log = []; const camU = g.cam.update;
  for (let i = 0; i < shots.length; i++) { const s = shots[i]; await g.init({ w, h, ...(s.sim || {}) }); const pre = s.pre ? new Function('G', 'i', 'g', s.pre) : null; const n = s.f || 1;
    g.cam.update = (v) => { camU(v); if (s.cam) { const P = v.G.player, [ex, ey, ez, lx, ly, lz, fov] = s.cam; const r = s.rel ? P.face : 0, cs = Math.cos(r), sn = Math.sin(r); g.camera.position.set(P.x + ex * cs + ez * sn, ey, P.z - ex * sn + ez * cs); g.camera.up.set(0, 1, 0); g.camera.lookAt(P.x + lx * cs + lz * sn, ly, P.z - lx * sn + lz * cs); g.camera.fov = fov; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(); } };
    g.renderer.info.autoReset = false; for (let k = 0; k < n; k++) { g.renderer.info.reset(); if (pre) pre(g.app.G, k, g); g.frame(1 / 60, { render: k === n - 1, input: s.in ? { mx: 0, mz: 0, aim: null, dash: false, ult: false, pick: -1, skip: false, ...(typeof s.in === 'string' ? new Function('i', 'G', 'return ' + s.in)(k, g.app.G) : s.in) } : { mx: 0, mz: 0, aim: null, dash: false, ult: false, pick: -1, skip: false } }); }
    x.drawImage(document.getElementById('gl'), (i % cols) * w, Math.floor(i / cols) * h, w, h); x.font = 'bold 20px sans-serif'; x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 4; x.strokeText(s.n, (i % cols) * w + 10, Math.floor(i / cols) * h + 24); x.fillText(s.n, (i % cols) * w + 10, Math.floor(i / cols) * h + 24); log.push(`${s.n}: calls=${g.renderer.info.render.calls} tris=${g.renderer.info.render.triangles}`); }
  const bl = await new Promise((r) => c.toBlob(r, 'image/png')); const u = new Uint8Array(await bl.arrayBuffer()); let z = ''; for (let i = 0; i < u.length; i += 32768) z += String.fromCharCode(...u.subarray(i, i + 32768)); return [btoa(z), log];
}, { shots, w, h, cols });
fs.writeFileSync(out + '.png', Buffer.from(info[0], 'base64')); console.log(out + '.png'); console.log(info[1].join('\n')); await b.close(); fs.unlinkSync(tmp);
