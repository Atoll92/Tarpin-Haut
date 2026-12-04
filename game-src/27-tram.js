/* ------------------------------------------------------------------ the tramways of Marseille
   Tracks, lines and stops as OpenStreetMap has them (levels/global/tram.json, built by tools/pipeline/tram/mktram.py): T1 Noailles – Les Caillols,
   T2 Arenc Le Silo – La Blancarde, T3 Gèze – La Gaye (with the 2026 extensions). Each direction of each line is one path along its own track.
   What is drawn: the rails and their bed, the contact wire and its poles, a platform and a shelter at every stop, and the trams themselves:
   (headways from the RTM timetable of winter 2026-27: T1 7 min 30, T2 and T3 5 min 30)
   seven-module sets, 42.5 m long, that follow the track module by module, slow down in the curves, stop at every station and ring when they leave.
   They run the whole lines, so they come and go at the edges of the map as the real ones would. Marseille global only.
   Units: the data is in metres in the axes of the first district; the scene is in metres / S. Heights come from the ground of whichever
   district is built under each stretch, so a stretch appears with its district and goes with it. */
const TRAM = { url: 'levels/global/tram.json', vmax: 11.5, acc: 0.95, brk: 1.15, dwell: 20, lay: 50, headway: { T1: 450, T2: 330, T3: 330 }, mods: [6.9, 5.4, 5.4, 5.4, 5.4, 5.4, 6.9], gap: 0.33, wid: 2.4, step: 2 };
const tram = { key: '', data: null, loading: false, failed: false, root: null, parts: [], seen: [], t: 0, lines: [], mid: null, cab: null, panto: null, mats: [], boxes: [], labels: new Map(), shared: null, n: 0 };
const _trm = new THREE.Matrix4(), _trq = new THREE.Quaternion(), _tre = new THREE.Euler(), _trp = new V3(), _trs = new V3(1, 1, 1), _tr0 = new THREE.Matrix4().makeScale(0, 0, 0);

/* the rectangles of the built districts, flat [i, x0, z0, x1, z1, …] in the order districtRects gives them. tramDistrict is asked for every
   point of every path and every lamp: districtRects made new arrays for each. The list is checked at every call against what it was made
   from (the list, the active district, its pack, every district's state) and made again only when one of them changed. */
const tramRc = { a: [], list: null, cur: -1, data: null, st: [] };
function tramRects() {
  const C = tramRc, L = dist.list; let ok = C.list === L && C.cur === dist.cur && C.data === city.data;
  if (ok) for (let i = 0; i < L.length; i++) if (C.st[i] !== L[i].state) { ok = false; break; }
  if (ok) return C.a;
  const a = C.a; a.length = 0; C.list = L; C.cur = dist.cur; C.data = city.data; C.st.length = L.length;
  for (let i = 0; i < L.length; i++) { C.st[i] = L[i].state; if (i !== dist.cur && !L[i].state) continue; for (const r of districtRects(L[i], i)) a.push(i, r[0], r[1], r[2], r[3]); }
  return a;
}
function tramDistrict(x, z) {                                                // the built district under a point of the level, or -1
  if (!dist.list) return city.col ? 0 : -1;
  const a = tramRects(); for (let k = 0; k < a.length; k += 5) if (x > a[k + 1] && x < a[k + 3] && z > a[k + 2] && z < a[k + 4]) return a[k];
  return -1;
}
/* the collision grids and the origin of a built district, as a pair [col, off]. The pair is kept (the cars and the walkers ask for it for
   each of them, every frame): one for the active city, filled again at each call, one on the state of each built neighbour. Read it at
   once: the active city's pair changes with the city. */
const _trc = [null, null];
function tramCol(i) {
  const L = dist.list;
  if (L ? i === dist.cur : i === 0) { if (!city.col) return null; _trc[0] = city.col; _trc[1] = city.off; return _trc; }
  const s = L && L[i] && L[i].state; if (!s || !s.col) return null;
  const p = s.tramPair; return p && p[0] === s.col && p[1] === s.off ? p : (s.tramPair = [s.col, s.off]);
}
/* trams, lamps and buses each build what they have in a district when its ground comes or goes: one of them a frame, and none in the
   frame where the active district has just changed. updateTram counts the frames (it runs first, every frame). */
