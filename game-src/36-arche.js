/* ------------------------------------------------------------------ the viaduct of the Vallon des Auffes, open underneath
   The pack of the district fills road bridges up to the deck (tools/pipeline/bb7/bridges.py) and lines them with two stone walls: one
   drives over, one cannot fly under. Here the viaduct of the Corniche is rebuilt from what the pack already holds, with no new data: the
   line and the height of the deck are read from the filled ground, the valley floor is stretched across from the ground 9 m to each side
   of it, and three round stone arches on two piers take the place of the fill (the real bridge has three). The ground grid keeps the deck
   (buses, traffic, lamps and the scooter go on using it) and loses the fill beside it; under the deck the collisions are the bridge's own:
   the vault, the piers, the floor, the faces and the parapets. Lengths in metres along (s) and across (w) the deck, heights as altitudes. */
const ARCHE = { 'global-c2': { mu: [-118.76, -356.28], ax: [-0.5212, 0.8534], half: 5.2, s0: -19.5, s1: 28.5, abut: 4.5, pier: 2.6, n: 3, crown: 1.2, skirt: 7.5, side: 9, par: 1.0, parW: 0.4, base: -1.5, ext: 4.5 } };      // ext: how far the deck and the faces run over the approaches, to cover the last cells of the ground mesh
/* read the bridge out of the ground grid of a district being built, then take the fill out of that grid; null for a district without one */
function archPrepare(Hd, gnd, n, cg, hg, S, z0, groundAt) {
  const K = ARCHE[Hd.id]; if (!K || Hd.S !== S) return null;
  const l = Math.hypot(K.ax[0], K.ax[1]), ax = [K.ax[0] / l, K.ax[1] / l], nr = [-ax[1], ax[0]], alt0 = Hd.alt0, SA0 = K.s0 - K.abut, SA1 = K.s1 + K.abut, step = 1.5, i0 = Math.floor((SA0 - 6) / step), m = Math.ceil((SA1 + 6) / step) - i0 + 1;
  const alt = (s, w) => groundAt((K.mu[0] + ax[0] * s + nr[0] * w) / S, (K.mu[1] + ax[1] * s + nr[1] * w) / S) * S + alt0, FL = new Float32Array(m), FR = new Float32Array(m);
  let sx = 0, sy = 0, sxx = 0, sxy = 0, k = 0; for (let i = 0; i < m; i++) { const s = (i0 + i) * step; FL[i] = alt(s, K.side); FR[i] = alt(s, -K.side); if (s >= SA0 && s <= SA1) { const y = alt(s, 0); sx += s; sy += y; sxx += s * s; sxy += s * y; k++; } }
  const d1 = (k * sxy - sx * sy) / (k * sxx - sx * sx), d0 = (sy - d1 * sx) / k, span = (K.s1 - K.s0 - (K.n - 1) * K.pier) / K.n, R = span / 2, arcs = [];
  for (let a = 0; a < K.n; a++) { const sc = K.s0 + R + a * (span + K.pier); arcs.push({ sc, spring: d0 + d1 * sc - K.crown - R }); }
  const A = { K, S, alt0, ax, nr, SA0, SA1, R, arcs, d0, d1, FL, FR, i0, step, m };
  if (A.arcs[0].spring - Math.max(FL[Math.round((K.s0 - i0 * step) / step)], 0) < 2) return null;                      // not the valley expected: leave the fill alone
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {                                 // the grid: the deck flat from parapet to parapet, the valley floor beside it
    const x = (-hg + (c + 0.5) * cg) * S - K.mu[0], z = (-hg + (r + 0.5) * cg) * S - K.mu[1], s = x * ax[0] + z * ax[1], w = x * nr[0] + z * nr[1]; if (s < SA0 || s > SA1 || Math.abs(w) > K.skirt) continue;
    gnd[r * n + c] = ((Math.abs(w) <= K.half ? d0 + d1 * s : archFloor(A, s, w)) - alt0) / S;
  }
  return A;
}
const archDeckAt = (A, s) => A.d0 + A.d1 * s;
function archFloor(A, s, w) { const f = clamp(s / A.step - A.i0, 0, A.m - 1.001), i = f | 0, t = f - i, k = clamp((w + A.K.side) / (2 * A.K.side), 0, 1), R = A.FR[i] + (A.FR[i + 1] - A.FR[i]) * t, L = A.FL[i] + (A.FL[i + 1] - A.FL[i]) * t; return R + (L - R) * k; }
/* the arch a point along the deck stands under (-1: a pier or an abutment), and whether (s, altitude) is in the open under it */
function archOf(A, s) { for (let a = 0; a < A.arcs.length; a++) if (Math.abs(s - A.arcs[a].sc) < A.R) return a; return -1; }
function archOpen(A, s, y) { const a = archOf(A, s); if (a < 0) return false; const q = A.arcs[a], dy = y - q.spring; return dy <= 0 || (s - q.sc) * (s - q.sc) + dy * dy < A.R * A.R; }
const _arS = [0, 0];
function archLocal(A, x, z) { const K = A.K, dx = x * A.S - K.mu[0], dz = z * A.S - K.mu[1]; _arS[0] = dx * A.ax[0] + dz * A.ax[1]; _arS[1] = dx * A.nr[0] + dz * A.nr[1]; return _arS; }
/* the ground mesh: the valley floor under and beside the bridge instead of the fill (x, z in the district's own game units) */
function archMeshY(A, x, z, y) { const [s, w] = archLocal(A, x, z); return s < A.SA0 || s > A.SA1 || Math.abs(w) > A.K.skirt ? y : (archFloor(A, s, w) - A.alt0) / A.S; }

