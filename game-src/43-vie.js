/* ------------------------------------------------------------------ people on the pavements, boats under sail in the bay (2 December 2026)
   Marseille global had cars, trams, buses and ferries, and not a soul on foot; the open sea was empty but for the ferries.
   - Walkers (`vie`): a pool round the camera. Since 3 December 2026 they walk the walkers' network of levels/global/trafic.json
     (tools/pipeline/trafic/mktrafic.py): a line along each kerb, 1.1 m past the asphalt the ground shows and clear of the walls, OSM's
     footways and pedestrian streets, paths across the pedestrian squares and the quays, and the crossings. Never on the asphalt but on a
     crossing (OSM's, else across each street of a junction), and onto one only when no car is coming (the cars then stop for them);
     each keeps to the right of its line, a little off it, as far as the room there allows (people going opposite ways pass each other),
     at its own pace, taking another line where lines meet. More of them where Marseille walks (VIE_HOT: the Vieux-Port, the Canebière,
     Noailles, the Cours Julien and la Plaine, the Panier, Castellane, the Prado beaches, the Vallon des Auffes, the Pointe Rouge), fewer
     elsewhere, half as many at night. Three instanced meshes (legs, body, head: three draw calls), drawn only within 260 m of the camera
     and while it is lower than 220 m over the ground, where a person is more than a pixel. No collisions: the drone flies through them.
   - Sails (`voiles`): sailing yachts and a few motor boats out in the rade, between the coast and the islands and off the Prado beaches,
     within some 2.6 km of the camera, on a reach to the wind of the sky (the mistral heels them more), tacking away from the coast (SEA_COAST, kept 250 m off) and from the
     islands (42-iles.js); the motor boats leave a wake. Two to four draw calls for the whole bay. */
const VIE = { n: LITE ? 140 : 460, near: 260, far: 320, top: 220, cell: 128, slack: 48, fill: false };    // cell, slack (metres): the grid of the lines a walker may be put on (viePlace)
// where people walk most: level axes of Marseille global (game units, as LIEUX), radius (game units), weight
const VIE_HOT = [[-83, 76, 95, 1], [-20, 40, 70, 1], [10, 23, 60, 1], [40, 60, 40, 0.8], [97, 123, 40, 1], [151, 91, 45, 0.9], [-231, -49, 55, 0.8], [111, 326, 45, 0.8],
  [-59, 1052, 140, 1], [-330, 50, 50, 0.7], [-560, 357, 35, 0.8], [-175, 1490, 90, 0.8], [-283, -32, 35, 0.6], [28.9, -122, 35, 0.7]];
