// MAXIMUM NAN sim: createSim(opts) -> G, stepSim(G, input, dt, realDt), botInput(G). Pure, deterministic, renderer-free.
// dt is already scaled by G.timeScale (main.js does that); realDt is wall time and drives cinematics, voice and the ultimate.
import { createState, emptyInput } from '../core/state.js';
import { STAGES, BOSSES, START_WEAPON, RANKS, WEAPONS, PASSIVES } from '../core/data.js';
import { TAU, clamp } from '../core/rng.js';
import { len, initPriv, emit, shake, hitstop } from './ctx.js';
import { say, hush, updateVoice, PRI } from './voice.js';
import { introCuts } from '../core/introClock.js';
import { updatePlayer, updatePickups, updateUlt, startUlt, applyPassives, refreshMuls, magnetAll } from './player.js';
import { updateCombo, updateBooms, startMaxNan, setRank, healPlayer, xpFor, removeEnemy, killEnemy, addScore, dropPickup } from './combat.js';
import { updateWeapons, updateShots, updateBeams } from './weapons.js';
import { spawnEnemy, updateEnemies, updateEshots, updateHostileBeams, updateZones, clearHostiles } from './enemies.js';
import { makeBoss, updateBoss, updateBossDie } from './bosses.js';
import { resetDirector, updateDirector, populate, popTarget } from './director.js';
import { makeChoices, applyChoice, bestCard, autoBuild } from './upgrades.js';
import { botInput, resetBot } from './bot.js';
export { botInput };

const INTRO = 7, BOSS_DIE = 3.5, SCALE_UP = 4.2, SWAP = 2.0, ARRIVE = 1.15, MAX_SUB = 1 / 45;
const START_LVL = [1, 10, 20, 29, 37];

