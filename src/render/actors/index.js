import { createNan } from './nan.js';
export function createActors(ctx) { const nan = createNan(ctx); return { nan, update(view) { nan.update(view); } }; }
