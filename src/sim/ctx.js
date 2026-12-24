// Private sim state + the shared low-level helpers: slot pools, spatial hash, event emitters, RNG.
// Everything private hangs off `G._` (non-enumerable, so JSON.stringify(G) stays a clean snapshot of the contract).
import { makeRng } from '../core/rng.js';
import { MAX_ENEMIES } from '../core/data.js';

/** Slot allocator over a contract pool. FIFO reuse: a freed slot rests as long as possible, so slot-keyed trails never teleport. */
export class Slots {
  constructor(arr) { this.arr = arr; this.q = new Int16Array(arr.length); this.head = 0; this.n = 0; for (const o of arr) if (!o.alive) this.q[this.n++] = o.slot; }
  take() { if (!this.n) return null; const o = this.arr[this.q[this.head]]; this.head = (this.head + 1) % this.q.length; this.n--; o.alive = true; return o; }
  give(o) { if (!o.alive) return; o.alive = false; this.q[(this.head + this.n) % this.q.length] = o.slot; this.n++; }
  get used() { return this.arr.length - this.n; }
  clear() { for (const o of this.arr) this.give(o); }
}

export const len = (a, b) => Math.sqrt(a * a + b * b);     // Math.hypot is an order of magnitude slower in V8

const CELL = 4, N = 48, HALF = (CELL * N) / 2;
const cellOf = (v) => { const i = ((v + HALF) / CELL) | 0; return i < 0 ? 0 : i >= N ? N - 1 : i; };
/** Uniform-grid spatial hash over enemies, rebuilt once per step with a counting sort. px/pz/pr/py/pm mirror the enemies in sorted order, so neighbour loops stay in cache. */
export class Grid {
  constructor() { const f = () => new Float32Array(MAX_ENEMIES); this.start = new Int32Array(N * N + 1); this.items = new Int16Array(MAX_ENEMIES); this.cell = new Int16Array(MAX_ENEMIES); this.px = f(); this.pz = f(); this.pr = f(); this.py = f(); this.pm = f(); this.ox = f(); this.oz = f(); this.maxR = 1; this.n = 0; }
  build(E) {
    const { start, items, cell, px, pz, pr, py, pm } = this; start.fill(0); let mr = 0.7;
    for (let i = 0; i < E.length; i++) { const e = E[i]; if (!e.alive) { cell[i] = -1; continue; } const c = cellOf(e.z) * N + cellOf(e.x); cell[i] = c; start[c + 1]++; if (e.rr > mr) mr = e.rr; }
    for (let i = 0; i < N * N; i++) start[i + 1] += start[i];
    this.n = start[N * N];
    for (let i = E.length - 1; i >= 0; i--) { const c = cell[i]; if (c >= 0) items[--start[c + 1]] = i; }   // start[c+1] walks back to the beginning of cell c...
    for (let i = 0; i < N * N; i++) start[i] = start[i + 1]; start[N * N] = this.n;                         // ...so shift it down one
    for (let k = 0; k < this.n; k++) { const e = E[items[k]]; px[k] = e.x; pz[k] = e.z; pr[k] = e.rr; py[k] = e.y0; pm[k] = e.mass; }
    this.maxR = mr;
  }
  /** alive enemies touching the circle -> slot numbers in `out`, returns how many */
  query(E, x, z, r, out) {
    const R = r + this.maxR, x0 = cellOf(x - R), x1 = cellOf(x + R), z0 = cellOf(z - R), z1 = cellOf(z + R), { start, items, px, pz, pr } = this; let n = 0;
    for (let cz = z0; cz <= z1; cz++) for (let k = start[cz * N + x0], end = start[cz * N + x1 + 1]; k < end; k++) {
      const dx = px[k] - x, dz = pz[k] - z, q = r + pr[k]; if (dx * dx + dz * dz < q * q && E[items[k]].alive) out[n++] = items[k];
    }
    return n;
  }
  /** nearest alive enemy within r whose uid is not `skip`, or null */
  nearest(E, x, z, r, skip = -1) {
    const x0 = cellOf(x - r), x1 = cellOf(x + r), z0 = cellOf(z - r), z1 = cellOf(z + r), { start, items, px, pz } = this; let best = null, bd = r * r;
    for (let cz = z0; cz <= z1; cz++) for (let k = start[cz * N + x0], end = start[cz * N + x1 + 1]; k < end; k++) {
      const dx = px[k] - x, dz = pz[k] - z, d = dx * dx + dz * dz; if (d < bd) { const e = E[items[k]]; if (e.alive && e.uid !== skip) { bd = d; best = e; } }
    }
    return best;
  }
  /** push overlapping bodies apart: each cell against itself and four forward neighbours (so every pair is seen once) */
  separate(E, f) {
    const { start, items, px, pz, pr, py, pm, ox, oz, n } = this; for (let k = 0; k < n; k++) ox[k] = oz[k] = 0;
    for (let c = 0; c < N * N; c++) {
      const a0 = start[c], a1 = start[c + 1]; if (a0 === a1) continue; const cx = c % N, r1 = cx < N - 1 ? start[c + 2] : a1, down = c < N * (N - 1), d0 = down ? start[c + N - (cx > 0 ? 1 : 0)] : 0, d1 = down ? start[c + N + (cx < N - 1 ? 2 : 1)] : 0;
      for (let i = a0; i < a1; i++) {
        const x = px[i], z = pz[i], r = pr[i], m = pm[i];
        for (let pass = 0; pass < 2; pass++) for (let j = pass ? d0 : i + 1, end = pass ? d1 : r1; j < end; j++) {
          const dx = px[j] - x, dz = pz[j] - z, R = (r + pr[j]) * 0.92, d2 = dx * dx + dz * dz; if (d2 >= R * R) continue; const dy = py[j] - py[i]; if (dy > 1.4 || dy < -1.4) continue;
          const d = Math.sqrt(d2) + 1e-3, o = ((R - d) * f) / d, q = m + pm[j], qa = (o * pm[j]) / q, qb = (o * m) / q; ox[i] -= dx * qa; oz[i] -= dz * qa; ox[j] += dx * qb; oz[j] += dz * qb;
        }
      }
    }
    for (let k = 0; k < n; k++) { const e = E[items[k]]; if (!e.alive) continue; const x = ox[k], z = oz[k], l = x * x + z * z, q = l > 0.16 ? 0.4 / Math.sqrt(l) : 1; e.x += x * q; e.z += z * q; }   // capped so a dense knot relaxes instead of exploding
  }
}