const tramTok = { fr: 0, used: -1, cur: -1, hold: -1 };
function tramToken() { const K = tramTok; if (K.used === K.fr || K.hold === K.fr) return false; K.used = K.fr; return true; }
function tramPending(seen) {                                                 // the first district whose ground is not the one last built for (a district never built counts as built for nothing), or -1
  const n = dist.list ? dist.list.length : 1; for (let i = 0; i < n; i++) { const c = tramCol(i); if ((seen[i] || null) !== (c ? c[0] : null)) return i; } return -1;
}
function tramResample(flat, S, step) {                                       // a polyline in metres -> points every `step` metres, in scene units, with their distance along it in metres
  const X = [], Z = [], D = []; let acc = 0, next = 0;
  for (let i = 0; i + 3 < flat.length; i += 2) { const ax = flat[i], az = flat[i + 1], bx = flat[i + 2], bz = flat[i + 3], l = Math.hypot(bx - ax, bz - az); if (l < 1e-6) continue;
    while (next <= acc + l) { const t = (next - acc) / l; X.push((ax + (bx - ax) * t) / S); Z.push((az + (bz - az) * t) / S); D.push(next); next += step; } acc += l; }
  const n = flat.length; if (!D.length || acc - D[D.length - 1] > 0.05) { X.push(flat[n - 2] / S); Z.push(flat[n - 1] / S); D.push(acc); }
  return { X: Float32Array.from(X), Z: Float32Array.from(Z), D: Float32Array.from(D), len: acc, n: X.length };
}
function tramHeights(P, i, on, skip) {                                       // fill (or forget) the heights of the points of a path that lie in district i; true when something changed
  const c = on ? tramCol(i) : null; let hit = false;
  for (let k = 0; k < P.n; k++) {
    if (P.own[k] === i) { P.Y[k] = NaN; P.own[k] = -1; hit = true; }
    if (!c || P.own[k] >= 0 || (skip && skip[k]) || tramDistrict(P.X[k], P.Z[k]) !== i) continue;
    P.Y[k] = c[0].groundAt(P.X[k] - c[1].x, P.Z[k] - c[1].z) + c[1].y; P.own[k] = i; hit = true;
  }
  return hit;
}
function tramSmooth(P) {                                                     // the track bed is graded: a running mean of the ground over 16 m, never under it by more than a hand
  const out = P.Ys || (P.Ys = new Float32Array(P.n)), w = 4;
  for (let k = 0; k < P.n; k++) { if (P.Y[k] !== P.Y[k]) { out[k] = NaN; continue; } let s = 0, c = 0; for (let j = Math.max(0, k - w); j <= Math.min(P.n - 1, k + w); j++) if (P.Y[j] === P.Y[j]) { s += P.Y[j]; c++; } out[k] = Math.max(s / c, P.Y[k] - 0.03); }
}

