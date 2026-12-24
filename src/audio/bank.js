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

// Priorities: 0 = needed now, 1 = rest of the current track, 2 = remaining sound effects, 3 = tracks that may come next. Asking again for a queued sound can only raise it.
export class Bank {
  constructor({ worker = true } = {}) {
    this.cache = new Map(); this.wait = new Map(); this.lanes = [new Map(), new Map(), new Map(), new Map()]; this.inflight = new Map(); this.local = null; this.ws = [];
    if (worker) try {
      const src = `const f=(${makeRenderer})(${makeRng},${makeSynth},${makeInstruments},${makeSfx});onmessage=(e)=>{const [id,j]=e.data;let r;try{r=f(j)}catch(x){r={ch:[],err:String(x)}}postMessage([id,r],r.ch.map(c=>c.buffer))}`;
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), n = Math.max(1, Math.min(3, (globalThis.navigator?.hardwareConcurrency || 2) - 2));
      for (let i = 0; i < n; i++) { const w = new Worker(url), x = { w, busy: 0 }; this.ws.push(x);
        w.onmessage = (e) => { const [k, r] = e.data; x.busy--; this.inflight.delete(k); this.store(k, r); this.pump(); };
        w.onerror = (e) => { e.preventDefault?.(); for (const y of this.ws) y.w.terminate(); this.ws = []; for (const [k, j] of this.inflight) this.lanes[0].set(k, j); this.inflight.clear(); this.pump(); }; }   // CSP said no: do it here instead
    } catch { this.ws = []; }
  }
  get size() { return this.lanes.reduce((a, l) => a + l.size, 0); }
  store(k, r) { if (r.err || !r.ch.length) { console.warn('[audio]', k, r.err); this.cache.set(k, null); } else { const b = new AudioBuffer({ length: r.ch[0].length, numberOfChannels: r.ch.length, sampleRate: r.sr }); r.ch.forEach((c, i) => b.copyToChannel(c, i)); this.cache.set(k, b); } this.tell(k); }
  tell(k) { const w = this.wait.get(k); if (w) { this.wait.delete(k); for (const f of w) f(this.cache.get(k)); } }
  get(k) { return this.cache.get(k); }
  /** promise for one buffer */
  want(job, prio = 2) {
    const k = keyOf(job); if (this.cache.has(k)) return Promise.resolve(this.cache.get(k));
    if (!this.inflight.has(k)) { const at = this.lanes.findIndex((l) => l.has(k)); if (at < 0 || at > prio) { if (at > 0) this.lanes[at].delete(k); this.lanes[prio].set(k, job); } }
    return new Promise((ok) => { const w = this.wait.get(k); if (w) w.push(ok); else this.wait.set(k, [ok]); this.pump(); });
  }
  /** render right now, on this thread */
  now(job) { const k = keyOf(job); if (!this.cache.has(k)) this.store(k, this.run(job)); return this.cache.get(k); }
  run(job) { this.local ||= makeRenderer(makeRng, makeSynth, makeInstruments, makeSfx); return this.local(job); }
  next() { for (const l of this.lanes) for (const [k, j] of l) { l.delete(k); if (this.cache.has(k)) { this.tell(k); continue; } return [k, j]; } return null; }
  pump() {
    if (this.ws.length) { for (;;) { const x = this.ws.reduce((a, b) => (b.busy < a.busy ? b : a)); if (x.busy >= 2) return; const n = this.next(); if (!n) return; x.busy++; this.inflight.set(...n); x.w.postMessage(n); } }
    if (this.slice || !this.size) return; this.slice = true;
    setTimeout(() => { const t = Date.now(); let n; while (Date.now() - t < 7 && (n = this.next())) this.store(n[0], this.run(n[1])); this.slice = false; this.pump(); }, 4);   // audio loading only: never affects a frame
  }
  /** forget every note not in keep (Set of keys), cached or still queued; sound effects stay */
  prune(keep) { const old = (k) => k.includes('|') && !keep.has(k); for (const k of this.cache.keys()) if (old(k)) this.cache.delete(k); for (const l of this.lanes) for (const k of l.keys()) if (old(k)) { l.delete(k); this.wait.delete(k); } }
  close() { for (const x of this.ws) x.w.terminate(); this.ws = []; for (const l of this.lanes) l.clear(); }
}
