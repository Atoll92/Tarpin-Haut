/* ------------------------------------------------------------------ cars in traffic
   Most of the cars that used to sit along the kerbs of Marseille global drive. Since 3 December 2026 they drive on the streets open to
   cars as OpenStreetMap has them (levels/global/trafic.json, built by tools/pipeline/trafic/mktrafic.py with the ground layers of the
   packs: the asphalt the player sees): never on a pedestrian street, a footway or a square; one-way streets one way; on the right, a
   lane each (the lanes OSM gives, as many as the asphalt holds); at the speed of the street (its maxspeed, else by class).
   - The network is the largest part of the city's car streets in which every car can always drive on: no dead end without a way out.
     A car chooses its next street when it enters one (no U-turn but in a dead end, rarely into one), and keeps to the lane of its turn.
   - Following: the intelligent driver model (IDM: a safe gap of 2.2 m plus 1.2 s, smooth braking) behind the car ahead in its lane, on
     its street or the next one, behind a bus or a tram in its way, before a crossing a walker is on, before a junction it may not enter.
   - Junctions (three streets or more): one approach at a time is let in (the cars of one approach follow each other through; with
     traffic lights, two opposite approaches without a left turn); the bigger street first: a car of a smaller one, or with a stop or give
     way sign, stops, then goes when nothing comes on a bigger one; traffic lights (OSM's, at 844 junctions) give green to one axis for
     24 s, then 4 s to clear; an approach kept waiting 7 s is let in next. A car goes in only if the street it takes has room for it.
     Through the junction the car follows a curve from its lane to the next one (no jump at a corner).
   - Cars are put on the streets round the camera (out of its view, or 340 m away or more) and taken off far behind it (720 m).
   The network is drawn on the districts that are built, each car on the ground of its own district. Same instanced meshes as before:
   the four real models (37-voitures.js), or the boxes until they come. */
