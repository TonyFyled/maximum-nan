// Live audio: turns the game's view into engine calls. No AudioContext? Then it is simply quiet.
import { Engine } from './engine.js';
import voices from 'virtual:voices';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** One frame of the audio timeline from a live view (also logged by the capture tool): {frame, events}. See tools/audio-render.mjs for the format. */
export function summarize(view) {
  const G = view.G, p = G.player, b = G.boss, foes = Math.min(1, G.enemiesAlive / 190), rank = G.combo.rank / 6, loops = [];
  for (const q of G.beams) if (!loops.includes(q.kind)) loops.push(q.kind); for (const z of G.zones) if (z.kind === 'pull' && !loops.includes('pull')) loops.push('pull');
  const calm = G.stageT < 6 && !b ? 0.8 : 1, intensity = clamp((b ? 0.42 + 0.16 * b.phase + 0.18 * rank + 0.1 * foes : 0.06 + 0.5 * foes + 0.44 * rank + Math.min(0.14, G.stageT * 0.002)) * calm + (p.maxNan > 0 ? 0.3 : 0), 0, 1), r = (x) => Math.round(x * 1000) / 1000;
  const frame = { t: r(view.t), mode: G.mode, modeT: r(G.modeT), stage: G.stage, timeScale: r(G.timeScale), paused: !!view.app?.paused, intensity: r(intensity), maxNan: r(p.maxNan), bossId: b && b.state !== 'die' ? b.id : null, bossPhase: b ? b.phase : 0, hp: r(p.hp / p.maxHp), loops };
  const events = []; for (const e of view.events) { if (e.type === 'shake' || e.type === 'mode') continue; const o = { t: frame.t, ...e }; if (o.pts) { o.x = e.pts[e.pts.length - 1][0]; o.z = e.pts[e.pts.length - 1][2]; delete o.pts; } if (o.cells) delete o.cells; if (o.show !== undefined) delete o.show; if (o.x !== undefined) { const dx = o.x - p.x, dz = (o.z || 0) - p.z; o.pan = r(clamp(dx / 26, -1, 1)); o.dist = r(Math.hypot(dx, dz)); } events.push(o); }
  return { frame, events };
}

export function createAudio({ settings = {} } = {}) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext, off = { unlock() {}, update() {}, setVolumes() {} }; if (!AC || !globalThis.AudioBuffer) return off;
  let ctx = null, eng = null, dead = false, clock = 0, stall = 0;
  const vols = (s) => ({ music: s.music, sfx: s.sfx, voice: s.voice });
  function boot() { try { ctx = new AC({ latencyHint: 'interactive', sampleRate: 48000 }); } catch { try { ctx = new AC(); } catch { dead = true; return; } } try { eng = new Engine(ctx, { volumes: vols(settings), voices }); eng.init().catch((e) => console.warn('[audio]', e)); } catch (e) { console.warn('[audio] disabled:', e); dead = true; eng = null; } }
  boot();   // the context starts suspended (that is fine): rendering of sounds begins at once, so they are ready by the first click
  const muted = () => { const m = !!self.app?.muted; const g = m ? 0 : 1; if (eng && self.g !== g) { self.g = g; eng.master.gain.setTargetAtTime(g, ctx.currentTime, 0.03); } };
  const self = {
    get engine() { return eng; }, summarize,
    unlock() { if (dead || !ctx) return; if (ctx.state !== 'running' && !globalThis.document?.hidden) ctx.resume?.().catch(() => {}); },
    setVolumes(s) { eng?.setVolumes(vols(s)); },
    update(view) {
      if (!eng || dead) return; self.app = view.app; muted(); if (ctx.state !== 'running') return;
      try { const { frame, events } = summarize(view), now = ctx.currentTime + 0.012; for (const e of events) eng.event(e, now, { pan: e.pan, dist: e.dist, stage: frame.stage }); eng.music(frame, now); clock = now; } catch (e) { if (++stall > 5) { dead = true; ctx.suspend?.(); } console.warn('[audio]', e); }
    },
  };
  globalThis.document?.addEventListener?.('visibilitychange', () => { if (!ctx || dead) return; if (document.hidden) ctx.suspend?.(); else ctx.resume?.().catch(() => {}); });
  return self;
}