export function createSim(opts = {}) {
  const o = { startAt: 'playing', ...opts }, stage = clamp(Math.floor(o.stage || 0), 0, 4), G = createState(o.seed ?? 1, stage), S = initPriv(G, o), p = G.player, at = o.startAt;
  G.loop = o.loop || 0; p.face = p.aim = Math.PI * 0.12; p.weapons = [{ id: START_WEAPON, lvl: 1, cd: 0.4 }];
  if (stage > 0 || at === 'victory' || G.loop) autoBuild(G, (G.loop ? 48 : START_LVL[stage]) - 1);                                   // believable build unless told otherwise
  if (o.weapons) p.weapons = o.weapons.filter((w) => WEAPONS[w[0]]).map(([id, lvl]) => ({ id, lvl: clamp(lvl || 1, 1, 6), cd: 0.2 })); if (o.passives) { p.passives = {}; for (const k in o.passives) if (PASSIVES[k]) p.passives[k] = clamp(o.passives[k], 1, PASSIVES[k].max); }
  if (o.level) p.level = o.level; p.xpNext = xpFor(p.level); applyPassives(G); p.hp = p.maxHp;
  if (stage > 0) { const q = STAGES[stage - 1].dmgScale * 1e6; G.score = q * 1.37; G.stats.kills = [0, 700, 2000, 3900, 6200][stage]; G.stats.time = stage * 140; G.combo.best = 412; G.stats.cats = 40 * stage; G.stats.biscuits = 6 * stage; }
  S.crowd = clamp(o.crowd ?? (o.prewarm ? 170 : 0), 0, 480); resetDirector(G); resetBot(G); S.grid.build(G.enemies);

  const midway = ['playing', 'levelup', 'dead'].includes(at); G.stageT = o.stageT ?? (at === 'levelup' ? 30 : at === 'dead' ? 45 : 0);
  if (at === 'boss' || at === 'bossIntro' || at === 'bossDie') { G.stageT = G.stageDef.dur; makeBoss(G); G.events.length = 0; }
  if (midway && (G.stageT > 0 || S.crowd)) { S.dir.piece = 5; S.dir.elite = 6; populate(G, Math.max(S.crowd, Math.min(popTarget(G) * 0.72, 330))); }
  if (o.prewarm && (midway || at === 'boss')) prewarm(G, o.prewarm);
  // state the caller asked for wins over whatever the prewarm did
  if (o.ult != null) p.ult = clamp(o.ult, 0, 1); if (o.combo) { G.combo.n = o.combo; G.combo.t = G.combo.max; G.combo.best = Math.max(G.combo.best, o.combo); let r = 0; while (r < 5 && o.combo >= RANKS[r + 1].n) r++; G.combo.rank = r; G.combo.mult = RANKS[r].mult; } if (o.hp) p.hp = p.maxHp * clamp(o.hp, 0.01, 1);
  G.events.length = 0; S.pending.length = 0; hush(G); S.barkT = 12;
  switch (at) {
    case 'title': titleCrowd(G); setMode(G, 'title'); break;
    case 'levelup': p.level = Math.max(2, p.level); setMode(G, 'levelup'); G.choices = makeChoices(G); emit(G, { type: 'levelup', level: p.level }); break;
    case 'boss': setMode(G, 'playing'); if (!o.prewarm) { G.boss.state = 'idle'; G.boss.t = 0; G.boss.dur = 0.7; } emit(G, { type: 'bossStart', id: G.boss.id }); break;
    case 'bossIntro': enterBossIntro(G); break;
    case 'bossDie': G.boss.hp = 0; G.boss.state = 'idle'; killBoss(G); break;
    case 'scaleUp': G.stage = Math.min(3, stage); G.stageDef = STAGES[G.stage]; enterScaleUp(G); break;
    case 'victory': G.boss = null; G.score = NaN; S.inf = true; G.stats.kills = Math.max(G.stats.kills, 8214); enterVictory(G); break;
    case 'dead': p.hp = 0; enterDead(G); break;
    case 'intro': setMode(G, 'intro'); break;
    default: setMode(G, 'playing'); if (o.stageT == null && !o.prewarm) emit(G, { type: 'stage', stage: G.stage }); if (o.stageT == null && !o.prewarm) { S.introN = 90; openers(G); }
  }
  if (o.maxNan) { startMaxNan(G, o.maxNan); G.combo.n = Math.max(G.combo.n, RANKS[RANKS.length - 1].n); setRank(G, RANKS.length - 1); p.maxNan = o.maxNan; refreshMuls(G); }
  S.pending = G.events.slice(); G.events.length = 0; S.hitstop = 0; G.timeScale = 1;                       // delivered by the first stepSim, so main sees them
  return G;
}
/** bot plays `secs` behind the curtain. Build, level, clock and boss health come out exactly as they went in. */
function prewarm(G, secs) {
  const S = G._, p = G.player, st = G.stageT, build = p.weapons.map((w) => [w, w.lvl]), lvl = p.level, god = S.god, auto = S.autoLevel, b = G.boss, hp = b && b.hp, tm = G.stats.time; G.mode = 'playing'; S.god = true; S.autoLevel = false; S.prewarming = true; if (b) { b.state = 'idle'; b.t = 0; b.dur = 0.5; }
  const n = Math.round(Math.min(secs, 60) * 60); for (let i = 0; i < n; i++) { stepSim(G, botInput(G), 1 / 60, 1 / 60); G.stageT = Math.min(st, G.stageDef.dur - 0.5); if (b) { b.hp = hp; b.phase = 0; } p.ult = Math.min(p.ult, 0.8); if (p.maxNan > 0) { p.maxNan = 0; G.combo.n = 0; } if (G.combo.n > 480) G.combo.n = 480; }
  if (!b && G.enemiesAlive < S.crowd * 0.9) populate(G, S.crowd - G.enemiesAlive); S.grid.build(G.enemies); G.enemiesAlive = S.en.used;                     // whatever the last explosion took is topped straight back up
  S.prewarming = false; S.god = god; S.autoLevel = auto; G.stageT = st; p.level = lvl; p.xpNext = xpFor(lvl); p.xp = Math.floor(p.xpNext * 0.4); p.hp = p.maxHp; p.inv = 0; for (const [w, l] of build) w.lvl = l; G.pendingLevels = 0; G.stats.time = tm + secs; G.mode = 'title'; if (G.stageDef.id === 'universe') G.dmgScale = STAGES[G.stage].dmgScale;
}
function titleCrowd(G) { const S = G._; for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU + S.rng.range(-0.05, 0.05), r = 14.5 + (i % 4) * 2.6 + S.rng() * 1.4, e = spawnEnemy(G, G.stageDef.foes[0], Math.sin(a) * r, Math.cos(a) * r); if (e) { e.spawnT = 1; e.t = S.rng() * 9; } } G.enemiesAlive = 44; }

