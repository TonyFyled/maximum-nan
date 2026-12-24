// Single source of truth shared by sim, renderers, UI and audio. IDs here are the contract.
// The sim owner may tune NUMBERS; nobody renames IDs.

export const ARENA_R = 60;          // playable circle radius, world units. Same in every stage: Nan "grows", the world shrinks.
export const NAN_H = 2.6;           // Nan (on her scooter) is ~2.6 units tall in every stage.
export const MAX_ENEMIES = 520, MAX_SHOTS = 700, MAX_ESHOTS = 500, MAX_PICKUPS = 500;

// arch: swarmer (runs at you) | flyer (fast, weaves, y>0) | ranged (keeps distance, fires eshots) | charger (telegraph then dash) | tank (slow, fat) | puller (drags Nan in)
export const ENEMIES = {
  // stage 0
  gnome:     { name: 'Gnome',            arch: 'swarmer', r: 0.7, hp: 14,  spd: 6.5, dmg: 5,  xp: 1, y: 0 },
  pigeon:    { name: 'Pigeon',           arch: 'flyer',   r: 0.6, hp: 9, spd: 10,  dmg: 3,  xp: 1, y: 1.6 },
  flamingo:  { name: 'Lawn Flamingo',    arch: 'charger', r: 0.9, hp: 40,  spd: 5,   dmg: 12, xp: 3, y: 0 },
  bin:       { name: 'Wheelie Bin',      arch: 'tank',    r: 1.4, hp: 170, spd: 3,   dmg: 15, xp: 8, y: 0 },
  // stage 1
  taxi:      { name: 'Black Cab',        arch: 'swarmer', r: 0.8, hp: 530, spd: 8,   dmg: 7,  xp: 1, y: 0 },
  heli:      { name: 'News Helicopter',  arch: 'flyer',   r: 0.9, hp: 570, spd: 9,   dmg: 6,  xp: 2, y: 3.2 },
  tank:      { name: 'Actual Tank',      arch: 'ranged',  r: 1.3, hp: 2270, spd: 3.5, dmg: 12, xp: 5, y: 0 },
  bus:       { name: 'Double Decker',    arch: 'charger', r: 1.7, hp: 4460, spd: 4,   dmg: 20, xp: 8, y: 0 },
  // stage 2
  alien:     { name: 'Opportunist Alien',arch: 'swarmer', r: 0.7, hp: 960, spd: 8,   dmg: 8,  xp: 1, y: 0 },
  ufo:       { name: 'UFO',              arch: 'ranged',  r: 1.3, hp: 2400, spd: 6,   dmg: 11, xp: 4, y: 3 },
  satellite: { name: 'Rogue Satellite',  arch: 'flyer',   r: 1.0, hp: 1260, spd: 9,   dmg: 9,  xp: 3, y: 2.4 },
  asteroid:  { name: 'Asteroid',         arch: 'charger', r: 1.7, hp: 7200, spd: 5,   dmg: 22, xp: 9, y: 0.8 },
  // stage 3
  imp:       { name: 'Solar Imp',        arch: 'swarmer', r: 0.7, hp: 2400, spd: 9,   dmg: 9,  xp: 1, y: 0.4 },
  comet:     { name: 'Comet',            arch: 'charger', r: 1.0, hp: 4500, spd: 7,   dmg: 16, xp: 4, y: 1.0 },
  planetoid: { name: 'Angry Planet',     arch: 'tank',    r: 2.0, hp: 21000, spd: 3.5, dmg: 24, xp: 12, y: 1.4 },
  sunspot:   { name: 'Sunspot',          arch: 'ranged',  r: 1.1, hp: 5700, spd: 5,   dmg: 13, xp: 5, y: 1.2 },
  // stage 4
  wisp:      { name: 'Entropy Wisp',     arch: 'swarmer', r: 0.7, hp: 3900, spd: 9.5, dmg: 10, xp: 1, y: 0.8 },
  galaxy:    { name: 'Spiral Galaxy',    arch: 'charger', r: 1.6, hp: 15000, spd: 6,   dmg: 20, xp: 7, y: 1.0 },
  blackhole: { name: 'Black Hole',       arch: 'puller',  r: 1.6, hp: 27000, spd: 2.5, dmg: 25, xp: 14, y: 1.6 },
  quasar:    { name: 'Quasar',           arch: 'ranged',  r: 1.2, hp: 9600, spd: 5,   dmg: 15, xp: 6, y: 1.6 },
};