/* ---- what is drawn */
const archPt = (A, s, w, y) => [(A.K.mu[0] + A.ax[0] * s + A.nr[0] * w) / A.S, (y - A.alt0) / A.S, (A.K.mu[1] + A.ax[1] * s + A.nr[1] * w) / A.S];
/* the road on the deck, with the ground's own material (so the photo, the markings and the rain stay), and the floor under the bridge:
   water or quay in the colours the photo has on each side of it, since the photo itself shows the deck there */
function archDeck(A, G, mat, uvOf, D) {
  const K = A.K, pos = [], uv = [], idx = [], a = A.SA0 - K.ext, b = A.SA1 + K.ext, ns = 24;
  for (let i = 0; i <= ns; i++) { const s = a + (b - a) * i / ns; for (const w of [-K.half, K.half]) { const p = archPt(A, s, w, archDeckAt(A, s) + 0.04); pos.push(...p); uv.push(uvOf(p[0]), uvOf(p[2])); } if (i) { const q = i * 2; idx.push(q - 2, q, q - 1, q - 1, q, q + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) g.setIndex(idx.map((v, i) => idx[i - i % 3 + [0, 2, 1][i % 3]])), g.computeVertexNormals();
  const deck = new THREE.Mesh(g, mat); deck.castShadow = deck.receiveShadow = true; deck.userData.noAO = true; G.add(deck);
  // the floor: a strip under the bridge, coloured from the photo 9 m to each side
  let px = null, pw = 0; const img = D.ortho && D.ortho.image, box = [archPt(A, a, K.side, 0), archPt(A, a, -K.side, 0), archPt(A, b, K.side, 0), archPt(A, b, -K.side, 0)];
  const u0 = Math.min(...box.map((p) => uvOf(p[0]))), u1 = Math.max(...box.map((p) => uvOf(p[0]))), v0 = Math.min(...box.map((p) => uvOf(p[2]))), v1 = Math.max(...box.map((p) => uvOf(p[2])));
  try { if (img && img.width) { pw = 96; const cv = newCanvas(pw, pw), cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, u0 * img.width, v0 * img.height, (u1 - u0) * img.width, (v1 - v0) * img.height, 0, 0, pw, pw); px = cx.getImageData(0, 0, pw, pw).data; } } catch { px = null; }
  const tint = new THREE.Color(), pick = (s, w) => { if (!px) return tint.setRGB(0.05, 0.13, 0.16); const p = archPt(A, s, w, 0), i = clamp(Math.floor((uvOf(p[0]) - u0) / (u1 - u0) * pw), 0, pw - 1), j = clamp(Math.floor((uvOf(p[2]) - v0) / (v1 - v0) * pw), 0, pw - 1), o = (j * pw + i) * 4; return tint.setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, THREE.SRGBColorSpace); };
  const fp = [], fc = [], fi = [], nf = 40, ws = [-K.half - 1.6, -K.half * 0.4, K.half * 0.4, K.half + 1.6], cl = new THREE.Color(), cr = new THREE.Color();
  for (let i = 0; i <= nf; i++) { const s = A.SA0 + (A.SA1 - A.SA0) * i / nf; cl.copy(pick(s, K.side)); cr.copy(pick(s, -K.side));
    ws.forEach((w) => { const k = (w + K.side) / (2 * K.side); fp.push(...archPt(A, s, w, archFloor(A, s, w) + 0.06)); fc.push((cr.r + (cl.r - cr.r) * k) * 0.8, (cr.g + (cl.g - cr.g) * k) * 0.8, (cr.b + (cl.b - cr.b) * k) * 0.8); });
    if (i) for (let j = 0; j < ws.length - 1; j++) { const q = i * ws.length + j, p = q - ws.length; fi.push(p, q, p + 1, p + 1, q, q + 1); } }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); fg.setIndex(fi); fg.computeVertexNormals();
  if (fg.attributes.normal.getY(0) < 0) fg.setIndex(fi.map((v, i) => fi[i - i % 3 + [0, 2, 1][i % 3]])), fg.computeVertexNormals();
  const floor = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 })); floor.receiveShadow = true; floor.userData.noAO = true; G.add(floor);
}
/* the stone: faces, vaults, piers and parapets, pushed into the batch of the city's dressed-stone walls (positions, normals, colours, uvs) */
function archMasonry(A, B, col) {
  const K = A.K, top = (s) => archDeckAt(A, s) + K.par;
  const quad = (P, nx, ny, nz, k, U) => {                                             // four corners; the winding is put right against the normal wanted
    const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]], cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
    for (const i of (cx * nx + cy * ny + cz * nz >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2])) { B.p.push(P[i][0], P[i][1], P[i][2]); B.n.push(nx, ny, nz); B.c.push(col.r * k, col.g * k, col.b * k); B.u.push(U[i][0], U[i][1]); } };
  const cuts = [A.SA0 - K.ext, A.SA0]; for (const q of A.arcs) { for (let i = 0; i <= 18; i++) cuts.push(q.sc - A.R * Math.cos(Math.PI * i / 18)); } cuts.push(A.SA1, A.SA1 + K.ext);
  const low = (s, a) => (a < 0 ? K.base : A.arcs[a].spring + Math.sqrt(Math.max(0, A.R * A.R - (s - A.arcs[a].sc) * (s - A.arcs[a].sc))));
  for (let i = 0; i < cuts.length - 1; i++) { const sa = cuts[i], sb = cuts[i + 1]; if (sb - sa < 1e-6) continue; const a = archOf(A, (sa + sb) / 2), ya = low(sa, a), yb = low(sb, a);
    for (const sg of [1, -1]) { const w = sg * K.half; quad([archPt(A, sa, w, ya), archPt(A, sb, w, yb), archPt(A, sb, w, top(sb)), archPt(A, sa, w, top(sa))], sg * A.nr[0], 0, sg * A.nr[1], 1, [[sa / 4, ya / 4], [sb / 4, yb / 4], [sb / 4, top(sb) / 4], [sa / 4, top(sa) / 4]]); }      // the two faces
    if (a >= 0) { const q = A.arcs[a], sm = (sa + sb) / 2, ym = low(sm, a), l = Math.hypot(sm - q.sc, ym - q.spring) || 1, ns = -(sm - q.sc) / l, ny = -(ym - q.spring) / l, ua = Math.acos(clamp((q.sc - sa) / A.R, -1, 1)) * A.R / 4, ub = Math.acos(clamp((q.sc - sb) / A.R, -1, 1)) * A.R / 4;
      quad([archPt(A, sa, -K.half, ya), archPt(A, sb, -K.half, yb), archPt(A, sb, K.half, yb), archPt(A, sa, K.half, ya)], ns * A.ax[0], ny, ns * A.ax[1], 0.72, [[ua, 0], [ub, 0], [ub, K.half / 2], [ua, K.half / 2]]); }                                             // the vault
    // parapets: the inner face and the top, on each side
    for (const sg of [1, -1]) { const wi = sg * (K.half - K.parW), wo = sg * K.half, da = archDeckAt(A, sa), db = archDeckAt(A, sb);
      quad([archPt(A, sa, wi, da), archPt(A, sb, wi, db), archPt(A, sb, wi, top(sb)), archPt(A, sa, wi, top(sa))], -sg * A.nr[0], 0, -sg * A.nr[1], 0.95, [[sa / 4, 0], [sb / 4, 0], [sb / 4, 0.25], [sa / 4, 0.25]]);
      quad([archPt(A, sa, wi, top(sa)), archPt(A, sb, wi, top(sb)), archPt(A, sb, wo, top(sb)), archPt(A, sa, wo, top(sa))], 0, 1, 0, 1, [[sa / 4, 0], [sb / 4, 0], [sb / 4, 0.1], [sa / 4, 0.1]]); }
  }
  for (const q of A.arcs) for (const sg of [-1, 1]) { const s = q.sc + sg * A.R;                                                   // the faces of the piers and abutments, under each springing
    quad([archPt(A, s, -K.half, K.base), archPt(A, s, K.half, K.base), archPt(A, s, K.half, q.spring), archPt(A, s, -K.half, q.spring)], -sg * A.ax[0], 0, -sg * A.ax[1], 0.82, [[0, K.base / 4], [K.half / 2, K.base / 4], [K.half / 2, q.spring / 4], [0, q.spring / 4]]); }
}
/* the pack lines the filled bridge with two walls: where they run along the viaduct they go, so that the arches show (x, z in metres) */
function archWallCut(A, V) {
  const K = A.K, loc = (v) => { const dx = v.x * A.S - K.mu[0], dz = v.z * A.S - K.mu[1]; return [dx * A.ax[0] + dz * A.ax[1], dx * A.nr[0] + dz * A.nr[1]]; }, out = [], a = A.SA0 - 0.5, b = A.SA1 + 0.5, near = K.skirt + 1.5;
  for (let i = 0; i < V.length; i++) { const v = V[i], w = V[i + 1]; out.push(v); if (!w) break; const p = loc(v), q = loc(w); if (Math.abs(p[1]) > near || Math.abs(q[1]) > near) continue;
    const ts = [a, b].map((e) => (e - p[0]) / (q[0] - p[0])).filter((t) => t > 1e-3 && t < 1 - 1e-3).sort((x, y) => x - y); for (const t of ts) out.push({ x: v.x + (w.x - v.x) * t, z: v.z + (w.z - v.z) * t, b: v.b + (w.b - v.b) * t, t: v.t + (w.t - v.t) * t }); }
  A.wallGone = (u, v) => { const p = loc({ x: (u.x + v.x) / 2, z: (u.z + v.z) / 2 }); return p[0] > a && p[0] < b && Math.abs(p[1]) < near; };
  return out;
}

