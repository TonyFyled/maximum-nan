// Boss intros have three beats: the announcer, the boss, then Nan's reply. Each beat lasts as long as its recorded line.
// The camera, UI and boss animation were all drawn against the 1.9 / 3.7 / 5.5 second marks, so they read this clock instead of real time.
import { VOICE_DUR } from './voiceDurations.js';

const MARKS = [0, 1.9, 3.7, 5.5], cache = {};
const line = (id) => (VOICE_DUR[id] || 2) - 0.25;                    // must match lineDur() in sim/voice.js
/** real times at which beat 1, 2, 3 start and the intro ends */
export function introCuts(id) {
  return cache[id] ??= (() => { const a = 0.2 + line('b_' + id) + 0.1, b = a + line('v_' + id) + 0.1, end = b + line('n_' + id) + 0.45; return [0, Math.max(a, 1.9), Math.max(b, 3.7), Math.max(end, 5.5)]; })();
}
/** real intro time -> choreography time. Plays at full speed, hovers near the end of each beat while the line finishes, then exits on time. */
export function introClock(id, t) {
  const c = introCuts(id); const i = t < c[1] ? 0 : t < c[2] ? 1 : 2, v0 = MARKS[i], V = MARKS[i + 1] - v0, L = c[i + 1] - c[i], q = Math.max(0, Math.min(t - c[i], L));
  if (L <= V) return v0 + q * V / L; const a = V - 0.6, z = 0.3; if (q < a) return v0 + q; if (q > L - z) return v0 + V - (L - q); return v0 + a + (q - a) / (L - z - a) * (V - z - a);
}
/** same marks, but stretched evenly: for camera drifts, which must never slow down mid-move */
export function introDrift(id, t) { const c = introCuts(id); const i = t < c[1] ? 0 : t < c[2] ? 1 : 2; return MARKS[i] + Math.min(1, Math.max(0, (t - c[i]) / (c[i + 1] - c[i]))) * (MARKS[i + 1] - MARKS[i]); }