function transFetch(T, url) {                                                // the data of one of these modules, asked for once; the promise never rejects (T.failed says so)
  if (!T.req) { T.loading = true; T.req = fetch(url).then((r) => { if (!r.ok) throw new Error(url + ' : ' + r.status); return r.json(); }).then((j) => { T.data = j; }).catch((e) => { console.error(e); T.failed = true; }).finally(() => { T.loading = false; }); }
  return T.req;
}
function tramStart() { return transFetch(tram, TRAM.url); }
function tramTextures() {
  // one sheet per kind of module: left half the side (windows, doors), top right the roof, bottom right the end
  const sheet = (cab, lit) => { const c = newCanvas(1024, 512), x = c.getContext('2d'), W = 512, H = 512, wood = cab ? 0.56 : 1;
    x.fillStyle = lit ? '#000' : '#f2f1ed'; x.fillRect(0, 0, 1024, 512);
    if (!lit) { x.fillStyle = '#c88a50'; x.fillRect(0, 0, W * wood, H * 0.16); x.fillStyle = '#a66f3c'; for (let v = 0.012; v < 0.16; v += 0.026) x.fillRect(0, H * v, W * wood, 3);                  // the slatted wood that runs along the roof
      x.fillStyle = '#2b2f35'; x.fillRect(0, H * 0.91, W, H * 0.09); if (cab) { x.fillStyle = '#e9e8e3'; x.fillRect(W * wood, 0, W * (1 - wood), H * 0.16); } }
    x.fillStyle = lit ? '#ffdfae' : '#11161b'; x.fillRect(0, H * 0.16, W * (cab ? 0.9 : 1), H * 0.46);                                                    // one dark band of glass from end to end
    if (cab) { x.beginPath(); x.moveTo(W * 0.74, H * 0.1); x.lineTo(W, H * 0.13); x.lineTo(W, H * 0.66); x.lineTo(W * 0.74, H * 0.62); x.closePath(); x.fillStyle = lit ? '#2c2618' : '#0c1115'; x.fill(); }   // the windscreen wraps round the nose
    for (const dx of cab ? [0.34] : [0.27, 0.73]) { x.fillStyle = lit ? '#ffe9c4' : '#161d24'; x.fillRect(W * (dx - 0.1), H * 0.18, W * 0.2, H * 0.71); x.strokeStyle = lit ? '#000' : '#3a444d'; x.lineWidth = 3; x.strokeRect(W * (dx - 0.1), H * 0.18, W * 0.2, H * 0.71); x.fillStyle = lit ? '#000' : '#3a444d'; x.fillRect(W * dx - 1.5, H * 0.18, 3, H * 0.71); }
    if (!lit) { x.fillStyle = '#20262c'; x.fillRect(0, H * 0.16, 5, H * 0.75); if (!cab) x.fillRect(W - 5, H * 0.16, 5, H * 0.75); }
    // top right: the roof (wood along both edges, grey units between); bottom right: the end (bellows, or the cab's face)
    x.fillStyle = lit ? '#000' : '#c9cbcc'; x.fillRect(W, 0, W, 256); if (!lit) { x.fillStyle = '#c88a50'; x.fillRect(W, 0, cab ? W * 0.5 : W, 34); x.fillRect(W, 222, cab ? W * 0.5 : W, 34); x.fillStyle = '#8f9499'; x.fillRect(W + 60, 78, 250, 100); x.fillStyle = '#74797f'; x.fillRect(W + 90, 98, 190, 60); if (cab) { x.fillStyle = '#eceae5'; x.fillRect(W + 300, 0, 212, 256); } }
    x.fillStyle = lit ? '#000' : '#1c1f23'; x.fillRect(W, 256, W, 256);
    if (cab) { x.fillStyle = lit ? '#000' : '#eceae5'; x.fillRect(W, 256, W, 256); x.fillStyle = lit ? '#2a2418' : '#0c1115'; x.fillRect(W + 30, 256 + 44, W - 60, 118); x.fillStyle = lit ? '#e8ffe8' : '#cfd3d6'; x.beginPath(); x.arc(W + 256, 256 + 22, 13, 0, 7); x.fill();
      x.fillStyle = lit ? '#fff3c4' : '#f6f5f0'; for (const hx of [70, 110, 402, 442]) { x.beginPath(); x.arc(W + hx, 256 + 198, 11, 0, 7); x.fill(); } if (!lit) { x.fillStyle = '#2b2f35'; x.fillRect(W, 256 + 236, W, 20); } }
    const t = toTex(c, true, false); t.anisotropy = ANISO; return t; };
  const mat = (cab) => new THREE.MeshStandardMaterial({ map: sheet(cab, false), emissiveMap: sheet(cab, true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.42, metalness: 0.15 });
  return [mat(false), mat(true)];
}
function tramModule(len, cab, u) {                                           // a box whose faces read the sheet above; the cab narrows and leans back towards its nose, like a ship's stem
  const g = new THREE.BoxGeometry(len * u, 3.25 * u, TRAM.wid * u), uv = g.attributes.uv, p = g.attributes.position;
  const map = (f, u0, v0, u1, v1, flip) => { for (let k = 0; k < 4; k++) { const i = f * 4 + k, a = flip ? 1 - uv.getX(i) : uv.getX(i); uv.setXY(i, u0 + a * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); } };
  map(0, 0.5, 0, 1, 0.5); map(1, 0.5, cab ? 0.02 : 0, 1, cab ? 0.04 : 0.5); map(2, 0.5, 0.5, 1, 1); map(3, 0.5, 0.01, 0.52, 0.03); map(4, 0, 0, 0.5, 1); map(5, 0, 0, 0.5, 1, true);
  if (cab) for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) { p.setZ(i, p.getZ(i) * 0.74); if (p.getY(i) > 0) p.setX(i, p.getX(i) - 0.85 * u); else p.setX(i, p.getX(i) - 0.25 * u); }
  g.translate(0, (0.3 + 3.25 / 2) * u, 0); g.computeVertexNormals(); return g;
}
function tramBuild() {
  const T = tram, S = city.col.S, u = 1 / S, root = T.root = new THREE.Group(); scene.add(root); T.seen = []; T.parts = []; T.lines = [];
  // ---- every track of the map, as a path with heights
  T.ways = T.data.ways.filter((w) => !w.t).map((w) => { const P = tramResample(w.p, S, TRAM.step); P.Y = new Float32Array(P.n).fill(NaN); P.own = new Int8Array(P.n).fill(-1); return P; });
  // ---- the lines: one path per direction, its speed limits, its stops, its trams
  for (const Ld of T.data.lines) {
    if (!Ld.p || Ld.p.length < 4) continue; const P = tramResample(Ld.p, S, TRAM.step); P.Y = new Float32Array(P.n).fill(NaN); P.own = new Int8Array(P.n).fill(-1); P.ref = Ld.ref; P.colour = Ld.colour || '#888';
    P.tun = new Uint8Array(P.n); for (const [a, b] of Ld.tun || []) for (let k = 0; k < P.n; k++) if (P.D[k] >= a - 1 && P.D[k] <= b + 1) P.tun[k] = 1;
    P.v = new Float32Array(P.n).fill(TRAM.vmax);                                                                                  // what a curve allows (0.9 m/s² sideways), then what braking for the next curve allows
    for (let k = 3; k < P.n - 3; k++) { const a = Math.atan2(P.Z[k] - P.Z[k - 3], P.X[k] - P.X[k - 3]), b = Math.atan2(P.Z[k + 3] - P.Z[k], P.X[k + 3] - P.X[k]); let d = Math.abs(b - a); if (d > Math.PI) d = 2 * Math.PI - d; const R = d > 1e-4 ? 3 * TRAM.step / d : 1e9; P.v[k] = clamp(Math.sqrt(0.9 * R), 3.2, TRAM.vmax); }
    for (let k = P.n - 2; k >= 0; k--) P.v[k] = Math.min(P.v[k], Math.sqrt(P.v[k + 1] * P.v[k + 1] + 2 * TRAM.brk * 0.8 * TRAM.step));
    const tl = TRAM.mods.reduce((a, b) => a + b, 0) + TRAM.gap * (TRAM.mods.length - 1); P.Ys = new Float32Array(P.n).fill(NaN); P.stops = (Ld.stops || []).map(([n, s]) => ({ n, s: clamp(s, tl / 2 + 0.5, P.len - tl / 2 - 0.5) }));
    if (!P.stops.length || P.stops[P.stops.length - 1].s < P.len - 30) P.stops.push({ n: '', s: P.len - tl / 2 - 1, end: true }); else P.stops[P.stops.length - 1].end = true;
    const sp = (TRAM.headway[Ld.ref] || 330) * 4.0, n = Math.max(1, Math.round(P.len / sp)); P.cars = [];
    for (let i = 0; i < n; i++) { const s = (i + 0.5 + ((T.lines.length * 0.37) % 1) * 0.5) * P.len / n % P.len; P.cars.push({ s, v: 0, wait: 0, next: tramNext(P, s), vis: false, dist: 1e9, P, rs: 0, rv: 0 }); }
    T.lines.push(P);
  }
  // ---- the trams: every module of every set is one instance (T.flat: the sets in that order, for the replay, 54-replay-vehicules.js)
  const [mm, cm] = tramTextures(), nc = T.lines.reduce((a, P) => a + P.cars.length, 0); T.mats = [mm, cm]; T.n = nc; T.flat = T.lines.flatMap((P) => P.cars);
  const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; for (let i = 0; i < n; i++) m.setMatrixAt(i, _tr0); root.add(m); return m; };
  T.mid = inst(tramModule(TRAM.mods[1], false, u), mm, nc * (TRAM.mods.length - 2)); T.cab = inst(tramModule(TRAM.mods[0], true, u), cm, nc * 2);
  const pg = mergeGeometries([new THREE.BoxGeometry(1.6 * u, 0.12 * u, 1.5 * u).translate(0, 5.5 * u, 0), new THREE.BoxGeometry(1.9 * u, 0.06 * u, 0.06 * u).rotateZ(0.62).translate(-0.7 * u, 4.55 * u, 0), new THREE.BoxGeometry(1.9 * u, 0.06 * u, 0.06 * u).rotateZ(-0.62).translate(-0.7 * u, 4.55 * u + 0.0001, 0.3 * u), new THREE.BoxGeometry(1.8 * u, 0.3 * u, 1.3 * u).translate(0, 3.7 * u, 0)], false);
  T.panto = inst(pg, flat(0x2a2d31, 0.5, 0.6), nc);
  T.shared = { rail: flat(0x6f757b, 0.35, 0.85, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), bed: new THREE.MeshStandardMaterial({ color: 0xa9a59b, roughness: 0.95, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    wire: new THREE.LineBasicMaterial({ color: 0x23262a, transparent: true, opacity: 0.75 }), pole: flat(0x4b5258, 0.5, 0.6), slab: flat(0xc9c5bb, 0.9), glass: new THREE.MeshStandardMaterial({ color: 0x9fc0cf, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.38, depthWrite: false }), frame: flat(0x30353b, 0.5, 0.5) };
}
function tramLabel(name, colour) {
  const k = name + colour; if (tram.labels.has(k)) return tram.labels.get(k);
  const c = newCanvas(512, 96), x = c.getContext('2d'); x.fillStyle = '#12324f'; x.fillRect(0, 0, 512, 96); x.fillStyle = colour; x.fillRect(0, 0, 14, 96); x.fillStyle = '#f4f3ef'; x.textBaseline = 'middle'; x.font = '600 46px Barlow, "Helvetica Neue", Arial, sans-serif'; x.fillText(name, 30, 50, 470);
  const t = toTex(c, true, false); t.anisotropy = ANISO; const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.6 }); tram.labels.set(k, m); return m;
}
/* the fixed part of the network that lies in one district: built when its ground is there, dropped with it */
function tramDistrictBuild(i) {
  const T = tram, S = city.col.S, u = 1 / S, old = T.parts[i]; if (old) { for (const m of old.children) if (m.geometry) m.geometry.dispose(); T.root.remove(old); T.parts[i] = null; }
  const on = !!tramCol(i); for (const P of T.ways) tramHeights(P, i, on); for (const P of T.lines) if (tramHeights(P, i, on, P.tun)) tramSmooth(P);
  if (!on) return; const G_ = T.parts[i] = new THREE.Group(); T.root.add(G_);
  const rail = [], railI = [], bed = [], bedI = [], wire = [], poles = [], lift = 0.07 * u;
  const ribbon = (P, k, off0, off1, pos, idx, dy) => { const j = k + 1, tx = P.X[j] - P.X[k], tz = P.Z[j] - P.Z[k], l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l, b = pos.length / 3;
    pos.push(P.X[k] + nx * off0, P.Ys[k] + dy, P.Z[k] + nz * off0, P.X[k] + nx * off1, P.Ys[k] + dy, P.Z[k] + nz * off1, P.X[j] + nx * off0, P.Ys[j] + dy, P.Z[j] + nz * off0, P.X[j] + nx * off1, P.Ys[j] + dy, P.Z[j] + nz * off1); idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); };
  for (const P of T.ways) { tramSmooth(P);
    for (let k = 0; k + 1 < P.n; k++) { if (P.own[k] !== i || P.own[k + 1] < 0) continue;
      ribbon(P, k, -1.3 * u, 1.3 * u, bed, bedI, lift); for (const s of [-1, 1]) ribbon(P, k, (s * 0.7175 - 0.035) * u, (s * 0.7175 + 0.035) * u, rail, railI, lift + 0.03 * u);
      wire.push(P.X[k], P.Ys[k] + 5.7 * u, P.Z[k], P.X[k + 1], P.Ys[k + 1] + 5.7 * u, P.Z[k + 1]);
    } }
  const seenPole = new Set();                                                                                                   // poles stand on the right of each direction of travel (the outer side of a double track); lines that share a track share its poles
  for (const P of T.lines) { let since = 1e9; for (let k = 0; k + 1 < P.n; k++) { if (P.own[k] !== i || P.tun[k] || P.Ys[k] !== P.Ys[k]) continue; if ((since += TRAM.step) < 38) continue;
    const tx = P.X[k + 1] - P.X[k], tz = P.Z[k + 1] - P.Z[k], l = Math.hypot(tx, tz) || 1, x = P.X[k] - tz / l * 2.25 * u, z = P.Z[k] + tx / l * 2.25 * u, cell = Math.round(x * S / 14) + ':' + Math.round(z * S / 14); if (seenPole.has(cell)) continue; seenPole.add(cell); since = 0; poles.push([x, P.Ys[k], z, Math.atan2(-tx, -tz)]); } }
  const mesh = (pos, idx, mat, shadow) => { if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; m.renderOrder = shadow; G_.add(m); };
  mesh(bed, bedI, T.shared.bed, 1); mesh(rail, railI, T.shared.rail, 2);
  if (wire.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); G_.add(new THREE.LineSegments(g, T.shared.wire)); }
  if (poles.length) { const pg = mergeGeometries([new THREE.CylinderGeometry(0.09 * u, 0.13 * u, 7 * u, 7).translate(0, 3.5 * u, 0), new THREE.BoxGeometry(2.6 * u, 0.09 * u, 0.09 * u).translate(-1.2 * u, 6.2 * u, 0), new THREE.BoxGeometry(0.05 * u, 0.5 * u, 0.05 * u).translate(-2.25 * u, 5.95 * u, 0)], false), m = new THREE.InstancedMesh(pg, T.shared.pole, poles.length);
    poles.forEach(([x, y, z, a], k) => { _trm.compose(_trp.set(x, y, z), _trq.setFromEuler(_tre.set(0, a, 0)), _trs); m.setMatrixAt(k, _trm); }); m.castShadow = true; G_.add(m); }
  // ---- stops: a platform on the right of each direction's track, a glass shelter, the name of the stop
  const slab = [], glass = [], frame = [], done = [];
  for (const P of T.lines) for (const st of P.stops) { if (!st.n) continue; const k = Math.min(P.n - 2, Math.round(st.s / TRAM.step)); if (P.own[k] !== i) continue;
    const x = P.X[k], z = P.Z[k], y = P.Ys[k]; if (done.some((q) => Math.hypot(q[0] - x, q[1] - z) < 14 * u)) continue; done.push([x, z]);
    const k0 = Math.max(0, k - 4), k1 = Math.min(P.n - 1, k + 4), a = Math.atan2(-(P.Z[k1] - P.Z[k0]), P.X[k1] - P.X[k0]), put = (g) => { g.rotateY(a); g.translate(x, y, z); return g; };          // local +X along the track, +Z to its right
    slab.push(put(new THREE.BoxGeometry(36 * u, 0.3 * u, 2.7 * u).translate(0, 0.15 * u, 2.85 * u)));
    for (const sx of [-6, 6]) { glass.push(put(new THREE.BoxGeometry(5.2 * u, 2.1 * u, 0.04 * u).translate(sx * u, 1.5 * u, 3.95 * u))); frame.push(put(new THREE.BoxGeometry(5.8 * u, 0.1 * u, 1.9 * u).translate(sx * u, 2.75 * u, 3.3 * u)));
      for (const e of [-2.7, 2.7]) frame.push(put(new THREE.BoxGeometry(0.09 * u, 2.45 * u, 0.09 * u).translate((sx + e) * u, 1.52 * u, 3.98 * u))); }
    frame.push(put(new THREE.BoxGeometry(0.16 * u, 3.4 * u, 0.5 * u).translate(-15 * u, 2 * u, 3.6 * u)));
    for (const sx of [-6, 6]) for (const ry of [0, Math.PI]) { const lg = new THREE.PlaneGeometry(3.4 * u, 0.62 * u); lg.rotateY(ry); lg.translate(sx * u, 2.38 * u, (3.95 + (ry ? -0.035 : 0.035)) * u); const m = new THREE.Mesh(put(lg), tramLabel(st.n, P.colour)); G_.add(m); }
  }
  for (const [list, mat, cast] of [[slab, T.shared.slab, true], [glass, T.shared.glass, false], [frame, T.shared.frame, true]]) if (list.length) { const m = new THREE.Mesh(mergeGeometries(list, false), mat); m.castShadow = cast; m.receiveShadow = true; G_.add(m); for (const g of list) g.dispose(); }
  transFreeze(G_);                                                                                                              // rails, wire, poles, stops: placed in the level's own axes, never moved
}
function transFreeze(root) { root.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; }); }                        // a fixed thing: its matrix is set once (updateMatrix marks its world matrix to be made at the next frame)
function tramAt(P, s, out) {                                                 // the point of a path at distance s (metres); false where the track is not built or runs underground
  const f = clamp(s, 0, P.len - 0.01) / TRAM.step, k = Math.min(P.n - 2, Math.floor(f)), t = f - k, a = P.Ys[k], b = P.Ys[k + 1];
  if (a !== a || b !== b || P.tun[k]) return false; out.set(P.X[k] + (P.X[k + 1] - P.X[k]) * t, a + (b - a) * t, P.Z[k] + (P.Z[k + 1] - P.Z[k]) * t); return true;
}
const _ta2 = new V3(), _tb2 = new V3();
function tramNext(P, s) { const i = P.stops.findIndex((q) => q.s > s + 5); return i < 0 ? P.stops.length - 1 : i; }
function keepColliders(list) { if (list.length && !world.colliders.includes(list[0])) world.colliders.push(...list); }      // the walls of the districts are rebuilt from an empty list: put ours back
function dropColliders(list) { for (const c of list) { const i = world.colliders.indexOf(c); if (i >= 0) world.colliders.splice(i, 1); } list.length = 0; }
function tramLeave() {
  const T = tram; if (T.root) { disposeTree(T.root); scene.remove(T.root); } for (const m of T.labels.values()) { m.map.dispose(); m.dispose(); } T.labels.clear();
  dropColliders(T.boxes);
  T.root = null; T.parts = []; T.seen = []; T.lines = []; T.flat = null; T.ways = []; T.mid = T.cab = T.panto = null; T.mats = [];
}
function transOn() { return !!(world.city && !world.monde && world.cityId === 'global' && city.data && city.col); }      // Marseille global, built
function tramReady() {                                                       // the level's own part of the network, built once its data is there; false until then
  const T = tram, key = transOn() ? world.cityId : '';
  if (key !== T.key) { T.key = key; tramLeave(); } if (!key) return false;
  if (!T.data) { tramStart(); return false; } if (!T.root) tramBuild(); return true;
}
function tramDistrictSeen(i) { const c = tramCol(i); tram.seen[i] = c ? c[0] : null; tramDistrictBuild(i); }
function updateTram(dt) {
  const T = tram, K = tramTok; K.fr++; if (K.cur !== dist.cur) { K.cur = dist.cur; K.hold = K.fr; }
  if (!tramReady()) return;
  // ---- the fixed network follows the districts that are built
  if ((T.t -= dt) <= 0) { const i = tramPending(T.seen); if (i < 0) T.t = 0.5; else if (tramToken()) { T.t = 0.5; tramDistrictSeen(i); } }       // one district per pass: each costs a frame (tried again the next frame when the lamps or the buses had this one)
  if (!T.lines.length) return;
  // ---- the trams
  const S = city.col.S, u = 1 / S, M = TRAM.mods, nm = M.length, total = M.reduce((a, b) => a + b, 0) + TRAM.gap * (nm - 1), night = amb.uni.uNight.value, cam = camera.position; let ci = 0, mi = 0, bi = 0;
  const step = Math.min(dt, 0.1), moving = game.state === 'play' || game.state === 'menu', rpv = vrec.play;      // in the replay the trams stand where the flight saw them (54-replay-vehicules.js)
  for (const P of T.lines) for (const c of P.cars) {
    if (moving) {
      if (c.wait > 0) { c.wait -= step; if (c.wait <= 0) { if (c.end) { c.end = false; c.s = total / 2 + 1; c.v = 0; c.next = tramNext(P, c.s); } else if (c.vis && c.dist < 45) { const k = clamp(1 - c.dist / 45, 0, 1) * 0.16; blip(1245, 0.55, 'sine', k, 0, 0, 0.6); blip(1245, 0.7, 'sine', k, 0, 0.38, 0.6); } } }
      else { const st = P.stops[Math.min(c.next, P.stops.length - 1)], d = st.s - c.s, k = Math.min(P.n - 1, Math.round(c.s / TRAM.step)), want = Math.min(P.v[k], Math.sqrt(2 * TRAM.brk * 0.85 * Math.max(0, d - 0.25)));
        c.v += clamp(want - c.v, -TRAM.brk * 1.4 * step, TRAM.acc * step); c.s += c.v * step;
        if (d < 0.6 && c.v < 0.5) { c.v = 0; c.s = st.s; if (st.end) { c.wait = TRAM.lay; c.end = true; } else { c.wait = TRAM.dwell; c.next++; } } }
    }
    // each module sits on the track by its two ends: the set bends where the track bends
    const cs = rpv ? c.rs : c.s; let head = cs + total / 2, ok = rpv ? c.rv === 1 : !c.end || c.wait > TRAM.lay - 8; const base = ci * (nm - 2), near = ok && tramAt(P, cs, _ta2) && cam.distanceTo(_ta2) < 1400 * u;
    for (let m = 0; m < nm; m++) { const a = head, b = head - M[m]; head = b - TRAM.gap; const mesh = m === 0 || m === nm - 1 ? T.cab : T.mid, ix = m === 0 ? ci * 2 : m === nm - 1 ? ci * 2 + 1 : base + m - 1;
      if (!near || !tramAt(P, a, _ta2) || !tramAt(P, b, _tb2)) { mesh.setMatrixAt(ix, _tr0); if (m === 3) T.panto.setMatrixAt(ci, _tr0); continue; }
      const dx = _ta2.x - _tb2.x, dy = _ta2.y - _tb2.y, dz = _ta2.z - _tb2.z, yaw = Math.atan2(-dz, dx) + (m === nm - 1 ? Math.PI : 0), pitch = Math.atan2(dy, Math.hypot(dx, dz)) * (m === nm - 1 ? -1 : 1);
      _trp.set((_ta2.x + _tb2.x) / 2, (_ta2.y + _tb2.y) / 2 + 0.06 * u, (_ta2.z + _tb2.z) / 2); _trq.setFromEuler(_tre.set(0, yaw, pitch, 'YZX')); _trm.compose(_trp, _trq, _trs); mesh.setMatrixAt(ix, _trm); if (m === 3) T.panto.setMatrixAt(ci, _trm);
      if (!rpv && bi < 28 && drone.pos.distanceTo(_trp) < 60 * u) { let bx = T.boxes[bi]; if (!bx) { bx = T.boxes[bi] = { min: [0, 0, 0], max: [0, 0, 0], dogIgnore: true }; world.colliders.push(bx); } bi++;                       // what the drone can hit: the modules close to it
        const l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, isCab = m === 0 || m === nm - 1, off = isCab ? (m === 0 ? -0.22 * u : 0.22 * u) : 0;
        setObb(bx, _trp.x + ux * off, _trp.z + uz * off, _trp.y + 0.15 * u, _trp.y + 3.52 * u, (isCab ? M[m] * 0.46 : M[m] * 0.49) * u, TRAM.wid * 0.48 * u, ux, uz); }
    }
    if (!rpv) { c.vis = near; c.dist = near && tramAt(P, c.s, _ta2) ? cam.distanceTo(_ta2) : 1e9; } ci++; mi++;
  }
  keepColliders(T.boxes); for (let k = bi; k < T.boxes.length; k++) { const b = T.boxes[k]; b.min[1] = -9999; b.max[1] = -9998; }
  for (const m of [T.mid, T.cab, T.panto]) m.instanceMatrix.needsUpdate = true; for (const m of T.mats) m.emissiveIntensity = (night || 0) * 1.15;
}

