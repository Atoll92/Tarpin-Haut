/* ------------------------------------------------------------------ buildings dressed after the photographs of Matthieu Colin
   Two buildings of Marseille global that the packs hold as plain extruded outlines, found there by their number (see CLAUDE.md), get what
   his pictures show and an outline cannot say:
   - the FRAC (Kengo Kuma, boulevard de Dunkerque): its tower at the tip of the block and its main body along rue Vincent-Leblanc (both
     checked on a satellite view: the tower's panels show round its roof, the main body has the planted terrace): a skin of white glass panels set in a chequer a hand's breadth off the
     walls, each tilted its own way, from above the ground floor to past the roof line, lit a cold white at night;
   - the roof of the Cité radieuse: the parapet, the tall board-marked block of the lifts, the two flared ventilation stacks, the glazed box
     on stilts and its paddling pool in turquoise mosaic, the vault of the gymnasium, the wall of the open-air stage. Their places along the
     roof were read on a satellite view (looked at, not copied): from the north end, the stage wall, the gymnasium some 45 m in, the lifts and
     the stacks near the middle, the box on stilts some 20 m south of the middle and the pool south of it.
   A building is dressed only if the pack's record still has the height expected of it. */
const COLIN = { global: { frac: [[28477, 24, 38], [24746, 10, 20]], ndmont: [0, 7, 14], gare: [7766, 4816, 4815], victor: 21337, bourse: 347, opera: 21817, charite: [1693, 1782], silo: 28673, hoteldieu: 24714, prefecture: 24689 }, 'global-s3': { radieuse: 1558 }, 'global-n1': { tower: true, marseillaise: [32, 115, 140], porteBleue: 136 }, 'global-c2': { orient: [1716, 1717] }, 'global-s6': { borely: 478, callelongue: [55, 56] }, 'global-cal0': { village: 'montredon' }, 'global-cal1': { village: 'goudes', semaphore: 916 } };
const COLIN_K = LITE ? 0.5 : 1;                                                                                            // phones: half linear canvas resolution (1/4 VRAM, ~60 MB saved on centre)
function colinExtras(D, G, S, Bs, segs) { for (const _ of colinExtrasGen(D, G, S, Bs, segs)) { /* all at once */ } }
function* colinExtrasGen(D, G, S, Bs, segs) {
  const C = COLIN[D.head.id]; if (!C) return;
  let n0 = G.children.length; function* weld() { if (G.children.length > n0) { yield; colinWeld(G, n0); n0 = G.children.length; } yield; }                      // what a builder just added: its still parts welded by material
  for (const [i, h0, h1] of C.frac || []) { const b = Bs[i], h = b ? (b.eave - b.base) * S : 0; if (h > h0 && h < h1) { colinFrac(G, S, b); yield* weld(); } }
  if (C.tower) {                                                                                                         // the CMA CGM tower in its own district: the tallest building there, the glass bodies set round its outline
    let best = null; for (const b of Bs) { const h = (b.eave - b.base) * S; if (h > 125 && (!best || h > (best.eave - best.base) * S)) best = b; }
    if (best) { const R = best.rings[0]; let len = 0, th = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > len) { len = d; th = Math.atan2(q[1] - p[1], q[0] - p[0]); } }
      const ca = Math.cos(th), sa = Math.sin(th); for (const p of R) { const u = p[0] * ca + p[1] * sa, v = -p[0] * sa + p[1] * ca; x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v); }
      const um = (x0 + x1) / 2, vm = (z0 + z1) / 2, hl = (x1 - x0) / 2 * S, hw = (z1 - z0) / 2 * S, g = towerModel((best.eave - best.base) * S + 1.5, 0.985);      // the model: 36 m over its two bodies (X, set along the long side, as seen from the sea), 30 m deep (Z)
      g.scale.set(Math.max(1, hl * 2.2 / 36) / S, 1 / S, Math.max(1, hw * 2.2 / 30) / S); g.position.set(um * ca - vm * sa, best.base, um * sa + vm * ca); g.rotation.y = -th; G.add(g); farTower.real = true; if (farTower.g) farTower.g.visible = false; } yield; }
  n0 = G.children.length;
  if (C.radieuse !== undefined) { const b = Bs[C.radieuse]; if (b && (b.eave - b.base) * S > 48) { colinRadieuse(G, S, b, segs); yield* weld(); if ((D.head.landmarks.open || []).includes(C.radieuse)) { colinUnite(G, S, b, segs); yield; } } } n0 = G.children.length;      // the Unité's body is not welded: the painted sides of its loggias overlap other parts at the same depth, and the pattern of that flicker would change
  if (C.ndmont) { const [i, h0, h1] = C.ndmont, b = Bs[i], h = b ? (b.eave - b.base) * S : 0; if (h > h0 && h < h1) { colinNDMont(G, S, b, segs); yield* weld(); } }
  if (C.gare) { const [i, j, k] = C.gare, b = Bs[i], sh = Bs[j], hh = Bs[k], h = b ? (b.eave - b.base) * S : 0; if (h > 14 && h < 20 && sh && hh) { colinGare(G, S, b, sh, hh, segs); yield* weld(); } }
  if (C.orient) { const [i, j] = C.orient, b1 = Bs[i], b2 = Bs[j]; if (b1 && b2 && (b1.eave - b1.base) * S > 4 && (b1.eave - b1.base) * S < 9) { colinOrient(G, S, b1, b2, segs); yield* weld(); } }
  if (C.marseillaise) { const [i, h0, h1] = C.marseillaise, b = Bs[i], h = b ? (b.eave - b.base) * S : 0; if (h > h0 && h < h1) { colinMarseillaise(G, S, b); yield* weld(); } }
  if (C.victor !== undefined) { const b = Bs[C.victor], h = b ? (b.eave - b.base) * S : 0; if (h > 8 && h < 14) { colinVictor(G, S, b, segs); yield* weld(); } }
  if (C.borely !== undefined) { const b = Bs[C.borely], h = b ? (b.eave - b.base) * S : 0; if (h > 10 && h < 17) { colinBorely(G, S, b); yield* weld(); } }
  for (const i of C.callelongue || []) { const b = Bs[i], h = b ? (b.eave - b.base) * S : 0; if (h > 14 && h < 22) { colinCallelongue(G, S, b, i); yield* weld(); } }
  if (C.bourse !== undefined) { const b = Bs[C.bourse], h = b ? (b.eave - b.base) * S : 0; if (h > 22 && h < 31) { colinBourse(G, S, b, segs); yield* weld(); } }
  if (C.opera !== undefined) { const b = Bs[C.opera], h = b ? (b.eave - b.base) * S : 0; if (h > 17 && h < 25) { colinOpera(G, S, b, segs); yield* weld(); } }
  if (C.charite) { const [i, j] = C.charite, b = Bs[i], ch = Bs[j], h = b ? (b.eave - b.base) * S : 0; if (h > 12 && h < 27) { colinCharite(G, S, b, ch && (ch.eave - ch.base) * S < 16 ? ch : null, segs); yield* weld(); } }
  if (C.silo !== undefined) { const b = Bs[C.silo], h = b ? (b.eave - b.base) * S : 0; if (h > 6 && h < 12) { colinSilo(G, S, b, segs); yield* weld(); } }
  if (C.hoteldieu !== undefined) { const b = Bs[C.hoteldieu], h = b ? (b.eave - b.base) * S : 0; if (h > 20 && h < 28) { colinHotelDieu(G, S, b, segs); yield; } } n0 = G.children.length;        // not welded: its parts overlap at the same depth over whole areas, and the pattern of that flicker would change
  if (C.prefecture !== undefined) { const b = Bs[C.prefecture], h = b ? (b.eave - b.base) * S : 0; if (h > 22 && h < 30) { colinPrefecture(G, S, b, segs); yield; } } n0 = G.children.length;        // not welded: its parts overlap at the same depth over whole areas, and the pattern of that flicker would change
  if (C.village) { colinVillage(G, S, Bs, C.village); yield; } n0 = G.children.length;
  if (C.semaphore !== undefined) { const b = Bs[C.semaphore], h = b ? (b.eave - b.base) * S : 0; if (h > 6 && h < 11) { colinSemaphore(G, S, b, segs); yield; } } n0 = G.children.length;
  if (C.porteBleue !== undefined) { const b = Bs[C.porteBleue]; colinPorteBleue(G, S, b && Math.abs(b.base * S + 10.2) < 2 ? b.base : -10.2 / S, segs); yield* weld(); }
}
/* The builders below hang a hundred small parts on the city, some straight on it, some in groups of their own (one a wall for the
   arcades of the Vieille Charité); none of them moves afterwards. What one builder added is put under one group, set at the place of the
   first piece so that the welded vertices stay small numbers, and the parts that share a material become one mesh (compactGroup,
   13-monuments.js: same triangles, same materials, same shadows). Instanced, transparent and multi-material parts stay where they were. */
function colinWeld(G, n0) {
  const log = window.__weldLog, t0 = log ? performance.now() : 0;
  const L = G.children.slice(n0).filter((o) => o.isGroup || (o.isMesh && !o.isInstancedMesh && !o.children.length && !Array.isArray(o.material) && !o.material.transparent && !o.userData.keep));
  if (L.length) { const w = new THREE.Group(); w.name = 'colinWeld'; w.position.copy(L[0].position); G.add(w);
    for (const o of L) { o.position.sub(w.position); w.add(o); }
    compactGroup(w); }
  if (log) log.push({ g: G, colin: performance.now() - t0 });
}
function colinInside(R, x, z) { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > z) !== (R[j][1] > z) && x < (R[j][0] - R[i][0]) * (z - R[i][1]) / (R[j][1] - R[i][1]) + R[i][0]) c = !c; return c; }
function colinFrac(G, S, b) {
  const back = new THREE.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.55, metalness: 0.15 });
  const R = b.rings[0], n = R.length, pw = 1.0 / S, ph = 1.4 / S, y0 = b.base + 3.8 / S, rows = Math.ceil((b.eave - y0 + 1.5 / S) / ph), M = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new V3(pw * 0.94, ph * 0.94, 0.05 / S), p3 = new V3();
  for (let i = 0; i < n; i++) {
    const a = R[i], c = R[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz); if (len < pw * 1.5) continue;
    const ux = dx / len, uz = dz / len; let nx = uz, nz = -ux; if (colinInside(R, (a[0] + c[0]) / 2 + nx * 0.6 / S, (a[1] + c[1]) / 2 + nz * 0.6 / S)) { nx = -nx; nz = -nz; }          // the side of the wall that looks out
    const cols = Math.floor(len / pw), yaw = Math.atan2(nx, nz);
    { const hW = b.eave - b.base, wall = new THREE.Mesh(new THREE.PlaneGeometry(len, hW), back); wall.position.set((a[0] + c[0]) / 2 + nx * 0.12 / S, b.base + hW / 2, (a[1] + c[1]) / 2 + nz * 0.12 / S); wall.rotation.y = yaw; wall.receiveShadow = true; G.add(wall); }      // the wall behind the panels: pale and plain, in place of the photo of an ordinary front
    for (let k = 0; k < cols; k++) for (let j = 0; j < rows; j++) { if ((k + j + i) % 2) continue; const t = (k + 0.5) * len / cols;
      p3.set(a[0] + ux * t + nx * 0.42 / S, y0 + (j + 0.5) * ph, a[1] + uz * t + nz * 0.42 / S); e.set(((k * 7 + j * 3) % 3 - 1) * 0.15, yaw + (((k * 5 + j) % 4) - 1.5) * 0.1, 0, 'YXZ'); q.setFromEuler(e); m4.compose(p3, q, sc); M.push(m4.clone()); }
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xf1f4f6, roughness: 0.2, metalness: 0.08, envMapIntensity: 1.1, emissive: 0xcfe0ff, emissiveIntensity: 0 }), im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, M.length);
  M.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = true; im.userData.noAO = true; G.add(im); amb.night.push({ mat, key: 'emissiveIntensity', day: 0, night: 0.6 });
}
function colinRadieuse(G, S, b, segs) {
  // the frame of the roof: along the longest side of the outline, centred on its extent (the corners are not spread evenly: their mean is not the middle)
  const R = b.rings[0]; let best = 0, th = 0; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > best) { best = d; th = Math.atan2(q[1] - p[1], q[0] - p[0]); } }
  if (Math.sin(th) > 0) th += Math.PI;                                                                                  // +X of the roof: along the building, towards the north
  const ca = Math.cos(th), sa = Math.sin(th); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of R) { const u = p[0] * ca + p[1] * sa, v = -p[0] * sa + p[1] * ca; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, cx = um * ca - vm * sa, cz = um * sa + vm * ca, L = (u1 - u0) / 2 * S, W = (v1 - v0) / 2 * S;       // the middle of the roof (game units), half length and half width (metres)
  const g = new THREE.Group(), std = (c, r = 0.9, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), conc = std(0xbfb3a1), dark = std(0x23272b, 0.3, 0.4), frame = std(0x7a3b22, 0.7), pool = std(0x0d8a8c, 0.25, 0.1);
  const box = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const solid = (x, z, y1, r) => { const wx = cx + (x * ca - z * sa) / S, wz = cz + (x * sa + z * ca) / S; segs.push([wx, wz, wx, wz, b.eave, b.eave + y1 / S, r / S]); };
  box(L * 2, 1.6, 0.3, 0, 0, W - 0.15, conc); box(L * 2, 1.6, 0.3, 0, 0, -W + 0.15, conc); box(0.3, 1.6, W * 2, L - 0.15, 0, 0, conc); box(0.3, 1.6, W * 2, -L + 0.15, 0, 0, conc);          // the parapet
  box(8.5, 12, 8, -3, 0, -1.5, conc); box(0.12, 5, 0.12, -3, 12, -1.5, dark); solid(-3, -1.5, 12, 5.6);                                                                                       // the block of the lifts, its mast
  const prof = [[1.5, 0], [1.45, 3], [1.7, 6.5], [2.5, 9.2], [2.75, 9.6], [2.45, 9.6]].map(([r, y]) => new THREE.Vector2(r, y));
  for (const [x, z] of [[6, -4.5], [-12, 4]]) { const o = new THREE.Mesh(new THREE.LatheGeometry(prof, 20), conc); o.position.set(x, 0, z); o.scale.set(1, 1, 0.72); o.castShadow = true; g.add(o); solid(x, z, 9.6, 2.4); }      // the ventilation stacks
  { const x = -21, z = -1.5; for (const px of [-6, 0, 6]) for (const pz of [-3, 3]) box(0.35, 3.2, 0.35, x + px, 0, z + pz, conc); box(15, 0.4, 8.5, x, 3.2, z, conc); box(15, 0.5, 8.5, x, 6.9, z, conc);                      // the box on stilts: slabs, glass, frames
    box(14.6, 3.3, 8.1, x, 3.6, z, dark); for (let k = 0; k <= 10; k++) box(0.12, 3.3, 8.3, x - 7.3 + k * 1.46, 3.6, z, frame); box(14.8, 0.12, 8.3, x, 5.2, z, frame); solid(x, z, 7.4, 6.5);
    box(12.4, 0.35, 8.6, x - 15, 0, 1, conc); box(11.6, 0.06, 7.8, x - 15, 0.35, 1, pool); }                                                                                              // the paddling pool
  { const o = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 22, 18, 1, false, 0, Math.PI), conc); o.rotation.z = Math.PI / 2; o.rotation.y = Math.PI / 2; o.position.set(L - 45, 0, 0); o.scale.set(1, 1, 0.95); o.castShadow = true; g.add(o); box(22, 2.2, 10.4, L - 45, 0, 0, conc); solid(L - 45, 0, 5.2, 7); }      // the gymnasium: a vault like a hull turned over
  box(0.4, 5.5, 13, L - 9, 0, 0, conc); box(5, 0.7, 9, L - 13, 0, 0, conc);                                                                                                               // the stage and its wall
  g.scale.setScalar(1 / S); g.position.set(cx, b.eave, cz); g.rotation.y = -th; G.add(g);
}

/* ------------------------------------------------------------------ La Marseillaise (Jean Nouvel, quai d'Arenc), 2 December 2026
   The pack holds it as a plain block of 127 m. What the street panoramas of Panoramax (June 2025) and Street View (October 2024, looked at,
   nothing copied) show: glass behind a lattice of thin concrete sunshades, a fin every bay and a shelf every floor, painted in some
   thirty shades of the city: the blues of the sky, mostly on the east front where a deep blue patch runs across the middle; the white
   of the clouds on the south front and at every edge; the reds of the roof tiles low on the fronts and in a block of squares half-way
   up the north one. Half-way up the south front two floors are set back behind planting. Above the roof the lattice goes on, empty,
   white against the sky, round a terrace with trees. Here: on each wall of the block a skin of glass and floor edges, the fins a metre in
   front of it on a second skin cut out by its alpha, the open crown in thin white bars, a few trees. The west front, towards the sea,
   was not seen in any picture: it is given blues and whites like the east one, paler. No collisions for the crown. */
