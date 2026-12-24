// The band, the foley desk and the mixing console. Works on ANY BaseAudioContext: index.js drives it live, tools/audio-render.mjs drives it offline.
//   const e = new Engine(ctx, {volumes: {music, sfx, voice}, voices: {id: base64 mp3}}); await e.init();
//   e.music(frame, when)          once per frame: chooses the track, schedules notes up to when + lookahead, runs loops/filters/slow-mo
//   e.event(gameEvent, when, {pan, dist, stage})
// frame = {mode, modeT, stage, timeScale, paused, intensity 0..1, maxNan, bossId, bossPhase, hp 0..1, loops: ['tea'], music?: track id override}
import { makeRng } from '../core/rng.js';
import { LINES } from '../core/lines.js';
import { compile, TRACKS } from './score.js';
import { Bank } from './bank.js';
const FXN = ['d:crash', 'd:revcym', 'd:riser', 'd:impact'];   // transition sounds every track uses

const db = (x) => Math.pow(10, x / 20), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const BOSS_N = { gnomezilla: 0, benjamin: 1, moon: 2, sun: 3, heatdeath: 4 };
const PENTA = [0, 2, 4, 7, 9];

// name: [volume dB, min gap s, max at once, random pitch, reverb 0-2, bus ('c' = crunch compressor)]
const SFX = {
  needles: [-21, 0.05, 4, 0.05, 0, 'c'], cats: [-15, 0.13, 4, 0.08, 1], dentures: [-17, 0.09, 4, 0.06, 0, 'c'], doily: [-19, 0.1, 4, 0.05, 1], handbag: [-19, 0.12, 3, 0.08, 0, 'c'], teapot: [-15, 0.3, 2, 0.04, 1], yarn: [-14, 0.09, 4, 0.08, 1], bingo: [-13, 0.4, 2, 0, 1], strike: [-9, 0.07, 6, 0.05, 1], slam: [-7, 0.07, 5, 0.06, 1], bounce: [-17, 0.06, 4, 0.12, 0, 'c'],
  hit: [-19, 0.032, 8, 0.12, 0, 'c'], bag: [-14, 0.05, 5, 0.1, 0, 'c'], saw: [-20, 0.045, 5, 0.1, 0, 'c'], crit: [-14, 0.05, 6, 0.06, 0, 'c'], bosshit: [-16, 0.045, 6, 0.1, 0, 'c'], crunch: [-10, 0.11, 4, 0.12, 0, 'c'],
  k_ceramic: [-14, 0.036, 7, 0.14, 0, 'c'], k_pigeon: [-14, 0.045, 6, 0.14, 0, 'c'], k_rubber: [-13, 0.05, 4, 0.1, 0, 'c'], k_bin: [-11, 0.05, 4, 0.08, 1, 'c'], k_metal: [-14, 0.036, 7, 0.14, 0, 'c'], k_bigmetal: [-9, 0.06, 4, 0.08, 1, 'c'], k_squelch: [-13, 0.036, 7, 0.16, 0, 'c'], k_ufo: [-11, 0.05, 4, 0.08, 1, 'c'], k_beep: [-12, 0.05, 4, 0.08, 1, 'c'], k_rock: [-10, 0.05, 5, 0.12, 1, 'c'], k_fizz: [-14, 0.036, 7, 0.14, 0, 'c'], k_ice: [-13, 0.05, 5, 0.1, 1, 'c'], k_ghost: [-14, 0.04, 6, 0.14, 1, 'c'], k_cosmic: [-10, 0.06, 4, 0.08, 1, 'c'], k_implode: [-8, 0.1, 3, 0.08, 1, 'c'],
  x_cat: [-11, 0.05, 6, 0.1, 1], x_shell: [-11, 0.06, 5, 0.1, 1], x_elite: [-7, 0.08, 4, 0.08, 1], x_boss: [-6, 0.1, 4, 0.08, 1], x_ult: [-10, 0.07, 5, 0.12, 1],
  dash: [-11, 0.15, 2, 0.03, 1], dashhit: [-12, 0.045, 5, 0.1, 0, 'c'], hurt: [-8, 0.15, 2, 0.04, 0], heal: [-11, 0.2, 2, 0.02, 0], xp: [-20, 0.028, 6, 0, 0], xpbig: [-15, 0.05, 4, 0, 1], magnet: [-9, 0.3, 1, 0, 1],
  ui_move: [-19, 0.03, 3, 0, 0], ui_select: [-14, 0.05, 3, 0, 1], ui_back: [-15, 0.05, 3, 0, 0], ui_deny: [-13, 0.1, 2, 0, 0], levelup: [-6, 0.3, 1, 0, 1], card: [-8, 0.1, 2, 0, 1], overkill: [-4, 0.3, 1, 0, 1], rank: [-8, 0.2, 2, 0, 1], rankdown: [-17, 0.4, 1, 0, 0], maxnan: [-3, 1, 1, 0, 1], maxoff: [-11, 1, 1, 0, 1],
  u_whistle: [-7, 1, 1, 0, 1], u_organ: [-5, 1, 1, 0, 2], u_pour: [-4, 1, 1, 0, 0], u_splash: [-4, 1, 1, 0, 1], sting: [-3, 0.5, 1, 0, 2], bossstart: [-4, 0.5, 1, 0, 1], bossphase: [-4, 0.5, 1, 0, 1], bossdie: [-2, 1, 1, 0, 1], bossdiechoir: [-4, 1, 1, 0, 2],
  a_stomp: [-8, 0.2, 2, 0, 0], a_rod: [-10, 0.2, 2, 0, 0], a_gnomes: [-10, 0.2, 2, 0, 0], a_hands: [-9, 0.2, 2, 0, 0], a_bong: [-1, 0.4, 2, 0, 2], a_charge: [-9, 0.2, 2, 0, 0], a_bite: [-8, 0.2, 2, 0, 1], a_tides: [-9, 0.2, 2, 0, 0], a_craters: [-11, 0.2, 2, 0, 1], a_flare: [-8, 0.2, 2, 0, 0], a_spots: [-10, 0.2, 2, 0, 1], a_shades: [-7, 0.2, 2, 0, 1], a_freeze: [-9, 0.2, 2, 0, 2], a_entropy: [-11, 0.2, 2, 0, 1], a_collapse: [-7, 0.2, 2, 0, 1], eshoot: [-20, 0.09, 4, 0.1, 0, 'c'],
  whoosh: [-9, 0.3, 2, 0, 1], cut: [-5, 0.3, 2, 0, 1], swell: [-3, 1, 1, 0, 1], land: [-2, 0.5, 1, 0, 1], scratch: [-7, 0.5, 1, 0, 0], ominous: [-9, 1, 1, 0, 1], who: [-5, 0.1, 3, 0, 2], overflow: [-7, 0.5, 1, 0, 0], dead: [-6, 1, 1, 0, 1], victory: [-4, 1, 1, 0, 1], sip: [-11, 0.5, 1, 0, 0], slurp: [-10, 0.5, 1, 0, 0],
  l_tea: [-14, 0, 1, 0, 0], l_fire: [-14, 0, 1, 0, 0], l_pull: [-13, 0, 1, 0, 0], l_heart: [-14, 0, 1, 0, 0],
};
const VARIANTS = { needles: 4, cats: 5, dentures: 3, doily: 3, handbag: 2, yarn: 3, strike: 2, slam: 2, bounce: 3, hit: 5, bag: 3, saw: 3, crit: 3, bosshit: 4, k_ceramic: 4, k_pigeon: 4, k_rubber: 3, k_bin: 2, k_metal: 4, k_bigmetal: 2, k_squelch: 4, k_ufo: 2, k_beep: 2, k_rock: 3, k_fizz: 4, k_ice: 2, k_ghost: 4, k_cosmic: 2, crunch: 3, x_cat: 2, x_shell: 2, x_elite: 2, x_boss: 2, x_ult: 2, dash: 3, dashhit: 3, hurt: 2, ui_move: 3, rank: 3, who: 3, eshoot: 4 };
const KILL = { gnome: 'k_ceramic', pigeon: 'k_pigeon', flamingo: 'k_rubber', bin: 'k_bin', taxi: 'k_metal', heli: 'k_metal', tank: 'k_bigmetal', bus: 'k_bigmetal', alien: 'k_squelch', ufo: 'k_ufo', satellite: 'k_beep', asteroid: 'k_rock', imp: 'k_fizz', comet: 'k_ice', planetoid: 'k_rock', sunspot: 'k_fizz', wisp: 'k_ghost', galaxy: 'k_cosmic', blackhole: 'k_implode', quasar: 'k_cosmic' };
const SHOOT = { needles: 'needles', cats: 'cats', dentures: 'dentures', doily: 'doily', handbag: 'handbag', teapot: 'teapot' };
const HIT = { handbag: 'bag', doily: 'saw' };
const BOSS_IN = { gnomezilla: ['a_stomp', 0.5], benjamin: ['a_bong', 0.35], moon: ['a_tides', 0.5], sun: ['a_flare', 0.4], heatdeath: ['a_freeze', 0.4] };
const LOOPS = { tea: 'l_tea', flare: 'l_fire', shades: 'l_fire', quasar: 'l_fire', pull: 'l_pull', heart: 'l_heart' };
const EARLY = ['needles', 'hit', 'ui_move', 'ui_select', 'k_ceramic', 'k_pigeon', 'xp', 'crit', 'dash', 'slurp', 'scratch', 'who', 'land', 'ominous', 'cats', 'crunch', 'hurt', 'levelup', 'card', 'k_rubber', 'k_bin'];