/** a welcoming committee, so the first shot of a run already has something to hit */
function openers(G) { const S = G._, p = G.player, n = G.stage ? 40 : 20; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, r = 15 + (i % 3) * 2.2; spawnEnemy(G, G.stageDef.foes[0], p.x + Math.sin(a) * r, p.z + Math.cos(a) * r); } }

function setMode(G, m) { const prev = G.mode; G.mode = m; G.modeT = 0; emit(G, { type: 'mode', mode: m, prev }); }

// ---------- transitions ----------
function startPlaying(G, announce) { const S = G._; setMode(G, 'playing'); if (announce) { emit(G, { type: 'stage', stage: G.stage }); hush(G); S.introN = 0; say(G, 'stage' + G.stage, PRI.cine); } }
function enterBossIntro(G) { const S = G._; hush(G); S.introN = 0; G.zones.length = 0; clearHostiles(G); if (!G.boss) makeBoss(G); else emit(G, { type: 'bossIntro', id: G.boss.id }); setMode(G, 'bossIntro'); G.boss.state = 'enter'; G.boss.t = 0; G.boss.dur = introCuts(G.boss.id)[3]; G.player.vx = G.player.vz = 0; }
function endBossIntro(G, skipped) { const b = G.boss; setMode(G, 'playing'); b.state = 'idle'; b.t = 0; b.dur = 0.9; b.wind = 0; if (skipped) hush(G); emit(G, { type: 'bossStart', id: b.id }); shake(G, 0.5); G.player.inv = Math.max(G.player.inv, 1.2); if (G.combo.n) G.combo.t = G.combo.max; }
function killBoss(G) {
  const S = G._, b = G.boss, p = G.player; b.hp = 0; b.state = 'die'; b.t = 0; b.dur = BOSS_DIE; b.wind = 0; clearHostiles(G); S.dieT = 0; S.dieBig = false; S.introN = 0; hitstop(G, 0.2); emit(G, { type: 'bossDie', id: b.id, x: b.x, y: b.y, z: b.z });
  addScore(G, 5000 * (G.stage + 1) * G.dmgScale * (1 + G.loop)); for (let i = 0; i < 22; i++) dropPickup(G, 'xpBig', b.x, b.z, Math.ceil((p.xpNext * 1.15) / 22), 14); if (p.ultT > 0) { p.ultT = 0; emit(G, { type: 'ultEnd' }); } setMode(G, 'bossDie');
}
function enterScaleUp(G) { const S = G._; for (const k of G.pickups) if (k.alive && k.kind.startsWith('xp')) { G.player.xp = Math.min(G.player.xp + k.v * S.xpMul, G.player.xpNext * 2.2); S.pk.give(k); } G.boss = null; S.swapped = false; S.introN = 0; setMode(G, 'scaleUp'); emit(G, { type: 'scaleUp', from: G.stage, to: G.stage + 1 }); shake(G, 0.4); }
function wipeField(G) { const S = G._; for (const e of G.enemies) removeEnemy(G, e); S.sh.clear(); S.es.clear(); S.pk.clear(); G.beams.length = 0; G.zones.length = 0; S.booms.length = 0; G.enemiesAlive = 0; S.grid.build(G.enemies); }
function enterStage(G, s) { const S = G._, p = G.player; wipeField(G); G.stage = s; G.stageDef = STAGES[s]; G.dmgScale = G.stageDef.dmgScale; G.stageT = 0; G.arenaR = 60; S.arrive = 0; S.inf = false; S.addBurst = 0; resetDirector(G); healPlayer(G, p.maxHp); S.heat *= 0.7; emit(G, { type: 'stage', stage: s }); }
function enterVictory(G) { const S = G._; wipeField(G); G.boss = null; S.introN = 0; G.player.vx = G.player.vz = 0; setMode(G, 'victory'); emit(G, { type: 'victory' }); }
function enterDead(G) { hush(G); G.player.hp = 0; G.player.vx *= 0.3; G.player.vz *= 0.3; G.player.maxNan = 0; clearHostiles(G); emit(G, { type: 'dead' }); setMode(G, 'dead'); say(G, 'dead', PRI.cine); shake(G, 0.6); }

/** fire timed voice cues once each: list = [[modeT, lineId], ...]; S.introN is the cursor */
function cues(G, list) { const S = G._; while (S.introN < list.length && G.modeT >= list[S.introN][0]) say(G, list[S.introN++][1], PRI.cine); }

