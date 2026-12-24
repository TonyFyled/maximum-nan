// Renders a soundtrack WAV (48 kHz stereo) from a JSON timeline with the game's own audio engine, in headless Chromium's OfflineAudioContext.
//
//   node tools/audio-render.mjs timeline.json out.wav [--lufs -13 | --raw] [--voices assets/voice] [--music 0.7 --sfx 0.8 --voice 1]
//
// TIMELINE FORMAT (all times in seconds from the start of the video)
// { "duration": 95.0,                         // length of the WAV
//   "frames": [                               // state, sorted by t; as sparse as you like (each one holds until the next). Per video frame is ideal
//     { "t": 0, "mode": "playing",            // title|intro|playing|levelup|bossIntro|bossDie|scaleUp|dead|victory
//       "modeT": 0,                           // seconds since the mode began (optional)
//       "stage": 0,                           // 0-4
//       "timeScale": 1, "paused": false,      // held slow-mo / level-up / pause drag the band down to half speed behind a low-pass
//       "intensity": 0.5,                     // 0..1, how much of the arrangement plays
//       "maxNan": 0,                          // > 0 adds the hands-in-the-air layer
//       "bossId": null, "bossPhase": 0,       // boss id switches to the boss track, each phase lifts the key
//       "hp": 1, "loops": ["tea"],            // sustained sounds: tea|flare|shades|quasar|pull
//       "shot": "cold",                       // OPTIONAL. When the track differs across a shot boundary, a 1 s whoosh is laid before the cut and a crash + sub hit on it
//       "music": "stage2:C" } ],              // OPTIONAL override (montages): "id", "id:section", "none" (silence) or "auto"/absent (follow the game state).
//                                             //   While the value stays the same the song carries on across shots; a new value puts its first downbeat on exactly that frame.
//   ids and sections (first = where it starts): title A B A2 B2 | intro A | stage0 A B A2 C A3 | stage1 V Ch Br Ch2 | stage2 A B C A2 | stage3 A B C A2 | stage4 A B C C2
//       boss0 boss1 boss2 boss3 H H2 T | boss4 H H2 T N (N = Nan's theme returns in the major) | victory A B A2 | dead P A. Biggest: stage0:A3 stage1:Ch2 stage2:A2 stage3:A2 stage4:C2 boss4:N
//   "events": [                               // the game's events verbatim (src/core/state.js) + t, and optionally pan (-1..1) and dist (world units from Nan)
//     { "t": 1.25, "type": "kill", "etype": "gnome", "pan": -0.3, "dist": 9 },
//     { "t": 2.00, "type": "say", "id": "ult0", "who": "nan", "text": "TEA TIME!", "dur": 2 },
//     { "t": 3.00, "type": "sfx", "name": "land", "vol": 0, "rate": 1 } ] }   // trailer-only: any sound in src/audio/engine.js SFX by name (swell = 3 s riser, land, sting, x_boss, u_pour ...)
//
// src/audio/index.js exports summarize(view) -> {frame, events}: push frame to frames and ...events to events once per captured frame (t = view.t; subtract your start time).
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/usr/local/lib/node_modules/')('playwright'); }

const PAGE = `
import { Engine } from ${JSON.stringify(path.join(root, 'src/audio/engine.js'))}; import { Bank } from ${JSON.stringify(path.join(root, 'src/audio/bank.js'))};
let bank = null;
window.renderTimeline = async (tl, voices, volumes) => {
  const SR = 48000, dur = tl.duration, ctx = new OfflineAudioContext(2, Math.ceil(dur * SR), SR), e = new Engine(ctx, { volumes, voices, lookahead: 0.05, offline: true, maxSfx: 64, bank: (bank ||= new Bank()) }); if (tl.solo) e.solo = new RegExp(tl.solo);
  const frames = [...tl.frames].sort((a, b) => a.t - b.t), events = [...(tl.events || [])].sort((a, b) => a.t - b.t); if (!frames.length) frames.push({ t: 0, mode: 'title', stage: 0 });
  const ids = new Set(); let pm, ps, pid; const hit = (t) => events.some((v) => v.type === 'sfx' && v.name !== 'whoosh' && Math.abs(v.t - t) < 0.08); for (const f of frames) { if (f.mode !== pm) { if (f.mode === 'scaleUp') e.upFrom = f.stage; pm = f.mode; } const id = e.trackFor(f); if (id) ids.add(id);
    if (f.shot !== undefined && ps !== undefined && f.shot !== ps && id !== pid && pid && id) { events.push({ t: Math.max(0, f.t - 1), type: 'sfx', name: 'whoosh' }); if (!hit(f.t)) events.push({ t: f.t, type: 'sfx', name: 'cut' }); } ps = f.shot; pid = id; } events.sort((a, b) => a.t - b.t); e.upFrom = undefined;
  const t0 = performance.now(); await e.init({ tracks: [...ids], sfx: 'all' }); await Promise.all([...ids].map((i) => e.load(i))); const loadMs = performance.now() - t0;
  // schedule in small slices, exactly like live play, so the graph stays small
  let fi = 0, ei = 0, held = frames[0], next = 0; const CH = 0.1, STEP = 1 / 60;
  const slice = (to) => { while (next < to && next < dur) { while (fi < frames.length && frames[fi].t <= next + 1e-6) held = frames[fi++]; while (ei < events.length && events[ei].t < next + STEP - 1e-6) { const v = events[ei++]; e.event(v, Math.max(v.t, ctx.currentTime), { pan: v.pan || 0, dist: v.dist || 0, stage: held.stage }); } e.music(held.modeT == null ? held : { ...held, modeT: held.modeT + next - held.t }, Math.max(next, ctx.currentTime)); next += STEP; } };
  slice(CH * 2); for (let t = CH; t < dur - 0.01; t += CH) ctx.suspend(t).then(() => { slice(t + CH * 2); ctx.resume(); });
  const t1 = performance.now(), b = await ctx.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1); let peak = 0, bad = 0; const o = new Int16Array(L.length * 2); let seed = 1; const dither = () => { seed = (Math.imul(seed, 1103515245) + 12345) | 0; return (seed >>> 16) / 65536; };
  for (let i = 0; i < L.length; i++) { for (let c = 0; c < 2; c++) { let x = (c ? R : L)[i] * Math.min(1, (L.length - i) / 14400); if (!Number.isFinite(x)) { bad++; x = 0; } peak = Math.max(peak, Math.abs(x)); o[i * 2 + c] = Math.max(-32768, Math.min(32767, Math.round(x * 32767 + dither() - dither()))); } }
  window.__pcm = new Uint8Array(o.buffer); return { bytes: window.__pcm.length, peak, bad, loadMs: Math.round(loadMs), renderMs: Math.round(performance.now() - t1), stats: e.stats, tracks: [...ids], gates: undefined };
};
window.chunk = (a, n) => { const u = window.__pcm.subarray(a, a + n); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };`;