/* ---- what stops a craft: a sphere against the bridge (p in the district's own game units); true when the bridge has dealt with it */
function archCollide(A, p, r, onHit) {
  const K = A.K, S = A.S, rm = r * S, sw = archLocal(A, p.x, p.z); let s = sw[0], w = sw[1], y = p.y * S + A.alt0;
  if (s <= A.SA0 || s >= A.SA1 || Math.abs(w) > K.skirt + rm) return false;
  const s_0 = s, w_0 = w, y_0 = y, deck = archDeckAt(A, s), hitS = (sg) => onHit(_cn.set(sg * A.ax[0], 0, sg * A.ax[1])), hitW = (sg) => onHit(_cn.set(sg * A.nr[0], 0, sg * A.nr[1]));
  if (Math.abs(w) <= K.half) {
    if (y >= deck - 0.8) {                                                           // on the deck: the road, and the parapets that keep a craft on it
      if (y - rm < deck) { y = deck + rm; onHit(_cn.set(0, 1, 0)); }
      if (y - rm < deck + K.par && K.half - K.parW - Math.abs(w) < rm) { const sg = w < 0 ? -1 : 1; w = sg * (K.half - K.parW - rm); hitW(-sg); }
    } else {                                                                         // under it: the vault, the piers, the floor
      const a = archOf(A, s);
      if (a < 0) { const sg = w < 0 ? -1 : 1; w = sg * (K.half + rm); hitW(sg); }                                             // caught inside a pier: out by the nearer face
      else { const q = A.arcs[a], ds = s - q.sc, dy = y - q.spring;
        if (dy <= 0) { if (A.R - Math.abs(ds) < rm) { const sg = ds < 0 ? -1 : 1; s = q.sc + sg * (A.R - rm); hitS(-sg); } }
        else { const d = Math.hypot(ds, dy); if (d > A.R - rm) { const f = Math.max(0, A.R - rm) / d; s = q.sc + ds * f; y = q.spring + dy * f; onHit(_cn.set(-ds / d * A.ax[0], -dy / d, -ds / d * A.ax[1])); } } }
      const fl = archFloor(A, s, w); if (y - rm < fl) { y = fl + rm; onHit(_cn.set(0, 1, 0)); }
    }
  } else {                                                                           // beside it: the faces of the bridge, and the valley floor
    if (y < deck + K.par && !archOpen(A, s, y) && Math.abs(w) - K.half < rm) { const sg = w < 0 ? -1 : 1; w = sg * (K.half + rm); hitW(sg); }
    const fl = archFloor(A, s, w); if (y - rm < fl) { y = fl + rm; onHit(_cn.set(0, 1, 0)); }
  }
  if (s !== s_0 || w !== w_0) { p.x = (K.mu[0] + A.ax[0] * s + A.nr[0] * w) / S; p.z = (K.mu[1] + A.ax[1] * s + A.nr[1] * w) / S; } if (y !== y_0) p.y = (y - A.alt0) / S;
  return true;
}
/* is a point in something solid there: true or false inside the bridge's zone, null outside it (the height field answers) */
function archBlocked(A, x, y, z) {
  const K = A.K, sw = archLocal(A, x, z), s = sw[0], w = sw[1]; if (s <= A.SA0 || s >= A.SA1 || Math.abs(w) > K.skirt) return null;
  const alt = y * A.S + A.alt0; if (alt < archFloor(A, s, w) + 0.1) return true; if (Math.abs(w) > K.half) return false;
  const deck = archDeckAt(A, s); return alt < deck + 0.1 && !archOpen(A, s, alt) ? true : Math.abs(w) > K.half - K.parW && alt < deck + K.par;
}
/* under the deck, in the open of an arch (world axes): the freestyle pays for it, and the ground there is the valley floor, not the road above */
function archUnder(x, y, z) {
  const A = world.city && city.col && city.col.arche; if (!A) return null; const o = city.off, sw = archLocal(A, x - o.x, z - o.z), s = sw[0], w = sw[1]; if (s <= A.SA0 || s >= A.SA1 || Math.abs(w) > A.K.half) return null;
  const alt = (y - o.y) * A.S + A.alt0; return alt < archDeckAt(A, s) - 0.8 && archOpen(A, s, alt) ? (archFloor(A, s, w) - A.alt0) / A.S + o.y : null;
}
/* the ground under a craft: the height field, except under the viaduct */
function groundUnder(p) { const f = archUnder(p.x, p.y, p.z); return f === null ? world.groundAt(p.x, p.z) : f; }
