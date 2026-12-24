// Renders sounds on demand (in a Worker when allowed, otherwise in small slices on the main thread) and caches them as AudioBuffers.
import { makeRng } from '../core/rng.js';
import { makeSynth } from './synth.js';
import { makeInstruments } from './instruments.js';
import { makeSfx } from './sfx.js';

/** job -> {ch, sr}. Jobs are plain arrays: ['n', inst, midis, secs, opt] | ['s', name, variant] | ['b', who, text, maxDur] | ['ir', secs, opt] */
function makeRenderer(makeRng, makeSynth, makeInstruments, makeSfx) {
  const S = makeSynth(makeRng), I = makeInstruments(S), X = makeSfx(S, I);
  const DARK = { sub: 1, tuba: 1, cbass: 1, timp: 1, horns: 1, ooh: 1, choir: 1, strings: 1, trem: 1, trombone: 1, chapel: 1, 'd:kickbig': 1, 'd:tomlo': 1 };
  return (j) => { let ch, sr = S.SR;
    if (j[0] === 'n') { ch = S.level(I.note(j[1], j[2], j[3], j[4])); if (DARK[j[1]]) { ch = S.half(ch); sr /= 2; } }
    else if (j[0] === 's') ch = S.level(X.sfx(j[1], j[2])); else if (j[0] === 'b') ch = S.level(X.babble(j[1], j[2], j[3])); else ch = S.impulse(j[1], j[2]);
    return { ch, sr }; };
}
const keyOf = (j) => (j[0] === 'n' ? `${j[1]}|${j[2]}|${j[3]}|${JSON.stringify(j[4] || {})}` : j.join(':'));

export class Bank {
  constructor({ worker = true } = {}) {
    this.cache = new Map(); this.wait = new Map(); this.queue = []; this.busy = 0; this.local = null; this.w = null;
    if (worker) try {
      const src = `const f=(${makeRenderer})(${makeRng},${makeSynth},${makeInstruments},${makeSfx});onmessage=(e)=>{const [id,j]=e.data;let r;try{r=f(j)}catch(x){r={ch:[],err:String(x)}}postMessage([id,r],r.ch.map(c=>c.buffer))}`;
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); this.w = new Worker(url);
      this.w.onmessage = (e) => { const [k, r] = e.data; this.busy--; this.inflight.delete(k); this.store(k, r); this.pump(); };
      this.w.onerror = (e) => { e.preventDefault?.(); this.w = null; this.busy = 0; for (const j of this.inflight.values()) this.queue.unshift(j); this.inflight.clear(); this.pump(); };   // CSP said no: do it here instead
    } catch { this.w = null; }
    this.inflight = new Map();
  }
  store(k, r) { if (r.err || !r.ch.length) { console.warn('[audio]', k, r.err); this.cache.set(k, null); } else { const b = new AudioBuffer({ length: r.ch[0].length, numberOfChannels: r.ch.length, sampleRate: r.sr }); r.ch.forEach((c, i) => b.copyToChannel(c, i)); this.cache.set(k, b); } const w = this.wait.get(k); if (w) { this.wait.delete(k); for (const f of w) f(this.cache.get(k)); } }
  get(k) { return this.cache.get(k); }
  /** promise for one buffer; front = jump the queue */
  want(job, front = false) { const k = keyOf(job); if (this.cache.has(k)) return Promise.resolve(this.cache.get(k)); return new Promise((ok) => { const w = this.wait.get(k); if (w) { w.push(ok); return; } this.wait.set(k, [ok]); this.queue[front ? 'unshift' : 'push'](job); this.pump(); }); }
  /** render right now, on this thread */
  now(job) { const k = keyOf(job); if (!this.cache.has(k)) this.store(k, this.run(job)); return this.cache.get(k); }
  run(job) { this.local ||= makeRenderer(makeRng, makeSynth, makeInstruments, makeSfx); return this.local(job); }
  pump() {
    if (this.w) { while (this.busy < 3 && this.queue.length) { const j = this.queue.shift(), k = keyOf(j); if (this.cache.has(k)) { this.store2(k); continue; } this.busy++; this.inflight.set(k, j); this.w.postMessage([k, j]); } return; }
    if (this.slice || !this.queue.length) return; this.slice = true;
    setTimeout(() => { const t = Date.now(); while (this.queue.length && Date.now() - t < 7) { const j = this.queue.shift(), k = keyOf(j); if (this.cache.has(k)) this.store2(k); else this.store(k, this.run(j)); } this.slice = false; this.pump(); }, 4);   // audio loading only: never affects a frame
  }
  store2(k) { const w = this.wait.get(k); if (w) { this.wait.delete(k); for (const f of w) f(this.cache.get(k)); } }
  /** forget every cached note not in keep (Set of keys); sound effects stay */
  prune(keep) { for (const k of this.cache.keys()) if (k.includes('|') && !keep.has(k)) this.cache.delete(k); }
  close() { this.w?.terminate(); this.w = null; this.queue.length = 0; }
}