// ---------- the step ----------
export function stepSim(G, input, dt, realDt = dt) {
  const S = G._, ev = G.events, p = G.player; ev.length = 0; if (S.pending.length) { for (const e of S.pending) ev.push(e); S.pending.length = 0; }
  if (!(dt >= 0)) dt = 0; G.dt = 0; G.modeT += realDt; S.hitBudget = 110; updateVoice(G, realDt); let base = 1;
  switch (G.mode) {
    case 'title': G.t += dt; G.dt = dt; for (const e of G.enemies) if (e.alive) e.t += dt; cues(G, [[0.7, 'title']]); break;
    case 'intro': {
      cues(G, [[0.45, 'intro1'], [2.75, 'intro2'], [4.7, 'intro3']]); G.dt = dt; G.t += dt; const want = Math.floor(clamp((G.modeT - 5.2) / 1.2, 0, 1) * 30);
      while (S.introPop === undefined || S.introPop < want) { const i = (S.introPop = (S.introPop ?? -1) + 1); if (!i) continue; const a = i * 2.39996, r = 15 + (i % 3) * 2.4; spawnEnemy(G, G.stageDef.foes[0], p.x + Math.sin(a) * r, p.z + Math.cos(a) * r); }   // they pop up behind her, one by one
      for (const e of G.enemies) if (e.alive) { e.t += dt; e.spawnT = Math.min(1, e.spawnT + dt * 3); } if (G.modeT >= INTRO || (input.skip && G.modeT > 0.25)) startPlaying(G, true); break;
    }
    case 'levelup': if (!G.choices.length || (input.pick >= 0 && input.pick < G.choices.length)) { if (G.choices.length) applyChoice(G, G.choices[input.pick]); G.choices = []; G.pendingLevels = Math.max(0, G.pendingLevels - 1); S.lvlGap = 0.45; p.inv = Math.max(p.inv, 0.5); setMode(G, 'playing'); } base = 0.02; break;
    case 'bossIntro': { const b = G.boss; b.t += realDt; b.rot = Math.atan2(p.x - b.x, p.z - b.z); p.face = p.aim = Math.atan2(b.x - p.x, b.z - p.z); const cut = introCuts(b.id); cues(G, [[0.2, 'b_' + b.id], [cut[1], 'v_' + b.id], [cut[2], 'n_' + b.id]]); if (G.modeT >= cut[3]) endBossIntro(G); else if (input.skip && G.modeT > 0.3) endBossIntro(G, true); break; }
    case 'bossDie': {
      base = clamp(0.18 + Math.max(0, G.modeT - 1.6) * 0.35, 0.18, 0.8); G.dt = dt; G.t += dt; const final = G.boss.id === 'heatdeath'; if (!final) cues(G, [[1.3, 'k_' + G.boss.id]]); else cues(G, [[2.35, 'k_heatdeath']]);
      updateBossDie(G, realDt); magnetAll(G); const q = { ...emptyInput(), mx: input.mx * 0.5, mz: input.mz * 0.5 }; updatePlayer(G, q, dt); updateEnemies(G, dt); S.grid.build(G.enemies); updateShots(G, dt); updateBeams(G, dt); updateBooms(G, dt); updatePickups(G, dt);
      if (G.modeT >= BOSS_DIE) { if (G.stage >= 4) enterVictory(G); else enterScaleUp(G); } break;
    }
    case 'scaleUp': {
      cues(G, [[0.35, 'grow' + (S.swapped ? G.stage : G.stage + 1)], [2.35, 'stage' + (S.swapped ? G.stage : G.stage + 1)]]); if (!S.swapped && G.modeT >= SWAP) { S.swapped = true; enterStage(G, G.stage + 1); }
      if (G.modeT >= SCALE_UP) { setMode(G, 'playing'); p.inv = Math.max(p.inv, 1.5); } break;
    }
    case 'dead': base = G.modeT < 1.4 ? 0.25 : 0.6; G.dt = dt; G.t += dt; p.hurtT += dt; p.vx *= Math.exp(-3 * dt); p.vz *= Math.exp(-3 * dt); p.x += p.vx * dt; p.z += p.vz * dt; updateEnemies(G, dt); S.grid.separate(G.enemies, Math.min(0.5, dt * 13)); S.grid.build(G.enemies); updateEshots(G, dt); break;
    case 'victory': G.t += dt; G.dt = dt; cues(G, [[1.9, 'end1'], [4.3, 'end2'], [6.6, 'end3']]); if (input.skip && G.modeT > 8) secondCup(G); break;
    case 'playing': {
      const n = Math.max(1, Math.min(4, Math.ceil(dt / MAX_SUB))), h = dt / n; G.dt = dt; if (dt > 0) for (let i = 0; i < n && G.mode === 'playing'; i++) step(G, i ? noEdges(S, input) : input, h, realDt / n); else updateUlt(G, realDt);
      if (p.ultT > 0) { const q = 4.2 - p.ultT; if (q < 0.7) base = 0.25; else if (q < 0.9) base = 0.6; } break;
    }
  }
  if (S.hitstop > 0) { S.hitstop -= realDt; base = Math.min(base, 0.06); } G.timeScale = base;
}
function noEdges(S, i) { const q = S.inp2 || (S.inp2 = emptyInput()); q.mx = i.mx; q.mz = i.mz; q.aim = i.aim; return q; }

