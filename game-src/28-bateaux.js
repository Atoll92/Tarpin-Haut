/* ------------------------------------------------------------------ the boats of the RTM: the Ferry Boat of the Vieux-Port and the shuttles to the islands and along the coast
   Routes as OpenStreetMap draws them (levels/global/bateaux.json, built by tools/pipeline/boat/mkbateaux.py). The Ferry Boat crosses the
   Vieux-Port from the town hall to the place aux Huiles, one boat going back and forth so that each quay sees a departure every twenty
   minutes (the RTM timetable of winter 2026-27). The Frioul - If boats and the two coastal shuttles (Pointe Rouge, l'Estaque: seasonal in
   reality) leave the quai de la Fraternité, keep to harbour speed until the forts, then go their way and sail off the map.
   Boats need no ground: they float at sea level wherever they are, in whichever district. Marseille global only. Sizes in metres times u. */
const BATEAU = { url: 'levels/global/bateaux.json', box: [-2750, -1800, 1900, 4450], port: [-393, 370], slow: 1150,                                   // box: where a boat is shown (the districts and a margin, metres); port: the Vieux-Port quay, round which boats go slowly
  fleet: [{ route: 'Ferry Boat', kind: 'ferry', n: 1, v: 1.15, vslow: 1.15, dwell: 330, turn: false }, { route: 159314289, kind: 'navette', n: 2, v: 5.2, vslow: 2.6, dwell: 240, turn: true },
    { route: 'Navette 1', kind: 'navette', n: 1, v: 5.4, vslow: 2.6, dwell: 300, turn: true }, { route: 'Navette 2', kind: 'navette', n: 1, v: 5.4, vslow: 2.6, dwell: 300, turn: true }] };
