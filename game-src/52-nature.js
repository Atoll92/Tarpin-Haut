/* ------------------------------------------------------------------ nature: the calanques (3 December 2026, step 1: global-cal1)
   What a district of wild ground needs and a district of streets does not, for the districts listed in NATURE.ids:
   - cliffs: a quad of the 1.5 m ground grid steeper than 50° is a cliff; its two triangles are elements {t: 3} of the collision grid
     (natureCliffs, from buildCityGen; natureCollide, from cityCollide: sphere against triangle, pushed out along the face) and the ground
     under a cliff quad is its lowest corner (natureGround), so that the ground no longer lifts a craft flying into a wall to its top;
   - vegetation: garrigue cushions and Aleppo pines from the pipeline's levels/<id>/nature.bin (tools/pipeline/cal/nature.py: LiDAR
     classes, canopy height and the June 2023 photograph), drawn as InstancedMeshes made by tiles of 64 m only round the camera
     (NATURE.reach by quality, less under LITE) and dropped behind it;
   - trails: OpenStreetMap paths, tracks and steps (levels/<id>/sentiers.json, no names, no waymarks) draped on the ground as pale ribbons;
   - the core of the Parc national (levels/global/parc-coeur.json, BD TOPO): a one-line banner when the craft enters it (real drones are
     forbidden there under 1 000 m), the scooter keeps to the roads inside it, no cannon and no delivery points there.
   Top-level names start with nature / NATURE (one shared scope). */
const NATURE = { ids: new Set(['global-cal1', 'global-cal2', 'global-ile1']), rock: new Set(['global-cal0', 'global-cal1', 'global-cal2', 'global-ile1']), ground: [0.36, 0.355, 0.34],      // rock: the districts whose ground and far relief are darkened (limestone in June light)
  tan: Math.tan(50 * Math.PI / 180), TILE: 64, reach: { ultra: 260, high: 200, medium: 140, low: 90 }, liteReach: 90, perFrame: 3,
  BANNER: 'Cœur du Parc national des Calanques : vol possible ici dans le jeu seulement — en vrai, les drones y sont interdits sous 1 000 m.' };
const nature = { parc: null, parcBox: null, parcLoad: null, inCore: false, shown: -1e9, t: 0, frameT: 0, lastX: 1e9, lastZ: 1e9, sets: [], geo: null, mats: null, msgT: -1e9 };
function natureOn(Hd) { return !!Hd && NATURE.ids.has(Hd.id); }