export class Engine {
  constructor(ctx, { volumes = {}, voices = {}, lookahead = 0.13, worker = true, bank = null, maxSfx = 30, offline = false } = {}) {
    this.ctx = ctx; this.offline = offline; this.vol = { music: 0.7, sfx: 0.8, voice: 1, ...volumes }; this.voices = voices; this.look = lookahead; this.maxSfx = maxSfx; this.bank = bank || new Bank({ worker }); this.r = makeRng(4242);
    this.tracks = {}; this.cur = null; this.old = []; this.want = undefined; this.pending = null; this.maxOn = false; this.level = 0; this.slow = 1; this.slowSince = -9; this.key = 0;
    this.gates = {}; this.killT = []; this.xpN = 0; this.xpT = -9; this.loops = {}; this.live = []; this.voiceBuf = {}; this.duckEnd = -1; this.duckTo = 1; this.lastT = 0; this.stats = { peakNodes: 0, notes: 0, sfx: 0, dropped: 0, missing: 0 };
    this.graph();
  }

  // ---------- console
  graph() {
    const c = this.ctx, G = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g; }, F = (type, f, q = 0.7) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const comp = (t, r, a, rel, k) => { const d = c.createDynamicsCompressor(); d.threshold.value = t; d.ratio.value = r; d.attack.value = a; d.release.value = rel; d.knee.value = k; return d; };
    // master: glue -> limiter -> soft clip with a hard ceiling (-1.1 dBFS: a WaveShaper can never output more than its curve's last point)
    this.mix = G(1); const glue = comp(-15, 2.2, 0.012, 0.18, 10), trim = G(db(-3.4)), lim = comp(-5, 20, 0.002, 0.09, 2), out = G(db(-2.3)), clip = c.createWaveShaper(), n = 4097, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = ((i / (n - 1)) * 2 - 1) * 2.5, a = Math.abs(x), k = 0.66, m = 0.88; curve[i] = Math.sign(x) * (a < k ? a : k + (m - k) * Math.tanh((a - k) / (m - k))); } clip.curve = curve; const pre = G(1 / 2.5);
    this.master = G(1); const hp = F('highpass', 34); this.mix.connect(hp); hp.connect(glue); glue.connect(trim); trim.connect(lim); lim.connect(out); out.connect(this.master); this.master.connect(pre); pre.connect(clip); clip.connect(c.destination); this.out = clip;
    // music: tracks -> (pump) -> low-pass -> duck -> volume
    this.musIn = G(1); this.pump = G(1); this.pump.connect(this.musIn); this.musLP = F('lowpass', 20000, 0.6); this.musDuck = G(1); this.musVol = G(1); this.musIn.connect(this.musLP); this.musLP.connect(this.musDuck); this.musDuck.connect(this.musVol); this.musVol.connect(this.mix);
    // reverbs: hall for everything, one shared convolver
    this.hall = c.createConvolver(); this.hall.normalize = false; const hall = G(0.9); this.hall.connect(hall); hall.connect(this.mix); this.mSend = G(1); this.mDuckS = G(1); this.mSend.connect(this.mDuckS); this.mDuckS.connect(this.hall); this.sSend = G(1); this.sSend.connect(this.hall); this.vSend = G(1); this.vSend.connect(this.hall); this.revLevels = [0.05, 0.1, 0.18, 0.3, 0.45].map((v) => { const g = G(v); g.connect(this.mSend); return [v, g]; });
    // sfx: crunch bus gets its own fast compressor so 300 kills/s becomes texture instead of clipping
    this.sfxVol = G(1); this.sfxDuck = G(1); this.sfxVox = G(1); this.sfxDuck.connect(this.sfxVox); this.sfxVox.connect(this.sfxVol); this.sfxVol.connect(this.mix); this.crunch = G(1.5); const cc = comp(-22, 5, 0.003, 0.08, 8), ct = G(db(-6.5)); this.crunch.connect(cc); cc.connect(ct); ct.connect(this.sfxDuck);
    const pans = (dst) => [-0.8, -0.4, 0, 0.4, 0.8].map((p) => { let s; if (c.createStereoPanner) { s = c.createStereoPanner(); s.pan.value = p; } else s = G(1); s.connect(dst); return s; }); this.pansC = pans(this.crunch); this.pansM = pans(this.sfxDuck); this.sRev = [0.16, 0.4].map((v) => { const g = G(v); g.connect(this.sSend); return g; });
    // voices
    this.voxVol = G(1); const vh = F('highpass', 110), vp = F('peaking', 3000, 0.9), vc = comp(-20, 3.5, 0.004, 0.14, 6), vt = G(db(-5.5)); vp.gain.value = 2.5; this.voxIn = G(1); this.voxIn.connect(vh); vh.connect(vp); vp.connect(vc); vc.connect(vt); vt.connect(this.voxVol); this.voxVol.connect(this.mix); this.voxRev = G(0); vt.connect(this.voxRev); this.voxRev.connect(this.vSend);
    // tape-speed control: one constant source drives the detune of every music voice
    this.canBend = false; if (c.createConstantSource) { this.bend = c.createConstantSource(); this.bend.offset.value = 0; this.bend.start(); this.canBend = 'detune' in c.createBufferSource(); }
    this.setVolumes(this.vol, true);
  }
  setVolumes(v = {}, now = false) { Object.assign(this.vol, { music: v.music ?? this.vol.music, sfx: v.sfx ?? this.vol.sfx, voice: v.voice ?? this.vol.voice }); const t = this.ctx.currentTime, set = (p, x) => (now ? (p.value = x) : p.setTargetAtTime(x, t, 0.03)); const m = (this.vol.music / 0.7) ** 1.5, s = (this.vol.sfx / 0.8) ** 1.5, o = this.vol.voice ** 1.5; set(this.musVol.gain, m); set(this.mSend.gain, m); set(this.sfxVol.gain, s); set(this.sSend.gain, s); set(this.voxVol.gain, o); set(this.vSend.gain, o); }

  // ---------- loading
  /** sfx: 'all' waits for everything; otherwise resolves once the essentials are in. tracks: ids to have ready */
  async init({ tracks = ['title', 'stage0'], sfx = 'early' } = {}) {
    this.bank.want(['ir', 2.1, { bright: 7000, dark: 1300 }], 0).then((b) => { this.hall.buffer = b; });
    const load = (names, prio) => names.flatMap((n) => Array.from({ length: VARIANTS[n] || 1 }, (_, v) => this.bank.want(['s', n, v], prio))), rest = Object.keys(SFX).filter((n) => !EARLY.includes(n));
    const a = load(EARLY, 0), t = tracks.slice(0, 1).map((id) => this.load(id, 1)), b = load(rest, 2), t2 = tracks.slice(1).map((id) => this.load(id)), v = this.loadVoices(); await Promise.all(sfx === 'all' ? [...a, ...t, ...b, ...t2, v] : [...a, ...t]);
  }
  async loadVoices() { for (const [id, b64] of Object.entries(this.voices)) try { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const b = await this.ctx.decodeAudioData(u.buffer); this.voiceBuf[id] = { b, g: this.voiceGain(b) }; } catch (e) { console.warn('[audio] voice', id, e.message); } }
  voiceGain(b) { const d = b.getChannelData(0), n = Math.floor(b.sampleRate * 0.05); const e = []; for (let i = 0; i + n < d.length; i += n) { let s = 0; for (let j = 0; j < n; j++) s += d[i + j] ** 2; e.push(s / n); } e.sort((x, y) => y - x); const m = e.slice(0, Math.max(1, e.length >> 1)).reduce((x, y) => x + y, 0) / Math.max(1, e.length >> 1); return clamp(0.17 / Math.sqrt(m + 1e-9), 0.3, 8); }
  track(id) { return (this.tracks[id] ||= Object.assign(compile(id), { ready: false })); }
  /** queue a track's notes: the section it starts with first (quiet layers before loud ones), then the rest */
  load(id, prio = 3, first = null) {
    const T = this.track(id), sec = T.sections[first] ? first : T.form[0], jobs = new Map(), add = (k, p) => { const n = T.notes.get(k); if (n && !jobs.has(k)) jobs.set(k, [['n', n.inst, n.n, n.d, n.o], p]); };
    if (T.loading && prio >= (T.prio ?? 9)) return T.loading; T.prio = prio;
    for (const P of [...T.sections[sec].parts].sort((a, b) => (a.max ? 9 : a.lv) - (b.max ? 9 : b.lv))) for (const e of P.ev) add(e.k, Math.max(0, prio - 1)); for (const k of T.notes.keys()) add(k, prio);
    const p = Promise.all([...jobs.values(), ...FXN.map((n) => [['n', n, [], 0, {}], prio])].map(([job, q]) => this.bank.want(job, q))).then(() => { if (T.loading === p) T.ready = true; }); return (T.loading = p);
  }
  /** can this section start now, at this intensity, without holes? */
  playable(T, sec, f) { if (T.ready) return true; const lv = Math.min(3, Math.floor(f.intensity == null ? 2 : f.intensity * 4)), mx = f.maxNan > 0; return T.sections[sec].parts.every((P) => !(P.max ? mx : lv >= P.lv && lv <= P.hi) || P.ev.every((e) => this.bank.get(e.k) !== undefined)); }
  /** keep only these tracks in memory */
  keepOnly(ids) { const keep = new Set(FXN.map((n) => `${n}||0|{}`)); for (const id of ids) for (const k of this.track(id).notes.keys()) keep.add(k); for (const id in this.tracks) if (!ids.includes(id)) { this.tracks[id].ready = false; this.tracks[id].loading = null; this.tracks[id].prio = 9; } this.bank.prune(keep); }

  // ---------- sequencer
  /** start a track instance: its clock runs from `at`, notes are scheduled as `advance` reaches them */
  startTrack(id, at, { hold = null, section = null } = {}) {
    const T = this.track(id), c = this.ctx, pumped = c.createGain(), dry = c.createGain(); pumped.connect(this.pump); dry.connect(this.musIn);
    const x = { id, T, t: at, beat: 0, sec: section || hold || T.form[0], fi: section ? Math.max(0, T.form.indexOf(section)) : 0, hold, bar: -1, dry, pumped, chans: new Map(), srcs: [], trans: 0, gain: db(T.gain - 5), dead: false, revs: [] };
    this.cur = x; return x;
  }
  /** one mixer channel per (instrument part): volume + reverb send + pump routing; velocities get shared sub-gains so a note costs a single node */
  chan(x, P, vel) {
    const id = P.inst + P.vol + P.rev; let ch = x.chans.get(id); const c = this.ctx;
    if (!ch) { const g = c.createGain(); g.gain.value = db(P.vol) * x.gain; g.connect(P.pump ? x.pumped : x.dry); if (P.rev > 0.02) { let best = this.revLevels[0]; for (const r of this.revLevels) if (Math.abs(r[0] - P.rev) < Math.abs(best[0] - P.rev)) best = r; const s = c.createGain(); s.gain.value = P.rev / best[0]; g.connect(s); s.connect(best[1]); x.revs.push(s); } ch = { g, v: {} }; x.chans.set(id, ch); }
    if (vel > 0.95) return ch.g; const q = Math.round(vel * 10) / 10; if (!ch.v[q]) { const g = c.createGain(); g.gain.value = q; g.connect(ch.g); ch.v[q] = g; } return ch.v[q];
  }
  note(x, P, k, v, t, offset = 0) {
    if (this.solo && !this.solo.test(P.inst)) return; const b = this.bank.get(k); if (!b) { if (b === undefined) this.stats.missing++; return; } const s = this.ctx.createBufferSource(); s.buffer = b; const cents = P.drum ? 0 : 100 * (x.trans + x.T.sections[x.sec].key);
    if (this.canBend) { if (cents) s.detune.value = cents; this.bend.connect(s.detune); } else s.playbackRate.value = Math.pow(2, cents / 1200) * this.slow;
    s.connect(this.chan(x, P, v)); s.start(t, offset); this.stats.notes++; const rec = { s, end: t + b.duration / Math.min(1, this.slow) + 0.1 }; x.srcs.push(rec); if (x.srcs.length > 96) x.srcs = x.srcs.filter((q) => q.end > t - 0.3);
    if (P.drum && v > 0.75 && (P.inst === 'd:kick' || P.inst === 'd:kickhard' || P.inst === 'd:kickbig' || P.inst === 'd:kickbrk')) { const g = this.pump.gain; g.setTargetAtTime(P.inst === 'd:kickbrk' ? 0.62 : 0.46, t, 0.004); g.setTargetAtTime(1, t + 0.04, 0.075); }
  }
  stopTrack(t, tau = 0.05) { const x = this.cur; if (!x) return; this.cur = null; x.dead = true; for (const g of [x.pumped, x.dry]) g.gain.setTargetAtTime(0, t, tau); for (const r of x.revs) r.gain.setTargetAtTime(0, t, tau); const end = t + tau * 7; for (const q of x.srcs) if (q.end > t) try { q.s.stop(Math.max(end, this.ctx.currentTime)); } catch { /* already gone */ } this.old.push({ x, end }); }
  reap(t) { this.old = this.old.filter(({ x, end }) => { if (t < end + 0.2) return true; x.pumped.disconnect(); x.dry.disconnect(); for (const r of x.revs) r.disconnect(); return false; }); }
  barTime(x) { const T = x.T, spb = 60 / T.bpm / this.slow, into = x.beat % T.beats; return x.t + (into < 1e-6 ? 0 : T.beats - into) * spb; }

  advance(to, f) {
    const x = this.cur; if (!x) return; const T = x.T, target = this.slowTarget;
    while (x.t < to - 1e-9) {
      const dt = Math.min(0.02, to - x.t);
      // tape speed eases toward its target (pause/level-up = exactly half speed = an octave down, so it stays in tune)
      if (this.slow !== target) { const was = this.slow; this.slow += (target - this.slow) * (1 - Math.exp(-dt / (target < this.slow ? 0.09 : 0.05))); if (Math.abs(this.slow - target) < 0.004) this.slow = target; if (this.canBend && was !== this.slow) { this.bend.offset.setValueAtTime(1200 * Math.log2(was), x.t); this.bend.offset.linearRampToValueAtTime(1200 * Math.log2(this.slow), x.t + dt); this.slowMark = this.slow; } } else if (this.canBend && this.slowMark !== this.slow) { this.slowMark = this.slow; this.bend.offset.setValueAtTime(1200 * Math.log2(this.slow), x.t); }
      const bps = (T.bpm / 60) * this.slow; let left = dt;
      while (left > 1e-9) {
        const S = T.sections[x.sec], bar = Math.floor(x.beat / T.beats + 1e-6);
        if (bar !== x.bar) { x.bar = bar; this.onBar(x, S, bar, f); }
        const nextBar = (bar + 1) * T.beats, step = Math.min(left, (nextBar - x.beat) / bps), b0 = x.beat, b1 = b0 + step * bps;
        for (let i = 0; i < S.parts.length; i++) { const P = S.parts[i]; if (!x.on[i]) continue; const ev = P.ev; let j = x.ix[i]; while (j < ev.length && ev[j].b < b1 - 1e-7) { if (ev[j].b >= b0 - 1e-7) this.note(x, P, ev[j].k, ev[j].v, x.t + Math.max(0, ev[j].b - b0) / bps); j++; } x.ix[i] = j; }
        x.beat = b1; x.t += step; left -= step;
        if (nextBar - x.beat < 1e-6) { x.beat = nextBar; if (x.beat >= S.len - 1e-6) this.nextSection(x); }
      }
      if (this.cur !== x) return;
    }
  }
  nextSection(x) { const T = x.T; x.beat = 0; x.bar = -1; if (x.hold) return; x.fi++; if (x.fi >= T.form.length) x.fi = T.loop; x.sec = T.form[x.fi]; }
  onBar(x, S, bar, f) {
    const T = x.T; if (bar === 0) x.fresh = true;
    const want = f.intensity == null ? 2 : f.intensity * 4; let lv = this.level; if (want > lv + 1.02) lv = Math.min(3, Math.floor(want)); else if (want < lv - 0.18) lv = Math.max(0, Math.floor(want)); const up = lv > this.level && x.started; this.level = lv;
    const mx = (f.maxNan || 0) > 0, maxUp = mx && !this.maxOn; this.maxOn = mx; x.trans = T.boss ? Math.min(3, f.bossPhase || 0) : 0; this.key = ((((T.key + S.key + x.trans) % 12) + 18) % 12) - 6;
    x.on = S.parts.map((P) => (P.max ? mx : lv >= P.lv && lv <= P.hi)); const b0 = bar * T.beats; x.ix = S.parts.map((P) => { let j = 0; while (j < P.ev.length && P.ev[j].b < b0 - 1e-6) j++; return j; });
    const spb = 60 / T.bpm / this.slow, FX = (inst, t, vol, off = 0) => this.note(x, { inst, drum: true, vol, rev: 0.18, pump: 0 }, `${inst}||0|{}`, 1, t, off);
    if (up || maxUp) FX('d:crash', x.t, -11); if (maxUp) FX('d:impact', x.t, -7);
    if (!x.hold && bar === S.bars - 1 && T.form.length > 1 && T.beats === 4 && /^(stage|boss)/.test(T.id)) { const len = T.beats * spb, nx = T.sections[T.form[(x.fi + 1) % T.form.length]], inst = nx.key !== S.key ? 'd:riser' : 'd:revcym', off = Math.max(0, 1.4 - len); FX(inst, x.t + Math.max(0, len - 1.4), -13, off); }
    x.started = true;
  }

  // ---------- the director
  trackFor(f) {
    if (f.music && f.music !== 'auto') return f.music === 'none' ? null : f.music.split(':')[0]; const m = f.mode; if (m === 'title') return 'title'; if (m === 'intro') return this.coldOpen ? null : 'intro'; if (m === 'bossDie') return null; if (m === 'dead') return 'dead'; if (m === 'victory') return 'victory'; if (m === 'bossIntro') return 'boss' + (BOSS_N[f.bossId] ?? f.stage);
    if (m === 'scaleUp') return 'stage' + (f.modeT < 2 && f.stage === this.upFrom ? (f.stage + 1) % 5 : f.stage); return f.bossId ? 'boss' + (BOSS_N[f.bossId] ?? f.stage) : 'stage' + (f.stage || 0);
  }
  music(f, when) {
    this.lastT = when; const L = when + this.look, ts = f.timeScale ?? 1; if (f.stage != null) this.stage = f.stage;
    if (f.mode !== this.mode) { this.modeAt = when - (f.modeT || 0); if (f.mode === 'scaleUp') this.upFrom = f.stage; if (f.mode === 'intro') this.coldOpen = false; this.mode = f.mode; }
    // slow-mo: only a held slowdown bends the tape (hit-stop is far too short to wobble the band)
    const frozen = f.paused || f.mode === 'levelup'; if (ts > 0.55) this.slowSince = when; const held = when - this.slowSince > 0.12 && f.mode === 'playing', cine = f.mode === 'bossIntro' || f.mode === 'scaleUp';
    this.slowTarget = frozen || (held && !cine) ? 0.5 : 1; const cut = f.paused ? 420 : f.mode === 'levelup' ? 950 : held ? 700 : 20000; if (cut !== this.cut) { this.cut = cut; this.musLP.frequency.setTargetAtTime(cut, when, cut > 5000 ? 0.12 : 0.06); }
    const want = this.trackFor(f), forced = f.music && f.music !== 'auto', sect = forced ? f.music.split(':')[1] || f.section : null, hold = f.mode === 'bossIntro' && !forced ? 'X' : null;
    if (want !== this.want) {
      const prev = this.want; this.want = want; this.pending = null;
      if (want === null) { if (f.mode === 'bossDie' && !forced) { this.tapeStop(when); this.stopTrack(when + 0.05, 0.22); } else this.stopTrack(when, 0.03); }
      else { const T = this.modeAt ?? when; let at = when, tau = 0.04; if (!forced) { if (f.mode === 'scaleUp') at = T + 3.0; else if (f.mode === 'dead') at = T + 3.5; else if (f.mode === 'victory') at = T + 3.15; else if (f.mode === 'title' && prev) at = when + 0.4; } if (f.mode === 'dead' && !forced) this.tapeStop(when); if (this.cur) this.stopTrack(when, f.mode === 'dead' ? 0.2 : forced ? 0.012 : tau); this.pending = { id: want, at: Math.max(at, when), hold, section: sect, since: when }; }
      if (want) { this.load(want, 1, sect || hold); this.preloadAfter(want, f); }
    }
    if (this.cur?.hold && !hold) { const x = this.cur; x.hold = null; const spb = 60 / x.T.bpm / this.slow, b = Math.ceil(x.beat - 1e-6); x.t += (b - x.beat) * spb; x.beat = 0; x.bar = -1; x.fi = 0; x.sec = x.T.form[0]; }   // boss fight begins: drop into the first section on the next beat
    const p = this.pending; if (p && L >= p.at) { const T = this.track(p.id); const sec = T.sections[p.section] ? p.section : p.hold || T.form[0]; if (this.playable(T, sec, f) || when - p.since > 9) { this.unbend(Math.max(p.at, when)); this.startTrack(p.id, Math.max(p.at, when), p); this.pending = null; } }
    if (this.cur) this.advance(L, f); this.runLoops(f, when); this.reap(when);
    const n = this.live.length + (this.cur ? this.cur.srcs.reduce((a, q) => a + (q.end > when ? 1 : 0), 0) : 0); if (n > this.stats.peakNodes) this.stats.peakNodes = n;
  }
  /** what is likely to be needed next */
  preloadAfter(id, f) { if (this.offline) return; const n = +id.slice(-1), l = []; if (id === 'title') l.push('intro', 'stage0', 'boss0'); else if (id === 'intro') l.push('stage0', 'boss0'); else if (id.startsWith('stage')) l.push('boss' + n, 'dead', n < 4 ? 'stage' + (n + 1) : 'victory'); else if (id.startsWith('boss')) l.push('dead', n < 4 ? 'stage' + (n + 1) : 'victory'); else l.push('title', 'stage0'); this.keepOnly([id, ...l]); for (const x of l) this.load(x); }
  tapeStop(t) { if (!this.canBend) return; const p = this.bend.offset; p.cancelScheduledValues(t); p.setValueAtTime(1200 * Math.log2(this.slow), t); p.linearRampToValueAtTime(-3600, t + 0.9); this.bent = true; }
  unbend(t) { this.slow = this.slowTarget; if (!this.canBend) return; const p = this.bend.offset; p.cancelScheduledValues(t); p.setValueAtTime(1200 * Math.log2(this.slow), t); this.slowMark = this.slow; }

  duck(to, t, hold, rel = 0.25) { const depth = t < this.duckEnd ? Math.min(to, this.duckTo) : to, end = Math.max(t + hold, t < this.duckEnd ? this.duckEnd : 0); this.duckEnd = end; this.duckTo = depth; for (const p of [this.musDuck.gain, this.mDuckS.gain]) { p.cancelScheduledValues(t); p.setTargetAtTime(depth, t, 0.035); p.setTargetAtTime(1, end, rel); } }

  runLoops(f, t) { const on = new Set(f.paused ? [] : f.loops || []); if (f.hp != null && f.hp < 0.28 && f.hp > 0 && f.mode === 'playing' && !f.paused) on.add('heart');
    for (const id of on) if (LOOPS[id] && !this.loops[id]) { const name = LOOPS[id], b = this.bank.get('s:' + name + ':0'); if (!b) continue; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(db(SFX[name][0] + (id === 'heart' ? 0 : 0)), t, 0.03); s.connect(g); g.connect(this.sfxDuck); s.start(t); this.loops[id] = { s, g }; }
    for (const id in this.loops) if (!on.has(id)) { const { s, g } = this.loops[id]; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.06); s.stop(t + 0.5); delete this.loops[id]; } }

  // ---------- foley
  gate(name, t, gap, max) { const g = (this.gates[name] ||= { last: -9, ends: [] }); if (t - g.last < gap) return false; g.ends = g.ends.filter((e) => e > t); if (g.ends.length >= max) return false; g.last = t; return g; }
  play(name, t, { pan = 0, vol = 0, rate = 1, v = -1, key = false } = {}) {
    const d = SFX[name]; if (!d) return null; const g = this.gate(name, t, d[1], d[2]); if (!g) { this.stats.dropped++; return null; } this.live = this.live.filter((e) => e > t); if (this.live.length >= this.maxSfx && d[0] < -8) { this.stats.dropped++; return null; }
    const nv = VARIANTS[name] || 1, b = this.bank.get(`s:${name}:${v >= 0 ? v % nv : Math.floor(this.r() * nv)}`); if (!b) return null; if (d[3]) rate *= 1 + d[3] * (this.r() * 2 - 1); if (key) rate *= Math.pow(2, this.key / 12);
    const c = this.ctx, s = c.createBufferSource(), a = c.createGain(); s.buffer = b; s.playbackRate.value = rate; a.gain.value = db(d[0] + vol); s.connect(a); const pi = Math.round((clamp(pan, -0.8, 0.8) + 0.8) / 0.4); a.connect((d[5] === 'c' ? this.pansC : this.pansM)[pi]); if (d[4]) a.connect(this.sRev[d[4] - 1]);
    s.start(t); const end = t + b.duration / rate; g.ends.push(Math.min(end, t + 0.35)); this.live.push(end); s.onended = () => a.disconnect(); this.stats.sfx++; return { s, a, end };
  }
  say(e, t) {
    const who = e.who || LINES[e.id]?.who || 'nan', text = e.text || LINES[e.id]?.text || ''; let q = this.voiceBuf[e.id], b, g; if (q) { b = q.b; g = q.g; } else { b = this.bank.now(['b', who, text, Math.min(3.2, Math.max(1, (e.dur || 2.4) - 0.2))]); g = who === 'nan' ? 0.62 : 0.75; } if (!b) return;
    if (this.vox && this.vox.end > t) { this.vox.a.gain.setTargetAtTime(0, t, 0.02); try { this.vox.s.stop(t + 0.15); } catch { /* ended */ } }
    const c = this.ctx, s = c.createBufferSource(), a = c.createGain(); s.buffer = b; a.gain.value = g; s.connect(a); a.connect(this.voxIn); this.voxRev.gain.setTargetAtTime({ ann: 0.34, boss: 0.4, nan: 0.1 }[who] ?? 0.1, t, 0.01); s.start(t); this.vox = { s, a, end: t + b.duration }; this.duck(who === 'nan' ? 0.42 : 0.36, t, b.duration * 0.92, 0.18); const q2 = this.sfxVox.gain; q2.cancelScheduledValues(t); q2.setTargetAtTime(0.62, t, 0.03); q2.setTargetAtTime(1, t + b.duration * 0.92, 0.15); return b.duration;
  }
  event(e, t, { pan = 0, dist = 0, stage = this.stage || 0 } = {}) {
    const far = -Math.min(9, dist / 7), at = { pan: pan * 0.8, vol: far }, big = 1 - 0.035 * stage;
    switch (e.type) {
      case 'shoot': { const n = SHOOT[e.w]; if (n) this.play(n, t, { pan: at.pan * 0.4, vol: e.ok ? 1.5 : 0, rate: e.ok ? 0.84 : 1 }); break; }
      case 'zap': this.play('yarn', t, { ...at, rate: e.ok ? 0.8 : 1, vol: e.ok ? 2 : 0 }); break;
      case 'bingo': this.play('bingo', t); break;
      case 'strike': this.play('strike', t, { ...at, rate: (e.ok ? 0.85 : 1) * big, vol: far + (e.ok ? 1.5 : 0) }); break;
      case 'bounce': this.play('bounce', t, at); break;
      case 'slam': this.play('slam', t, { ...at, rate: big }); this.duck(0.7, t, 0.08, 0.15); break;
      case 'eshoot': this.play('eshoot', t, at); break;
      case 'hit': if (e.boss) this.play('bosshit', t, at); else this.play(HIT[e.w] || 'hit', t, at); if (e.crit) this.play('crit', t, { ...at, key: true }); break;
      case 'kill': { const K = this.killT; K.push(t); while (K.length && K[0] < t - 0.12) K.shift(); const n = K.length, dense = -Math.min(5, Math.log2(n) * 1.3); this.play(KILL[e.etype] || 'k_ceramic', t, { pan: at.pan, vol: far + dense + (e.elite ? 5 : 0), rate: (e.elite ? 0.72 : 1) * big }); if (n > 5) this.play('crunch', t, { pan: at.pan * 0.6, vol: Math.min(6, Math.log2(n / 5) * 2) - 2, rate: big }); break; }
      case 'explode': { const n = { cat: 'x_cat', shell: 'x_shell', elite: 'x_elite', bossPart: 'x_boss', ult: 'x_ult' }[e.kind] || 'x_shell'; this.play(n, t, { ...at, rate: big }); if (n === 'x_elite' || n === 'x_boss') this.duck(0.6, t, 0.12, 0.2); break; }
      case 'ultHit': this.play('x_ult', t, { ...at, vol: far - 4 }); break;
      case 'dash': this.play('dash', t, { pan: at.pan }); break;
      case 'dashHit': this.play('dashhit', t, at); break;
      case 'hurt': this.play('hurt', t, { vol: Math.min(3, (e.dmg || 6) / 8) }); this.duck(0.55, t, 0.1, 0.25); break;
      case 'heal': this.play('heal', t); break;
      case 'pickup': if (e.kind === 'biscuit') this.play('heal', t); else if (e.kind === 'magnet') this.play('magnet', t, { key: true }); else { if (t - this.xpT > 0.7) this.xpN = 0; const n = Math.min(this.xpN, 12), r = Math.pow(2, (PENTA[n % 5] + 12 * Math.floor(n / 5)) / 12); if (this.play(e.kind === 'xpBig' ? 'xpbig' : 'xp', t, { rate: e.kind === 'xpBig' ? 1 : r, key: true })) { this.xpN++; this.xpT = t; } } break;
      case 'levelup': this.play('levelup', t, { key: true }); this.duck(0.45, t, 0.9, 0.3); break;
      case 'choose': this.play(e.overkill ? 'overkill' : 'card', t, { key: true }); if (e.overkill) this.duck(0.3, t, 1, 0.3); break;
      case 'rank': if (e.up === false) this.play('rankdown', t); else if (e.rank < 6) this.play('rank', t, { v: e.rank, key: true, rate: Math.pow(2, [0, 0, 2, 4, 5, 7, 9][clamp(e.rank | 0, 0, 6)] / 12) }); break;
      case 'maxNan': if (e.on === false) this.play('maxoff', t, { key: true }); else { this.play('maxnan', t, { key: true }); this.duck(0.45, t, 0.5, 0.4); } break;
      case 'ult': this.play('u_whistle', t); this.play('u_organ', t + 0.68, { key: true }); this.play('u_pour', t + 0.7); this.play('u_splash', t + 3.7, { rate: big }); this.duck(0.3, t, 3.8, 0.5); this.crunch.gain.setTargetAtTime(1, t + 0.7, 0.05); this.crunch.gain.setTargetAtTime(1.5, t + 4, 0.3); break;
      case 'bossIntro': { this.play('sting', t); const b = BOSS_IN[e.id]; if (b) this.play(b[0], t + b[1], { vol: -2 }); this.duck(0.35, t, 1.1, 0.5); break; }
      case 'bossStart': this.play('bossstart', t); break;
      case 'bossAttack': this.play('a_' + e.attack, t, { pan: at.pan * 0.6, rate: 1 }); if (e.attack === 'bong') this.duck(0.4, t, 0.8, 0.8); break;
      case 'bossPhase': this.play('bossphase', t); this.duck(0.35, t, 0.7, 0.4); break;
      case 'bossDie': this.play('bossdie', t, { rate: 1 }); this.play('bossdiechoir', t + 2.86, { key: true }); break;
      case 'scaleUp': this.upFrom = e.from; { const k = TRACKS['stage' + (e.to % 5)]?.key || 0, r = Math.pow(2, k / 12); this.key = k; this.play('swell', t, { rate: 1 }); this.play('land', t + 3.0, { rate: r }); } break;
      case 'stage': if (this.mode !== 'scaleUp') { this.play('land', t, { key: true }); } break;
      case 'overflow': this.play('overflow', t); this.duck(0.12, t, 1.5, 0.3); break;
      case 'dead': this.play('dead', t); break;
      case 'victory': this.play('victory', t); this.play('slurp', t + 1.1); this.play('sip', t + 10.6); break;
      case 'ui': this.play('ui_' + e.a, t); break;
      case 'sfx': this.play(e.name, t, { vol: e.vol || 0, rate: e.rate || 1, v: e.v ?? -1, key: !!e.key }); break;   // trailer: fire any sound by name
      case 'say': { const d = this.say(e, t) || 1.5;
        if (e.id === 'intro1') this.slurpAt = this.play('slurp', t + Math.max(d + 0.1, 1.2)); else if (e.id === 'intro2') { this.coldOpen = true; this.want = null; this.stopTrack(t, 0.008); this.play('scratch', t); this.play('ominous', t + 0.35); } else if (e.id === 'intro3') for (let i = 0; i < 3; i++) this.play('who', t + [0, 0.55, 1.15][i], { v: i, vol: i * 1.5 }); break; }
    }
  }
}
export { SFX, VARIANTS };