function secondCup(G) { const S = G._, p = G.player; hush(G); G.loop++; S.heat = clamp(S.heat, 0.5, 1.5); p.hp = p.maxHp; p.ult = 1; G.boss = null; enterStage(G, 0); S.introN = 0; setMode(G, 'playing'); p.inv = 2; say(G, 'stage0', PRI.cine); }

function step(G, input, dt, rdt) {
  const S = G._, p = G.player, E = G.enemies; S.frame++; G.t += dt; G.stats.time += dt; if (!G.boss && S.arrive <= 0) G.stageT += dt; refreshMuls(G);
  if (S.introN === 90) { S.introN = 0; say(G, 'stage' + G.stage, PRI.big); }
  updatePlayer(G, input, dt); if (input.ult && p.ult >= 1 && p.ultT <= 0) startUlt(G);
  if (S.arrive <= 0) updateDirector(G, dt); updateEnemies(G, dt); if (S.frame & 1) S.grid.separate(E, Math.min(0.5, dt * 26)); S.grid.build(E); if (G.mode !== 'playing') return;
  updateWeapons(G, dt); updateShots(G, dt); updateBeams(G, dt); updateBooms(G, dt); updateHostileBeams(G, dt); updateEshots(G, dt); updateZones(G, dt); updateBoss(G, dt); updateUlt(G, rdt); updatePickups(G, dt); updateCombo(G, dt);
  let n = 0; for (let i = 0; i < E.length; i++) if (E[i].alive) n++; G.enemiesAlive = n;
  // ---- transitions, most urgent first ----
  if (p.hp <= 0) return enterDead(G);
  if (G.boss) { if (G.boss.hp <= 0) return killBoss(G); }
  else if (S.arrive > 0) {                                                                 // something enormous is landing: its shockwave clears the lawn
    S.arrive -= dt; const wr = (1 - S.arrive / ARRIVE) * 75; let k = 9; for (let i = 0; i < E.length && k > 0; i++) { const e = E[i]; if (e.alive && len(e.x - p.x, e.z - p.z) < wr) { k--; killEnemy(G, e, 'boss'); } } if (G.combo.n) G.combo.t = G.combo.max;
    if (S.arrive <= 0) { S.arrive = 1e-6; if (G.pendingLevels === 0) { S.arrive = 0; for (const e of E) removeEnemy(G, e); magnetAll(G); return enterBossIntro(G); } }
  } else if (G.stageT >= G.stageDef.dur && p.ultT <= 0 && p.dash.t <= 0) { S.arrive = ARRIVE; clearHostiles(G); shake(G, 0.7); emit(G, { type: 'slam', x: p.x, z: p.z, r: 26 }); magnetAll(G); }
  if (S.lvlGap > 0) S.lvlGap -= dt;
  if (G.pendingLevels > 0 && p.ultT <= 0 && S.lvlGap <= 0 && p.dash.t <= 0) {
    const c = makeChoices(G); if (!c.length) { G.pendingLevels = 0; healPlayer(G, p.maxHp * 0.25); p.ult = Math.min(1, p.ult + 0.15); return; }   // fully built: levels become tea instead
    G.choices = c; healPlayer(G, p.maxHp * 0.08); emit(G, { type: 'levelup', level: p.level }); setMode(G, 'levelup');
  }
}