/* ---- cliffs */
function natureCliffs(Hd, gnd, n, cg, hg, CELL, items) { const g = natureCliffsGen(Hd, gnd, n, cg, hg, CELL, items); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/* in slices for buildCityGen (yield* there): the whole grid in one go was the longest segment left in a calanque's build (36 ms for cal1) */
function* natureCliffsGen(Hd, gnd, n, cg, hg, CELL, items) {
  if (!natureOn(Hd)) return null;
  const lim = cg * NATURE.tan, mask = new Uint8Array(n * n), X = (c) => -hg + (c + 0.5) * cg, cells = new Map(); let nq = 0;
  for (let r = 0; r < n - 1; r++) { if ((r & 127) === 127) yield; for (let c = 0; c < n - 1; c++) {
    const i = r * n + c, a = gnd[i], b = gnd[i + 1], d = gnd[i + n], e = gnd[i + n + 1], lo = Math.min(a, b, d, e), hi = Math.max(a, b, d, e);
    if (hi - lo <= lim) continue; mask[i] = 1; nq++;
    const k = Math.floor((X(c) + hg) / CELL) + Math.floor((X(r) + hg) / CELL) * 65536; let q = cells.get(k);
    if (!q) cells.set(k, q = { t: 3, c0: c, c1: c, r0: r, r1: r, y0: lo, y1: hi });
    else { if (c < q.c0) q.c0 = c; if (c > q.c1) q.c1 = c; if (r < q.r0) q.r0 = r; if (r > q.r1) q.r1 = r; if (lo < q.y0) q.y0 = lo; if (hi > q.y1) q.y1 = hi; } } }
  yield;
  for (const q of cells.values()) { q.x0 = X(q.c0); q.x1 = X(q.c1 + 1); q.z0 = X(q.r0); q.z1 = X(q.r1 + 1); items.push(q); }
  nature.lastCliffs = { quads: nq, items: cells.size };
  return mask;
}
/* the ground: bilinear as the city's, but the lowest corner on a cliff quad */
function natureGround(gnd, n, cg, hg, mask) {
  return (x, z) => {
    const fc = clamp((x + hg) / cg - 0.5, 0, n - 1.001), fr = clamp((z + hg) / cg - 0.5, 0, n - 1.001), c = fc | 0, r = fr | 0, a = fc - c, b = fr - r, i = r * n + c;
    if (mask[i]) return Math.min(gnd[i], gnd[i + 1], gnd[i + n], gnd[i + n + 1]);
    return (gnd[i] * (1 - a) + gnd[i + 1] * a) * (1 - b) + (gnd[i + n] * (1 - a) + gnd[i + n + 1] * a) * b;
  };
}
const _nq = new V3(), _nN = new V3(), _nA = new V3(), _nB = new V3(), _nC = new V3(), _nab = new V3(), _nac = new V3(), _nap = new V3();
/* closest point of triangle abc to p (Ericson, Real-Time Collision Detection 5.1.5) into out; returns true when it is inside the face */
function natureClosest(p, a, b, c, out) {
  _nab.subVectors(b, a); _nac.subVectors(c, a); _nap.subVectors(p, a);
  const d1 = _nab.dot(_nap), d2 = _nac.dot(_nap); if (d1 <= 0 && d2 <= 0) { out.copy(a); return false; }
  const bp = _nq.subVectors(p, b), d3 = _nab.dot(bp), d4 = _nac.dot(bp); if (d3 >= 0 && d4 <= d3) { out.copy(b); return false; }
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { out.copy(a).addScaledVector(_nab, d1 / (d1 - d3)); return false; }
  const cp = _nq.subVectors(p, c), d5 = _nab.dot(cp), d6 = _nac.dot(cp); if (d6 >= 0 && d5 <= d6) { out.copy(c); return false; }
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { out.copy(a).addScaledVector(_nac, d2 / (d2 - d6)); return false; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); out.copy(b).addScaledVector(_nq.subVectors(c, b), w); return false; }
  const den = 1 / (va + vb + vc); out.copy(a).addScaledVector(_nab, vb * den).addScaledVector(_nac, vc * den); return true;
}
const _nOut = new V3(), _nD = new V3(), _nDv = new V3();
function natureTri(p, r, a, b, c, onHit, under) {
  _nN.subVectors(b, a).cross(_nD.subVectors(c, a)).normalize(); if (_nN.y < 0) _nN.negate();              // the face's normal, out of the rock (up the slope)
  const s = _nD.subVectors(p, a).dot(_nN); if (s >= r || s < -2) return;
  const inside = natureClosest(p, a, b, c, _nOut); _nD.subVectors(p, _nOut); const d2 = _nD.lengthSq();
  if (s >= 0) { if (d2 >= r * r) return; const d = Math.sqrt(d2); if (d > 1e-6) _nD.multiplyScalar(1 / d); else _nD.copy(_nN); p.addScaledVector(_nD, r - d); onHit(_nD); }
  else if (inside || (under && d2 < r * r && s > -r * 2.5)) { p.addScaledVector(_nN, r - s); onHit(_nN); }   // behind the face, or past a shared ridge at speed with the centre under the rock's surface: out of the rock (not when skimming over a crest)
}
function natureCollide(C, it, p, r, onHit) {
  if (p.y - r > it.y1 || p.y + r < it.y0) return;
  const n = C.n, cg = C.cg, hg = C.hg, g = C.gnd, m = C.cliff, X = (c) => -hg + (c + 0.5) * cg;
  const ca = Math.max(it.c0, Math.floor((p.x - r + hg) / cg - 0.5)), cb = Math.min(it.c1, Math.floor((p.x + r + hg) / cg - 0.5));
  const ra = Math.max(it.r0, Math.floor((p.z - r + hg) / cg - 0.5)), rb = Math.min(it.r1, Math.floor((p.z + r + hg) / cg - 0.5));
  for (let rr = ra; rr <= rb; rr++) for (let c = ca; c <= cb; c++) { const i = rr * n + c; if (!m[i]) continue;
    _nA.set(X(c), g[i], X(rr)); _nB.set(X(c + 1), g[i + 1], X(rr)); _nC.set(X(c), g[i + n], X(rr + 1)); const D = _nDv.set(X(c + 1), g[i + n + 1], X(rr + 1));
    const u = clamp((p.x - _nA.x) / cg, 0, 1), v = clamp((p.z - _nA.z) / cg, 0, 1), under = p.y < (g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + n] * (1 - u) + g[i + n + 1] * u) * v;   // the centre in the rock (a height field: under its surface)
    natureTri(p, r, _nA, D, _nB, onHit, under); natureTri(p, r, _nA, _nC, D, onHit, under); }
}