const ENEMY_PRIV = { d: null, uidT: 0, spd: 1, ph: 0, cd: 0, kx: 0, kz: 0, rr: 1, mass: 1, bagT: 0, doiT: 0, okT: 0, dashId: 0, xp: 1, dmg: 1, sx: 0, sz: 0, st: 0, mode: 0, zone: null, pts: 1, y0: 0, flank: 0, zapId: 0, fall: 0 };
const SHOT_PRIV = { w: 'needles', dmg: 1, pierce: 0, tgt: -1, tuid: 0, hom: 0, spd: 1, last: -1, n: 0, split: 0, tx: 0, tz: 0, ty: 0, y0: 0, dur: 1, ph: 0, blast: 0, ret: false, ang: 0, rad: 0, own: null };
const ESHOT_PRIV = { dmg: 1, h0: 0, h1: 0, ang2: 0, spd2: 0, aim: false, turn: 0, acc: 0, vmax: 0, graze: false };
const PICK_PRIV = { v: 1, vx: 0, vz: 0 };
const HIT_RING = 4096;

export function initPriv(G, o) {
  const seed = o.seed ?? 1;
  const S = {
    o, rng: makeRng(seed * 7919 + 13), brng: makeRng(seed * 104729 + 7), uid: 1, pending: [],
    // flow
    god: !!o.god, autoLevel: o.autoLevel !== false, swapped: false, arrive: 0, lvlGap: 0, hitstop: 0, slow: 1, inf: false, dieT: 0, introN: 0, prewarming: false,
    // player
    dmgMul: 1, aspd: 1, crit: 0.05, moveMul: 1, dashId: 0, pullX: 0, pullZ: 0, aimUid: -1, aimT: 0, ultReal: 0, ultN: 0, ultK: 0, hpMul: 1, xpMul: 1, regen: 0.4, grace: 0,
    // director
    dir: null, count: {}, etok: 0, windups: 0, chargeGap: 0, booms: [], heat: 1, loopMul: 1, crowd: 0, bossRate: 0, bossAcc: 0, bossSoft: 1,
    // voice
    sayQ: null, sayGap: 0, barkT: 12, hurtSay: 0,
    hitBudget: 0, bossTick: 0, frame: 0, big: 1, baseDmg: 1, baseAspd: 1, magR: 4.2, zap: 0, aimSlot: 0, dashHits: 0, dashBoss: -1, bot: null,
  };
  Object.defineProperty(G, '_', { value: S, enumerable: false, writable: true });
  for (const e of G.enemies) Object.assign(e, ENEMY_PRIV);
  for (const s of G.shots) Object.assign(s, SHOT_PRIV);
  for (const s of G.eshots) Object.assign(s, ESHOT_PRIV);
  for (const s of G.pickups) Object.assign(s, PICK_PRIV);
  S.en = new Slots(G.enemies); S.sh = new Slots(G.shots); S.es = new Slots(G.eshots); S.pk = new Slots(G.pickups);
  S.grid = new Grid(); S.q0 = new Int16Array(MAX_ENEMIES); S.q1 = new Int16Array(MAX_ENEMIES); S.q2 = new Int16Array(MAX_ENEMIES);
  S.hits = Array.from({ length: HIT_RING }, () => ({ type: 'hit', x: 0, y: 0, z: 0, dmg: 0, show: 0, crit: false, w: '', boss: false })); S.hitI = 0;
  return S;
}

