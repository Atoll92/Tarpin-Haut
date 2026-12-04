/* ------------------------------------------------------------------ the street lighting of Marseille, light by light
   The city publishes where each of its light points stands and what carries it (« Marseille - Eclairage 2023 », Licence Ouverte 2.0;
   levels/global/lampes.json, built by tools/pipeline/lampes/mklampes.py): 19 000 of them on the map. A mast on the avenues, a bracket on
   the façades of the old streets, a wooden or concrete pole in the outer districts. Three more kinds have no post and only glow:
   9 a light set in the ground (a small glow at the level of the paving), 7 a floodlight of a monument fixed on its front (a small glow
   6 m up the wall), 8 a lantern hung on a cable over the street (a lamp's glow 7.5 m up). Until 2 December 2026 the three were one
   kind, drawn as a lamp's 4.4 m halo half a metre above the ground: 2 900 balls of light lying on the pavements, 44 of them round
   the Hôtel de Ville, which the owner saw as a bug. Every district draws its own, three instanced meshes and two clouds of glows that
   come up with the night.
   The lamp turns towards the nearest street. Marseille global only (its districts then leave out the lamp posts they used to invent).
   The posts of a square are left out of a frame whose view does not hold them (the sphere round all of them, taken once they are placed:
   they cast no shadow, so nothing else needs them); the glows are few points and stay. Nothing here ever moves: matrices are set once. */
