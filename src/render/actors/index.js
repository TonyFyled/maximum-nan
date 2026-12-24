// Nan, the 20 enemies (+ corpses, crowns, blob shadows) and the pickups.
import { createNan } from './nan.js';
import { createEnemies } from './enemies.js';
export function createActors(ctx) { const nan = createNan(ctx), foes = createEnemies(ctx); return { nan, foes, update(view) { nan.update(view); foes.update(view); } }; }