// ---------- events ----------
/** 'hit' is by far the most frequent event, so its objects come from a big ring (safe to hold for dozens of frames) and are capped per step. */
export function evHit(G, x, y, z, dmg, crit, w, boss) {
  const S = G._; if (!boss && !crit && S.hitBudget <= 0) return; S.hitBudget--;
  const h = S.hits[S.hitI]; S.hitI = (S.hitI + 1) % HIT_RING;
  h.x = x; h.y = y; h.z = z; h.dmg = dmg; h.show = dmg * G.dmgScale; h.crit = crit; h.w = w; h.boss = boss; G.events.push(h);
}
export const emit = (G, e) => { G.events.push(e); };
export const shake = (G, a) => { G.events.push({ type: 'shake', a }); };
/** freeze-frame, in REAL seconds. Never stacks past 0.2s. */
export const hitstop = (G, s) => { const S = G._; if (s > S.hitstop) S.hitstop = Math.min(0.2, s); };

/** zones: x,z is the centre (circle/ring) or the START of a line that extends `len` along `ang`. dmg etc. are private. */
export function addZone(G, z) { z.t = z.t || 0; z.r = z.r || 0; z.r2 = z.r2 || 0; z.ang = z.ang || 0; z.len = z.len || 0; z.w = z.w || 0; G.zones.push(z); return z; }
export const filterInPlace = (arr, keep) => { let n = 0; for (let i = 0; i < arr.length; i++) if (keep(arr[i])) arr[n++] = arr[i]; arr.length = n; };

export function inZone(z, x, z0, pad = 0) {
  const dx = x - z.x, dz = z0 - z.z;
  if (z.shape === 'line') { const s = Math.sin(z.ang), c = Math.cos(z.ang), a = dx * s + dz * c, b = dx * c - dz * s; return a > -pad && a < z.len + pad && Math.abs(b) < z.w / 2 + pad; }
  const d = len(dx, dz); return z.shape === 'ring' ? d < z.r + pad && d > z.r2 - pad : d < z.r + pad;
}
