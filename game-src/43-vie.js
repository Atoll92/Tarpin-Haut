/* ------------------------------------------------------------------ people on the pavements, boats under sail in the bay (2 December 2026)
   Marseille global had cars, trams, buses and ferries, and not a soul on foot; the open sea was empty but for the ferries.
   - Walkers (`vie`): a pool round the camera on the streets of the active district (the same BD TOPO sections as the traffic): along
     both kerbs of a street (half its width and 1.3 m out), in the middle of a lane too narrow for cars (the Panier, the steps), each at its
     own pace, taking another street at a junction. More of them where Marseille walks (VIE_HOT: the Vieux-Port, the Canebière, Noailles,
     the Cours Julien and la Plaine, the Panier, Castellane, the Prado beaches, the Vallon des Auffes, the Pointe Rouge), fewer elsewhere,
     half as many at night. Three instanced meshes (legs, body, head: three draw calls), drawn only within 260 m of the camera and while
     it is lower than 220 m over the ground, where a person is more than a pixel. No collisions: the drone flies through them.
   - Sails (`voiles`): sailing yachts and a few motor boats out in the rade, between the coast and the islands and off the Prado beaches,
     within some 2.6 km of the camera, on a reach to the wind of the sky (the mistral heels them more), tacking away from the coast (SEA_COAST, kept 250 m off) and from the
     islands (42-iles.js); the motor boats leave a wake. Two to four draw calls for the whole bay. */
const VIE = { n: LITE ? 140 : 460, near: 260, far: 320, top: 220 };
// where people walk most: level axes of Marseille global (game units, as LIEUX), radius (game units), weight
const VIE_HOT = [[-83, 76, 95, 1], [-20, 40, 70, 1], [10, 23, 60, 1], [40, 60, 40, 0.8], [97, 123, 40, 1], [151, 91, 45, 0.9], [-231, -49, 55, 0.8], [111, 326, 45, 0.8],
  [-59, 1052, 140, 1], [-330, 50, 50, 0.7], [-560, 357, 35, 0.8], [-175, 1490, 90, 0.8], [-283, -32, 35, 0.6], [28.9, -122, 35, 0.7]];