function colinMarseillaise(G, S, b) {
  const R = b.rings[0], n = R.length, u = 1 / S, hW = b.eave - b.base, hM = hW * S, FL = 31, fh = hM / FL, BAY = 1.35, ppm = 8 * COLIN_K;
  const rnd = (k) => { const v = Math.sin(k * 12.9898 + 4.1414) * 43758.5453; return v - Math.floor(v); };
  const BLUE = ['#1f58b8', '#2a6fd0', '#3f86dc', '#6aa3e6', '#93bdec', '#b9d4f1'], WHITE = ['#f4f3ee', '#ecebe5', '#fafaf7', '#e4e6e6'], RED = ['#b9472f', '#c95a3c', '#d9764f', '#e39a72', '#a63d2c'];
  const pick = (A, r) => A[Math.min(A.length - 1, Math.floor(r * A.length))];
  // the colour of the fin of a cell: side 0 south, 1 east, 2 north, 3 west; x across the front (0..1, as seen from outside, left to right), v up it
  const fin = (side, x, v, r, r2) => {
    const edge = Math.min(x, 1 - x) < 0.07 || v > 0.94, low = Math.max(0, 0.34 - v) / 0.34;
    if (side === 0) return r < low * 0.5 ? pick(RED, r2) : r < 0.2 + 0.25 * (1 - v) ? pick(BLUE.slice(3), r2) : pick(WHITE, r2);
    if (side === 2) { if (x > 0.5 && x < 0.95 && v > 0.36 && v < 0.56) return r < 0.6 ? pick(RED, r2) : pick(WHITE, r2); return edge ? pick(WHITE, r2) : r < low * 0.35 ? pick(RED, r2) : r < 0.75 ? pick(BLUE, 0.25 + r2 * 0.75) : pick(WHITE, r2); }
    const d = Math.hypot((x - 0.56) * 1.5 - (v - 0.5) * 0.45, (v - 0.5) * 1.1), deep = Math.max(0, 1 - d / 0.42), pale = side === 3 ? 0.35 : 0;      // the deep patch leans across the middle
    if (edge) return pick(WHITE, r2); if (x < 0.3 && v < 0.2 && r < 0.5) return pick(RED, r2);
    return r < 0.18 + pale ? pick(WHITE, r2) : pick(BLUE, Math.min(0.999, Math.max(0, 1 - deep - pale * 0.5) * 0.8 + r2 * 0.2));
  };
  const bars = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new V3(), sc = new V3();
  const bar = (x, y, z, sx, sy, sz, yaw, roll) => { p3.set(x, y, z); e.set(0, yaw, roll || 0, 'YXZ'); q.setFromEuler(e); sc.set(sx, sy, sz); m4.compose(p3, q, sc); bars.push(m4.clone()); };
  let cx = 0, cz = 0; for (const p of R) { cx += p[0] / n; cz += p[1] / n; }
  for (let i = 0; i < n; i++) {
    const a = R[i], c = R[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz), lenM = len * S; if (lenM < 6) continue;
    const ux = dx / len, uz = dz / len; let nx = uz, nz = -ux; if (colinInside(R, (a[0] + c[0]) / 2 + nx * 0.6 * u, (a[1] + c[1]) / 2 + nz * 0.6 * u)) { nx = -nx; nz = -nz; }
    const yaw = Math.atan2(nx, nz), side = Math.abs(nz) > Math.abs(nx) ? (nz > 0 ? 0 : 2) : (nx > 0 ? 1 : 3);      // the canvas of a front is read from outside: its left is the viewer's left
    const W = Math.round(lenM * ppm), H = Math.round(hM * ppm), ga = newCanvas(W, H), g = ga.getContext('2d'), la = newCanvas(W, H), l = la.getContext('2d'), em = newCanvas(W, H), y = em.getContext('2d'), cols = Math.round(lenM / BAY), bw = W / cols, rh = H / FL;
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, side === 2 ? '#4d6a84' : '#6d8fad'); gr.addColorStop(1, side === 2 ? '#22303d' : '#2c3d4d'); g.fillStyle = gr; g.fillRect(0, 0, W, H); y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
    for (let f = 0; f < FL; f++) { const v = (f + 0.5) / FL, y0 = H - (f + 1) * rh, back = side === 0 && f >= 12 && f <= 13;           // row f from the ground; the two floors set back on the south front
      for (let k = 0; k < cols; k++) { const x = (k + 0.5) / cols, id = i * 7919 + f * 131 + k, r = rnd(id), r2 = rnd(id + 0.37), x0 = k * bw;
        if (back) { g.fillStyle = r < 0.45 ? '#2f4a2c' : '#141b20'; g.fillRect(x0, y0, bw + 1, rh); continue; }
        if (r2 < 0.22) { g.fillStyle = 'rgba(226,230,228,0.55)'; g.fillRect(x0 + 1, y0 + rh * 0.12, bw - 1, rh * (0.25 + r * 0.5)); }                // a blind half down
        if (rnd(id + 0.71) < 0.4) { y.fillStyle = `rgba(255,${226 + Math.floor(r * 24)},${180 + Math.floor(r2 * 50)},${0.4 + r * 0.6})`; y.fillRect(x0 + 1, y0 + rh * 0.16, bw - 1, rh * 0.72); }
        l.fillStyle = fin(side, x, v, r, r2); l.fillRect(x0, y0, Math.max(2, bw * 0.34), rh); if (r < 0.3) l.fillRect(x0, y0 + rh * (0.3 + r2 * 0.4), bw, Math.max(1, rh * 0.06)); }       // the fin of the bay, and now and then a shelf across it
      g.fillStyle = '#e9e8e2'; g.fillRect(0, y0 + rh - Math.max(2, rh * 0.11), W, Math.max(2, rh * 0.11)); if (!back) { l.fillStyle = side === 2 ? '#dfe2e2' : '#f4f3ee'; l.fillRect(0, y0 + rh - Math.max(2, rh * 0.09), W, Math.max(2, rh * 0.09)); } }
    const glass = new THREE.MeshStandardMaterial({ map: toTex(ga, true, false), roughness: 0.25, metalness: 0.45, envMapIntensity: 1.1, emissive: 0xffffff, emissiveMap: toTex(em, true, false), emissiveIntensity: 0 }); amb.night.push({ mat: glass, key: 'emissiveIntensity', day: 0, night: 0.9 });
    const lat = new THREE.MeshStandardMaterial({ map: toTex(la, true, false), roughness: 0.8, alphaTest: 0.4, side: THREE.DoubleSide });
    const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
    for (const [mat, off, grow] of [[glass, 0.25, 0], [lat, 1.1, 1.1]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(len + grow * 2 * u, hW), mat); m.position.set(mx + nx * off * u, b.base + hW / 2, mz + nz * off * u); m.rotation.y = yaw; m.receiveShadow = true; G.add(m); }
    // the crown: the lattice goes on above the roof, three storeys of posts, rails and braces with nothing behind
    const CH = 2.6 * fh, t = 0.22 * u, posts = Math.round(lenM / (BAY * 2));
    for (let k = 0; k <= posts; k++) { const s = k / posts, px = a[0] + dx * s + nx * 1.1 * u, pz = a[1] + dz * s + nz * 1.1 * u, hh = CH * (0.72 + 0.28 * rnd(i * 53 + k));        // an uneven top edge, as if left unfinished
      bar(px, b.eave + hh * u / 2, pz, t, hh * u, t, yaw); if (k < posts && k % 2 === (i % 2)) { const L2 = Math.hypot(lenM / posts, fh); bar(px + dx / posts / 2, b.eave + (fh * 1.5) * u, pz + dz / posts / 2, L2 * u, t * 0.8, t * 0.8, Math.atan2(-uz, ux), (k % 4 < 2 ? 1 : -1) * Math.atan2(fh, lenM / posts)); } }
    for (let j = 1; j <= 2; j++) bar(mx + nx * 1.1 * u, b.eave + j * fh * u, mz + nz * 1.1 * u, len + 2.2 * u, t, t, Math.atan2(-uz, ux));
  }
  const white = new THREE.MeshStandardMaterial({ color: 0xf3f2ec, roughness: 0.7 }), im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), white, bars.length); bars.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = true; im.userData.noAO = true; G.add(im);
  const leaf = new THREE.MeshStandardMaterial({ color: 0x3d6a38, roughness: 0.95 }), tg = new THREE.IcosahedronGeometry(1, 1);        // the trees of the terrace, between the bars
  for (let k = 0; k < 9; k++) { const p = R[k % n], s = 0.25 + 0.5 * rnd(k + 90), r = (1.6 + 1.4 * rnd(k + 40)) * u, m = new THREE.Mesh(tg, leaf); m.position.set(cx + (p[0] - cx) * s, b.eave + r * 1.3 + 0.8 * u, cz + (p[1] - cz) * s); m.scale.set(r, r * 1.25, r); m.castShadow = true; G.add(m); }
}

/* ------------------------------------------------------------------ Notre-Dame-du-Mont (place Notre-Dame-du-Mont), 2 December 2026
   The pack holds the church as two low outlines (buildings 0 and 1 of the centre) under a roof read from the LiDAR, which already gives
   the long ridge of the nave; its front on the square and its bell tower were missing. After Street View (January 2022 and November
   2025, looked at): a front of pale stone in three parts, the nave under a pediment that holds a coloured panel and carries a cross,
   an aisle each side under a half-pediment, a tall door in the middle and a smaller one each side with a round window above; at the
   south end of the front the square tower: two arched windows over its door, a balustrade, the clock, the belfry open on four
   sides, a small dome and a cross, 29 m in all (the height the LiDAR gives there). The front follows the west edge of the outline
   (metres of the level, x east, z south: from 540, 650 to 536, 682). The tower collides, the pediment does not. */
function colinNDMont(G, S, b, segs) {
  const u = 1 / S, A = [540, 650], dx = -0.124, dz = 0.992, nx = -0.992, nz = -0.124, yaw = Math.atan2(nx, nz), y0 = b.base;
  const at = (t, o, h) => new V3((A[0] + dx * t + nx * o) * u, y0 + h * u, (A[1] + dz * t + nz * o) * u);
  const stone = new THREE.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.9 }), grey = new THREE.MeshStandardMaterial({ color: 0xb4b2aa, roughness: 0.6, metalness: 0.15 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.8 });
  const paint = (wM, hM, ppm, draw) => { ppm *= COLIN_K; const c = newCanvas(Math.round(wM * ppm), Math.round(hM * ppm)), x = c.getContext('2d'); x.fillStyle = '#e8dfca'; x.fillRect(0, 0, c.width, c.height);
    for (let r = 0; r * 0.42 < hM; r++) { x.fillStyle = 'rgba(120,105,80,0.10)'; x.fillRect(0, c.height - r * 0.42 * ppm, c.width, 1); }                                  // the courses of the stone
    const R = (X, Y, W, H, col) => { x.fillStyle = col; x.fillRect(X * ppm, c.height - (Y + H) * ppm, W * ppm, H * ppm); }, O = (X, Y, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(X * ppm, c.height - Y * ppm, r * ppm, 0, 6.2832); x.fill(); };
    const arch = (X, Y, W, H, col) => { R(X - W / 2, Y, W, H - W / 2, col); O(X, Y + H - W / 2, W / 2, col); };
    draw({ R, O, arch, x, c, ppm }); const t = toTex(c, true, true); t.anisotropy = ANISO; return t; };
  const mesh = (geo, mat, pos, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.copy(pos); m.rotation.y = yaw; m.castShadow = shadow; m.receiveShadow = true; G.add(m); return m; };
  const box = (w, h, d, mat, t, o, y) => mesh(new THREE.BoxGeometry(w * u, h * u, d * u), mat, at(t, o, y + h / 2));
  // ---- the front: one slab cut to the outline of the nave and its two aisles (X along the front from its north end, Y up), 1.2 m thick
  const FW = 22, FH = 17.4, T0 = 1, sh = new THREE.Shape(); [[0, 0], [22, 0], [22, 9.8], [16.6, 12.7], [16.6, 13.3], [11, 17.4], [5.4, 13.3], [5.4, 12.7], [0, 9.8]].forEach(([X, Y], k) => k ? sh.lineTo((X - FW / 2) * u, Y * u) : sh.moveTo((X - FW / 2) * u, Y * u));
  const ft = paint(FW, FH, 28, ({ R, O, x, c, ppm }) => {
    for (const X of [5.5, 7.7, 13.75, 15.95]) R(X, 0.6, 0.55, 12.1, '#d9cfb6');                                                    // the pilasters of the nave front
    for (const X of [0.25, 21.2]) R(X, 0.6, 0.55, 8.7, '#d9cfb6');
    R(0, 0, FW, 0.6, '#cbc1a8'); R(5.2, 12.7, 11.6, 0.6, '#f3ecda'); R(5.5, 11.9, 11.0, 0.55, '#d6ccb2');                            // plinth, cornice, the band of the inscription
    R(0, 9.25, 5.4, 0.35, '#f3ecda'); R(16.6, 9.25, 5.4, 0.35, '#f3ecda');
    R(9.2, 0.6, 3.6, 6.5, '#d4cab0'); R(9.6, 0.6, 2.8, 5.7, '#4a3626'); R(9.0, 7.1, 4.0, 0.35, '#f3ecda'); R(10.95, 0.6, 0.1, 5.7, '#2e2118');    // the great door in its frame, its two leaves
    for (const X of [2.7, 19.3]) { R(X - 1.25, 0.6, 2.5, 4.4, '#d4cab0'); R(X - 0.95, 0.6, 1.9, 3.7, '#4a3626'); R(X - 1.4, 5.0, 2.8, 0.3, '#f3ecda'); O(X, 7.3, 0.95, '#d4cab0'); O(X, 7.3, 0.7, '#3a4650'); }    // the side doors, a round window over each
    R(8.6, 8.4, 4.8, 2.4, '#ded4bc');                                                                                            // a blind panel over the great door
    const px = (X, Y) => [X * ppm, c.height - Y * ppm];                                                                           // the coloured panel of the pediment: gold ground, figures in blue and red
    x.fillStyle = '#c9a54a'; x.beginPath(); x.moveTo(...px(7.6, 13.6)); x.lineTo(...px(14.4, 13.6)); x.lineTo(...px(11, 16.1)); x.closePath(); x.fill();
    for (let k = 0; k < 7; k++) { x.fillStyle = ['#2f5fa8', '#a8402f', '#e9e2cf', '#3f7a5a'][k % 4]; x.fillRect((8.6 + k * 0.72) * ppm, c.height - (13.75 + 1.3 * (1 - Math.abs(k - 3) / 3.4)) * ppm, 0.42 * ppm, 1.25 * (1 - Math.abs(k - 3) / 4.5) * ppm); }
  }); ft.repeat.set(S / FW, S / FH); ft.offset.set(0.5, 0);                                                                       // the caps of the slab take the shape's own coordinates (scene units) as texture coordinates
  const front = new THREE.MeshStandardMaterial({ map: ft, roughness: 0.9 }), slab = mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.2 * u, bevelEnabled: false }), [front, stone], at(T0 + FW / 2, 0.1, 0));
  void slab; for (const [X, Y, W] of [[11, 12.7, 12.2], [2.7, 9.25, 5.6], [19.3, 9.25, 5.6]]) box(W, 0.4, 1.9, stone, T0 + X, 0.95, Y);                 // the cornices stand out of the wall
  box(0.22, 1.7, 0.22, grey, T0 + 11, 0.7, 17.4); box(0.95, 0.22, 0.22, grey, T0 + 11, 0.7, 18.45);                                 // the cross of the pediment
  // ---- the bell tower, at the south end of the front
  const TT = 26, TO = -3.0, TW = 6.2, tt = paint(TW, 17.5, 28, ({ R, arch, O }) => { R(0, 0, TW, 0.6, '#cbc1a8'); R(0, 0.6, 0.5, 16.9, '#d9cfb6'); R(TW - 0.5, 0.6, 0.5, 16.9, '#d9cfb6'); R(0, 9.6, TW, 0.4, '#f3ecda'); R(0, 16.9, TW, 0.6, '#f3ecda');
    R(2.2, 0.6, 1.8, 3.4, '#4a3626'); for (const X of [2.0, 4.2]) arch(X, 5.0, 1.3, 3.6, '#3a4650'); O(TW / 2, 13.4, 1.25, '#f6f2e6'); O(TW / 2, 13.4, 1.05, '#fbf9f2'); R(TW / 2 - 0.05, 13.4, 0.1, 0.8, '#222'); R(TW / 2, 13.35, 0.55, 0.1, '#222'); });       // door, two arched windows, the clock
  const side = new THREE.MeshStandardMaterial({ map: tt, roughness: 0.9 }); box(TW, 17.5, TW, [side, side, stone, stone, side, side], TT, TO, 0);
  box(TW + 0.5, 0.35, TW + 0.5, stone, TT, TO, 17.5); for (const [a, c2] of [[TW / 2 + 0.1, 0], [-TW / 2 - 0.1, 0]]) { box(0.18, 0.9, TW + 0.4, stone, TT + a, TO + c2, 17.85); box(TW + 0.4, 0.9, 0.18, stone, TT, TO + a, 17.85); }                // the ledge and its balustrade
  const bt = paint(4.6, 6, 28, ({ R, arch }) => { R(0, 0, 0.45, 6, '#d9cfb6'); R(4.15, 0, 0.45, 6, '#d9cfb6'); R(0, 5.5, 4.6, 0.5, '#f3ecda'); arch(2.3, 0.8, 1.9, 4.2, '#23272b'); R(1.4, 0.8, 1.8, 0.9, '#6a5a44'); }), bs = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.9 });
  box(4.6, 6, 4.6, [bs, bs, stone, stone, bs, bs], TT, TO, 17.85); box(5.1, 0.35, 5.1, stone, TT, TO, 23.85);                         // the belfry, open on four sides
  const lan = new THREE.Mesh(new THREE.CylinderGeometry(1.25 * u, 1.4 * u, 2.2 * u, 12), stone); lan.position.copy(at(TT, TO, 25.3)); lan.castShadow = true; G.add(lan);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.5 * u, 14, 8, 0, 6.2832, 0, 1.5708), grey); dome.position.copy(at(TT, TO, 26.4)); dome.castShadow = true; G.add(dome);
  box(0.16, 1.5, 0.16, dark, TT, TO, 27.9); box(0.8, 0.16, 0.16, dark, TT, TO, 28.8);
  const c0 = at(TT, TO, 0); segs.push([c0.x, c0.z, c0.x, c0.z, y0, y0 + 24 * u, 3.3 * u], [c0.x, c0.z, c0.x, c0.z, y0 + 24 * u, y0 + 28 * u, 1.6 * u]);
}

/* ------------------------------------------------------------------ the gare Saint-Charles, 2 December 2026
   The pack holds the station as plain outlines: the head building across the end of the tracks (7766), the train shed (4816) and the thin
   strip of the Halle Honnorat's colonnade (4815). After Street View (October 2016 on the forecourt, January 2022 from boulevard
   Maurice-Bourdet; looked at): the old front on the forecourt is white stone, a row of great arched bays glazed in small panes behind
   brown timber, carved shields between the louvred windows of the floor above, a strong cornice, and at each end a pavilion of plain
   ashlar with tall louvred openings; the Halle Honnorat beyond it is a long glass hall behind a close row of white blades, on a base
   of pale stone, under a thin flat roof. The LiDAR saw through the glazed ridge of the train shed and left a trench along its roof:
   a glass lantern closes it. All in metres of the level (x east, y north); the fronts are skins a hand's breadth off the walls of the
   pack. Not seen: the forecourt side of the Halle Honnorat from close by, the shed from inside. */