const TRAFIC = { url: 'levels/global/trafic.json', n: LITE ? 40 : 150, near: 520, far: 720, hide: 340, L: 4.2, W: 1.75, A: 1.6, B: 2.6, s0: 2.2, Th: 1.2, green: 24, clear: 4, starve: 7 };
const trafic = { key: '', data: null, loading: null, failed: false, net: null, netS: 0, col: null, g: null, body: null, cabin: null, wheel: null, mod: null, cars: [], boxes: [], roads: [], obs: new Float32Array(6 * 96), nobs: 0, t: 0, fr: new THREE.Frustum(), grid: new Map() };
const _fm = new THREE.Matrix4(), _fq = new THREE.Quaternion(), _fe = new THREE.Euler(), _fp = new V3(), _fs = new V3(1, 1, 1), _fc = new THREE.Color(), _tOpt = [], _tW = [], _tfA = { x: 0, z: 0, tx: 0, tz: 0 }, _tfB = { x: 0, z: 0, tx: 0, tz: 0 }, _tfC = { x: 0, z: 0, tx: 0, tz: 0 }, _tPM = new THREE.Matrix4(), _tSph = new THREE.Sphere(new V3(), 1);
function traficLoad() {                                                       // the network, fetched once (the city builder waits for it: parked cars keep off what is not a car street)
  const T = trafic; if (!T.loading) T.loading = fetch(TRAFIC.url).then((r) => { if (!r.ok) throw new Error(TRAFIC.url + ' : ' + r.status); return r.json(); }).then((j) => { T.data = j; }).catch((e) => { console.error(e); T.failed = true; });
  return T.loading;
}
let _tDiL = null, _tDiR = null;                                                // the districts' rectangles, flat (x0, z0, x1, z1, district), in the order they are tried: made once, nothing allocated a call
function traficDi(x, z) {                                                     // the district of Marseille global under a point of the level (game units), or -1
  const L = DISTRICTS.global; if (_tDiL !== L) { const R = []; for (let i = 0; i < L.length; i++) { const d = L[i]; for (const b of [d.box, ...(d.boxes || [])]) R.push(b[0], b[1], b[2], b[3], i); } _tDiR = Float64Array.from(R); _tDiL = L; }
  const R = _tDiR; for (let k = 0; k < R.length; k += 5) if (x > R[k] && x < R[k + 2] && z > R[k + 1] && z < R[k + 3]) return R[k + 4]; return -1;
}
function traficGround(di) { if (di < 0) return null; const c = tramCol(di); return c; }
/* the car network in game units (positions) and metres (lengths, widths, speeds); directed edge d = 2 * edge + (against the drawing) */
function traficNetBuild(j, S) {
  const u = 1 / S, k = u / 10, CN = j.car.n, CE = j.car.e, nn = CN.length, ne = CE.length, nd = ne * 2;
  const nodes = CN.map((n) => ({ x: n[0] * k, z: n[1] * k, r: n[2] / 10, sig: n[3], inn: [], out: [], deg: 0, occ: 0, from: -1, grp: -1, nl: 0, starve: -1, ph: Math.random() * 56, maxRank: 0, a0: NaN }));
  const E = CE.map((e) => { const p = e[8], m = p.length >> 1, pts = new Float32Array(p.length), cum = new Float32Array(m), nrm = new Float32Array(p.length); for (let i = 0; i < p.length; i++) pts[i] = p[i] * k;
    for (let i = 1; i < m; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]) * S;
    for (let i = 0; i < m; i++) { let nx = 0, nz = 0; for (const q of [i - 1, i]) { if (q < 0 || q >= m - 1) continue; const dx = pts[q * 2 + 2] - pts[q * 2], dz = pts[q * 2 + 3] - pts[q * 2 + 1], l = Math.hypot(dx, dz) || 1e-9; nx += -dz / l; nz += dx / l; }
      const l = Math.hypot(nx, nz) || 1e-9; nx /= l; nz /= l; let cs = 1; if (i > 0 && i < m - 1) { const dx = pts[i * 2 + 2] - pts[i * 2], dz = pts[i * 2 + 3] - pts[i * 2 + 1], ll = Math.hypot(dx, dz) || 1e-9; cs = Math.max(0.5, Math.abs((-dz / ll) * nx + (dx / ll) * nz)); }
      nrm[i * 2] = nx / cs * u; nrm[i * 2 + 1] = nz / cs * u; }
    const mi = m >> 1; return { a: e[0], b: e[1], dir: e[2], rank: e[3], vmax: e[4] / 10, hw: e[5] / 10, lf: Math.max(1, e[6]), lb: Math.max(1, e[7]), pts, cum, nrm, len: cum[m - 1], cross: Float32Array.from(e[9], (v) => v / 10), stop: e[10] || 0,
      xs: [], xo: null, mx: pts[mi * 2], mz: pts[mi * 2 + 1], di: traficDi(pts[mi * 2], pts[mi * 2 + 1]) }; });
  const dOk = new Uint8Array(nd), dFrom = new Int32Array(nd), dTo = new Int32Array(nd), dLen = new Float32Array(nd), dRank = new Uint8Array(nd), dLanes = new Uint8Array(nd), rS = new Float32Array(nd), rE = new Float32Array(nd), dGrp = new Int8Array(nd), dStop = new Uint8Array(nd), dDead = new Uint8Array(nd);
  const sx = new Float32Array(nd), sz = new Float32Array(nd), ex = new Float32Array(nd), ez = new Float32Array(nd);                // travel direction at the start and at the end of a directed edge
  E.forEach((e, i) => { const m = e.pts.length >> 1, P = e.pts; nodes[e.a].deg++; nodes[e.b].deg++;
    for (const rev of [0, 1]) { const d = i * 2 + rev; dOk[d] = rev ? (e.dir & 2 ? 1 : 0) : (e.dir & 1 ? 1 : 0); dFrom[d] = rev ? e.b : e.a; dTo[d] = rev ? e.a : e.b; dLen[d] = e.len; dRank[d] = e.rank; dLanes[d] = rev ? e.lb : e.lf; dStop[d] = rev ? (e.stop & 2 ? 1 : 0) : (e.stop & 1 ? 1 : 0);
      const f0 = rev ? m - 1 : 0, f1 = rev ? m - 2 : 1, l0 = rev ? 1 : m - 2, l1 = rev ? 0 : m - 1; let dx = P[f1 * 2] - P[f0 * 2], dz = P[f1 * 2 + 1] - P[f0 * 2 + 1], l = Math.hypot(dx, dz) || 1e-9; sx[d] = dx / l; sz[d] = dz / l;
      dx = P[l1 * 2] - P[l0 * 2]; dz = P[l1 * 2 + 1] - P[l0 * 2 + 1]; l = Math.hypot(dx, dz) || 1e-9; ex[d] = dx / l; ez[d] = dz / l;
      if (dOk[d]) { nodes[dFrom[d]].out.push(d); nodes[dTo[d]].inn.push(d); } } });
  for (let d = 0; d < nd; d++) { const A = nodes[dFrom[d]], B = nodes[dTo[d]], L = dLen[d]; rS[d] = Math.min(A.deg >= 3 ? A.r : 0.01, L * 0.42); rE[d] = Math.min(B.deg >= 3 ? B.r : 0.01, L * 0.42); }
  /* junctions joined by a link too short for a car between their boxes are one junction: one approach at a time through all of them */
  const jr = new Int32Array(nn), jf = (i) => { while (jr[i] !== i) i = jr[i] = jr[jr[i]]; return i; }; for (let i = 0; i < nn; i++) { jr[i] = i; nodes[i].cs = 1; }
  E.forEach((e) => { const A = nodes[e.a], B = nodes[e.b]; if (e.a === e.b || A.deg < 3 || B.deg < 3 || e.len >= A.r + B.r + TRAFIC.L + 2) return; const ra = jf(e.a), rb = jf(e.b); if (ra === rb || nodes[ra].cs + nodes[rb].cs > 4) return; jr[rb] = ra; nodes[ra].cs += nodes[rb].cs; });
  for (let i = 0; i < nn; i++) { jr[i] = jf(i); if (nodes[i].sig) nodes[jr[i]].sig = 1; }
  for (const n of nodes) n.cin = [];
  for (let d = 0; d < nd; d++) if (dOk[d] && jr[dFrom[d]] !== jr[dTo[d]]) nodes[jr[dTo[d]]].cin.push(d);
  const inner = (d) => jr[dFrom[d]] === jr[dTo[d]] && nodes[jr[dTo[d]]].cs > 1;
  for (const n of nodes) { for (const d of n.cin) { n.maxRank = Math.max(n.maxRank, dRank[d]); const a = Math.atan2(ez[d], ex[d]); if (n.a0 !== n.a0) n.a0 = a; let q = Math.abs(a - n.a0) % Math.PI; q = Math.min(q, Math.PI - q); dGrp[d] = q < Math.PI / 4 ? 0 : 1; } }
  for (let d = 0; d < nd; d++) if (dOk[d]) { const B = nodes[dTo[d]]; dDead[d] = B.out.every((o) => o === (d ^ 1)) ? 1 : 0; }
  const occ = new Array(nd); for (let d = 0; d < nd; d++) occ[d] = [];
  const seg = new Map();                                                        // 10 m cells: the edges near a point (parked cars)
  E.forEach((e, i) => { const P = e.pts, c = 10 * u; for (let q = 0; q + 3 < P.length; q += 2) { const x0 = Math.floor(Math.min(P[q], P[q + 2]) / c), x1 = Math.floor(Math.max(P[q], P[q + 2]) / c), z0 = Math.floor(Math.min(P[q + 1], P[q + 3]) / c), z1 = Math.floor(Math.max(P[q + 1], P[q + 3]) / c);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const key = x * 65536 + z, L = seg.get(key); if (L) { if (L[L.length - 2] !== i || L[L.length - 1] !== q) L.push(i, q); } else seg.set(key, [i, q]); } } });
  const mid = new Float32Array(nd * 2); for (let d = 0; d < nd; d++) { mid[d * 2] = E[d >> 1].mx; mid[d * 2 + 1] = E[d >> 1].mz; }
  const live = []; for (let d = 0; d < nd; d++) if (dOk[d] && E[d >> 1].len > 25 && !inner(d)) live.push(d);
  const jIn = new Uint8Array(nd); for (let d = 0; d < nd; d++) jIn[d] = inner(d) ? 1 : 0;
  return { S, u, nodes, jr, jIn, E, nd, dOk, dFrom, dTo, dLen, dRank, dLanes, rS, rE, dGrp, dStop, dDead, sx, sz, ex, ez, occ, seg, mid, live, walk: null };
}
function traficNet(S) { const T = trafic; if (!T.data) return null; if (!T.net || T.netS !== S) { T.net = traficNetBuild(T.data, S); T.netS = S; T.roads = T.net.E; } return T.net; }
/* a point on a directed edge: s metres from its start, lat metres to the right of the way; o gets x, z (game units) and the travel direction */
function trafAt(N, d, s, lat, o) {
  const e = N.E[d >> 1], rev = d & 1, L = e.len, c = e.cum, p = e.pts, n = e.nrm; let q = rev ? L - s : s; q = q < 0 ? 0 : q > L ? L : q;
  let lo = 0, hi = c.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= q) lo = m; else hi = m; }
  const f = (q - c[lo]) / ((c[hi] - c[lo]) || 1e-6), ax = p[lo * 2], az = p[lo * 2 + 1], bx = p[hi * 2], bz = p[hi * 2 + 1]; let tx = bx - ax, tz = bz - az; const tl = Math.hypot(tx, tz) || 1e-9;
  const g = rev ? -lat : lat; o.x = ax + (bx - ax) * f + (n[lo * 2] + (n[hi * 2] - n[lo * 2]) * f) * g; o.z = az + (bz - az) * f + (n[lo * 2 + 1] + (n[hi * 2 + 1] - n[lo * 2 + 1]) * f) * g; o.tx = (rev ? -tx : tx) / tl; o.tz = (rev ? -tz : tz) / tl; return o;
}
function trafLaneLat(N, d, k) {                                                // lane k (0 the rightmost) of a directed edge: metres right of the way's line
  const e = N.E[d >> 1], n = N.dLanes[d];
  if (e.dir === 3) { if (n < 2) return clamp(e.hw * 0.28, 0.95, 1.6); const lw = Math.min(3.2, e.hw / n); return Math.max(0.95, lw * (n - Math.min(k, n - 1) - 0.5)); }
  const lw = Math.min(3.3, 2 * e.hw / n); return ((n - 1) / 2 - Math.min(k, n - 1)) * lw;
}
function trafTurn(N, d, o) { return N.ex[d] * N.sz[o] - N.ez[d] * N.sx[o]; }   // > 0: o turns right after d (x east, z south)
function trafChoose(N, d, prev) {                                                   // the street taken at the end of d: never back but in a dead end, rarely into one, straight on more often
  const B = N.nodes[N.dTo[d]], rv = d ^ 1; let tot = 0; _tOpt.length = 0; _tW.length = 0;
  for (const o of B.out) { if (o === rv) continue; const st = N.ex[d] * N.sx[o] + N.ez[d] * N.sz[o]; let w = (1 + N.dRank[o] * 0.4) * (1.2 + st); if (N.dDead[o]) w *= 0.04; if (prev >= 0 && N.dLen[d] < 40) { const t0 = trafTurn(N, prev, d), t1 = trafTurn(N, d, o); if (t0 * t1 > 0.3) w *= 0.06; }      /* two turns the same way on a short link: a U-turn */ _tOpt.push(o); _tW.push(w); tot += w; }
  if (!_tOpt.length) return N.dOk[rv] ? rv : -1;
  let r = Math.random() * tot; for (let i = 0; i < _tOpt.length; i++) { r -= _tW[i]; if (r <= 0) return _tOpt[i]; } return _tOpt[_tOpt.length - 1];
}
function trafEnter(N, c, d, s) {                                              // a car onto directed edge d, at s
  if (c.d >= 0) { const L = N.occ[c.d], i = L.indexOf(c.i); if (i >= 0) { L[i] = L[L.length - 1]; L.pop(); } }
  c.d = d; c.s = s; N.occ[d].push(c.i); c.next = trafChoose(N, d, c.prev); c.stopT = 0; c.wait = 0; c.ask = false;
  const n = N.dLanes[d], t = c.next >= 0 && N.dLanes[d] > 1 ? trafTurn(N, d, c.next) : 0, k = n < 2 ? 0 : t > 0.5 ? 0 : t < -0.5 ? n - 1 : (Math.random() * n) | 0; c.latT = trafLaneLat(N, d, k);
  const st = c.next >= 0 ? N.ex[d] * N.sx[c.next] + N.ez[d] * N.sz[c.next] : -1; c.vt = st > 0.94 ? 99 : clamp(3.5 + 6 * (st + 1) / 2, 3.2, 9);       // the speed of the turn at the end
  c.di = N.E[d >> 1].di;
}
function trafRelease(N, c) { if (c.hold >= 0) { const n = N.nodes[c.hold]; n.occ = Math.max(0, n.occ - 1); if (c.left) n.nl = Math.max(0, n.nl - 1); if (!n.occ) { n.from = -1; n.grp = -1; n.nl = 0; } c.hold = -1; c.left = false; } }
function trafOff(N, c) { trafRelease(N, c); if (c.d >= 0 && N) { const n = N.nodes[N.jr[N.dTo[c.d]]]; if (n.starve === c.d) n.starve = -1; } if (c.d >= 0 && N) { const L = N.occ[c.d], i = L.indexOf(c.i); if (i >= 0) { L[i] = L[L.length - 1]; L.pop(); } } c.d = -1; c.on = false; c.prev = -1; }
function trafVisible(x, y, z) { _tSph.center.set(x, y, z); _tSph.radius = 3 / trafic.net.S; return trafic.fr.intersectsSphere(_tSph); }
function traficPlace(N, c, first) {                                           // a car on a street round the camera: out of its view, or far enough not to be seen appearing
  const S = N.S, cam = camera.position, lo2 = (first ? 0 : 60 / S) ** 2, hi2 = (TRAFIC.near / S) ** 2, hide2 = (TRAFIC.hide / S) ** 2;
  for (let t = 0; t < 24; t++) { const d = N.live[(Math.random() * N.live.length) | 0], dx = N.mid[d * 2] - cam.x, dz = N.mid[d * 2 + 1] - cam.z, d2 = dx * dx + dz * dz; if (d2 < lo2 || d2 > hi2) continue;
    const e = N.E[d >> 1], g = traficGround(e.di); if (!g) continue;
    const s = N.rS[d] + 3 + Math.random() * Math.max(0, e.len - N.rS[d] - N.rE[d] - 6); let free = true; for (const j of N.occ[d]) if (Math.abs(trafic.cars[j].s - s) < 12) { free = false; break; } if (!free) continue;
    trafAt(N, d, s, 1.5, _tfA); const y = g[0].groundAt(_tfA.x - g[1].x, _tfA.z - g[1].z) + g[1].y;
    if (!first && d2 < hide2 && trafVisible(_tfA.x, y, _tfA.z)) continue;
    c.d = -1; c.prev = -1; c.hold = -1; trafEnter(N, c, d, s); c.lat = c.latT; c.v = Math.min(e.vmax * c.vm, 7) * (0.5 + Math.random() * 0.5); c.yaw = null; c.on = true; c.stuck = 0; return; }
  c.on = false;
}
function traficBuild() {
  const T = trafic, S = city.col.S, u = 1 / S, n = TRAFIC.n; T.g = new THREE.Group(); scene.add(T.g);
  const bodyGeo = new RoundedBoxGeometry(4.1 * u, 0.75 * u, 1.75 * u, 2, 0.18 * u).translate(0, 0.62 * u, 0), cabinGeo = new RoundedBoxGeometry(2.2 * u, 0.6 * u, 1.55 * u, 2, 0.2 * u).translate(-0.2 * u, 1.22 * u, 0);
  const wheels = []; for (const fx of [-1.35, 1.35]) for (const sz of [-0.8, 0.8]) wheels.push(new THREE.CylinderGeometry(0.32 * u, 0.32 * u, 0.22 * u, 10).rotateX(Math.PI / 2).translate(fx * u, 0.32 * u, sz * u));
  const VK = voitKit(u, true); T.mod = null;
  T.body = new THREE.InstancedMesh(bodyGeo, new THREE.MeshPhysicalMaterial({ roughness: 0.32, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.15 }), n); T.cabin = new THREE.InstancedMesh(cabinGeo, new THREE.MeshPhysicalMaterial({ color: 0x1a2028, roughness: 0.08, metalness: 0.2, clearcoat: 1 }), n); T.wheel = new THREE.InstancedMesh(mergeGeometries(wheels, false), flat(0x15171a, 0.8), n);
  T.cars = []; for (let i = 0; i < n; i++) { T.cars.push({ i, d: -1, s: 0, v: 0, lat: 0, latT: 0, next: -1, prev: -1, hold: -1, left: false, stopT: 0, wait: 0, ask: false, vt: 99, di: -1, yaw: null, on: false, stuck: 0, vm: 0.85 + Math.random() * 0.25, x: 0, z: 0, hx: 1, hz: 0 }); T.body.setColorAt(i, _fc.set(CAR_COLORS[(Math.random() * CAR_COLORS.length) | 0])); }
  for (const m of [T.body, T.cabin, T.wheel]) { m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; T.g.add(m); for (let i = 0; i < n; i++) m.setMatrixAt(i, _tr0); } T.body.instanceColor.needsUpdate = true;
  if (VK) {                                                                             // real cars: each car of the traffic is one of the four models, in one of the ten paints
    for (const m of [T.body, T.cabin, T.wheel]) m.visible = false;
    const per = Math.ceil(n / VK.geos.length);                                          // car i is instance floor(i / K) of model i % K (traficPut): each mesh holds its own cars only, not n places of which three in four stayed empty
    T.mod = VK.geos.map((geo) => { const im = new THREE.InstancedMesh(geo, VK.mat, per); for (let i = 0; i < per; i++) { im.setMatrixAt(i, _tr0); im.setColorAt(i, _fc.setRGB((Math.random() * voit.n) | 0, 0, 0)); } im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; T.g.add(im); return im; });
  }
  T.meshes = T.mod || [T.body, T.cabin, T.wheel];
}
/* a car's matrix into its instanced mesh; the mesh is marked when a value really changed, and sent to the card only then (traficFlush):
   at pause nothing is sent */