/* ------------------------------------------------------------------ asked for with the pack, built behind the loading screen
   transPrefetch: the data of the trams, lamps, buses, boats, islands and leisure of Marseille global, fetched while the city's pack comes (07-city.js
   calls it beside traficLoad; before, each was asked for at the first frame of the menu). transPrebuild: once the city is built and
   entered, what the first frames of the menu used to build (the network and the trams, the lamps, the buses and their heights, the boats),
   a step a frame, so that the city is whole when the loading screen goes. It waits 1.5 s at most for the data, and a frame is never waited
   for longer than 60 ms (a hidden tab draws none). Whatever is not there by then is built as before, by its own update. */
function transPrefetch(which) {
  if (which !== undefined && !/^global/.test(which)) return;
  tramStart(); lampesStart(); if (!LITE) busStart(); boatsStart(); ilesFetch(); loisFetch();
}
async function transPrebuild() {
  if (!transOn()) return;
  const all = [tramStart(), lampesStart(), boatsStart()]; if (!LITE) all.push(busStart());
  let tm = 0; await Promise.race([Promise.all(all), new Promise((r) => { tm = setTimeout(r, 1500); })]); clearTimeout(tm);
  const frame = () => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); r(); }); }), cur = () => (dist.list ? dist.cur : 0);
  const due = (seen) => { const c = tramCol(cur()); return !!c && (seen[cur()] || null) !== c[0]; };                          // the active district's share is still to build
  const steps = [
    () => !tram.root && tramReady(),
    () => { if (!tram.root || !due(tram.seen)) return false; tramDistrictSeen(cur()); return true; },
    () => { if (!lampesReady() || !due(lampes.seen)) return false; lampesDistrictSeen(cur()); return true; },
    () => !LITE && !bus.root && busReady(),
    () => { if (LITE || !bus.root || bus.job || !due(bus.seen)) return false; busJobStart(cur()); busJobStep(Infinity); return true; },
    () => !boats.root && boatsReady()];
  for (const f of steps) { if (!transOn()) return; let did = false; try { did = f(); } catch (e) { console.error(e); } if (did) await frame(); }
}
function transLeave() { tramLeave(); lampesLeave(); busLeave(); boatsLeave(); tram.key = lampes.key = bus.key = boats.key = ''; }      // for the tests (k75.py): everything let go, to be built again
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { tramRc, tramTok, tramDistrict, tramCol, transPrefetch, transPrebuild, transLeave, lampes, districtRects }); });