export const loudness = (file) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, t = r.slice(r.lastIndexOf('Summary:')); const g = (re) => +(re.exec(t)?.[1] ?? NaN); return { I: g(/I:\s+(-?[\d.]+) LUFS/), LRA: g(/LRA:\s+(-?[\d.]+) LU/), TP: g(/Peak:\s+(-?[\d.]+) dBFS/) }; };
/** renders one or many timelines with a single browser: jobs = [{timeline, out, volumes, lufs}] */
export async function renderAll(jobs, { voices = {}, log = true } = {}) {
  const js = (await build({ stdin: { contents: PAGE, resolveDir: root, loader: 'js' }, bundle: true, format: 'esm', target: 'es2022', write: false, minify: true, logLevel: 'error' })).outputFiles[0].text;
  const b = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--js-flags=--max-old-space-size=6000'] }), res = []; try {
    const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message)); p.on('console', (m) => { if (m.type() !== 'log') console.log('[' + m.type() + ']', m.text()); }); await p.setContent('<title>x</title>'); await p.addScriptTag({ content: js, type: 'module' }); await p.waitForFunction('window.renderTimeline'); p.setDefaultTimeout(0);
    for (const j of jobs) {
      const r = await p.evaluate(([tl, v, vol]) => window.renderTimeline(tl, v, vol), [j.timeline, voices, j.volumes || {}]); const parts = []; for (let a = 0; a < r.bytes; a += 3 << 20) parts.push(Buffer.from(await p.evaluate(([x, n]) => window.chunk(x, n), [a, 3 << 20]), 'base64')); const pcm = Buffer.concat(parts);
      const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(192000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); fs.mkdirSync(path.dirname(path.resolve(j.out)), { recursive: true }); fs.writeFileSync(j.out, Buffer.concat([h, pcm]));
      r.loud = loudness(j.out); if (j.lufs != null && Number.isFinite(r.loud.I)) { const g = Math.min(12, j.lufs - r.loud.I), tmp = j.out + '.tmp.wav'; const f = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', j.out, '-af', `volume=${g.toFixed(2)}dB,alimiter=limit=0.84:level=false:attack=4:release=70`, '-ar', '48000', '-c:a', 'pcm_s16le', tmp], { encoding: 'utf8' }); if (f.status === 0) { fs.renameSync(tmp, j.out); r.mastered = { gain: +g.toFixed(2), ...loudness(j.out) }; } else console.log(f.stderr); }
      if (log) console.log(j.out, JSON.stringify(r)); res.push(r); } } finally { await b.close(); } return res;
}
export function readVoices(dir) { const v = {}; if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (f.endsWith('.mp3')) v[f.slice(0, -4)] = fs.readFileSync(path.join(dir, f)).toString('base64'); return v; }

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; }; const [tlf, out] = process.argv.slice(2); if (!tlf || !out || tlf.startsWith('--')) { console.log('usage: node tools/audio-render.mjs timeline.json out.wav [--lufs -13 | --raw] [--voices dir]'); process.exit(1); }
  const volumes = { music: +arg('music', 0.7), sfx: +arg('sfx', 0.8), voice: +arg('voice', 1) }; await renderAll([{ timeline: JSON.parse(fs.readFileSync(tlf, 'utf8')), out, volumes, lufs: process.argv.includes('--raw') ? null : +arg('lufs', -13) }], { voices: readVoices(path.resolve(arg('voices', path.join(root, 'assets/voice')))) });
}