function colinGare(G, S, b, shed, hon, segs) {
  const u = 1 / S, inside = [100, 590];
  const tex = (wM, hM, ppm, draw) => { ppm *= COLIN_K; const c = newCanvas(Math.round(wM * ppm), Math.round(hM * ppm)), x = c.getContext('2d'); x.fillStyle = '#ece7db'; x.fillRect(0, 0, c.width, c.height);
    const R = (X, Y, W, H, col) => { x.fillStyle = col; x.fillRect(X * ppm, c.height - (Y + H) * ppm, W * ppm, H * ppm); }, O = (X, Y, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(X * ppm, c.height - Y * ppm, r * ppm, 0, 6.2832); x.fill(); };
    const joints = (Y0, Y1, step, a) => { for (let Y = Y0; Y < Y1; Y += step) R(0, Y, wM, 0.05, `rgba(110,100,84,${a})`); };
    const louvre = (X, Y, W, H) => { R(X - 0.25, Y - 0.15, W + 0.5, H + 0.4, '#f5f2ea'); R(X, Y, W, H, '#5d4332'); for (let k = 0.15; k < H; k += 0.28) R(X, Y + k, W, 0.07, '#3d2b20'); };
    draw({ R, O, joints, louvre, x, c, ppm }); return toTex(c, true, false); };
  const snap = (B_, x, y) => { let best = [x, y], d = 2.5; for (const R of B_.rings) for (const p of R) { const px = p[0] * S, py = -p[1] * S, q = Math.hypot(px - x, py - y); if (q < d) { d = q; best = [px, py]; } } return best; };      // the corner of the outline nearest to a point read off the plan: a skin set from rounded figures cut through its wall
  const skin = (ax, ay, bx, by, yb, hM, off, map, rough = 0.9) => { const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uz = -(by - ay) / len; let nx = uz, nz = -ux; const mx = (ax + bx) / 2, mz = -(ay + by) / 2; if ((mx - inside[0]) * nx + (mz + inside[1]) * nz < 0) { nx = -nx; nz = -nz; }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len * u, hM * u), new THREE.MeshStandardMaterial({ map, roughness: rough })); m.position.set((mx + nx * off) * u, yb + hM * u / 2, (mz + nz * off) * u); m.rotation.y = Math.atan2(nx, nz); m.receiveShadow = true; G.add(m); return { len, ux, uz, nx, nz, mx, mz }; };
  // ---- the old front on the forecourt: two pavilions and the arcade between them
  const H = (b.eave - b.base) * S, pav = (wM) => tex(wM, H, 22, ({ R, joints, louvre }) => { joints(0, 9.4, 0.52, 0.22); joints(10.2, H, 0.6, 0.1); R(0, 0, wM, 0.8, '#d9d3c4'); R(0, 9.4, wM, 0.75, '#f7f4ec'); R(0, 9.3, wM, 0.12, '#b9b2a2'); R(0, H - 1.5, wM, 0.9, '#f7f4ec'); R(0, H - 1.62, wM, 0.14, '#b0a998');
    const n = Math.max(2, Math.round(wM / 5)); for (let k = 0; k < n; k++) { const X = (k + 0.5) * wM / n; louvre(X - 1.05, 2.2, 2.1, 4.6); louvre(X - 0.95, 11.2, 1.9, 3.3); } });
  const arc = (wM) => tex(wM, H, 22, ({ R, O, joints, louvre, x, c, ppm }) => { joints(0, 9.4, 0.52, 0.2); joints(10.2, H, 0.6, 0.1); R(0, 0, wM, 0.5, '#d9d3c4'); R(0, 9.4, wM, 0.75, '#f7f4ec'); R(0, 9.3, wM, 0.12, '#b9b2a2'); R(0, H - 1.5, wM, 0.9, '#f7f4ec'); R(0, H - 1.62, wM, 0.14, '#b0a998');
    const n = Math.round(wM / 7.8), bw = wM / n; for (let k = 0; k < n; k++) { const X = (k + 0.5) * bw, w = 5.4, sp = 5.6;                             // a bay: the arch, its timber and glass, the carved key, the window above between two shields
      R(X - w / 2 - 0.35, 0.5, w + 0.7, sp - 0.5, '#f7f4ec'); O(X, sp, w / 2 + 0.35, '#f7f4ec'); R(X - w / 2, 0.5, w, sp - 0.5, '#31404a'); O(X, sp, w / 2, '#31404a'); R(X - w / 2, 0.5, w, 1.15, '#a8683a');
      x.strokeStyle = '#7d4f2e'; x.lineWidth = Math.max(1, 0.09 * ppm); x.save(); x.beginPath(); x.rect((X - w / 2) * ppm, c.height - (sp + w / 2) * ppm, w * ppm, (sp + w / 2 - 1.65) * ppm); x.clip(); x.beginPath(); x.arc(X * ppm, c.height - sp * ppm, w / 2 * ppm, 3.1416, 0); x.lineTo((X + w / 2) * ppm, c.height - 1.65 * ppm); x.lineTo((X - w / 2) * ppm, c.height - 1.65 * ppm); x.closePath(); x.clip();
      for (let q = -w / 2; q <= w / 2 + 0.01; q += 0.675) { x.beginPath(); x.moveTo((X + q) * ppm, c.height - 1.65 * ppm); x.lineTo((X + q) * ppm, c.height - 9 * ppm); x.stroke(); } for (let q = 1.65; q < 9; q += 0.8) { x.beginPath(); x.moveTo((X - w / 2) * ppm, c.height - q * ppm); x.lineTo((X + w / 2) * ppm, c.height - q * ppm); x.stroke(); } x.restore();
      R(X - 0.35, sp + w / 2 - 0.1, 0.7, 0.95, '#ddd6c6'); louvre(X - 1.0, 11.1, 2.0, 3.4); for (const q of [-bw / 2 + 0.2, bw / 2 - 1.5]) { R(X + q, 11.5, 1.3, 2.3, '#e2dccd'); O(X + q + 0.65, 12.7, 0.5, '#d2cbbb'); } } });
  const E = [[146.2, 503.8, 134, 494.6, pav], [134, 494.6, 124.6, 507.2, pav], [123.9, 506.8, 90.7, 551.4, arc], [91.5, 551.9, 82, 564.9, pav]];
  for (const [x0, y0, x1, y1, f] of E) { const [ax, ay] = snap(b, x0, y0), [bx, by] = snap(b, x1, y1); skin(ax, ay, bx, by, b.base, H, 0.35, f(Math.hypot(bx - ax, by - ay))); }
  // ---- the Halle Honnorat: stone base, glass, the row of white blades, the flat roof
  { const [ax, ay] = snap(hon, 81, 564), [bx, by] = snap(hon, 35, 624), len = Math.hypot(bx - ax, by - ay), HB = 3.8, HT = 15.2;                 // the base up to the level of the forecourt, the roof at 15 m
    const base = tex(len, HB, 18, ({ R, joints }) => { joints(0, HB, 0.62, 0.25); for (let X = 0; X < len; X += 1.3) R(X, 0, 0.04, HB, 'rgba(110,100,84,0.16)'); R(0, HB - 0.25, len, 0.25, '#f7f4ec'); });
    const glass = tex(len, HT - HB, 14, ({ R }) => { R(0, 0, len, HT - HB, '#27353f'); for (let X = 0; X < len; X += 2.4) R(X, 0, 0.1, HT - HB, '#101820'); for (const Y of [3.2, 6.4, 9.2]) R(0, Y, len, 0.1, '#101820'); R(0, 0, len, 0.5, '#3a4852'); });
    const e = skin(ax, ay, bx, by, hon.base, HB, 0.4, base); skin(ax, ay, bx, by, hon.base + HB * u, HT - HB, 0.35, glass, 0.25);
    const white = new THREE.MeshStandardMaterial({ color: 0xf1f0ea, roughness: 0.75 }), n = Math.floor(len / 2.4), im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), white, n + 1), m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(e.nx, e.nz), 0)), sc = new V3(0.42 * u, (HT - HB) * u, 1.5 * u), p3 = new V3();
    for (let k = 0; k <= n; k++) { const t = (k * 2.4 + (len - n * 2.4) / 2 - len / 2); p3.set((e.mx + e.ux * t + e.nx * 1.15) * u, hon.base + (HB + (HT - HB) / 2) * u, (e.mz + e.uz * t + e.nz * 1.15) * u); m4.compose(p3, q, sc); im.setMatrixAt(k, m4); }
    im.castShadow = true; im.userData.noAO = true; G.add(im);
    const roof = new THREE.Mesh(new THREE.BoxGeometry((len + 1.5) * u, 0.45 * u, 5 * u), white); roof.position.set((e.mx + e.nx * 0.6) * u, hon.base + (HT + 0.22) * u, (e.mz + e.nz * 0.6) * u); roof.rotation.y = Math.atan2(-e.uz, e.ux); roof.castShadow = true; G.add(roof); }
  // ---- the glazed ridge of the train shed, over the trench the LiDAR left
  { const o = [116.5, 535.5], ax = [0.791, 0.611], pr = [-0.611, 0.791], s0 = 38, s1 = 161, tc = 2.2, W = 10, top = shed.base + 28.2 * u, L = s1 - s0, cx = o[0] + ax[0] * (s0 + s1) / 2 + pr[0] * tc, cy = o[1] + ax[1] * (s0 + s1) / 2 + pr[1] * tc, yaw = Math.atan2(ax[1], ax[0]);
    const gl = new THREE.MeshStandardMaterial({ color: 0xa9cbd9, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.6, envMapIntensity: 1.2 }), iron = new THREE.MeshStandardMaterial({ color: 0x4a5a55, roughness: 0.6, metalness: 0.4 });
    for (const sgn of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(L * u, 0.12 * u, (W / 2 + 0.2) * u), gl); m.position.set((cx + pr[0] * sgn * W / 4) * u, top + 0.75 * u, -(cy + pr[1] * sgn * W / 4) * u); m.rotation.order = 'YXZ'; m.rotation.y = yaw; m.rotation.x = sgn * -0.3; G.add(m);
      const w = new THREE.Mesh(new THREE.BoxGeometry(L * u, 1.6 * u, 0.15 * u), gl); w.position.set((cx + pr[0] * sgn * W / 2) * u, top - 0.75 * u, -(cy + pr[1] * sgn * W / 2) * u); w.rotation.y = yaw; G.add(w); }
    const ribs = Math.floor(L / 6), im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16 * u, 0.2 * u, (W + 0.4) * u), iron, ribs + 2), m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), one = new V3(1, 1, 1), p3 = new V3();
    for (let k = 0; k <= ribs; k++) { const s = s0 + k * L / ribs; p3.set((o[0] + ax[0] * s + pr[0] * tc) * u, top + 0.05 * u, -(o[1] + ax[1] * s + pr[1] * tc) * u); m4.compose(p3, q, one); im.setMatrixAt(k, m4); }
    p3.set(cx * u, top + 1.5 * u, -cy * u); m4.compose(p3, q, new V3(L / 0.16, 1, 0.3 / (W + 0.4))); im.setMatrixAt(ribs + 1, m4); im.userData.noAO = true; G.add(im);                                                        // the ridge beam
    segs.push([(o[0] + ax[0] * s0 + pr[0] * tc) * u, -(o[1] + ax[1] * s0 + pr[1] * tc) * u, (o[0] + ax[0] * s1 + pr[0] * tc) * u, -(o[1] + ax[1] * s1 + pr[1] * tc) * u, top - 4 * u, top + 1.5 * u, (W / 2) * u]); }
}

/* ------------------------------------------------------------------ the monument to the Armée d'Orient, corniche Kennedy, 2 December 2026
   Gaston Castel's « portique en plein ciel » (1927) on its terrace over the sea, near the Vallon des Auffes. The pack held it as two plain blocks
   of 6 m (the two piers, buildings 1716 and 1717 of global-c2, opened in the pack so that they are neither drawn nor solid); the LiDAR gives the
   arch some 14.4 m over the terrace at the end away from the sea. After the Panoramax panoramas taken round it (GoPro Max, April 2025; looked
   at): a massive arch of grey granite, a round opening with steps rising through it, on each side a block carrying the years (1915, 1916 on
   the sea side, 1917, 1918 above) on which a small figure stands, and in front of them, falling towards the sea, two long sloping buttresses.
   The crescent and star at the top of the arch, on the side of the sea. The figures are left out; the palms of the intrados too. */
function colinOrient(G, S, bA, bB, segs) {
  const u = 1 / S, obb = (R) => { let len = 0, th = 0; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > len) { len = d; th = Math.atan2(q[1] - p[1], q[0] - p[0]); } } return th; };
  let th = obb(bA.rings[0]); const ax = [Math.cos(th), Math.sin(th)]; if (ax[0] < 0) { ax[0] = -ax[0]; ax[1] = -ax[1]; }              // along the piers, towards the land (east): the arch stands at that end
  const aw = [-ax[1], ax[0]], pts = [...bA.rings[0], ...bB.rings[0]], cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const sv = (p) => ((p[0] - cx) * ax[0] + (p[1] - cz) * ax[1]) * S, wv = (p) => ((p[0] - cx) * aw[0] + (p[1] - cz) * aw[1]) * S;
  const s0 = Math.min(...pts.map(sv)), s1 = Math.max(...pts.map(sv)), wA = bA.rings[0].map(wv), wB = bB.rings[0].map(wv);
  const [lo, hi] = Math.max(...wA) < Math.max(...wB) ? [wA, wB] : [wB, wA], W0 = Math.min(...lo), W1 = Math.max(...hi), g0 = Math.max(...lo), g1 = Math.min(...hi);
  const gm = (g0 + g1) / 2, gap = Math.max(4.4, g1 - g0), y0 = Math.min(bA.base, bB.base), yaw = Math.atan2(-ax[1], ax[0]);        // the frame turns +X onto the piers' axis
  const at = (s, w, h) => new V3(cx + (ax[0] * s + aw[0] * w) * u, y0 + h * u, cz + (ax[1] * s + aw[1] * w) * u);
  const c = newCanvas(512, 512), x = c.getContext('2d'); x.fillStyle = '#b3b0a7'; x.fillRect(0, 0, 512, 512);                     // grey granite in courses of some 60 cm, each block its own shade
  for (let r = 0; r < 512; r += 32) for (let k = -(r / 32 % 2) * 40; k < 512; k += 80) { const v = 160 + Math.floor(Math.random() * 30); x.fillStyle = `rgb(${v},${v - 2},${v - 8})`; x.fillRect(k + 1, r + 1, 78, 30); }
  for (let i = 0; i < 9000; i++) { const v = 120 + Math.random() * 90 | 0; x.fillStyle = `rgba(${v},${v},${v - 6},0.35)`; x.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5); }
  const tex = toTex(c, true, true); tex.repeat.set(1 / 5, 1 / 5); tex.anisotropy = ANISO;
  const granite = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, color: 0xffffff }), pale = new THREE.MeshStandardMaterial({ color: 0xc9c5bb, roughness: 0.85 });
  const place = (m, s, w, h) => { m.position.copy(at(s, w, h)); m.rotation.y = yaw; m.castShadow = true; m.receiveShadow = true; G.add(m); return m; };
  const box = (ls, lw, lh, s, w, h, mat = granite) => place(new THREE.Mesh(new THREE.BoxGeometry(ls * u, lh * u, lw * u), mat), s, w, h + lh / 2);
  const solid = (sa, sb, wa, wb, ha, hb) => segs.push(['obb', ...(() => { const p = at((sa + sb) / 2, (wa + wb) / 2, 0); return [p.x, p.z]; })(), y0 + ha * u, y0 + hb * u, (sb - sa) / 2 * u, (wb - wa) / 2 * u, ax[0], ax[1]]);
  const H = 14.4, D = 5.2, sa = s1 - D, Ho = 10.6;                                                                                    // the arch: its height over the terrace, its depth, the top of its opening
  // ---- the arch: its face cut round the opening (a round head), extruded along the piers
  const sh = new THREE.Shape(); sh.moveTo(W0 * u, 0); sh.lineTo((W0 + 0.6) * u, H * u); sh.lineTo((W1 - 0.6) * u, H * u); sh.lineTo(W1 * u, 0); sh.lineTo((gm + gap / 2) * u, 0);
  sh.lineTo((gm + gap / 2) * u, (Ho - gap / 2) * u); sh.absarc(gm * u, (Ho - gap / 2) * u, gap / 2 * u, 0, Math.PI, false); sh.lineTo((gm - gap / 2) * u, 0); sh.closePath();
  const ag = new THREE.ExtrudeGeometry(sh, { depth: D * u, bevelEnabled: false }); ag.rotateY(Math.PI / 2);                     // the shape lies across the piers, its depth along them
  const arch = new THREE.Mesh(ag, granite); arch.position.copy(at(sa, 0, 0)); arch.rotation.y = yaw; arch.castShadow = arch.receiveShadow = true; G.add(arch);
  box(D + 0.5, W1 - W0 - 0.6, 0.5, s1 - D / 2, (W0 + W1) / 2, H, pale);                                                         // the coping
  solid(sa, s1, W0, gm - gap / 2, 0, H); solid(sa, s1, gm + gap / 2, W1, 0, H); solid(sa, s1, gm - gap / 2, gm + gap / 2, Ho, H + 0.5);
  // ---- the crescent and the star, high on the side of the sea
  const cr = new THREE.Shape(); cr.absarc(0, 0, 1.1 * u, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absarc(0.45 * u, 0.15 * u, 0.9 * u, 0, Math.PI * 2, true); cr.holes.push(hole);
  const crg = new THREE.ExtrudeGeometry(cr, { depth: 0.25 * u, bevelEnabled: false }); crg.rotateY(-Math.PI / 2); const crm = new THREE.Mesh(crg, pale); crm.position.copy(at(sa - 0.05, gm - 0.35, H - 2.1)); crm.rotation.y = yaw; G.add(crm);
  const st = new THREE.Shape(); for (let k = 0; k < 10; k++) { const r = (k % 2 ? 0.22 : 0.55) * u, a = k * Math.PI / 5 + Math.PI / 2; k ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const stg = new THREE.ExtrudeGeometry(st, { depth: 0.25 * u, bevelEnabled: false }); stg.rotateY(-Math.PI / 2); const stm = new THREE.Mesh(stg, pale); stm.position.copy(at(sa - 0.05, gm + 0.55, H - 2.0)); stm.rotation.y = yaw; G.add(stm);
  // ---- the blocks of the years before the arch, and the sloping buttresses falling to the sea
  const yr = (txt) => { const k = newCanvas(512, 256), q = k.getContext('2d'); q.drawImage(c, 0, 0, 512, 256); q.fillStyle = 'rgba(70,68,62,0.55)'; q.font = 'bold 64px serif'; q.textAlign = 'center'; q.fillText(txt, 256, 62); return new THREE.MeshStandardMaterial({ map: toTex(k, true, false), roughness: 0.9 }); };
  const DB = 2.6, sb = sa - DB, HB = 8.4;
  for (const [w0, w1, t] of [[W0, gm - gap / 2, '1915'], [gm + gap / 2, W1, '1916']]) {
    const mid = (w0 + w1) / 2, wd = w1 - w0, face = yr(t);
    place(new THREE.Mesh(new THREE.BoxGeometry(DB * u, HB * u, wd * u), [granite, face, granite, granite, granite, granite]), sb + DB / 2, mid, HB / 2);          // the face towards the sea carries the year
    box(DB + 0.4, wd + 0.3, 0.45, sb + DB / 2, mid, HB, pale); solid(sb, sa, w0, w1, 0, HB + 0.45);
    const L = sb - s0, wg = new THREE.Shape(); wg.moveTo(0, 0); wg.lineTo(L * u, 0); wg.lineTo(L * u, (HB - 2.6) * u); wg.lineTo(0, 0.7 * u); wg.closePath();       // the buttress: a wedge, low at the sea, high against the block
    const wgg = new THREE.ExtrudeGeometry(wg, { depth: (wd - 0.4) * u, bevelEnabled: false }); const wm = new THREE.Mesh(wgg, granite); wm.position.copy(at(s0, w0 + 0.2, 0)); wm.rotation.y = yaw; wm.castShadow = wm.receiveShadow = true; G.add(wm);
    for (let k = 0; k < 4; k++) { const a0 = s0 + L * k / 4, a1 = s0 + L * (k + 1) / 4; solid(a0, a1, w0 + 0.2, w1 - 0.2, 0, 0.7 + (HB - 3.3) * (k + 1) / 4); }
  }
  // ---- the steps rising through the arch from the terrace
  const NS = 12, top = 1.8; for (let k = 0; k < NS; k++) { const a0 = s0 + (sa + 1 - s0) * k / NS; box(sa + 1 - a0, gap, top / NS, (a0 + sa + 1) / 2, gm, top * k / NS, pale); }
  solid(s0, s1, gm - gap / 2, gm + gap / 2, 0, top * 0.5);
}

/* ------------------------------------------------------------------ La Porte Bleue (PietriArchitectes, quais d'Arenc), 2 December 2026
   Finished in September 2023, after the LiDAR: the pack has only the bare car park where it stands, at the foot of La Marseillaise. Its
   outline is the building of OpenStreetMap (way 722707045, « Tour La Porte Bleue », read through Nominatim), in metres of global-n1 (x east,
   y north). After Street View (October 2024, looked at, nothing copied) and the press of its delivery: 17 storeys, some 53 m to the roof,
   behind 414 white precast concrete vaults, one a bay and a storey, round-headed, deep; on the narrow fronts a great arch over three bays and
   two storeys (the « porte ») two thirds of the way up; above the roof one more row of open vaults against the sky. Here: on each wall
   a skin of glass and white slabs, and in front of it two skins of white concrete cut out by their alpha (the vault's face, and half a metre
   behind it its reveal, a shade darker, its opening a little wider), the row of the crown with nothing behind, a flat roof. It collides as one box. */
const PB_RING = [[-279.9, -657.0], [-271.9, -671.2], [-276.1, -673.8], [-268.6, -686.1], [-264.3, -683.7], [-255.6, -697.7], [-239.5, -690.5], [-259.6, -645.3]];
function colinPorteBleue(G, S, y0, segs) {
  const u = 1 / S, R = PB_RING.map(([x, y]) => [x * u, -y * u]), n = R.length, FL = 17, fh = 3.1, hM = FL * fh, hW = hM * u, CROWN = fh, ppm = 10 * COLIN_K;
  const rnd = (k) => { const v = Math.sin(k * 12.9898 + 7.233) * 43758.5453; return v - Math.floor(v); };
  const arch = (g, x0, y1, w, h) => { const r = w / 2; g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0, y1 - h + r); g.arc(x0 + r, y1 - h + r, r, Math.PI, 0); g.lineTo(x0 + w, y1); g.closePath(); g.fill(); };      // a round-headed opening, its foot at y1
  const face = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.75, alphaTest: 0.5, side: THREE.DoubleSide }), reveal = new THREE.MeshStandardMaterial({ color: 0xd9d5cc, roughness: 0.85, alphaTest: 0.5, side: THREE.DoubleSide });
  let len0 = 0, th = 0;
  for (let i = 0; i < n; i++) {
    const a = R[i], c = R[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz), lenM = len * S; if (lenM > len0) { len0 = lenM; th = Math.atan2(dz, dx); }
    const ux = dx / len, uz = dz / len; let nx = uz, nz = -ux; if (colinInside(R, (a[0] + c[0]) / 2 + nx * 0.6 * u, (a[1] + c[1]) / 2 + nz * 0.6 * u)) { nx = -nx; nz = -nz; }
    const yaw = Math.atan2(nx, nz), mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, cols = Math.max(1, Math.round(lenM / 3.4)), narrow = lenM > 14 && lenM < 26;
    // ---- the glass behind: dark panes in light frames, a white slab at each floor, rooms lit at night
    const W = Math.round(lenM * ppm), H = Math.round(hM * ppm), bw = W / cols, rh = H / FL, ga = newCanvas(W, H), g = ga.getContext('2d'), em = newCanvas(W, H), y = em.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#6f8597'); gr.addColorStop(1, '#2e3a44'); g.fillStyle = gr; g.fillRect(0, 0, W, H); y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
    for (let f = 0; f < FL; f++) { const yy = H - (f + 1) * rh;
      for (let k = 0; k < cols; k++) { const id = i * 7717 + f * 97 + k, x0 = k * bw; g.fillStyle = '#cfd3d4'; g.fillRect(x0 + bw * 0.5 - 1, yy, 2, rh);
        if (rnd(id) < 0.3) { g.fillStyle = 'rgba(232,230,222,0.6)'; g.fillRect(x0 + bw * 0.15, yy + rh * 0.1, bw * 0.7, rh * (0.2 + rnd(id + 0.5) * 0.4)); }                // a curtain half drawn
        if (rnd(id + 0.71) < 0.45) { y.fillStyle = `rgba(255,${222 + Math.floor(rnd(id + 0.2) * 28)},${176 + Math.floor(rnd(id + 0.9) * 60)},${0.45 + rnd(id + 0.3) * 0.55})`; y.fillRect(x0 + bw * 0.15, yy + rh * 0.15, bw * 0.7, rh * 0.75); } }
      g.fillStyle = '#ecebe6'; g.fillRect(0, yy + rh - rh * 0.1, W, rh * 0.1); }
    const glass = new THREE.MeshStandardMaterial({ map: toTex(ga, true, false), roughness: 0.25, metalness: 0.4, envMapIntensity: 1.1, emissive: 0xffffff, emissiveMap: toTex(em, true, false), emissiveIntensity: 0 }); amb.night.push({ mat: glass, key: 'emissiveIntensity', day: 0, night: 0.85 });
    { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, hW), glass); m.position.set(mx + nx * 0.15 * u, y0 + hW / 2, mz + nz * 0.15 * u); m.rotation.y = yaw; m.receiveShadow = true; G.add(m); }
    // ---- the vaults: two skins cut out by their alpha, the crown row above the roof
    const HV = Math.round((hM + CROWN) * ppm), rows = FL + 1;
    for (const [mat, off, t] of [[face, 1.6, 0.13], [reveal, 0.9, 0.07]]) {
      const ca = newCanvas(W, HV), q = ca.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, W, HV); q.globalCompositeOperation = 'destination-out'; q.fillStyle = '#000';
      const big = narrow && cols >= 4, bk0 = Math.floor(cols / 2) - 1, bf0 = 11;                                                                    // the great arch: three bays, storeys 11 and 12
      for (let f = 0; f < rows; f++) { const foot = HV - f * rh - rh * 0.07;
        for (let k = 0; k < cols; k++) { if (big && f >= bf0 && f <= bf0 + 1 && k >= bk0 && k <= bk0 + 2) continue; arch(q, k * bw + bw * t, foot, bw * (1 - 2 * t), rh * (0.93 - t * 0.6)); } }
      if (big) arch(q, bk0 * bw + bw * t, HV - bf0 * rh - rh * 0.07, bw * (3 - 2 * t), rh * (1.93 - t * 0.6));
      const tex = toTex(ca, true, false); tex.anisotropy = ANISO; const lm = new THREE.MeshStandardMaterial({ color: mat.color, roughness: mat.roughness, alphaMap: tex, alphaTest: 0.5, side: THREE.DoubleSide });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len + 2 * off * u, (hM + CROWN) * u), lm); m.position.set(mx + nx * off * u, y0 + (hM + CROWN) * u / 2, mz + nz * off * u); m.rotation.y = yaw; m.castShadow = true; m.receiveShadow = true; G.add(m);
    }
  }
  // ---- the roof, its parapet hidden behind the crown; the tower collides as one box round its outline
  const sh = new THREE.Shape(R.map(([x, z]) => new THREE.Vector2(x, -z))), rg = new THREE.ShapeGeometry(sh); rg.rotateX(-Math.PI / 2);
  const roof = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0xbdb8ae, roughness: 0.9 })); roof.position.y = y0 + hW; roof.receiveShadow = true; G.add(roof);
  const ca = Math.cos(th), sa = Math.sin(th); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const [x, z] of R) { const p = x * ca + z * sa, w = -x * sa + z * ca; a0 = Math.min(a0, p); a1 = Math.max(a1, p); b0 = Math.min(b0, w); b1 = Math.max(b1, w); }
  const pm = (a0 + a1) / 2, wm = (b0 + b1) / 2; segs.push(['obb', pm * ca - wm * sa, pm * sa + wm * ca, y0, y0 + hW + CROWN * u, (a1 - a0) / 2 + 1.6 * u, (b1 - b0) / 2 + 1.6 * u, ca, sa]);
}

