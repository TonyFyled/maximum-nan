import { build } from 'esbuild'; import fs from 'node:fs';
const root='/home/user/maximum-nan/.wt/actors/';
fs.writeFileSync(root+'.shots/_c.js', `import {buildNan,BONES,_parts} from '../src/render/actors/nanModel.js'; const lo=buildNan(.5); console.log("lo",lo.tris,lo.line.index.count/3); const r=buildNan(); console.log('total',r.tris,'line',r.line.index.count/3,'verts',r.solid.attributes.position.count); const m={}; for(const p of _parts().flat(Infinity)){const n=p.g.attributes.position.count/3; const k=BONES[Array.isArray(p.bone)?p.bone[0]:p.bone][0]; m[k]=(m[k]||0)+n;} console.log(m);`);
await build({entryPoints:[root+'.shots/_c.js'],bundle:true,platform:'node',format:'esm',outfile:root+'.shots/_c.mjs',logLevel:'error'}); await import(root+'.shots/_c.mjs?'+Date.now());
