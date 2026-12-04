/* ------------------------------------------------------------------ café terraces and markets (4 December 2026)
   The quays and squares were bare paving. levels/global/terrasses.json (tools/pipeline/terrasses/mkterrasses.py, from OpenStreetMap, ODbL,
   and the packs' own ground and walls) lists the terraces of the real cafés, bars and restaurants of Marseille global: tier 0 the places
   OpenStreetMap tags with outdoor seating, tier 1 a guess (a café or restaurant whose wall faces a pedestrian area or deep paved ground;
   `TERR.guess = false` hides them). Each is a patch of tables along its wall, already checked against the ground mask, the buildings and
   the walkers' lines; here they only get their height, from the district they stand in.
   Drawn by tiles of 192 m, made when the camera comes within reach (TERR.reach by quality; nothing in « low », under LITE, or from more
   than 250 m up) and disposed of beyond 1.3 × reach or when their district is dropped. Two InstancedMeshes a tile: the furniture (a table
   and two chairs; a table for four is the same instance again, turned a quarter) and the parasols (one mesh, its geometry swapped: open by
   day, folded at night, in the storm and in the mistral; same matrices). One material, no texture, no name, no logo. Only the parasols of
   the tiles within 80 m cast a shadow (a market's stalls too). No collisions: the craft flies through them.
   Markets (`TERR_MARCHES`): stalls where OpenStreetMap has a marketplace, on the weekdays and hours OpenStreetMap gives (its
   `opening_hours`, read on 4 December 2026: not the city's own list), by Marseille's calendar (Europe/Paris). Shown under a morning sky
   (« aube », « jour », « mistral », no weather; « heure dorée » too for a market open till the evening), under « Météo réelle » at the real
   hour; never at night or in the storm. One merged mesh a market, made within reach only. While a market is open it has an entry in
   `VIE_HOT` (43-vie.js) so the walkers gather there (their number does not change). */
const TERR = { url: 'levels/global/terrasses.json', tile: 192, reach: { ultra: 300, high: 220, medium: 140 }, out: 1.3, top: 250, shadow: 80, perFrame: 2, guess: true, prof: false,
  skip: [[-90, 141, 2.5]],                                                             // [x, z, radius] in game units: no table there (the tutorial's landing circle, cours d'Estienne-d'Orves)
  off: /[?&]terrasses=0/.test(location.search),
  // parasols: mostly cream and ecru, some red, yellow, green, navy, white, terracotta
  toile: [0xe9dfc6, 0xe9dfc6, 0xf1e9d6, 0xf1e9d6, 0xddd0b2, 0xe4d8bd, 0xf4f1e8, 0xf4f1e8, 0x9a3a32, 0xa2443a, 0xcf9f2e, 0x2f5a3c, 0x1f2f55, 0xb4623f, 0xece2c8, 0xdfd3b6],
  // furniture: aluminium, rattan, dark green, black, red, white, wood
  meuble: [0xb9bcc0, 0xb9bcc0, 0xb08f62, 0xb08f62, 0x2f4a3c, 0x26272a, 0x9c2a25, 0xdedcd4, 0x7a5a3c, 0xa8abb0] };
/* key (as in terrasses.json): name, weekdays (0 Sunday … 6 Saturday), opening and closing hour. Hours: OpenStreetMap's opening_hours. */
const TERR_MARCHES = {
  'poissons': { nom: 'Marché aux poissons', j: [0, 1, 2, 3, 4, 5, 6], h: [8, 13], kind: 'poisson' },                       // quai des Belges, Mo–Su 08:00–13:00
  'plaine': { nom: 'Marché de la Plaine', j: [2, 4, 6], h: [8, 13.5] },                                                    // Tu, Th, Sa 08:00–13:30
  'fleurs': { nom: 'Marché aux fleurs', j: [3], h: [8, 13.5], kind: 'fleurs' },                                            // We 08:00–13:30
  'castellane-impair': { nom: 'Marché de Castellane (Prado, côté impair)', j: [1, 2, 3, 4, 5, 6], h: [7.5, 13] },          // Mo–Sa 07:30–13:00
  'castellane-pair': { nom: 'Marché de Castellane (Prado, côté pair)', j: [2, 4, 6], h: [7.5, 13] },                       // Tu, Th, Sa
  'capucins': { nom: 'Marché des Capucins', j: [1, 2, 3, 4, 5, 6], h: [8, 19] },                                           // Noailles, Mo–Sa 08:00–19:00
  'pointe-rouge': { nom: 'Marché de la Pointe Rouge', j: [1, 2, 3, 4, 5, 6], h: [8, 13] },
  'sebastopol': { nom: 'Marché Sébastopol', j: [1, 2, 3, 4, 5, 6], h: [8, 13] },
  'joseph-etienne': { nom: 'Marché Joseph-Étienne', j: [1, 2, 3, 4, 5, 6], h: [8, 13] },
  'stalingrad': { nom: 'Marché du square Stalingrad', j: [2, 6], h: [8, 13] } };