const vie = { key: '', g: null, legs: null, body: null, head: null, net: null, ppl: [], shown: 0, acc: 0 };
const _vm = new THREE.Matrix4(), _vq = new THREE.Quaternion(), _ve = new THREE.Euler(), _vp = new V3(), _vs = new V3(), _vc = new THREE.Color(), _vOpt = [], _vW = [], _v0 = new THREE.Matrix4().makeScale(0, 0, 0);
const VIE_TOPS = [0xc23b31, 0x1f3f77, 0xf1efe8, 0x2b2b2b, 0x6d8f3a, 0xe0a526, 0x3a7ca5, 0x8a3b6b, 0xd9d4c5, 0x9b2226, 0x4f6d7a, 0xe76f51, 0x264653, 0xf4a261, 0xffffff, 0x5c4d7d];
const VIE_LEGS = [0x2c3e57, 0x1d1f24, 0x3c4a63, 0x6b5a45, 0xd8cfbd, 0x2f2f33, 0x47506b, 0x8c7b62];
const VIE_SKIN = [0xf1c8a5, 0xe0ac86, 0xc68a62, 0x9c6644, 0x6e4630, 0xf3d2b8, 0xb47b55];
function vieHot(x, z) { let w = 0.16; for (const [hx, hz, r, k] of VIE_HOT) { const d = Math.hypot(x - hx, z - hz); if (d < r) w = Math.max(w, k * (1 - 0.5 * d / r)); } return w; }
/* the walkers' network in game units (positions) and metres (lengths); a crossing knows the car street it crosses and marks itself on it */
function vieNetBuild(j, N) {
  const S = N.S, k = 1 / (10 * S), W = j.walk, nodes = W.n.map(() => []);
  const E = W.e.map((e, i) => { const p = e[6], m = p.length >> 1, pts = new Float32Array(p.length), cum = new Float32Array(m); for (let q = 0; q < p.length; q++) pts[q] = p[q] * k;
    for (let q = 1; q < m; q++) cum[q] = cum[q - 1] + Math.hypot(pts[q * 2] - pts[q * 2 - 2], pts[q * 2 + 1] - pts[q * 2 - 1]) * S;
    const mi = m >> 1, mx = pts[mi * 2], mz = pts[mi * 2 + 1]; nodes[e[0]].push(i, 0); nodes[e[1]].push(i, 1);
    const o = { a: e[0], b: e[1], kind: e[2], car: e[3], xs: e[4] / 10, room: e[5] / 10, pts, cum, len: cum[m - 1], mx, mz, di: traficDi(mx, mz), hot: vieHot(mx, mz), xi: -1 };
    if (o.kind === 1 && o.car >= 0 && N.E[o.car]) { const ce = N.E[o.car]; o.xi = ce.xs.length; ce.xs.push(o.xs); }
    return o; });
  for (const ce of N.E) if (ce.xs.length) ce.xo = new Int16Array(ce.xs.length);
  const live = []; E.forEach((e, i) => { if (e.len > 4 && e.kind === 0) live.push(i); });
  /* the live lines by cell of VIE.cell metres (of their middle point), so that viePlace draws among those round the camera */
  const c = VIE.cell / S; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const i of live) { const e = E[i]; x0 = Math.min(x0, e.mx); x1 = Math.max(x1, e.mx); z0 = Math.min(z0, e.mz); z1 = Math.max(z1, e.mz); }
  const gx = live.length ? Math.floor((x1 - x0) / c) + 1 : 0, gz = live.length ? Math.floor((z1 - z0) / c) + 1 : 0, start = new Int32Array(gx * gz + 1), items = new Int32Array(live.length), cellOf = (e) => Math.floor((e.mz - z0) / c) * gx + Math.floor((e.mx - x0) / c);
  for (const i of live) start[cellOf(E[i]) + 1]++; for (let k = 0; k < gx * gz; k++) start[k + 1] += start[k];
  const fillAt = start.slice(0, gx * gz); for (const i of live) items[fillAt[cellOf(E[i])]++] = i;
  return { E, nodes, live, grid: { x0, z0, c, gx, gz, start, items }, cand: new Int32Array(live.length), nc: 0, cx: NaN, cz: NaN };
}
/* the lines a walker may be put on now: those of the cells within VIE.near + VIE.slack of the camera, so every line within VIE.near of it
   until it has moved VIE.slack (viePlace then asks again). A few hundred to a few thousand of the 30 000 odd. */