/* ---- the park's core */
function natureParc() {
  if (!nature.parcLoad) nature.parcLoad = fetch('levels/global/parc-coeur.json').then((r) => r.ok ? r.json() : null).then((j) => {
    const R = j && j.rings;
    if (R && R.length) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const ring of R) {
        let rx0 = 1e9, rx1 = -1e9, rz0 = 1e9, rz1 = -1e9;
        for (const pt of ring.p) {
          if (pt[0] < rx0) rx0 = pt[0]; if (pt[0] > rx1) rx1 = pt[0];
          if (pt[1] < rz0) rz0 = pt[1]; if (pt[1] > rz1) rz1 = pt[1];
        }
        ring.box = [rx0, rx1, rz0, rz1];
        if (rx0 < x0) x0 = rx0; if (rx1 > x1) x1 = rx1; if (rz0 < z0) z0 = rz0; if (rz1 > z1) z1 = rz1;
      }
      nature.parcBox = [x0, x1, z0, z1];
    }
    nature.parc = R;
    return nature.parc;
  }).catch(() => null);
  return nature.parcLoad;
}
/* x, z in metres of the frame of Marseille global (x east, z south of the first district's centre): inside the core (holes are not) */
function natureCore(xm, zm) {
  const R = nature.parc, B = nature.parcBox; if (!R || !B) return false;
  if (xm < B[0] || xm > B[1] || zm < B[2] || zm > B[3]) return false;
  let inn = false;
  for (const ring of R) {
    const rb = ring.box; if (rb && (xm < rb[0] || xm > rb[1] || zm < rb[2] || zm > rb[3])) continue;
    const P = ring.p; let o = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > zm) !== (b[1] > zm) && xm < (b[0] - a[0]) * (zm - a[1]) / (b[1] - a[1]) + a[0]) o = !o; }
    if (o) inn = !inn;
  }
  return inn;
}
function natureGlobal() { return world.city && /^global/.test(world.cityId || '') && city.col; }
function natureCoreWorld(x, z) { return natureGlobal() && natureCore(x * city.col.S, z * city.col.S); }        // world units (the first district's axes)
function natureCoreLocal(x, z) { return natureGlobal() && natureCore((x + city.off.x) * city.col.S, (z + city.off.z) * city.col.S); }      // the active city's own axes
function natureNearRoad(x, z, R) {                                     // the active city's axes: a road of the pack within R
  const X = streetView.ix; if (!X) return true; const c0 = Math.floor((x + X.half) / X.cs), r0 = Math.floor((z + X.half) / X.cs);
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const c = c0 + dc, r = r0 + dr; if (c < 0 || r < 0 || c >= X.nc || r >= X.nc) continue; const list = X.roadCell.get(r * X.nc + c); if (!list) continue;
    for (const id of list) { const ax = X.segs[id * 5], az = X.segs[id * 5 + 1], ex = X.segs[id * 5 + 2] - ax, ez = X.segs[id * 5 + 3] - az, L2 = ex * ex + ez * ez || 1e-9, t = clamp(((x - ax) * ex + (z - az) * ez) / L2, 0, 1);
      if (Math.hypot(x - ax - ex * t, z - az - ez * t) < R) return true; } }
  return false;
}
/* the scooter, after its step (02-drone.js): inside the core, only on a road */
function natureCarKeep(px, pz) {
  if (!nature.parc || !natureGlobal()) return; const d = drone, S = city.col.S;
  if (!natureCoreWorld(d.pos.x, d.pos.z) || natureNearRoad(d.pos.x - city.off.x, d.pos.z - city.off.z, 7 / S)) return;
  if (natureCoreWorld(px, pz) && !natureNearRoad(px - city.off.x, pz - city.off.z, 7 / S)) return;        // already off the road there (a respawn): let it ride back
  d.pos.x = px; d.pos.z = pz; d.vel.x *= -0.2; d.vel.z *= -0.2; natureSay('La trottinette reste sur les routes dans le cœur du Parc.');
}
function natureSay(t) { if (performance.now() - nature.msgT < 4000) return; nature.msgT = performance.now(); toast(t); }
function natureNoFire() { if (!natureCoreWorld(drone.pos.x, drone.pos.z)) return false; natureSay('Pas de canon dans le cœur du Parc national.'); return true; }
/* the banner: once on entering the core, again after a minute out of it */
function natureBanner(dt) {
  nature.t += dt; if (nature.t < 0.4) return; nature.t = 0;
  if (!natureGlobal()) { nature.inCore = false; return; }
  if (!nature.parc) { natureParc(); return; }
  const inn = game.state === 'play' && natureCoreWorld(drone.pos.x, drone.pos.z), el = $('nature-parc');
  if (inn && !nature.inCore && performance.now() - nature.shown > 60000) { nature.shown = performance.now(); if (el) { el.textContent = NATURE.BANNER; el.hidden = false; clearTimeout(nature.hideT); nature.hideT = setTimeout(() => { el.hidden = true; }, 9000); } }
  if (!inn && el && !el.hidden && performance.now() - nature.shown > 3000) el.hidden = true;
  nature.inCore = inn;
}