const boats = { key: '', data: null, loading: false, failed: false, root: null, list: [], boxes: [], t: 0 };
function boatModel(kind, u, M) {
  const g = new THREE.Group(), P = { white: [], blue: [], dark: [], win: [] }, ferry = kind === 'ferry', L = ferry ? 13.5 : 27, B = ferry ? 4.6 : 7.4, hb = B / 2;
  const box = (k, w, h, d, x, y, z) => P[k].push(new THREE.BoxGeometry(w * u, h * u, d * u).translate(x * u, (y + h / 2) * u, z * u));
  const band = (w, h, x, y, z) => { for (const s of [-1, 1]) { const pg = new THREE.PlaneGeometry(w * u, h * u), uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * w / 4); if (s < 0) pg.rotateY(Math.PI); pg.translate(x * u, (y + h / 2) * u, s * (z + 0.03) * u); P.win.push(pg); } };
  const half = (x) => ferry ? hb * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / (L / 2), 2.6)), 0.5) : x > L * 0.12 ? hb * Math.pow(Math.max(0, 1 - (x - L * 0.12) / (L * 0.38)), 0.6) : hb * 0.96, sh = new THREE.Shape(), out = [];
  for (let x = -L / 2; x <= L / 2 + 1e-6; x += L / 28) out.push([x, Math.max(0.05, half(x))]);
  out.forEach(([x, w], i) => (i ? sh.lineTo(x * u, w * u) : sh.moveTo(x * u, w * u))); for (let i = out.length - 1; i >= 0; i--) sh.lineTo(out[i][0] * u, -out[i][1] * u);
  const hull = (y0, y1, mat) => { const e = new THREE.ExtrudeGeometry(sh, { depth: (y1 - y0) * u, bevelEnabled: false }); e.rotateX(-Math.PI / 2); e.translate(0, y0 * u, 0); const m = new THREE.Mesh(e, mat); m.castShadow = m.receiveShadow = true; g.add(m); };
  if (ferry) { hull(-0.5, 0.35, M.blue); hull(0.35, 1.05, M.white); box('white', 6.6, 2.05, 3.3, 0, 1.05, 0); band(6.2, 1.0, 0, 1.75, 1.65); box('white', 10.4, 0.14, 4.2, 0, 3.15, 0); for (const x of [-4.8, 4.8]) for (const z of [-1.8, 1.8]) box('dark', 0.1, 2.1, 0.1, x, 1.05, z); box('blue', 10.4, 0.22, 0.06, 0, 2.93, 2.1); box('blue', 10.4, 0.22, 0.06, 0, 2.93, -2.1); }
  else { hull(-0.7, 0.5, M.blue); hull(0.5, 2.3, M.white); box('white', 16.5, 2.4, 6.3, -2.6, 2.3, 0); band(15.6, 1.1, -2.6, 3.1, 3.15); box('white', 9, 2.2, 5, -4.6, 4.7, 0); band(8.4, 1.05, -4.6, 5.4, 2.5);
    box('white', 4.2, 2.1, 4.4, 3.6, 4.7, 0); band(3.8, 1.0, 3.6, 5.5, 2.2); box('dark', 0.06, 1.0, 4.0, 5.72, 5.5, 0); box('blue', 16.5, 0.3, 0.06, -2.6, 2.45, 3.18); box('blue', 16.5, 0.3, 0.06, -2.6, 2.45, -3.18);
    box('white', 0.14, 3.4, 0.14, 2.4, 6.8, 0); box('white', 0.1, 0.1, 2.6, 2.4, 9.2, 0); box('dark', 8.6, 0.1, 4.8, -4.6, 6.9, 0); }
  for (const k in P) if (P[k].length) { const m = new THREE.Mesh(mergeGeometries(P[k], false), M[k]); m.castShadow = k !== 'win'; m.receiveShadow = true; g.add(m); for (const q of P[k]) q.dispose(); }
  const wk = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(-0.5, 0, 0), M.wake); wk.position.set(-L * 0.42 * u, 0.06 * u, 0); wk.renderOrder = 3; g.add(wk); g.userData = { wake: wk, L, B, H: ferry ? 3.3 : 7 };
  return g;
}
function boatsBuild() {
  const T = boats, S = city.col.S, u = 1 / S, root = T.root = new THREE.Group(); scene.add(root); T.list = [];
  const wc = newCanvas(64, 256), wx = wc.getContext('2d'), gr = wx.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.75)'); wx.fillStyle = gr; wx.beginPath(); wx.moveTo(32, 256); wx.lineTo(0, 0); wx.lineTo(64, 0); wx.closePath(); wx.fill();
  const wt = toTex(wc, true, false); wt.center.set(0.5, 0.5); wt.rotation = -Math.PI / 2;
  const bc = newCanvas(128, 32), bx = bc.getContext('2d'); bx.fillStyle = '#f2f1ed'; bx.fillRect(0, 0, 128, 32); bx.fillStyle = '#17212a'; for (let i = 0; i < 4; i++) bx.fillRect(i * 32 + 3, 4, 26, 24); const bt = toTex(bc, true, true);
  const M = T.mats = { white: flat(0xf3f2ee, 0.5), blue: flat(0x1d5fa8, 0.5, 0.1), dark: flat(0x20262c, 0.5, 0.3), win: new THREE.MeshStandardMaterial({ map: bt, roughness: 0.3, metalness: 0.2, emissive: 0xffe2b0, emissiveIntensity: 0 }), wake: new THREE.MeshBasicMaterial({ map: wt, transparent: true, opacity: 0.6, depthWrite: false }) };
  for (const F of BATEAU.fleet) { const R = T.data.routes.find((r) => r.id === F.route || r.name === F.route); if (!R) continue; const P = tramResample(R.p, S, 5);
    const a = Math.hypot(R.p[0] - BATEAU.port[0], R.p[1] - BATEAU.port[1]), n = R.p.length, b = Math.hypot(R.p[n - 2] - BATEAU.port[0], R.p[n - 1] - BATEAU.port[1]); P.home = a < b ? 0 : P.len;      // the end at the Vieux-Port
    for (let i = 0; i < F.n; i++) { const g = boatModel(F.kind, u, M); root.add(g); g.visible = false; T.list.push({ F, P, g, s: F.n > 1 ? (i ? P.len : 0) : P.home, dir: F.n > 1 && i ? -1 : P.home ? -1 : 1, v: 0, wait: 20 + i * 400 + T.list.length * 35, yaw: null, ph: Math.random() * 6 }); }
  }
}
function boatsLeave() { const T = boats; if (T.root) { disposeTree(T.root); scene.remove(T.root); } dropColliders(T.boxes); T.root = null; T.list = []; }
function updateBateaux(dt) {
  const T = boats, on = world.city && !world.monde && world.cityId === 'global' && city.data && city.col, key = on ? world.cityId : '';
  if (key !== T.key) { T.key = key; boatsLeave(); } if (!key) return;
  if (!T.data) { if (!T.loading && !T.failed) { T.loading = true; fetch(BATEAU.url).then((r) => { if (!r.ok) throw new Error(BATEAU.url + ' : ' + r.status); return r.json(); }).then((j) => { T.data = j; }).catch((e) => { console.error(e); T.failed = true; }).finally(() => { T.loading = false; }); } return; }
  if (!T.root) boatsBuild();
  const S = city.col.S, u = 1 / S, sea = (0.4 - city.data.head.alt0) / S + city.off.y, moving = game.state === 'play' || game.state === 'replay' || game.state === 'menu', step = Math.min(dt, 0.1), night = amb.uni.uNight.value || 0, cam = camera.position, Bx = BATEAU.box; let bi = 0;
  T.t += step; T.mats.win.emissiveIntensity = night * 0.9;
  for (const b of T.list) { const P = b.P, F = b.F;
    if (moving) { if (b.wait > 0) b.wait -= step; else { const end = b.dir > 0 ? P.len : 0, d = Math.abs(end - b.s), k = clamp(Math.round(b.s / 5), 0, P.n - 1), near = Math.hypot(P.X[k] * S - BATEAU.port[0], P.Z[k] * S - BATEAU.port[1]) < BATEAU.slow;
        const want = Math.min(near ? F.vslow : F.v, Math.sqrt(2 * 0.25 * Math.max(0, d - 0.2)) + 0.05); b.v += clamp(want - b.v, -0.5 * step, 0.3 * step); b.s += b.dir * b.v * step;
        if (d < 0.6) { b.s = end; b.v = 0; b.wait = F.dwell; b.dir = -b.dir; } } }
    const f = clamp(b.s, 0, P.len - 0.01) / 5, k = Math.min(P.n - 2, Math.floor(f)), t = f - k, x = P.X[k] + (P.X[k + 1] - P.X[k]) * t, z = P.Z[k] + (P.Z[k + 1] - P.Z[k]) * t, mx = x * S, mz = z * S;
    const show = mx > Bx[0] && mx < Bx[2] && mz > Bx[1] && mz < Bx[3] && Math.hypot(cam.x - x, cam.z - z) < 900; b.g.visible = show; if (!show) continue;
    const k0 = Math.max(0, k - 2), k1 = Math.min(P.n - 1, k + 3), head = Math.atan2(-(P.Z[k1] - P.Z[k0]), P.X[k1] - P.X[k0]) + (b.dir < 0 && F.turn ? Math.PI : 0); if (b.yaw === null) b.yaw = head;
    let dy = head - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * Math.min(1, step * (b.v > 0.3 ? 1.2 : 0.09));                                      // under way she follows her route; at the quay she swings round slowly for the trip back
    b.g.position.set(x, sea + Math.sin(T.t * 0.9 + b.ph) * 0.05 * u, z); b.g.rotation.set(Math.sin(T.t * 0.7 + b.ph) * 0.018, b.yaw, Math.sin(T.t * 1.1 + b.ph) * 0.01);
    const D = b.g.userData, wk = D.wake, wl = clamp(b.v / F.v, 0, 1); wk.visible = wl > 0.05; wk.scale.set((4 + wl * D.L * 2.2) * u, 1, (D.B * (0.9 + wl * 1.4)) * u); T.mats.wake.opacity = 0.4;
    if (drone.pos.distanceTo(b.g.position) < 80 * u && bi < 6) { let c = T.boxes[bi]; if (!c) { c = T.boxes[bi] = { min: [0, 0, 0], max: [0, 0, 0], dogIgnore: true }; world.colliders.push(c); } bi++;
      { const d = drone, top = c.max[1], on = b.box === c && game.state === 'play' && d.state === 'fly' && (d.grounded || d.landed) && d.pos.x > c.min[0] && d.pos.x < c.max[0] && d.pos.z > c.min[2] && d.pos.z < c.max[2] && Math.abs(d.pos.y - top - craftR()) < 0.1;      // a craft set down on the roof goes with the boat
        if (on) { d.pos.x += x - b.px; d.pos.z += z - b.pz; if (!b.ridden) { b.ridden = true; toast(F.kind === 'ferry' ? 'Posé sur le Ferry Boat : la traversée est offerte' : 'Posé sur la navette : en route pour le large'); if (freeOn()) trottScore(200, F.kind === 'ferry' ? 'Posé sur le Ferry Boat' : 'Posé sur la navette'); } } else if (b.ridden && !(d.pos.x > c.min[0] && d.pos.x < c.max[0] && d.pos.z > c.min[2] && d.pos.z < c.max[2])) b.ridden = false;
        b.box = c; b.px = x; b.pz = z; }
      const cs = Math.abs(Math.cos(b.yaw)), sn = Math.abs(Math.sin(b.yaw)), hx = (cs * D.L * 0.46 + sn * D.B * 0.5) / 2 * u, hz = (sn * D.L * 0.46 + cs * D.B * 0.5) / 2 * u; c.min[0] = x - hx; c.max[0] = x + hx; c.min[2] = z - hz; c.max[2] = z + hz; c.min[1] = sea - 1 * u; c.max[1] = sea + D.H * u; }
  }
  keepColliders(T.boxes); for (let k = bi; k < T.boxes.length; k++) { T.boxes[k].min[1] = -9999; T.boxes[k].max[1] = -9998; }
}
