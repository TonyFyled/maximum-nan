// The trailer's edit decision list. Every shot is the REAL game, seeded and bot-played, rendered offline frame by frame.
//  sim:   createSim options.   pre: frames simulated before the shot starts (not rendered).   dur: seconds on screen.
//  cards: overlay text drawn by tools/trailer/page.js   [{at, dur, kind, text, sub}] (seconds within the shot)
//  music/intensity: optional overrides for the offline audio mix.   say: extra voice lines [{at, id}]
//  mute: event types to leave out of the audio.   cam: optional camera override name (page.js).
export const FPS = 60;
export const SHOTS = [
  { id: 'cold', sim: { seed: 7, startAt: 'intro', stage: 0 }, pre: 0, dur: 6.6 },
];
