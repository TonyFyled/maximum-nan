// `node --test tests/` resolves the directory to this file on Node 22 and runs everything in one process. `npm test` passes the files instead, which runs them in parallel.
import { readdirSync } from 'node:fs';
for (const f of readdirSync(new URL('.', import.meta.url)).sort()) if (f.endsWith('.test.mjs')) await import('./' + f);