// dmgScale: on-screen damage/score multiplier. Real IEEE-754 doubles: stage 4 genuinely overflows to Infinity, then NaN.
export const STAGES = [
  { id: 'culdesac', name: 'THE CUL-DE-SAC',   sub: 'Tuesday. 3:02pm.',              scale: 'NAN HEIGHT: 5 FT 1',              dmgScale: 1,     foes: ['gnome','pigeon','flamingo','bin'],        boss: 'gnomezilla', dur: 80, bend: 0.0012, music: 0 },
  { id: 'city',     name: 'CENTRAL LONDON',   sub: 'Nan has outgrown the postcode.', scale: 'NAN HEIGHT: 900 FT',              dmgScale: 1e6,   foes: ['taxi','heli','tank','bus'],               boss: 'benjamin',   dur: 85, bend: 0.0028, music: 1 },
  { id: 'earth',    name: 'PLANET EARTH',     sub: 'Nan is visible from space. Nan is also in space.', scale: 'NAN HEIGHT: 4,000 MILES', dmgScale: 1e21, foes: ['alien','ufo','satellite','asteroid'], boss: 'moon', dur: 85, bend: 0.0075, music: 2 },
  { id: 'solar',    name: 'THE SOLAR SYSTEM', sub: 'She is wearing Saturn as a hat.', scale: 'NAN HEIGHT: 6 LIGHT-MINUTES',    dmgScale: 1e80,  foes: ['imp','comet','planetoid','sunspot'],      boss: 'sun',        dur: 85, bend: 0.0020, music: 3 },
  { id: 'universe', name: 'EVERYTHING',       sub: 'There is nowhere left to park.',  scale: 'NAN HEIGHT: YES',                dmgScale: 1e200, foes: ['wisp','galaxy','blackhole','quasar'],     boss: 'heatdeath',  dur: 85, bend: 0.0008, music: 4 },
];

// attacks: names used in G.boss.state while attacking. h = visual height, r = collision radius
export const BOSSES = {
  gnomezilla: { name: 'GNOMEZILLA',     title: 'LORD OF THE LAWN',               hp: 50000,  r: 4.5, h: 16, y: 0,  attacks: ['stomp','rod','gnomes'] },
  benjamin:   { name: 'BIG BENJAMIN',   title: 'HE KNOWS WHAT TIME IT IS',       hp: 340000, r: 4.5, h: 22, y: 0,  attacks: ['hands','bong','charge'] },
  moon:       { name: 'THE MOON',       title: 'SICK OF YOUR TIDES',             hp: 700000, r: 7,   h: 16, y: 8,  attacks: ['bite','tides','craters'] },
  sun:        { name: 'THE SUN',        title: 'LOCAL STAR. GLOBAL MENACE.',     hp: 1300000, r: 8,   h: 20, y: 10, attacks: ['flare','spots','shades'] },
  heatdeath:  { name: 'THE HEAT DEATH OF THE UNIVERSE', title: 'IT MADE YOUR TEA GO COLD', hp: 2300000, r: 8, h: 26, y: 11, attacks: ['freeze','entropy','collapse'] },
};

