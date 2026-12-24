// THE CONTRACT. `G` is the whole game: a plain object produced by src/sim, read (never written) by render/ui/audio.
// Conventions: ground plane is XZ, y is up. An angle `a` means direction (x: sin a, z: cos a), so a model that faces +Z uses rotation.y = a.
// Units: world units / seconds / radians. Everything is dt-driven; slow-motion = smaller dt.
import { MAX_ENEMIES, MAX_SHOTS, MAX_ESHOTS, MAX_PICKUPS, STAGES } from './data.js';

const pool = (n, mk) => Array.from({ length: n }, (_, i) => ({ alive: false, slot: i, ...mk() }));

export function createState(seed = 1, stage = 0) {
  return {
    seed, t: 0, dt: 0,
    // mode: 'title' (attract: sim idles) | 'intro' (cold open) | 'playing' | 'levelup' (sim frozen, G.choices set) | 'bossIntro' (sim frozen, cinematic)
    //     | 'bossDie' (slow-mo explosion) | 'scaleUp' (Nan grows, stage swap happens at modeT >= 2.0) | 'dead' | 'victory'
    mode: 'title', modeT: 0,          // seconds since mode began (REAL seconds: keeps advancing while sim is frozen)
    stage, stageT: 0, stageDef: STAGES[stage], loop: 0,   // loop: 0 first run, 1+ = "SECOND CUP" endless
    timeScale: 1,                     // sim's requested slow-mo / hitstop. main.js multiplies dt by it before stepSim
    player: {
      x: 0, y: 0, z: 0, vx: 0, vz: 0,
      face: 0,                        // direction the scooter points (follows movement)
      aim: 0,                         // direction Nan's torso/weapons point
      hp: 100, maxHp: 100, inv: 0,    // inv: seconds of invulnerability left
      hurtT: 9, shootT: 9,            // seconds since last hurt / shot (animation)
      dash: { t: 0, cd: 0, max: 1.6, ang: 0 },  // t>0 while boosting; cd counts down to 0 = ready; max = full cooldown
      level: 1, xp: 0, xpNext: 8,
      ult: 0,                         // 0..1 kettle meter
      ultT: 0, ultVariant: 0,         // ultT>0 while the ultimate plays (counts down from ULT_DUR)
      maxNan: 0,                      // >0: seconds of MAXIMUM NAN mode left
      weapons: [],                    // [{id, lvl (1..6), cd, ...private}]   lvl 6 = OVERKILL form
      passives: {},                   // {fruitcake: 2, ...}
    },
    enemies: pool(MAX_ENEMIES, () => ({
      type: 'gnome', uid: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, rot: 0, hp: 1, maxHp: 1, r: 1,
      scale: 1,                       // 1 normal, ~1.8 elite
      elite: false, flash: 0,         // flash: 1 -> 0 on hit (white flash)
      t: 0, state: '',                // '' | 'windup' | 'charge' | 'fire'   (archetype animation hints), t = age in seconds
      spawnT: 0,                      // 0 -> 1 pop-in progress
    })),
    shots: pool(MAX_SHOTS, () => ({ kind: 'needle', x: 0, y: 1.4, z: 0, vx: 0, vz: 0, rot: 0, r: 0.4, life: 1, t: 0, scale: 1, ok: false })),   // ok = from an OVERKILL weapon
    eshots: pool(MAX_ESHOTS, () => ({ kind: 'plasma', x: 0, y: 1.4, z: 0, vx: 0, vz: 0, rot: 0, r: 0.4, life: 1, t: 0, scale: 1 })),
    pickups: pool(MAX_PICKUPS, () => ({ kind: 'xp', x: 0, y: 0.6, z: 0, t: 0, mag: false })),
    beams: [],                        // [{kind:'tea'|'flare'|'shades'|'quasar', x, y, z, ang, len, w, t, dur, hostile, ok}]  rebuilt/persisted by sim; w = full width
    zones: [],                        // [{kind:'danger'|'bingo'|'pull', shape:'circle'|'line'|'ring', x, z, r, r2 (ring inner), ang, len, w, t, dur}]  t/dur = telegraph progress, effect lands at t>=dur
    boss: null,                       // {id, x, y, z, rot, hp, maxHp, phase (0..2), state: 'enter'|'idle'|'move'|'stagger'|'die'|<attack name>, t (secs in state), dur (state length), wind (0..1 wind-up progress, 1 while active), flash, r, h, seed}
    arenaR: 60,                       // may shrink in the last boss fight
    combo: { n: 0, t: 0, max: 3, rank: 0, mult: 1, best: 0 },   // t: secs until combo drops
    score: 0, dmgScale: STAGES[stage].dmgScale,                 // displayed damage = event.dmg * G.dmgScale (event 'hit' already carries .show)
    choices: [],                      // levelup cards: [{type:'weapon'|'passive', id, lvl (level you would get), isNew, overkill}]
    pendingLevels: 0,
    stats: { kills: 0, dmg: 0, time: 0, biscuits: 0, cats: 0, dashKills: 0 },
    say: null,                        // current line {id, who, text, t, dur}
    enemiesAlive: 0,
    events: [],                       // everything that happened during THIS stepSim call. Cleared at the start of the next one.
  };
}
export const ULT_DUR = 4.2;

/* EVENTS  (type + payload). Positions are world coords.
 flow:   {type:'mode', mode, prev} {type:'stage', stage} {type:'bossIntro', id} {type:'bossStart', id} {type:'bossPhase', id, phase}
         {type:'bossAttack', id, attack} {type:'bossDie', id, x, y, z} {type:'scaleUp', from, to} {type:'dead'} {type:'victory'}
         {type:'overflow', to:'INFINITY'|'NaN'}
 combat: {type:'shoot', w, x, z, ang, ok} {type:'hit', x,y,z, dmg, show (scaled number for display), crit, w, boss:bool}
         {type:'kill', x,y,z, etype, elite, w, r} {type:'explode', x,y,z, r, kind:'cat'|'shell'|'elite'|'bossPart'|'ult'}
         {type:'zap', pts:[[x,y,z],...], ok} {type:'bingo', cells:[{x,z,r}]} {type:'strike', x,z,r, ok} {type:'bounce', x,y,z}
         {type:'slam', x,z,r} (ground shockwave) {type:'eshoot', kind,x,z}
 player: {type:'hurt', dmg} {type:'heal', amt} {type:'dash', x,z,ang} {type:'dashHit', x,z} {type:'pickup', kind,x,y,z}
         {type:'levelup', level} {type:'choose', id, lvl, overkill} {type:'rank', rank, name, up:bool} {type:'maxNan', on:bool}
         {type:'ult', variant} {type:'ultHit', x,z} {type:'ultEnd'}
 misc:   {type:'say', id, who, text, dur} {type:'shake', a (0..1)} {type:'ui', a:'move'|'select'|'back'|'deny'} (ui events are pushed by main from the UI)
*/

/* INPUT  passed to stepSim(G, input, dt)
 { mx, mz: -1..1 movement (world axes, +z is toward the camera), aim: angle|null (null = auto-aim nearest), dash: bool (edge), ult: bool (edge), pick: -1|0|1|2 (levelup card), skip: bool (edge: skip cinematic) } */
export const emptyInput = () => ({ mx: 0, mz: 0, aim: null, dash: false, ult: false, pick: -1, skip: false });
