// One mouth, many opinions: every spoken line goes through say(), so lines never talk over each other.
import { LINES } from '../core/lines.js';
import { VOICE_DUR } from '../core/voiceDurations.js';

export const PRI = { bark: 0, react: 1, big: 2, cine: 3 };   // bark/react: dropped if someone is talking. big: waits its turn. cine: cuts off anything lesser, else waits.
const RATE = { nan: 0.062, ann: 0.07, boss: 0.085 };
/** seconds a line holds the floor: the rendered clip minus its silent tail, or an estimate if there is no clip */
export const lineDur = (id) => { const l = LINES[id]; if (VOICE_DUR[id]) return VOICE_DUR[id] - 0.25; return 0.55 + l.text.length * (RATE[l.who] || 0.065); };

export function say(G, id, pri = PRI.react) {
  const S = G._, l = LINES[id]; if (!l) return false;
  const busy = G.say || S.sayGap > 0;
  if (busy) {
    if (pri >= PRI.cine && G.say && G.say.pri < PRI.cine) return speak(G, id, l, pri);
    if (pri >= PRI.big && (!S.sayQ || S.sayQ.pri <= pri)) S.sayQ = { id, pri, ttl: pri >= PRI.cine ? 4 : 2.5 };
    return false;
  }
  return speak(G, id, l, pri);
}
function speak(G, id, l, pri) {
  const dur = lineDur(id); G.say = { id, who: l.who, text: l.text, t: 0, dur, pri }; G.events.push({ type: 'say', id, who: l.who, text: l.text, dur }); G._.barkT = Math.max(G._.barkT, 6); return true;
}
/** drop queued lines and cut whoever is talking (mode cuts, skips) */
export function hush(G) { G._.sayQ = null; G.say = null; G._.sayGap = 0; }

export function updateVoice(G, rdt) {
  const S = G._; if (G.say) { G.say.t += rdt; if (G.say.t >= G.say.dur) { G.say = null; S.sayGap = 0.08; } } else if (S.sayGap > 0) S.sayGap -= rdt;
  if (S.sayQ) { S.sayQ.ttl -= rdt; if (!G.say && S.sayGap <= 0) { const q = S.sayQ; S.sayQ = null; speak(G, q.id, LINES[q.id], q.pri); } else if (S.sayQ.ttl <= 0) S.sayQ = null; }
  if (S.hurtSay > 0) S.hurtSay -= rdt;
  if (G.mode === 'playing' && !G.boss && S.arrive <= 0) { S.barkT -= rdt; if (S.barkT <= 0) { S.barkT = 17 + S.rng() * 7; let k; do k = S.rng.int(0, 4); while (k === S.lastBark); S.lastBark = k; say(G, 'bark' + k, PRI.bark); } }
}
