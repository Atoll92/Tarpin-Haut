// tramDistrict and tramCol of 27-tram.js against what they were before the rectangle cache and the kept pairs (4 December 2026).
// No browser: the functions are taken out of the sources and run on made-up districts (the real list of 20-districts.js, random heads,
// random sets of built districts, a random active one), 400 000 points. Exact: the same district for every point, the same grids.
//   node tools/tests/k75-rects.mjs            (from the repository)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), src = (f) => fs.readFileSync(path.join(repo, 'game-src', f), 'utf8');
const cut = (s, from, to) => { const a = s.indexOf(from), b = s.indexOf(to, a); if (a < 0 || b < 0) throw new Error('not found: ' + from); return s.slice(a, b); };
const T = src('27-tram.js'), D = src('20-districts.js');
const now = cut(T, 'const tramRc =', 'function tramResample'), rects = cut(D, 'function districtRects', '/* the play area');
const list = cut(D, 'const DISTRICTS =', 'const dist =');
const old = `function tramDistrict0(x, z) { const L = dist.list; if (!L) return city.col ? 0 : -1;
  for (let i = 0; i < L.length; i++) { if (i !== dist.cur && !L[i].state) continue; for (const r of districtRects(L[i], i)) if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) return i; } return -1; }
function tramCol0(i) { const L = dist.list; if (!L) return i === 0 && city.col ? [city.col, city.off] : null; return i === dist.cur ? (city.col ? [city.col, city.off] : null) : L[i] && L[i].state && L[i].state.col ? [L[i].state.col, L[i].state.off] : null; }`;
const G = new Function(`${list}; const dist = { list: null, cur: 0 }, city = { data: null, col: null, off: { n: 'off' } }; ${rects}; ${now}; ${old};
  return { DISTRICTS, dist, city, tramDistrict, tramCol, tramDistrict0, tramCol0, tramRc };`)();
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const head = (d) => { const half = 1200 + rnd() * 900, S = 4, g = half / S, H = { id: d.id, half, S };
  if (rnd() < 0.8) H.box = d.box ? [d.box[0] - d.off[0], d.box[1] - d.off[1], d.box[2] - d.off[0], d.box[3] - d.off[1]] : [-g * 0.8, -g * 0.7, g * 0.9, g * 0.8];
  if (d.id === 'global') { H.box = [-300, -90, 280, 300]; H.boxes = [[-430, -60, -300, 120], [280, -100, 340, -20]]; } else if (rnd() < 0.3) H.boxes = [[-g, -g * 0.2, -g * 0.8, g * 0.2]]; else if (rnd() < 0.2) H.box2 = [g * 0.9, 0, g, g * 0.3];
  return { head: H }; };
let pts = 0, hits = 0, bad = 0, pairs = 0, badPair = 0, rebuilt = 0; const same = (a, b) => (a === null || b === null ? a === b : a[0] === b[0] && a[1] === b[1]);
const check = (n) => { for (let k = 0; k < n; k++) { const x = -1200 + rnd() * 1900, z = -900 + rnd() * 3900; pts++; const o = G.tramDistrict0(x, z); if (o >= 0) hits++; if (G.tramDistrict(x, z) !== o) bad++; }
  const m = G.dist.list ? G.dist.list.length : 2; for (let i = 0; i < m; i++) { pairs++; const p = G.tramCol(i), a = p && [p[0], p[1]], q = G.tramCol0(i); if (!same(a, q)) badPair++; if (p && G.tramCol(i) !== p) badPair++; } };       // the pair is the same object from one call to the next: nothing new per call
// no list (a level of one district)
G.dist.list = null; G.city.col = null; check(50); G.city.col = { n: 'c' }; check(50);
for (const which of Object.keys(G.DISTRICTS)) for (let round = 0; round < 40; round++) {
  const L = G.dist.list = G.DISTRICTS[which].map((d) => ({ ...d, data: null, state: null })); G.dist.cur = (rnd() * L.length) | 0; G.city.data = head(L[G.dist.cur]); G.city.col = { n: 'cur' }; G.city.off = { n: 'off' };
  for (let step = 0; step < 25; step++) {
    const r = rnd(), j = (rnd() * L.length) | 0, before = G.tramRc.a.slice();
    if (r < 0.35 && j !== G.dist.cur && !L[j].state) { const d = head(L[j]); L[j].state = { data: d, col: rnd() < 0.9 ? { n: j } : null, off: { j } }; }                 // a neighbour built
    else if (r < 0.55 && L[j].state) L[j].state = null;                                                                                                     // a neighbour dropped
    else if (r < 0.75 && L[j].state && L[j].state.col) { const A = L[G.dist.cur], B = L[j]; A.state = { data: G.city.data, col: G.city.col, off: G.city.off }; G.city.data = B.state.data; G.city.col = B.state.col; G.city.off = B.state.off; B.state = null; G.dist.cur = j; }      // the border crossed: districtSwap
    else if (r < 0.8) G.city.col = null;                                                                                                                    // the city between two builds
    else if (r < 0.85) { G.city.col = { n: 'again' }; G.city.off = { n: 'off2' }; }
    check(400); if (before.join() !== G.tramRc.a.join()) rebuilt++;
  }
}
console.log(JSON.stringify({ points: pts, inADistrict: hits, differ: bad, pairs, pairsDiffer: badPair, listsRemade: rebuilt }));
console.log(bad || badPair ? 'FAIL' : 'PASS');
process.exit(bad || badPair ? 1 : 0);