/* ------------------------------------------------------------------ the abbey of Saint-Victor (rive neuve), 2 December 2026
   The pack holds the church as one block of 10.8 m (building 21337 of the centre); its two square towers are in the LiDAR but not in the
   block: the tower of Isarn at the west end, some 23 m over the street, and the higher tower of the choir crossing, 25 m (their places and
   heights read on the pack's own surface model). After Street View (October 2025, from rue Neuve Sainte-Catherine, looked at): bare pale
   limestone in courses, crenellations all round the roofs, the towers with two tall round-headed openings near their tops and battlements,
   a few narrow slits, the door at the foot of the west tower. Here: crenellations along the outline, the two towers, an ashlar skin on the
   block's walls. The towers collide. */
function colinVictor(G, S, b, segs) {
  const u = 1 / S, th = 10 * DEG, ca = Math.cos(th), sa = Math.sin(th), R = b.rings[0], n = R.length;
  let c = newCanvas(512, 512); const x = c.getContext('2d'); x.fillStyle = '#b8a582'; x.fillRect(0, 0, 512, 512);           // pale limestone in courses of 40 cm, each block its own shade
  for (let r = 0; r < 512; r += 20) for (let k = -((r / 20) % 2) * 28; k < 512; k += 56) { const v = Math.random(); x.fillStyle = `rgb(${206 + v * 18 | 0},${190 + v * 16 | 0},${156 + v * 16 | 0})`; x.fillRect(k + 1, r + 1, 55, 19); }
  for (let i = 0; i < 6000; i++) { const v = 120 + Math.random() * 80 | 0; x.fillStyle = `rgba(${v},${v - 8},${v - 24},0.25)`; x.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5); }
  if (LITE) { const lo = newCanvas(256, 256); lo.getContext('2d').drawImage(c, 0, 0, 256, 256); c = lo; }
  const stoneTex = (w, h) => { const t = toTex(c, true, true); t.repeat.set(w / 10, h / 10); t.anisotropy = ANISO; return t; };
  const stone = new THREE.MeshStandardMaterial({ map: stoneTex(10, 10), roughness: 0.92 }), dark = new THREE.MeshStandardMaterial({ color: 0x1b1714, roughness: 0.9 });
  const M = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new V3(), sc = new V3();
  const merlon = (px, pz, y, yaw, w = 0.9, h = 1.2, d = 0.7) => { p3.set(px, y + h * u / 2, pz); e.set(0, yaw, 0); q.setFromEuler(e); sc.set(w * u, h * u, d * u); m4.compose(p3, q, sc); M.push(m4.clone()); };
  // the skin of the block's walls and its crenellations
  for (let i = 0; i < n; i++) {
    const a = R[i], cc = R[(i + 1) % n], dx = cc[0] - a[0], dz = cc[1] - a[1], len = Math.hypot(dx, dz), lenM = len * S; if (lenM < 1.2) continue;
    const ux = dx / len, uz = dz / len; let nx = uz, nz = -ux; if (colinInside(R, (a[0] + cc[0]) / 2 + nx * 0.6 * u, (a[1] + cc[1]) / 2 + nz * 0.6 * u)) { nx = -nx; nz = -nz; }
    const yaw = Math.atan2(nx, nz), hW = b.eave - b.base, mat = new THREE.MeshStandardMaterial({ map: stoneTex(lenM, hW * S), roughness: 0.92 });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, hW), mat); wall.position.set((a[0] + cc[0]) / 2 + nx * 0.06 * u, b.base + hW / 2, (a[1] + cc[1]) / 2 + nz * 0.06 * u); wall.rotation.y = yaw; wall.receiveShadow = true; G.add(wall);
    const k = Math.max(1, Math.round(lenM / 1.8)); for (let j = 0; j < k; j++) { const t = (j + 0.5) / k; merlon(a[0] + dx * t - nx * 0.3 * u, a[1] + dz * t - nz * 0.3 * u, b.eave, yaw); }
  }
  // the two towers: centres in metres of the level (x east, y north), half side, height over the street
  const g0 = b.base;
  for (const [mx, my, hs, ht, door] of [[-1052, -854, 5.6, 23.5, true], [-1037, -855.5, 5.8, 25.5, false]]) {
    const cx = mx * u, cz = -my * u, top = g0 + ht * u, sideMat = (() => { const k2 = newCanvas(256, 1024), y2 = k2.getContext('2d'); y2.drawImage(c, 0, 0, 256, 512); y2.drawImage(c, 0, 512, 256, 512);
      const ppm = 1024 / ht, win = (x0, w, y0, h) => { y2.fillStyle = '#1b1714'; y2.beginPath(); y2.moveTo(x0, 1024 - y0 * ppm); y2.lineTo(x0, 1024 - (y0 + h - w / 2) * ppm); y2.arc(x0 + w / 2 * 256 / (hs * 2), 1024 - (y0 + h - w / 2) * ppm, w / 2 * 256 / (hs * 2), Math.PI, 0); y2.lineTo(x0 + w * 256 / (hs * 2), 1024 - y0 * ppm); y2.fill(); };
      for (const f of [0.32, 0.58]) win(256 * f - 14, 1.3, ht - 6.2, 3.4);                                           // the two openings near the top
      y2.fillStyle = '#2a241f'; y2.fillRect(126, 1024 - (ht * 0.55) * ppm, 5, 1.6 * ppm); y2.fillRect(126, 1024 - (ht * 0.32) * ppm, 5, 1.6 * ppm);       // slits
      if (door) win(128 - 18, 2.6, 0, 4.4);
      return new THREE.MeshStandardMaterial({ map: toTex(k2, true, false), roughness: 0.92 }); })();
    const t = new THREE.Mesh(new THREE.BoxGeometry(hs * 2 * u, ht * u, hs * 2 * u), [sideMat, sideMat, stone, stone, sideMat, sideMat]); t.position.set(cx, g0 + ht * u / 2, cz); t.rotation.y = th; t.castShadow = t.receiveShadow = true; G.add(t);
    const k = Math.round(hs * 2 / 1.6); for (let s2 = 0; s2 < 4; s2++) { const yaw = th + s2 * Math.PI / 2, fx = Math.cos(yaw), fz = -Math.sin(yaw), ox = -fz, oz = fx;              // battlements on all four sides
      for (let j = 0; j < k; j++) { const tt = ((j + 0.5) / k - 0.5) * hs * 2; merlon(cx + (fx * (hs - 0.35) + ox * tt) * u, cz + (fz * (hs - 0.35) + oz * tt) * u, top, yaw + Math.PI / 2, 0.85, 1.3, 0.7); } }
    segs.push(['obb', cx, cz, g0, top + 1.3 * u, hs * u, hs * u, ca, -sa]);
  }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stone, M.length); M.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = true; im.receiveShadow = true; G.add(im);
}

/* ------------------------------------------------------------------ the Unité d'habitation (Le Corbusier, boulevard Michelet), 2 December 2026
   The pack held it as a block of 55 m down to the ground; it is opened there (landmarks.open of global-s3) and stands again here: the
   building raised on its pilotis (the tapered pairs of béton brut under each long side, some 8.4 m apart), the thick slab of the « sol
   artificiel » they carry, then seventeen levels. On the long fronts and the south end the grid of loggias: a deep concrete frame a bay
   wide and a storey high, a parapet, the glazing at the back and the side walls of each loggia painted (red, yellow, green, blue, white,
   as Le Corbusier's polychromy has them); across levels 7 and 8 the « rue commerçante » behind a screen of tall thin fins. The north end
   is blind board-marked concrete. Two skins on each front, the frame a metre and a half before the glazing; the roof is colinRadieuse's.
   One can fly between the pilotis: the body and each pair collide. */
function colinUnite(G, S, b, segs) {
  const R = b.rings[0]; let best = 0, th = 0; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > best) { best = d; th = Math.atan2(q[1] - p[1], q[0] - p[0]); } }
  if (Math.sin(th) > 0) th += Math.PI;                                                                                  // +X along the building, towards the north (as colinRadieuse)
  const ca = Math.cos(th), sa = Math.sin(th); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of R) { const uu = p[0] * ca + p[1] * sa, vv = -p[0] * sa + p[1] * ca; u0 = Math.min(u0, uu); u1 = Math.max(u1, uu); v0 = Math.min(v0, vv); v1 = Math.max(v1, vv); }
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, cx = um * ca - vm * sa, cz = um * sa + vm * ca, L = (u1 - u0) / 2 * S, W = (v1 - v0) / 2 * S, HT = (b.eave - b.base) * S;
  const g = new THREE.Group(), rnd = (k) => { const v = Math.sin(k * 91.7 + 3.1) * 43758.5453; return v - Math.floor(v); };
  const bc = newCanvas(512, 512), bx = bc.getContext('2d'); bx.fillStyle = '#9c968b'; bx.fillRect(0, 0, 512, 512);         // béton brut: boards 15 cm high, each its own grey
  for (let r = 0; r < 512; r += 8) { const v = rnd(r) * 22; bx.fillStyle = `rgba(${130 + v | 0},${125 + v | 0},${116 + v | 0},0.6)`; bx.fillRect(0, r, 512, 7); }
  for (let i = 0; i < 4000; i++) { const v = 90 + Math.random() * 70 | 0; bx.fillStyle = `rgba(${v},${v},${v - 6},0.3)`; bx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
  const brut = (w, h) => { const t = toTex(bc, true, true); t.repeat.set(w / 8, h / 8); t.anisotropy = ANISO; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }); };
  const PIL = 7.6, SLAB = 1.9, Y0 = PIL + SLAB, FL = 17, fh = (HT - Y0) / FL, BAY = 3.66;
  const box = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const solid = (x, z, hx, hz, y0, y1) => { const wx = cx + (x * ca - z * sa) / S, wz = cz + (x * sa + z * ca) / S; segs.push(['obb', wx, wz, b.base + y0 / S, b.base + y1 / S, hx / S, hz / S, ca, sa]); };
  // the pilotis: a pair under each frame, tapered, wider at the top
  const pg = new THREE.CylinderGeometry(1, 1, 1, 4, 1); pg.rotateY(Math.PI / 4); { const p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0; p.setX(i, p.getX(i) * (top ? 1.45 : 0.85) * Math.SQRT2 / 2); p.setZ(i, p.getZ(i) * (top ? 2.6 : 1.2) * Math.SQRT2 / 2); } pg.computeVertexNormals(); }
  const pm = brut(3, 8), np = Math.round(L * 2 / 8.4);
  for (let i = 0; i <= np; i++) { const x = -L + 2.5 + (L * 2 - 5) * i / np; for (const z of [-W + 3.2, W - 3.2]) { const o = new THREE.Mesh(pg, pm); o.scale.set(1, PIL, 1); o.position.set(x, PIL / 2, z); o.castShadow = o.receiveShadow = true; g.add(o); solid(x, z, 1.0, 1.6, 0, PIL); } }
  box(L * 2 - 1, SLAB, W * 2 - 2.5, 0, PIL, 0, brut(L * 2, 2));                                                         // the sol artificiel
  box(L * 2 - 2.9, HT - Y0, W * 2 - 2.9, 0, Y0, 0, new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.6 }));   // the core behind the loggias
  solid(0, 0, L, W, PIL, HT);
  // the fronts: x along the front (m), facing out; 'end' is the north gable
  const COL = ['#b8322a', '#e2b21e', '#3f8a4a', '#2f68ad', '#ece8df', '#d8661f', '#ece8df', '#7a2f2a'];
  const finMat = brut(1.5, HT - Y0);
  const front = (len, ox, oz, yaw, kind) => {
    const ppm = 8, Wp = Math.round(len * ppm), Hp = Math.round((HT - Y0) * ppm), cols = Math.max(1, Math.round(len / BAY)), bw = Wp / cols, rh = Hp / FL;
    if (kind === 'end') { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, HT - Y0), brut(len, HT - Y0)); m.position.set(ox, Y0 + (HT - Y0) / 2, oz); m.rotation.y = yaw; m.receiveShadow = true; g.add(m); return; }
    const ba = newCanvas(Wp, Hp), q = ba.getContext('2d'), em = newCanvas(Wp, Hp), y = em.getContext('2d'), fa = newCanvas(Wp, Hp), f = fa.getContext('2d');
    q.fillStyle = '#25292c'; q.fillRect(0, 0, Wp, Hp); y.fillStyle = '#000'; y.fillRect(0, 0, Wp, Hp); f.fillStyle = '#a8a397'; f.fillRect(0, 0, Wp, Hp); f.globalCompositeOperation = 'destination-out';
    for (let r = 0; r < FL; r++) { const y0 = Hp - (r + 1) * rh, rue = r === 6 || r === 7;
      for (let k = 0; k < cols; k++) { const x0 = k * bw, id = r * 131 + k * 7 + ox * 3, c = COL[Math.floor(rnd(id) * COL.length)];
        q.fillStyle = c; q.fillRect(x0, y0, bw * 0.16, rh); q.fillRect(x0 + bw * 0.84, y0, bw * 0.16, rh);                  // the painted side walls of the loggia
        q.fillStyle = '#3d4b55'; q.fillRect(x0 + bw * 0.2, y0 + rh * 0.08, bw * 0.6, rh * 0.84); q.fillStyle = '#d9d4c8'; q.fillRect(x0 + bw * 0.5 - 1, y0, 2, rh); q.fillRect(x0 + bw * 0.2, y0 + rh * 0.45, bw * 0.6, 2);
        if (rnd(id + 0.4) < 0.4) { y.fillStyle = `rgba(255,${220 + rnd(id + 0.7) * 30 | 0},${170 + rnd(id + 0.9) * 60 | 0},${0.5 + rnd(id + 0.2) * 0.5})`; y.fillRect(x0 + bw * 0.2, y0 + rh * 0.1, bw * 0.6, rh * 0.8); }
        if (rue) { for (let s = 0; s < 7; s++) f.fillRect(x0 + bw * (0.06 + s * 0.135), y0 + rh * 0.04, bw * 0.09, rh * 0.96); continue; }          // the shopping street: tall thin fins
        f.fillRect(x0 + bw * 0.07, y0 + rh * 0.09, bw * 0.86, rh * 0.5);                                                    // the opening of the loggia above its parapet
        f.fillRect(x0 + bw * 0.2, y0 + rh * 0.66, bw * 0.6, rh * 0.07); }                                                   // a slot in the parapet
    }
    const glass = new THREE.MeshStandardMaterial({ map: toTex(ba, true, false), roughness: 0.4, metalness: 0.2, emissive: 0xffffff, emissiveMap: toTex(em, true, false), emissiveIntensity: 0 }); amb.night.push({ mat: glass, key: 'emissiveIntensity', day: 0, night: 0.9 });
    const frame = new THREE.MeshStandardMaterial({ map: toTex(fa, true, false), roughness: 0.92, alphaTest: 0.5, side: THREE.DoubleSide });
    const nx = Math.sin(yaw), nz = Math.cos(yaw);
    for (const [mat, off] of [[glass, -1.2], [frame, 0.3]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, HT - Y0), mat); m.position.set(ox + nx * off, Y0 + (HT - Y0) / 2, oz + nz * off); m.rotation.y = yaw; m.castShadow = mat === frame; m.receiveShadow = true; g.add(m); }
    for (let k = 0; k <= cols; k++) { const t = -len / 2 + len * k / cols; box(0.28, HT - Y0, 1.5, ox + Math.cos(yaw) * t - nx * 0.45, Y0, oz - Math.sin(yaw) * t - nz * 0.45, finMat).rotation.y = yaw; }     // the fins between bays, in depth
  };
  front(L * 2, 0, W, 0, 'long'); front(L * 2, 0, -W, Math.PI, 'long'); front(W * 2, -L, 0, -Math.PI / 2, 'long'); front(W * 2, L, 0, Math.PI / 2, 'end');
  g.scale.setScalar(1 / S); g.position.set(cx, b.base, cz); g.rotation.y = -th; G.add(g);
}