function vieCand(W, cx, cz, S) {
  const G = W.grid, R = (VIE.near + VIE.slack) / S, C = W.cand; let n = 0;
  const i0 = Math.max(0, Math.floor((cx - R - G.x0) / G.c)), i1 = Math.min(G.gx - 1, Math.floor((cx + R - G.x0) / G.c)), j0 = Math.max(0, Math.floor((cz - R - G.z0) / G.c)), j1 = Math.min(G.gz - 1, Math.floor((cz + R - G.z0) / G.c));
  for (let j = j0; j <= j1; j++) for (let k = G.start[j * G.gx + i0], e = i0 <= i1 ? G.start[j * G.gx + i1 + 1] : k; k < e; k++) C[n++] = G.items[k];
  W.nc = n; W.cx = cx; W.cz = cz;
}
function vieAt(V, e, s, lat, o) {                                              // a point s metres along walk edge e, lat metres to its right (x, z game units; tx, tz along the edge)
  const c = e.cum, p = e.pts, L = e.len, S = trafic.net.S; s = s < 0 ? 0 : s > L ? L : s; let lo = 0, hi = c.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
  const f = (s - c[lo]) / ((c[hi] - c[lo]) || 1e-6), ax = p[lo * 2], az = p[lo * 2 + 1], bx = p[hi * 2], bz = p[hi * 2 + 1], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1e-9;
  o.tx = dx / l; o.tz = dz / l; o.x = ax + dx * f - o.tz * lat / S; o.z = az + dz * f + o.tx * lat / S; return o;
}
function vieSafe(N, e) {                                                       // may a walker step onto crossing e: no car coming on the street it crosses, no car in the junction next to it
  if (e.car < 0 || !N.E[e.car]) return true; const ce = N.E[e.car], cars = trafic.cars, L = ce.len;
  for (let rev = 0; rev < 2; rev++) { const d = e.car * 2 + rev; if (!N.dOk[d]) continue; const xs = rev ? L - e.xs : e.xs, O = N.occ[d];
    for (let k = 0; k < O.length; k++) { const q = cars[O[k]], gap = xs - q.s; if (gap > -3.5 && gap < Math.max(10, q.v * q.v / 4 + 7)) return false; } }
  if (e.xs < N.nodes[ce.a].r + 8 && N.nodes[N.jr[ce.a]].occ > 0) return false;
  if (L - e.xs < N.nodes[ce.b].r + 8 && N.nodes[N.jr[ce.b]].occ > 0) return false;
  return true;
}
/* a walker on a line round the camera, out of the foreground once the game runs. As before: 24 tries among all the live lines of the city,
   a try kept when its line is within VIE.near of the camera (and past 150 m), passes its weight (e.hot) and lies on built ground. Nearly
   every try fell on a line elsewhere in the city (the hypot and the line's record read for nothing: 1.3 s of a four-minute flight). Now
   only the tries that fall on a line near the camera are made: how many of the 24 are skipped before each is drawn from the law the old
   loop followed (a try lands near the camera with probability q = lines near / all lines, so the count of misses before a hit is
   geometric), and the line of a hit is drawn among the near ones (vieCand). Same chances for every line, same pace of the crowd filling.
   VIE.fill (off; tools/tests/ktrafic.py PART=crowd FILL=1) skips no try: the pavements fill at once, a denser crowd in fast flight. */
