/* ------------------------------------------------------------------ the buses of the RTM
   Forty lines cross the map. Their routes, stops and weekday daytime headways come from the timetable feed the Métropole publishes
   (GTFS, transport.data.gouv.fr; levels/global/bus.json, built by tools/pipeline/bus/mkbus.py): for each line and direction, the stretch
   of the route that lies on the map. A bus enters at one end, keeps to the right of the route's line, slows in the bends, stops twelve
   seconds at each stop and leaves at the other end; the next one follows a headway later. Standard 12 m buses in the orange livery of
   the network. They share the path machinery of the trams (27-tram.js). Marseille global only. */
const BUS = { url: 'levels/global/bus.json', ms: 3, vmax: 10.5, acc: 1.0, brk: 1.3, dwell: 12, L: 12, W: 2.55, H: 3.05, side: 1.7 };
const bus = { key: '', data: null, loading: false, failed: false, root: null, lines: [], mesh: null, mat: null, seen: [], t: 0, boxes: [], n: 0, job: null };
function busMaterial() {
  const sheet = (lit) => { const c = newCanvas(1024, 512), x = c.getContext('2d'), W = 512, H = 512, O = '#f0641e';
    x.fillStyle = lit ? '#000' : O; x.fillRect(0, 0, 1024, 512);
    if (!lit) { x.fillStyle = '#f4f2ec'; x.fillRect(0, 0, W, H * 0.07);                                                                                    // the white edge of the roof
      x.fillStyle = '#f4f2ec'; x.beginPath(); x.moveTo(W * 0.74, H * 0.9); x.lineTo(W * 0.80, H * 0.58); x.lineTo(W * 0.835, H * 0.58); x.lineTo(W * 0.775, H * 0.9); x.fill();      // the white and yellow strokes behind the front wheel
      x.fillStyle = '#f7c21a'; x.beginPath(); x.moveTo(W * 0.785, H * 0.9); x.lineTo(W * 0.845, H * 0.58); x.lineTo(W * 0.865, H * 0.58); x.lineTo(W * 0.805, H * 0.9); x.fill();
      x.fillStyle = '#f4f2ec'; x.fillRect(0, H * 0.6, W * 0.2, H * 0.3); x.fillStyle = O; for (const v of [0.66, 0.74, 0.82]) x.fillRect(0, H * v, W * 0.2, H * 0.03);                 // the white tail with its orange lines
      x.fillStyle = '#23272c'; x.fillRect(0, H * 0.9, W, H * 0.1); for (const u of [0.22, 0.78]) { x.fillStyle = '#15171a'; x.beginPath(); x.arc(W * u, H * 0.89, H * 0.105, 0, 7); x.fill(); x.fillStyle = '#8b9096'; x.beginPath(); x.arc(W * u, H * 0.89, H * 0.045, 0, 7); x.fill(); } }
    x.fillStyle = lit ? '#ffe6bd' : '#141b21'; x.fillRect(W * 0.03, H * 0.13, W * 0.945, H * 0.4);                                                         // the glass
    for (const u of [0.1, 0.5, 0.9]) { x.fillStyle = lit ? '#fff0d2' : '#182027'; x.fillRect(W * (u - 0.055), H * 0.13, W * 0.11, H * 0.74); if (!lit) { x.strokeStyle = '#2f3840'; x.lineWidth = 3; x.strokeRect(W * (u - 0.055), H * 0.13, W * 0.11, H * 0.74); x.fillStyle = '#2f3840'; x.fillRect(W * u - 1.5, H * 0.13, 3, H * 0.74); } }
    if (!lit) { x.fillStyle = '#2a3138'; for (const u of [0.29, 0.4, 0.62, 0.73]) x.fillRect(W * u, H * 0.13, 4, H * 0.4); }
    // top right: the roof; bottom right: the face (left) and the back (right)
    x.fillStyle = lit ? '#000' : '#f1efe9'; x.fillRect(W, 0, W, 256); if (!lit) { x.fillStyle = '#c9ccce'; x.fillRect(W + 90, 70, 150, 116); x.fillRect(W + 300, 86, 120, 84); }
    const fx = W, bx = W + 256, y0 = 256;
    x.fillStyle = lit ? '#000' : O; x.fillRect(fx, y0, 512, 256);
    x.fillStyle = lit ? '#2b2518' : '#10161b'; x.fillRect(fx + 10, y0 + 34, 236, 128); x.fillStyle = lit ? '#ffb53a' : '#2a2110'; x.fillRect(fx + 22, y0 + 8, 212, 24); if (!lit) { x.fillStyle = '#ffb53a'; x.font = '700 20px Barlow, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('MARSEILLE', fx + 128, y0 + 21); }
    x.fillStyle = lit ? '#fff6d8' : '#f3f1ea'; for (const hx of [30, 226]) { x.beginPath(); x.arc(fx + hx, y0 + 196, 15, 0, 7); x.fill(); } if (!lit) { x.fillStyle = '#23272c'; x.fillRect(fx, y0 + 232, 256, 24); }
    x.fillStyle = lit ? '#231d12' : '#10161b'; x.fillRect(bx + 18, y0 + 26, 220, 96); x.fillStyle = lit ? '#ff3a2a' : '#8a1c14'; for (const hx of [14, 226]) x.fillRect(bx + hx, y0 + 140, 16, 60); if (!lit) { x.fillStyle = '#23272c'; x.fillRect(bx, y0 + 232, 256, 24); }
    const t = toTex(c, true, false); t.anisotropy = ANISO; return t; };
  return new THREE.MeshStandardMaterial({ map: sheet(false), emissiveMap: sheet(true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.4, metalness: 0.15 });
}
function busGeo(u) {
  const g = new THREE.BoxGeometry(BUS.L * u, BUS.H * u, BUS.W * u), uv = g.attributes.uv, p = g.attributes.position;
  const map = (f, u0, v0, u1, v1, flip) => { for (let k = 0; k < 4; k++) { const i = f * 4 + k, a = flip ? 1 - uv.getX(i) : uv.getX(i); uv.setXY(i, u0 + a * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); } };
  map(0, 0.5, 0, 0.75, 0.5); map(1, 0.75, 0, 1, 0.5); map(2, 0.5, 0.5, 1, 1); map(3, 0.5, 0.01, 0.52, 0.03); map(4, 0, 0, 0.5, 1); map(5, 0, 0, 0.5, 1, true);
  for (let i = 0; i < p.count; i++) if (p.getX(i) > 0 && p.getY(i) > 0) p.setX(i, p.getX(i) - 0.35 * u);                                                  // the windscreen leans back a little
  g.translate(0, (0.28 + BUS.H / 2) * u, 0); g.computeVertexNormals(); return g;
}
function busBuild() {
  const T = bus, S = city.col.S, u = 1 / S, root = T.root = new THREE.Group(); scene.add(root); T.lines = []; T.seen = []; let n = 0;
  for (const Ld of T.data.lines) { if (!Ld.p || Ld.p.length < 4) continue; const P = tramResample(Ld.p, S, TRAM.step); P.Y = new Float32Array(P.n).fill(NaN); P.Ys = new Float32Array(P.n).fill(NaN); P.own = new Int8Array(P.n).fill(-1); P.tun = new Uint8Array(P.n); P.ref = Ld.ref;
    P.v = new Float32Array(P.n).fill(BUS.vmax); for (let k = 3; k < P.n - 3; k++) { const a = Math.atan2(P.Z[k] - P.Z[k - 3], P.X[k] - P.X[k - 3]), b = Math.atan2(P.Z[k + 3] - P.Z[k], P.X[k + 3] - P.X[k]); let d = Math.abs(b - a); if (d > Math.PI) d = 2 * Math.PI - d; P.v[k] = clamp(Math.sqrt(1.4 * (d > 1e-4 ? 3 * TRAM.step / d : 1e9)), 2.8, BUS.vmax); }
    for (let k = P.n - 2; k >= 0; k--) P.v[k] = Math.min(P.v[k], Math.sqrt(P.v[k + 1] * P.v[k + 1] + 2 * BUS.brk * 0.8 * TRAM.step));
    P.stops = (Ld.stops || []).filter((s) => s > 12 && s < P.len - 12); P.head = Ld.headway || 600; const sp = P.head * 4.2, nb = Math.max(1, Math.round(P.len / sp)); P.cars = []; P.gap = Math.max(25, P.head * nb - P.len / 4.2);      // the wait off the map that keeps one bus per headway
    for (let i = 0; i < nb; i++) { const s = ((i + ((T.lines.length * 0.61) % 1)) / nb) * P.len; const nx = P.stops.findIndex((q) => q > s + 4); P.cars.push({ s, v: 0, wait: 0, next: nx < 0 ? P.stops.length : nx, away: false, ix: n++, P, rs: 0, rv: 0 }); }
    T.lines.push(P); }
  T.n = n; T.flat = T.lines.flatMap((P) => P.cars); T.mat = busMaterial(); T.mesh = new THREE.InstancedMesh(busGeo(u), T.mat, n); T.mesh.frustumCulled = false; T.mesh.castShadow = true; T.mesh.receiveShadow = true; for (let i = 0; i < n; i++) T.mesh.setMatrixAt(i, _tr0); root.add(T.mesh);
}
function busLeave() { const T = bus; if (T.root) { disposeTree(T.root); scene.remove(T.root); } dropColliders(T.boxes); T.root = null; T.lines = []; T.flat = null; T.mesh = null; T.seen = []; T.job = null; }
function busStart() { return transFetch(bus, BUS.url); }
function busReady() {                                                        // the lines and the buses, built once the data is there; false until then
  const T = bus, key = transOn() && !LITE ? world.cityId : '';
  if (key !== T.key) { T.key = key; busLeave(); } if (!key) return false;
  if (!T.data) { busStart(); return false; } if (!T.root) busBuild(); return true;
}
/* the heights of the routes in a district whose ground came or went: a few lines a frame (BUS.ms), each smoothed once its heights are set.
   All 88 paths at once held a frame for 17 to 34 ms. A district is finished before the next one is looked at. */
function busJobStart(i) { const T = bus, c = tramCol(i); T.seen[i] = c ? c[0] : null; T.job = { i, on: !!c, k: 0 }; }
function busJobStep(ms) {
  const T = bus, J = T.job, t0 = performance.now();
  while (J.k < T.lines.length) { const P = T.lines[J.k++]; if (tramHeights(P, J.i, J.on)) tramSmooth(P); if (J.k < T.lines.length && performance.now() - t0 >= ms) return; }
  T.job = null;
}
function updateBus(dt) {
  const T = bus; if (!busReady()) return;
  T.t -= dt; if (T.job) { if (tramToken()) busJobStep(BUS.ms); }
  else if (T.t <= 0) { const i = tramPending(T.seen); if (i < 0) T.t = 0.7; else if (tramToken()) { T.t = 0.7; busJobStart(i); busJobStep(BUS.ms); } }
  const S = city.col.S, u = 1 / S, step = Math.min(dt, 0.1), moving = game.state === 'play' || game.state === 'menu', rpv = vrec.play, cam = camera.position, hl = BUS.L / 2 - 0.4; let bi = 0;      // in the replay: where the flight saw them (54-replay-vehicules.js)
  for (const P of T.lines) for (const c of P.cars) {
    if (moving) { if (c.wait > 0) { c.wait -= step; if (c.wait <= 0 && c.away) { c.away = false; c.s = hl + 1; c.v = BUS.vmax * 0.6; c.next = 0; } }
      else { const end = c.next >= P.stops.length, tgt = end ? P.len - hl - 1 : P.stops[c.next], d = tgt - c.s, k = Math.min(P.n - 1, Math.round(c.s / TRAM.step)); let want = end ? P.v[k] : Math.min(P.v[k], Math.sqrt(2 * BUS.brk * 0.85 * Math.max(0, d - 0.25)));
        let ahead = 1e9; if (c.hx !== undefined) { ahead = traficAhead(c.px, c.pz, c.hx, c.hz, BUS.W / 2, 32) - BUS.L / 2; if (ahead < 30) want = Math.min(want, Math.sqrt(2 * BUS.brk * Math.max(0, ahead - 2.5))); }      // a car of the traffic in its way (31-trafic.js)
        c.v += clamp(want - c.v, -BUS.brk * 1.4 * step, BUS.acc * step); if (ahead < 1.5) c.v = 0; c.s += c.v * step;
        if (end ? d < 1 : (d < 0.6 && c.v < 0.5)) { if (end) { c.away = true; c.wait = P.gap; c.v = 0; } else { c.v = 0; c.s = tgt; c.wait = BUS.dwell; c.next++; } } } }
    const cs = rpv ? c.rs : c.s; if ((rpv ? !c.rv : c.away) || !tramAt(P, cs + hl, _ta2) || !tramAt(P, cs - hl, _tb2)) { T.mesh.setMatrixAt(c.ix, _tr0); continue; }
    const dx = _ta2.x - _tb2.x, dy = _ta2.y - _tb2.y, dz = _ta2.z - _tb2.z, l = Math.hypot(dx, dz) || 1; _trp.set((_ta2.x + _tb2.x) / 2 - dz / l * BUS.side * u, (_ta2.y + _tb2.y) / 2 + 0.03 * u, (_ta2.z + _tb2.z) / 2 + dx / l * BUS.side * u);
    if (cam.distanceTo(_trp) > 1300 * u) { T.mesh.setMatrixAt(c.ix, _tr0); continue; }
    _trq.setFromEuler(_tre.set(0, Math.atan2(-dz, dx), Math.atan2(dy, l), 'YZX')); _trm.compose(_trp, _trq, _trs); T.mesh.setMatrixAt(c.ix, _trm); if (rpv) continue; c.px = _trp.x; c.pz = _trp.z; c.hx = dx / l; c.hz = dz / l;
    if (bi < 10 && drone.pos.distanceTo(_trp) < 55 * u) { let b = T.boxes[bi]; if (!b) { b = T.boxes[bi] = { min: [0, 0, 0], max: [0, 0, 0], dogIgnore: true }; world.colliders.push(b); } bi++; setObb(b, _trp.x, _trp.z, _trp.y + 0.15 * u, _trp.y + (0.28 + BUS.H) * u, BUS.L * 0.49 * u, BUS.W * 0.49 * u, dx / l, dz / l); }
  }
  keepColliders(T.boxes); for (let k = bi; k < T.boxes.length; k++) { T.boxes[k].min[1] = -9999; T.boxes[k].max[1] = -9998; }
  T.mesh.instanceMatrix.needsUpdate = true; T.mat.emissiveIntensity = (amb.uni.uNight.value || 0) * 1.1;
}