const vie = { key: '', col: null, g: null, legs: null, body: null, head: null, roads: [], nodes: null, ppl: [], shown: 0 };
const _vm = new THREE.Matrix4(), _vq = new THREE.Quaternion(), _ve = new THREE.Euler(), _vp = new V3(), _vs = new V3(), _vc = new THREE.Color(), _vOpt = [], _v0 = new THREE.Matrix4().makeScale(0, 0, 0);
const VIE_TOPS = [0xc23b31, 0x1f3f77, 0xf1efe8, 0x2b2b2b, 0x6d8f3a, 0xe0a526, 0x3a7ca5, 0x8a3b6b, 0xd9d4c5, 0x9b2226, 0x4f6d7a, 0xe76f51, 0x264653, 0xf4a261, 0xffffff, 0x5c4d7d];
const VIE_LEGS = [0x2c3e57, 0x1d1f24, 0x3c4a63, 0x6b5a45, 0xd8cfbd, 0x2f2f33, 0x47506b, 0x8c7b62];
const VIE_SKIN = [0xf1c8a5, 0xe0ac86, 0xc68a62, 0x9c6644, 0x6e4630, 0xf3d2b8, 0xb47b55];
function vieHot(x, z) { let w = 0.16; for (const [hx, hz, r, k] of VIE_HOT) { const d = Math.hypot(x - hx, z - hz); if (d < r) w = Math.max(w, k * (1 - 0.5 * d / r)); } return w; }
function vieNet() {                                                            // the streets of the active district, as the traffic has them, all widths
  const V = vie, S = city.col.S, snap = 3 / S, key = (p) => Math.round(p[0] / snap) + ':' + Math.round(p[1] / snap), o = city.off; V.roads = []; V.nodes = new Map();
  for (const r of city.data.head.roads || []) { if (r.pts.length < 2) continue; const cum = [0]; for (let k = 1; k < r.pts.length; k++) cum.push(cum[k - 1] + Math.hypot(r.pts[k][0] - r.pts[k - 1][0], r.pts[k][1] - r.pts[k - 1][1]));
    const len = cum[cum.length - 1]; if (len < 6 / S) continue; const w = r.w || 5, mid = r.pts[r.pts.length >> 1];
    const R = { p: r.pts, cum, len, w, a: key(r.pts[0]), b: key(r.pts[r.pts.length - 1]), mid, hot: vieHot(mid[0] + o.x, mid[1] + o.z) }, i = V.roads.push(R) - 1;
    for (const [k, end] of [[R.a, 0], [R.b, 1]]) { let l = V.nodes.get(k); if (!l) V.nodes.set(k, l = []); l.push(i, end); } }
}
function viePlace(p, first) {                                                  // a walker on a street round the camera, out of the foreground once the game runs
  const V = vie, S = city.col.S, o = city.off, cx = camera.position.x - o.x, cz = camera.position.z - o.z, lo = first ? 0 : 150 / S, hi = VIE.near / S;
  for (let t = 0; t < 24; t++) { const i = (Math.random() * V.roads.length) | 0, R = V.roads[i], d = Math.hypot(R.mid[0] - cx, R.mid[1] - cz); if (d < lo || d > hi || Math.random() > R.hot) continue;
    p.r = i; p.dir = Math.random() < 0.5 ? 1 : -1; p.s = Math.random() * R.len; p.on = true;
    p.off = R.w >= 5.5 ? (Math.random() < 0.5 ? -1 : 1) * (R.w / 2 + 0.9 + Math.random() * 0.9) : (Math.random() - 0.5) * Math.max(0.4, R.w - 1.6); return; }
  p.on = false;
}
function vieBuild() {
  const V = vie, S = city.col.S, u = 1 / S, n = VIE.n; V.g = new THREE.Group(); scene.add(V.g);
  const legs = mergeGeometries([new THREE.BoxGeometry(0.15, 0.86, 0.18).translate(-0.09, 0.43, 0), new THREE.BoxGeometry(0.15, 0.86, 0.18).translate(0.09, 0.43, 0)]).scale(u, u, u);
  const body = mergeGeometries([new THREE.BoxGeometry(0.4, 0.6, 0.23).translate(0, 1.16, 0), new THREE.BoxGeometry(0.1, 0.58, 0.12).translate(-0.26, 1.15, 0), new THREE.BoxGeometry(0.1, 0.58, 0.12).translate(0.26, 1.15, 0)]).scale(u, u, u);
  const head = new THREE.SphereGeometry(0.12, 8, 6).translate(0, 1.6, 0).scale(u, u, u), mat = () => new THREE.MeshStandardMaterial({ roughness: 0.85 });
  V.legs = new THREE.InstancedMesh(legs, mat(), n); V.body = new THREE.InstancedMesh(body, mat(), n); V.head = new THREE.InstancedMesh(head, mat(), n);
  V.ppl = []; for (let i = 0; i < n; i++) { V.ppl.push({ r: 0, dir: 1, s: 0, off: 0, on: false, v: (1.05 + Math.random() * 0.5), h: 0.92 + Math.random() * 0.16, ph: Math.random() * 6.28, night: Math.random() < 0.5 });
    V.legs.setColorAt(i, _vc.set(VIE_LEGS[(Math.random() * VIE_LEGS.length) | 0])); V.body.setColorAt(i, _vc.set(VIE_TOPS[(Math.random() * VIE_TOPS.length) | 0])); V.head.setColorAt(i, _vc.set(VIE_SKIN[(Math.random() * VIE_SKIN.length) | 0])); }
  for (const m of [V.legs, V.body, V.head]) { m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.instanceColor.needsUpdate = true; for (let i = 0; i < n; i++) m.setMatrixAt(i, _v0); m.userData.noAO = true; V.g.add(m); }
}
function vieLeave() { const V = vie; if (V.g) { disposeTree(V.g); scene.remove(V.g); } V.g = null; V.col = null; V.ppl = []; V.roads = []; }
function vieUpdate(dt) {
  const V = vie, on = world.city && !world.monde && world.cityId === 'global' && city.data && city.col, key = on ? world.cityId : '';
  if (key !== V.key) { V.key = key; vieLeave(); } if (!key) return;
  if (!V.g) vieBuild();
  if (V.col !== city.col) { V.col = city.col; vieNet(); for (const p of V.ppl) viePlace(p, true); }
  const S = city.col.S, u = 1 / S, o = city.off, cam = camera.position, high = (cam.y - city.col.groundAt(cam.x - o.x, cam.z - o.z) - o.y) * S > VIE.top;
  V.g.visible = !high && V.roads.length > 0; if (!V.g.visible) return;
  const step = Math.min(dt, 0.1), moving = game.state === 'play' || game.state === 'replay' || game.state === 'menu', far2 = (VIE.far * u) ** 2, night = amb.on && AMBIANCES[amb.id] && AMBIANCES[amb.id].night > 0.5, t = performance.now() * 0.001;
  for (let i = 0; i < V.ppl.length; i++) {
    const p = V.ppl[i]; if (night && p.night) { V.legs.setMatrixAt(i, _v0); V.body.setMatrixAt(i, _v0); V.head.setMatrixAt(i, _v0); continue; }
    if (!p.on) { if (moving && Math.random() < step * 2) viePlace(p, false); if (!p.on) { V.legs.setMatrixAt(i, _v0); V.body.setMatrixAt(i, _v0); V.head.setMatrixAt(i, _v0); continue; } }
    let R = V.roads[p.r];
    if (moving) { p.s += p.dir * p.v * u * step;
      if (p.s <= 0 || p.s >= R.len) { const l = V.nodes.get(p.dir > 0 ? R.b : R.a); _vOpt.length = 0; if (l) for (let k = 0; k < l.length; k += 2) if (l[k] !== p.r) _vOpt.push(k);
        if (_vOpt.length && Math.random() < 0.85) { const k = _vOpt[(Math.random() * _vOpt.length) | 0], R2 = V.roads[l[k]]; p.r = l[k]; p.dir = l[k + 1] ? -1 : 1; p.s = p.dir > 0 ? 0 : R2.len; if ((R2.w >= 5.5) !== (R.w >= 5.5)) p.off = R2.w >= 5.5 ? Math.sign(p.off || 1) * (R2.w / 2 + 1.3) : 0; R = R2; }
        else { p.dir = -p.dir; p.s = clamp(p.s, 0, R.len); } } }
    let k = 1; while (k < R.cum.length - 1 && R.cum[k] < p.s) k++; const a = R.p[k - 1], b = R.p[k], sl = R.cum[k] - R.cum[k - 1] || 1e-6, f = clamp((p.s - R.cum[k - 1]) / sl, 0, 1), tx = (b[0] - a[0]) / sl, tz = (b[1] - a[1]) / sl;
    const lx = a[0] + (b[0] - a[0]) * f - tz * p.off * u, lz = a[1] + (b[1] - a[1]) * f + tx * p.off * u, x = lx + o.x, z = lz + o.z, dx = x - cam.x, dz = z - cam.z;
    if (dx * dx + dz * dz > far2) { p.on = false; V.legs.setMatrixAt(i, _v0); V.body.setMatrixAt(i, _v0); V.head.setMatrixAt(i, _v0); continue; }
    const y = city.col.groundAt(lx, lz) + o.y, w = t * p.v * 5.2 + p.ph, bob = Math.abs(Math.sin(w)) * 0.035 * u, yaw = Math.atan2(tx * p.dir, tz * p.dir);
    _vq.setFromEuler(_ve.set(0, yaw, Math.sin(w) * 0.035)); _vs.set(1, p.h, 1);
    _vm.compose(_vp.set(x, y, z), _vq, _vs); V.legs.setMatrixAt(i, _vm); _vm.compose(_vp.set(x, y + bob, z), _vq, _vs); V.body.setMatrixAt(i, _vm); V.head.setMatrixAt(i, _vm);
  }
  for (const m of [V.legs, V.body, V.head]) m.instanceMatrix.needsUpdate = true;
}

