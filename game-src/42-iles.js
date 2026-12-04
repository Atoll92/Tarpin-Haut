/* ------------------------------------------------------------------ the islands off Marseille, as far scenery of « Marseille global »
   From the Vieux-Port, the Pharo, the Corniche and every height of the city one sees the Frioul (Ratonneau, Pomègues, Tiboulen, the port
   between them behind the Digue de Berry) and the château d'If on its rock, 4 to 8 km out; the far relief of the districts stops 4 km from
   their centres and the sea was empty there. Built from the IGN's open data by tools/pipeline/iles/mkiles.py (levels/global/iles*):
   the LiDAR HD surface model on a grid of 6 m (the Frioul) and of 2 m (If), the aerial photograph draped on it, sea cells sunk 4 m under the
   disc of the sea so that the coast is where the slope crosses it. The château d'If is built here, on the ground model: the square keep
   round its court, the three round towers (the great tower Saint-Jaume to the north-west, 44 m above the sea), parapets and merlons;
   sizes measured on the surface model at 50 cm, its look after pictures of Wikimedia Commons. Out of the level's walls: no collisions.
   Each district of the level hangs a copy (shared geometry) under its own far relief, which a neighbour hides (districtGhost): only the
   active district's copy shows. Where a district's far relief reaches the islands (Catalans, Corniche…), its cells there are sunk under the sea.
   The calanques' islands (3 December 2026): Tiboulen de Maïre, Maïre, Jarre and Jarron, Plane, Riou and the Congloué rocks, five more
   grids of 2 to 4 m with the June 2023 photograph, their land cut to the BD TOPO's coast. The far relief of a district that reaches them
   is lowered under the sea where they stand once their grids have come (ilesSinkFar). An island that a district of the level carries in
   its own pack (ILES_OWN) is hidden while that district is built (ilesOwnUpdate, from districtFar). */