function viePlace(V, p, first) {
  const W = V.net, S = trafic.net.S, cx = camera.position.x, cz = camera.position.z, lo = first ? 0 : 150 / S, hi = VIE.near / S, mx = cx - W.cx, mz = cz - W.cz, sl = VIE.slack / S;
  if (!(mx * mx + mz * mz <= sl * sl)) vieCand(W, cx, cz, S);
  const nc = W.nc, C = W.cand, q = nc / W.live.length, lq = q < 1 && !VIE.fill ? Math.log(1 - q) : 0;
  if (nc) for (let t = 0; ;) { t += lq ? 1 + Math.floor(Math.log(1 - Math.random()) / lq) : 1; if (t > 24) break;
    const i = C[(Math.random() * nc) | 0], e = W.E[i], d = Math.hypot(e.mx - cx, e.mz - cz); if (d < lo || d > hi || Math.random() > e.hot || !traficGround(e.di)) continue;
    p.e = i; p.dir = Math.random() < 0.5 ? 1 : -1; p.s = Math.random() * e.len; p.on = true; p.wait = 0; p.nx = -1; p.x = 0; return; }
  p.on = false;
}
function vieBuild() {
  const V = vie, S = city.col.S, u = 1 / S, n = VIE.n; V.g = new THREE.Group(); scene.add(V.g);
  const legs = mergeGeometries([new THREE.BoxGeometry(0.15, 0.86, 0.18).translate(-0.09, 0.43, 0), new THREE.BoxGeometry(0.15, 0.86, 0.18).translate(0.09, 0.43, 0)]).scale(u, u, u);
  const body = mergeGeometries([new THREE.BoxGeometry(0.4, 0.6, 0.23).translate(0, 1.16, 0), new THREE.BoxGeometry(0.1, 0.58, 0.12).translate(-0.26, 1.15, 0), new THREE.BoxGeometry(0.1, 0.58, 0.12).translate(0.26, 1.15, 0)]).scale(u, u, u);
  const head = new THREE.SphereGeometry(0.12, 8, 6).translate(0, 1.6, 0).scale(u, u, u), mat = () => new THREE.MeshStandardMaterial({ roughness: 0.85 });
  V.legs = new THREE.InstancedMesh(legs, mat(), n); V.body = new THREE.InstancedMesh(body, mat(), n); V.head = new THREE.InstancedMesh(head, mat(), n);
  V.ppl = []; for (let i = 0; i < n; i++) { V.ppl.push({ e: 0, dir: 1, s: 0, lat: 0.3 + Math.random() * 0.7, on: false, vis: false, wait: 0, nx: -1, ndir: 1, xing: -1, x: 0, z: 0, yaw: null, v: (1.05 + Math.random() * 0.5), h: 0.92 + Math.random() * 0.16, ph: Math.random() * 6.28, night: Math.random() < 0.5 });
    V.legs.setColorAt(i, _vc.set(VIE_LEGS[(Math.random() * VIE_LEGS.length) | 0])); V.body.setColorAt(i, _vc.set(VIE_TOPS[(Math.random() * VIE_TOPS.length) | 0])); V.head.setColorAt(i, _vc.set(VIE_SKIN[(Math.random() * VIE_SKIN.length) | 0])); }
  V.meshes = [V.legs, V.body, V.head];
  for (const m of V.meshes) { m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.instanceColor.needsUpdate = true; for (let i = 0; i < n; i++) m.setMatrixAt(i, _v0); m.userData.noAO = true; V.g.add(m); }
}
function vieHide(V, i, p) { if (!p.vis) return false; p.vis = false; V.legs.setMatrixAt(i, _v0); V.body.setMatrixAt(i, _v0); V.head.setMatrixAt(i, _v0); return true; }
function vieCross(V, p, on) { const e = V.net.E[p.xing]; if (e && e.xi >= 0) { const ce = trafic.net.E[e.car]; if (ce && ce.xo) ce.xo[e.xi] = Math.max(0, ce.xo[e.xi] + (on ? 1 : -1)); } }
function vieOff(V, p) { if (p.xing >= 0) { vieCross(V, p, false); p.xing = -1; } p.on = false; }
function vieLeave() { const V = vie; if (V.g) { disposeTree(V.g); scene.remove(V.g); } if (V.net && trafic.net) for (const ce of trafic.net.E) if (ce.xo) ce.xo.fill(0); V.g = null; V.ppl = []; }
function vieNext(V, p) {                                                       // the line taken where this one ends: rarely back, a crossing less often than the pavement
  const W = V.net, e = W.E[p.e], node = p.dir > 0 ? e.b : e.a, l = W.nodes[node]; let tot = 0; _vOpt.length = 0; _vW.length = 0;
  for (let k = 0; k < l.length; k += 2) { if (l[k] === p.e) continue; const f = W.E[l[k]], w = f.kind === 1 ? 0.55 : 1; _vOpt.push(k); _vW.push(w); tot += w; }
  if (!_vOpt.length || Math.random() < 0.03) { p.nx = p.e; p.ndir = -p.dir; return; }
  let r = Math.random() * tot, k = _vOpt[_vOpt.length - 1]; for (let q = 0; q < _vOpt.length; q++) { r -= _vW[q]; if (r <= 0) { k = _vOpt[q]; break; } }
  p.nx = l[k]; p.ndir = l[k + 1] ? -1 : 1;
}
function vieUpdate(dt) {
  const V = vie, on = world.city && !world.monde && world.cityId === 'global' && city.data && city.col, key = on ? world.cityId : '';
  if (key !== V.key) { V.key = key; vieLeave(); } if (!key) return;
  const N = trafic.data ? traficNet(city.col.S) : null; if (!N) return;
  if (!V.net || V.netFor !== N) { V.net = vieNetBuild(trafic.data, N); V.netFor = N; for (const p of V.ppl) p.on = false; }
  if (!V.g) { vieBuild(); V.first = true; }
  const W = V.net, S = N.S, u = 1 / S, cam = camera.position, gc = traficGround(traficDi(cam.x, cam.z)), high = gc && (cam.y - gc[0].groundAt(cam.x - gc[1].x, cam.z - gc[1].z) - gc[1].y) * S > VIE.top;
  if (high) { V.g.visible = false; return; }
  // 30 Hz walker simulation & GPU matrix upload (smooth at 1.3 m/s, cuts CPU/VRAM bandwidth in half)
  V.acc += Math.min(dt, 0.1);
  if (!V.first && V.acc < 0.032) return;
  const step = Math.min(V.acc, 0.1); V.acc = 0;
  const moving = game.state === 'play' || game.state === 'replay' || game.state === 'menu', far2 = (VIE.far * u) ** 2, night = amb.on && AMBIANCES[amb.id] && AMBIANCES[amb.id].night > 0.5, t = performance.now() * 0.001;
  let shown = 0, dirty = false;
  for (let i = 0; i < V.ppl.length; i++) {
    const p = V.ppl[i]; if (night && p.night) { if (p.on) vieOff(V, p); if (vieHide(V, i, p)) dirty = true; continue; }
    if (!p.on) { if (V.first || (moving && Math.random() < step * 2)) viePlace(V, p, V.first); if (!p.on) { if (vieHide(V, i, p)) dirty = true; continue; } }
    let e = W.E[p.e]; const g = traficGround(e.di); if (!g) { vieOff(V, p); if (vieHide(V, i, p)) dirty = true; continue; }
    let walking = moving;
    if (moving) {
      if (p.wait > 0) {                                                        // at the kerb, waiting to cross
        const f = W.E[p.nx]; if (vieSafe(N, f)) { p.wait = 0; if (p.xing >= 0) vieCross(V, p, false); p.xing = p.nx; vieCross(V, p, true); p.e = p.nx; p.dir = p.ndir; p.s = p.dir > 0 ? 0 : f.len; p.nx = -1; e = f; }
        else { p.wait += step; walking = false; if (p.wait > 25) { p.wait = 0; p.nx = p.e; p.ndir = -p.dir; } }
      }
      if (walking) { p.s += p.dir * p.v * step;
        if (p.s <= 0 || p.s >= e.len) {
          if (p.nx < 0) vieNext(V, p);
          const f = W.E[p.nx], same = p.nx === p.e;
          if (!same && f.kind === 1 && p.xing < 0 && !vieSafe(N, f)) { p.wait = step; p.s = clamp(p.s, 0, e.len); walking = false; }
          else { if (!same) { if (p.xing >= 0) { vieCross(V, p, false); p.xing = -1; } if (f.kind === 1) { p.xing = p.nx; vieCross(V, p, true); } }
            const over = p.dir > 0 ? p.s - e.len : -p.s; p.e = p.nx; p.dir = p.ndir; e = f; p.s = p.dir > 0 ? Math.min(over, e.len) : Math.max(0, e.len - over); p.nx = -1; }
        } else if (p.nx < 0 && (p.dir > 0 ? e.len - p.s : p.s) < 2) vieNext(V, p);
      }
    }
    const room = e.kind === 1 ? 0.3 : e.room, edge = Math.min(p.s, e.len - p.s), lat = p.lat * room * p.dir * Math.min(1, edge / 1.5);   // to the right of the way it walks, less near the ends of a line
    vieAt(V, e, p.s, lat, _tfA); const x = _tfA.x, z = _tfA.z, dx = x - cam.x, dz = z - cam.z;
    if (dx * dx + dz * dz > far2) { vieOff(V, p); if (vieHide(V, i, p)) dirty = true; continue; }
    const want = Math.atan2(_tfA.tx * p.dir, _tfA.tz * p.dir); if (p.yaw === null) p.yaw = want; let dy = want - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * Math.min(1, step * 8);
    p.x = x; p.z = z; const y = g[0].groundAt(x - g[1].x, z - g[1].z) + g[1].y, w = walking ? t * p.v * 5.2 + p.ph : p.ph, bob = walking ? Math.abs(Math.sin(w)) * 0.035 * u : 0;
    _vq.setFromEuler(_ve.set(0, p.yaw, walking ? Math.sin(w) * 0.035 : 0)); _vs.set(1, p.h, 1);
    _vm.compose(_vp.set(x, y, z), _vq, _vs); V.legs.setMatrixAt(i, _vm); _vm.compose(_vp.set(x, y + bob, z), _vq, _vs); V.body.setMatrixAt(i, _vm); V.head.setMatrixAt(i, _vm);
    p.vis = true; shown++; dirty = true;
  }
  V.first = false; V.shown = shown; V.g.visible = shown > 0;
  if (dirty) for (let k = 0; k < V.meshes.length; k++) V.meshes[k].instanceMatrix.needsUpdate = true;
}
/* The networks and the meshes of the cars and the walkers made behind the loading screen, a step a frame, instead of in the first frame
   of the menu (vieNetBuild alone held it 170 ms). Called by enterCity when it knows it (07-city.js, under `typeof viePrebuild`); without
   that call, or outside Marseille global, or while trafic.json has not come (or failed), updateTrafic and vieUpdate build as before, at
   their first frame: every step here is the one they would take, under the same test, so whichever comes first does it once. It waits
   for nothing but a frame (and 60 ms at most for that one: a hidden tab has no frames). */
