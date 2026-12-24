// Bundles everything (three.js, fonts, voices) into ONE self-contained dist/index.html. `--serve` for a dev server, `--out dir` to redirect.
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const out = path.resolve(arg('out', path.join(root, 'dist'))); const dev = process.argv.includes('--dev') || process.argv.includes('--serve');
const nm = (p) => path.join(root, 'node_modules', p); const b64 = (p) => fs.readFileSync(p).toString('base64');
export async function bundle() {
  const voices = {}; const vd = path.join(root, 'assets/voice'); if (fs.existsSync(vd)) for (const f of fs.readdirSync(vd)) if (f.endsWith('.mp3')) voices[f.slice(0, -4)] = b64(path.join(vd, f));
  const r = await build({ entryPoints: [path.join(root, 'src/main.js')], bundle: true, format: 'esm', target: 'es2022', minify: !dev, write: false, legalComments: 'none', logLevel: 'error',
    plugins: [{ name: 'voices', setup(b) { b.onResolve({ filter: /^virtual:voices$/ }, (a) => ({ path: a.path, namespace: 'v' })); b.onLoad({ filter: /.*/, namespace: 'v' }, () => ({ contents: 'export default ' + JSON.stringify(voices), loader: 'js' })); } }] });   // import voices from 'virtual:voices' -> {id: base64 mp3}
  const fonts = [['Bangers', '@fontsource/bangers/files/bangers-latin-400-normal.woff2'], ['Luckiest Guy', '@fontsource/luckiest-guy/files/luckiest-guy-latin-400-normal.woff2'], ['Bowlby One', '@fontsource/bowlby-one/files/bowlby-one-latin-400-normal.woff2']]
    .map(([n, p]) => `@font-face{font-family:'${n}';src:url(data:font/woff2;base64,${b64(nm(p))}) format('woff2');font-display:block}`).join('\n');
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  return fs.readFileSync(path.join(root, 'src/index.html'), 'utf8').replace('/*FONTS*/', () => fonts).replace('/*BUNDLE*/', () => js);
}
if (process.argv.includes('--serve')) { const port = +arg('port', 8080); http.createServer(async (q, s) => { try { s.setHeader('content-type', 'text/html'); s.end(await bundle()); } catch (e) { s.statusCode = 500; s.end('<pre>' + e.message); } }).listen(port, () => console.log('http://localhost:' + port)); }
else if (import.meta.url === 'file://' + process.argv[1] || process.argv[1].endsWith('build.mjs')) { const h = await bundle(); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'index.html'), h); console.log('built', path.join(out, 'index.html'), (h.length / 1e6).toFixed(2) + ' MB'); }