/* ------------------------------------------------------------------ the château Borély (parc Borély), 2 December 2026
   Building 478 of global-s6 (the district made that evening). After the pictures of Wikimedia Commons (looked at): a long Louis XVI
   bastide of pale golden stone, three levels (tall windows below, tall windows above, low square ones under the cornice), quoins of a
   lighter stone at the corners, a balustrade along the roof, and on the middle of each long front a pediment over three bays. Here: a
   skin of that front on every wall of the outline (bays of 3.6 m), the balustrade, the two pediments; the block collides as before. */
function colinBorely(G, S, b) {
  const u = 1 / S, R = b.rings[0], n = R.length, hW = b.eave - b.base, hM = hW * S, th = 26 * DEG, ca = Math.cos(th), sa = Math.sin(th);
  const stone = new THREE.MeshStandardMaterial({ color: 0xe2cfa3, roughness: 0.85 }), M = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new V3(), sc = new V3();
  const put = (px, pz, y, yaw, w, h, d) => { p3.set(px, y, pz); e.set(0, yaw, 0); q.setFromEuler(e); sc.set(w, h, d); m4.compose(p3, q, sc); M.push(m4.clone()); };
  for (let i = 0; i < n; i++) {
    const a = R[i], c = R[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz), lenM = len * S; if (lenM < 1) continue;
    const ux = dx / len, uz = dz / len; let nx = uz, nz = -ux; if (colinInside(R, (a[0] + c[0]) / 2 + nx * 0.6 * u, (a[1] + c[1]) / 2 + nz * 0.6 * u)) { nx = -nx; nz = -nz; }
    const yaw = Math.atan2(nx, nz), ppm = 10, W = Math.max(8, Math.round(lenM * ppm)), H = Math.round(hM * ppm), cv = newCanvas(W, H), g = cv.getContext('2d');
    g.fillStyle = '#dcc495'; g.fillRect(0, 0, W, H); for (let r = 0; r < H; r += 4) { g.fillStyle = `rgba(150,120,70,${0.05 + Math.random() * 0.06})`; g.fillRect(0, r, W, 1); }          // courses
    g.fillStyle = '#efe2c2'; g.fillRect(0, 0, 0.6 * ppm, H); g.fillRect(W - 0.6 * ppm, 0, 0.6 * ppm, H);                                               // quoins
    g.fillStyle = '#ead9b2'; g.fillRect(0, 0, W, 0.7 * ppm); g.fillRect(0, H - 0.5 * ppm, W, 0.5 * ppm); g.fillRect(0, H * 0.62, W, 0.25 * ppm);       // cornice, plinth, string course
    const cols = Math.floor(lenM / 3.6);
    if (cols >= 1) for (let k = 0; k < cols; k++) { const cx = (k + 0.5) * W / cols;
      for (const [y0, wh, ww, arch] of [[0.9, 3.4, 1.4, true], [hM * 0.38 + 0.3, 3.0, 1.3, false], [hM * 0.7 + 0.4, 1.5, 1.1, false]]) {
        const x0 = cx - ww * ppm / 2, yb = H - y0 * ppm, yt = yb - wh * ppm; g.fillStyle = '#f2e8cf'; g.fillRect(x0 - 3, yt - 4, ww * ppm + 6, wh * ppm + 7);       // the frame
        g.fillStyle = '#4b4f4f'; g.fillRect(x0, yt, ww * ppm, wh * ppm); g.fillStyle = '#d9d4c4'; g.fillRect(cx - 1, yt, 2, wh * ppm); for (let t = 1; t < 4; t++) g.fillRect(x0, yt + t * wh * ppm / 4, ww * ppm, 1);
        if (arch) { g.fillStyle = '#f2e8cf'; g.beginPath(); g.arc(cx, yt, ww * ppm / 2 + 3, Math.PI, 0); g.fill(); g.fillStyle = '#4b4f4f'; g.beginPath(); g.arc(cx, yt, ww * ppm / 2, Math.PI, 0); g.fill(); } } }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, hW), new THREE.MeshStandardMaterial({ map: toTex(cv, true, false), roughness: 0.85 })); m.position.set((a[0] + c[0]) / 2 + nx * 0.05 * u, b.base + hW / 2, (a[1] + c[1]) / 2 + nz * 0.05 * u); m.rotation.y = yaw; m.receiveShadow = true; G.add(m);
    const k2 = Math.max(1, Math.round(lenM / 0.45)); for (let j = 0; j < k2; j++) { const t = (j + 0.5) / k2; put(a[0] + dx * t - nx * 0.25 * u, a[1] + dz * t - nz * 0.25 * u, b.eave + 0.45 * u, yaw, 0.18 * u, 0.9 * u, 0.18 * u); }      // balusters
    put((a[0] + c[0]) / 2 - nx * 0.25 * u, (a[1] + c[1]) / 2 - nz * 0.25 * u, b.eave + 0.95 * u, yaw, len, 0.15 * u, 0.4 * u);                          // the rail
  }
  // the two pediments, on the middle of the long fronts
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of R) { const uu = p[0] * ca - p[1] * sa, vv = p[0] * sa + p[1] * ca; u0 = Math.min(u0, uu); u1 = Math.max(u1, uu); v0 = Math.min(v0, vv); v1 = Math.max(v1, vv); }
  const um = (u0 + u1) / 2, sh = new THREE.Shape(); sh.moveTo(-5.6 * u, 0); sh.lineTo(5.6 * u, 0); sh.lineTo(0, 2.6 * u); sh.closePath();
  for (const [vv, f] of [[v0, -1], [v1, 1]]) { const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.8 * u, bevelEnabled: false }), pm = new THREE.Mesh(geo, stone);
    const x = um * ca + vv * sa, z = -um * sa + vv * ca; const o = f > 0 ? -0.5 : -0.3; pm.position.set(x + o * sa * u, b.eave, z + o * ca * u); pm.rotation.y = th; pm.castShadow = true; G.add(pm); }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stone, M.length); M.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = true; G.add(im);
}

/* ------------------------------------------------------------------ the residence Archipel, 44 rue Callelongue (Sainte-Anne), 2 December 2026
   Two curved blocks of six levels behind the gate of number 44 (buildings 55 and 56 of global-s6). After Street View (October 2025,
   from rue Callelongue, looked at): white everywhere, each level a continuous balcony slab that runs round the rounded outline, thin
   white posts between them, the flats glazed behind. Here: a glass skin on the walls, and on each level a white slab ring with its edge
   band following the outline 1.6 m out, posts every 2.4 m; nothing of it collides but the block itself. */
function colinCallelongue(G, S, b, seed) {
  const u = 1 / S, R0 = b.rings[0], n = R0.length, hW = b.eave - b.base, hM = hW * S, FL = Math.max(3, Math.round(hM / 2.9)), fh = hM / FL;
  let area = 0; for (let i = 0; i < n; i++) { const a = R0[i], c = R0[(i + 1) % n]; area += a[0] * c[1] - c[0] * a[1]; }
  const sgn = area > 0 ? 1 : -1, off = (d) => R0.map((p, i) => { const a = R0[(i + n - 1) % n], c = R0[(i + 1) % n];               // the outline moved d metres outwards (mitred, clamped)
    let n1x = (p[1] - a[1]), n1z = -(p[0] - a[0]), n2x = (c[1] - p[1]), n2z = -(c[0] - p[0]); const l1 = Math.hypot(n1x, n1z) || 1, l2 = Math.hypot(n2x, n2z) || 1; n1x /= l1; n1z /= l1; n2x /= l2; n2z /= l2;
    let mx = n1x + n2x, mz = n1z + n2z; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml; const k = Math.min(2.5, 1 / Math.max(0.4, mx * n1x + mz * n1z)); return [p[0] + sgn * mx * d * k * u, p[1] + sgn * mz * d * k * u]; });
  const Ro = off(1.6), white = new THREE.MeshStandardMaterial({ color: 0xf6f5f1, roughness: 0.6 }), slabG = new THREE.Shape(Ro.map(([x, z]) => new THREE.Vector2(x, -z))); slabG.holes.push(new THREE.Path(R0.map(([x, z]) => new THREE.Vector2(x, -z))));
  const sg = new THREE.ShapeGeometry(slabG); sg.rotateX(-Math.PI / 2);
  const cv = newCanvas(64, 128), g = cv.getContext('2d'); g.fillStyle = '#4a5a66'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#eceae4'; g.fillRect(0, 0, 3, 128); g.fillRect(0, 120, 64, 8); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(6, 4, 24, 110);
  const gt = toTex(cv, true, true), glass = new THREE.MeshStandardMaterial({ map: gt, roughness: 0.2, metalness: 0.35 });
  for (let i = 0; i < n; i++) { const a = R0[i], c = R0[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz); if (len * S < 0.5) continue;
    let nx = dz / len, nz = -dx / len; if (colinInside(R0, (a[0] + c[0]) / 2 + nx * 0.4 * u, (a[1] + c[1]) / 2 + nz * 0.4 * u)) { nx = -nx; nz = -nz; }
    const t = gt.clone(); t.needsUpdate = true; t.repeat.set(len * S / 1.6, FL); const m = new THREE.Mesh(new THREE.PlaneGeometry(len, hW), new THREE.MeshStandardMaterial({ map: t, roughness: 0.2, metalness: 0.35 }));
    m.position.set((a[0] + c[0]) / 2 + nx * 0.05 * u, b.base + hW / 2, (a[1] + c[1]) / 2 + nz * 0.05 * u); m.rotation.y = Math.atan2(nx, nz); G.add(m); }
  const P = [], m4 = new THREE.Matrix4();
  for (let f = 1; f <= FL; f++) { const y = b.base + f * fh * u - 0.25 * u;
    const sl = new THREE.Mesh(sg, white); sl.position.y = y; sl.castShadow = sl.receiveShadow = true; G.add(sl);
    const pts = Ro.map(([x, z]) => new V3(x, 0, z)); pts.push(pts[0].clone()); const shape = []; for (const p of pts) shape.push(p);
    for (let i = 0; i < Ro.length; i++) { const a = Ro[i], c = Ro[(i + 1) % Ro.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < 1e-4) continue;
      const band = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.5 * u), white); band.position.set((a[0] + c[0]) / 2, y - 0.1 * u, (a[1] + c[1]) / 2); band.rotation.y = Math.atan2(-(c[1] - a[1]), c[0] - a[0]); band.material.side = THREE.DoubleSide; G.add(band);
      if (f < FL + 1) { const k = Math.max(1, Math.round(len * S / 2.4)); for (let j = 0; j < k; j++) { const t = j / k; m4.makeTranslation(a[0] + (c[0] - a[0]) * t, y - fh * u / 2, a[1] + (c[1] - a[1]) * t); P.push(m4.clone()); } } } }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12 * u, fh * u, 0.12 * u), white, P.length); P.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = true; G.add(im);
}

/* ------------------------------------------------------------------ the Palais de la Bourse, the Opéra, the Vieille Charité (centre), 2 December 2026
   Three landmarks of the centre the pack drew as plain blocks, dressed after Street View (looked at, nothing copied):
   - the Bourse (building 347, on the Canebière, front facing SSE): rusticated ground floor with five great arches, above them a
     loggia behind ten Corinthian columns, the entablature with its inscription, the attic with the clock and the sculpted crest;
     the two side pavilions with an aedicule over a niche; the other fronts in the same order of bays;
   - the Opéra (building 21817, front on place Ernest-Reyer, facing NNW): six giant Ionic columns before two tiers of tall windows
     with red frames, « OPÉRA MUNICIPAL » on the frieze, the attic with three square windows between Art Deco reliefs, two plain
     ashlar pylons, the steps;
   - the Vieille Charité (buildings 1693 and 1782): the three tiers of arcaded galleries round the court (a skin of arches 2.6 m before
     the walls, the floors of the galleries between), and in the court the chapel: its oval dome on a drum, the lantern, the
     Corinthian portico and pediment on its south front.
   Columns and galleries collide (an OBB each). */
function colinBox(R, S, thDeg) {                                                    // a box turned th degrees (metres, x east, y north): local +Z comes out of its side of smallest v
  const th = thDeg * DEG, ca = Math.cos(th), sa = Math.sin(th); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (const p of R) { const x = p[0] * S, y = -p[1] * S, uu = x * ca + y * sa, vv = -x * sa + y * ca; u0 = Math.min(u0, uu); u1 = Math.max(u1, uu); v0 = Math.min(v0, vv); v1 = Math.max(v1, vv); }
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, X = um * ca - vm * sa, Y = um * sa + vm * ca;
  const loc = (p) => { const x = p[0] * S, y = -p[1] * S; return [x * ca + y * sa - um, -(-x * sa + y * ca - vm)]; };
  return { th, ca, sa, hu: (u1 - u0) / 2, hv: (v1 - v0) / 2, cx: X / S, cz: -Y / S, loc };
}
function colinKit(G, S, F, base, segs) {                                            // a group in metres in the frame of colinBox, and its pieces
  const g = new THREE.Group(); g.scale.setScalar(1 / S); g.position.set(F.cx, base, F.cz); g.rotation.y = F.th; G.add(g);
  const box = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const cg = new THREE.CylinderGeometry(0.88, 1, 1, 14), col = (r, h, x, y, z, m) => { const o = new THREE.Mesh(cg, m); o.scale.set(r, h, r); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const solid = (x, z, hx, hz, y0, y1) => { const c = Math.cos(F.th), s = Math.sin(F.th); segs.push(['obb', F.cx + (x * c + z * s) / S, F.cz + (-x * s + z * c) / S, base + y0 / S, base + y1 / S, hx / S, hz / S, c, -s]); };
  const plane = (w, h, x, y, z, yaw, m) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y + h / 2, z); o.rotation.y = yaw; o.receiveShadow = true; g.add(o); return o; };
  return { g, box, col, solid, plane };
}
function colinAshlar(W, H, ppm, base, jh = 0.55, jw = 1.3) {                         // a canvas of dressed stone: courses jh high, blocks jw long, each its own shade
  const cv = newCanvas(W, H), x = cv.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, W, H);
  const rnd = (k) => { const v = Math.sin(k * 12.9898) * 43758.5453; return v - Math.floor(v); };
  for (let r = 0, i = 0; r * jh * ppm < H; r++) for (let k = -(r % 2) * jw / 2; k * ppm < W; k += jw, i++) { const v = rnd(i) - 0.5; x.fillStyle = `rgba(${v > 0 ? '255,250,235' : '90,75,50'},${Math.abs(v) * 0.14})`; x.fillRect(k * ppm, H - (r + 1) * jh * ppm, jw * ppm, jh * ppm); }
  x.fillStyle = 'rgba(80,65,45,0.16)'; for (let r = 0; r * jh * ppm < H; r++) x.fillRect(0, H - r * jh * ppm, W, 1);
  return [cv, x];
}
function colinSkinEdges(G, S, b, skip, draw, ppm = 10) {                           // a canvas skin on each wall of the outline that skip() leaves
  ppm *= COLIN_K;
  const u = 1 / S, R = b.rings[0], n = R.length, hW = b.eave - b.base, hM = hW * S, maxW = LITE ? 1024 : 2048, maxH = LITE ? 512 : 1024;
  for (let i = 0; i < n; i++) {
    const a = R[i], c = R[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz), lenM = len * S; if (lenM < 1.5 || skip(a, c)) continue;
    const ux = dx / len, uz = dz / len; let nx = uz, nz = -ux; if (colinInside(R, (a[0] + c[0]) / 2 + nx * 0.6 * u, (a[1] + c[1]) / 2 + nz * 0.6 * u)) { nx = -nx; nz = -nz; }
    const W = Math.min(maxW, Math.max(8, Math.round(lenM * ppm))), H = Math.min(maxH, Math.round(hM * ppm)), cv = draw(W, H, W / lenM, lenM, hM);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, hW), new THREE.MeshStandardMaterial({ map: toTex(cv, true, false), roughness: 0.85 })); m.position.set((a[0] + c[0]) / 2 + nx * 0.05 * u, b.base + hW / 2, (a[1] + c[1]) / 2 + nz * 0.05 * u); m.rotation.y = Math.atan2(nx, nz); m.receiveShadow = true; G.add(m);
  }
}
function colinArchWin(x, cx, w, yb, h, glass = '#3b4042', frame = '#f1e9d6') {     // a round-headed window: centre cx, width w, bottom yb, height h (canvas pixels, y down)
  const r = w / 2, yt = yb - h + r; x.fillStyle = frame; x.beginPath(); x.moveTo(cx - r - 4, yb); x.lineTo(cx - r - 4, yt); x.arc(cx, yt, r + 4, Math.PI, 0); x.lineTo(cx + r + 4, yb); x.fill();
  x.fillStyle = glass; x.beginPath(); x.moveTo(cx - r, yb); x.lineTo(cx - r, yt); x.arc(cx, yt, r, Math.PI, 0); x.lineTo(cx + r, yb); x.fill();
}