/* ---- sails in the bay: level frame, metres */
const VOILES = { n: LITE ? 12 : 30, motor: 0.2, box: [-9000, -3500, -1200, 9500], near: [250, 2600], far: 3600 };          // box: the frame metres they may sail in; near: where one is put round the camera
const voiles = { key: '', g: null, hull: null, sail: null, wake: null, boats: [], t: 0 };
function voilesSea(x, z) {                                                     // open water, 250 m off the mainland and 120 m off the islands
  if (x < VOILES.box[0] || x > VOILES.box[2] || z < VOILES.box[1] || z > VOILES.box[3]) return false;
  const P = SEA_COAST; let inside = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) { const xi = P[i] * 100, zi = P[i + 1] * 100, xj = P[j] * 100, zj = P[j + 1] * 100;
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    const ex = xj - xi, ez = zj - zi, L = ex * ex + ez * ez || 1, q = clamp(((x - xi) * ex + (z - zi) * ez) / L, 0, 1); if (Math.hypot(x - xi - ex * q, z - zi - ez * q) < 250) return false; }
  if (inside) return false;
  if (iles.grids) for (const m of iles.grids.children) { const at = m.userData.at; if (!at) continue; for (const [dx, dz] of [[0, 0], [120, 0], [-120, 0], [0, 120], [0, -120]]) if (at(x + dx, z + dz) > -1) return false; }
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
  V.boats = []; for (let i = 0; i < n; i++) { const motor = i < n * VOILES.motor; V.boats.push({ x: 0, z: 0, yaw: 0, motor, len: motor ? 8 + Math.random() * 6 : 9 + Math.random() * 7, v: motor ? 7 + Math.random() * 5 : 2.2 + Math.random() * 1.6, on: false, chk: 0, ph: Math.random() * 6.28 });
    V.hull.setColorAt(i, _vc.set(motor ? [0xffffff, 0xf0f0f0, 0x1d2f4f][i % 3] : [0xffffff, 0xf4f1e8, 0x1d2f4f, 0xffffff, 0x8f1d1d][i % 5])); }
  for (const m of [V.hull, V.sail, V.wake]) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = m !== V.wake; m.userData.noAO = true; for (let i = 0; i < n; i++) m.setMatrixAt(i, _v0); V.g.add(m); } V.hull.instanceColor.needsUpdate = true; V.wake.renderOrder = 2;
}
function voilesUpdate(dt) {
  const V = voiles, key = world.cityId === 'global' && city.data ? 'global' : '';
  if (key !== V.key) { V.key = key; if (V.g) { disposeTree(V.g); scene.remove(V.g); V.g = null; } } if (!key) return;
  if (!V.g) voilesBuild();
  const S = city.col.S, u = 1 / S, step = Math.min(dt, 0.1), sea = (-0.45 - city.data.head.alt0) / S + city.off.y, W = amb.uni.uWindDir.value, P = amb.on ? AMBIANCES[amb.id] : null, wind = P ? P.wind : 0.3, t = (V.t += step);
  const night = P && P.night > 0.5, storm = P && P.storm, cx = camera.position.x * S, cz = camera.position.z * S;
  for (let i = 0; i < V.boats.length; i++) {
    const b = V.boats[i];
    if (b.on && Math.hypot(b.x - cx, b.z - cz) > VOILES.far) b.on = false;                       // left far behind: it sails again somewhere round the camera
    if (!b.on) { for (let k = 0; k < 12; k++) { const r = VOILES.near[0] + Math.random() * (VOILES.near[1] - VOILES.near[0]), a = Math.random() * 6.28, x = cx + r * Math.cos(a), z = cz + r * Math.sin(a); if (!voilesSea(x, z)) continue;
        const wa = Math.atan2(W.x, W.y); b.x = x; b.z = z; b.yaw = b.motor ? Math.random() * 6.28 : wa + (Math.random() < 0.5 ? 1 : -1) * (1.2 + Math.random() * 0.8); b.on = true; b.chk = 0; break; } }
    if (!b.on || storm || (night && !b.motor)) { V.hull.setMatrixAt(i, _v0); V.sail.setMatrixAt(i, _v0); V.wake.setMatrixAt(i, _v0); continue; }       // nobody sails in a storm, nor at night
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), v = b.motor ? b.v : b.v * (0.6 + 0.6 * Math.min(1.5, wind));
    b.x += fx * v * step; b.z += fz * v * step;
    if ((b.chk -= step) <= 0) { b.chk = 1; if (!voilesSea(b.x + fx * 120, b.z + fz * 120)) { b.yaw += Math.PI + (Math.random() - 0.5) * 0.8; if (!voilesSea(b.x, b.z)) b.on = false; } }       // about, away from the coast
    const heel = b.motor ? 0 : clamp(wind, 0.2, 1.4) * 0.22 * Math.sign(Math.sin(b.yaw - Math.atan2(W.x, W.y)) || 1), roll = Math.sin(t * 1.3 + b.ph) * 0.03, pitch = Math.sin(t * 0.9 + b.ph * 2) * 0.02;
    _vq.setFromEuler(_ve.set(pitch, b.yaw - Math.PI / 2, heel + roll, 'YXZ')); const L = b.len * u;
    _vm.compose(_vp.set(b.x * u, sea, b.z * u), _vq, _vs.set(L, L, L)); V.hull.setMatrixAt(i, _vm);
    if (b.motor) { V.sail.setMatrixAt(i, _v0); _vq.setFromEuler(_ve.set(0, b.yaw + Math.PI, 0)); _vm.compose(_vp.set((b.x - fx * b.len * 0.45) * u, sea + 0.06 * u, (b.z - fz * b.len * 0.45) * u), _vq, _vs.set(b.len * 0.7 * u, 1, b.len * 4 * u)); V.wake.setMatrixAt(i, _vm); }
    else { V.wake.setMatrixAt(i, _v0); V.sail.setMatrixAt(i, _vm); }
  }
  for (const m of [V.hull, V.sail, V.wake]) m.instanceMatrix.needsUpdate = true;
}
