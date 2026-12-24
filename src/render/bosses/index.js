// Boss renderer entry. One file per boss; only the current boss is visible. Built lazily (the stage's boss is built and shader-warmed while the waves are still running).
import { createGnomezilla } from './gnomezilla.js';
import { createBenjamin } from './benjamin.js';
import { createMoon } from './moon.js';
import { createSun } from './sun.js';
import { createHeatdeath } from './heatdeath.js';
import { STAGES } from '../../core/data.js';

const MAKE = { gnomezilla: createGnomezilla, benjamin: createBenjamin, moon: createMoon, sun: createSun, heatdeath: createHeatdeath };
let current = null;
/** World position (unbent) of a named point on the live boss: 'mouth','eyeL','eyeR','handL','handR','core','top' ... or null. Also at view.bossAnchors. */
export const bossAnchor = (name) => (current && current.rig.anchors[name]) || null;

export function createBosses(ctx) {
  const built = {}, queue = [];
  const get = (id) => { if (!built[id]) { built[id] = MAKE[id](ctx); built[id].rig.hide(); } return built[id]; };
  let live = null, lastB = null, wait = 0;
  return {
    get, built,
    update(view) {
      const { G } = view, b = G.boss;
      if (!b) {
        if (live) { live.rig.hide(); live = null; } lastB = null; current = null; view.bossAnchors = null;
        const id = STAGES[G.stage].boss; if (!built[id] && (G.mode === 'scaleUp' || (wait += view.dt) > 0.6)) { wait = 0;      // mid-transition: build on the very frame the flash hides it
          const r = get(id).rig; r.group.visible = true; ctx.renderer.compile(r.group, ctx.camera, ctx.scene); r.group.visible = false; }
        return;
      }
      const k = get(b.id); if (live && live !== k) live.rig.hide();
      if (live !== k || lastB !== b || view.reset) { k.rig.reset(); k.reset?.(); }
      live = k; lastB = b; current = k; k.update(view, b); view.bossAnchors = k.rig.anchors;
    },
  };
}