const terr = { key: '', data: null, loading: false, failed: false, root: null, tiles: null, live: 0, drawn: 0, open: true, t: 0, lx: 1e9, lz: 1e9, geo: null, mat: null, n: null,
  ms: { index: 0, tile: 0, last: 0, parse: 0 }, made: 0, made0: 0, freed: 0, markets: [], mt: 0, msig: '', mAmb: '', mChoice: '', mNight: false, mForce: null, fmt: null, force: null, now: { day: -1, hour: -1 }, stalls: 0, off: null };
const _terM = new THREE.Matrix4(), _terQ = new THREE.Quaternion(), _terE = new THREE.Euler(), _terP = new V3(), _terS = new V3(), _terC = new THREE.Color();
function terrHash(a, b) { let h = (Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
/* the district a point of the level belongs to (its rectangles, built or not), as the converter chose it: the first that holds it */
function terrDistrict(x, z) { const L = dist.list; if (!L) return 0; for (let i = 0; i < L.length; i++) { const d = L[i]; if (d.box && x > d.box[0] && x < d.box[2] && z > d.box[1] && z < d.box[3]) return i; if (d.boxes) for (const b of d.boxes) if (x > b[0] && x < b[2] && z > b[1] && z < b[3]) return i; } return -1; }
/* the collision grid of a district when it is built (tramCol without its array); its offset goes to terr.off */
function terrCol(i) { const L = dist.list; if (!L || i === dist.cur) { terr.off = city.off; return city.col || null; } const st = L[i] && L[i].state; if (st && st.col) { terr.off = st.off; return st.col; } return null; }
/* ---- geometries (game units; local +Z looks away from the wall), flat-shaded, a grey per vertex that the instance's colour tints */
function terrGeos(u) {
  const part = (g, grey) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3).fill(grey); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const B = (w, h, d, x, y, z, grey) => part(new THREE.BoxGeometry(w * u, h * u, d * u).translate(x * u, y * u, z * u), grey);
  const tris = (P, grey) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, (v) => v * u), 3)); g.computeVertexNormals(); return part(g, grey); };
  const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];
  const cross = (w, y0, y1, x, z) => [...quad([x - w, y0, z], [x + w, y0, z], [x + w, y1, z], [x - w, y1, z]), ...quad([x, y0, z - w], [x, y0, z + w], [x, y1, z + w], [x, y1, z - w])];
  // a chair at (x, 0), its back away from the table: seat, back, two side frames for legs
  const chair = (x, s) => [B(0.4, 0.035, 0.4, x, 0.45, 0, 0.86), B(0.03, 0.42, 0.4, x + s * 0.2, 0.68, 0, 0.8),
    tris([...quad([x - 0.19, 0, -0.19], [x + 0.19, 0, -0.19], [x + 0.19, 0.45, -0.19], [x - 0.19, 0.45, -0.19]), ...quad([x - 0.19, 0, 0.19], [x + 0.19, 0, 0.19], [x + 0.19, 0.45, 0.19], [x - 0.19, 0.45, 0.19])], 0.5)];
  const furn = mergeGeometries([B(0.7, 0.035, 0.7, 0, 0.735, 0, 1), tris(cross(0.035, 0, 0.72, 0, 0), 0.45), B(0.36, 0.025, 0.36, 0, 0.012, 0, 0.4), ...chair(-0.64, -1), ...chair(0.64, 1)], false);
  // parasols: a unit square (the instance's x, z scale is its side in units of 1 m… here 1 = one metre × u); pole, foot, canopy with a valance
  const pole = () => [tris(cross(0.011, 0, 2.5, 0, 0), 0.22), B(0.19, 0.07, 0.19, 0, 0.035, 0, 0.14)];
  const e = 0.5, y0 = 2.1, y1 = 2.52, v = 0.16, C = [[-e, -e], [e, -e], [e, e], [-e, e]], can = [], val = [];
  for (let k = 0; k < 4; k++) { const a = C[k], b = C[(k + 1) % 4]; can.push(a[0], y0, a[1], 0, y1, 0, b[0], y0, b[1]); val.push(...quad([a[0], y0 - v, a[1]], [b[0], y0 - v, b[1]], [b[0], y0, b[1]], [a[0], y0, a[1]])); }
  const open = mergeGeometries([...pole(), tris(can, 0.74), tris(val, 0.66)], false);                // under 1: the level's light burns a pale cloth to plain white
  const f0 = 0.062, f1 = 0.02, fold = [];
  for (let k = 0; k < 4; k++) { const a = C[k], b = C[(k + 1) % 4], s0 = f0 / e, s1 = f1 / e; fold.push(...quad([a[0] * s0, 1.2, a[1] * s0], [b[0] * s0, 1.2, b[1] * s0], [b[0] * s1, 2.5, b[1] * s1], [a[0] * s1, 2.5, a[1] * s1])); }
  const closed = mergeGeometries([...pole(), tris(fold, 0.7)], false);
  // a market stall (not instanced: copied into one mesh a market), front towards -Z: four posts, an awning in six stripes, a trestle table, three crates
  const st = [];
  for (const [px, pz] of [[-1.45, -1.05], [1.45, -1.05], [-1.45, 1.05], [1.45, 1.05]]) st.push(tris(cross(0.025, 0, pz < 0 ? 2.05 : 2.35, px, pz), 0.5));
  for (let k = 0; k < 6; k++) { const xa = -1.6 + k * 3.2 / 6, xb = xa + 3.2 / 6; st.push(tris(quad([xa, 2.0, -1.3], [xb, 2.0, -1.3], [xb, 2.4, 1.15], [xa, 2.4, 1.15]), k & 1 ? 2 : 0.8)); }      // grey 2: the stall's own colour (see terrMarketMesh)
  st.push(tris(quad([-1.6, 1.82, -1.3], [1.6, 1.82, -1.3], [1.6, 2.0, -1.3], [-1.6, 2.0, -1.3]), 2));
  st.push(B(2.7, 0.78, 0.85, 0, 0.39, -0.55, 0.6));
  for (let k = 0; k < 3; k++) st.push(B(0.78, 0.16, 0.6, -0.9 + k * 0.9, 0.86, -0.55, 3 + k));                                                 // grey 3, 4, 5: what is sold
  const stall = mergeGeometries(st, false);
  for (const g of [furn, open, closed, stall]) g.computeBoundingSphere();
  return { furn, open, closed, stall };
}
/* ---- the file: fetched at idle the first time the level and the quality allow it; sorted into tiles at idle too */
function terrIdle(f) { (window.requestIdleCallback || ((g) => setTimeout(g, 60)))(f, { timeout: 1500 }); }
function terrLoad() {
  const T = terr; if (T.loading || T.failed) return; T.loading = true;
  terrIdle(() => { fetch(TERR.url).then((r) => { if (!r.ok) throw new Error(TERR.url + ' : ' + r.status); return r.text(); })
    .then((s) => new Promise((res) => terrIdle(() => { const t0 = performance.now(), j = JSON.parse(s); T.ms.parse = performance.now() - t0; res(j); })))
    .then((j) => { T.data = j; }).catch((e) => { console.error(e); T.failed = true; }).finally(() => { T.loading = false; }); });
}
function terrIndex() {
  const T = terr, t0 = performance.now(), S = city.col.S, k = 1 / (10 * S), Tl = TERR.tile / S, map = new Map(), tiles = [], J = T.data.t; let nt = 0, na = 0, ntab = 0;
  for (let q = 0; q < J.length; q++) { const [x10, z10, yawDeg, tier, seed, tabs] = J[q]; if (tier && !TERR.guess) continue; const x = x10 * k, z = z10 * k, i = terrDistrict(x, z); if (i < 0) continue;
    const key = i * 1048576 + (Math.floor(x / Tl) + 512) * 1024 + (Math.floor(z / Tl) + 512); let tl = map.get(key);
    if (!tl) { tl = { i, x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9, d: [], n: 0, g: null, col: null, far: true }; map.set(key, tl); tiles.push(tl); }
    const yaw = yawDeg * DEG, nx = Math.sin(yaw), nz = Math.cos(yaw), step = tabs.length >= 4 ? Math.hypot(tabs[2] - tabs[0], tabs[3] - tabs[1]) / 10 : 2, style = seed % 8;      // style 7: no parasol; 5, 6: one table in two
    let n = 0;
    for (let c = 0; c < tabs.length; c += 2) { const tx = x + tabs[c] * k, tz = z + tabs[c + 1] * k; let skip = false; for (const s of TERR.skip) if ((tx - s[0]) * (tx - s[0]) + (tz - s[1]) * (tz - s[1]) < s[2] * s[2]) skip = true; if (skip) continue;
      const across = (tabs[c] * nx + tabs[c + 1] * nz) / 10, h = terrHash(x10 + tabs[c], z10 + tabs[c + 1]);
      // x, z, heading, 1 when four sit there, side of the parasol in metres (0: none), colours
      tl.d.push(tx, tz, yaw + (h - 0.5) * 0.14, across >= 1.3 && h < 0.45 ? 1 : 0, style === 7 || (style >= 5 && ((c >> 1) & 1)) ? 0 : style >= 5 ? 2.4 + (seed % 3) * 0.2 : clamp(step * 1.04, 1.9, 3.1), seed);
      if (tx < tl.x0) tl.x0 = tx; if (tx > tl.x1) tl.x1 = tx; if (tz < tl.z0) tl.z0 = tz; if (tz > tl.z1) tl.z1 = tz; tl.n++; n++; ntab++; }
    if (n) { nt++; if (!tier) na++; } }
  for (const tl of tiles) tl.d = Float32Array.from(tl.d);
  T.tiles = tiles.filter((tl) => tl.n); T.n = { terrasses: nt, a: na, b: nt - na, tables: ntab, tuiles: T.tiles.length, marches: 0, etals: 0 };
  // the markets
  T.markets = [];
  for (const [key, x10, z10, yawDeg, st] of T.data.m || []) { const M = TERR_MARCHES[key]; if (!M) continue; const x = x10 * k, z = z10 * k, i = terrDistrict(x, z); if (i < 0) continue;
    const d = new Float32Array(st.length); let r = 0; for (let c = 0; c < st.length; c += 2) { d[c] = x + st[c] * k; d[c + 1] = z + st[c + 1] * k; r = Math.max(r, Math.hypot(st[c], st[c + 1]) * k); }
    T.markets.push({ key, M, i, x, z, r, yaw: yawDeg * DEG, d, on: false, g: null, col: null, hot: [x, z, Math.max(14, r + 6), 1] }); T.n.marches++; T.n.etals += st.length / 2; }
  T.msig = ''; T.ms.index = performance.now() - t0;
}
function terrTileFree(tl) { if (!tl.g) return; const T = terr; for (const m of tl.g.children) m.dispose(); T.root.remove(tl.g); tl.g = null; tl.col = null; T.live--; T.freed++; }
function terrTileMake(tl, col, off) {
  const T = terr, t0 = performance.now(), d = tl.d, n = tl.n, cx = (tl.x0 + tl.x1) / 2, cz = (tl.z0 + tl.z1) / 2, u = 1 / city.col.S; let nf = n, np = 0;
  for (let q = 0; q < n; q++) { if (d[q * 6 + 3]) nf++; if (d[q * 6 + 4]) np++; }
  const g = new THREE.Group(), furn = new THREE.InstancedMesh(T.geo.furn, T.mat, nf), par = np ? new THREE.InstancedMesh(T.open ? T.geo.open : T.geo.closed, T.mat, np) : null, Y = new Float32Array(n); let f = 0, p = 0;
  for (let q = 0; q < n; q++) { const x = d[q * 6], z = d[q * 6 + 1], yaw = d[q * 6 + 2], side = d[q * 6 + 4], seed = d[q * 6 + 5], y = col.groundAt(x - off.x, z - off.z); Y[q] = y + off.y;
    _terP.set(x - cx, y, z - cz); _terQ.setFromEuler(_terE.set(0, yaw, 0)); _terC.setHex(TERR.meuble[(terrHash(seed, 7) * TERR.meuble.length) | 0]);
    furn.setMatrixAt(f, _terM.compose(_terP, _terQ, _terS.set(1, 1, 1))); furn.setColorAt(f++, _terC);
    if (d[q * 6 + 3]) { _terQ.setFromEuler(_terE.set(0, yaw + Math.PI / 2, 0)); furn.setMatrixAt(f, _terM.compose(_terP, _terQ, _terS)); furn.setColorAt(f++, _terC); }
    if (side) { _terQ.setFromEuler(_terE.set(0, yaw, 0)); _terC.setHex(TERR.toile[(seed >> 3) % TERR.toile.length]); par.setMatrixAt(p, _terM.compose(_terP, _terQ, _terS.set(side, 1, side))); par.setColorAt(p++, _terC); } }
  for (const m of [furn, par]) if (m) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.position.set(cx, off.y, cz); m.matrixAutoUpdate = false; m.updateMatrix(); m.receiveShadow = true; m.castShadow = false; g.add(m); }
  if (par) { par.geometry = T.geo.open; par.computeBoundingSphere(); par.geometry = T.open ? T.geo.open : T.geo.closed; par.userData.par = true; } furn.computeBoundingSphere();
  g.matrixAutoUpdate = false; g.userData = { Y, u }; T.root.add(g); g.updateMatrixWorld(true); tl.g = g; tl.col = col; tl.far = true; T.live++; T.made++;
  const ms = performance.now() - t0; T.ms.last = ms; if (ms > T.ms.tile) T.ms.tile = ms;
}
/* ---- the markets: which are open (asked once a minute at most, or when the sky changes), their meshes, the walkers' hot spots */
function terrClock() {
  const T = terr; if (T.force) { T.now.day = T.force.day; T.now.hour = T.force.hour; return; }
  try { T.fmt = T.fmt || new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    let wd = '', h = 0, mi = 0; for (const p of T.fmt.formatToParts(new Date())) { if (p.type === 'weekday') wd = p.value; else if (p.type === 'hour') h = +p.value; else if (p.type === 'minute') mi = +p.value; }
    T.now.day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(wd); T.now.hour = h + mi / 60;
  } catch { const d = new Date(); T.now.day = d.getDay(); T.now.hour = d.getHours() + d.getMinutes() / 60; }
}
function terrMarketOpen(M) {
  const T = terr, id = amb.id, P = AMBIANCES[id] || {}; if (!M.j.includes(T.now.day) || P.storm || id === 'nuit' || (amb.uni.uNight.value || 0) > 0.5) return false;
  if (settings.ambChoice === 'reel' || (T.force && T.force.reel)) return T.now.hour >= M.h[0] && T.now.hour < M.h[1];
  return id === 'aube' || id === 'jour' || id === 'mistral' || id === 'base' || (id === 'doree' && M.h[1] >= 17);
}
function terrMarketFree(m) { if (!m.g) return; m.g.geometry.dispose(); terr.root.remove(m.g); m.g = null; m.col = null; terr.stalls -= m.d.length / 2; }
const TERR_ETAL = [0x9a3a32, 0x27477a, 0x35603f, 0xb5822c, 0xa8523a, 0x2f6470, 0xcfc6b0, 0xcfc6b0];      // faded canvas, two in eight plain ecru
const TERR_VENTE = { def: [0xd6452b, 0xe0a62a, 0x5d8f3a, 0xe8792a, 0x8a3a6b, 0xcfc23a, 0xb8322a, 0x7fa83a], poisson: [0xc9d3da, 0xb6c4cf, 0xe8a08a, 0xd9dee2, 0x9fb2c0], fleurs: [0xe24a7a, 0xf0c22a, 0xf2f0ea, 0xd83a3a, 0x9a4fc0, 0xf08a2a] };
function terrMarketMesh(m, col, off) {
  const T = terr, G = T.geo.stall, P = G.attributes.position.array, N = G.attributes.normal.array, C = G.attributes.color.array, nv = P.length / 3, ns = m.d.length / 2;
  const pos = new Float32Array(ns * nv * 3), nor = new Float32Array(ns * nv * 3), colr = new Float32Array(ns * nv * 3), sell = TERR_VENTE[m.M.kind] || TERR_VENTE.def, ax = Math.sin(m.yaw), az = Math.cos(m.yaw);
  for (let s = 0; s < ns; s++) { const x = m.d[s * 2], z = m.d[s * 2 + 1], y = col.groundAt(x - off.x, z - off.z), side = (x - m.x) * az - (z - m.z) * ax, h = terrHash(Math.round(x * 40), Math.round(z * 40));
    // the long side of the stall along the market's axis, its front towards the aisle (the axis)
    const a = m.yaw + Math.PI / 2 + (side > 0 ? 0 : Math.PI), ca = Math.cos(a), sa = Math.sin(a), o = s * nv * 3; _terC.setHex(m.M.kind === 'poisson' ? 0x2c5388 : TERR_ETAL[(h * 97 | 0) % TERR_ETAL.length]); const tr = _terC.r, tg = _terC.g, tb = _terC.b;
    for (let v = 0; v < nv; v++) { const px = P[v * 3], py = P[v * 3 + 1], pz = P[v * 3 + 2], k = o + v * 3; pos[k] = x - m.x + px * ca + pz * sa; pos[k + 1] = y + py; pos[k + 2] = z - m.z - px * sa + pz * ca;
      nor[k] = N[v * 3] * ca + N[v * 3 + 2] * sa; nor[k + 1] = N[v * 3 + 1]; nor[k + 2] = -N[v * 3] * sa + N[v * 3 + 2] * ca; const c = C[v * 3];
      if (c === 2) { colr[k] = tr; colr[k + 1] = tg; colr[k + 2] = tb; } else if (c >= 3) { _terC.setHex(sell[((h * 131 | 0) + (c - 3) * 3 + s) % sell.length]); colr[k] = _terC.r; colr[k + 1] = _terC.g; colr[k + 2] = _terC.b; } else { colr[k] = colr[k + 1] = colr[k + 2] = c; } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(colr, 3)); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, T.mat); mesh.position.set(m.x, off.y, m.z); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.castShadow = false; mesh.receiveShadow = true; T.root.add(mesh); mesh.updateMatrixWorld(true); m.g = mesh; m.col = col; T.stalls += ns;
}
function terrMarkets(reach, cam, night) {
  const T = terr, now = performance.now();
  if (now > T.mt || amb.id !== T.mAmb || settings.ambChoice !== T.mChoice || night !== T.mNight || T.force !== T.mForce || !T.msig) { T.mt = now + 60000; T.mAmb = amb.id; T.mChoice = settings.ambChoice; T.mNight = night; T.mForce = T.force; T.msig = 'vu'; terrClock();
    for (const m of T.markets) { const on = terrMarketOpen(m.M); if (on === m.on) continue; m.on = on; const k = VIE_HOT.indexOf(m.hot); if (on && k < 0) VIE_HOT.push(m.hot); else if (!on && k >= 0) VIE_HOT.splice(k, 1); } }
  for (const m of T.markets) { const d = Math.hypot(m.x - cam.x, m.z - cam.z) - m.r, col = m.on && d < reach * TERR.out ? terrCol(m.i) : null;
    if (m.g && (!col || col !== m.col)) terrMarketFree(m);
    if (m.g) { const cast = d < TERR.shadow / city.col.S; if (m.g.castShadow !== cast) m.g.castShadow = cast; }
    if (!m.g && col && d < reach && T.made0 < TERR.perFrame) { const t0 = performance.now(); terrMarketMesh(m, col, T.off); T.made0++; const ms = performance.now() - t0; if (ms > T.ms.tile) T.ms.tile = ms; } }
}
function terrLeave() {
  const T = terr; if (T.tiles) for (const tl of T.tiles) { if (tl.g) for (const m of tl.g.children) m.dispose(); tl.g = null; tl.col = null; }
  for (const m of T.markets) { if (m.g) m.g.geometry.dispose(); m.g = null; m.col = null; m.on = false; const k = VIE_HOT.indexOf(m.hot); if (k >= 0) VIE_HOT.splice(k, 1); }
  if (T.root) { T.root.clear(); scene.remove(T.root); T.root = null; } T.live = 0; T.stalls = 0; T.tiles = null; T.markets = []; T.lx = 1e9; T.msig = '';
}
/* ---- each frame: nothing but a timer unless the camera moved 8 m or an eighth of a second passed */
function terrFrame(dt) {                                                               // TERR.prof (tests): time of each call
  if (!TERR.prof) { terrStep(dt); return; } const t0 = performance.now(); terrStep(dt); const ms = performance.now() - t0, P = terr.ms; P.n = (P.n || 0) + 1; P.sum = (P.sum || 0) + ms; if (ms > (P.max || 0)) P.max = ms;
}
function terrStep(dt) {
  const T = terr, on = !TERR.off && !LITE && world.city && !world.monde && world.cityId === 'global' && city.col && fx.quality !== 'low' && TERR.reach[fx.quality], key = on ? 'global' : '';
  if (key !== T.key) { T.key = key; terrLeave(); } if (!key) return;
  if (!T.data) { terrLoad(); return; }
  const cam = camera.position, mx = cam.x - T.lx, mz = cam.z - T.lz; T.t -= dt; if (T.t > 0 && mx * mx + mz * mz < 4) return;
  T.t = 0.125; T.lx = cam.x; T.lz = cam.z; const S = city.col.S, u = 1 / S;
  if (!T.root) { T.root = new THREE.Group(); T.root.matrixAutoUpdate = false; scene.add(T.root);
    if (!T.geo) { T.geo = terrGeos(u); T.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide });
      // the programs (instanced with colours, and the plain one of the markets) compiled now, off the flight, not at the first tile
      const dummy = new THREE.Group(), im = new THREE.InstancedMesh(T.geo.furn, T.mat, 1), pm = new THREE.Mesh(T.geo.stall, T.mat); im.setMatrixAt(0, _terM.identity()); im.setColorAt(0, _terC.setHex(0xffffff)); im.receiveShadow = pm.receiveShadow = true; dummy.add(im, pm); dummy.position.set(cam.x, -500, cam.z); dummy.updateMatrixWorld(true);
      try { const pr = fxCompile(dummy, scene, !!renderer.compileAsync); if (pr && pr.then) pr.catch(() => { /* compiled at the first tile then */ }).then(() => im.dispose()); else im.dispose(); } catch { im.dispose(); } } }
  if (!T.tiles) { terrIndex(); T.t = 0; return; }                                       // its own slice (1 to 3 ms), the tiles from the next one
  const high = (cam.y - world.groundAt(cam.x, cam.z)) * S > TERR.top; T.root.visible = !high; if (high) return;
  const reach = TERR.reach[fx.quality] * u, out = reach * TERR.out, sh = TERR.shadow * u, night = (amb.uni.uNight.value || 0) > 0.5, P = AMBIANCES[amb.id] || {}, open = !(night || P.storm || amb.id === 'mistral' || amb.id === 'nuit');
  if (open !== T.open) { T.open = open; for (const tl of T.tiles) if (tl.g) for (const m of tl.g.children) if (m.userData.par) m.geometry = open ? T.geo.open : T.geo.closed; }
  let made = 0, drawn = 0, b0 = null, b1 = null, d0 = 1e9, d1 = 1e9;
  for (const tl of T.tiles) { const dx = cam.x < tl.x0 ? tl.x0 - cam.x : cam.x > tl.x1 ? cam.x - tl.x1 : 0, dz = cam.z < tl.z0 ? tl.z0 - cam.z : cam.z > tl.z1 ? cam.z - tl.z1 : 0, d = Math.hypot(dx, dz);
    if (tl.g) { if (d > out || terrCol(tl.i) !== tl.col) { terrTileFree(tl); continue; } drawn += tl.n; const far = d > sh; if (far !== tl.far) { tl.far = far; for (const m of tl.g.children) if (m.userData.par) m.castShadow = !far; } continue; }
    if (d < reach) { if (d < d0) { d1 = d0; b1 = b0; d0 = d; b0 = tl; } else if (d < d1) { d1 = d; b1 = tl; } } }
  if (b0 && TERR.perFrame > 0) { const col = terrCol(b0.i); if (col) { terrTileMake(b0, col, T.off); made++; drawn += b0.n; } }
  if (b1 && TERR.perFrame > 1) { const col = terrCol(b1.i); if (col) { terrTileMake(b1, col, T.off); made++; drawn += b1.n; } }
  if (b1 && made) T.t = 0;                                                               // maybe more waiting: the next two on the next frame
  T.drawn = drawn; T.made0 = made; if (T.markets.length) terrMarkets(reach, cam, night);
}
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { terr, TERR, TERR_MARCHES, terrFrame, terrLeave, terrIndex, terrDistrict, VIE_HOT }); });
