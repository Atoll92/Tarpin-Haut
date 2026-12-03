// After `vite build`: dist/tarpin-engine.js (copied as it is from public/) is minified for the site, the desktop build and the server.
// Whitespace and syntax only: the names stay, so errors and the tests' window.__game still read as the source; a source map sits beside it.
// public/tarpin-engine.js (committed, read by `npm run dev`) stays as it is.
import fs from 'node:fs';
import path from 'node:path';
import { transform } from 'esbuild';

const file = path.resolve('dist', 'tarpin-engine.js');
if (!fs.existsSync(file)) { console.log('minify-engine: no dist/tarpin-engine.js, skipped'); process.exit(0); }
const src = fs.readFileSync(file, 'utf8');
const out = await transform(src, { loader: 'js', format: 'esm', target: 'esnext', minifyWhitespace: true, minifySyntax: true, legalComments: 'none', sourcemap: 'external', sourcefile: 'tarpin-engine.src.js' });
fs.writeFileSync(file, out.code + '\n//# sourceMappingURL=tarpin-engine.js.map\n');
fs.writeFileSync(file + '.map', out.map);
console.log(`minify-engine: ${(src.length / 1e6).toFixed(2)} MB -> ${(out.code.length / 1e6).toFixed(2)} MB`);