const ILES_SEA = [-8300, 400, -3900, 5050];                  // frame metres (x east, z south): all sea but the islands; the far relief is sunk there
const ILES_TOWER_TOP = [44.2, 37.0, 35.4];                  // the tops of the towers of If (north-west, north-east, south-east), metres above the sea, from the surface model
const ILES_GRIDS = ['frioul', 'if', 'tiboulen', 'maire', 'jarre', 'plane', 'riou'];
const ILES_OWN = { tiboulen: 'global-cal1', maire: 'global-cal1', jarre: 'global-ile1' };     // island -> the district whose own pack draws it (Les Goudes · Callelongue · Maïre, the next one)
const iles = { load: null, grids: null, castle: null, S: 0 };
function ilesOf(D) { const H = D && D.head; return !!H && (H.id === 'global' || (H.district && H.district.of === 'global')); }
function ilesOff(Hd) { const o = Hd.district ? Hd.district.off : [0, 0]; return [o[0], -o[1]]; }      // the district's origin in the frame: east, south (metres)
/* the far relief of a district of the level, before its sea is reckoned (farTower calls it): the cells over the islands' sea go under */
function ilesSink(D) {
  if (!ilesOf(D) || !D.ctx || !D.head.ctx) return; const C = D.head.ctx, m = C.n, [ox, oz] = ilesOff(D.head);
  for (let r = 0; r < m; r++) { const z = oz - C.half + (r + 0.5) * C.cs; if (z < ILES_SEA[1] || z > ILES_SEA[3]) continue;
    for (let c = 0; c < m; c++) { const x = ox - C.half + (c + 0.5) * C.cs; if (x > ILES_SEA[0] && x < ILES_SEA[2]) D.ctx[r * m + c] = 0; } }
}
function ilesFetch() {
  if (!iles.load) iles.load = (async () => {
    const pic = async (u, raw) => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return createImageBitmap(await r.blob(), raw ? { colorSpaceConversion: 'none', premultiplyAlpha: 'none' } : {}); };
    const meta = await (await fetch('levels/global/iles.json')).json(), out = {}; let turn = Promise.resolve();
    // every island is asked for at once (one after the other, the last came seven round trips late); each height picture is then read in a task of its own, in turn
    await Promise.all(ILES_GRIDS.map(async (k) => { if (!meta[k] || (LITE && k !== 'frioul' && k !== 'if')) return;      /* a light build: the Frioul and If only */ const [h, p] = await Promise.all([pic(`levels/global/iles-h-${k}.png`, true), pic(`levels/global/iles-${k}.webp`)]);
      await (turn = turn.then(() => new Promise((r) => setTimeout(r, 0))));
      const c = newCanvas(h.width, h.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(h, 0, 0); out[k] = { ...meta[k], px: g.getImageData(0, 0, h.width, h.height).data, photo: p }; h.close?.(); }));
    return { grids: out, castle: meta.castle };
  })().catch((e) => { console.warn('îles :', e.message); return null; });
  return iles.load;
}
/* one grid as a mesh, in frame metres / S, heights above the sea: cells with land at a corner only */
function ilesMesh(Gd, S) {
  const { nx, nz, cs, h0, q, box, px } = Gd, H = new Float32Array(nx * nz); for (let i = 0; i < nx * nz; i++) H[i] = h0 + q * px[i * 4];
  const land = (i) => H[i] > h0 + 0.01, vid = new Int32Array(nx * nz).fill(-1), pos = [], uv = [], idx = [];
  const v = (c, r) => { const i = r * nx + c; if (vid[i] < 0) { vid[i] = pos.length / 3; const x = box[0] + (c + 0.5) * cs, z = box[1] + (r + 0.5) * cs; let ux = x, uz = z; if (!land(i)) { let best = -1e9; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc, j = rr * nx + cc; if (rr >= 0 && rr < nz && cc >= 0 && cc < nx && H[j] > best && land(j)) { best = H[j]; ux = box[0] + (cc + 0.5) * cs; uz = box[1] + (rr + 0.5) * cs; } } }      // under the water line a cliff takes the colour of the rock above it, not of the sea at its foot
      pos.push(x / S, H[i] / S, z / S); uv.push((ux - box[0]) / (box[2] - box[0]), (uz - box[1]) / (box[3] - box[1])); } return vid[i]; };
  for (let r = 0; r < nz - 1; r++) for (let c = 0; c < nx - 1; c++) { const a = r * nx + c; if (!(land(a) || land(a + 1) || land(a + nx) || land(a + nx + 1))) continue;
    const A = v(c, r), B = v(c + 1, r), Cc = v(c, r + 1), Dd = v(c + 1, r + 1); idx.push(A, Cc, B, B, Cc, Dd); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
  const t = new THREE.Texture(Gd.photo); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.needsUpdate = true;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, color: 0xd6d0c6, roughness: 1, metalness: 0 })); m.receiveShadow = false; m.castShadow = false;
  m.userData.box = box;      // metres of the frame: at() clamps to it, so a point outside reads the nearest edge cell (43-vie.js tests the box first)
  m.userData.at = (x, z) => { const c = clamp(Math.round((x - box[0]) / cs - 0.5), 0, nx - 1), r = clamp(Math.round((z - box[1]) / cs - 0.5), 0, nz - 1); return H[r * nx + c]; };
  return m;
}
/* the château d'If, in metres: keep and towers from the ground model up to the heights of the surface model */
function ilesCastle(K, at, S) {
  const g = new THREE.Group(), [x0, z0, x1, z1] = K.keep, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  let gnd = 1e9; for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) gnd = Math.min(gnd, at(cx + dx * W * 0.4, cz + dz * D * 0.4)); gnd = Math.max(2, gnd - 1.5);
  const [cv, x] = colinAshlar(512, 512, 12, '#dccfb3', 0.5, 1.1); x.fillStyle = 'rgba(95,80,55,0.10)'; for (let i = 0; i < 70; i++) x.fillRect(Math.random() * 512, Math.random() * 512, 20 + Math.random() * 60, 3 + Math.random() * 10);
  const tex = toTex(cv, true), stone = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), cap = new THREE.MeshStandardMaterial({ color: 0xd2c6ab, roughness: 0.95 }), dark = new THREE.MeshStandardMaterial({ color: 0x2e2a25, roughness: 1 });
  const box = (w, h, d, px, py, pz, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(px, py + h / 2, pz); g.add(o); return o; };
  const top = 35.6, wt = 8.4, h = top - gnd;                                                               // the keep: four ranges round a court of some 12 by 13 m
  box(W, h, wt, 0, gnd, -D / 2 + wt / 2, stone); box(W, h, wt, 0, gnd, D / 2 - wt / 2, stone); box(wt, h, D - 2 * wt, -W / 2 + wt / 2, gnd, 0, stone); box(wt, h, D - 2 * wt, W / 2 - wt / 2, gnd, 0, stone);
  box(W - 2 * wt + 0.2, 0.4, D - 2 * wt + 0.2, 0, gnd + 2, 0, dark);
  for (const [len, ax, px, pz] of [[W, 1, 0, -D / 2], [W, 1, 0, D / 2], [D, 0, -W / 2, 0], [D, 0, W / 2, 0]]) {          // parapet and merlons, the string course under them, the windows of the two floors
    box(ax ? len + 0.6 : 0.8, 0.5, ax ? 0.8 : len + 0.6, px, top - 0.5, pz, cap);
    const n = Math.round(len / 2.2); for (let i = 0; i < n; i++) { const t = -len / 2 + (i + 0.5) * len / n; if (i % 2) continue; box(ax ? 1.1 : 0.6, 1.1, ax ? 0.6 : 1.1, ax ? t : px, top, ax ? pz : t, cap); }
    for (const fy of [top - 7, top - 13]) for (const t of [-len * 0.28, 0, len * 0.28]) box(ax ? 1.1 : 0.12, 1.7, ax ? 0.12 : 1.1, ax ? t : px + Math.sign(px) * 0.05, fy, ax ? pz + Math.sign(pz) * 0.05 : t, dark); }
  K.towers.forEach(([tx, tz, r], k) => { const tt = ILES_TOWER_TOP[k], lx = tx - cx, lz = tz - cz;      // the towers: a slight batter, a corbelled parapet and its merlons
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.07, tt - gnd, 28), stone); body.position.set(lx, (tt + gnd) / 2, lz); g.add(body);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.45, r + 0.2, 0.7, 28), cap); ring.position.set(lx, tt - 0.6, lz); g.add(ring);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.4, r - 0.4, 0.3, 28), cap); roof.position.set(lx, tt - 0.1, lz); g.add(roof);
    const nm = Math.round(2 * Math.PI * r / 2.3); for (let i = 0; i < nm; i += 2) { const a = i / nm * Math.PI * 2, o = box(1.1, 1.1, 0.6, lx + Math.cos(a) * (r + 0.1), tt - 0.25, lz + Math.sin(a) * (r + 0.1), cap); o.rotation.y = -a + Math.PI / 2; }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4, o = box(0.25, 1.6, 0.9, lx + Math.cos(a) * r * 1.02, tt - 9 - (i % 2) * 6, lz + Math.sin(a) * r * 1.02, dark); o.rotation.y = -a; } });
  compactGroup(g); g.scale.setScalar(1 / S); g.position.set(cx / S, 0, cz / S); return g;
}
/* the islands under the far relief of district D, once its far relief is built (07-city.js) */
function ilesAttach(D, far, S) {
  if (!ilesOf(D)) return; const Hd = D.head;
  ilesFetch().then((I) => {
    if (!I || !far.parent) return;
    if (!iles.grids || iles.S !== S) { iles.S = S; iles.grids = new THREE.Group();
      for (const k of ILES_GRIDS) if (I.grids[k]) { const m = ilesMesh(I.grids[k], S); m.name = 'ile-' + k; m.userData.ile = k; iles.grids.add(m); }
      const mi = iles.grids.getObjectByName('ile-if'); if (mi) iles.grids.add(ilesCastle(I.castle, mi.userData.at, S)); }
    const [ox, oz] = ilesOff(Hd), g = iles.grids.clone(); g.position.set(-ox / S, -Hd.alt0 / S - far.position.y, -oz / S); g.name = 'iles'; g.traverse((o) => { o.userData.shared = true; }); far.add(g);
    ilesSinkFar(far, Hd, S); ilesOwnUpdate();
  });
}
/* the far relief of a district goes under the sea where the calanques' islands stand (the Frioul's is sunk by its box, ilesSink). The relief
   is a regular grid (row r along z, column c along x): only the cells round each island are visited and only the normals of the vertices
   whose triangles changed are summed again, as computeVertexNormals would (area-weighted). Was 40 ms a call over the whole grid; now ~1 ms. */