/* ---- vegetation and trails, built with the district (buildCityGen yields between the parts) */
function natureMats() {
  if (nature.mats) return nature.mats;
  const bush = new THREE.IcosahedronGeometry(1, 1), p = bush.attributes.position; let sd = 11; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 0.82 + rn() * 0.3; p.setXYZ(i, p.getX(i) * k, Math.max(-0.15, y) * k, p.getZ(i) * k); } bush.computeVertexNormals();       // a cushion: lumpy, its underside flat
  const crown = new THREE.IcosahedronGeometry(1, 1), q = crown.attributes.position;                                                                                     // an Aleppo pine's crown: flat, open, uneven
  for (let i = 0; i < q.count; i++) { const k = 0.7 + rn() * 0.5; q.setXYZ(i, q.getX(i) * k, q.getY(i) * (0.55 + rn() * 0.25), q.getZ(i) * k); } crown.computeVertexNormals();
  const trunk = new THREE.CylinderGeometry(0.5, 1, 1, 5); trunk.translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), pine = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }); ambSway(pine, 0.6);
  const bark = flat(0x5b4a3c, 0.95), trail = new THREE.MeshStandardMaterial({ color: 0xcdc1b2, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, transparent: true, opacity: 0.78, depthWrite: false });
  for (const o of [bush, crown, trunk, mat, pine, bark, trail]) o.userData.shared = true;          // shared by every district: cityGroupFree never frees them (a freed one would be sent and compiled again in flight)
  return (nature.mats = { bush, crown, trunk, mat, pine, bark, trail });
}
/* fetched with the pack (loadCityData), so that a city built in one go has them too */
async function natureFetch(which) {
  if (!NATURE.ids.has(which)) return null; const dir = `levels/${which}`; natureParc();
  const [bin, sent] = await Promise.all([fetch(`${dir}/nature.bin`).then((r) => r.ok ? r.arrayBuffer() : null).catch(() => null), fetch(`${dir}/sentiers.json`).then((r) => r.ok ? r.json() : null).catch(() => null)]);
  return { bin, sent };
}
function* natureBuildGen(D, Hd, G, groundAt, S, hg) {
  if (!natureOn(Hd)) return;
  const out = new THREE.Group(); out.name = 'nature'; G.add(out);
  const { bin, sent } = D.nature || {}, M = natureMats();
  // trails: one draped ribbon mesh (a few thousand triangles), 1.4 m wide on paths, 3 m on tracks
  if (sent && sent.w) { const P = [], I = []; let v = 0;
    for (const w of sent.w) { const half = (w[0] === 1 ? 1.5 : 0.7) / S; for (let k = 1; k + 3 < w.length; k += 2) {
      const ax = w[k] / S, az = w[k + 1] / S, bx = w[k + 2] / S, bz = w[k + 3] / S, L = Math.hypot(bx - ax, bz - az); if (L < 1e-4) continue; const nx = -(bz - az) / L * half, nz = (bx - ax) / L * half, steps = Math.max(1, Math.ceil(L * S / 3));
      for (let s = 0; s <= steps; s++) { const x = ax + (bx - ax) * s / steps, z = az + (bz - az) * s / steps; P.push(x + nx, groundAt(x + nx, z + nz) + 0.14 / S, z + nz, x - nx, groundAt(x - nx, z - nz) + 0.14 / S, z - nz); if (s) I.push(v - 2, v - 1, v, v - 1, v + 1, v); v += 2; } } }
    if (I.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, M.trail); m.name = 'sentiers'; m.renderOrder = 1; m.receiveShadow = true; out.add(m); }
    nature.lastTrails = { ways: sent.w.length, tris: I.length / 3 }; }
  yield;
  // vegetation: 8 bytes an item (x, z: int16 decimetres from the frame centre, x east, z south; h, w: decimetres; shade; kind 0 cushion, 1 pine), sorted into tiles
  if (bin) { const N = bin.byteLength >> 3, dv = new DataView(bin), T = NATURE.TILE / S, nt = Math.ceil(2 * hg / T), cnt = new Uint32Array(nt * nt), tile = new Uint32Array(N);
    for (let i = 0; i < N; i++) { const x = dv.getInt16(i * 8, true) / 10 / S, z = dv.getInt16(i * 8 + 2, true) / 10 / S; tile[i] = clamp(Math.floor((z + hg) / T), 0, nt - 1) * nt + clamp(Math.floor((x + hg) / T), 0, nt - 1); cnt[tile[i]]++; }
    const start = new Uint32Array(nt * nt + 1); for (let t = 0; t < nt * nt; t++) start[t + 1] = start[t] + cnt[t]; const fill = start.slice(0, nt * nt), order = new Uint32Array(N); for (let i = 0; i < N; i++) order[fill[tile[i]]++] = i;
    yield;
    const Y = new Float32Array(N); for (let i = 0; i < N; i++) { Y[i] = groundAt(dv.getInt16(i * 8, true) / 10 / S, dv.getInt16(i * 8 + 2, true) / 10 / S); if ((i & 16383) === 16383) yield; }      // the ground under each, while the city's ground is at hand
    const set = { dv, N, Y, nt, T, hg, S, start, order, live: new Map(), group: out, d: Hd.id };
    out.userData.nature = set; nature.sets.push(set); nature.lastVeg = { items: N, tiles: nt * nt };
  }
}
/* a district's group freed (districtDrop, disposeCity): its vegetation is forgotten */
function natureDrop(G) {
  nature.sets = nature.sets.filter((s) => { if (s.group.parent !== G && s.group !== G) return true;
    for (const g of s.live.values()) { s.group.remove(g); g.children.forEach((m) => m.dispose()); } s.live.clear(); return false; });   // the tiles' instance buffers freed here
}
/* one tile of vegetation as instanced meshes: cushions, pine crowns and trunks */
const _nm = new THREE.Matrix4(), _nqq = new THREE.Quaternion(), _nsc = new V3(), _npp = new V3(), _nc3 = new THREE.Color(), _ne = new THREE.Euler();
function natureTile(set, t) {
  const M = natureMats(), { dv, Y, S, start, order } = set, a = start[t], b = start[t + 1]; let nb = 0, np = 0;
  const lite = LITE ? 2 : 1;                                             // a light build draws one cushion in two
  for (let k = a; k < b; k++) { const i = order[k]; if (dv.getUint8(i * 8 + 7) === 1) np++; else if (!(lite > 1 && (i & 1))) nb++; }
  const g = new THREE.Group(), bush = nb ? new THREE.InstancedMesh(M.bush, M.mat, nb) : null, crown = np ? new THREE.InstancedMesh(M.crown, M.pine, np) : null, trunk = np ? new THREE.InstancedMesh(M.trunk, M.bark, np) : null; let ib = 0, ip = 0;
  for (let k = a; k < b; k++) { const i = order[k], x = dv.getInt16(i * 8, true) / 10 / S, z = dv.getInt16(i * 8 + 2, true) / 10 / S, h = dv.getUint8(i * 8 + 4) / 10 / S, w = dv.getUint8(i * 8 + 5) / 10 / S, sh = dv.getUint8(i * 8 + 6) / 255, kind = dv.getUint8(i * 8 + 7), y = Y[i];
    const rot = ((i * 2654435761) >>> 0) / 4294967296 * 6.283; _nqq.setFromEuler(_ne.set(0, rot, 0));
    if (kind === 1) { const ch = Math.max(h * 0.32, w * 0.55), cy = y + h - ch * 0.6;
      crown.setMatrixAt(ip, _nm.compose(_npp.set(x, cy, z), _nqq, _nsc.set(w, ch, w * (0.85 + (i % 7) * 0.04)))); _nc3.setRGB(0.26 + sh * 0.12, 0.33 + sh * 0.12, 0.22 + sh * 0.08); crown.setColorAt(ip, _nc3);
      const tr = Math.max(0.12 / S, w * 0.07); trunk.setMatrixAt(ip, _nm.compose(_npp.set(x, y, z), _nqq, _nsc.set(tr, Math.max(0.1 / S, cy - y), tr))); ip++; }
    else { if (lite > 1 && (i & 1)) continue; bush.setMatrixAt(ib, _nm.compose(_npp.set(x, y - 0.05 / S, z), _nqq, _nsc.set(w, h, w * (0.8 + (i % 5) * 0.1)))); _nc3.setRGB(0.07 + sh * 0.08, 0.09 + sh * 0.08, 0.06 + sh * 0.05); bush.setColorAt(ib, _nc3); /* dark grey-green (kermes oak, lentisk, rosemary), as dark as the photograph's own garrigue */ ib++; } }
  for (const m of [bush, crown, trunk]) if (m) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); m.receiveShadow = true; m.castShadow = m !== bush; m.matrixAutoUpdate = false; g.add(m); }
  g.matrixAutoUpdate = false; g.userData.shared = true; return g;
}
/* each frame (from updateTrafic's caller): the tiles of every built nature district within reach of the camera are made, the far ones freed */
const _nWantT = [], _nWantD = [];
function natureFrame(dt) {
  natureBanner(dt);
  if (!world.city || !nature.sets.length) return;
  const cam = camera.position;
  nature.frameT -= dt;
  const moved2 = (cam.x - nature.lastX) * (cam.x - nature.lastX) + (cam.z - nature.lastZ) * (cam.z - nature.lastZ);
  if (nature.frameT > 0 && moved2 < 4) return;                             // throttle tile scan (~8 Hz or when camera moves > 8 m in city)
  nature.frameT = 0.12; nature.lastX = cam.x; nature.lastZ = cam.z;
  const reach = (LITE ? NATURE.liteReach : NATURE.reach[fx.quality] || 200); let made = 0;
  for (const set of nature.sets) { if (!set.group.parent || !set.group.parent.parent) continue;        // a neighbour still being built, or set aside
    const S = set.S, R = reach / S, Rout = R * 1.35, gp = set.group.parent ? set.group.parent.position : _npp.set(0, 0, 0), lx = cam.x - gp.x, lz = cam.z - gp.z, T = set.T, nt = set.nt;
    for (const [t, g] of set.live) { const cx = -set.hg + ((t % nt) + 0.5) * T, cz = -set.hg + (((t / nt) | 0) + 0.5) * T; if (Math.hypot(cx - lx, cz - lz) > Rout + T * 0.71) { set.group.remove(g); g.children.forEach((m) => m.dispose()); set.live.delete(t); } }
    const c0 = Math.max(0, Math.floor((lx - R + set.hg) / T)), c1 = Math.min(nt - 1, Math.floor((lx + R + set.hg) / T)), r0 = Math.max(0, Math.floor((lz - R + set.hg) / T)), r1 = Math.min(nt - 1, Math.floor((lz + R + set.hg) / T));
    _nWantT.length = 0; _nWantD.length = 0;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const t = r * nt + c; if (set.live.has(t) || set.start[t] === set.start[t + 1]) continue;
      const d = Math.hypot(-set.hg + (c + 0.5) * T - lx, -set.hg + (r + 0.5) * T - lz);
      if (d < R + T * 0.71) { _nWantT.push(t); _nWantD.push(d); }
    }
    // pick the closest NATURE.perFrame tiles without sorting/allocating tuples
    let rem = _nWantT.length;
    while (made < NATURE.perFrame && rem > 0) {
      let bi = 0, bd = _nWantD[0];
      for (let k = 1; k < rem; k++) if (_nWantD[k] < bd) { bd = _nWantD[k]; bi = k; }
      const t = _nWantT[bi];
      rem--; _nWantT[bi] = _nWantT[rem]; _nWantD[bi] = _nWantD[rem];
      const g = natureTile(set, t); set.group.add(g); g.updateMatrixWorld(true); set.live.set(t, g); made++;
    }
    if (rem > 0) nature.frameT = 0;                                        // more tiles still pending: build next batch on next frame
  }
}
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { nature, NATURE, natureCore, natureCoreWorld, natureGround, natureCollide, natureFrame, natureTile, natureParc }); });