function colinBourse(G, S, b, segs) {
  const F = colinBox(b.rings[0], S, 27), H = (b.eave - b.base) * S, W2 = F.hu * 2, P = W2 * 0.17, C = W2 - 2 * P, K = colinKit(G, S, F, b.base, segs);
  const stone = new THREE.MeshStandardMaterial({ color: 0xebe1c9, roughness: 0.8 }), G0 = 9.4, G1 = 19.2, E1 = 21.4;
  const order = (W, Hh, ppm, lenM) => {                                              // the side fronts: rusticated ground floor of arched windows, pilasters and tall windows above
    const [cv, x] = colinAshlar(W, Hh, ppm, '#e4d9bf'); const yG = Hh - G0 * ppm;
    x.fillStyle = 'rgba(110,95,70,0.35)'; for (let y = Hh; y > yG; y -= 0.5 * ppm) x.fillRect(0, y - 2, W, 2);
    x.fillStyle = '#efe6d0'; x.fillRect(0, yG - 0.5 * ppm, W, 0.5 * ppm); x.fillRect(0, Hh - E1 * ppm, W, (E1 - G1) * ppm); x.fillStyle = 'rgba(120,100,70,0.3)'; x.fillRect(0, Hh - (G1 + 0.6) * ppm, W, 3);
    const n = Math.max(1, Math.round(lenM / 4.4)), bw = W / n;
    for (let k = 0; k < n; k++) { const cx = (k + 0.5) * bw; colinArchWin(x, cx, 1.9 * ppm, Hh - 0.9 * ppm, 5.6 * ppm);
      x.fillStyle = '#f2eadb'; x.fillRect(k * bw, Hh - G1 * ppm, 0.7 * ppm, (G1 - G0) * ppm);
      x.fillStyle = '#f1e9d6'; x.fillRect(cx - 1.1 * ppm, Hh - (G0 + 6.3) * ppm, 2.2 * ppm, 5.4 * ppm); x.fillStyle = '#3d4244'; x.fillRect(cx - 0.9 * ppm, Hh - (G0 + 6.1) * ppm, 1.8 * ppm, 5.0 * ppm);
      x.fillStyle = '#eee5cf'; x.beginPath(); x.moveTo(cx - 1.4 * ppm, Hh - (G0 + 6.5) * ppm); x.lineTo(cx, Hh - (G0 + 7.4) * ppm); x.lineTo(cx + 1.4 * ppm, Hh - (G0 + 6.5) * ppm); x.fill();
      x.fillStyle = '#4a4e50'; x.fillRect(cx - 0.6 * ppm, Hh - (E1 + 2.4) * ppm, 1.2 * ppm, 1.2 * ppm); }
    return cv; };
  colinSkinEdges(G, S, b, (a, c) => { const A = F.loc(a), B = F.loc(c); return A[1] > F.hv - 3 && B[1] > F.hv - 3; }, (W, Hh, ppm, lenM) => order(W, Hh, ppm, lenM));
  // the front
  const ppm = 14 * COLIN_K, Wp = Math.round(W2 * ppm), Hp = Math.round(H * ppm), [cv, x] = colinAshlar(Wp, Hp, ppm, '#e7ddc5'), Y = (m) => Hp - m * ppm, X = (m) => (m + F.hu) * ppm;
  x.fillStyle = 'rgba(110,95,70,0.35)'; for (let y = Hp; y > Y(G0); y -= 0.5 * ppm) x.fillRect(0, y - 2, Wp, 2);
  for (let k = 0; k < 5; k++) colinArchWin(x, X(-C / 2 + (k + 0.5) * C / 5), C / 5 * 0.6 * ppm, Y(0.4), 7.4 * ppm, '#384046');
  for (const s of [-1, 1]) { const cx = X(s * (C / 2 + P / 2));                                   // the pavilions: a sculpted group below, an aedicule with its statue above
    x.fillStyle = '#d8cdb3'; x.fillRect(cx - 2.2 * ppm, Y(5.5), 4.4 * ppm, 5.5 * ppm); x.fillStyle = '#f4eee0'; x.beginPath(); x.ellipse(cx, Y(3.4), 1.3 * ppm, 2.6 * ppm, 0, 0, 7); x.fill();
    x.fillStyle = '#efe7d3'; x.fillRect(cx - 2.4 * ppm, Y(G0 + 7.8), 4.8 * ppm, 7.2 * ppm); x.fillStyle = '#cfc3a6'; colinArchWin(x, cx, 2.4 * ppm, Y(G0 + 1.4), 5.4 * ppm, '#cbbf9f', '#efe7d3');
    x.fillStyle = '#faf6ec'; x.beginPath(); x.ellipse(cx, Y(G0 + 3.6), 0.7 * ppm, 2.0 * ppm, 0, 0, 7); x.fill(); x.beginPath(); x.arc(cx, Y(G0 + 5.9), 0.42 * ppm, 0, 7); x.fill();
    x.fillStyle = '#eee5cf'; x.beginPath(); x.moveTo(cx - 3 * ppm, Y(G0 + 7.8)); x.lineTo(cx, Y(G0 + 9.2)); x.lineTo(cx + 3 * ppm, Y(G0 + 7.8)); x.fill();
    x.fillStyle = '#f2eadb'; x.fillRect(X(s * (C / 2 + 0.2)) - 0.4 * ppm, Y(G1), 0.8 * ppm, (G1 - G0) * ppm); x.fillRect(X(s * (F.hu - 0.5)) - 0.5 * ppm, Y(G1), ppm, (G1 - G0) * ppm); }
  x.fillStyle = '#d6cab0'; x.fillRect(X(-C / 2), Y(G1), C * ppm, (G1 - G0) * ppm);                // the loggia behind the columns, its windows and the reliefs over them
  for (let k = 0; k < 9; k++) { const cx = X(-C / 2 + (k + 0.5) * C / 9); x.fillStyle = '#f1e9d6'; x.fillRect(cx - 1.0 * ppm, Y(G0 + 5.6), 2.0 * ppm, 5.0 * ppm); x.fillStyle = '#353b3e'; x.fillRect(cx - 0.8 * ppm, Y(G0 + 5.4), 1.6 * ppm, 4.8 * ppm);
    x.fillStyle = '#e6dcc4'; x.fillRect(cx - 1.2 * ppm, Y(G0 + 8.4), 2.4 * ppm, 1.8 * ppm); x.fillStyle = 'rgba(120,100,70,0.35)'; x.fillRect(cx - 0.8 * ppm, Y(G0 + 8.0), 1.6 * ppm, 1.0 * ppm); }
  x.fillStyle = '#f0e8d4'; x.fillRect(0, Y(E1), Wp, (E1 - G1) * ppm); x.fillStyle = '#7c6c52'; x.font = `${Math.round(0.55 * ppm)}px serif`; x.textAlign = 'center'; x.fillText('BOURSE ET CHAMBRE DE COMMERCE', X(0), Y(G1 + 1.0));
  x.fillStyle = '#f5efe1'; x.beginPath(); x.arc(X(0), Y(E1 + 1.9), 0.95 * ppm, 0, 7); x.fill(); x.strokeStyle = '#5e5546'; x.lineWidth = 3; x.stroke(); x.beginPath(); x.moveTo(X(0), Y(E1 + 1.9)); x.lineTo(X(0), Y(E1 + 2.6)); x.moveTo(X(0), Y(E1 + 1.9)); x.lineTo(X(0.45), Y(E1 + 1.9)); x.stroke();
  K.plane(W2, H, 0, 0, F.hv + 0.06, 0, new THREE.MeshStandardMaterial({ map: toTex(cv, true, false), roughness: 0.82 }));
  // in depth: the gallery floor, the ten columns, the entablature and cornice, the attic and its crest, the urns of the pavilions
  const ZC = F.hv + 1.5; K.box(C, 0.45, 2.6, 0, G0 - 0.45, F.hv + 1.2, stone);
  for (let k = 0; k < 10; k++) { const xx = -C / 2 + 0.6 + (C - 1.2) * k / 9; K.box(1.3, 0.5, 1.3, xx, G0, ZC, stone); K.col(0.5, G1 - G0 - 1.4, xx, G0 + 0.5, ZC, stone); K.box(1.25, 0.9, 1.25, xx, G1 - 0.9, ZC, stone); K.solid(xx, ZC, 0.65, 0.65, G0, G1); }
  K.box(C + 1, E1 - G1, 2.6, 0, G1, F.hv + 1.2, stone); K.box(W2 + 0.6, 0.55, 1.2, 0, E1, F.hv + 0.45, stone); K.solid(0, F.hv + 1.2, C / 2 + 0.5, 1.3, G1, E1 + 0.5);
  K.box(C * 0.72, H - E1 - 0.55, 0.9, 0, E1 + 0.55, F.hv + 0.3, stone);
  const crest = new THREE.SphereGeometry(1, 12, 8); for (const [sx, sy, sz, px, py, rz] of [[1.1, 1.5, 0.35, 0, H + 1.1, 0], [1.9, 0.55, 0.6, -2.0, H + 0.45, 0.35], [1.9, 0.55, 0.6, 2.0, H + 0.45, -0.35], [0.35, 0.5, 0.35, -2.9, H + 1.1, 0], [0.35, 0.5, 0.35, 2.9, H + 1.1, 0], [0.4, 1.1, 0.4, -4.6, H + 0.9, 0], [0.4, 1.1, 0.4, 4.6, H + 0.9, 0]]) { const o = new THREE.Mesh(crest, stone); o.scale.set(sx, sy, sz); o.position.set(px, py, F.hv + 0.4); o.rotation.z = rz; o.castShadow = true; K.g.add(o); }
  for (const s of [-1, 1]) for (const xx of [C / 2 + 0.8, F.hu - 0.7]) { K.col(0.35, 1.3, s * xx, E1 + 0.55, F.hv + 0.3, stone); }
}

function colinOpera(G, S, b, segs) {
  const F = colinBox(b.rings[0], S, 201), H = (b.eave - b.base) * S, W2 = F.hu * 2, P = W2 * 0.14, C = W2 - 2 * P, K = colinKit(G, S, F, b.base, segs);
  const stone = new THREE.MeshStandardMaterial({ color: 0xeee8dc, roughness: 0.75 }), ash = new THREE.MeshStandardMaterial({ color: 0xd9c9a5, roughness: 0.85 }), S0 = 1.5, C1 = 15.0, E1 = 17.0;
  colinSkinEdges(G, S, b, (a, c) => { const A = F.loc(a), B = F.loc(c); return A[1] > F.hv - 3 && B[1] > F.hv - 3; }, (W, Hh, ppm, lenM) => {
    const [cv, x] = colinAshlar(W, Hh, ppm, '#d8c8a3', 0.6, 1.4); x.fillStyle = '#e6d9bb'; x.fillRect(0, Hh - E1 * ppm, W, 0.9 * ppm);
    const n = Math.max(1, Math.round(lenM / 6)); for (let k = 0; k < n; k++) { const cx = (k + 0.5) * W / n; x.fillStyle = '#3c3f40'; x.fillRect(cx - 0.8 * ppm, Hh - 4.2 * ppm, 1.6 * ppm, 3.4 * ppm); x.fillRect(cx - 0.7 * ppm, Hh - 11 * ppm, 1.4 * ppm, 4.4 * ppm); }
    return cv; });
  const ppm = 14 * COLIN_K, Wp = Math.round(W2 * ppm), Hp = Math.round(H * ppm), [cv, x] = colinAshlar(Wp, Hp, ppm, '#d9c9a4', 0.6, 1.4), Y = (m) => Hp - m * ppm, X = (m) => (m + F.hu) * ppm;
  x.fillStyle = '#cdbb94'; x.fillRect(X(-C / 2), Y(C1), C * ppm, (C1 - S0) * ppm);                // the loggia: five bays, a glazed door below, a tall window with its red frame and its balcony above
  for (let k = 0; k < 5; k++) { const cx = X(-C / 2 + (k + 0.5) * C / 5), w = C / 5 * 0.55 * ppm;
    x.fillStyle = '#2f3437'; x.fillRect(cx - w / 2, Y(S0 + 5.4), w, 5.4 * ppm); x.fillStyle = '#7d8a90'; x.fillRect(cx - w / 2, Y(S0 + 5.4), w, 3); x.fillRect(cx - 2, Y(S0 + 5.4), 4, 5.4 * ppm);
    x.fillStyle = '#8f2a2a'; x.fillRect(cx - w / 2 - 6, Y(S0 + 12.2), w + 12, 5.6 * ppm + 6); x.fillStyle = '#384a5c'; x.fillRect(cx - w / 2, Y(S0 + 12.2) + 6, w, 5.6 * ppm - 6); x.fillStyle = '#d7d2c4'; x.fillRect(cx - 2, Y(S0 + 12.2), 4, 5.6 * ppm); x.fillRect(cx - w / 2, Y(S0 + 9.6), w, 3);
    x.fillStyle = '#1e1e1e'; x.fillRect(cx - w / 2 - 8, Y(S0 + 7.6), w + 16, 3); for (let t = 0; t <= 10; t++) x.fillRect(cx - w / 2 - 8 + (w + 16) * t / 10, Y(S0 + 7.6), 2, 0.9 * ppm); }
  x.fillStyle = '#e8dcc0'; x.fillRect(0, Y(E1), Wp, (E1 - C1) * ppm); x.fillStyle = '#5a4c38'; x.font = `${Math.round(0.95 * ppm)}px serif`; x.textAlign = 'center'; x.fillText('OPÉRA  MUNICIPAL', X(0), Y(C1 + 0.55));
  for (let k = 0; k < 3; k++) { const cx = X(-C * 0.3 + k * C * 0.3); x.fillStyle = '#efe4c9'; x.fillRect(cx - 1.7 * ppm, Y(E1 + 3.2), 3.4 * ppm, 2.8 * ppm); x.fillStyle = '#26323d'; x.fillRect(cx - 1.45 * ppm, Y(E1 + 3.0), 2.9 * ppm, 2.4 * ppm);
    x.strokeStyle = '#a9b4b8'; x.lineWidth = 2; x.beginPath(); x.moveTo(cx - 0.9 * ppm, Y(E1 + 2.6)); x.lineTo(cx - 0.45 * ppm, Y(E1 + 1.0)); x.lineTo(cx, Y(E1 + 2.2)); x.lineTo(cx + 0.45 * ppm, Y(E1 + 1.0)); x.lineTo(cx + 0.9 * ppm, Y(E1 + 2.6)); x.stroke(); }
  for (const rx of [-C * 0.45, -C * 0.15, C * 0.15, C * 0.45]) { const cx = X(rx); x.fillStyle = '#efe5cc'; x.fillRect(cx - 1.9 * ppm, Y(E1 + 3.3), 3.8 * ppm, 3.0 * ppm); x.fillStyle = 'rgba(120,100,70,0.32)';             // the reliefs: figures in low relief, their shadows
    for (let f = -1; f <= 1; f += 2) { x.beginPath(); x.ellipse(cx + f * 0.8 * ppm, Y(E1 + 1.7), 0.35 * ppm, 1.2 * ppm, f * 0.2, 0, 7); x.fill(); x.beginPath(); x.arc(cx + f * 0.85 * ppm, Y(E1 + 3.0), 0.25 * ppm, 0, 7); x.fill(); } }
  K.plane(W2, H, 0, 0, F.hv + 0.06, 0, new THREE.MeshStandardMaterial({ map: toTex(cv, true, false), roughness: 0.85 }));
  const ZC = F.hv + 1.4;
  for (let s = 0; s < 3; s++) K.box(C + 1 - s * 0.2, 0.5, 4.2 - s * 1.1, 0, s * 0.5, F.hv + 2.1 - s * 0.55, ash);              // the steps
  for (let k = 0; k < 6; k++) { const xx = -C / 2 + 0.9 + (C - 1.8) * k / 5; K.box(1.9, 0.5, 1.9, xx, S0, ZC, stone); K.col(0.8, C1 - S0 - 1.1, xx, S0 + 0.5, ZC, stone);
    K.box(2.2, 0.6, 1.9, xx, C1 - 0.6, ZC, stone); for (const f of [-1, 1]) { const v = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.7, 10), stone); v.rotation.x = Math.PI / 2; v.position.set(xx + f * 1.0, C1 - 0.5, ZC); K.g.add(v); }
    K.solid(xx, ZC, 0.95, 0.95, S0, C1); }
  K.box(C + 0.6, E1 - C1, 2.6, 0, C1, F.hv + 1.25, ash); K.box(W2 + 0.4, 0.5, 1.0, 0, E1, F.hv + 0.45, stone); K.solid(0, F.hv + 1.25, C / 2 + 0.3, 1.3, C1, E1 + 0.5);
}