function traficSet(im, k, m) { const a = im.instanceMatrix.array, e = m.elements, o = k * 16; let ch = false; for (let j = 0; j < 16; j++) { const v = Math.fround(e[j]); if (a[o + j] !== v) ch = true; a[o + j] = v; } if (ch) im.userData.moved = true; }
function traficPut(i, m) { const T = trafic, M = T.mod; if (M) { const K = M.length; traficSet(M[i % K], (i / K) | 0, m); } else { traficSet(T.body, i, m); traficSet(T.cabin, i, m); traficSet(T.wheel, i, m); } }
function traficFlush() { const L = trafic.meshes; for (let k = 0; k < L.length; k++) { const m = L[k]; if (m.userData.moved) { m.userData.moved = false; m.instanceMatrix.needsUpdate = true; } } }
function traficLeave() { const T = trafic; if (T.g) { disposeTree(T.g); scene.remove(T.g); } dropColliders(T.boxes); if (T.net) { for (const L of T.net.occ) L.length = 0; for (const n of T.net.nodes) { n.occ = 0; n.from = -1; n.grp = -1; n.nl = 0; n.starve = -1; } } T.g = null; T.cars = []; }
/* buses and trams on the way: their boxes this frame (from their instanced meshes), x, z, direction, half length, half width (metres) */
function trafObstacles(S) {
  const T = trafic, r2 = (TRAFIC.near / S) ** 2; let n = 0;
  if (bus.mesh && bus.root && bus.root.visible !== false) n = trafObsAdd(bus.mesh, BUS.L / 2, BUS.W / 2, n, r2);
  if (tram.cab) { n = trafObsAdd(tram.cab, 3.6, TRAM.wid / 2, n, r2); n = trafObsAdd(tram.mid, 2.9, TRAM.wid / 2, n, r2); }
  T.nobs = n;
}
function trafObsAdd(m, hl, hw, n, r2) {
  if (!m || !m.visible) return n; const O = trafic.obs, cam = camera.position, a = m.instanceMatrix.array;
  for (let i = 0; i < m.count && n < 96; i++) { const o = i * 16, sx = Math.hypot(a[o], a[o + 2]); if (sx < 1e-6) continue; const x = a[o + 12], z = a[o + 14], dx = x - cam.x, dz = z - cam.z; if (dx * dx + dz * dz > r2) continue;
    O[n * 6] = x; O[n * 6 + 1] = z; O[n * 6 + 2] = a[o] / sx; O[n * 6 + 3] = a[o + 2] / sx; O[n * 6 + 4] = hl; O[n * 6 + 5] = hw; n++; }
  return n;
}
/* free metres ahead of a point along a heading, among the cars of the traffic (buses and trams ask before moving on) */
function traficAhead(x, z, hx, hz, halfW, range) {
  const T = trafic, N = T.net; if (!N || !T.cars.length) return 1e9; const S = N.S; let best = 1e9;
  for (const c of T.cars) { if (!c.on || c.hx * hx + c.hz * hz < 0.3) continue; const dx = (c.x - x) * S, dz = (c.z - z) * S, f = dx * hx + dz * hz; if (f <= 0 || f > range) continue; if (Math.abs(-dx * hz + dz * hx) < halfW + TRAFIC.W / 2 + 0.1 && f - TRAFIC.L / 2 < best) best = f - TRAFIC.L / 2; }
  return best;
}
function trafIdm(v, v0, gap, dv) { const ss = TRAFIC.s0 + Math.max(0, v * TRAFIC.Th + v * dv / 4.08); return TRAFIC.A * (1 - (v / Math.max(0.3, v0)) ** 4 - (ss / Math.max(0.05, gap)) ** 2); }
function trafPhase(n, t) { const P = TRAFIC.green + TRAFIC.clear, q = (t + n.ph) % (2 * P); return q < TRAFIC.green ? 0 : q < P ? -1 : q < P + TRAFIC.green ? 1 : -1; }
function trafMayGo(N, c, now) {                                               // may the car enter the junction at the end of its street
  const d = c.d, n = N.nodes[N.jr[N.dTo[d]]], cars = trafic.cars, left = c.next >= 0 && trafTurn(N, d, c.next) < -0.5;
  if (n.starve >= 0 && n.starve !== d) return false;
  if (n.sig) { const g = trafPhase(n, now); if (g !== N.dGrp[d]) return false; if (n.occ > 0 && n.from !== d && (n.cs > 1 || n.grp !== N.dGrp[d] || n.nl > 0 || left)) return false; }
  else {
    if (n.occ > 0 && n.from !== d) return false;
    if (N.dRank[d] < n.maxRank || N.dStop[d]) { if (c.stopT < 0.6) return false;            // a smaller street, a stop, a give way: stop first, then nothing must come on a bigger one
      for (const o of n.cin) { if (o === d || (N.dRank[o] <= N.dRank[d] && !N.dStop[d])) continue; for (const j of N.occ[o]) { const q = cars[j], rem = N.dLen[o] - q.s; if (rem < 30 && (q.v > 0.5 || rem < N.rE[o] + 9)) return false; } } }
  }
  if (c.next >= 0) for (const j of N.occ[c.next]) if (cars[j].s < N.rS[c.next] + TRAFIC.L + 3) return false;      // room for it on the street it takes
  return true;
}
function trafGrant(N, c) { trafRelease(N, c); const n = N.nodes[N.jr[N.dTo[c.d]]]; n.occ++; if (n.from < 0) { n.from = c.d; n.grp = N.dGrp[c.d]; } c.left = c.next >= 0 && trafTurn(N, c.d, c.next) < -0.5; if (c.left) n.nl++; c.hold = N.jr[N.dTo[c.d]]; c.holdD = c.d; if (n.starve === c.d) n.starve = -1; }
function trafPose(N, c, o) {                                                  // where the car is drawn: on its lane, or on the curve through a junction
  const d = c.d, L = N.dLen[d], rs = N.rS[d], re = N.rE[d];
  if (c.s < rs && c.prev >= 0) { const p = c.prev, ra = N.rE[p]; trafAt(N, p, N.dLen[p] - ra, c.lat, _tfA); trafAt(N, d, rs, c.lat, _tfB); return trafCurve(_tfA, _tfB, (ra + c.s) / (ra + rs), o); }
  if (c.s > L - re && c.next >= 0) { const q = c.next, rb = N.rS[q]; trafAt(N, d, L - re, c.lat, _tfA); trafAt(N, q, rb, c.lat, _tfB); return trafCurve(_tfA, _tfB, (c.s - (L - re)) / (re + rb), o); }
  return trafAt(N, d, c.s, c.lat, o);
}
function trafCurve(A, B, t, o) {                                              // a quadratic curve from A to B, tangent to both directions
  t = t < 0 ? 0 : t > 1 ? 1 : t; const det = A.tx * B.tz - A.tz * B.tx, dx = B.x - A.x, dz = B.z - A.z; let px = (A.x + B.x) / 2, pz = (A.z + B.z) / 2;
  if (Math.abs(det) > 0.15) { const al = (dx * B.tz - dz * B.tx) / det, be = (A.tx * dz - A.tz * dx) / det, D = Math.hypot(dx, dz); if (al > 0 && be > 0 && al < 2 * D && be < 2 * D) { px = A.x + A.tx * al; pz = A.z + A.tz * al; } }
  const a = (1 - t) * (1 - t), b = 2 * t * (1 - t), cc = t * t; o.x = a * A.x + b * px + cc * B.x; o.z = a * A.z + b * pz + cc * B.z;
  let tx = 2 * (1 - t) * (px - A.x) + 2 * t * (B.x - px), tz = 2 * (1 - t) * (pz - A.z) + 2 * t * (B.z - pz); const l = Math.hypot(tx, tz); if (l < 1e-9) { tx = B.tx; tz = B.tz; } else { tx /= l; tz /= l; } o.tx = tx; o.tz = tz; return o;
}
function updateTrafic(dt) {
  vieUpdate(dt); voilesUpdate(dt);                                            // the walkers and the sails (43-vie.js)
  const T = trafic, on = world.city && !world.monde && world.cityId === 'global' && city.data && city.col, key = on ? world.cityId : '';
  if (key !== T.key) { T.key = key; traficLeave(); } if (!key) return;
  if (!T.data) { if (!T.failed) traficLoad(); return; }
  const N = traficNet(city.col.S); if (!N) return;
  if (!T.g) { traficBuild(); T.first = true; }
  if (vrec.play) { vrecTrafic(); return; }                                      // the replay: the cars where the flight saw them, the simulation left as it was (54-replay-vehicules.js)
  const S = N.S, u = 1 / S, step = Math.min(dt, 0.1), moving = game.state === 'play' || game.state === 'menu', cam = camera.position, far2 = (TRAFIC.far * u) ** 2, now = (T.t += moving ? step : 0); let bi = 0;
  camera.updateMatrixWorld(); _tPM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); T.fr.setFromProjectionMatrix(_tPM);
  trafObstacles(S); const O = T.obs, cars = T.cars;
  for (const c of cars) if (!c.on && (T.first || (moving && Math.random() < step * 0.5))) traficPlace(N, c, T.first);
  T.first = false;
  if (moving) for (const c of cars) {                                         // starved approaches: the one kept waiting longest goes next
    if (!c.on || c.d < 0 || !c.ask) continue; const n = N.nodes[N.jr[N.dTo[c.d]]]; if (c.wait > TRAFIC.starve && n.starve < 0) n.starve = c.d; }
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i]; if (!c.on) { traficPut(i, _tr0); continue; }
    const g = traficGround(c.di); if (!g) { trafOff(N, c); traficPut(i, _tr0); continue; }
    if (moving) {
      const d = c.d, e = N.E[d >> 1], L = N.dLen[d], rem = L - c.s, B = N.nodes[N.dTo[d]], J = N.nodes[N.jr[N.dTo[d]]], ctl = B.deg >= 3 && (B.inn.length >= 2 || J.cs > 1) && c.hold !== N.jr[N.dTo[d]];
      let v0 = e.vmax * c.vm; if (c.vt < v0 && rem > N.rE[d]) v0 = Math.min(v0, Math.sqrt(c.vt * c.vt + 2 * 1.8 * (rem - N.rE[d])));
      else if (c.vt < v0) v0 = c.vt;
      if (c.s < N.rS[d] && c.prev >= 0) v0 = Math.min(v0, Math.max(c.vt, 4));
      let acc = trafIdm(c.v, v0, 1e9, 0), lim = 1e9;
      for (const j of N.occ[d]) { if (j === i) continue; const q = cars[j]; if (q.s <= c.s || Math.abs(q.lat - c.lat) > 1.9) continue; const gap = q.s - c.s - TRAFIC.L; acc = Math.min(acc, trafIdm(c.v, v0, gap, c.v - q.v)); lim = Math.min(lim, q.s - TRAFIC.L - 0.4); }
      if (c.next >= 0 && rem < 70) for (const j of N.occ[c.next]) { const q = cars[j], gap = rem + q.s - TRAFIC.L; acc = Math.min(acc, trafIdm(c.v, v0, gap, c.v - q.v)); }
      if (rem < 30) for (const o of B.out) { if (o === c.next) continue; for (const j of N.occ[o]) { const q = cars[j]; if (q.prev !== d || q.s > N.rS[o] + TRAFIC.L) continue; const gap = rem + q.s - TRAFIC.L; acc = Math.min(acc, trafIdm(c.v, v0, gap, c.v - q.v)); if (gap < 0.5) lim = Math.min(lim, c.s); } }      // the car ahead that has just turned off through the junction
      if (e.xo && rem > 0) { const rev = d & 1; for (let k = 0; k < e.xs.length; k++) { if (!e.xo[k]) continue; const xs = rev ? L - e.xs[k] : e.xs[k], gap = xs - c.s - TRAFIC.L / 2 - 1.2; if (xs - c.s < -1 || gap > 45) continue; acc = Math.min(acc, trafIdm(c.v, v0, Math.max(0.05, gap), c.v)); if (gap > -1) lim = Math.min(lim, xs - TRAFIC.L / 2 - 1); } }
      c.ask = false;
      if (ctl) { const line = L - N.rE[d], gap = line - c.s - TRAFIC.L / 2;
        if (gap < Math.max(14, c.v * c.v / 3 + 6)) { c.ask = true; if (c.v < 0.8 && gap < 4) c.stopT += step; else c.stopT = 0;
          if (trafMayGo(N, c, now) || c.wait > 45) trafGrant(N, c); else { c.wait += step; acc = Math.min(acc, trafIdm(c.v, v0, Math.max(0.05, gap), c.v)); lim = Math.min(lim, line - TRAFIC.L / 2); } } }
      if (T.nobs) { trafPose(N, c, _tfC); const hx = _tfC.tx, hz = _tfC.tz; for (let k = 0; k < T.nobs; k++) { const dx = (O[k * 6] - _tfC.x) * S, dz = (O[k * 6 + 1] - _tfC.z) * S, f = dx * hx + dz * hz; if (f <= 0 || f > 35) continue;
        const ax = O[k * 6 + 2], az = O[k * 6 + 3]; if (O[k * 6 + 4] > 4 && ax * hx + az * hz < -0.3) continue; const lat = Math.abs(-dx * hz + dz * hx), w = O[k * 6 + 5] * Math.abs(ax * hx + az * hz) + O[k * 6 + 4] * Math.abs(-az * hx + ax * hz), l = O[k * 6 + 4] * Math.abs(ax * hx + az * hz) + O[k * 6 + 5] * Math.abs(-az * hx + ax * hz);
        if (lat < w + TRAFIC.W / 2 + 0.15) acc = Math.min(acc, trafIdm(c.v, v0, Math.max(0.05, f - l - TRAFIC.L / 2), c.v)); } }
      acc = clamp(acc, -9, TRAFIC.A); c.v = Math.max(0, c.v + acc * step); let ns = c.s + c.v * step; if (ns > lim) { ns = Math.max(c.s, lim); c.v = Math.min(c.v, 0.5); } c.s = ns;
      if (c.v < 0.3) c.stuck += step; else c.stuck = 0;
      if (Math.abs(c.latT - c.lat) > 0.01) { let free = true; for (const j of N.occ[d]) { if (j === i) continue; const q = cars[j]; if (Math.abs(q.s - c.s) < TRAFIC.L + 2 && Math.abs(q.lat - c.latT) < 1.9) { free = false; break; } } if (free) c.lat += clamp(c.latT - c.lat, -0.9 * step, 0.9 * step); }
      if (c.hold >= 0 && c.d !== c.holdD && !N.jIn[c.d] && c.s > N.rS[c.d] + TRAFIC.L / 2 + 0.5) trafRelease(N, c);
      if (c.s >= L) {                                                          // onto the next street
        if (c.next < 0) { trafOff(N, c); traficPut(i, _tr0); continue; }
        const nx = c.next, over = c.s - L; if (ctl) trafGrant(N, c); c.prev = d; trafEnter(N, c, nx, Math.min(over, N.dLen[nx] - 0.1)); c.lat = clamp(c.lat, -9, 9);
      }
    }
    trafPose(N, c, _tfC); const x = _tfC.x, z = _tfC.z, cdx = x - cam.x, cdz = z - cam.z;
    if (cdx * cdx + cdz * cdz > far2 || (c.stuck > 60 && cdx * cdx + cdz * cdz > (TRAFIC.hide * u) ** 2)) { trafOff(N, c); traficPut(i, _tr0); continue; }
    const head = Math.atan2(-_tfC.tz, _tfC.tx); if (c.yaw === null) c.yaw = head; let dy = head - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.yaw += dy * Math.min(1, step * 9);
    c.x = x; c.z = z; c.hx = Math.cos(c.yaw); c.hz = -Math.sin(c.yaw);
    const y = g[0].groundAt(x - g[1].x, z - g[1].z) + g[1].y; _fm.compose(_fp.set(x, y, z), _fq.setFromEuler(_fe.set(0, c.yaw, 0)), _fs); traficPut(i, _fm);
    if (bi < 12 && Math.abs(x - drone.pos.x) < 30 * u && Math.abs(z - drone.pos.z) < 30 * u) { let bx = T.boxes[bi]; if (!bx) { bx = T.boxes[bi] = { min: [0, 0, 0], max: [0, 0, 0], dogIgnore: true }; world.colliders.push(bx); } bi++; setObb(bx, x, z, y + 0.05 * u, y + 1.42 * u, 1.98 * u, 0.85 * u, Math.cos(c.yaw), -Math.sin(c.yaw)); }
  }
  keepColliders(T.boxes); for (let k = bi; k < T.boxes.length; k++) { T.boxes[k].min[1] = -9999; T.boxes[k].max[1] = -9998; }
  traficFlush();
}
/* parked cars (07-city.js): on the asphalt of a car street only, along its edge, clear of its moving lanes; x, z in game units of the level.
   The car is moved to 1 m inside the edge of the asphalt the ground shows (the kerb strip); null: no car here (a pedestrian street, a
   square, a private yard, or no room beside the lanes). */
