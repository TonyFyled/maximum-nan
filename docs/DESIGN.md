# MAXIMUM NAN: design + engineering contract

**Pitch.** Tuesday, 3:02pm. Nan's tea has gone cold. She gets on her rocket-powered mobility scooter to find who did it. The trail goes: garden gnomes -> London -> the Moon -> the Sun -> The Heat Death of the Universe. After every boss **Nan grows** and the world shrinks around her. Damage numbers scale with her, in real IEEE-754 doubles, until they overflow to INFINITY and finally **NaN** (Not A Normal nan).

**Genre.** Third-person horde/bullet-heaven brawler, WebGL (three.js), one self-contained HTML file, zero downloaded art: all models, textures, VFX, music and SFX are generated in code (voices are pre-rendered mp3).

**Tone.** Deadpan British pensioner + anime finale + Saturday-morning comic. Everything is played completely straight and turned up far too high. When in doubt: bigger, louder, more of it, still READABLE. The joke is always scale versus politeness.

**Look.** Chunky toy-like low-poly, 3-band toon light, thick ink outlines (ink colour #140a1e), saturated colour, HDR glow. Think Splatoon + Katamari + Spider-Verse. Silhouettes must read from the gameplay camera (27 units away, pitched ~53 degrees down). Nan is the most readable thing on screen: hot-pink dressing gown/cardigan, white curlers, cherry-red scooter.
Fonts: Bangers (kinetic shouting), Luckiest Guy (numbers/labels), Bowlby One (heavy titles).
Brand colours: hot pink #ff2e88, tea amber #ffb52e, electric cyan #2ee6ff, acid yellow #ffe600, ink #140a1e, cream #fff6e0.

**Loop.** ~80s of waves per stage -> boss with 5.5s cinematic intro -> bossDie slow-mo -> Nan GROWS (scaleUp 4.2s) -> next stage. 5 stages, ~12-14 min run, then victory, then optional endless "SECOND CUP". Level up -> pick 1 of 3 cards. Weapon level 6 = OVERKILL evolution. Combo -> rank -> MAXIMUM NAN mode. Kettle meter -> ULTIMATE (a colossal teapot in the sky pours a laser of tea on everything).

## Engineering rules (non-negotiable)
1. **Read `src/core/state.js` and `src/core/data.js` first.** They are the contract: `G` (state), `G.events`, `input`, conventions. Never rename IDs. Do not edit files outside the ones you own. If the contract blocks you, work around it and say so in your final report.
2. **Determinism.** No Math.random, Date.now, performance.now, setTimeout or CSS animation in anything that affects a frame. Use `makeRng(seed)`, `view.t` (real seconds), `G.t` (sim seconds, slows in slow-mo). The 4K trailer is rendered offline frame by frame from this same code.
3. **Frame-rate independent.** dt varies (slow-mo, 30-144Hz). Use `damp()`.
4. **No per-frame allocation** in hot paths; pool things. Target 60fps on an integrated GPU, with 500 enemies. Few draw calls: use `Crowd` (render/instanced.js) for anything numerous, `merge()` (render/geo.js) for anything complex.
5. **Fill rate matters** (offline renderer is a CPU): avoid stacks of screen-filling transparent layers.
6. All lit surfaces use `toon()` / `ink()` from render/materials.js so the curved-world bend applies. Custom ShaderMaterials for things in the world must include `BEND_GLSL` + `bend()` and share `U` uniforms. Output LINEAR HDR (post tone-maps; values > 1 will bloom).
7. Must work inside a sandboxed iframe with no network and possibly no localStorage.
8. Models face +Z; angle a = direction (sin a, cos a); `rotation.y = a`.

## Module API
Each `createX(ctx)` gets `ctx = {scene, camera, renderer, U, view, app}` and returns an object with `update(view)` called once per frame.
`view = {G, t, dt, simDt, events[], W, H (HUD canvas px), aspect, trauma, reset (true on first frame of a new run: clear your pools), project(x,y,z,out) -> {x,y,vis} in HUD px, app}`.

## Tools
- `node tools/build.mjs --out <dir>` -> self-contained index.html
- `node tools/shot.mjs --sim '{"stage":1,"startAt":"bossIntro"}' --at 30,120,400 --out .shots/name [--w 1920 --h 1080] [--noui] [--eval 'js']` -> deterministic PNGs of the real game (frame numbers at 60/s, bot playing). A run takes ~2s. **Look at your PNGs with the Read tool, critique them hard, iterate.**
- createSim options: `{seed, stage 0-4, startAt:'title'|'intro'|'playing'|'levelup'|'bossIntro'|'boss'|'scaleUp'|'victory'|'dead', stageT, weapons:[['cats',6],...], passives:{fruitcake:3}, level, ult:0..1, combo, maxNan:secs, god:true, prewarm:secs}`. Until the real sim lands, `src/dev/fakeSim.js` stands in (supports most of these) and fires every event type.