const CHARITE_COURT = [[-884.8, 240.2], [-866.8, 237.4], [-865.1, 252.4], [-861.0, 291.2], [-856.8, 318.2], [-900.6, 324.7], [-905.0, 297.6], [-910.0, 262.4], [-913.4, 245.2], [-895.8, 242.1]];
function colinCharite(G, S, b, ch, segs) {
  const u = 1 / S, R = b.rings[0], n = R.length, y0g = ch ? Math.max(b.base, ch.base) : b.base, hW = b.eave - y0g, H = hW * S, D = 2.6, CR = CHARITE_COURT.map(p => [p[0] * u, -p[1] * u]);
  const L1 = H * 0.37, L2 = H * 0.7, L3 = H * 0.94, stone = new THREE.MeshStandardMaterial({ color: 0xe2d3bb, roughness: 0.85 });
  for (let i = 0; i < n; i++) {                                                     // the galleries on the walls that face the court
    const a = R[i], c = R[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz), lenM = len * S; if (lenM < 6) continue;
    const ux = dx / len, uz = dz / len; let nx = uz, nz = -ux; if (colinInside(R, (a[0] + c[0]) / 2 + nx * 0.6 * u, (a[1] + c[1]) / 2 + nz * 0.6 * u)) { nx = -nx; nz = -nz; }
    if (!colinInside(CR, (a[0] + c[0]) / 2 + nx * 1.5 * u, (a[1] + c[1]) / 2 + nz * 1.5 * u)) continue;
    const yaw = Math.atan2(nx, nz), g = new THREE.Group(); g.scale.setScalar(u); g.position.set((a[0] + c[0]) / 2, y0g, (a[1] + c[1]) / 2); g.rotation.y = yaw; G.add(g);
    const ppm = 12 * COLIN_K, Wp = Math.min(LITE ? 1024 : 2048, Math.round(lenM * ppm)), Hp = Math.min(LITE ? 512 : 1024, Math.round(H * ppm)), k = Wp / lenM, bays = Math.max(1, Math.round(lenM / 4.6)), bw = Wp / bays, Y = (m) => Hp - m * k;
    const [bc, bx] = colinAshlar(Wp, Hp, k, '#d9c8ab', 0.45, 1.1);                     // the back wall of the galleries: a door or a window in each bay, the vaults' shadow
    for (let q = 0; q < bays; q++) { const cx = (q + 0.5) * bw; for (const [y0, y1] of [[0, L1], [L1, L2], [L2, L3]]) { bx.fillStyle = 'rgba(90,70,45,0.35)'; bx.fillRect(q * bw, Y(y1), bw, 0.9 * k);
        bx.fillStyle = '#f0e6d2'; bx.fillRect(cx - 0.75 * k, Y(y0 + (y0 ? 2.9 : 3.0)), 1.5 * k, (y0 ? 2.5 : 3.0) * k); bx.fillStyle = q % 3 === 1 && !y0 ? '#6a5a44' : '#3f4a52'; bx.fillRect(cx - 0.6 * k, Y(y0 + (y0 ? 2.8 : 2.9)), 1.2 * k, (y0 ? 2.3 : 2.9) * k); } }
    const back = new THREE.Mesh(new THREE.PlaneGeometry(lenM, H), new THREE.MeshStandardMaterial({ map: toTex(bc, true, false), roughness: 0.9 })); back.position.set(0, H / 2, 0.06); back.receiveShadow = true; g.add(back);
    const fc = newCanvas(Wp, Hp), f = fc.getContext('2d'); f.drawImage(colinAshlar(Wp, Hp, k, '#e6d7bf', 0.45, 1.1)[0], 0, 0);   // the arcades: three tiers of arches cut out of a stone skin
    f.fillStyle = 'rgba(205,150,120,0.35)'; for (let q = 0; q < bays; q++) { const cx = (q + 0.5) * bw; for (const [y0, y1] of [[0, L1], [L1, L2], [L2, L3]]) { const w = bw * 0.72, r = w / 2, top = Y(y1 - 0.7); f.beginPath(); f.arc(cx, top + r, r + 0.35 * k, Math.PI, 0); f.lineTo(cx + r, top + r); f.arc(cx, top + r, r, 0, Math.PI, true); f.fill(); } }
    f.globalCompositeOperation = 'destination-out'; f.fillStyle = '#000';
    for (let q = 0; q < bays; q++) { const cx = (q + 0.5) * bw; for (const [y0, y1] of [[0, L1], [L1, L2], [L2, L3]]) { const w = bw * 0.72, r = w / 2, top = Y(y1 - 0.7), bot = Y(y0 + (y0 ? 1.0 : 0));
        f.beginPath(); f.moveTo(cx - r, bot); f.lineTo(cx - r, top + r); f.arc(cx, top + r, r, Math.PI, 0); f.lineTo(cx + r, bot); f.fill(); } }
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(lenM, H), new THREE.MeshStandardMaterial({ map: toTex(fc, true, false), roughness: 0.88, alphaTest: 0.5, side: THREE.DoubleSide })); fr.position.set(0, H / 2, D); fr.castShadow = fr.receiveShadow = true; g.add(fr);
    for (const y of [L1, L2, L3]) { const s = new THREE.Mesh(new THREE.BoxGeometry(lenM, 0.35, D - 0.08), stone); s.position.set(0, y - 0.17, (D - 0.08) / 2); s.castShadow = s.receiveShadow = true; g.add(s); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(lenM, H - L3 + 0.1, D + 0.3), stone); top.position.set(0, L3 + (H - L3) / 2, D / 2 + 0.15); top.castShadow = true; g.add(top);
    segs.push(['obb', (a[0] + c[0]) / 2 + nx * D / 2 * u, (a[1] + c[1]) / 2 + nz * D / 2 * u, y0g, b.eave, len / 2, D / 2 * u, Math.cos(yaw), -Math.sin(yaw)]);
  }
  if (!ch) return;                                                                  // the chapel: dome on its drum, lantern, portico to the south
  colinSkinEdges(G, S, ch, () => false, (W, Hh, ppm, lenM) => {                    // its walls: grey-beige render, pilasters, blind arches below, small square windows above
    const cv = newCanvas(W, Hh), x = cv.getContext('2d'); x.fillStyle = '#c8b99c'; x.fillRect(0, 0, W, Hh); x.fillStyle = '#d6c9ae'; x.fillRect(0, 0, W, 0.8 * ppm); x.fillRect(0, Hh - 0.6 * ppm, W, 0.6 * ppm);
    const n = Math.max(1, Math.round(lenM / 3.6)), bw = W / n; for (let k = 0; k <= n; k++) { x.fillStyle = '#d3c5a8'; x.fillRect(k * bw - 0.35 * ppm, 0, 0.7 * ppm, Hh); }
    for (let k = 0; k < n; k++) { const cx = (k + 0.5) * bw; if (bw > 2.4 * ppm) { colinArchWin(x, cx, 1.9 * ppm, Hh - 0.7 * ppm, Math.min(4.6, Hh / ppm * 0.5) * ppm, '#b6a688', '#cfc1a3'); }
      x.fillStyle = '#e1d6bf'; x.fillRect(cx - 0.6 * ppm, 1.6 * ppm, 1.2 * ppm, 1.1 * ppm); x.fillStyle = '#5a5548'; x.fillRect(cx - 0.45 * ppm, 1.7 * ppm, 0.9 * ppm, 0.9 * ppm); }
    return cv; });
  const F = colinBox(ch.rings[0], S, -9), hC = (ch.eave - ch.base) * S, K = colinKit(G, S, F, ch.base, segs), rx = 7.8, rz = 12, zc = -3;                                  // the oval dome after the pack's own surface model: 12 by 21 m over 19 m, its top 25 m over the court
  const dc = newCanvas(512, 128), d = dc.getContext('2d'); d.fillStyle = '#cbbda2'; d.fillRect(0, 0, 512, 128); for (let k = 0; k < 16; k++) { d.fillStyle = '#eadfca'; d.fillRect(k * 32, 0, 6, 128); d.fillStyle = '#4b4d4c'; d.fillRect(k * 32 + 14, 40, 10, 50); }
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 32, 1, true), new THREE.MeshStandardMaterial({ map: toTex(dc, true, true), roughness: 0.9 })); drum.scale.set(rx, 3.6, rz); drum.position.set(0, hC + 1.8, zc); drum.castShadow = true; K.g.add(drum);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb7a48a, roughness: 0.8 })); dome.scale.set(rx, 9.2, rz); dome.position.set(0, hC + 3.6, zc); dome.castShadow = true; K.g.add(dome);
  K.col(1.3, 2.4, 0, hC + 12.4, zc, stone); const cap = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), stone); cap.position.set(0, hC + 14.8, zc); K.g.add(cap); K.col(0.12, 1.4, 0, hC + 16.0, zc, stone);
  K.solid(0, zc, rx * 0.8, rz * 0.8, hC, hC + 12.5);
  const PW = Math.min(F.hu * 2 - 2, 15), ZP = F.hv + 2.6, CH = Math.max(8, hC - 1.6);
  for (let k = 0; k < 4; k++) { const xx = -PW / 2 + 1 + (PW - 2) * k / 3; K.box(1.4, 0.6, 1.4, xx, 0, ZP, stone); K.col(0.55, CH - 1.6, xx, 0.6, ZP, stone); K.box(1.3, 1.0, 1.3, xx, CH - 1.0, ZP, stone); K.solid(xx, ZP, 0.7, 0.7, 0, CH); }
  K.box(PW + 0.8, 1.6, 3.6, 0, CH, F.hv + 1.4, stone);
  const sh = new THREE.Shape(); sh.moveTo(-PW / 2 - 0.4, 0); sh.lineTo(PW / 2 + 0.4, 0); sh.lineTo(0, 3.2); sh.closePath(); const pd = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 3.6, bevelEnabled: false }), stone); pd.position.set(0, CH + 1.6, F.hv - 0.4); pd.castShadow = true; K.g.add(pd);
}

/* ------------------------------------------------------------------ the Silo d'Arenc (quai du Lazaret), 2 December 2026
   The grain silo of 1927, a concert hall and offices since 2011. The pack has only its low plinth (building 28673 of the centre, 8.5 m:
   the outline took the annexes); the LiDAR's surface model has the rest, and this follows it: a body 104 m long and 28 wide turned
   80.7° (along the quay, towards the north), 33.5 m to the roof of its top gallery, the row of round cells along the east side (27 m),
   the head at the north end (48 m), the tower of the elevators on the west side (46 m). After Street View from the A55 (October 2024,
   looked at): pale cream concrete, the cells as round bulges between the posts of a black steel frame with its walkways on the east
   front, the gallery's band of windows on top, the head with small square windows, and the rusted steel box of the stairs at the
   south-east corner with the hall's sign. Everything collides. */
