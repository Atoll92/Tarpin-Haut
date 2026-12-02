/* ------------------------------------------------------------------ cars in traffic
   Most of the cars that used to sit along the kerbs of Marseille global now drive. A pool of cars lives on the street network of the
   active district, round the camera: each follows its street on the right, slows for the junction at its end, takes one of the streets
   that meet there (it only turns back in a dead end), and is moved somewhere else out of sight once the camera has left it far behind.
   The network is the district's own (BD TOPO sections end at junctions, so their ends are the nodes); it carries no one-way data, so
   every street runs both ways here. Same body, glasshouse and wheels as the parked cars, until real models replace both. */
const TRAFIC = { n: LITE ? 40 : 150, near: 520, far: 720, lane: 1.5 };
const trafic = { key: '', col: null, g: null, body: null, cabin: null, wheel: null, roads: [], nodes: null, cars: [], boxes: [] };
const _fm = new THREE.Matrix4(), _fq = new THREE.Quaternion(), _fe = new THREE.Euler(), _fp = new V3(), _fs = new V3(1, 1, 1), _fc = new THREE.Color(), _tOpt = [];
function traficNet() {                                                       // the streets of the active district as a graph (scene units, district axes)
  const T = trafic, S = city.col.S, snap = 3 / S, key = (p) => Math.round(p[0] / snap) + ':' + Math.round(p[1] / snap); T.roads = []; T.nodes = new Map();
  for (const r of city.data.head.roads || []) { if (!(r.w >= 5.5) || r.pts.length < 2) continue; const cum = [0]; for (let k = 1; k < r.pts.length; k++) cum.push(cum[k - 1] + Math.hypot(r.pts[k][0] - r.pts[k - 1][0], r.pts[k][1] - r.pts[k - 1][1]));
    const len = cum[cum.length - 1]; if (len < 8 / S) continue; const R = { p: r.pts, cum, len, w: r.w, a: key(r.pts[0]), b: key(r.pts[r.pts.length - 1]), mid: r.pts[r.pts.length >> 1] }, i = T.roads.push(R) - 1;
    for (const [k, end] of [[R.a, 0], [R.b, 1]]) { let l = T.nodes.get(k); if (!l) T.nodes.set(k, l = []); l.push(i, end); } }
}
function traficPlace(c, first) {                                             // put a car on a street round the camera: anywhere at first, later only out of the foreground
  const T = trafic, S = city.col.S, o = city.off, cx = camera.position.x - o.x, cz = camera.position.z - o.z, lo = first ? 0 : 300 / S, hi = TRAFIC.near / S;
  for (let t = 0; t < 16; t++) { const i = (Math.random() * T.roads.length) | 0, R = T.roads[i], d = Math.hypot(R.mid[0] - cx, R.mid[1] - cz); if (d < lo || d > hi) continue;
    c.r = i; c.dir = Math.random() < 0.5 ? 1 : -1; c.s = Math.random() * R.len; c.v = 0; c.yaw = null; c.on = true; return; }
  c.on = false;
}
function traficBuild() {
  const T = trafic, S = city.col.S, u = 1 / S, n = TRAFIC.n; T.g = new THREE.Group(); scene.add(T.g);
  const bodyGeo = new RoundedBoxGeometry(4.1 * u, 0.75 * u, 1.75 * u, 2, 0.18 * u).translate(0, 0.62 * u, 0), cabinGeo = new RoundedBoxGeometry(2.2 * u, 0.6 * u, 1.55 * u, 2, 0.2 * u).translate(-0.2 * u, 1.22 * u, 0);
  const wheels = []; for (const fx of [-1.35, 1.35]) for (const sz of [-0.8, 0.8]) wheels.push(new THREE.CylinderGeometry(0.32 * u, 0.32 * u, 0.22 * u, 10).rotateX(Math.PI / 2).translate(fx * u, 0.32 * u, sz * u));
  const VK = voitKit(u, true); T.mod = null;
  T.body = new THREE.InstancedMesh(bodyGeo, new THREE.MeshPhysicalMaterial({ roughness: 0.32, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.15 }), n); T.cabin = new THREE.InstancedMesh(cabinGeo, new THREE.MeshPhysicalMaterial({ color: 0x1a2028, roughness: 0.08, metalness: 0.2, clearcoat: 1 }), n); T.wheel = new THREE.InstancedMesh(mergeGeometries(wheels, false), flat(0x15171a, 0.8), n);
  T.cars = []; for (let i = 0; i < n; i++) { T.cars.push({ r: 0, dir: 1, s: 0, v: 0, yaw: null, on: false, vm: 0.85 + Math.random() * 0.3 }); T.body.setColorAt(i, _fc.set(CAR_COLORS[(Math.random() * CAR_COLORS.length) | 0])); }
  for (const m of [T.body, T.cabin, T.wheel]) { m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; T.g.add(m); } T.body.instanceColor.needsUpdate = true;
  if (VK) {                                                                             // real cars: each car of the traffic is one of the four models, in one of the ten paints
    for (const m of [T.body, T.cabin, T.wheel]) { m.visible = false; for (let i = 0; i < n; i++) m.setMatrixAt(i, _tr0); }
    T.mod = VK.geos.map((geo) => { const im = new THREE.InstancedMesh(geo, VK.mat, n); for (let i = 0; i < n; i++) { im.setMatrixAt(i, _tr0); im.setColorAt(i, _fc.setRGB((Math.random() * voit.n) | 0, 0, 0)); } im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; T.g.add(im); return im; });
  }
}
function traficPut(i, m) { const T = trafic; if (T.mod) T.mod[i % T.mod.length].setMatrixAt(i, m); else { T.body.setMatrixAt(i, m); T.cabin.setMatrixAt(i, m); T.wheel.setMatrixAt(i, m); } }
function traficLeave() { const T = trafic; if (T.g) { disposeTree(T.g); scene.remove(T.g); } dropColliders(T.boxes); T.g = null; T.col = null; T.cars = []; T.roads = []; }
function updateTrafic(dt) {
  vieUpdate(dt); voilesUpdate(dt);                                            // the walkers and the sails (43-vie.js)
  const T = trafic, on = world.city && !world.monde && world.cityId === 'global' && city.data && city.col, key = on ? world.cityId : '';
  if (key !== T.key) { T.key = key; traficLeave(); } if (!key) return;
  if (!T.g) traficBuild();
  if (T.col !== city.col) { T.col = city.col; traficNet(); for (const c of T.cars) traficPlace(c, true); }                 // another district became the active one: its streets, and the cars start again on them
  if (!T.roads.length) return;
  const S = city.col.S, u = 1 / S, o = city.off, step = Math.min(dt, 0.1), moving = game.state === 'play' || game.state === 'replay' || game.state === 'menu', cam = camera.position, far2 = (TRAFIC.far * u) * (TRAFIC.far * u); let bi = 0;
  for (let i = 0; i < T.cars.length; i++) {
    const c = T.cars[i];
    if (!c.on) { if (moving && Math.random() < step * 0.5) traficPlace(c, false); if (!c.on) { traficPut(i, _tr0); continue; } }
    let R = T.roads[c.r];
    if (moving) { const end = c.dir > 0 ? R.len - c.s : c.s, vmax = (R.w >= 9 ? 10 : 6.8) * c.vm, want = Math.min(vmax, 2.2 + end * S * 0.4); c.v += clamp(want - c.v, -4 * step, 1.8 * step); c.s += c.dir * c.v * u * step;
      if (c.s <= 0 || c.s >= R.len) { const l = T.nodes.get(c.dir > 0 ? R.b : R.a); _tOpt.length = 0; if (l) for (let k = 0; k < l.length; k += 2) if (l[k] !== c.r) _tOpt.push(k);
        if (_tOpt.length) { const k = _tOpt[(Math.random() * _tOpt.length) | 0]; c.r = l[k]; R = T.roads[c.r]; c.dir = l[k + 1] ? -1 : 1; c.s = c.dir > 0 ? 0 : R.len; } else { c.dir = -c.dir; c.s = clamp(c.s, 0, R.len); } } }
    let k = 1; while (k < R.cum.length - 1 && R.cum[k] < c.s) k++; const a = R.p[k - 1], b = R.p[k], sl = R.cum[k] - R.cum[k - 1] || 1e-6, t = clamp((c.s - R.cum[k - 1]) / sl, 0, 1), tx = (b[0] - a[0]) / sl * c.dir, tz = (b[1] - a[1]) / sl * c.dir, ln = (R.w >= 7 ? TRAFIC.lane : 0.75) * u;
    const lx = a[0] + (b[0] - a[0]) * t - tz * ln, lz = a[1] + (b[1] - a[1]) * t + tx * ln, x = lx + o.x, z = lz + o.z;
    const cdx = x - cam.x, cdz = z - cam.z;
    if (cdx * cdx + cdz * cdz > far2) { c.on = false; traficPut(i, _tr0); continue; }
    const head = Math.atan2(-tz, tx); if (c.yaw === null) c.yaw = head; let dy = head - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.yaw += dy * Math.min(1, step * 5);
    const y = city.col.groundAt(lx, lz) + o.y; _fm.compose(_fp.set(x, y, z), _fq.setFromEuler(_fe.set(0, c.yaw, 0)), _fs); traficPut(i, _fm);
    if (bi < 12 && Math.abs(x - drone.pos.x) < 30 * u && Math.abs(z - drone.pos.z) < 30 * u) { let bx = T.boxes[bi]; if (!bx) { bx = T.boxes[bi] = { min: [0, 0, 0], max: [0, 0, 0], dogIgnore: true }; world.colliders.push(bx); } bi++; setObb(bx, x, z, y + 0.05 * u, y + 1.42 * u, 1.98 * u, 0.85 * u, Math.cos(c.yaw), -Math.sin(c.yaw)); }
  }
  keepColliders(T.boxes); for (let k = bi; k < T.boxes.length; k++) { T.boxes[k].min[1] = -9999; T.boxes[k].max[1] = -9998; }
  for (const m of T.mod || [T.body, T.cabin, T.wheel]) m.instanceMatrix.needsUpdate = true;
}
