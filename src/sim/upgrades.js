// Level-up cards: generation, applying, and a sensible auto-picker (bot, and default loadouts for mid-game starts).
import { WEAPONS, PASSIVES } from '../core/data.js';
import { emit, shake } from './ctx.js';
import { say, PRI } from './voice.js';
import { applyPassives } from './player.js';

export const MAX_W = 6, MAX_P = 6, OK_LVL = 6; const WID = Object.keys(WEAPONS), PID = Object.keys(PASSIVES);
const has = (p, id) => p.weapons.find((w) => w.id === id);

export function makeChoices(G) {
  const S = G._, p = G.player, r = S.rng, pool = [], cards = [];
  for (const id of WID) { const w = has(p, id); if (w) { if (w.lvl < 5) pool.push({ type: 'weapon', id, lvl: w.lvl + 1, isNew: false, overkill: false, wt: 2.6 + w.lvl * 0.45 }); } else if (p.weapons.length < MAX_W) pool.push({ type: 'weapon', id, lvl: 1, isNew: true, overkill: false, wt: p.weapons.length < 2 + p.level / 7 ? 2.2 : 1 }); }
  for (const id of PID) { const l = p.passives[id] || 0; if (l ? l < PASSIVES[id].max : Object.keys(p.passives).length < MAX_P) pool.push({ type: 'passive', id, lvl: l + 1, isNew: !l, overkill: false, wt: l ? 1.25 : 0.85 }); }
  const oks = p.weapons.filter((w) => w.lvl === 5); if (oks.length) { const w = oks[Math.floor(r() * oks.length)]; cards.push({ type: 'weapon', id: w.id, lvl: OK_LVL, isNew: false, overkill: true }); if (oks.length > 1 && r() < 0.5) { const v = oks.find((q) => q !== w); cards.push({ type: 'weapon', id: v.id, lvl: OK_LVL, isNew: false, overkill: true }); } }
  const draw = (f) => { let sum = 0; for (const c of pool) if (f(c)) sum += c.wt; if (!sum) return false; let q = r() * sum; for (let i = 0; i < pool.length; i++) { if (!f(pool[i])) continue; if ((q -= pool[i].wt) <= 0) { const { wt, ...c } = pool.splice(i, 1)[0]; cards.push(c); return true; } } return false; };
  if (p.level <= 3 && p.weapons.length < 3) draw((c) => c.type === 'weapon' && c.isNew);           // the first few levels always tempt you with something new
  else if (cards.length < 3) draw((c) => c.type === 'weapon' && !c.isNew);                         // after that, always something you already own
  while (cards.length < 3 && draw(() => true)); for (let i = cards.length - 1; i > 0; i--) { const j = r.int(0, i), q = cards[i]; cards[i] = cards[j]; cards[j] = q; }
  return cards;
}

export function applyChoice(G, c, quiet = false) {
  const p = G.player; if (c.type === 'passive') { p.passives[c.id] = c.lvl; applyPassives(G); } else { const w = has(p, c.id); if (w) w.lvl = c.lvl; else p.weapons.push({ id: c.id, lvl: c.lvl, cd: 0.3 }); }
  if (quiet) return; emit(G, { type: 'choose', id: c.id, lvl: c.lvl, overkill: c.overkill }); if (c.overkill) { say(G, 'overkill', PRI.big); shake(G, 0.7); }
}

const TASTE = { needles: 1.1, cats: 1.3, bingo: 1.15, yarn: 1.25, doily: 1.0, teapot: 1.15, handbag: 1.2, dentures: 1.0, fruitcake: 1.25, strongtea: 1.2, cardigan: 1.15, glasses: 0.8, slippers: 0.7, pension: 0.75 };
/** which card would a competent player take? */
export function bestCard(G) {
  const p = G.player; let bi = 0, bs = -1; G.choices.forEach((c, i) => {
    let s = TASTE[c.id] || 1; if (c.overkill) s += 10; else if (c.type === 'weapon') s += c.isNew ? (p.weapons.length < 3 ? 2.2 : p.weapons.length < 5 && p.level > p.weapons.length * 6 ? 1.6 : 0.4) : 0.9 + c.lvl * 0.28; else s += c.id === 'cardigan' && p.hp < p.maxHp * 0.5 ? 1.8 : 0.75;
    if (s > bs) { bs = s; bi = i; } }); return bi;
}
/** play out `n` level-ups instantly (used to give mid-game starts a believable build) */
export function autoBuild(G, n) { for (let i = 0; i < n; i++) { G.choices = makeChoices(G); if (!G.choices.length) break; applyChoice(G, G.choices[bestCard(G)], true); G.player.level++; } G.choices = []; }
