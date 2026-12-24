// Headless screenshots of the REAL game at chosen moments. Deterministic. Usage:
//   node tools/shot.mjs --sim '{"stage":1,"startAt":"playing","seed":3}' --at 60,180,400 --out .shots/city [--w 1280 --h 720] [--eval 'js run before each shot'] [--noui] [--crop x,y,w,h]
// --at = frame numbers (60/s) with the bot playing. Prints page errors + timing + G summary.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = createRequire('/usr/local/lib/node_modules/')('playwright'); }
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
process.argv.push('--dev'); const { bundle } = await import('./build.mjs');
const w = +arg('w', 1280), h = +arg('h', 720), at = arg('at', '60').split(',').map(Number), sim = JSON.parse(arg('sim', '{}')), out = path.resolve(arg('out', '.shots/shot')), ev = arg('eval', ''); fs.mkdirSync(path.dirname(out), { recursive: true });
const tmp = out + '.html'; fs.writeFileSync(tmp, await bundle());
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: w, height: h } });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | '))); p.on('console', (m) => { const t = m.text(); if (!/GPU stall|GL Driver/.test(t)) console.log('[' + m.type() + ']', t); });
await p.goto('file://' + tmp + '?cap=1'); await p.waitForSelector('body[data-ready]', { timeout: 20000 }).catch(() => console.log('NOT READY'));
await p.evaluate((o) => window.__game.init(o), { w, h, ...sim }); let f = 0;
for (const a of at) { const t0 = Date.now(); if (ev) await p.evaluate(ev); await p.evaluate((n) => window.__game.run(n), Math.max(1, a - f)); f = a; const ms = Date.now() - t0;
  const d = await p.evaluate(async (noui) => { const g = window.__game; if (noui) document.getElementById('hud').getContext('2d').clearRect(0, 0, 9999, 9999); const bl = await g.grab('image/png'); const u = new Uint8Array(await bl.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); const G = g.app.G; return [btoa(s), `mode=${G.mode} stage=${G.stage} hp=${G.player.hp | 0} lvl=${G.player.level} alive=${G.enemiesAlive} kills=${G.stats.kills} boss=${G.boss ? G.boss.id + ':' + G.boss.state + ':' + (G.boss.hp | 0) : '-'} calls=${g.renderer.info.render.calls} tris=${g.renderer.info.render.triangles}`]; }, process.argv.includes('--noui'));
  const fn = `${out}-${a}.png`; fs.writeFileSync(fn, Buffer.from(d[0], 'base64')); console.log(fn, ms + 'ms', d[1]); }
await b.close(); fs.unlinkSync(tmp);