function colinSilo(G, S, b, segs) {
  const th = 80.7 * DEG, F = { th, cx: -1034.1 / S, cz: -1389.9 / S }, K = colinKit(G, S, F, b.base, segs);
  let cc = newCanvas(512, 512); const x = cc.getContext('2d'); x.fillStyle = '#e4ddcc'; x.fillRect(0, 0, 512, 512);              // pale concrete, its pours and stains
  for (let r = 0; r < 512; r += 16) { x.fillStyle = `rgba(120,110,90,${0.04 + Math.random() * 0.05})`; x.fillRect(0, r, 512, 2); }
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(110,100,85,${0.03 + Math.random() * 0.05})`; x.fillRect(Math.random() * 512, Math.random() * 200, 6 + Math.random() * 20, 200 + Math.random() * 300); }
  if (LITE) { const lo = newCanvas(256, 256); lo.getContext('2d').drawImage(cc, 0, 0, 256, 256); cc = lo; }
  const conc = (w, h) => { const t = toTex(cc, true, true); t.repeat.set(w / 12, h / 12); t.anisotropy = ANISO; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); };
  const winTex = (w, h, rows, cols, y0, y1, ww, wh) => {                            // a concrete front with a grid of windows between heights y0 and y1 (metres)
    const ppm = 8 * COLIN_K, W = Math.min(LITE ? 512 : 1024, Math.round(w * ppm)), Hh = Math.round(h * ppm), k = W / w, cv = newCanvas(W, Hh), g = cv.getContext('2d'); g.drawImage(cc, 0, 0, W, Hh);
    for (let c = 0; c <= Math.round(w / 4); c++) { g.fillStyle = 'rgba(255,255,250,0.35)'; g.fillRect(c * W / Math.round(w / 4) - 3, 0, 6, Hh); }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const cx = (c + 0.5) * W / cols, cy = Hh - (y0 + (r + 0.5) * (y1 - y0) / rows) * k; g.fillStyle = '#3b4248'; g.fillRect(cx - ww * k / 2, cy - wh * k / 2, ww * k, wh * k); g.fillStyle = 'rgba(200,215,225,0.35)'; g.fillRect(cx - ww * k / 2, cy - wh * k / 2, ww * k, 2); }
    const m = new THREE.MeshStandardMaterial({ map: toTex(cv, true, false), roughness: 0.88 }); return m; };
  const slab = (x0, x1, z0, z1, y0, y1, mats) => { const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mats); o.position.set((x0 + x1) / 2, y0 + (y1 - y0) / 2, (z0 + z1) / 2); o.castShadow = o.receiveShadow = true; K.g.add(o); K.solid((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, y0, y1); return o; };
  // the body (X along the quay to the north, Z towards the east), its top gallery, the head, the elevators' tower
  const side = winTex(95, 33.5, 1, 24, 29, 33, 2.2, 1.5), end = winTex(24, 33.5, 1, 6, 29, 33, 2.2, 1.5), top = conc(95, 24);
  slab(-51, 44, -14, 10, 0, 33.5, [end, end, top, top, side, side]);
  K.box(95, 1.2, 25, -3.5, 33.5, -2, conc(95, 3));
  const head = winTex(28, 48, 9, 6, 30, 46.5, 1.2, 1.2), headE = winTex(8, 48, 9, 2, 30, 46.5, 1.2, 1.2);
  slab(44, 52, -14, 14, 0, 48, [headE, headE, conc(8, 28), conc(8, 28), head, head]);
  const tw = winTex(20, 46, 4, 5, 36, 45, 1.4, 1.2), twe = winTex(8, 46, 4, 2, 36, 45, 1.4, 1.2);
  slab(5, 25, -14.5, -6, 0, 46, [twe, twe, conc(20, 8), conc(20, 8), tw, tw]);
  // the cells along the east front, and the steel frame before them
  const cellM = conc(6, 27); for (let i = 0; i < 13; i++) { const xx = -47 + i * 7.2, o = K.col(3.5, 27, xx, 0, 10.6, cellM); o.geometry = new THREE.CylinderGeometry(1, 1, 1, 20); }
  K.solid(-3.5, 12.5, 47.5, 3, 0, 27);
  const steel = new THREE.MeshStandardMaterial({ color: 0x1d1f21, roughness: 0.6, metalness: 0.5 }), Zs = 16.2;
  for (let i = 0; i <= 12; i++) { const xx = -43.4 + i * 7.2; K.box(0.45, 30, 0.45, xx, 0, Zs, steel); }
  for (const y of [5.5, 11, 16.5, 22, 27.5]) { K.box(86.4, 0.35, 2.4, -0.2, y, Zs - 1.0, steel); K.box(86.4, 0.08, 0.08, -0.2, y + 1.05, Zs + 0.15, steel); }
  for (let i = 0; i < 12; i++) for (const [y0, s] of [[0, 1], [5.5, -1], [11, 1], [16.5, -1], [22, 1]]) { const xx = -43.4 + (i + 0.5) * 7.2, d = new THREE.Mesh(new THREE.BoxGeometry(0.22, Math.hypot(7.2, 5.5), 0.22), steel); d.position.set(xx, y0 + 2.75, Zs); d.rotation.z = s * Math.atan2(7.2, 5.5); K.g.add(d); }
  K.solid(-0.2, Zs - 0.8, 43.6, 1.6, 0, 30);
  // the rusted stair box at the south-east corner, and its sign
  const rc = newCanvas(256, 256), r = rc.getContext('2d'); r.fillStyle = '#8a3b1e'; r.fillRect(0, 0, 256, 256); for (let i = 0; i < 256; i += 8) { r.fillStyle = `rgba(${60 + Math.random() * 40 | 0},20,10,0.35)`; r.fillRect(i, 0, 3, 256); }
  const rust = new THREE.MeshStandardMaterial({ map: toTex(rc, true, true), roughness: 0.85, metalness: 0.2 });
  slab(-50, -38, 14, 24, 0, 15, rust);
  const sc = newCanvas(256, 256), s2 = sc.getContext('2d'); s2.fillStyle = '#f4f2ee'; s2.fillRect(0, 0, 256, 256); s2.fillStyle = '#c8202f'; s2.fillRect(28, 60, 60, 60); s2.fillStyle = '#c8202f'; s2.font = 'bold 92px sans-serif'; s2.fillText('silo', 96, 150); s2.fillStyle = '#555'; s2.font = '22px sans-serif'; s2.fillText('VILLE DE MARSEILLE', 30, 210);
  K.plane(6, 6, -44, 7.5, 24.08, 0, new THREE.MeshStandardMaterial({ map: toTex(sc, true, false), roughness: 0.6 }));
}

/* ------------------------------------------------------------------ the Hôtel-Dieu and the Préfecture, 2 December 2026 (evening)
   Two great stone buildings of the centre that the pack drew as plain extrusions, both seen from the whole Vieux-Port.
   - The Hôtel-Dieu (an InterContinental hotel since 2013; building 24714, 24 m), the U above the quai du Port, open to the south: on the
     walls round its court (HD_COURT, metres of the centre, x east, z south) three tiers of round arches and an attic of smaller ones cut
     out of a cream limestone skin 2.6 m before the wall, gallery floors between, one OBB per wall; the outer fronts in dressed stone, five
     floors, string courses, arched windows on the lowest and the top floor, quoins. After two pictures of Wikimedia Commons (Benoît
     Prieur, CC0, November 2022; Fred Romero, CC BY 2.0, December 2014), looked at, nothing copied.
   - The Préfecture des Bouches-du-Rhône (building 24689, 26 m; front on place Félix-Baret, to the north-north-west): on its four fronts
     the rusticated base, the arched windows of the ground floor, the tall windows of the main floor under pediments (triangular and
     curved in turn) between pilasters, the entablature, the top floor, the cornice (in relief) and the balustrade; in the middle of the
     front the avant-corps with its arched door, its balcony and its windows, and over the roof the green copper dome with its clock
     lantern (both collide). The pack's outline is jagged (244 points): the fronts are set on its turned box. After a picture of
     Wikimedia Commons (Mike is Michi, CC BY-SA 4.0, March 2026), looked at, nothing copied. */
const HD_COURT = [[-759.5, -63], [-701, -64], [-699, -12], [-758, -12]];
function colinHotelDieu(G, S, b, segs) {
  const u = 1 / S, R = b.rings[0], n = R.length, hW = b.eave - b.base, H = hW * S, D = 2.6, CR = HD_COURT.map((p) => [p[0] * u, p[1] * u]);
  const L1 = H * 0.3, L2 = H * 0.54, L3 = H * 0.78, L4 = H * 0.95, stone = new THREE.MeshStandardMaterial({ color: 0xe9dfc8, roughness: 0.85 });
  const court = (a, c) => { const dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz); let nx = dz / len, nz = -dx / len; if (colinInside(R, (a[0] + c[0]) / 2 + nx * 0.6 * u, (a[1] + c[1]) / 2 + nz * 0.6 * u)) { nx = -nx; nz = -nz; }
    return colinInside(CR, (a[0] + c[0]) / 2 + nx * 1.5 * u, (a[1] + c[1]) / 2 + nz * 1.5 * u) ? [nx, nz, len] : null; };
  for (let i = 0; i < n; i++) {                                                     // the galleries round the court
    const a = R[i], c = R[(i + 1) % n], w = court(a, c); if (!w) continue; const [nx, nz, len] = w, lenM = len * S; if (lenM < 6) continue;
    const yaw = Math.atan2(nx, nz), g = new THREE.Group(); g.scale.setScalar(u); g.position.set((a[0] + c[0]) / 2, b.base, (a[1] + c[1]) / 2); g.rotation.y = yaw; G.add(g);
    const ppm = 12 * COLIN_K, Wp = Math.min(LITE ? 1024 : 2048, Math.round(lenM * ppm)), Hp = Math.min(LITE ? 512 : 1024, Math.round(H * ppm)), k = Wp / lenM, bays = Math.max(1, Math.round(lenM / 4.2)), bw = Wp / bays, Y = (m) => Hp - m * k;
    const tiers = [[0, L1, 0.74], [L1, L2, 0.7], [L2, L3, 0.7], [L3, L4, 0.42]];
    const [bc, bx] = colinAshlar(Wp, Hp, k, '#9d927d', 0.45, 1.1);                     // the back wall of the loggias, in their shade: a tall window in each bay, the darker shade under the vaults
    for (let q = 0; q < bays; q++) { const cx = (q + 0.5) * bw; for (const [y0, y1, f] of tiers) { bx.fillStyle = 'rgba(80,65,45,0.4)'; bx.fillRect(q * bw, Y(y1), bw, 1.2 * k);
      if (f > 0.5) { bx.fillStyle = '#efe6d3'; bx.fillRect(cx - 0.8 * k, Y(y0 + 3.4), 1.6 * k, 3.2 * k); bx.fillStyle = '#39424a'; bx.fillRect(cx - 0.65 * k, Y(y0 + 3.3), 1.3 * k, 3.1 * k); } } }
    const back = new THREE.Mesh(new THREE.PlaneGeometry(lenM, H), new THREE.MeshStandardMaterial({ map: toTex(bc, true, false), roughness: 0.9 })); back.position.set(0, H / 2, 0.06); back.receiveShadow = true; g.add(back);
    const fc = newCanvas(Wp, Hp), f = fc.getContext('2d'); f.drawImage(colinAshlar(Wp, Hp, k, '#ece3cd', 0.5, 1.2)[0], 0, 0);
    f.fillStyle = '#f3ecdc'; for (const y of [L1, L2, L3, L4]) f.fillRect(0, Y(y + 0.35), Wp, 0.7 * k); f.fillRect(0, 0, Wp, Y(L4) + 2);            // string courses, the cornice above the attic
    f.fillStyle = 'rgba(120,100,70,0.3)'; for (let q = 0; q <= bays; q++) f.fillRect(q * bw - 0.25 * k, Y(L4), 0.5 * k, L4 * k);                   // the piers
    f.globalCompositeOperation = 'destination-out'; f.fillStyle = '#000';
    for (let q = 0; q < bays; q++) { const cx = (q + 0.5) * bw; for (const [y0, y1, fr] of tiers) { const w2 = bw * fr, r = w2 / 2, top = Y(y1 - 0.6), bot = Y(y0 + (y0 ? 1.1 : 0));
      f.beginPath(); f.moveTo(cx - r, bot); f.lineTo(cx - r, top + r); f.arc(cx, top + r, r, Math.PI, 0); f.lineTo(cx + r, bot); f.fill(); } }
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(lenM, H), new THREE.MeshStandardMaterial({ map: toTex(fc, true, false), roughness: 0.85, alphaTest: 0.5, side: THREE.DoubleSide })); fr.position.set(0, H / 2, D); fr.castShadow = fr.receiveShadow = true; g.add(fr);
    for (const y of [L1, L2, L3, L4]) { const s = new THREE.Mesh(new THREE.BoxGeometry(lenM, 0.35, D), stone); s.position.set(0, y - 0.17, D / 2); s.castShadow = s.receiveShadow = true; g.add(s); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(lenM, H - L4 + 0.1, D + 0.3), stone); top.position.set(0, L4 + (H - L4) / 2, D / 2 + 0.15); top.castShadow = true; g.add(top);
    segs.push(['obb', (a[0] + c[0]) / 2 + nx * D / 2 * u, (a[1] + c[1]) / 2 + nz * D / 2 * u, b.base, b.eave, len / 2, D / 2 * u, Math.cos(yaw), -Math.sin(yaw)]);
  }
  colinSkinEdges(G, S, b, (a, c) => !!court(a, c), (W, Hh, ppm, lenM, hM) => {   // the outer fronts: five floors of dressed stone
    const [cv, x] = colinAshlar(W, Hh, ppm, '#e3d8bf', 0.5, 1.2), fl = hM / 5.3, n = Math.max(1, Math.round(lenM / 4.4)), bw = W / n;
    x.fillStyle = 'rgba(110,95,70,0.3)'; for (let y = Hh; y > Hh - fl * ppm; y -= 0.5 * ppm) x.fillRect(0, y - 2, W, 2);                       // the rusticated base
    x.fillStyle = '#f1e9d6'; for (let f = 1; f <= 5; f++) x.fillRect(0, Hh - f * fl * ppm - 0.2 * ppm, W, 0.4 * ppm); x.fillRect(0, 0, W, Hh - 5 * fl * ppm);
    for (let k = 0; k < n; k++) { const cx = (k + 0.5) * bw; for (let f = 0; f < 5; f++) { const yb = Hh - (f * fl + 0.9) * ppm, h = (fl - 1.6) * ppm;
      if (f === 0 || f === 4) colinArchWin(x, cx, 1.5 * ppm, yb, h, '#3b4246', '#f2ebda'); else { x.fillStyle = '#f2ebda'; x.fillRect(cx - 0.95 * ppm, yb - h - 3, 1.9 * ppm, h + 3); x.fillStyle = '#3b4246'; x.fillRect(cx - 0.75 * ppm, yb - h, 1.5 * ppm, h); }
      if (f === 1) { x.fillStyle = '#d9cfba'; x.fillRect(cx - 1.1 * ppm, yb - 0.2 * ppm, 2.2 * ppm, 0.5 * ppm); } } }
    x.fillStyle = '#efe6d1'; x.fillRect(0, 0, 0.9 * ppm, Hh); x.fillRect(W - 0.9 * ppm, 0, 0.9 * ppm, Hh);                                       // quoins at the ends
    return cv; }, 10);
}
function colinPrefecture(G, S, b, segs) {
  const F = colinBox(b.rings[0], S, 204.5), H = (b.eave - b.base) * S, K = colinKit(G, S, F, b.base, segs), W2 = F.hu * 2, D2 = F.hv * 2, CW = 13;
  const stone = new THREE.MeshStandardMaterial({ color: 0xd2c6ae, roughness: 0.85 }), copper = new THREE.MeshStandardMaterial({ color: 0x5f8f7c, roughness: 0.55, metalness: 0.35 }), dark = new THREE.MeshStandardMaterial({ color: 0x3a3631, roughness: 0.7 });
  const B0 = 1.6, G1 = 7.6, M1 = 15.4, E1 = 17.2, T1 = 22.4, C1 = 23.6;          // base, ground floor, main floor, entablature, top floor, cornice; the balustrade above, to the roof line
  const front = (lenM, centre) => {
    const ppm = 12 * COLIN_K, Wp = Math.min(LITE ? 1024 : 2048, Math.round(lenM * ppm)), k = Wp / lenM, Hp = Math.round(H * k), [cv, x] = colinAshlar(Wp, Hp, k, '#cfc2a8', 0.55, 1.4), Y = (m) => Hp - m * k;
    x.fillStyle = '#a99d88'; x.fillRect(0, Y(B0), Wp, B0 * k); x.fillStyle = 'rgba(90,75,55,0.3)'; for (let y = B0; y < G1; y += 0.6) x.fillRect(0, Y(y), Wp, 2);
    x.fillStyle = '#ddd2bb'; x.fillRect(0, Y(G1 + 0.5), Wp, 0.5 * k); x.fillRect(0, Y(E1), Wp, (E1 - M1) * k); x.fillRect(0, Y(C1), Wp, (C1 - T1) * k);
    x.fillStyle = 'rgba(90,75,55,0.35)'; x.fillRect(0, Y(E1 - 0.4), Wp, 2); x.fillRect(0, Y(C1 - 0.3), Wp, 3);
    x.fillStyle = '#c9bca2'; x.fillRect(0, 0, Wp, Y(C1)); x.fillStyle = '#ddd3bd'; for (let t = 0; t < Wp; t += 0.42 * k) { x.beginPath(); x.ellipse(t + 0.21 * k, Y(C1 + 0.75), 0.13 * k, 0.55 * k, 0, 0, 7); x.fill(); }   // the balusters
    x.fillRect(0, 0, Wp, Math.max(2, Y(H - 0.3)));
    const n = Math.max(1, Math.round(lenM / 4.8)), bw = Wp / n, mid = Wp / 2;
    for (let q = 0; q < n; q++) { const cx = (q + 0.5) * bw; if (centre && Math.abs(cx - mid) < CW / 2 * k) continue;
      colinArchWin(x, cx, 1.7 * k, Y(B0 + 0.4), 4.3 * k, '#2f3538', '#e2d8c3');
      x.fillStyle = '#e2d8c3'; x.fillRect(q * bw + 0.1 * k, Y(M1), 0.5 * k, (M1 - G1 - 0.5) * k); x.fillRect(cx - 1.15 * k, Y(G1 + 6.2), 2.3 * k, 5.2 * k); x.fillStyle = '#2f3538'; x.fillRect(cx - 0.9 * k, Y(G1 + 6.0), 1.8 * k, 4.8 * k);
      x.fillStyle = '#e6dcc7'; x.beginPath(); if (q % 2) { x.moveTo(cx - 1.5 * k, Y(G1 + 6.3)); x.lineTo(cx, Y(G1 + 7.2)); x.lineTo(cx + 1.5 * k, Y(G1 + 6.3)); } else x.ellipse(cx, Y(G1 + 6.3), 1.5 * k, 0.7 * k, 0, Math.PI, 0); x.fill();
      x.fillStyle = '#e2d8c3'; x.fillRect(cx - 0.95 * k, Y(E1 + 3.9), 1.9 * k, 3.3 * k); x.fillStyle = '#2f3538'; x.fillRect(cx - 0.75 * k, Y(E1 + 3.7), 1.5 * k, 2.9 * k); x.fillStyle = 'rgba(225,215,195,0.9)'; x.fillRect(q * bw + 0.1 * k, Y(T1), 0.4 * k, (T1 - E1) * k); }
    return cv; };
  for (const [s, along, centre] of [[1, true, true], [-1, true, false], [1, false, false], [-1, false, false]]) {      // the four fronts, a little before the jagged walls of the pack, and the cornice in relief
    const lenM = along ? W2 : D2, m = new THREE.MeshStandardMaterial({ map: toTex(front(lenM, centre), true, false), roughness: 0.85 });
    if (along) K.plane(lenM, H, 0, 0, s * (F.hv + 0.4), s > 0 ? 0 : Math.PI, m); else K.plane(lenM, H, s * (F.hu + 0.4), 0, 0, s * Math.PI / 2, m);
    if (along) K.box(lenM + 1.4, 0.6, 1.2, 0, C1 - 0.6, s * (F.hv + 0.2), stone); else K.box(1.2, 0.6, lenM + 1.4, s * (F.hu + 0.2), C1 - 0.6, 0, stone); }
  // the avant-corps of the front: a block out of the wall with its door, its balcony and its windows; then the dome and its lantern
  const k = 14 * COLIN_K, HA = H + 3, ac = newCanvas(Math.round(CW * k), Math.round(HA * k)), x = ac.getContext('2d'), Y = (m) => ac.height - m * k, cx = ac.width / 2;
  x.drawImage(colinAshlar(ac.width, ac.height, k, '#d4c7ad', 0.55, 1.4)[0], 0, 0); x.fillStyle = '#a99d88'; x.fillRect(0, Y(B0), ac.width, B0 * k);
  for (const px of [1.2, 3.0, CW - 3.0, CW - 1.2]) { x.fillStyle = '#e3d9c4'; x.fillRect(px * k - 0.35 * k, Y(T1), 0.7 * k, (T1 - B0) * k); }
  colinArchWin(x, cx, 3.0 * k, Y(B0), 5.8 * k, '#4a2f22', '#e3d9c4'); x.fillStyle = '#ddd2bb'; x.fillRect(cx - 3.2 * k, Y(G1 + 0.9), 6.4 * k, 0.6 * k);
  colinArchWin(x, cx, 2.6 * k, Y(G1 + 1.2), 5.6 * k, '#2c3236', '#e3d9c4'); x.fillStyle = '#3a3631'; for (let t = -2.6; t <= 2.6; t += 0.35) x.fillRect(cx + t * k, Y(G1 + 1.9), 2, 0.8 * k); x.fillRect(cx - 2.7 * k, Y(G1 + 1.9), 5.4 * k, 3);
  x.fillStyle = '#ddd2bb'; x.fillRect(0, Y(E1), ac.width, (E1 - M1) * k); colinArchWin(x, cx, 2.0 * k, Y(E1 + 0.6), 4.0 * k, '#2c3236', '#e3d9c4'); x.fillStyle = '#ddd2bb'; x.fillRect(0, Y(C1 + 0.2), ac.width, 1.4 * k);
  x.fillStyle = '#e3d9c4'; x.beginPath(); x.ellipse(cx, Y(C1 + 1.4), 3.2 * k, 2.4 * k, 0, Math.PI, 0); x.fill(); x.fillStyle = 'rgba(90,75,55,0.4)'; x.beginPath(); x.ellipse(cx, Y(C1 + 1.4), 1.4 * k, 1.5 * k, 0, 0, 7); x.fill();
  const zf = F.hv + 0.4; K.plane(CW, HA, 0, 0, zf + 1.2, 0, new THREE.MeshStandardMaterial({ map: toTex(ac, true, false), roughness: 0.85 })); K.box(CW, HA, 1.2, 0, 0, zf + 0.59, stone); K.solid(0, zf + 0.6, CW / 2, 0.8, 0, HA);
  const zd = F.hv - 5.5; K.box(11, 3.2, 11, 0, H, zd, stone);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), copper); dome.scale.set(5.6, 5.4, 5.6); dome.position.set(0, H + 3.2, zd); dome.castShadow = true; K.g.add(dome);
  K.box(3.2, 3.6, 3.2, 0, H + 8.0, zd, stone); for (const [dx, dz, ry] of [[0, 1.62, 0], [0, -1.62, Math.PI], [1.62, 0, Math.PI / 2], [-1.62, 0, -Math.PI / 2]]) { const c = new THREE.Mesh(new THREE.CircleGeometry(0.85, 20), dark); c.position.set(dx, H + 9.9, zd + dz); c.rotation.y = ry; K.g.add(c); }
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), copper); cap.scale.y = 0.8; cap.position.set(0, H + 11.6, zd); K.g.add(cap); K.col(0.08, 3.2, 0, H + 13, zd, dark);
  K.solid(0, zd, 5.6, 5.6, H, H + 11);
}

/* ------------------------------------------------------------------ the villages of the calanques: Montredon, the Madrague, Les Goudes, Callelongue (4 December 2026)
   Panoramax has no panorama there (5 phone pictures in cal0, none in cal1, on panoramax.ign.fr, the OpenStreetMap instance and the federated
   catalogue), so no wall is photographed. Street View (looked at, nothing copied) shows small houses of one or two floors in render: white,
   cream, apricot, salmon and rose, a few in yellow ochre; the cabanons of Callelongue also in brick red and bare grey block; at the Madrague
   and Montredon older town houses in grey-beige and white. The pack's walls carry the city's pale palette (CITY_PALETTE, 07-city.js):
   here each building's wall colour is swapped for one of the village's, keeping the shading the builder gave (tone, plinth, cornice).
   The building of a wall triangle is found by the edge of its outline its centroid lies on; only the library's wall meshes
   (`city.mat.upper|street|blind`) are touched: the stone of forts and the photographed walls are left alone. */
const COLIN_VILLAGE = {
  goudes: [[0xeeeae2, 3], [0xecdfc4, 3], [0xf0cfae, 2], [0xeab39a, 2], [0xe2a596, 1], [0xe8cf94, 1], [0xcfc8bc, 1], [0xc97a68, 0.4]],
  callelongue: [[0xeeeae2, 2], [0xecdfc4, 1.5], [0xeab39a, 1.5], [0xc46a5e, 1.5], [0xe2a596, 1], [0xcfc8bc, 1.5], [0xc9d2d6, 0.6], [0xe8cf94, 0.8]],
  montredon: [[0xebe8e2, 3], [0xd8d1c4, 3], [0xe8dcc2, 2], [0xecc9a6, 1.5], [0xe3ae96, 1], [0xe4cd98, 1]],
  fixed: { 'goudes:916': 0xe9dfc6, 'goudes:917': 0xe9dfc6 },                       // the sémaphore: cream render in the photographs
};
function colinVillage(G, S, Bs, kind) {
  const pick = (pal, h) => { let tot = 0; for (const [, w] of pal) tot += w; let t = h * tot; for (const [c, w] of pal) { if ((t -= w) <= 0) return c; } return pal[0][0]; };
  const old = new THREE.Color(), neu = new THREE.Color(), CS = 2, hash = new Map(), key = (i, j) => i * 65536 + j, t0 = performance.now();
  const want = Bs.map((b, bi) => {                                                 // each building's colour: Callelongue (east of 162 units, south of 50, in cal1) has its own mix
    const R = b.rings[0]; let cx = 0, cz = 0; for (const p of R) { cx += p[0]; cz += p[1]; } cx /= R.length; cz /= R.length;
    const cal = kind === 'goudes' && cx > 162 && cz > 50, h = (Math.imul(bi + 1, 2654435761) >>> 0) / 4294967296;
    return [cal, COLIN_VILLAGE.fixed[kind + ':' + bi] || pick(cal ? COLIN_VILLAGE.callelongue : COLIN_VILLAGE[kind], h), CITY_PALETTE[(bi * 7 + (bi >> 3)) % CITY_PALETTE.length]];
  });
  Bs.forEach((b, bi) => { for (const R of b.rings) for (let i = 0; i < R.length; i++) { const a = R[i], c = R[(i + 1) % R.length];
    for (let x = Math.floor(Math.min(a[0], c[0]) / CS); x <= Math.floor(Math.max(a[0], c[0]) / CS); x++) for (let z = Math.floor(Math.min(a[1], c[1]) / CS); z <= Math.floor(Math.max(a[1], c[1]) / CS); z++) {
      const k = key(x + 30000, z + 30000); let l = hash.get(k); if (!l) hash.set(k, l = []); l.push(bi, a[0], a[1], c[0], c[1]); } } });
  const RGB = new Float32Array(Bs.length * 4); want.forEach((w, bi) => { old.setHex(w[2]); neu.setHex(w[1]); const o = Math.max(1e-4, old.r + old.g + old.b); RGB[bi * 4] = neu.r / o; RGB[bi * 4 + 1] = neu.g / o; RGB[bi * 4 + 2] = neu.b / o; });
  const E2 = 0.02 * 0.02, d2 = (x, z, l, k) => { const ax = l[k + 1], az = l[k + 2], ex = l[k + 3] - ax, ez = l[k + 4] - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1), dx = x - ax - ex * t, dz = z - az - ez * t; return dx * dx + dz * dz; };
  let lastL = null, lastK = 0;                                                     // the two triangles of a quad lie on the same edge: it is tried first
  const find = (x, z) => { if (lastL && d2(x, z, lastL, lastK) < E2) return lastL[lastK];
    const l = hash.get(key(Math.floor(x / CS) + 30000, Math.floor(z / CS) + 30000)); if (!l) return -1; let bk = -1, bd = E2;
    for (let k = 0; k < l.length; k += 5) { const d = d2(x, z, l, k); if (d < bd) { bd = d; bk = k; } }
    if (bk < 0) return -1; lastL = l; lastK = bk; return l[bk]; };
  const mats = new Set([city.mat.upper, city.mat.street, city.mat.blind]); let n = 0, miss = 0;
  const paint = (A, v, bi) => { const s = A[v * 3] + A[v * 3 + 1] + A[v * 3 + 2]; A[v * 3] = RGB[bi * 4] * s; A[v * 3 + 1] = RGB[bi * 4 + 1] * s; A[v * 3 + 2] = RGB[bi * 4 + 2] * s; };
  for (const m of G.children) { if (!m.isMesh || !mats.has(m.material)) continue;
    const P = m.geometry.attributes.position.array, C = m.geometry.attributes.color, A = C.array, I = m.geometry.index ? m.geometry.index.array : null, nt = (I ? I.length : P.length / 3) / 3;
    for (let t = 0; t < nt; t++) { const v0 = I ? I[t * 3] : t * 3, v1 = I ? I[t * 3 + 1] : t * 3 + 1, v2 = I ? I[t * 3 + 2] : t * 3 + 2;
      const bi = find((P[v0 * 3] + P[v1 * 3] + P[v2 * 3]) / 3, (P[v0 * 3 + 2] + P[v1 * 3 + 2] + P[v2 * 3 + 2]) / 3); if (bi < 0) { miss++; continue; }
      paint(A, v0, bi); paint(A, v1, bi); paint(A, v2, bi); n++; }
    C.needsUpdate = true; }
  (city.villages ||= {})[kind] = { tris: n, miss, callelongue: want.filter((w) => w[0]).length, ms: +(performance.now() - t0).toFixed(1) };
}
/* The sémaphore de Callelongue (building 916 of global-cal1, the round lookout, 8 m in the LiDAR) and its grey lattice mast with the aerials,
   which the surface model does not hold, after visitors' photographs on Google Maps (looked at, nothing copied). The mast collides (one OBB). */
function colinSemaphore(G, S, b, segs) {
  const F = colinBox(b.rings[0], S, 0), K = colinKit(G, S, F, b.eave, segs), grey = new THREE.MeshStandardMaterial({ color: 0x8e9296, roughness: 0.55, metalness: 0.6 }), H = 13, w0 = 0.9, w1 = 0.35;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, H, 5), grey), d = (w0 - w1) / 2;
    leg.position.set(sx * (w0 + w1) / 4, H / 2, sz * (w0 + w1) / 4); leg.rotation.set(Math.atan(sz * d / H), 0, -Math.atan(sx * d / H)); leg.castShadow = true; K.g.add(leg); }
  for (let y = 0.8; y < H; y += 1.1) { const w = w0 + (w1 - w0) * y / H; K.box(w, 0.04, 0.04, 0, y, w / 2, grey); K.box(w, 0.04, 0.04, 0, y, -w / 2, grey); K.box(0.04, 0.04, w, w / 2, y, 0, grey); K.box(0.04, 0.04, w, -w / 2, y, 0, grey); }
  for (const [y, a] of [[H - 2.2, 0], [H - 1.2, 2.1], [H - 3.4, 4.2]]) { const p = K.box(0.28, 1.3, 0.12, Math.cos(a) * 0.45, y, Math.sin(a) * 0.45, grey); p.rotation.y = -a; }
  K.col(0.03, 2.2, 0, H, 0, grey);
  const geos = new Set(K.g.children.map((o) => o.geometry)); compactGroup(K.g);   // one mesh, not 56 (two draw calls with the shadow)
  for (const o of K.g.children) { geos.delete(o.geometry); o.matrixAutoUpdate = false; o.updateMatrix(); } for (const q of geos) q.dispose();
  K.solid(0, 0, 0.6, 0.6, 0, H + 2);
}