const LAMPES = { url: 'levels/global/lampes.json', h: [8.2, 5.6, 7.6] };                                          // height of the lantern by kind (m)
const lampes = { key: '', data: null, loading: false, failed: false, root: null, parts: [], seen: [], t: 0, mats: null, near: [], boxes: [], scan: 0 };
function lampesGeos(u) {
  const col = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const B = (w, h, d, x, y, z, hex) => col(new THREE.BoxGeometry(w * u, h * u, d * u).translate(x * u, y * u, z * u), hex), C = (r0, r1, h, hex) => col(new THREE.CylinderGeometry(r0 * u, r1 * u, h * u, 5, 1, true).translate(0, h / 2 * u, 0), hex);
  // local +Z looks at the street; the lantern hangs over it
  const mast = mergeGeometries([C(0.07, 0.11, 8, 0x1f2a24), B(0.07, 0.07, 1.5, 0, 8, 0.7, 0x1f2a24), B(0.34, 0.2, 0.62, 0, 7.92, 1.5, 0xf2ead2)], false);
  const wall = mergeGeometries([B(0.06, 0.06, 0.9, 0, 5.75, 0.45, 0x23272b), B(0.05, 0.4, 0.05, 0, 5.55, 0.02, 0x23272b), B(0.3, 0.34, 0.3, 0, 5.5, 0.95, 0xf2ead2), B(0.36, 0.05, 0.36, 0, 5.7, 0.95, 0x23272b)], false);
  const pole = mergeGeometries([C(0.1, 0.14, 8, 0x6b5a48), B(0.06, 0.06, 1.3, 0, 7.5, 0.6, 0x4a4f54), B(0.3, 0.16, 0.6, 0, 7.42, 1.3, 0xe9e4d2)], false);
  return [mast, wall, pole];
}
function lampesBuildDistrict(i) {
  const T = lampes, S = city.col.S, u = 1 / S, old = T.parts[i]; if (old) { old.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); T.root.remove(old); T.parts[i] = null; }
  const c = tramCol(i); if (!c) return; const [col, off] = c, L = dist.list, D = !L || i === dist.cur ? city.data : L[i].state.data, sea = (0.4 - D.head.alt0) / S + off.y, P = T.data.p, G_ = T.parts[i] = new THREE.Group(); T.root.add(G_);
  // the streets of the district, in a grid, to turn each lamp towards the nearest one
  const cell = 40 / S, grid = new Map(), key = (x, z) => Math.floor(x / cell) + ':' + Math.floor(z / cell);
  for (const r of D.head.roads || []) for (let k = 0; k + 1 < r.pts.length; k++) { const a = r.pts[k], b = r.pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / cell)); for (let s = 0; s <= n; s++) { const q = key(a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n); let l = grid.get(q); if (!l) grid.set(q, l = []); if (l[l.length - 2] !== a || l[l.length - 1] !== b) l.push(a, b); } }
  const toward = (x, z) => { let best = 1e9, dx = 0, dz = 0; const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) { const l = grid.get(gx + ':' + gz); if (!l) continue; for (let q = 0; q < l.length; q += 2) { const a = l[q], b = l[q + 1], ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1e-9, t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / l2, 0, 1), px = a[0] + ex * t - x, pz = a[1] + ez * t - z, d = px * px + pz * pz; if (d < best && d > 1e-6) { best = d; dx = px; dz = pz; } } }
    return best < 1e8 ? Math.atan2(dx, dz) : (x * 12.9898 + z * 78.233) % 6.283; };
  const lists = new Map(), CH = 420 / S, glow = [], low = [], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new V3(), one = new V3(1, 1, 1), keep = [];
  for (let k = 0; k < P.length; k += 3) { const x = P[k] / 10 / S, z = P[k + 1] / 10 / S, kind = P[k + 2]; if (tramDistrict(x, z) !== i) continue; const lx = x - off.x, lz = z - off.z, y = col.groundAt(lx, lz) + off.y; if (y < sea + 0.3 * u) continue;      // not in the water: the lights of the road tunnels are in the data too
    if (kind === 9) { low.push(x, y + 0.12 * u, z); continue; } if (kind === 7) { low.push(x, y + 6 * u, z); continue; } if (kind === 8) { glow.push(x, y + 7.5 * u, z); continue; } if (LITE && kind === 1) { glow.push(x, y + LAMPES.h[1] * u, z); continue; }
    const yaw = toward(lx, lz), h = LAMPES.h[kind], r = kind === 1 ? 0.95 : 1.45; { const ck = kind + ':' + Math.floor(x / CH) + ':' + Math.floor(z / CH); let l = lists.get(ck); if (!l) lists.set(ck, l = []); l.push([x, y, z, yaw]); } glow.push(x + Math.sin(yaw) * r * u, y + (h - 0.25) * u, z + Math.cos(yaw) * r * u); if (kind !== 1) keep.push(x, y, z); }
  const count = [0, 0, 0];                                                                                                     // one mesh per kind and per square of 420 m: only the squares round the camera are drawn
  lists.forEach((Lk, ck) => { const [kind, cx, cz] = ck.split(':').map(Number), m = new THREE.InstancedMesh(T.geos[kind], T.mats.post, Lk.length); count[kind] += Lk.length; Lk.forEach(([x, y, z, yaw], n) => { m4.compose(p4.set(x, y, z), q4.setFromEuler(e4.set(0, yaw, 0)), one); m.setMatrixAt(n, m4); }); m.computeBoundingSphere(); m.frustumCulled = true; m.castShadow = false; m.receiveShadow = false; m.userData.c = [(cx + 0.5) * CH, (cz + 0.5) * CH]; m.visible = false; G_.add(m); });
  if (glow.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(glow, 3)); const pts = new THREE.Points(g, T.mats.glow); pts.frustumCulled = false; pts.renderOrder = 4; G_.add(pts); }
  if (low.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(low, 3)); const pts = new THREE.Points(g, T.mats.low); pts.frustumCulled = false; pts.renderOrder = 4; G_.add(pts); }
  G_.userData = { posts: Float32Array.from(keep), n: count, glow: glow.length / 3, low: low.length / 3 };
  transFreeze(G_);
}
function lampesLeave() { const T = lampes; if (T.root) { disposeTree(T.root); scene.remove(T.root); } dropColliders(T.boxes); T.root = null; T.parts = []; T.seen = []; }
function lampesStart() { return transFetch(lampes, LAMPES.url); }
function lampesReady() {                                                     // the root and the materials, made once the data is there; false until then
  const T = lampes, key = transOn() ? world.cityId : '';
  if (key !== T.key) { T.key = key; lampesLeave(); } if (!key) return false;
  if (!T.data) { lampesStart(); return false; }
  const S = city.col.S, u = 1 / S;
  if (!T.root) { T.root = new THREE.Group(); transFreeze(T.root); scene.add(T.root); T.geos = T.geos || lampesGeos(u);
    const gc = newCanvas(64, 64), gx = gc.getContext('2d'), gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,236,190,1)'); gr.addColorStop(0.25, 'rgba(255,205,130,0.55)'); gr.addColorStop(1, 'rgba(255,180,90,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
    T.mats = { post: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25, emissive: 0xffc878, emissiveIntensity: 0 }), glow: new THREE.PointsMaterial({ map: toTex(gc, true, false), size: 4.4 * u, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd9a0 }) };
    T.mats.low = new THREE.PointsMaterial({ map: T.mats.glow.map, size: 0.9 * u, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2b4 });      // the lights in the ground and the floodlights: a fifth of a lamp's halo, and nothing at all from far
    T.mats.glow.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n\tgl_PointSize = max(gl_PointSize, 3.0);'); }; }      // from high up a lamp is still a point of light, never less than three pixels
  return true;
}
function lampesDistrictSeen(i) { const c = tramCol(i); lampes.seen[i] = c ? c[0] : null; lampesBuildDistrict(i); }
function updateLampes(dt) {
  const T = lampes; if (!lampesReady()) return;
  const S = city.col.S, u = 1 / S;
  if ((T.t -= dt) <= 0) { const i = tramPending(T.seen); if (i < 0) T.t = 0.6; else if (tramToken()) { T.t = 0.6; lampesDistrictSeen(i); } }      // one district per pass, in a frame where neither the trams nor the buses build theirs
  const night = amb.uni.uNight.value || 0; T.mats.glow.opacity = night * 0.95; T.mats.glow.visible = night > 0.03; T.mats.low.opacity = night * 0.8; T.mats.low.visible = night > 0.03; T.mats.post.emissiveIntensity = night * 0.25;
  // what the drone can hit: the posts within a few metres of it
  if ((T.scan -= dt) <= 0) { T.scan = 0.25; const p = drone.pos, R = 14 * u, cam = camera.position, far = 800 * u; let bi = 0;
    for (const G_ of T.parts) if (G_) for (const m of G_.children) if (m.userData.c) m.visible = Math.hypot(m.userData.c[0] - cam.x, m.userData.c[1] - cam.z) < far;
    for (const G_ of T.parts) { if (!G_ || !G_.userData.posts) continue; const A = G_.userData.posts; for (let k = 0; k < A.length && bi < 10; k += 3) { const dx = A[k] - p.x, dz = A[k + 2] - p.z; if (dx > R || dx < -R || dz > R || dz < -R) continue;
      let c = T.boxes[bi]; if (!c) { c = T.boxes[bi] = { min: [0, 0, 0], max: [0, 0, 0], dogIgnore: true }; world.colliders.push(c); } bi++; const r = 0.12 * u; c.min[0] = A[k] - r; c.max[0] = A[k] + r; c.min[2] = A[k + 2] - r; c.max[2] = A[k + 2] + r; c.min[1] = A[k + 1]; c.max[1] = A[k + 1] + 8 * u; } }
    keepColliders(T.boxes); for (let k = bi; k < T.boxes.length; k++) { T.boxes[k].min[1] = -9999; T.boxes[k].max[1] = -9998; } }
}