function ilesSinkFar(far, Hd, S) {
  const t0 = performance.now(), geo = far.geometry, pos = geo.attributes.position, a = pos.array, [ox, oz] = ilesOff(Hd), low = (FAR_SEA_DOWN - Hd.alt0) / S;
  const m = Math.round(Math.sqrt(a.length / 3)); if (m < 2 || m * m * 3 !== a.length) return;
  const gx = a[0], gz = a[2], cc = a[3] - a[0]; if (!(cc > 0)) return;
  let r0 = m, r1 = -1, c0 = m, c1 = -1;
  for (const mi of iles.grids.children) { const k = mi.userData.ile, at = mi.userData.at; if (!at || k === 'frioul' || k === 'if') continue; if (!mi.geometry.boundingBox) mi.geometry.computeBoundingBox(); const G = mi.geometry.boundingBox;
    const ca = Math.max(0, Math.floor((G.min.x - 30 / S - ox / S - gx) / cc)), cb = Math.min(m - 1, Math.ceil((G.max.x + 30 / S - ox / S - gx) / cc));
    const ra = Math.max(0, Math.floor((G.min.z - 30 / S - oz / S - gz) / cc)), rb = Math.min(m - 1, Math.ceil((G.max.z + 30 / S - oz / S - gz) / cc));
    for (let r = ra; r <= rb; r++) for (let c = ca; c <= cb; c++) { const i = (r * m + c) * 3; if (a[i + 1] <= low) continue; const x = a[i] * S + ox, z = a[i + 2] * S + oz;
      if (Math.max(at(x, z), at(x + 12, z), at(x - 12, z), at(x, z + 12), at(x, z - 12)) > -3.9) { a[i + 1] = low; if (r < r0) r0 = r; if (r > r1) r1 = r; if (c < c0) c0 = c; if (c > c1) c1 = c; } } }
  if (r1 >= 0) { pos.needsUpdate = true;
    const nrm = geo.attributes.normal, N = nrm.array, R0 = Math.max(0, r0 - 1), R1 = Math.min(m - 1, r1 + 1), C0 = Math.max(0, c0 - 1), C1 = Math.min(m - 1, c1 + 1);
    for (let r = R0; r <= R1; r++) N.fill(0, (r * m + C0) * 3, (r * m + C1 + 1) * 3);
    const tri = (p, q, w) => { const ax = a[p * 3], ay = a[p * 3 + 1], az = a[p * 3 + 2], ux = a[q * 3] - ax, uy = a[q * 3 + 1] - ay, uz = a[q * 3 + 2] - az, vx = a[w * 3] - ax, vy = a[w * 3 + 1] - ay, vz = a[w * 3 + 2] - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;       // (q - p) x (w - p), the same as three.js's cb x ab
      for (const v of [p, q, w]) { const r = (v / m) | 0, c = v - r * m; if (r < R0 || r > R1 || c < C0 || c > C1) continue; N[v * 3] += nx; N[v * 3 + 1] += ny; N[v * 3 + 2] += nz; } };
    for (let r = Math.max(0, R0 - 1); r <= Math.min(m - 2, R1); r++) for (let c = Math.max(0, C0 - 1); c <= Math.min(m - 2, C1); c++) { const q = r * m + c; tri(q, q + m, q + 1); tri(q + 1, q + m, q + m + 1); }
    for (let r = R0; r <= R1; r++) for (let c = C0; c <= C1; c++) { const i = (r * m + c) * 3, l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    nrm.needsUpdate = true; }
  (iles.ms || (iles.ms = [])).push(+(performance.now() - t0).toFixed(2));
}
/* an island drawn by a district of its own: hidden in every copy while that district is the city or a built neighbour */
function ilesOwnUpdate() {
  if (!iles.grids) return; const L = dist.list, built = new Set(L ? L.filter((d, i) => i === dist.cur || d.state).map((d) => d.id) : [world.cityId]);
  const hide = (o) => { const k = o.userData.ile; if (k && ILES_OWN[k]) o.visible = !built.has(ILES_OWN[k]); };
  scene.traverse((o) => { if (o.name === 'iles') o.children.forEach(hide); });
}
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { iles, ilesSinkFar }); });