// Weapons level 1..5, then level 6 = OVERKILL form. shotKinds = G.shots[].kind values this weapon spawns.
export const WEAPONS = {
  needles:  { name: 'KNITTING NEEDLES',             ok: 'KNITTED APOCALYPSE', icon: 'needles',  desc: 'Homing. Pointy. Hand-washed.',              color: '#ff5fa2', shotKinds: ['needle'] },
  teapot:   { name: 'TEAPOT OF MASS DESTRUCTION',   ok: 'BOILING POINT',      icon: 'teapot',   desc: 'A laser, but it is Earl Grey.',             color: '#ffb52e', shotKinds: [] },          // uses G.beams kind 'tea'
  handbag:  { name: 'THE HANDBAG',                  ok: 'EXCESS BAGGAGE',     icon: 'handbag',  desc: 'Orbits. Contains a brick, and some mints.',  color: '#b05cff', shotKinds: ['handbag'] },
  cats:     { name: 'CRUISE MITTENS',               ok: 'CATASTROPHE',        icon: 'cats',     desc: 'Heat-seeking cats. They land on their feet.',color: '#ff8a3c', shotKinds: ['cat'] },
  dentures: { name: 'FALSE TEETH, REAL PAIN',       ok: 'JAWS OF STRIFE',     icon: 'dentures', desc: 'Bounce between enemies, chattering.',        color: '#7df0e8', shotKinds: ['denture'] },
  doily:    { name: 'DOILY OF DOOM',                ok: 'THE LACERATOR',      icon: 'doily',    desc: 'Boomerang. Frilly. Surgical.',               color: '#fff3d6', shotKinds: ['doily'] },
  bingo:    { name: 'ORBITAL BINGO',                ok: 'FULL HOUSE',         icon: 'bingo',    desc: 'Two fat ladies, one satellite.',             color: '#4de06a', shotKinds: [] },          // telegraphs via G.zones kind 'bingo', then 'strike' events
  yarn:     { name: 'UNRAVELLING',                  ok: 'STRING THEORY',      icon: 'yarn',     desc: 'Chain lightning. Merino blend.',             color: '#59a8ff', shotKinds: [] },          // 'zap' events
};
export const PASSIVES = {
  fruitcake: { name: 'FRUITCAKE',        icon: 'fruitcake', desc: '+20% damage. Baked in 1987.',              max: 5, color: '#c96f3b' },
  strongtea: { name: 'STRONG TEA',       icon: 'strongtea', desc: '+14% attack speed. Spoon stands up in it.', max: 5, color: '#d98a2b' },
  slippers:  { name: 'SENSIBLE SLIPPERS',icon: 'slippers',  desc: '+10% speed, faster boost.',                max: 5, color: '#ff7ab8' },
  cardigan:  { name: 'THICK CARDIGAN',   icon: 'cardigan',  desc: '+25 max HP, takes the edge off.',           max: 5, color: '#8bd450' },
  glasses:   { name: 'READING GLASSES',  icon: 'glasses',   desc: '+10% crit. She can see you now.',           max: 5, color: '#6fd3ff' },
  pension:   { name: 'STATE PENSION',    icon: 'pension',   desc: '+15% XP, wider pickup radius.',             max: 5, color: '#ffe14d' },
};
export const START_WEAPON = 'needles';

// Combo ranks. n = combo needed. mult = damage multiplier. The last rank triggers MAXIMUM NAN mode (G.player.maxNan > 0).
export const RANKS = [
  { name: '',                              n: 0,   mult: 1.0,  color: '#ffffff' },
  { name: 'TUTTING',                       n: 25,  mult: 1.1,  color: '#9ff0ff' },
  { name: 'A BIT CROSS',                   n: 80,  mult: 1.2,  color: '#7dff8a' },
  { name: 'FULL-NAMING YOU',               n: 180, mult: 1.35, color: '#ffe14d' },
  { name: 'LIVID',                         n: 320, mult: 1.5,  color: '#ff9a2e' },
  { name: 'NOT ANGRY, JUST DISAPPOINTED',  n: 520, mult: 1.75, color: '#ff4d4d' },
  { name: 'MAXIMUM NAN',                   n: 800, mult: 2.5,  color: '#ff3df2' },
];
// Ultimate title per stage (event 'ult' carries variant = stage index)
export const ULTS = ['TEA TIME', 'HIGH TEA', 'EARL GREY GOOSE', 'SOLAR STEEP', 'THE LAST CUPPA'];

// kinds used elsewhere
export const ESHOT_KINDS = ['shell', 'plasma', 'ember', 'quark', 'numeral', 'rock', 'fireball', 'shard'];  // tank, ufo, sunspot, quasar, benjamin, moon, sun, heatdeath
export const PICKUP_KINDS = ['xp', 'xpBig', 'biscuit', 'magnet'];  // biscuit heals
export const ZONE_KINDS = ['danger', 'bingo', 'pull'];             // red telegraph | green player bingo cell | black hole field
