// The trailer's edit decision list. Every shot is the REAL game, seeded and bot-played, rendered offline frame by frame.
//  sim:   createSim options.   pre: frames simulated before the shot starts (not rendered).   dur: seconds on screen.
//  cards: overlay text drawn by tools/trailer/page.js   [{at, dur, kind, text, sub}] (seconds within the shot)
//  music/intensity: overrides for the offline audio mix.   say: extra voice lines [{at, id}]   mute: event types left out of the audio.
//  acts: [{at, input}] scripted inputs.   setup: JS run once with `g` (window.__game).   each: JS run every frame with (g, t, inp).   speed: playback rate.
import { introCuts } from '../../src/core/introClock.js';
export const FPS = 60;
// boss intros: `whole` runs all three lines, `beat` starts exactly on the boss's own close-up and leaves before Nan replies
const fr = (t) => Math.floor(t * FPS + 1e-6) + 1;                  // first frame strictly past t
const whole = (id) => ({ dur: (fr(introCuts(id)[3]) - 2) / FPS });
const beat = (id) => ({ pre: fr(introCuts(id)[1]) - 1, dur: (fr(introCuts(id)[2]) - fr(introCuts(id)[1]) - 1) / FPS });
const boss = (a) => `const b=g.app.G.boss,p=g.app.G.player;b.x=0;b.z=-13;p.x=2;p.z=9;b.bag=['${a}'];b.state='idle';b.t=0;b.dur=0.05;`;
// Nan strafes on the near side so the boss's face stays on camera
const south = (x = 2.2) => `const G=g.app.G,b=G.boss,p=G.player;if(b&&G.mode==='playing'){inp.mz=Math.max(-1,Math.min(1,(b.z+20-p.z)*0.25));inp.mx=Math.sin(t*${x}+0.6);}`;
const G = { god: true, autoLevel: false };
export const SHOTS = [
  // ---- cold open: silence, tea, menace
  { id: '01-cold', sim: { seed: 7, startAt: 'intro', stage: 0 }, dur: 6.9, fadeIn: 0.5, music: 'intro', intensity: 0 },
  { id: '02-card1', sim: { seed: 7, startAt: 'title' }, dur: 1.5, say: [{ at: 0.05, id: 'tr1' }], mute: ['say'], music: 'none', intensity: 0.4, cards: [{ at: 0, dur: 1.5, kind: 'black', text: 'THIS TUESDAY', size: 230 }] },
  { id: '03-gnomes', sim: { ...G, seed: 11, stage: 0, startAt: 'playing', crowd: 240, stageT: 60, prewarm: 9, weapons: [['needles', 4], ['handbag', 4]] }, pre: 45, dur: 1.4, mute: ['say'], music: 'stage0:A', intensity: 0.7 },
  { id: '04-card2', sim: { seed: 7, startAt: 'title' }, dur: 2.1, say: [{ at: 0.05, id: 'tr2' }], mute: ['say'], music: 'stage0:A', intensity: 0.4, cards: [{ at: 0, dur: 2.1, kind: 'black', text: "ONE WOMAN'S TEA|WENT COLD", size: 190, fills: ['#fff6e0', '#2ee6ff'] }] },
  { id: '05-city0', sim: { ...G, seed: 5, stage: 1, startAt: 'playing', crowd: 260, stageT: 60, prewarm: 9, weapons: [['teapot', 5], ['doily', 4]] }, pre: 45, dur: 1.4, mute: ['say'], music: 'stage0:A', intensity: 0.8 },
  { id: '06-card3', sim: { seed: 7, startAt: 'title' }, dur: 2.4, say: [{ at: 0.05, id: 'tr3' }], mute: ['say'], music: 'none', intensity: 0.5, cards: [{ at: 0, dur: 2.4, kind: 'black', text: 'THE UNIVERSE|WILL PAY', size: 220, fills: ['#fff6e0', '#ff2e88'] }] },
  { id: '07-title', sim: { seed: 7, startAt: 'title' }, dur: 2.6, say: [{ at: 0.1, id: 'title' }], mute: ['say'], music: 'stage0:A3', intensity: 1, hideUI: true, cards: [{ at: 0, dur: 2.6, kind: 'logo', text: '', dim: 0.15, y: 540 }] },
  // ---- stage 1
  { id: '08-lawn', sim: { ...G, seed: 21, stage: 0, startAt: 'playing', crowd: 260, stageT: 55, prewarm: 10, weapons: [['needles', 5], ['handbag', 5], ['cats', 3]], combo: 150, ult: 0 }, pre: 45, dur: 3.8, music: 'stage0:A3', intensity: 0.9 },
  { id: '09-gnomezilla', sim: { seed: 21, stage: 0, startAt: 'bossIntro' }, ...whole('gnomezilla'), music: 'boss0:H', intensity: 0.8 },
  { id: '10-gnomefight', sim: { ...G, seed: 21, stage: 0, startAt: 'boss', prewarm: 4, weapons: [['needles', 5], ['handbag', 5], ['cats', 4]] }, setup: boss('stomp'), pre: 45, each: south(), dur: 2.8, music: 'boss0:H', intensity: 1 },
  { id: '11-grow', sim: { seed: 21, stage: 0, startAt: 'scaleUp' }, dur: 4.2, music: 'stage1:V', intensity: 0.8 },
  // ---- stage 2
  { id: '12-city', sim: { ...G, seed: 31, stage: 1, startAt: 'playing', crowd: 300, stageT: 62, prewarm: 10, weapons: [['teapot', 5], ['doily', 5], ['needles', 5]], combo: 260 }, each: 'if(t<1.2)g.app.G._.hurtSay=5;', pre: 45, dur: 3.4, mute: ['stage'], music: 'stage1:Ch2', intensity: 0.95 },
  { id: '13-benjamin', sim: { seed: 31, stage: 1, startAt: 'bossIntro' }, ...beat('benjamin'), music: 'boss1:H2', intensity: 0.9 },
  { id: '14-bong', sim: { ...G, seed: 31, stage: 1, startAt: 'boss', prewarm: 3, weapons: [['teapot', 5], ['doily', 5]] }, setup: boss('bong'), pre: 45, each: south(), dur: 3.0, music: 'boss1:H2', intensity: 1 },
  // ---- stage 3
  { id: '15-earth', sim: { ...G, seed: 41, stage: 2, startAt: 'playing', crowd: 320, stageT: 62, prewarm: 10, weapons: [['yarn', 5], ['bingo', 5], ['dentures', 5]], combo: 400 }, pre: 45, dur: 3.6, music: 'stage2:A2', intensity: 0.95 },
  { id: '16-moon', sim: { seed: 41, stage: 2, startAt: 'bossIntro' }, ...beat('moon'), music: 'stage2:A2', intensity: 0.9 },
  { id: '17-bite', sim: { ...G, seed: 41, stage: 2, startAt: 'boss', prewarm: 3, weapons: [['yarn', 5], ['dentures', 5], ['needles', 5]] }, setup: boss('bite'), pre: 45, each: south(), dur: 2.8, music: 'stage2:A2', intensity: 1 },
  // ---- overkill
  { id: '18-overkill', sim: { seed: 52, stage: 3, startAt: 'levelup', god: true, weapons: [['cats', 5], ['teapot', 4]] }, setup: "const G=g.app.G;const i=G.choices.findIndex(c=>c.overkill);if(i>=0){const c=G.choices.splice(i,1)[0];G.choices.splice(1,0,c);}", each: 'inp.pick=(t>1.45&&t<1.5)?1:-1;', dur: 2.4, music: 'stage3:A', intensity: 0.6 },
  { id: '19-cats', sim: { ...G, seed: 52, stage: 3, startAt: 'playing', crowd: 340, stageT: 62, prewarm: 10, weapons: [['cats', 6], ['dentures', 5]], combo: 400 }, pre: 45, dur: 3.0, music: 'stage3:A2', intensity: 1 },
  { id: '20-sun', sim: { seed: 52, stage: 3, startAt: 'bossIntro' }, ...beat('sun'), music: 'stage3:A2', intensity: 0.9 },
  { id: '21-shades', sim: { ...G, seed: 52, stage: 3, startAt: 'boss', prewarm: 3, weapons: [['cats', 5], ['needles', 5]] }, setup: boss('shades'), pre: 40, each: south(), dur: 3.2, music: 'stage3:A2', intensity: 1 },
  // ---- the ultimate
  { id: '22-ult', sim: { ...G, seed: 21, stage: 1, startAt: 'playing', crowd: 340, stageT: 70, prewarm: 12, ult: 0, weapons: [['needles', 5], ['handbag', 5]] }, mute: ['rank'], each: 'const p=g.app.G.player;if(t<0.2)p.ult=0;else if(t<0.22){p.ult=1;inp.ult=true;}', pre: 45, dur: 3.4, music: 'stage3:A2', intensity: 1 },
  // ---- finale
  { id: '23-heatdeath', sim: { seed: 61, stage: 4, startAt: 'bossIntro' }, ...whole('heatdeath'), music: 'boss4:H', intensity: 0.7 },
  { id: '24-danmaku', sim: { ...G, seed: 61, stage: 4, startAt: 'boss', prewarm: 4, weapons: [['needles', 5], ['cats', 4], ['dentures', 4]] }, setup: boss('entropy') + 'b.hp=b.maxHp*0.62;b.phase=1;', pre: 45, each: south(), dur: 3.8, music: 'boss4:H2', intensity: 1 },
  { id: '25-nan', sim: { ...G, seed: 61, stage: 4, startAt: 'boss', prewarm: 4, weapons: [['needles', 6], ['doily', 5]], maxNan: 10 }, setup: boss('freeze') + 'b.hp=b.maxHp*0.2;b.phase=2;', each: south() + 'if(b&&t<0.02)G.score=1.7e308;if(b&&t>1&&t<1.02)G.score=1.797e308;if(b&&t<4.4)b.hp=Math.max(b.hp,b.maxHp*0.06);if(b&&t>4.4&&b.hp>1)b.hp=1;', pre: 45, dur: 8.4, music: 'boss4:N', intensity: 1 },
  // ---- the end
  { id: '26-end', sim: { seed: 61, stage: 4, startAt: 'victory' }, pre: 60, dur: 9.8, hideUI: true, fadeOut: 0.6, music: 'victory:A', intensity: 0.5, cards: [{ at: 2.6, dur: 7.2, kind: 'logo', text: 'FREE. RUNS IN YOUR BROWSER.', sub: 'Every model, note and explosion is made of code.', dim: 0.45, y: 400, ty: 880 }] },
];