async function viePrebuild() {
  const T = trafic, V = vie, ok = () => world.city && !world.monde && world.cityId === 'global' && city.data && city.col && T.data && !T.failed;
  const frame = () => new Promise((r) => { let done = false; const f = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 60); });
  if (!ok()) return;
  if (T.key !== 'global') { T.key = 'global'; traficLeave(); } if (V.key !== 'global') { V.key = 'global'; vieLeave(); }
  const had = T.net; let N = traficNet(city.col.S); if (!N) return; if (N !== had) { await frame(); if (!ok() || T.key !== 'global') return; }      // a frame is waited for only after a step that built something
  if (!T.g) { N = traficNet(city.col.S); if (!N) return; traficBuild(); T.first = true; await frame(); if (!ok() || V.key !== 'global') return; }
  N = traficNet(city.col.S); if (!N) return; if (!V.net || V.netFor !== N) { V.net = vieNetBuild(T.data, N); V.netFor = N; for (const p of V.ppl) p.on = false; await frame(); if (!ok() || V.key !== 'global') return; }
  if (!V.g) { vieBuild(); V.first = true; }
}
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { vie, VIE, vieSafe, viePrebuild, viePlace }); });

/* ---- sails in the bay: level frame, metres */
const VOILES = { n: LITE ? 12 : 30, motor: 0.2, box: [-9000, -3500, 2000, 13800], near: [250, 2600], far: 3600 };          // box: the frame metres they may sail in (covers bay, Marseilleveyre, Jarre & Riou)
const voiles = { key: '', g: null, hull: null, sail: null, wake: null, boats: [], t: 0, spawnT: 0, shown: 0 };
const _voOff = [[0, 0], [120, 0], [-120, 0], [0, 120], [0, -120]];
function voilesSea(x, z) {                                                     // open water, 250 m off the mainland and 120 m off the islands
  if (x < VOILES.box[0] || x > VOILES.box[2] || z < VOILES.box[1] || z > VOILES.box[3]) return false;
  const P = SEA_COAST; let inside = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) { const xi = P[i] * 100, zi = P[i + 1] * 100, xj = P[j] * 100, zj = P[j + 1] * 100;
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    const ex = xj - xi, ez = zj - zi, L = ex * ex + ez * ez || 1, q = clamp(((x - xi) * ex + (z - zi) * ez) / L, 0, 1); if (Math.hypot(x - xi - ex * q, z - zi - ez * q) < 250) return false; }
  if (inside) return false;
  if (iles.grids) for (const m of iles.grids.children) { const at = m.userData.at, B = m.userData.box; if (!at || (B && (x < B[0] - 120 || x > B[2] + 120 || z < B[1] - 120 || z > B[3] + 120))) continue; for (let k = 0; k < 5; k++) if (at(x + _voOff[k][0], z + _voOff[k][1]) > -1) return false; }
  else if (x > -8300 && x < -3900 && z > 400 && z < 5050) return false;
  return true;
}
function voilesBuild() {
  const V = voiles, S = city.col.S, u = 1 / S, n = VOILES.n; V.g = new THREE.Group(); scene.add(V.g);
  const sh = new THREE.Shape(); sh.moveTo(-0.5, -0.15); sh.lineTo(-0.5, 0.15); sh.quadraticCurveTo(0.1, 0.2, 0.5, 0); sh.quadraticCurveTo(0.1, -0.2, -0.5, -0.15);
  const hull = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false, curveSegments: 5 }); hull.rotateX(-Math.PI / 2); hull.translate(0, -0.05, 0);       // a hull 1 long, its deck 0.07 over the water: scaled by the boat's length
  const sail = new THREE.BufferGeometry(); sail.setAttribute('position', new THREE.Float32BufferAttribute([0.06, 0.1, 0, -0.34, 0.12, 0, 0.06, 1.25, 0, 0.1, 0.1, 0, 0.48, 0.08, 0, 0.1, 1.05, 0], 3)); sail.computeVertexNormals();   // the mainsail behind the mast, the jib before it; height 1.25 boat lengths
  V.hull = new THREE.InstancedMesh(hull, new THREE.MeshStandardMaterial({ roughness: 0.4 }), n); V.sail = new THREE.InstancedMesh(sail, new THREE.MeshStandardMaterial({ color: 0xf6f3ea, roughness: 0.7, side: THREE.DoubleSide }), n);
  const wc = newCanvas(32, 128), w = wc.getContext('2d'), gr = w.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); w.fillStyle = gr; w.beginPath(); w.moveTo(14, 0); w.lineTo(18, 0); w.lineTo(32, 128); w.lineTo(0, 128); w.fill();
  const wake = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5); V.wake = new THREE.InstancedMesh(wake, new THREE.MeshBasicMaterial({ map: toTex(wc, true, false), transparent: true, depthWrite: false, fog: true }), n);
  V.boats = []; for (let i = 0; i < n; i++) { const motor = i < n * VOILES.motor; V.boats.push({ x: 0, z: 0, yaw: 0, motor, len: motor ? 8 + Math.random() * 6 : 9 + Math.random() * 7, v: motor ? 7 + Math.random() * 5 : 2.2 + Math.random() * 1.6, on: false, vis: false, chk: 0, ph: Math.random() * 6.28, rv: 0, rx: 0, rz: 0, ryaw: 0 });
    V.hull.setColorAt(i, _vc.set(motor ? [0xffffff, 0xf0f0f0, 0x1d2f4f][i % 3] : [0xffffff, 0xf4f1e8, 0x1d2f4f, 0xffffff, 0x8f1d1d][i % 5])); }
  for (const m of [V.hull, V.sail, V.wake]) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = m !== V.wake; m.userData.noAO = true; for (let i = 0; i < n; i++) m.setMatrixAt(i, _v0); V.g.add(m); } V.hull.instanceColor.needsUpdate = true; V.wake.renderOrder = 2; V.shown = 0;
}
function voilesUpdate(dt) {
  const V = voiles, key = world.cityId === 'global' && city.data ? 'global' : '';
  if (key !== V.key) { V.key = key; if (V.g) { disposeTree(V.g); scene.remove(V.g); V.g = null; } } if (!key) return;
  if (!V.g) voilesBuild();
  const S = city.col.S, u = 1 / S, step = Math.min(dt, 0.1), sea = (-0.45 - city.data.head.alt0) / S + city.off.y, W = amb.uni.uWindDir.value, P = amb.on ? AMBIANCES[amb.id] : null, wind = P ? P.wind : 0.3, t = (V.t += step);
  const night = P && P.night > 0.5, storm = P && P.storm, cx = camera.position.x * S, cz = camera.position.z * S, rpv = vrec.play;     // rpv: a replay plays (54-replay-vehicules.js): nothing sails on or is born, the sails written down are drawn where they were
  // Early-out inland when the bay is outside spawn reach (prevents 360+ polygon/island checks every frame over Vélodrome/Longchamp)
  const nearSea = cx <= VOILES.box[2] + VOILES.near[1] && cx >= VOILES.box[0] - VOILES.near[1] && cz >= VOILES.box[1] - VOILES.near[1] && cz <= VOILES.box[3] + VOILES.near[1];
  let spawnBudget = 0;
  if (nearSea && !storm && !rpv) {
    V.spawnT -= step;
    if (V.spawnT <= 0) { V.spawnT = 0.25; spawnBudget = 4; }
  }
  const wa = Math.atan2(W.x, W.y);
  let shown = 0, dirty = false;
  for (let i = 0; i < V.boats.length; i++) {
    const b = V.boats[i];
    if (!rpv && b.on && Math.hypot(b.x - cx, b.z - cz) > VOILES.far) b.on = false;                       // left far behind: it sails again somewhere round the camera
    if (!b.on && spawnBudget > 0 && !(night && !b.motor)) {
      spawnBudget--;
      for (let k = 0; k < 6; k++) {
        const r = VOILES.near[0] + Math.random() * (VOILES.near[1] - VOILES.near[0]), a = Math.random() * 6.28, x = cx + r * Math.cos(a), z = cz + r * Math.sin(a);
        if (!voilesSea(x, z)) continue;
        b.x = x; b.z = z; b.yaw = b.motor ? Math.random() * 6.28 : wa + (Math.random() < 0.5 ? 1 : -1) * (1.2 + Math.random() * 0.8); b.on = true; b.chk = 0; break;
      }
    }
    const rv = rpv && b.rv;
    if (!rv && (!b.on || storm || (night && !b.motor))) {
      if (b.vis) { b.vis = false; V.hull.setMatrixAt(i, _v0); V.sail.setMatrixAt(i, _v0); V.wake.setMatrixAt(i, _v0); dirty = true; }
      continue;
    }       // nobody sails in a storm, nor at night
    if (!rpv) { const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), v = b.motor ? b.v : b.v * (0.6 + 0.6 * Math.min(1.5, wind));
      b.x += fx * v * step; b.z += fz * v * step;
      if ((b.chk -= step) <= 0) { b.chk = 1; if (!voilesSea(b.x + fx * 120, b.z + fz * 120)) { b.yaw += Math.PI + (Math.random() - 0.5) * 0.8; if (!voilesSea(b.x, b.z)) b.on = false; } } }       // about, away from the coast
    const bx = rv ? b.rx * S : b.x, bz = rv ? b.rz * S : b.z, yaw = rv ? b.ryaw : b.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);      // in the replay: a sail written down near the craft where it was, the others stay put (54-replay-vehicules.js)
    const heel = b.motor ? 0 : clamp(wind, 0.2, 1.4) * 0.22 * Math.sign(Math.sin(yaw - wa) || 1), roll = Math.sin(t * 1.3 + b.ph) * 0.03, pitch = Math.sin(t * 0.9 + b.ph * 2) * 0.02;
    _vq.setFromEuler(_ve.set(pitch, yaw - Math.PI / 2, heel + roll, 'YXZ')); const L = b.len * u;
    _vm.compose(_vp.set(bx * u, sea, bz * u), _vq, _vs.set(L, L, L)); V.hull.setMatrixAt(i, _vm);
    if (b.motor) { V.sail.setMatrixAt(i, _v0); _vq.setFromEuler(_ve.set(0, yaw + Math.PI, 0)); _vm.compose(_vp.set((bx - fx * b.len * 0.45) * u, sea + 0.06 * u, (bz - fz * b.len * 0.45) * u), _vq, _vs.set(b.len * 0.7 * u, 1, b.len * 4 * u)); V.wake.setMatrixAt(i, _vm); }
    else { V.wake.setMatrixAt(i, _v0); V.sail.setMatrixAt(i, _vm); }
    b.vis = true; shown++; dirty = true;
  }
  V.shown = shown; V.g.visible = shown > 0;
  if (dirty) for (const m of [V.hull, V.sail, V.wake]) m.instanceMatrix.needsUpdate = true;
}
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { voiles, voilesSea, VOILES }); });