function traficPark(x, z, S) {
  const N = traficNet(S); if (!N) return [x, z]; const u = 1 / S, cell = 10 * u, kx = Math.floor(x / cell), kz = Math.floor(z / cell); let best = null, bd = 1e9, fx = 0, fz = 0, ux = 0, uz = 0;
  for (let ax = kx - 1; ax <= kx + 1; ax++) for (let az = kz - 1; az <= kz + 1; az++) { const L = N.seg.get(ax * 65536 + az); if (!L) continue;
    for (let k = 0; k < L.length; k += 2) { const e = N.E[L[k]], q = L[k + 1], P = e.pts, x0 = P[q], z0 = P[q + 1], ex = P[q + 2] - x0, ez = P[q + 3] - z0, l2 = ex * ex + ez * ez || 1e-12, t = clamp(((x - x0) * ex + (z - z0) * ez) / l2, 0, 1), px = x0 + ex * t, pz = z0 + ez * t, dd = Math.hypot(x - px, z - pz) * S;
      if (dd < bd) { bd = dd; best = e; fx = px; fz = pz; const l = Math.sqrt(l2); ux = ex / l; uz = ez / l; } } }
  if (!best || bd > best.hw + 0.5) return null;
  const n = best.dir === 3 ? best.lf : best.lf, outer = best.dir === 3 ? (n < 2 ? clamp(best.hw * 0.28, 0.95, 1.6) : Math.max(0.95, Math.min(3.2, best.hw / n) * (n - 0.5))) : (n - 1) / 2 * Math.min(3.3, 2 * best.hw / n), off = best.hw - 1.0;
  if (off - TRAFIC.W / 2 < outer + TRAFIC.W / 2 + 0.1) return null;
  const sd = (-uz * (x - fx) + ux * (z - fz)) >= 0 ? 1 : -1; return [fx - uz * sd * off * u, fz + ux * sd * off * u];
}
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { traficLoad, traficNet, traficPark, trafAt, trafPose, traficAhead }); });
