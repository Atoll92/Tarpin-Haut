/* ------------------------------------------------------------------ leisure over Marseille global (4 December 2026)
   The owner: « ajoute des parapentistes au dessus des calanques, avec des parcours procéduraux réalistes, de beaux modèles 3D ; des surfeurs
   à la plage de l'Huveaune, des chevaux à l'hippodrome Borély, la grande roue à Bonneveine, illuminée et animée la nuit, des feux d'artifice
   tirés au hasard sur la ville la nuit ». Data: levels/global/loisirs.json (tools/pipeline/loisirs/mkloisirs.py).
   - Paragliders: the free-flying take-offs of OpenStreetMap (the Escalette, the Mont Rose), an air made of the wind of the sky on the relief
     (the slope facing it lifts, its lee sinks) and of thermals that pulse over the spurs; each pilot flies a wing with its own polar and
     chooses its way every third of a second (lift ahead, clear of the rock and of the others, a thermal to reach), circles in a thermal up
     to the ceiling, and glides to a landing of OpenStreetMap when it can no longer stay up. Nobody flies at night or in a storm.
   - Horses: a field on the sand track of the hippodrome (traced on the aerial photograph), anticlockwise as at Borély: the start from the
     stalls, the race to the post in front of the stands, the canter back round to the stalls. Legs, neck and tail move with the gait.
   - Surfers: sets of waves roll into the bay of the Huveaune; surfers wait sitting at the line-up, paddle for a wave, ride it along its
     face to the shore and paddle back out.
   - The Grande Roue of the Escale Borély where OpenStreetMap has it: 54 m, forty-two gondolas that hang upright, turning; at night its
     spokes and rim carry lights whose patterns change (the graphics card draws them).
   - Fireworks: at night, shows at random places round the town and at random times: shells of several kinds, heard after the delay of
     their distance.
   Everything is instanced (a few draw calls a subject), drawn only near the camera; scenery: no collisions. All names start with `lois`. */
const LOIS = { url: 'levels/global/loisirs.json', para: LITE ? 6 : 14, chevaux: LITE ? 5 : 9, surf: LITE ? 5 : 10, feu: LITE ? 2600 : 8000, lampes: LITE ? 7 : 13 };
const lois = { c: {}, jobs: {}, pend: new Set(), blog: [], dropT: 0, busy: false, key: '', data: null, loading: false, t: 0, g: null, para: null, chev: null, surf: null, roue: null, feu: null, can: null, kite: null, cerf: null, plonge: null, train: null, base: null, gab: null, avi: null };
const _lm = new THREE.Matrix4(), _lm2 = new THREE.Matrix4(), _lM0 = new THREE.Matrix4(), _lq = new THREE.Quaternion(), _le = new THREE.Euler(), _lp = new V3(), _ls = new V3(), _lc = new THREE.Color(), _l0 = new THREE.Matrix4().makeScale(0, 0, 0);
const loisY = (alt) => (alt - city.data.head.alt0) / city.col.S + city.off.y;      // an altitude (m) as a height of the scene
function loisAlt(x, z) {                                                       // the ground's altitude at a point of the level (metres): the district under it when built, else the far relief
  const S = city.col.S, wx = x / S, wz = z / S, q = iaHere(wx, wz);
  if (q && q.col) { const y = iaSurf(wx, wz); if (y > -1e8) return (y - city.off.y) * S + city.data.head.alt0; }
  const F = city.far; if (F && F.mesh) { const m = F.m, lx = wx - city.off.x, lz = wz - city.off.z, c = Math.floor((lx + F.hg) / F.cc), r = Math.floor((lz + F.hg) / F.cc);
    if (c >= 0 && c < m && r >= 0 && r < m) return Math.max(0, (F.mesh.geometry.attributes.position.array[(r * m + c) * 3 + 1] + F.mesh.position.y) * S + city.data.head.alt0); }
  return 3;
}
/* --- modelling: lofted tubes with vertex colours, merged into a few meshes --- */
function loisTube(rings, seg, hex) {                                           // rings [x, y, z, rx, ry, shade]: an elliptical section at each, closed at both ends
  if (rings.length >= 3 && !LITE) {                                            // smoothed: three sections for one along a Catmull-Rom through the given ones, and half as many sides again
    const src = rings.map((r) => [r[0], r[1], r[2], r[3], r[4] === undefined ? r[3] : r[4], r[5] === undefined ? 1 : r[5]]), out = [], m = src.length, cr = (a, b, c2, d, t) => 0.5 * (2 * b + (c2 - a) * t + (2 * a - 5 * b + 4 * c2 - d) * t * t + (3 * b - a - 3 * c2 + d) * t * t * t);
    for (let i = 0; i < m - 1; i++) { const a = src[Math.max(0, i - 1)], b = src[i], c2 = src[i + 1], d = src[Math.min(m - 1, i + 2)]; for (let k = 0; k < 3; k++) { const t = k / 3, r = []; for (let q = 0; q < 6; q++) r.push(q < 3 ? cr(a[q], b[q], c2[q], d[q], t) : Math.max(0.004, q === 5 ? b[q] + (c2[q] - b[q]) * t : cr(a[q], b[q], c2[q], d[q], t))); out.push(r); } }
    out.push(src[m - 1]); rings = out; seg = Math.round(seg * 1.5);
  }
  const n = rings.length, pos = [], col = [], idx = [], c = new THREE.Color(hex), T = new V3(), U = new V3(), Sd = new V3(), Up = new V3();
  for (let i = 0; i < n; i++) { const a = rings[Math.max(0, i - 1)], b = rings[Math.min(n - 1, i + 1)], r = rings[i], sh = r[5] === undefined ? 1 : r[5]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    U.set(0, 1, 0); if (Math.abs(T.y) > 0.9) U.set(0, 0, 1); Sd.crossVectors(U, T).normalize(); Up.crossVectors(T, Sd);
    const rx = r[3], ry = r[4] === undefined ? r[3] : r[4];
    for (let k = 0; k < seg; k++) { const an = k / seg * 6.2832, cx = Math.cos(an) * rx, cy = Math.sin(an) * ry; pos.push(r[0] + Sd.x * cx + Up.x * cy, r[1] + Sd.y * cx + Up.y * cy, r[2] + Sd.z * cx + Up.z * cy); col.push(c.r * sh, c.g * sh, c.b * sh); } }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, a1 = i * seg + (k + 1) % seg, b = a + seg, b1 = a1 + seg; idx.push(a, a1, b, a1, b1, b); }
  for (const [i, flip] of [[0, true], [n - 1, false]]) { const r = rings[i], sh = r[5] === undefined ? 1 : r[5], ci = pos.length / 3; pos.push(r[0], r[1], r[2]); col.push(c.r * sh, c.g * sh, c.b * sh); for (let k = 0; k < seg; k++) { const a = i * seg + k, a1 = i * seg + (k + 1) % seg; if (flip) idx.push(ci, a1, a); else idx.push(ci, a, a1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function loisPrim(g, hex, shade) {                                             // a three.js primitive painted one colour (or by `shade(x, y, z)` → hex), ready to merge with the tubes
  g.deleteAttribute('uv'); const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(hex);
  for (let i = 0; i < p.count; i++) { if (shade) c.set(shade(p.getX(i), p.getY(i), p.getZ(i))); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
const loisStick = (a, b, w, hex, sh) => loisTube([[a[0], a[1], a[2], w, w, sh], [b[0], b[1], b[2], w, w, sh]], 4, hex);
const loisBall = (x, y, z, r, hex, sx = 1, sy = 1, sz = 1) => loisPrim(new THREE.SphereGeometry(r, LITE ? 10 : 16, LITE ? 8 : 12).scale(sx, sy, sz).translate(x, y, z), hex);
const loisBox = (x, y, z, w, h, d, hex) => loisPrim(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
const loisMemo = (k, f) => lois.c[k] || (lois.c[k] = f());                      // geometries and textures several subjects share, made once a visit to the level
function loisInst(geo, n, parent, opt = {}) {
  const mat = opt.basic ? new THREE.MeshBasicMaterial({ vertexColors: true, ...opt.mat }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, ...opt.mat }), m = new THREE.InstancedMesh(geo, mat, n);
  m.castShadow = false; m.receiveShadow = false; m.userData.noAO = true; for (let i = 0; i < n; i++) { m.setMatrixAt(i, _l0); m.setColorAt(i, _lc.set(0xffffff)); } parent.add(m); return m;
}
/* --- perf review (4 December 2026): a subject is compiled off the scene and added when its programs are ready; every mesh is culled by a
   sphere round the subject's whole room (instanced meshes: set by hand, in the mesh's own frame); a subject far beyond its reach is freed */
function loisAdd(g, x, z, alt, r) {                                             // x, z, alt, r: metres of the level
  const u = 1 / city.col.S, c = new V3(x * u, loisY(alt), z * u), R = r * u, inv = new THREE.Matrix4(), hid = [];
  g.updateMatrixWorld(true);
  g.traverse((o) => { if (!o.visible) { hid.push(o); o.visible = true; } if (!o.isMesh && !o.isPoints) return; if (o.userData.loisFree) { o.frustumCulled = false; return; } o.frustumCulled = true;
    if (o.isInstancedMesh) { inv.copy(o.matrixWorld).invert(); o.boundingSphere = new THREE.Sphere(c.clone().applyMatrix4(inv), R / (o.matrixWorld.getMaxScaleOnAxis() || 1)); } });
  lois.pend.add(g); const done = () => { if (lois.pend.delete(g) && lois.g) lois.g.add(g); };
  try { const pr = fxCompile(g, scene, !!renderer.compileAsync); if (pr && pr.then) pr.catch(() => { /* compiled at first sight then */ }).then(done); else done(); } catch { done(); }
  for (const o of hid) o.visible = false;
}
const LOIS_BUDGET = 3;                                                          // ms a frame for the builds, all subjects together (one at a time)
function loisRun(k, mk) {                                                       // builds subject k (mk gives its object, or a generator that returns it); true when it is there
  const L = lois; if (L.busy || dist.job || !freeRoam()) return false;      // nothing new while a district is built or during a timed race (what is built goes on)
  L.busy = true; let J = L.jobs[k]; const t0 = performance.now(), log = () => { if (L.blog.length < 200) L.blog.push(k + ' ' + (performance.now() - t0).toFixed(1)); };      // each slice timed, read by k80
  if (!J) { const r = mk(); if (!r || typeof r.next !== 'function') { L[k] = r; log(); return true; } J = L.jobs[k] = r; }
  let st; do st = J.next(); while (!st.done && performance.now() - t0 < LOIS_BUDGET); log(); if (!st.done) return false;
  L.jobs[k] = null; L[k] = st.value; return true;
}
function loisFree(g) {                                                          // geometries, materials, textures of a subject, but those several subjects share (loisMemo)
  if (!g) return; lois.pend.delete(g); const keep = new Set();
  for (const v of Object.values(lois.c)) { if (v && (v.isBufferGeometry || v.isTexture)) keep.add(v); else if (v && typeof v === 'object') for (const w of Object.values(v)) if (w && (w.isBufferGeometry || w.isTexture)) keep.add(w); }
  g.traverse((o) => { if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose(); const m = o.material; if (m) { if (m.map && !keep.has(m.map)) m.map.dispose(); m.dispose(); } if (o.isInstancedMesh) o.dispose(); });
  if (g.parent) g.parent.remove(g);
}
/* ================================================================== paragliders */
const LOIS_DH7 = [-1.3, -0.7, -0.3, 0, 0.3, 0.7, 1.3], LOIS_DH4 = [-1.3, -0.7, 0.7, 1.3];
const LOIS_PARA = { va: 10.2, sink: 1.12, ceil: 640, bankMax: 0.62, look: [2, 5, 10], reach: 5200 };
const LOIS_WINGS = [[0xe23a2e, 0xf7f4ea], [0x1c63c7, 0xffd23a], [0xff8a1f, 0x20264a], [0x2aa866, 0xf7f4ea], [0xf2c81e, 0x1d1f24], [0x8a3bd1, 0xf7f4ea], [0xf7f4ea, 0xe23a2e], [0x18b6c9, 0xff5fa8], [0xd91f6f, 0x20264a], [0x9ccc2e, 0x1c63c7]];
function* loisRelief(R) {                                                       // the baked ground of the calanques (25 m): the height anywhere (a generator: decoded in slices)
  const b = atob(R.h); yield; const H = new Float32Array(R.nx * R.nz); for (let i = 0; i < H.length; i++) { H[i] = (b.charCodeAt(i * 2) | (b.charCodeAt(i * 2 + 1) << 8)) / 10; if ((i & 16383) === 16383) yield; }
  const { x0, z0, cs, nx, nz } = R, at = (x, z) => { const fc = Math.min(Math.max((x - x0) / cs - 0.5, 0), nx - 1.001), fr = Math.min(Math.max((z - z0) / cs - 0.5, 0), nz - 1.001), c = fc | 0, r = fr | 0, a = fc - c, q = fr - r, i = r * nx + c;
    return (H[i] * (1 - a) + H[i + 1] * a) * (1 - q) + (H[i + nx] * (1 - a) + H[i + nx + 1] * a) * q; };
  return { H, x0, z0, cs, nx, nz, at, inside: (x, z) => x > x0 + 150 && x < x0 + nx * cs - 150 && z > z0 + 150 && z < z0 + nz * cs - 150 };
}
function* loisThermals(G, sites) {                                               // where the rock heats: the spurs and tops round the take-offs (a cell higher than all within 125 m, over 90 m)
  const T = [], { H, nx, nz, cs, x0, z0 } = G;
  for (let r = 6; r < nz - 6; r++) { if (r % 3 === 0) yield; for (let c = 6; c < nx - 6; c++) { const h = H[r * nx + c]; if (h < 90) continue; let top = true; for (let dr = -5; dr <= 5 && top; dr++) for (let dc = -5; dc <= 5; dc++) if (H[(r + dr) * nx + c + dc] > h) { top = false; break; } if (!top) continue;
    const x = x0 + (c + 0.5) * cs, z = z0 + (r + 0.5) * cs; let near = 1e9; for (const s of sites) near = Math.min(near, Math.hypot(s.x - x, s.z - z)); if (near > 1700) continue;
    const k = T.length; T.push({ x, z, h, r: 80 + (k * 37 % 40), w: 3.1 + (k * 53 % 17) / 10, per: 260 + (k * 71 % 160), ph: (k * 97 % 100) / 100 }); } }
  sites.forEach((s, i) => { T.push({ x: s.x, z: s.z, h: s.alt - 40, r: 95, w: 3.6 + i * 0.3, per: 300 + i * 45, ph: i * 0.37 % 1 }); });      // and the house thermal of each take-off
  return T;
}
function loisAir(A, x, z, alt, t) {                                             // the air's climb (m/s) at a point: the slope facing the wind lifts it, its lee pulls it down, the thermals pulse
  const G = A.G, e = 30, agl = alt - G.at(x, z), ux = A.wx / A.ws, uz = A.wz / A.ws, sx = x - ux * Math.min(120, agl * 0.6), sz = z - uz * Math.min(120, agl * 0.6);
  const slope = (G.at(sx + ux * e, sz + uz * e) - G.at(sx - ux * e, sz - uz * e)) / (2 * e); let w = A.ws * slope * (slope > 0 ? 0.95 : 0.55) * Math.exp(-Math.max(0, agl - 15) / 110);
  if (w > 3.2) w = 3.2; if (w < -2.5) w = -2.5;
  for (const T of A.T) { const up = alt - T.h, lean = Math.max(0, up) / T.w, dx = x - (T.x + A.wx * lean * 0.6), dz = z - (T.z + A.wz * lean * 0.6), d2 = (dx * dx + dz * dz) / (T.r * T.r); if (d2 > 6) continue;
    const c = (t / T.per + T.ph) % 1, on = c < 0.8 ? Math.min(1, c * 12, (0.8 - c) * 12) : 0; w += T.w * on * A.sun * (Math.exp(-d2) * 1.25 - 0.25 * Math.exp(-d2 / 3)) * Math.min(1, Math.max(0, (up + 60) / 80)); }
  if (alt > LOIS_PARA.ceil - 120) w *= Math.max(0, (LOIS_PARA.ceil - alt) / 120);
  return w;
}
function loisParaGoal(A, p, t) {                                               // a thermal that is working now and within the glide, the nearer the likelier
  let best = null, bs = 0; for (const T of A.T) { const c = (t / T.per + T.ph) % 1; if (c > 0.6) continue; const d = Math.hypot(T.x - p.x, T.z - p.z); if (d < 60 || d > p.rayon || p.alt < T.h - 30 + d / 6.5) continue; const s = Math.random() * (1 - d / 2400) * (T === p.last ? 0.3 : 1); if (s > bs) { bs = s; best = T; } }
  return best;
}
function loisParaLaunch(A, p, t) {                                              // off a take-off, down the slope and into the wind
  const G = A.G, S = A.offs[(Math.random() * A.offs.length) | 0], a = Math.random() * 6.283, r = Math.random() * 14; p.x = S.x + Math.cos(a) * r; p.z = S.z + Math.sin(a) * r; p.alt = G.at(p.x, p.z) + 2.5;
  let best = 0, bs = -1e9; for (let k = 0; k < 16; k++) { const h = k / 16 * 6.283, dx = Math.cos(h), dz = Math.sin(h), drop = p.alt - G.at(p.x + dx * 60, p.z + dz * 60), s = drop * 0.05 - (dx * A.wx + dz * A.wz) / A.ws; if (s > bs) { bs = s; best = h; } }
  p.hd = best; p.bank = 0; p.want = 0; p.st = 'vol'; p.since = t; p.low = 0; p.circ = 0; p.land = null; p.site = S; p.vz = 0; p.goal = loisParaGoal(A, p, t); p.gt = t + 50 + Math.random() * 90;
}
function loisParaScore(A, p, t, dh, others) {                                   // how good it is to turn by dh: lift ahead, clear of the rock and of the others, near home, towards the goal
  const P = LOIS_PARA, G = A.G; let s = -Math.abs(dh) * 0.35; const hd = p.hd + dh;
  for (let k = 0; k < 3; k++) { const T = P.look[k], h = p.hd + dh * (k ? 1 : 0.5), x = p.x + (Math.cos(h) * P.va + A.wx) * T, z = p.z + (Math.sin(h) * P.va + A.wz) * T, alt = p.alt - 0.6 * T, g = G.at(x, z), agl = alt - g;
    if (agl < 20) s -= 60 + (20 - agl) * 2; else if (agl < p.marge) s -= (p.marge - agl) * 0.3;
    if (g < 0.5 && alt < 60) s -= 6;                                           // low over the sea: no
    s += loisAir(A, x, z, alt, t) * (k ? 1.6 : 2.2) * p.gout;
    if (!G.inside(x, z)) s -= 30;
    const dH = Math.hypot(x - p.site.x, z - p.site.z); if (dH > p.rayon) s -= (dH - p.rayon) * 0.02;
    if (p.goal) s -= Math.hypot(x - p.goal.x, z - p.goal.z) * 0.02;
    for (const o of others) if (o !== p && o.st !== 'sol') { const d = Math.hypot(o.x - x, o.z - z, (o.alt - alt) * 2); if (d < 45) s -= (45 - d) * 0.12; } }
  return s + Math.sin(t * p.wf + p.wp + hd * 1.7) * p.fant;                     // each pilot's own fancy
}
function loisParaStep(A, p, dt, t, others) {
  const P = LOIS_PARA, G = A.G;
  if (p.st === 'sol') { if (t > p.since && !A.stop) loisParaLaunch(A, p, t); return; }
  const g = G.at(p.x, p.z), agl = p.alt - g, air = loisAir(A, p.x, p.z, p.alt, t); p.air = air;
  if ((p.think -= dt) <= 0) { p.think = 0.3 + Math.random() * 0.1;
    if (p.st === 'vol') {
      if (air < 0.3) p.low += 0.35; else p.low = Math.max(0, p.low - 0.7);
      let L = null, bd = 1e9; for (const l of A.lands) { const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < bd) { bd = d; L = l; } }      // the landing in reach decides when to leave: the glide to it, with a margin
      const need = L.alt + bd / 7 + 22; if ((p.alt < need && air < 1 && !p.circ) || (p.low > 45 && agl < 60) || A.stop) { p.st = 'approche'; p.land = L; }
      if (t > p.gt && !p.circ) { p.gt = t + 60 + Math.random() * 120; p.goal = loisParaGoal(A, p, t); }
      if (p.goal && Math.hypot(p.goal.x - p.x, p.goal.z - p.z) < 70) { p.last = p.goal; p.goal = null; p.gt = t + 25; }
      if (p.circ) { if (air < 0.4 || p.alt > P.ceil - 40) { if ((p.out += 0.35) > 2.5) { p.circ = 0; p.gt = 0; } } else p.out = 0; p.want = p.circ * 0.5; }
      else if (air > 1.0 && agl > 40 && p.alt < P.ceil - 90) { p.circ = Math.random() < 0.5 ? 1 : -1; p.out = 0; p.want = p.circ * 0.5; }
      else { let bs = -1e9, b2 = 0; for (const dh of LOIS_DH7) { const s = loisParaScore(A, p, t, dh, others); if (s > bs) { bs = s; b2 = dh; } } p.want = Math.max(-P.bankMax, Math.min(P.bankMax, b2 * 0.75)); }
      if (p.circ) { const x = p.x + Math.cos(p.hd) * 50, z = p.z + Math.sin(p.hd) * 50; if (p.alt - 20 - G.at(x, z) < 14) p.circ = 0; }      // a circle that would brush the rock is given up
    } else if (p.st === 'approche') {
      const L = p.land, dx = L.x - p.x, dz = L.z - p.z, d = Math.hypot(dx, dz), h = p.alt - L.alt; let aim = Math.atan2(dz, dx);
      if (h > d / 4.5 + 12 && d < 160) aim += Math.sin(t * 0.25 + p.wp) > 0 ? 1.35 : -1.35;                   // too high near the field: S-turns across it
      else if (d < 120 && h < 30) aim = Math.atan2(-A.wz, -A.wx) * 0.6 + aim * 0.4;                         // final, into the wind
      let dh = aim - p.hd; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const ax = p.x + Math.cos(p.hd) * 45, az = p.z + Math.sin(p.hd) * 45; if (p.alt - 5 - G.at(ax, az) < 10 && d > 80) { let bs = -1e9; for (const q of LOIS_DH4) { const s = loisParaScore(A, p, t, q, others); if (s > bs) { bs = s; dh = q; } } }
      p.want = Math.max(-P.bankMax, Math.min(P.bankMax, dh * 0.9));
    }
  }
  p.bank += (p.want - p.bank) * Math.min(1, dt * 1.6); const cb = Math.cos(p.bank);
  p.hd += 9.81 * Math.tan(p.bank) / P.va * dt;
  let sink = P.sink / Math.pow(cb, 1.5), va = P.va;
  if (p.st === 'approche' && agl < 4) { sink *= Math.max(0.25, agl / 4); va *= Math.max(0.45, agl / 4); }      // the flare
  const vz = air - sink; p.vz += (vz - p.vz) * Math.min(1, dt * 1.2);
  p.x += (Math.cos(p.hd) * va + A.wx) * dt; p.z += (Math.sin(p.hd) * va + A.wz) * dt; p.alt += p.vz * dt;
  const g2 = G.at(p.x, p.z);
  if (p.st === 'approche' && p.alt - g2 < 1.2) { p.st = 'sol'; p.since = t + 25 + Math.random() * 70; p.alt = g2 + 1.2; return; }
  if (p.alt < g2 + 9 && p.st === 'vol' && t - p.since > 12) p.alt = g2 + 9;                                   // never into the rock
  if (p.alt < g2 + 1.2) p.alt = g2 + 1.2;
}
function* loisParaWorld(D) {                                                    // the take-offs (over 100 m, and the top of the Mont Rose), the landings, the thermals
  const G = yield* loisRelief(D.relief), offs = D.sites.filter((s) => s.alt > 100 || /rose/i.test(s.nom)).map((s) => ({ ...s })), lands = D.sites.filter((s) => s.alt <= 100).map((s) => ({ ...s }));
  for (const s of offs) if (s.alt < 100) { let bh = 0, tx = s.x, tz = s.z; for (let dx = -200; dx <= 200; dx += 25) for (let dz = -200; dz <= 200; dz += 25) { const h = G.at(s.x + dx, s.z + dz); if (h > bh) { bh = h; tx = s.x + dx; tz = s.z + dz; } } s.x = tx; s.z = tz; s.alt = bh; }
  let cx = 0, cz = 0; for (const s of offs) { cx += s.x / offs.length; cz += s.z / offs.length; }
  yield; const T = yield* loisThermals(G, offs);
  return { G, offs, lands, T, wx: 3, wz: 4, ws: 5, sun: 1, stop: false, cx, cz };
}
function loisParaNew(i) { return { st: 'sol', since: i * 7 + Math.random() * 8, x: 0, z: 0, alt: 0, hd: 0, bank: 0, want: 0, think: 0, vz: 0, air: 0, low: 0, circ: 0, out: 0, wf: 0.02 + Math.random() * 0.03, wp: Math.random() * 6.28, marge: 28 + Math.random() * 30, gout: 0.7 + Math.random() * 0.6, rayon: 700 + Math.random() * 1100, fant: 0.5 + Math.random() * 1.3, site: null, land: null, goal: null, last: null, gt: 0, sway: Math.random() * 6.28, size: 0.94 + Math.random() * 0.12 }; }
function loisWingGeo() {                                                        // the canopy: thirty cells on an arc, an aerofoil that swells between the ribs; two meshes (the panels of each colour); the line fixings
  const NS = 60, TC = [0, 0.04, 0.15, 0.35, 0.65, 1, 0.65, 0.35, 0.15, 0.04], PF = [0, 0.45, 0.85, 1, 0.6, 0, -0.21, -0.35, -0.3, -0.16], NC = TC.length, R = 4.9, Y0 = 7.0, pos = [], col = [], iA = [], iB = [];
  const at = (s, j, out) => { const th = s * 1.2, c = 2.75 * (1 - 0.7 * Math.pow(Math.abs(s), 2.6)), bump = Math.abs(Math.sin(Math.PI * (s + 1) * 15)), tk = 0.16 * (1 + 0.22 * bump) * c * PF[j], zle = 0.95 - 0.55 * s * s;
    out[0] = R * Math.sin(th) + Math.sin(th) * tk; out[1] = Y0 + R * (Math.cos(th) - 1) + Math.cos(th) * tk; out[2] = zle - TC[j] * c; return out; };
  const v = [0, 0, 0];
  for (let i = 0; i <= NS; i++) { const s = i / NS * 2 - 1; for (let j = 0; j < NC; j++) { at(s, j, v); pos.push(v[0], v[1], v[2]); const sh = (j > 5 ? 0.78 : 1) * (i % 2 ? 1 : 0.9); col.push(sh, sh, sh); } }
  for (let i = 0; i < NS; i++) { const s = Math.abs((i + 0.5) / NS * 2 - 1); for (let j = 0; j < NC; j++) { const j1 = (j + 1) % NC, a = i * NC + j, a1 = i * NC + j1, b = a + NC, b1 = a1 + NC, tc = (TC[j] + TC[j1 === 0 ? 0 : j1]) / 2, upper = j < 5;
      const accent = upper ? (tc < 0.1 || s - 0.45 * tc > 0.62 || (s < 0.1 && tc > 0.3)) : (s > 0.3 && s < 0.42) || s > 0.86; (accent ? iB : iA).push(a, b, a1, a1, b, b1); } }
  const P = new THREE.Float32BufferAttribute(pos, 3), C = new THREE.Float32BufferAttribute(col, 3), full = new THREE.BufferGeometry(); full.setAttribute('position', P); full.setIndex(iA.concat(iB)); full.computeVertexNormals();
  const mk = (ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', full.attributes.normal); g.setAttribute('color', C); g.setIndex(ix); return g; };
  return { a: mk(iA), b: mk(iB), fix: (s, j) => at(s, j, [0, 0, 0]) };
}
function loisPilotGeo(fix) {                                                    // the pilot sitting in a pod harness, arms up on the brakes; the risers and the lines up to the canopy
  const parts = [], dark = 0x22252b, lines = [];
  parts.push(loisTube([[0, -0.2, 1.08, 0.06, 0.06, 0.25], [0, -0.2, 0.9, 0.16, 0.14, 0.3], [0, -0.17, 0.4, 0.23, 0.2], [0, -0.08, -0.05, 0.28, 0.26], [0, 0.2, -0.32, 0.26, 0.29], [0, 0.6, -0.4, 0.2, 0.2, 0.3], [0, 0.72, -0.4, 0.08, 0.08, 0.3]], 10, 0xffffff));      // the pod and the back protection: the pilot's colour
  parts.push(loisTube([[0, 0.05, -0.12, 0.2, 0.17], [0, 0.4, -0.2, 0.22, 0.17], [0, 0.72, -0.22, 0.21, 0.15], [0, 0.82, -0.2, 0.09, 0.09]], 8, dark));
  parts.push(loisBall(0, 0.99, -0.17, 0.15, 0xffffff, 1, 1.05, 1.1)); parts.push(loisBall(0, 0.96, -0.05, 0.1, 0x15171a, 1.1, 0.7, 0.8));      // helmet, visor
  for (const sd of [-1, 1]) { parts.push(loisTube([[sd * 0.24, 0.7, -0.2, 0.065, 0.065], [sd * 0.34, 0.9, -0.02, 0.055, 0.055], [sd * 0.36, 1.14, 0.06, 0.045, 0.045]], 6, dark)); parts.push(loisBall(sd * 0.36, 1.18, 0.06, 0.055, 0x2b2b2b));
    const riser = [sd * 0.26, 1.32, 0.02]; lines.push(loisStick([sd * 0.2, 0.42, -0.05], riser, 0.016, 0x15171a));
    for (const [j, zr] of [[9, 0.12], [8, 0.04], [7, -0.06]]) for (const s of [0.07, 0.24, 0.42, 0.6, 0.78, 0.93]) { const f = fix(sd * s, j); lines.push(loisStick([riser[0], riser[1], riser[2] + zr], f, 0.007, 0x3a3d44)); }
    for (const s of [0.3, 0.6, 0.88]) { const f = fix(sd * s, 5); lines.push(loisStick([sd * 0.36, 1.2, 0.06], f, 0.006, 0x3a3d44)); } }
  return { pilot: mergeGeometries(parts), lines: mergeGeometries(lines) };
}
function* loisParaBuild(D) {
  const A = yield* loisParaWorld(D); yield; const W = loisMemo('wing', loisWingGeo); yield; const Pg = loisPilotGeo(W.fix); yield;
  const g = new THREE.Group(), n = fx.quality === 'medium' ? Math.min(8, LOIS.para) : LOIS.para, wm = { side: THREE.DoubleSide, roughness: 0.62 };
  const P = { g, A, ps: [], wa: loisInst(W.a, n, g, { mat: wm }), wb: loisInst(W.b, n, g, { mat: wm }), li: loisInst(Pg.lines, n, g, { basic: true }), pi: loisInst(Pg.pilot, n, g), t: Math.random() * 500, acc: 0 };
  const HARN = [0xe23a2e, 0x1c63c7, 0x2b2f38, 0xf2c81e, 0x2aa866, 0xff8a1f, 0xf7f4ea];
  for (let i = 0; i < n; i++) { P.ps.push(loisParaNew(i)); const w = LOIS_WINGS[(i * 7 + 3) % LOIS_WINGS.length]; P.wa.setColorAt(i, _lc.set(w[0])); P.wb.setColorAt(i, _lc.set(w[1])); P.pi.setColorAt(i, _lc.set(HARN[(i * 3) % HARN.length])); }
  for (const m of [P.wa, P.wb, P.pi]) m.instanceColor.needsUpdate = true;
  P.ms = [P.wa, P.wb, P.li, P.pi]; P.pre = 2400; g.visible = false;            // ten minutes flown before anyone looks (2 ms a frame, hidden until then): the sky is already peopled
  loisAdd(g, A.cx, A.cz, 300, 3600); return P;
}
function loisParaFrame(dt, cx, cz, night, storm, Pa) {
  const L = lois, D = L.data; if (!D.sites || !D.sites.length) return; if (!L.paraC) { let x = 0, z = 0; for (const q of D.sites) { x += q.x / D.sites.length; z += q.z / D.sites.length; } L.paraC = [x, z]; }
  if (!L.para) { if (!L.jobs.para && Math.hypot(cx - L.paraC[0], cz - L.paraC[1]) > LOIS_PARA.reach + 600) return; loisRun('para', () => loisParaBuild(D)); return; }
  const P = L.para, A = P.A, S = city.col.S, u = 1 / S, far = Math.hypot(cx - A.cx, cz - A.cz) > LOIS_PARA.reach; P.g.visible = !far && !night && !P.pre; if (far) return;
  if (P.pre > 0) { const t0 = performance.now(); while (P.pre > 0 && performance.now() - t0 < 2) { P.pre--; P.t += 0.25; for (const p of P.ps) loisParaStep(A, p, 0.25, P.t, P.ps); } return; }
  const W = amb.uni.uWindDir.value, wl = Math.hypot(W.x, W.y) || 1, wind = Pa ? Pa.wind : 0.3; A.ws = 3.6 + 4.2 * Math.min(1, wind); A.wx = W.x / wl * A.ws; A.wz = W.y / wl * A.ws; A.sun = Pa ? clamp(1 - Pa.night * 3, 0.45, 1) : 1; A.stop = !!(night || storm);
  P.acc = Math.min(P.acc + dt, 0.3); while (P.acc >= 0.05) { P.acc -= 0.05; P.t += 0.05; for (const p of P.ps) loisParaStep(A, p, 0.05, P.t, P.ps); }
  if (night) return; const y0 = loisY(0);
  for (let i = 0; i < P.ps.length; i++) { const p = P.ps[i];
    if (p.st === 'sol') { for (const m of P.ms) m.setMatrixAt(i, _l0); continue; }
    const k = Math.min(1, (P.t - p.since) / 2.5), sw = Math.sin(P.t * 0.9 + p.sway) * 0.035, pitch = clamp(-p.vz * 0.03, -0.12, 0.12) + Math.sin(P.t * 0.55 + p.sway * 2) * 0.03, sc = u * p.size * (0.35 + 0.65 * k);
    _lq.setFromEuler(_le.set(pitch, Math.PI / 2 - p.hd, p.bank * 1.25 + sw, 'YXZ')); _lm.compose(_lp.set(p.x * u, y0 + p.alt * u, p.z * u), _lq, _ls.set(sc, sc, sc));
    P.wa.setMatrixAt(i, _lm); P.wb.setMatrixAt(i, _lm); P.li.setMatrixAt(i, _lm); P.pi.setMatrixAt(i, _lm); }
  for (const m of P.ms) m.instanceMatrix.needsUpdate = true;
}
/* ================================================================== the horses of the hippodrome Borély */
const LOIS_COATS = [0x6b3d1f, 0x4a2a16, 0x8a4b22, 0x2a1c14, 0x9a9690, 0x5a3219, 0x7a4424, 0x1c1512, 0xb07a42];
const LOIS_SILKS = [0xe23a2e, 0x1c63c7, 0xf2c81e, 0x2aa866, 0xff5fa8, 0xf7f4ea, 0xff8a1f, 0x8a3bd1, 0x18b6c9];
function loisTrack(D) {                                                         // the centre line, anticlockwise, a point every 3 m or so (closed Catmull-Rom through the traced points)
  const src = D.piste.pts.slice().reverse(), n = src.length, X = [], Z = [], Y = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++) { const a = src[(i + n - 1) % n], b = src[i], c = src[(i + 1) % n], d = src[(i + 2) % n], m = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 3)); for (let k = 0; k < m; k++) { const t = k / m; X.push(cr(a[0], b[0], c[0], d[0], t)); Z.push(cr(a[1], b[1], c[1], d[1], t)); Y.push(b[2] + (c[2] - b[2]) * t); } }
  const m = X.length, cum = new Float32Array(m + 1); let mx = 0, mz = 0; for (let i = 0; i < m; i++) { const j = (i + 1) % m; cum[i + 1] = cum[i] + Math.hypot(X[j] - X[i], Z[j] - Z[i]); mx += X[i] / m; mz += Z[i] / m; }
  const T = { X, Z, Y, cum, m, len: cum[m], mx, mz };
  T.at = (s, lat, o) => { s = ((s % T.len) + T.len) % T.len; let lo = 0, hi = m; while (hi - lo > 1) { const q = (lo + hi) >> 1; if (cum[q] <= s) lo = q; else hi = q; } const j = (lo + 1) % m, f = (s - cum[lo]) / ((cum[lo + 1] - cum[lo]) || 1e-6), dx = X[j] - X[lo], dz = Z[j] - Z[lo], l = Math.hypot(dx, dz) || 1e-6, tx = dx / l, tz = dz / l;
    let nx = -tz, nz = tx; const px = X[lo] + dx * f, pz = Z[lo] + dz * f; if (nx * (mx - px) + nz * (mz - pz) > 0) { nx = -nx; nz = -nz; }      // (nx, nz): towards the outside of the oval
    o.x = px + nx * lat; o.z = pz + nz * lat; o.y = Y[lo] + (Y[j] - Y[lo]) * f; o.tx = tx; o.tz = tz; return o; };
  T.near = (x, z) => { let b = 0, bd = 1e9; for (let i = 0; i < m; i++) { const d = Math.hypot(X[i] - x, Z[i] - z); if (d < bd) { bd = d; b = i; } } return cum[b]; };
  return T;
}
function* loisHorseGeo() {                                                       // a thoroughbred in six pieces that move (forward is +z, metres), and its jockey
  const dk = 0.42, torso = loisTube([[0, 1.4, -1.08, 0.1, 0.13], [0, 1.4, -0.98, 0.27, 0.3], [0, 1.37, -0.75, 0.33, 0.37], [0, 1.31, -0.4, 0.325, 0.37], [0, 1.26, 0.05, 0.345, 0.41], [0, 1.29, 0.5, 0.33, 0.43], [0, 1.36, 0.85, 0.27, 0.37], [0, 1.43, 1.06, 0.17, 0.26], [0, 1.46, 1.14, 0.08, 0.12]], 16, 0xffffff);
  const neck = mergeGeometries([loisTube([[0, -0.1, -0.14, 0.22, 0.33], [0, 0.14, 0.18, 0.19, 0.3], [0, 0.38, 0.42, 0.15, 0.24], [0, 0.58, 0.6, 0.125, 0.19], [0, 0.68, 0.72, 0.12, 0.17], [0, 0.66, 0.84, 0.125, 0.165], [0, 0.52, 1.04, 0.105, 0.135], [0, 0.36, 1.24, 0.08, 0.095, 0.8], [0, 0.28, 1.34, 0.075, 0.08, 0.6], [0, 0.25, 1.38, 0.04, 0.045, 0.5]], 10, 0xffffff),
    loisTube([[0, 0.06, -0.24, 0.035, 0.07, 0.25], [0, 0.36, 0.16, 0.035, 0.085, 0.25], [0, 0.6, 0.42, 0.03, 0.08, 0.25], [0, 0.8, 0.62, 0.025, 0.05, 0.25]], 5, 0xffffff),      // the mane
    loisTube([[0.075, 0.78, 0.7, 0.04, 0.028], [0.09, 0.95, 0.67, 0.006, 0.006]], 5, 0xffffff), loisTube([[-0.075, 0.78, 0.7, 0.04, 0.028], [-0.09, 0.95, 0.67, 0.006, 0.006]], 5, 0xffffff)]);      // the ears
  yield; const upF = loisTube([[0, 0.1, 0, 0.14, 0.2], [0, -0.3, 0.02, 0.1, 0.13], [0, -0.74, 0, 0.058, 0.07], [0, -0.8, 0, 0.062, 0.07]], 8, 0xffffff);      // fore: shoulder to knee
  const upH = loisTube([[0, 0.12, 0.02, 0.17, 0.27], [0, -0.3, 0.05, 0.11, 0.17], [0, -0.74, 0, 0.055, 0.075], [0, -0.8, 0, 0.06, 0.07]], 8, 0xffffff);      // hind: thigh and gaskin to the hock
  const low = mergeGeometries([loisTube([[0, 0.02, 0, 0.055, 0.062, 0.7], [0, -0.3, 0, 0.04, 0.046, dk], [0, -0.56, 0.01, 0.045, 0.05, dk], [0, -0.63, 0.04, 0.05, 0.055, dk]], 7, 0xffffff), loisTube([[0, -0.61, 0.045, 0.055, 0.06, 0.16], [0, -0.72, 0.07, 0.07, 0.075, 0.16]], 7, 0xffffff)]);      // the cannon, the pastern, the hoof
  const tail = loisTube([[0, 0, 0, 0.05, 0.05, 0.3], [0, -0.05, -0.2, 0.085, 0.085, 0.25], [0, -0.32, -0.5, 0.1, 0.1, 0.22], [0, -0.72, -0.68, 0.075, 0.075, 0.2], [0, -1.02, -0.72, 0.02, 0.02, 0.2]], 6, 0xffffff);
  yield;
  // the jockey, crouched over the withers: silks (body, arms, cap) take the stable's colour; breeches, boots, saddle and number cloth do not
  const silks = [loisTube([[0, 1.98, -0.12, 0.15, 0.15], [0, 2.08, 0.12, 0.17, 0.16], [0, 2.16, 0.42, 0.18, 0.15], [0, 2.2, 0.58, 0.1, 0.1]], 8, 0xffffff), loisBall(0, 2.33, 0.68, 0.125, 0xffffff, 1, 0.95, 1.1), loisBox(0, 2.29, 0.83, 0.16, 0.02, 0.1, 0xffffff)];
  const rest = [loisBall(0, 2.27, 0.74, 0.1, 0xd9a583, 0.9, 0.9, 0.8), loisBox(0, 1.71, 0.2, 0.5, 0.05, 0.62, 0xf4f1ea), loisBox(0, 1.75, 0.12, 0.3, 0.06, 0.42, 0x3a2416)];
  for (const sd of [-1, 1]) { silks.push(loisTube([[sd * 0.17, 2.16, 0.48, 0.055, 0.055], [sd * 0.2, 1.98, 0.7, 0.048, 0.048], [sd * 0.13, 1.9, 0.92, 0.04, 0.04]], 6, 0xffffff));
    rest.push(loisTube([[sd * 0.1, 1.98, -0.08, 0.09, 0.09], [sd * 0.25, 1.86, 0.3, 0.075, 0.075], [sd * 0.3, 1.8, 0.4, 0.06, 0.06]], 6, 0xf4f1ea), loisTube([[sd * 0.3, 1.8, 0.4, 0.058, 0.058], [sd * 0.34, 1.52, 0.2, 0.05, 0.05], [sd * 0.35, 1.44, 0.16, 0.05, 0.05]], 6, 0x17181b), loisBox(sd * 0.36, 1.41, 0.24, 0.07, 0.05, 0.2, 0x17181b), loisBall(sd * 0.13, 1.89, 0.95, 0.045, 0xd9a583),
      loisStick([sd * 0.13, 1.89, 0.95], [sd * 0.06, 1.9, 1.9], 0.008, 0x2a1a10)); }      // thigh, boot, foot, hand, rein
  return { torso, neck, upF, upH, low, tail, silks: mergeGeometries(silks), rest: mergeGeometries(rest) };
}
function* loisChevBuild(D) {
  const G = yield* loisHorseGeo(); yield; const T = loisTrack(D); yield;
  const g = new THREE.Group(), n = LOIS.chevaux, sF = T.near(D.piste.arrivee[0], D.piste.arrivee[1]), coat = { roughness: 0.55 };
  const C = { g, T, n, sS: sF + 250, D: T.len - 250, phase: 'attente', wait: 6, hs: [], torso: loisInst(G.torso, n, g, { mat: coat }), neck: loisInst(G.neck, n, g, { mat: coat }), upF: loisInst(G.upF, n * 2, g, { mat: coat }), upH: loisInst(G.upH, n * 2, g, { mat: coat }), low: loisInst(G.low, n * 4, g, { mat: coat }), tail: loisInst(G.tail, n, g), silks: loisInst(G.silks, n, g), rest: loisInst(G.rest, n, g) };
  for (let i = 0; i < n; i++) { C.hs.push({ q: -0.5 - (i % 2) * 0.2, v: 0, lat: -8 + i * (11 / Math.max(1, n - 1)), ph: Math.random(), base: 15.3 + Math.random() * 1.5, f: 0.11 + Math.random() * 0.12, p: Math.random() * 6.28, kick: Math.random() * 1.2, size: 0.96 + Math.random() * 0.08, done: false, o: {} });
    const c = LOIS_COATS[(i * 4 + 1) % LOIS_COATS.length]; for (const m of [C.torso, C.neck, C.tail]) m.setColorAt(i, _lc.set(c)); for (let k = 0; k < 2; k++) { C.upF.setColorAt(i * 2 + k, _lc.set(c)); C.upH.setColorAt(i * 2 + k, _lc.set(c)); } for (let k = 0; k < 4; k++) C.low.setColorAt(i * 4 + k, _lc.set(c)); C.silks.setColorAt(i, _lc.set(LOIS_SILKS[i % LOIS_SILKS.length])); }
  for (const m of [C.torso, C.neck, C.upF, C.upH, C.low, C.tail, C.silks]) m.instanceColor.needsUpdate = true;
  yield;
  // the starting stalls across the track and the winning post
  const fix = [], o = {}, S = city.col.S, u = 1 / S, y0 = loisY(0); T.at(C.sS - 1.2, 0, o); const st = [];
  const o1 = T.at(C.sS - 1.2, 1, {}), sg = (o1.x - o.x) * o.tz - (o1.z - o.z) * o.tx > 0 ? 1 : -1, sp = 11 / Math.max(1, n - 1);      // local +x of the stalls: towards the outside when sg is 1
  for (let k = 0; k <= n; k++) { const x = sg * (-9.5 - sp / 2 + k * sp); for (const z of [-1.5, 1.5]) st.push(loisStick([x, 0, z], [x, 2.5, z], 0.05, 0xf4f1ea)); st.push(loisBox(x, 1.15, 0, 0.08, 0.9, 3, 0x1d6b3a), loisStick([x, 2.5, -1.5], [x, 2.5, 1.5], 0.05, 0xf4f1ea)); }
  st.push(loisBox(sg * (-9.5 - sp / 2 + n * sp / 2), 2.62, -1.5, n * sp + 0.3, 0.3, 0.12, 0x1d6b3a), loisBox(sg * (-9.5 - sp / 2 + n * sp / 2), 2.62, 1.5, n * sp + 0.3, 0.3, 0.12, 0x1d6b3a));
  const stalls = new THREE.Mesh(mergeGeometries(st), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); stalls.scale.setScalar(u); stalls.position.set(o.x * u, y0 + o.y * u, o.z * u); stalls.rotation.y = Math.atan2(o.tx, o.tz); g.add(stalls);
  T.at(sF, -12.5, o); const post = new THREE.Mesh(mergeGeometries([loisStick([0, 0, 0], [0, 4.2, 0], 0.07, 0xf4f1ea), loisPrim(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 20).rotateX(Math.PI / 2).translate(0, 4.6, 0), 0xd4202a)]), stalls.material); post.scale.setScalar(u); post.position.set(o.x * u, y0 + o.y * u, o.z * u); post.rotation.y = Math.atan2(o.tx, o.tz) + Math.PI / 2; g.add(post);
  for (const m of [stalls, post]) { m.matrixAutoUpdate = false; m.updateMatrix(); }
  C.ms = [C.torso, C.neck, C.upF, C.upH, C.low, C.tail, C.silks, C.rest]; let r = 0; for (let i = 0; i < T.m; i++) r = Math.max(r, Math.hypot(T.X[i] - T.mx, T.Z[i] - T.mz));
  loisAdd(g, T.mx, T.mz, T.Y[0] || 0, r + 40); return C;
}
function loisLeg(mUp, mLow, iu, il, px, py, pz, aU, aL, Lu) {                   // a leg of two pieces: the upper turns at its pivot, the lower hangs from its end
  _lm.makeRotationX(aU); _lm.setPosition(px, py, pz); _lm2.multiplyMatrices(_lM0, _lm); mUp.setMatrixAt(iu, _lm2);
  _lm.makeRotationX(aL); _lm.setPosition(px, py - Lu * Math.cos(aU), pz - Lu * Math.sin(aU)); _lm2.multiplyMatrices(_lM0, _lm); mLow.setMatrixAt(il, _lm2);
}
function loisChevFrame(dt, cx, cz, night) {
  const L = lois, D = L.data; if (!D.piste) return; const far = Math.hypot(cx - 150, cz - 4460) > 1100 || night; if (far && !L.chev) return; if (!L.chev && !loisRun('chev', () => loisChevBuild(D))) return;
  const C = L.chev, T = C.T, S = city.col.S, u = 1 / S; C.g.visible = !far; if (far) return; const y0 = loisY(0);
  // the field: wait in the stalls, race to the post, canter round to the stalls
  if (C.phase === 'attente') { if ((C.wait -= dt) <= 0) { C.phase = 'course'; for (const h of C.hs) { h.done = false; h.kick = Math.random() * 1.2; h.base = 15.3 + Math.random() * 1.5; } } }
  let allIn = true;
  for (const h of C.hs) { let vt = 0;
    if (C.phase === 'course') { if (h.q < C.D) vt = h.base + 1.1 * Math.sin(L.t * h.f + h.p) + (h.q > C.D - 320 ? h.kick : 0); else { h.done = true; vt = Math.min(6.5, Math.sqrt(Math.max(0, 2 * 1.3 * (T.len - 0.6 - h.q))) + 0.25); if (h.q >= T.len - 0.7) vt = 0; } if (vt > 0 || h.v > 0.05) allIn = false; }
    h.v += clamp(vt - h.v, -5 * dt, 3.6 * dt); if (h.v < 0.02 && vt === 0) h.v = 0; h.q += h.v * dt; h.ph = (h.ph + h.v * dt / (1.6 + 0.3 * h.v)) % 1; }
  if (C.phase === 'course' && allIn) { C.phase = 'attente'; C.wait = 12 + Math.random() * 8; for (const h of C.hs) h.q = -0.5 - Math.random() * 0.3; }
  for (let i = 0; i < C.n; i++) { const h = C.hs[i], o = T.at(C.sS + h.q, h.lat * (C.phase === 'course' && !h.done ? Math.max(0.62, 1 - h.q / 400) : h.done ? 0.62 + 0.38 * clamp((h.q - C.D) / 200, 0, 1) : 1) - 1.5, h.o), k = clamp((h.v - 2) / 10, 0, 1), walk = h.v < 3.2, f = h.ph * 6.2832, idle = h.v < 0.1;
    const o2 = T.at(C.sS + h.q + 4, 0, _lTmp), bend = (o.tx * o2.tz - o.tz * o2.tx), bob = idle ? 0 : (walk ? 0.012 : 0.03 + 0.05 * k) * Math.sin(f * (walk ? 2 : 1) + 3.9), pitch = idle ? 0 : (walk ? 0.006 : 0.02 + 0.04 * k) * Math.sin(f + 1.2), sc = u * h.size;
    _lq.setFromEuler(_le.set(pitch, Math.atan2(o.tx, o.tz), clamp(-bend * h.v * 0.6, -0.16, 0.16), 'YXZ')); _lM0.compose(_lp.set(o.x * u, y0 + (o.y + 0.06 + bob) * u, o.z * u), _lq, _ls.set(sc, sc, sc));
    C.torso.setMatrixAt(i, _lM0); const jb = idle ? 0 : 0.03 * k * Math.sin(f + 2.2); _lm.makeTranslation(0, (idle ? -0.1 : 0) + jb, 0); _lm2.multiplyMatrices(_lM0, _lm); C.silks.setMatrixAt(i, _lm2); C.rest.setMatrixAt(i, _lm2);
    _lm.makeRotationX((idle ? 0.04 * Math.sin(L.t * 0.7 + h.p) : walk ? 0.06 : 0.1 + 0.2 * k) + (idle ? 0 : (0.05 + 0.07 * k) * Math.sin(f + 0.6))); _lm.setPosition(0, 1.5, 0.96); _lm2.multiplyMatrices(_lM0, _lm); C.neck.setMatrixAt(i, _lm2);      // the neck stretches out at the gallop and nods with the stride
    _lm.makeRotationX(idle ? 0.05 * Math.sin(L.t * 1.3 + h.p) : -0.25 - 0.75 * k + 0.12 * Math.sin(f * 2)); _lm.setPosition(0, 1.44, -1.04); _lm2.multiplyMatrices(_lM0, _lm); C.tail.setMatrixAt(i, _lm2);      // the tail streams behind
    const A = walk ? 0.3 : 0.38 + 0.3 * k, K = walk ? 0.55 : 0.8 + 0.55 * k, duty = walk ? 0.6 : 0.42 - 0.12 * k, OFF = walk ? LOIS_WALK : LOIS_GALLOP;
    for (let l = 0; l < 4; l++) { const hind = l < 2, sd = l % 2 ? 1 : -1; let aU = 0, fl = 0;
      if (!idle) { const pl = (h.ph + OFF[l]) % 1; if (pl < duty) aU = -A + 2 * A * (pl / duty); else { const sw = (pl - duty) / (1 - duty); aU = A * Math.cos(Math.PI * sw); fl = Math.sin(Math.PI * sw) * K; } }
      if (hind) loisLeg(C.upH, C.low, i * 2 + (l % 2), i * 4 + l, sd * 0.19, 1.3, -0.72, aU * 0.9 + 0.22 - fl * 0.25, aU * 0.9 - 0.3 + fl * 0.95, 0.78);
      else loisLeg(C.upF, C.low, i * 2 + (l % 2), i * 4 + l, sd * 0.17, 1.32, 0.78, aU - 0.04 - fl * 0.55, aU + 0.04 + fl * 1.0, 0.78); } }
  for (const m of C.ms) m.instanceMatrix.needsUpdate = true;
}
const LOIS_GALLOP = [0, 0.1, 0.36, 0.48], LOIS_WALK = [0, 0.5, 0.25, 0.75], _lTmp = {};
/* ================================================================== the surfers of the plage de l'Huveaune */
function loisSurfGeo() {
  const suit = 0x1b1e24, skin = 0xd9a583, board = loisTube([[0, 0, -0.98, 0.05, 0.012], [0, 0, -0.9, 0.17, 0.028], [0, 0, -0.4, 0.25, 0.034], [0, 0, 0.25, 0.25, 0.034], [0, 0.01, 0.7, 0.17, 0.028], [0, 0.03, 0.96, 0.03, 0.012]], 8, 0xffffff);
  const fins = loisBox(0, -0.07, -0.78, 0.012, 0.13, 0.14, 0xffffff), bd = mergeGeometries([board, fins]);
  const limb = (pts, r0, r1, hex) => loisTube(pts.map((p, i) => [p[0], p[1], p[2], r0 + (r1 - r0) * i / (pts.length - 1), r0 + (r1 - r0) * i / (pts.length - 1)]), 6, hex);
  // sitting astride the board, waiting
  const sit = [loisTube([[0, 0.0, -0.12, 0.15, 0.13], [0, 0.3, -0.12, 0.16, 0.12], [0, 0.56, -0.1, 0.17, 0.11], [0, 0.64, -0.09, 0.07, 0.07]], 8, suit), loisBall(0, 0.8, -0.07, 0.115, skin), loisBall(0, 0.83, -0.1, 0.118, 0x3a2a1c, 1, 0.8, 1)];
  for (const sd of [-1, 1]) sit.push(limb([[sd * 0.1, 0.04, -0.08], [sd * 0.29, -0.02, 0.26], [sd * 0.31, -0.4, 0.22]], 0.085, 0.05, suit), limb([[sd * 0.2, 0.54, -0.1], [sd * 0.27, 0.28, 0.02], [sd * 0.2, 0.1, 0.24]], 0.055, 0.04, suit), loisBall(sd * 0.2, 0.08, 0.26, 0.045, skin));
  // lying on the board, paddling
  const prone = [loisTube([[0, 0.1, -0.2, 0.15, 0.1], [0, 0.13, 0.1, 0.18, 0.1], [0, 0.2, 0.42, 0.18, 0.1], [0, 0.26, 0.5, 0.07, 0.07]], 8, suit), loisBall(0, 0.34, 0.6, 0.11, skin), loisBall(0, 0.37, 0.56, 0.113, 0x3a2a1c, 1, 0.8, 1)];
  for (const sd of [-1, 1]) prone.push(limb([[sd * 0.09, 0.1, -0.2], [sd * 0.1, 0.09, -0.62], [sd * 0.1, 0.12, -1.0]], 0.08, 0.045, suit), limb([[sd * 0.2, 0.2, 0.42], [sd * 0.36, 0.08, sd > 0 ? 0.62 : 0.3], [sd * 0.4, -0.12, sd > 0 ? 0.82 : 0.12]], 0.055, 0.04, suit));
  // standing sideways, knees bent, arms out
  const stand = [loisTube([[0.03, 0.72, -0.03, 0.15, 0.12], [0.07, 0.98, 0.02, 0.16, 0.11], [0.1, 1.22, 0.06, 0.17, 0.11], [0.11, 1.3, 0.08, 0.07, 0.07]], 8, suit), loisBall(0.12, 1.45, 0.1, 0.112, skin), loisBall(0.1, 1.48, 0.08, 0.115, 0x3a2a1c, 1, 0.8, 1),
    limb([[0.03, 0.74, -0.1], [0.14, 0.42, -0.3], [0, 0.06, -0.36]], 0.085, 0.05, suit), limb([[0.03, 0.74, 0.06], [0.15, 0.44, 0.28], [0, 0.06, 0.3]], 0.085, 0.05, suit), loisBox(0, 0.045, -0.36, 0.22, 0.05, 0.1, skin), loisBox(0, 0.045, 0.3, 0.22, 0.05, 0.1, skin),
    limb([[0.1, 1.24, -0.08], [0.02, 1.16, -0.36], [-0.06, 1.2, -0.6]], 0.055, 0.04, suit), limb([[0.1, 1.24, 0.2], [0.12, 1.12, 0.46], [0.16, 1.16, 0.7]], 0.055, 0.04, suit), loisBall(-0.06, 1.2, -0.63, 0.045, skin), loisBall(0.16, 1.16, 0.73, 0.045, skin)];
  // a swell: a hump 1 high, 140 long along its crest (x), its steep face towards +z; darker on the face, pale at the lip
  const NX = 56, PZ = [-7, -4.5, -2.5, -1, 0, 0.7, 1.3, 1.9], PY = [0, 0.18, 0.5, 0.85, 1, 0.8, 0.35, 0], pos = [], col = [], idx = [], deep = new THREE.Color(0x16525c), face = new THREE.Color(0x0f3f4a), lip = new THREE.Color(0xbfe6e2), c = new THREE.Color();
  for (let i = 0; i <= NX; i++) { const s = i / NX * 2 - 1, env = Math.pow(Math.max(0, 1 - s * s), 0.6), wob = 1 + 0.12 * Math.sin(s * 9.3) + 0.08 * Math.sin(s * 23.1); for (let j = 0; j < PZ.length; j++) { pos.push(s * 70, PY[j] * env * wob, PZ[j] + 1.5 * Math.sin(s * 5.1) + 4 * s * s); c.copy(j >= 5 ? face : deep).lerp(lip, Math.pow(PY[j], 5) * 0.75); col.push(c.r, c.g, c.b); } }
  for (let i = 0; i < NX; i++) for (let j = 0; j < PZ.length - 1; j++) { const a = i * PZ.length + j, b = a + PZ.length; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const wave = new THREE.BufferGeometry(); wave.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wave.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); wave.setIndex(idx); wave.computeVertexNormals();
  return { board: bd, sit: mergeGeometries(sit), prone: mergeGeometries(prone), stand: mergeGeometries(stand), wave };
}
const LOIS_WZ = [-7, -4.5, -2.5, -1, 0, 0.7, 1.3, 1.9], LOIS_WY = [0, 0.18, 0.5, 0.85, 1, 0.8, 0.35, 0];
const loisWaveBend = (w, l) => { const s = -(l - w.off) / 70; return 1.5 * Math.sin(s * 5.1) + 4 * s * s; };
function loisWaveH(w, d, l) {                                                   // a swell's height at a point of the bay (along the way of the waves, along the crest): the mesh's own profile
  const s = -(l - w.off) / 70; if (s <= -1 || s >= 1) return 0; const z = d - w.d - loisWaveBend(w, l), Z = LOIS_WZ, Y = LOIS_WY; if (z <= Z[0] || z >= Z[7]) return 0; let j = 0; while (z > Z[j + 1]) j++;
  return (w.amp || 0) * (Y[j] + (Y[j + 1] - Y[j]) * (z - Z[j]) / (Z[j + 1] - Z[j])) * Math.pow(1 - s * s, 0.6) * (1 + 0.12 * Math.sin(s * 9.3) + 0.08 * Math.sin(s * 23.1));
}
function loisFoamTex() {                                                        // broken white water, torn at its edges
  const c = newCanvas(256, 64), x = c.getContext('2d'); let s = 9; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 900; i++) { const px = rnd() * 256, py = 8 + Math.pow(rnd(), 1.6) * 52, r = 2 + rnd() * 6, a = (1 - (py - 8) / 56) * 0.5; x.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; x.beginPath(); x.arc(px, py, r, 0, 6.3); x.fill(); x.beginPath(); x.arc(px - 256, py, r, 0, 6.3); x.fill(); x.beginPath(); x.arc(px + 256, py, r, 0, 6.3); x.fill(); }
  const t = toTex(c, true, true); return t;
}
function* loisSurfBuild(D) {
  const G = loisMemo('surf', loisSurfGeo); yield;
  const g = new THREE.Group(), n = LOIS.surf, Z = D.surf, ax = (Z.large[0] + Z.large[2]) / 2, az = (Z.large[1] + Z.large[3]) / 2, bx = (Z.rive[0] + Z.rive[2]) / 2, bz = (Z.rive[1] + Z.rive[3]) / 2, Dd = Math.hypot(bx - ax, bz - az), ex = (bx - ax) / Dd, ez = (bz - az) / Dd;
  const half = Math.hypot(Z.large[2] - Z.large[0], Z.large[3] - Z.large[1]) / 2, NW = 5;
  const Sf = { g, n, ax, az, ex, ez, lx: -ez, lz: ex, D: Dd, half, waves: [], next: 2, ss: [], board: loisInst(G.board, n, g, { mat: { roughness: 0.35 } }), sit: loisInst(G.sit, n, g), prone: loisInst(G.prone, n, g), stand: loisInst(G.stand, n, g),
    wave: loisInst(G.wave, NW, g, { mat: { roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.86 } }), foam: null, NW };
  const fg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); Sf.foam = new THREE.InstancedMesh(fg, new THREE.MeshBasicMaterial({ map: loisMemo('foam', loisFoamTex), transparent: true, depthWrite: false, opacity: 0.9 }), NW + n); Sf.foam.userData.noAO = true; Sf.foam.renderOrder = 2; for (let i = 0; i < NW + n; i++) Sf.foam.setMatrixAt(i, _l0); g.add(Sf.foam);
  const BOARDS = [0xf7f4ea, 0xfff2b8, 0x9fd8e8, 0xf7f4ea, 0xff8a66, 0xd8f0c0, 0xf7f4ea, 0xffd23a];
  for (let i = 0; i < n; i++) { Sf.ss.push({ st: 'assis', d: -8 + Math.random() * 14, l: (Math.random() * 2 - 1) * half * 0.8, yaw: 0, t: Math.random() * 10, w: null, dir: 1, v: 0, long: i % 4 === 0 ? 1.4 : 1, ph: Math.random() * 6.28, td: 0, tl: 0, roll: 0 }); Sf.board.setColorAt(i, _lc.set(BOARDS[i % BOARDS.length])); }
  Sf.board.instanceColor.needsUpdate = true; Sf.poses = [Sf.sit, Sf.prone, Sf.stand]; Sf.ms = [Sf.board, Sf.sit, Sf.prone, Sf.stand, Sf.wave, Sf.foam]; Sf.wfree = []; Sf.wid = 0;
  loisAdd(g, (ax + bx) / 2, (az + bz) / 2, 0, Dd / 2 + half + 60); return Sf;
}
const loisLv = (x, z) => loisY(Math.min(3, loisAlt(x, z)) + 0.05);      // the bay's water is the district's own ground (the LiDAR's water level, a little over the open sea's and not quite flat)
function loisSurfFrame(dt, cx, cz, night, storm) {
  const L = lois, D = L.data; if (!D.surf) return; const far = Math.hypot(cx + 280, cz - 4400) > 1000 || night; if (far && !L.surf) return; if (!L.surf && !loisRun('surf', () => loisSurfBuild(D))) return;
  const Sf = L.surf, S = city.col.S, u = 1 / S; Sf.g.visible = !far; if (far) return;
  const t = L.t, big = storm ? 1.5 : 1;      // the bay's water is the district's own ground (the LiDAR's water level, a little over the open sea's and not quite flat)
  // the sets: a swell is born offshore, rises to the line-up, breaks, and dies on the shore
  if ((Sf.next -= dt) <= 0 && Sf.waves.length < Sf.NW) { Sf.next = Sf.setLeft > 0 ? 6.5 + Math.random() * 2 : 16 + Math.random() * 12; Sf.setLeft = Sf.setLeft > 0 ? Sf.setLeft - 1 : 2 + ((Math.random() * 3) | 0); const w = Sf.wfree.pop() || {}; w.d = -85; w.h = (0.9 + Math.random() * 0.7) * big; w.v = 4.6 + Math.random() * 0.6; w.riders = 0; w.off = (Math.random() - 0.5) * 20; w.amp = 0; w.id = ++Sf.wid; Sf.waves.push(w); }
  for (let i = Sf.waves.length - 1; i >= 0; i--) { const w = Sf.waves[i]; w.d += w.v * dt; if (w.d > Sf.D + 14) { const W = Sf.waves; for (let k = i; k < W.length - 1; k++) W[k] = W[k + 1]; W.length--; w.id = -1; Sf.wfree.push(w); } }
  const yawW = Math.atan2(Sf.ex, Sf.ez);
  for (let i = 0; i < Sf.NW; i++) { const w = Sf.waves[i]; if (!w) { Sf.wave.setMatrixAt(i, _l0); Sf.foam.setMatrixAt(i, _l0); continue; }
    const amp = w.h * clamp((w.d + 85) / 70, 0, 1) * clamp((Sf.D + 12 - w.d) / 30, 0, 1); w.amp = amp; const px = Sf.ax + Sf.ex * w.d + Sf.lx * w.off, pz = Sf.az + Sf.ez * w.d + Sf.lz * w.off;
    const sea = loisLv(px, pz); _lq.setFromEuler(_le.set(0, yawW, 0)); _lm.compose(_lp.set(px * u, sea, pz * u), _lq, _ls.set(u, u * amp, u)); Sf.wave.setMatrixAt(i, _lm);
    const br = clamp((w.d - 18) / 30, 0, 1) * clamp((Sf.D + 14 - w.d) / 12, 0, 1); if (br <= 0) { Sf.foam.setMatrixAt(i, _l0); continue; }      // white water behind the crest once it has broken
    _lm.compose(_lp.set((px - Sf.ex * 1.5) * u, sea + (0.12 + amp * 0.45 * br) * u, (pz - Sf.ez * 1.5) * u), _lq, _ls.set(125 * u, 1, (4 + 9 * br) * u)); Sf.foam.setMatrixAt(i, _lm); }
  for (let i = 0; i < Sf.n; i++) { const s = Sf.ss[i]; s.t += dt; let y = 0.02, pose = Sf.sit, yaw = 0, pitch = 0, roll = 0, wake = 0;
    // the swell under whoever floats
    let lift = 0; for (const w of Sf.waves) lift = Math.max(lift, loisWaveH(w, s.d, s.l));
    if (s.st === 'assis') { yaw = Math.PI + 0.5 * Math.sin(s.t * 0.13 + s.ph); pitch = -0.07 + 0.03 * Math.sin(t * 1.1 + s.ph); roll = 0.04 * Math.sin(t * 0.8 + s.ph * 2); y = -0.06 + lift * 0.9; s.l += Math.sin(s.t * 0.05 + s.ph) * 0.05 * dt;
      for (const w of Sf.waves) if (w.riders < 2 && w.d > s.d - 9 && w.d < s.d - 7 && Math.abs(s.l - w.off) < 55 && s.t > 6 && Math.random() < 0.6 * dt * 4) { s.st = 'rame'; s.w = w; s.wid = w.id; w.riders++; s.t = 0; s.dir = s.l > w.off ? 1 : -1; if (Math.random() < 0.3) s.dir = -s.dir; } }
    else if (s.st === 'rame') { pose = Sf.prone; yaw = 0; roll = 0.12 * Math.sin(s.t * 7); const w = s.w; s.d += Math.min(w.v * 0.8, 1 + s.t * 1.6) * dt; y = 0.02 + lift * 0.9; pitch = 0.1;
      if (w.id !== s.wid) { s.st = 'retour'; s.t = 0; } else if (w.d >= s.d - 1.2) { s.st = 'surf'; s.t = 0; s.v = 4; } }
    else if (s.st === 'surf') { pose = Sf.stand; const w = s.w, carve = Math.sin(s.t * (1.5 + (i % 3) * 0.25) + s.ph); s.v = Math.min(7.5, s.v + 2 * dt); s.l += s.dir * s.v * (0.75 + 0.25 * carve) * dt; s.d = w.d + loisWaveBend(w, s.l) + 0.75 + 0.6 * carve; y = 0.07 + loisWaveH(w, s.d, s.l);
      yaw = Math.atan2(s.dir * s.v, w.v) + s.dir * carve * 0.35; roll = -s.dir * (0.2 + 0.25 * carve); pitch = -0.1; wake = 1; if (s.dir < 0) { yaw += 0; }
      if (w.id !== s.wid || w.d > Sf.D - 12 || Math.abs(s.l - w.off) > 60 || Math.abs(s.l) > Sf.half + 25 || (w.amp || 0) < 0.3) { s.st = 'retour'; s.t = 0; s.td = -6 + Math.random() * 14; s.tl = (Math.random() * 2 - 1) * Sf.half * 0.8; } }
    else { pose = Sf.prone; const dd = s.td - s.d, dl = s.tl - s.l, m = Math.hypot(dd, dl) || 1; if (s.t < 1.2) { y = -0.25 * Math.sin(Math.PI * s.t / 1.2); roll = 0.9 * Math.sin(Math.PI * s.t / 1.2); } else { s.d += dd / m * 1.25 * dt; s.l += dl / m * 1.25 * dt; roll = 0.1 * Math.sin(s.t * 6); y = 0.02 + lift * (lift > 0.5 ? 0.3 : 0.9); }      // off the board, back on it, and out again (ducking under the white water)
      yaw = Math.atan2(dl, dd); if (m < 1.5) { s.st = 'assis'; s.t = 0; } }
    const px = Sf.ax + Sf.ex * s.d + Sf.lx * s.l, pz = Sf.az + Sf.ez * s.d + Sf.lz * s.l;
    const sea = loisLv(px, pz);
    // yaw: 0 = towards the shore (the board's nose is +z); the rider's lateral way is along the crest
    const wy = Math.atan2(Sf.ex * Math.cos(yaw) + Sf.lx * Math.sin(yaw), Sf.ez * Math.cos(yaw) + Sf.lz * Math.sin(yaw));
    _lq.setFromEuler(_le.set(pitch, wy, roll, 'YXZ')); _lm.compose(_lp.set(px * u, sea + y * u, pz * u), _lq, _ls.set(u, u, u));
    for (const m of Sf.poses) m.setMatrixAt(i, m === pose ? _lm : _l0);
    _lm.compose(_lp, _lq, _ls.set(u, u, u * s.long)); Sf.board.setMatrixAt(i, _lm);
    if (wake) { _lq.setFromEuler(_le.set(0, wy, 0)); _lm.compose(_lp.set((px - Math.sin(wy) * 2.6) * u, sea + (y + 0.05) * u, (pz - Math.cos(wy) * 2.6) * u), _lq, _ls.set(0.9 * u, 1, 5 * u)); Sf.foam.setMatrixAt(Sf.NW + i, _lm); } else Sf.foam.setMatrixAt(Sf.NW + i, _l0); }
  for (const m of Sf.ms) m.instanceMatrix.needsUpdate = true;
}
/* ================================================================== the Grande Roue of the Escale Borély */
const LOIS_ROUE = { R: 25.4, hub: 28.6, n: 42, turn: 105 };                     // radius, height of the axle, gondolas, seconds a turn
function* loisRoueBuild(D) {
  const W = LOIS_ROUE, R = W.R, HUB = W.hub, g = new THREE.Group(), wheel = new THREE.Group(), S = city.col.S, u = 1 / S, white = 0xf3f4f6, grey = 0xc9ccd2, fixed = [], turn = [];
  // what stands: the deck, the legs, the cabin of the till, the fence
  fixed.push(loisBox(0, 0.6, 0, 22, 1.2, 15, 0xd9d6cf), loisBox(0, 1.25, 0, 20, 0.12, 13, 0x8d9299), loisBox(-8, 2.5, 5, 3, 2.5, 2.4, white), loisBox(-8, 3.85, 5, 3.4, 0.2, 2.8, 0x1c63c7), loisBox(0, 0.3, 8.6, 6, 0.6, 2.2, 0xbdb9b0));
  for (const sz of [-1, 1]) { for (const sx of [-1, 1]) { fixed.push(loisTube([[sx * 11.5, 1.2, sz * 5.4, 0.5, 0.5], [sx * 5.6, HUB * 0.52, sz * 3.9, 0.44, 0.44], [0, HUB, sz * 2.7, 0.36, 0.36]], 8, white)); fixed.push(loisStick([sx * 11.5, 1.3, sz * 5.4], [sx * 11.5, 1.3, -sz * 5.4], 0.22, white)); }
    fixed.push(loisStick([-5.6, HUB * 0.52, sz * 3.9], [5.6, HUB * 0.52, sz * 3.9], 0.2, white), loisStick([-11.5, 1.4, sz * 5.4], [11.5, 1.4, sz * 5.4], 0.24, white), loisStick([-8.4, HUB * 0.27, sz * 4.6], [5.6, HUB * 0.52, sz * 3.9], 0.12, grey), loisStick([8.4, HUB * 0.27, sz * 4.6], [-5.6, HUB * 0.52, sz * 3.9], 0.12, grey)); }
  for (let k = 0; k < 40; k++) { const a = k / 40 * 6.2832; fixed.push(loisStick([Math.cos(a) * 10.4, 1.25, Math.sin(a) * 6.9], [Math.cos(a) * 10.4, 2.3, Math.sin(a) * 6.9], 0.03, grey)); }
  fixed.push(loisPrim(new THREE.TorusGeometry(1, 0.035, 4, 40).rotateX(Math.PI / 2).scale(10.4, 1, 6.9).translate(0, 2.3, 0), grey));
  yield;
  // what turns: two rims, an inner ring, the spokes, the ties between the rims, the axle and its discs
  for (const sz of [-1, 1]) { yield; turn.push(loisPrim(new THREE.TorusGeometry(R, 0.17, 6, 126).translate(0, 0, sz * 1.5), white), loisPrim(new THREE.TorusGeometry(R * 0.93, 0.1, 5, 126).translate(0, 0, sz * 1.5), white), loisPrim(new THREE.TorusGeometry(R * 0.5, 0.07, 5, 84).translate(0, 0, sz * 1.9), grey));
    for (let k = 0; k < W.n; k++) { const a = (k + 0.5) / W.n * 6.2832, c = Math.cos(a), s = Math.sin(a); turn.push(loisStick([c * 1.2, s * 1.2, sz * 2.3], [c * R, s * R, sz * 1.5], 0.045, white)); }
    for (let k = 0; k < W.n; k++) { const a = k / W.n * 6.2832, a1 = (k + 1) / W.n * 6.2832; turn.push(loisStick([Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93, sz * 1.5], [Math.cos((a + a1) / 2) * R, Math.sin((a + a1) / 2) * R, sz * 1.5], 0.05, white), loisStick([Math.cos(a1) * R * 0.93, Math.sin(a1) * R * 0.93, sz * 1.5], [Math.cos((a + a1) / 2) * R, Math.sin((a + a1) / 2) * R, sz * 1.5], 0.05, white)); }
    turn.push(loisPrim(new THREE.CylinderGeometry(3.1, 3.1, 0.25, 36).rotateX(Math.PI / 2).translate(0, 0, sz * 2.45), 0xffffff, (x, y) => { const r = Math.hypot(x, y); return r < 1.1 ? 0x1c63c7 : r < 2.3 ? 0xf3f4f6 : 0x1c63c7; })); }
  for (let k = 0; k < W.n; k++) { const a = k / W.n * 6.2832, c = Math.cos(a), s = Math.sin(a); turn.push(loisStick([c * R, s * R, -1.5], [c * R, s * R, 1.5], 0.09, white)); }
  turn.push(loisPrim(new THREE.CylinderGeometry(1.25, 1.25, 5.6, 20).rotateX(Math.PI / 2), grey));
  yield; const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 }), ms = new THREE.Mesh(mergeGeometries(fixed), mat), mt = new THREE.Mesh(mergeGeometries(turn), mat); wheel.add(mt); wheel.position.y = HUB; g.add(ms, wheel);
  yield;
  // a gondola: a closed cabin hung under the rim, glazed all round (white roof and floor, a blue-grey band of glass)
  const cab = mergeGeometries([loisPrim(new THREE.SphereGeometry(1.08, 14, 10).scale(1, 1.08, 0.92).translate(0, -1.95, 0), 0xffffff, (x, y) => (y > -1.6 && y < -1.02 ? 0x2c4258 : y >= -1.02 ? 0xf3f4f6 : 0xe9eaec)), loisStick([0, 0, -0.5], [0, -0.85, -0.5], 0.05, grey), loisStick([0, 0, 0.5], [0, -0.85, 0.5], 0.05, grey), loisBox(0, -2.95, 0, 1.2, 0.14, 1.1, 0x9a9da3)]);
  const gond = new THREE.InstancedMesh(cab, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.15, emissive: 0xffd9a0, emissiveIntensity: 0 }), W.n); g.add(gond);
  yield;
  // the lights: along every spoke of both faces and round both rims; their colours are computed on the graphics card
  const NL = LOIS.lampes, pos = [], aa = [], ar = [];
  for (const sz of [-1, 1]) { for (let k = 0; k < W.n; k++) { const a = (k + 0.5) / W.n * 6.2832; for (let q = 1; q <= NL; q++) { const r = q / NL, rr = 1.6 + (R - 1.6) * r; pos.push(Math.cos(a) * rr, Math.sin(a) * rr, sz * (2.45 - 0.95 * r)); aa.push((k + 0.5) / W.n); ar.push(r); } }
    for (let k = 0; k < W.n * 4; k++) { const a = k / (W.n * 4) * 6.2832; pos.push(Math.cos(a) * (R + 0.2), Math.sin(a) * (R + 0.2), sz * 1.62); aa.push(k / (W.n * 4)); ar.push(1.08); } }
  yield; const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute('aA', new THREE.Float32BufferAttribute(aa, 1)); lg.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 1));
  const uni = { uTime: { value: 0 }, uNight: { value: 0 }, uScale: { value: 600 } };
  const lights = new THREE.Points(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: uni,
    vertexShader: `attribute float aA, aR; uniform float uTime, uNight, uScale; varying vec3 vC;
      vec3 hsv(float h, float s, float v) { vec3 k = clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); return v * mix(vec3(1.0), k, s); }
      vec3 pat(float m, float a, float r, float t) {
        if (m < 0.5) return hsv(a + t * 0.07 + r * 0.15, 0.85, 1.0);                                                    // a rainbow that turns
        if (m < 1.5) { float w = fract(r * 1.4 - t * 0.55); return hsv(t * 0.035 + r * 0.25, 0.75, smoothstep(0.0, 0.25, w) * smoothstep(0.75, 0.3, w) * 1.25 + 0.07); }      // rings that run out from the axle
        if (m < 2.5) { float s = step(0.5, fract(a * 7.0 + t * 0.12)); return mix(vec3(0.05, 0.42, 1.0), vec3(1.0), s) * (r > 1.0 ? 1.0 : 0.9); }      // sectors of blue and white
        if (m < 3.5) { float w = fract(a * 3.0 + r * 1.3 - t * 0.22); return hsv(0.03 + 0.1 * r, 0.9, 0.12 + pow(w, 3.0) * 1.3); }      // a golden spiral
        float tw = step(0.8, fract(sin(a * 91.7 + r * 37.3 + floor(t * 7.0) * 1.37) * 43758.5)); return vec3(1.0, 0.95, 0.85) * (0.3 + tw * 1.5); }      // white, sparkling
      void main() { float t = uTime, ph = t / 14.0, m = mod(floor(ph), 5.0), f = smoothstep(0.88, 1.0, fract(ph)); vC = mix(pat(m, aA, aR, t), pat(mod(m + 1.0, 5.0), aA, aR, t), f) * uNight;
        vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(0.16 * uScale / max(0.01, -mv.z), 1.6, 9.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; void main() { vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.08, length(d)); gl_FragColor = vec4(vC * a * 1.7, a); }` }));
  lights.userData.noAO = true; lights.renderOrder = 6; wheel.add(lights);
  const dx = D.roue.dir[0], dz = D.roue.dir[1]; g.scale.setScalar(u); g.position.set(D.roue.x * u, loisY(D.roue.alt - 0.3), D.roue.z * u); g.rotation.y = Math.atan2(-dz, dx); ms.matrixAutoUpdate = false; ms.updateMatrix();
  loisAdd(g, D.roue.x, D.roue.z, D.roue.alt + 28, 45); return { g, wheel, gond, lights, uni, mat, a: Math.random() * 6.28 };
}
function loisRoueFrame(dt, cx, cz, nightK) {
  const L = lois, D = L.data; if (!D.roue) return; const d = Math.hypot(cx - D.roue.x, cz - D.roue.z), far = d > 4500; if (far && !L.roue) return; if (!L.roue && !loisRun('roue', () => loisRoueBuild(D))) return;
  const Rw = L.roue, W = LOIS_ROUE; Rw.g.visible = !far; if (far) return; Rw.g.position.y = loisY(D.roue.alt - 0.3);
  Rw.a += dt * 6.2832 / W.turn; Rw.wheel.rotation.z = Rw.a; Rw.uni.uTime.value = L.t; Rw.uni.uNight.value = clamp((nightK - 0.3) / 0.35, 0, 1); Rw.uni.uScale.value = 0.5 * renderer.domElement.height / Math.tan(camera.fov * Math.PI / 360); Rw.lights.visible = nightK > 0.3;
  Rw.gond.material.emissiveIntensity = 0.16 * clamp((nightK - 0.3) / 0.35, 0, 1); Rw.gond.visible = d < 2600;
  if (Rw.gond.visible) { for (let k = 0; k < W.n; k++) { const a = Rw.a + k / W.n * 6.2832; _lm.makeTranslation(Math.cos(a) * W.R, W.hub + Math.sin(a) * W.R, 0); Rw.gond.setMatrixAt(k, _lm); } Rw.gond.instanceMatrix.needsUpdate = true; }
}
/* ================================================================== fireworks over the town at night */
const LOIS_FEU_COL = [[1, 0.2, 0.25], [0.25, 0.6, 1], [1, 0.76, 0.3], [0.35, 1, 0.45], [1, 0.35, 0.85], [1, 1, 1], [1, 0.5, 0.12], [0.65, 0.45, 1], [0.3, 1, 0.95]];
const LOIS_FEU_SPOTS = [[-83, 76], [-386, 129], [-59, 1052], [337, 747], [-140, 389], [98, 1035], [-331, 46], [-175, 1490], [299, -180], [-560, 357], [-44, 1199], [151, 91], [-262, -462], [-428, 1845], [-567, 2357]];      // where a town fires them: Vieux-Port, Pharo, Prado, Vélodrome… (game units)
function loisFeuInit() {
  const n = fx.quality === 'medium' ? Math.min(4000, LOIS.feu) : LOIS.feu, F = { n, head: 0, live: 0, P: new Float32Array(n * 3), V: new Float32Array(n * 3), C: new Float32Array(n * 3), B: new Float32Array(n * 3), L: new Float32Array(n * 4), Z: new Float32Array(n), tail: 0, span: 0, wrap: false, rockets: [], rfree: [], shows: [], snd: [], clock: 0, next: 5 + Math.random() * 8, uni: { uScale: { value: 600 } } };
  for (let i = 0; i < 64; i++) F.snd.push({ at: -1, v: 0, d: 0, f: 0, hp: false });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(F.P, 3)); geo.setAttribute('aCol', new THREE.BufferAttribute(F.C, 3)); geo.setAttribute('aSize', new THREE.BufferAttribute(F.Z, 1)); F.attrs = [geo.attributes.position, geo.attributes.aCol, geo.attributes.aSize];
  F.pts = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: F.uni,
    vertexShader: `attribute vec3 aCol; attribute float aSize; uniform float uScale; varying vec3 vC; void main() { vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); float s = aSize * uScale / max(0.01, -mv.z); vC *= min(1.0, s * s / 2.5 + 0.35); gl_PointSize = dot(aCol, aCol) > 0.0 ? clamp(s, 2.4, 40.0) : 0.0; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; void main() { vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vC * a * 0.95, a); }` }));
  F.pts.userData.loisFree = true; F.pts.renderOrder = 7; F.pts.userData.noAO = true; F.pts.visible = false; loisAdd(F.pts, 0, 0, 0, 1); return F;
}
function loisStar(F, x, y, z, vx, vy, vz, life, cr, cg, cb, size, kind, drag) { const i = F.head; F.head = (F.head + 1) % F.n; if (F.span < F.n) F.span++; else { F.tail = F.head; F.wrap = true; } const P = F.P, V = F.V, B = F.B, L = F.L; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; V[i * 3] = vx; V[i * 3 + 1] = vy; V[i * 3 + 2] = vz; B[i * 3] = cr; B[i * 3 + 1] = cg; B[i * 3 + 2] = cb; L[i * 4] = life; L[i * 4 + 1] = life; L[i * 4 + 2] = kind; L[i * 4 + 3] = drag; F.Z[i] = size; }
const LOIS_D = [0, 0, 0];
function loisDir(o) { let ux = rand(-1, 1), uy = rand(-1, 1), uz = rand(-1, 1); const l = Math.hypot(ux, uy, uz) || 1; o[0] = ux / l; o[1] = uy / l; o[2] = uz / l; return o; }
function loisBang(F, delay, v, d, f, hp) { for (const q of F.snd) if (q.at < 0) { q.at = F.clock + delay; q.v = v; q.d = d; q.f = f; q.hp = hp; return; } }
function loisFeuBurst(F, x, y, z, type, u) {                                    // a shell goes off (speeds in m/s, turned into scene units by u)
  const PAL = LOIS_FEU_COL, a = PAL[(Math.random() * PAL.length) | 0], b = PAL[(Math.random() * PAL.length) | 0], k = LITE ? 0.5 : 1, sp = (95 + Math.random() * 60) * u, sz = 3.4 * u;
  const d = LOIS_D, dir = loisDir;
  if (type === 0 || type === 5) { const n = (130 * k) | 0; for (let i = 0; i < n; i++) { dir(d); const v = sp * (0.92 + 0.08 * Math.random()); loisStar(F, x, y, z, d[0] * v, d[1] * v, d[2] * v, 2.0 + Math.random() * 0.6, a[0], a[1], a[2], sz, type === 5 ? 3 : 0, 1.5); }      // a peony; type 5 ends in crackle
    if (Math.random() < 0.5) { const n2 = (50 * k) | 0; for (let i = 0; i < n2; i++) { dir(d); const v = sp * 0.45; loisStar(F, x, y, z, d[0] * v, d[1] * v, d[2] * v, 1.6, b[0], b[1], b[2], sz, 0, 1.5); } } }      // with a heart of another colour
  else if (type === 1) { const n = (110 * k) | 0; for (let i = 0; i < n; i++) { dir(d); const v = sp * (0.5 + 0.5 * Math.random()); loisStar(F, x, y, z, d[0] * v, d[1] * v, d[2] * v, 2.4 + Math.random(), a[0], a[1], a[2], sz * 0.9, 4, 1.3); } }      // a chrysanthemum: every star draws a tail
  else if (type === 2) { const n = (95 * k) | 0; for (let i = 0; i < n; i++) { dir(d); const v = sp * 0.8 * (0.6 + 0.4 * Math.random()); loisStar(F, x, y, z, d[0] * v, d[1] * v + 3 * u, d[2] * v, 4.2 + Math.random() * 1.6, 1, 0.72, 0.28, sz * 0.85, 5, 1.05); } }      // a willow: gold that hangs and falls
  else if (type === 3) { const n = (70 * k) | 0, tx = rand(-0.5, 0.5), tz = rand(-0.5, 0.5); for (let q = 0; q < 2; q++) { const c2 = q ? b : a, s2 = q ? 0.55 : 1; for (let i = 0; i < n; i++) { const an = i / n * 6.2832, v = sp * s2, cx = Math.cos(an), cz = Math.sin(an); loisStar(F, x, y, z, cx * v, (cx * tx + cz * tz) * v, cz * v, 2.2, c2[0], c2[1], c2[2], sz, 0, 1.5); } } }      // two rings, tilted
  else if (type === 4) { const arms = 9 + ((Math.random() * 4) | 0); for (let i = 0; i < arms; i++) { dir(d); d[1] = Math.abs(d[1]) * 0.6 + 0.25; for (let q = 0; q < (9 * k | 0) + 2; q++) { const v = sp * (0.55 + q * 0.055); loisStar(F, x, y, z, d[0] * v, d[1] * v, d[2] * v, 2.6 + q * 0.08, q > 7 ? a[0] : 1, q > 7 ? a[1] : 0.72, q > 7 ? a[2] : 0.28, sz * 1.05, 4, 1.25); } } }      // a palm tree
  else { const n = (150 * k) | 0; for (let i = 0; i < n; i++) { dir(d); const v = sp * 0.9 * (0.15 + 0.85 * Math.pow(Math.random(), 0.4)); loisStar(F, x, y, z, d[0] * v, d[1] * v, d[2] * v, 2.6 + Math.random() * 1.4, i % 3 ? a[0] : 1, i % 3 ? a[1] : 1, i % 3 ? a[2] : 1, sz * 0.8, 1, 1.6); } }      // glitter
  loisStar(F, x, y, z, 0, 0, 0, 0.1, 0.55, 0.52, 0.45, 30 * u, 0, 0);                                      // the flash
  const dist = camera.position.distanceTo(_lp.set(x, y, z)) / u, vol = 0.5 / (1 + dist / 180); if (vol > 0.012) { const dl = Math.min(9, dist / 343); loisBang(F, dl, vol, 0.75, 170, false); loisBang(F, dl, vol * 0.35, 0.22, 2600, true); if (type === 5) for (let i = 0; i < 10; i++) loisBang(F, dl + 1.3 + i * 0.055 + Math.random() * 0.04, vol * 0.3, 0.05, 4000 + Math.random() * 3000, true); }
  if (dist < 500) amb.flash = Math.max(amb.flash || 0, 0.1 * (1 - dist / 500));
}
function loisFeuShow(x, z, big) {                                               // a show at a point of the level (metres): a dozen shells, sometimes a finale
  const F = lois.feu || (lois.feu = loisFeuInit()), n = big ? 16 : 5 + ((Math.random() * 9) | 0); F.shows.push({ x, z, alt: loisAlt(x, z), left: n, next: 0, gap: 0.35 + Math.random() * 1.1, finale: big || Math.random() < 0.4, spread: 12 + Math.random() * 45 }); return F;
}
function loisFeuFrame(dt, cx, cz, nightK, storm) {
  const L = lois, S = city.col.S, u = 1 / S, dark = nightK > 0.6 && !storm; if (!L.feu) { if (!dark || !loisRun('feu', loisFeuInit)) return; } const F = L.feu; F.clock += dt;
  for (const q of F.snd) if (q.at >= 0 && q.at <= F.clock) { q.at = -1; thud(q.v, q.d, q.f, q.hp ? 'highpass' : 'lowpass'); }
  if (!dark && !F.shows.length && !F.rockets.length && !F.live) { loisFree(F.pts); L.feu = null; return; }      // freed by day (about 0.5 MB)
  if (dark && (F.next -= dt) <= 0 && F.shows.length < 2) { F.next = 22 + Math.random() * 55;
    let x, z; if (Math.random() < 0.5) { const a = Math.random() * 6.2832, r = 350 + Math.random() * 1300; x = cx + Math.cos(a) * r; z = cz + Math.sin(a) * r; } else { const near = LOIS_FEU_SPOTS.filter((p) => Math.hypot(p[0] * S - cx, p[1] * S - cz) < 3200), p = (near.length ? near : LOIS_FEU_SPOTS)[(Math.random() * (near.length || LOIS_FEU_SPOTS.length)) | 0]; x = p[0] * S + rand(-60, 60); z = p[1] * S + rand(-60, 60); }
    loisFeuShow(x, z, false); }
  const y0 = loisY(0);
  for (let i = F.shows.length - 1; i >= 0; i--) { const s = F.shows[i]; if ((s.next -= dt) > 0) continue; const salvo = s.left === 1 && s.finale ? 7 : Math.random() < 0.25 ? 2 : 1;
    for (let q = 0; q < salvo; q++) { const h = 150 + Math.random() * 110, T = 2.4 + Math.random() * 0.8, ox = rand(-s.spread, s.spread), oz = rand(-s.spread, s.spread); const r = F.rfree.pop() || {}; r.x = (s.x + ox) * u; r.y = y0 + (s.alt + 1) * u; r.z = (s.z + oz) * u; r.vx = rand(-4, 4) * u; r.vy = (h / T + 0.5 * 4 * T) * u; r.vz = rand(-4, 4) * u; r.t = T + q * 0.12; r.type = (Math.random() * 7) | 0; F.rockets.push(r); }
    const d = Math.hypot(s.x - cx, s.z - cz); if (d < 350) blip(700 + Math.random() * 500, 0.9, 'sine', 0.03 * (1 - d / 350), 1400);
    s.left--; s.next = s.left === 1 && s.finale ? 1.6 : s.gap * (0.5 + Math.random()); if (s.left <= 0) F.shows.splice(i, 1); }
  if (!F.rockets.length && !F.live) { F.pts.visible = false; return; } F.pts.visible = true; F.uni.uScale.value = 0.5 * renderer.domElement.height / Math.tan(camera.fov * Math.PI / 360);
  for (let i = F.rockets.length - 1; i >= 0; i--) { const r = F.rockets[i]; r.vy -= 4 * u * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.t -= dt; loisStar(F, r.x, r.y, r.z, rand(-0.6, 0.6) * u, rand(-3, -0.5) * u, rand(-0.6, 0.6) * u, 0.28, 0.22, 0.14, 0.07, 0.6 * u, 0, 2); if (r.t <= 0) { loisFeuBurst(F, r.x, r.y, r.z, r.type, u); const R = F.rockets; for (let k = i; k < R.length - 1; k++) R[k] = R[k + 1]; R.length--; F.rfree.push(r); } }
  let live = 0; const P = F.P, V = F.V, C = F.C, B = F.B, Lf = F.L, n = F.n, gr = 3.6 * u * dt, t0 = F.tail, m = F.span; F.wrap = false;      // only the window of stars that may live, oldest to newest
  for (let j = 0; j < m; j++) { const i = (t0 + j) % n, l = Lf[i * 4]; if (l <= 0) { if (C[i * 3] || C[i * 3 + 1] || C[i * 3 + 2]) C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = 0; continue; } live++; const nl = l - dt, i3 = i * 3; Lf[i * 4] = nl; const kind = Lf[i * 4 + 2], k = Math.max(0, nl / Lf[i * 4 + 1]), dr = Math.exp(-Lf[i * 4 + 3] * dt);
    let f = Math.min(1, k * 2.4); if (kind === 1) f *= 0.35 + 0.65 * (Math.sin(nl * 37 + i * 1.7) > 0.2 ? 1 : 0); else if (kind === 3 && k < 0.3) f = Math.sin(nl * 60 + i) > 0.3 ? 1.4 : 0; else if (kind === 5) f = Math.min(1, k * 1.4) * (0.75 + 0.25 * Math.sin(nl * 25 + i));
    V[i3] *= dr; V[i3 + 1] = V[i3 + 1] * dr - gr; V[i3 + 2] *= dr; P[i3] += V[i3] * dt; P[i3 + 1] += V[i3 + 1] * dt; P[i3 + 2] += V[i3 + 2] * dt;
    if (nl <= 0) C[i3] = C[i3 + 1] = C[i3 + 2] = 0; else if (kind === 3 && k < 0.3) { C[i3] = C[i3 + 1] = C[i3 + 2] = f; } else { C[i3] = B[i3] * f; C[i3 + 1] = B[i3 + 1] * f; C[i3 + 2] = B[i3 + 2] * f; }
    if (kind >= 4 && k > 0.25 && Math.random() < dt * (kind === 5 ? 9 : 14)) loisStar(F, P[i3], P[i3 + 1], P[i3 + 2], 0, 0, 0, kind === 5 ? 1.1 : 0.55, kind === 5 ? 0.8 : B[i3] * 0.6, kind === 5 ? 0.5 : B[i3 + 1] * 0.6, kind === 5 ? 0.16 : B[i3 + 2] * 0.6, F.Z[i] * 0.6, 0, 0.5); }      // the tails
  F.live = live; const cnt = F.wrap ? n : (F.head - t0 + n) % n || (F.span >= n ? n : 0); F.wrap = false;      // sent to the card: from the window's start to the newest star
  while (F.span > 0 && Lf[F.tail * 4] <= 0) { F.tail = (F.tail + 1) % n; F.span--; }
  if (cnt) for (const a of F.attrs) { const z = a.itemSize; a.clearUpdateRanges(); if (cnt >= n) a.addUpdateRange(0, n * z); else if (t0 + cnt <= n) a.addUpdateRange(t0 * z, cnt * z); else { a.addUpdateRange(t0 * z, (n - t0) * z); a.addUpdateRange(0, (t0 + cnt - n) * z); } a.needsUpdate = true; }
}
/* ================================================================== more life, at the owner's « si tu as d'autres idées d'animation 3D, feel free »
   - Canadairs: a pair of yellow and red water bombers on a training circuit over the rade sud: down to the water, a long scoop in a
     plume of spray, the climb, a wide turn, the load dropped over the sea, and again.
   - Kitesurfers off the plage de l'Huveaune when the wind is up (mistral): reaches across the wind, turns at the ends, jumps.
   - Kites over the lawns of the Prado (the Fête du Vent is held there): diamonds on their lines, tails in the wind.
   - The divers of the Corniche: youngsters on a rock over the water near the Vallon des Auffes (the rock is found in the district's own
     ground: the highest ledge of 6 to 13 m with deep water at its foot), who run, jump, somersault, swim back and climb again. */
const LOIS_CAN = { x1: -2400, x2: -3500, zA: 3000, zB: 5600, R: 550, v: 48, n: 2, gap: 520 };
function loisCanGeo() {
  const Y = 0xf2c200, R = 0xd4202a, p = [];
  p.push(loisTube([[0, 0.3, 9.7, 0.2, 0.25], [0, 0.15, 8.8, 0.9, 0.95], [0, 0, 6.6, 1.25, 1.35], [0, 0, 2, 1.3, 1.42], [0, 0.1, -2, 1.2, 1.27], [0, 0.65, -6, 0.7, 0.8], [0, 1.1, -9.7, 0.22, 0.4]], 12, Y));      // the boat hull
  p.push(loisBox(0, 0.3, 0.6, 2.68, 0.28, 13, R), loisBall(0, 0.95, 7.3, 0.85, 0x1a2530, 1.15, 0.55, 1.5), loisBox(0, 1.75, 0.5, 1.5, 0.9, 3.4, Y));      // the red line, the windscreen, the pylon under the wing
  p.push(loisTube([[-14.3, 2.4, 0.25, 0.85, 0.08], [-7, 2.4, 0.4, 1.55, 0.2], [0, 2.4, 0.5, 1.8, 0.25], [7, 2.4, 0.4, 1.55, 0.2], [14.3, 2.4, 0.25, 0.85, 0.08]], 8, Y));      // the high wing, 28.6 m
  for (const sd of [-1, 1]) { p.push(loisTube([[sd * 4.2, 2.85, 3.3, 0.2, 0.2], [sd * 4.2, 2.85, 2.9, 0.55, 0.55], [sd * 4.2, 2.8, 0.8, 0.55, 0.6], [sd * 4.2, 2.6, -1.2, 0.25, 0.3]], 8, Y), loisBall(sd * 4.2, 2.85, 3.35, 0.24, 0x2b2b2b, 1, 1, 1.6));      // a turboprop on the wing
    p.push(loisTube([[sd * 12.4, 0.35, 1.8, 0.08, 0.08], [sd * 12.4, 0.3, 1.1, 0.3, 0.32], [sd * 12.4, 0.3, -0.6, 0.3, 0.32], [sd * 12.4, 0.4, -1.5, 0.08, 0.1]], 6, R), loisBox(sd * 12.4, 1.35, 0.3, 0.12, 2.0, 0.9, Y));      // the float under the tip and its strut
    p.push(loisBox(sd * 13.9, 2.42, 0.25, 0.9, 0.2, 1.6, R)); }
  p.push(loisTube([[0, 1.0, -8.2, 0.12, 1.5], [0, 3.2, -8.9, 0.1, 1.2], [0, 5.3, -9.4, 0.07, 0.95]], 6, Y), loisTube([[0, 5.3, -9.4, 0.08, 0.98, 1], [0, 5.9, -9.55, 0.05, 0.7, 1]], 6, R));      // the fin, its red top
  p.push(loisTube([[-5.2, 4.7, -9.3, 0.5, 0.05], [0, 4.7, -9.2, 0.95, 0.09], [5.2, 4.7, -9.3, 0.5, 0.05]], 6, Y));      // the tailplane, on the fin
  const prop = mergeGeometries([loisPrim(new THREE.CircleGeometry(1.95, 20).translate(-4.2, 2.85, 3.5), 0xffffff), loisPrim(new THREE.CircleGeometry(1.95, 20).translate(4.2, 2.85, 3.5), 0xffffff)]);
  return { body: mergeGeometries(p), prop };
}
function loisCanAt(s, o) {                                                     // the circuit: south along x1 (the scoop), round, north along x2 (the drop), round
  const C = LOIS_CAN, L1 = C.zB - C.zA, La = Math.PI * C.R, Lt = 2 * L1 + 2 * La, cx = (C.x1 + C.x2) / 2; s = ((s % Lt) + Lt) % Lt; o.len = Lt; o.turn = 0;
  if (s < L1) { o.x = C.x1; o.z = C.zA + s; o.hd = Math.PI / 2; }
  else if (s < L1 + La) { const a = (s - L1) / C.R; o.x = cx + Math.cos(a) * (C.x1 - cx); o.z = C.zB + Math.sin(a) * C.R; o.hd = Math.PI / 2 + a; o.turn = 1; }
  else if (s < 2 * L1 + La) { o.x = C.x2; o.z = C.zB - (s - L1 - La); o.hd = -Math.PI / 2; }
  else { const a = (s - 2 * L1 - La) / C.R; o.x = cx - Math.cos(a) * (C.x1 - cx); o.z = C.zA - Math.sin(a) * C.R; o.hd = -Math.PI / 2 + a; o.turn = 1; }
  const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  o.alt = 75 - 75 * sm(0, 950, s) + 115 * sm(1650, 2900, s) - 40 * sm(Lt - 1500, Lt - 100, s); o.scoop = s > 930 && s < 1680 ? Math.min(1, (s - 930) / 80, (1680 - s) / 80) : 0; o.drop = s > L1 + La + 900 && s < L1 + La + 1250; return o;
}
function* loisCanBuild() {
  const G = loisCanGeo(); yield;
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 }), pm = new THREE.MeshBasicMaterial({ color: 0x8a8f96, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }), u = 1 / city.col.S;
  const K = { g, scWas: 1, ptsWas: 1, scN: 0, planes: [], s: Math.random() * 8000, foam: null, np: 700, P: null, V: null, Lf: null, head: 0, pts: null };
  for (let i = 0; i < LOIS_CAN.n; i++) { const pl = new THREE.Group(), b = new THREE.Mesh(G.body, mat), pr = new THREE.Mesh(G.prop, pm); pr.userData.noAO = true; pl.add(b, pr); pl.scale.setScalar(u); g.add(pl); K.planes.push({ g: pl, o: {} }); }
  K.foam = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ map: loisMemo('foam', loisFoamTex), transparent: true, depthWrite: false, opacity: 0.95 }), LOIS_CAN.n); K.foam.userData.noAO = true; K.foam.renderOrder = 2; g.add(K.foam);
  K.P = new Float32Array(K.np * 3); K.V = new Float32Array(K.np * 3); K.Lf = new Float32Array(K.np); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(K.P, 3));      // the water: spray at the scoop, the load when it is dropped
  const c = newCanvas(32), x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  K.pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 3.2 * u, map: toTex(c, true, false), color: 0xeef6fa, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true })); K.pts.userData.loisFree = true; K.pts.userData.noAO = true; g.add(K.pts); for (let i = 0; i < K.np; i++) K.P[i * 3 + 1] = -1e4;
  const C = LOIS_CAN; loisAdd(g, (C.x1 + C.x2) / 2, (C.zA + C.zB) / 2, 120, Math.hypot((C.x2 - C.x1) / 2, (C.zB - C.zA) / 2) + C.R + 300); return K;
}
function loisSpit(K, x, y, z, vx, vy, vz, life) { const i = K.head; K.head = (K.head + 1) % K.np; K.P[i * 3] = x; K.P[i * 3 + 1] = y; K.P[i * 3 + 2] = z; K.V[i * 3] = vx; K.V[i * 3 + 1] = vy; K.V[i * 3 + 2] = vz; K.Lf[i] = life; }
function loisCanFrame(dt, cx, cz, night, storm) {
  const L = lois, C = LOIS_CAN, mx = (C.x1 + C.x2) / 2, mz = (C.zA + C.zB) / 2, far = Math.hypot(cx - mx, cz - mz) > 3000 || night || storm; if (far && !L.can) return; if (!L.can && !loisRun('can', () => loisCanBuild())) return;
  const K = L.can, S = city.col.S, u = 1 / S; K.g.visible = !far; if (far) return; K.s += C.v * dt; const y0 = loisY(0), sea = loisY(-0.45);
  for (let i = 0; i < K.planes.length; i++) { const pl = K.planes[i], o = loisCanAt(K.s - i * C.gap, pl.o), o2 = loisCanAt(K.s - i * C.gap + 40, _lTmp), climb = Math.atan2(o2.alt - o.alt, 40), fx = Math.cos(o.hd), fz = Math.sin(o.hd), alt = o.scoop > 0 ? 0.55 : Math.max(0.55, o.alt);
    pl.bank = (pl.bank || 0) + ((o.turn ? 0.4 : 0) - (pl.bank || 0)) * Math.min(1, dt * 0.9); pl.g.position.set(o.x * u, y0 + (alt + 0.9 + 0.12 * Math.sin(L.t * 2.1 + i)) * u, o.z * u); pl.g.rotation.set(-climb - (o.scoop > 0 ? 0.05 : 0), Math.PI / 2 - o.hd, pl.bank, 'YXZ');
    if (o.scoop > 0) { K.scN++; _lq.setFromEuler(_le.set(0, Math.PI / 2 - o.hd, 0)); _lm.compose(_lp.set((o.x - fx * 4) * u, sea + 0.3 * u, (o.z - fz * 4) * u), _lq, _ls.set(9 * u, 1, 150 * o.scoop * u)); K.foam.setMatrixAt(i, _lm);
      for (let q = 0; q < 5; q++) loisSpit(K, (o.x - fx * rand(2, 9) + rand(-1.5, 1.5)) * u, sea + 0.3 * u, (o.z - fz * rand(2, 9) + rand(-1.5, 1.5)) * u, (fx * 14 + rand(-7, 7)) * u, rand(3, 9) * u, (fz * 14 + rand(-7, 7)) * u, 1.1 + Math.random() * 0.6); }
    else K.foam.setMatrixAt(i, _l0);
    if (o.drop) for (let q = 0; q < 7; q++) loisSpit(K, (o.x + rand(-1.5, 1.5)) * u, y0 + (alt - 0.3) * u, (o.z + rand(-1.5, 1.5)) * u, (fx * C.v * 0.55 + rand(-3, 3)) * u, rand(-4, 0) * u, (fz * C.v * 0.55 + rand(-3, 3)) * u, 4.5 + Math.random() * 1.5); }
  if (K.scN || K.scWas) K.foam.instanceMatrix.needsUpdate = true; K.scWas = K.scN; K.scN = 0; const dr = Math.exp(-0.9 * dt), gy = 7 * u * dt;      // sent only while a plane scoops (and once after)
  let live = 0; for (let i = 0; i < K.np; i++) { if (K.Lf[i] <= 0) continue; live++; K.Lf[i] -= dt; const i3 = i * 3; K.V[i3] *= dr; K.V[i3 + 1] = K.V[i3 + 1] * dr - gy; K.V[i3 + 2] *= dr; K.P[i3] += K.V[i3] * dt; K.P[i3 + 1] += K.V[i3 + 1] * dt; K.P[i3 + 2] += K.V[i3 + 2] * dt; if (K.Lf[i] <= 0 || K.P[i3 + 1] < sea - 0.05) { K.Lf[i] = 0; K.P[i3 + 1] = -1e4; } }
  if (live || K.ptsWas) K.pts.geometry.attributes.position.needsUpdate = true; K.ptsWas = live;      // the spray sent only while some of it lives (and once after)
}
/* --- kitesurfers --- */
const LOIS_KITE = { x: -560, z: 4500, hx: 190, hz: 150, n: LITE ? 4 : 8, line: 24, wind: 0.55 };
function loisKiteBuild() {
  const g = new THREE.Group(), n = LOIS_KITE.n, W = loisMemo('wing', loisWingGeo), Sg = loisMemo('surf', loisSurfGeo), sc = 0.78, yb = 7 - LOIS_KITE.line / sc, li = [];
  for (const sd of [-1, 1]) for (const s of [0.5, 0.95]) li.push(loisStick([sd * 0.25, yb, 0], W.fix(sd * s, 8), 0.012, 0x33363c));
  const wm = { side: THREE.DoubleSide, roughness: 0.6 }, K = { g, n, sc, yb, rs: [], wa: loisInst(W.a, n, g, { mat: wm }), wb: loisInst(W.b, n, g, { mat: wm }), li: loisInst(mergeGeometries(li), n, g, { basic: true }), rider: loisInst(Sg.stand, n, g), board: loisInst(Sg.board, n, g, { mat: { roughness: 0.35 } }), foam: null };
  K.foam = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ map: loisMemo('foam', loisFoamTex), transparent: true, depthWrite: false, opacity: 0.85 }), n); K.foam.userData.noAO = true; K.foam.renderOrder = 2; g.add(K.foam);
  for (let i = 0; i < n; i++) { K.rs.push({ x: LOIS_KITE.x + rand(-1, 1) * LOIS_KITE.hx * 0.8, z: LOIS_KITE.z + rand(-1, 1) * LOIS_KITE.hz * 0.8, dir: Math.random() < 0.5 ? 1 : -1, v: 8 + Math.random() * 4, ph: Math.random() * 6.28, jump: 0, jt: 4 + Math.random() * 14, turn: 0 }); const w = LOIS_WINGS[(i * 3 + 1) % LOIS_WINGS.length]; K.wa.setColorAt(i, _lc.set(w[0])); K.wb.setColorAt(i, _lc.set(w[1])); K.board.setColorAt(i, _lc.set(w[1])); }
  for (const m of [K.wa, K.wb, K.board]) m.instanceColor.needsUpdate = true; K.ms = [K.wa, K.wb, K.li, K.rider, K.board, K.foam];
  loisAdd(g, LOIS_KITE.x, LOIS_KITE.z, 12, Math.hypot(LOIS_KITE.hx, LOIS_KITE.hz) + 80); return K;
}
const _lX = new V3(), _lYv = new V3(), _lZ = new V3();
function loisKiteFrame(dt, cx, cz, night, storm, Pa) {
  const L = lois, Q = LOIS_KITE, wind = Pa ? Pa.wind : 0.3, far = Math.hypot(cx - Q.x, cz - Q.z) > 1500 || night || storm || wind < Q.wind; if (far && !L.kite) return; if (!L.kite && !loisRun('kite', () => loisKiteBuild())) return;
  const K = L.kite, S = city.col.S, u = 1 / S; K.g.visible = !far; if (far) return; const W = amb.uni.uWindDir.value, wl = Math.hypot(W.x, W.y) || 1, wx = W.x / wl, wz = W.y / wl, t = L.t;
  for (let i = 0; i < K.n; i++) { const r = K.rs[i], sea = loisY(clamp(loisAlt(r.x, r.z), -0.4, 3) + 0.05), px = -wz * r.dir, pz = wx * r.dir, dx = px - wx * 0.12, dz = pz - wz * 0.12;      // across the wind, a little into it
    r.x += dx * r.v * dt; r.z += dz * r.v * dt; if (r.turn > 0) r.turn -= dt;
    if (r.turn <= 0 && (Math.abs(r.x + dx * 30 - Q.x) > Q.hx || Math.abs(r.z + dz * 30 - Q.z) > Q.hz || loisAlt(r.x + dx * 45, r.z + dz * 45) > 0.9)) { r.dir = -r.dir; r.turn = 3; r.x += wx * 6; r.z += wz * 6; if (Math.abs(r.x - Q.x) > Q.hx * 1.3 || Math.abs(r.z - Q.z) > Q.hz * 1.3) { r.x = Q.x + rand(-1, 1) * Q.hx * 0.5; r.z = Q.z + rand(-1, 1) * Q.hz * 0.5; } }
    if (r.jump <= 0 && (r.jt -= dt) <= 0) { r.jump = 2.6 + Math.random(); r.jT = r.jump; r.jt = 8 + Math.random() * 16; r.jh = 4 + Math.random() * 6; r.spin = Math.random() < 0.4 ? (Math.random() < 0.5 ? 1 : -1) : 0; }
    let y = 0.06, rot = 0; if (r.jump > 0) { r.jump -= dt; const k = 1 - Math.max(0, r.jump) / r.jT; y += r.jh * 4 * k * (1 - k); rot = r.spin * k * 6.2832; }
    const yaw = Math.atan2(dx, dz) + rot, lean = -r.dir * 0.42;      // the rider leans back against the kite, away from it
    _lq.setFromEuler(_le.set(0, yaw, lean * (wx * Math.cos(yaw) - wz * Math.sin(yaw) > 0 ? 1 : -1), 'YXZ')); _lm.compose(_lp.set(r.x * u, sea + y * u, r.z * u), _lq, _ls.set(u, u, u)); K.rider.setMatrixAt(i, _lm); _lm.compose(_lp, _lq, _ls.set(u * 0.9, u, u * 0.72)); K.board.setMatrixAt(i, _lm);
    if (y < 0.3) { _lq.setFromEuler(_le.set(0, Math.atan2(dx, dz), 0)); _lm.compose(_lp.set(r.x * u, sea + 0.05 * u, r.z * u), _lq, _ls.set(1.4 * u, 1, r.v * 1.3 * u)); K.foam.setMatrixAt(i, _lm); } else K.foam.setMatrixAt(i, _l0);
    // the kite: downwind and high, sweeping; its lines come down to the rider's hands
    const el = 0.95 + 0.14 * Math.sin(t * 0.7 + r.ph) + (r.jump > 0 ? 0.3 : 0), sw = 0.35 * Math.sin(t * 0.45 + r.ph * 2) + r.dir * 0.3; _lYv.set(wx * Math.cos(el) + px * sw * 0.5, Math.sin(el), wz * Math.cos(el) + pz * sw * 0.5).normalize(); _lZ.set(px, 0.15, pz); _lZ.addScaledVector(_lYv, -_lZ.dot(_lYv)).normalize(); _lX.crossVectors(_lYv, _lZ);
    const sc = K.sc * u, hx = r.x * u, hy = sea + (y + 1.25) * u, hz = r.z * u; _lm.makeBasis(_lX, _lYv, _lZ); _lm.scale(_ls.set(sc, sc, sc)); _lm.setPosition(hx - _lYv.x * K.yb * sc, hy - _lYv.y * K.yb * sc, hz - _lYv.z * K.yb * sc);
    K.wa.setMatrixAt(i, _lm); K.wb.setMatrixAt(i, _lm); K.li.setMatrixAt(i, _lm); }
  for (const m of K.ms) m.instanceMatrix.needsUpdate = true;
}
/* --- the kites of the Prado lawns --- */
const LOIS_CERF = { x: -237, z: 4208, r: 75, n: LITE ? 6 : 12 };
function loisCerfBuild() {
  const g = new THREE.Group(), n = LOIS_CERF.n, pos = [], col = [], at = [], idx = [], quad = (a, b, c, d, cc, t0, t1) => { const i = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) col.push(cc, cc, cc); at.push(t0, t0, t1, t1); idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); };
  quad([0, 1.1, 0], [-0.85, 0.3, 0.12], [0.85, 0.3, 0.12], [0, -1.3, 0], 1, 0, 0); quad([0, 1.1, 0.01], [-0.04, 1.1, 0.01], [0, -1.3, 0.01], [-0.04, -1.3, 0.01], 0.35, 0, 0);      // the diamond and its spine
  for (let k = 0; k < 14; k++) { const y0 = -1.3 - k * 0.5, y1 = y0 - 0.5; quad([-0.09, y0, 0], [0.09, y0, 0], [-0.09, y1, 0], [0.09, y1, 0], k % 2 ? 1 : 0.55, k / 14, (k + 1) / 14); }      // the tail, in bows
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1)); geo.setIndex(idx);
  const uni = { uTime: { value: 0 } }, kites = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ vertexColors: true, side: THREE.DoubleSide, uniforms: uni,
    vertexShader: `attribute float aT; uniform float uTime; varying vec3 vC; void main() { vec3 p = position; float ph = instanceMatrix[3].x * 31.0 + instanceMatrix[3].z * 17.0; p.x += sin(uTime * 5.0 + aT * 7.0 + ph) * aT * 0.7; p.z += (cos(uTime * 4.1 + aT * 5.0 + ph) * 0.4 - 1.2) * aT; vC = color * instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec3 vC; void main() { gl_FragColor = vec4(vC * 0.92, 1.0); }` }), n); kites.userData.noAO = true; g.add(kites);
  const lines = loisInst(loisPrim(new THREE.CylinderGeometry(0.012, 0.012, 1, 3).translate(0, 0.5, 0), 0xdadada), n, g, { basic: true }), C = { g, n, uni, kites, lines, ks: [] };
  const COL = [0xe23a2e, 0xffd23a, 0x1c63c7, 0x2aa866, 0xff5fa8, 0xff8a1f, 0x8a3bd1, 0x18b6c9, 0xf7f4ea];
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * LOIS_CERF.r; C.ks.push({ x: LOIS_CERF.x + Math.cos(a) * r, z: LOIS_CERF.z + Math.sin(a) * r, len: 35 + Math.random() * 60, el: 0.85 + Math.random() * 0.35, ph: Math.random() * 6.28, size: 1.6 + Math.random() * 1.6, alt: null }); kites.setMatrixAt(i, _l0); kites.setColorAt(i, _lc.set(COL[i % COL.length])); }
  kites.instanceColor.needsUpdate = true; loisAdd(g, LOIS_CERF.x, LOIS_CERF.z, 40, LOIS_CERF.r + 130); return C;
}
function loisCerfFrame(dt, cx, cz, night, storm) {
  const L = lois, far = Math.hypot(cx - LOIS_CERF.x, cz - LOIS_CERF.z) > 1400 || night || storm; if (far && !L.cerf) return; if (!L.cerf && !loisRun('cerf', () => loisCerfBuild())) return;
  const C = L.cerf, S = city.col.S, u = 1 / S; C.g.visible = !far; if (far) return; C.uni.uTime.value = L.t; const W = amb.uni.uWindDir.value, wl = Math.hypot(W.x, W.y) || 1, wx = W.x / wl, wz = W.y / wl, t = L.t, y0 = loisY(0);
  if ((C.gt = (C.gt || 0) - dt) <= 0) { C.gt = 3; for (const k of C.ks) k.alt = loisAlt(k.x, k.z); }
  for (let i = 0; i < C.n; i++) { const k = C.ks[i], el = k.el + 0.08 * Math.sin(t * 0.6 + k.ph), sw = 0.22 * Math.sin(t * 0.43 + k.ph * 3) + 0.07 * Math.sin(t * 1.7 + k.ph);
    _lYv.set(wx * Math.cos(el) - wz * sw, Math.sin(el), wz * Math.cos(el) + wx * sw).normalize(); const ax = k.x * u, ay = y0 + (k.alt + 1.3) * u, az = k.z * u, Ln = k.len * u;
    _lX.set(-wz, 0, wx); _lZ.crossVectors(_lX, _lYv).normalize(); _lX.crossVectors(_lYv, _lZ); _lm.makeBasis(_lX, _lYv, _lZ); _lm2.copy(_lm); _lm.scale(_ls.set(1, Ln, 1)); _lm.setPosition(ax, ay, az); C.lines.setMatrixAt(i, _lm);      // the line, from the hand to the kite
    const s = k.size * u; _lm2.multiply(_lm.makeRotationX(-0.6)); _lm2.scale(_ls.set(s, s, s)); _lm2.setPosition(ax + _lYv.x * Ln, ay + _lYv.y * Ln, az + _lYv.z * Ln); C.kites.setMatrixAt(i, _lm2); }
  C.kites.instanceMatrix.needsUpdate = true; C.lines.instanceMatrix.needsUpdate = true;
}
/* --- the divers of the Corniche --- */
const LOIS_PLONGE = { x: -2240, z: 1428, r: 320, n: LITE ? 4 : 6 };
function loisGround(x, z) {                                                    // the bare ground's altitude where a district is built (no roofs), NaN elsewhere or on a building
  const S = city.col.S, wx = x / S, wz = z / S, q = iaHere(wx, wz); if (!q || !q.col) return NaN; const g = q.col.groundAt(wx - q.off.x, wz - q.off.z) + q.off.y, s = iaSurf(wx, wz); if (s - g > 0.12) return NaN; return (g - city.off.y) * S + city.data.head.alt0;
}
function loisPlongeFind(st) {                                                  // the highest ledge of 6 to 13 m with water 5, 9, 14 and 22 m in front of it and rock behind; eight lines of the search a call, true when done (st.best)
  const Q = LOIS_PLONGE;
  for (let n = 0; n < 8 && st.x <= Q.x + Q.r; n++, st.x += 4) for (let z = Q.z - Q.r; z <= Q.z + Q.r; z += 4) { const x = st.x, h = loisGround(x, z); if (!(h >= 6 && h <= 13) || (st.best && h <= st.best.h)) continue;
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832, dx = Math.cos(a), dz = Math.sin(a); if (loisGround(x + dx * 5, z + dz * 5) < 0.8 && loisGround(x + dx * 9, z + dz * 9) < 0.8 && loisGround(x + dx * 14, z + dz * 14) < 0.8 && loisGround(x + dx * 22, z + dz * 22) < 0.8 && loisGround(x - dx * 3, z - dz * 3) > h - 1.5) { st.best = { x, z, h, dx, dz, w: Math.max(0, loisGround(x + dx * 9, z + dz * 9)) }; break; } } }
  return st.x > Q.x + Q.r;
}
function loisPlongeBuild(spot) {
  const g = new THREE.Group(), n = LOIS_PLONGE.n;
  const P = { g, n, spot, ds: [], fig: loisInst(loisMemo('figUp', () => loisFigGeo(true)), n, g), fig2: loisInst(loisMemo('figDown', () => loisFigGeo(false)), n, g), foam: null, next: 2 };
  P.foam = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: loisMemo('foam', loisFoamTex), transparent: true, depthWrite: false, opacity: 0.9 }), n); P.foam.userData.noAO = true; P.foam.renderOrder = 2; g.add(P.foam);
  const SKIN = [0xe0ac86, 0xc68a62, 0x9c6644, 0xf1c8a5, 0x7a4e34, 0xd9a583];
  for (let i = 0; i < n; i++) { P.ds.push({ st: 'file', t: 0, slot: i, style: 0, x: 0, y: 0, z: 0, ph: Math.random() * 6.28 }); P.fig.setColorAt(i, _lc.set(SKIN[i % SKIN.length])); P.fig2.setColorAt(i, _lc.set(SKIN[i % SKIN.length])); P.foam.setMatrixAt(i, _l0); } P.fig.instanceColor.needsUpdate = P.fig2.instanceColor.needsUpdate = true; loisAdd(g, spot.x, spot.z, spot.h, 40); return P;
}
function loisPlongeFrame(dt, cx, cz, night, storm) {
  const L = lois, Q = LOIS_PLONGE, far = Math.hypot(cx - Q.x, cz - Q.z) > 700 || night || storm; if (far && !L.plonge) return;
  if (!L.plonge && L.plongeSpot && !loisRun('plonge', () => loisPlongeBuild(L.plongeSpot))) return;
  if (!L.plonge) { if (L.plongeNo) return; if (!L.plongeS) { if ((L.plongeT = (L.plongeT || 0) - dt) > 0) return; L.plongeT = 3; const q = iaHere(Q.x / city.col.S, Q.z / city.col.S); if (!q || !q.col) return; L.plongeS = { x: Q.x - Q.r, best: null }; }
    if (!loisPlongeFind(L.plongeS)) return; const spot = L.plongeS.best; L.plongeS = null; if (!spot) { L.plongeNo = true; return; } L.plongeSpot = spot; if (!loisRun('plonge', () => loisPlongeBuild(spot))) return; }
  const P = L.plonge, sp = P.spot, S = city.col.S, u = 1 / S; P.g.visible = !far; if (far) return; const y0 = loisY(0), yaw = Math.atan2(sp.dx, sp.dz);
  if ((P.next -= dt) <= 0) { let d = null; for (const q of P.ds) if (q.st === 'file' && (!d || q.slot < d.slot)) d = q; if (d && d.slot === 0) { d.st = 'elan'; d.t = 0; d.style = (Math.random() * 4) | 0; for (const o of P.ds) if (o.st === 'file') o.slot--; } P.next = 3.5 + Math.random() * 4; }
  for (let i = 0; i < P.n; i++) { const d = P.ds[i]; d.t += dt; let x, z, y, pitch = 0, sc = 1, spin = 0, splash = 0;
    if (d.st === 'file') { const b = 2.2 + Math.max(0, d.slot) * 1.1; x = sp.x - sp.dx * b + sp.dz * 0.5 * Math.sin(d.ph); z = sp.z - sp.dz * b - sp.dx * 0.5 * Math.sin(d.ph); const gh = loisGround(x, z); y = gh === gh ? gh : sp.h; spin = 0.3 * Math.sin(L.t * 0.4 + d.ph); }
    else if (d.st === 'elan') { const k = Math.min(1, d.t / 0.9), b = 2.2 * (1 - k); x = sp.x - sp.dx * b; z = sp.z - sp.dz * b; y = sp.h; pitch = 0.2; if (k >= 1) { d.st = 'saut'; d.t = 0; } }
    else if (d.st === 'saut') { const vx = 3.4, vy = d.style === 1 ? 3.6 : 2.4, tt = d.t; x = sp.x + sp.dx * vx * tt; z = sp.z + sp.dz * vx * tt; y = sp.h + vy * tt - 4.9 * tt * tt; const T = (vy + Math.sqrt(vy * vy + 19.6 * (sp.h - sp.w))) / 9.81, k = Math.min(1, tt / T);
      pitch = d.style === 0 ? k * 2.9 : d.style === 1 ? k * 6.2832 + k * 2.9 * 0 : d.style === 2 ? 0.25 : -k * 6.2832; if (d.style === 2) sc = 0.62;      // a dive, a forward somersault, a bomb, a back somersault
      if (y <= sp.w) { d.st = 'eau'; d.t = 0; d.x = x; d.z = z; camera.position.distanceTo(_lp.set(x * u, y0, z * u)) < 20 && thud(0.12, 0.3, 900, 'bandpass'); } }
    else if (d.st === 'eau') { x = d.x; z = d.z; y = sp.w - 1.2; splash = d.t < 1.6 ? d.t / 1.6 : 0; if (d.t > 1.8) { d.st = 'nage'; d.t = 0; } }
    else if (d.st === 'nage') { const tx = sp.x + sp.dx * 3.5, tz = sp.z + sp.dz * 3.5, dx = tx - d.x, dz = tz - d.z, m = Math.hypot(dx, dz) || 1; d.x += dx / m * 0.9 * dt; d.z += dz / m * 0.9 * dt; x = d.x; z = d.z; y = sp.w - 0.22; pitch = 1.45; spin = Math.atan2(dx, dz) - yaw; if (m < 0.6) { d.st = 'grimpe'; d.t = 0; } }
    else { const k = Math.min(1, d.t / 7); x = sp.x + sp.dx * 3.5 * (1 - k) - sp.dx * 2.2 * k; z = sp.z + sp.dz * 3.5 * (1 - k) - sp.dz * 2.2 * k; const gh = loisGround(x, z); y = Math.max(sp.w - 0.2, Math.min(sp.h, (gh === gh ? gh : sp.h))) * Math.min(1, k * 1.6 + 0.02) ; spin = Math.PI; if (k >= 1) { d.st = 'file'; let nf = 0; for (const q of P.ds) if (q.st === 'file') nf++; d.slot = nf; } }
    _lq.setFromEuler(_le.set(pitch, yaw + spin, 0, 'YXZ')); const s = u * sc; _lp.set(x * u, y0 + y * u, z * u); if (d.st === 'saut') { _lp.y += 0.85 * u; _lm.compose(_lp, _lq, _ls.set(s, s, s)); _lm.multiply(_lm2.makeTranslation(0, -0.85, 0)); } else _lm.compose(_lp, _lq, _ls.set(s, s, s));      // in the air it turns about its middle
    const calm = d.st === 'file' || d.st === 'grimpe'; P.fig.setMatrixAt(i, calm ? _l0 : _lm); P.fig2.setMatrixAt(i, calm ? _lm : _l0);
    if (splash > 0) { const r = (0.6 + 3.2 * splash) * u; _lm.makeScale(r, 1, r); _lm.setPosition(x * u, y0 + (sp.w + 0.06) * u, z * u); P.foam.setMatrixAt(i, _lm); } else P.foam.setMatrixAt(i, _l0); }
  P.fig.instanceMatrix.needsUpdate = P.fig2.instanceMatrix.needsUpdate = true; P.foam.instanceMatrix.needsUpdate = true;
}
/* ================================================================== the trains of the gare Saint-Charles */
const LOIS_TRAIN = { x: 700, z: -950, n: LITE ? 1 : 2, car: 19.2, vmax: 15, acc: 0.32, max: 8 };
function loisTrainGeo() {                                                       // a coach and a cab car (forward +z), metres over the rail; white where the livery goes (the instance's colour paints it)
  const body = (z, l) => [loisBox(0, 0.55, z, 2.4, 0.7, l - 1.4, 0x34373d), loisBox(0, 1.02, z, 2.92, 0.16, l - 0.5, 0x8f96a3), loisBox(0, 1.6, z, 2.9, 1.0, l - 0.5, 0xffffff), loisBox(0, 2.42, z, 2.86, 0.64, l - 0.5, 0x1a2029), loisBox(0, 3.22, z, 2.9, 0.96, l - 0.5, 0xffffff), loisBox(0, 3.8, z, 2.5, 0.22, l - 1, 0xaeb3ba)];
  for (const b of [body(0, 19.2)]) for (let k = -3; k <= 3; k++) for (const sd of [-1, 1]) b.push(loisBox(sd * 1.44, 2.42, k * 2.5 + 1.25, 0.03, 0.66, 0.5, 0xf2f2f2)), loisTrainGeo.car = b;      // the posts between the windows
  const cab = body(-3.3, 12.6); cab.push(loisTube([[0, 2.2, 2.9, 1.46, 1.72, 1], [0, 2.15, 5.6, 1.42, 1.6], [0, 1.95, 7.6, 1.25, 1.25], [0, 1.6, 8.9, 0.85, 0.8], [0, 1.35, 9.5, 0.3, 0.3]], 12, 0xffffff), loisBall(0, 2.7, 6.9, 0.9, 0x161b22, 1.2, 0.62, 1.5), loisBox(0, 0.5, 5.5, 2.2, 0.6, 6, 0x34373d));
  return { car: mergeGeometries(loisTrainGeo.car), cab: mergeGeometries(cab) };
}
function loisTrainAt(R, s, o) { const p = R.p, f = clamp(s / 8, 0, p.length / 3 - 1.001), i = (f | 0) * 3, k = f - (f | 0); o.x = p[i] + (p[i + 3] - p[i]) * k; o.z = p[i + 1] + (p[i + 4] - p[i + 1]) * k; o.a = p[i + 2] + (p[i + 5] - p[i + 2]) * k; return o; }
function loisTrainDress(Tn, i) {                                                // a TGV (silver, eight vehicles) or a TER of the Région (blue, four)
  const t = Tn.ts[i], M = LOIS_TRAIN.max; t.tgv = Math.random() < 0.5; t.units = t.tgv ? 8 : 4; const c = t.tgv ? 0xdfe4ea : [0x2f73d8, 0x2f73d8, 0xe8c11f][(Math.random() * 3) | 0];
  for (let k = 0; k < M; k++) { Tn.car.setColorAt(i * M + k, _lc.set(c)); if (k < 2) Tn.cab.setColorAt(i * 2 + k, _lc.set(c)); } Tn.car.instanceColor.needsUpdate = true; Tn.cab.instanceColor.needsUpdate = true;
}
function* loisTrainBuild(D) {
  const G = loisTrainGeo(); yield;
  const g = new THREE.Group(), n = LOIS_TRAIN.n, mat = { roughness: 0.42, metalness: 0.25, emissive: 0x8fa0b8, emissiveIntensity: 0 }, Tn = { g, n, R: D.rail.routes, ts: [], car: loisInst(G.car, n * LOIS_TRAIN.max, g, { mat }), cab: loisInst(G.cab, n * 2, g, { mat }) };
  for (let i = 0; i < n; i++) { Tn.ts.push({ r: (i * 2 + 1) % Tn.R.length, s0: 6, v: 0, st: 'quai', t: 6 + i * 25 + Math.random() * 10, tgv: true, units: 8 }); loisTrainDress(Tn, i); }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, a = 0; for (const R of Tn.R) for (let k = 0; k < R.p.length; k += 3) { x0 = Math.min(x0, R.p[k]); x1 = Math.max(x1, R.p[k]); z0 = Math.min(z0, R.p[k + 1]); z1 = Math.max(z1, R.p[k + 1]); a += R.p[k + 2] || 0; }
  loisAdd(g, (x0 + x1) / 2, (z0 + z1) / 2, 40, Math.hypot(x1 - x0, z1 - z0) / 2 + 60); return Tn;
}
const _lA = { x: 0, z: 0, a: 0 }, _lB = { x: 0, z: 0, a: 0 };
function loisTrainFrame(dt, cx, cz, nightK) {
  const L = lois, D = L.data, Q = LOIS_TRAIN; if (!D.rail || !D.rail.routes.length) return; const far = Math.hypot(cx - Q.x, cz - Q.z) > 3200; if (far && !L.train) return; if (!L.train && !loisRun('train', () => loisTrainBuild(D))) return;
  const Tn = L.train, u = 1 / city.col.S, M = Q.max; Tn.g.visible = !far; if (far) return; Tn.car.material.emissiveIntensity = Tn.cab.material.emissiveIntensity = nightK * 0.3;
  let moving = false; for (const t of Tn.ts) if (t.st === 'part' || t.st === 'arrive') moving = true;      // one train on the move at a time: the routes share the tracks of the throat
  for (let i = 0; i < Tn.n; i++) { const t = Tn.ts[i], R = Tn.R[t.r], Lr = (R.p.length / 3 - 1) * 8; t.t -= dt;
    if (t.st === 'quai') { if (t.t <= 0 && !moving) { t.st = 'part'; moving = true; } }
    else if (t.st === 'part') { t.v = Math.min(Q.vmax, t.v + Q.acc * dt); t.s0 += t.v * dt; if (t.s0 > Lr) { t.st = 'loin'; t.t = 12 + Math.random() * 40; t.v = 0; } }
    else if (t.st === 'loin') { if (t.t <= 0 && !moving) { let r = (Math.random() * Tn.R.length) | 0; for (let k = 0; k < Tn.R.length && Tn.ts.some((o) => o !== t && Tn.R[o.r].quai === Tn.R[r].quai); k++) r = (r + 1) % Tn.R.length; t.r = r; loisTrainDress(Tn, i); t.s0 = (Tn.R[r].p.length / 3 - 1) * 8; t.v = Q.vmax; t.st = 'arrive'; moving = true; } }
    else { t.v = Math.min(Q.vmax, Math.sqrt(2 * 0.28 * Math.max(0, t.s0 - 6)) + 0.25); t.s0 -= t.v * dt; if (t.s0 <= 6) { t.s0 = 6; t.v = 0; t.st = 'quai'; t.t = 35 + Math.random() * 50; } }
    const R2 = Tn.R[t.r], L2 = (R2.p.length / 3 - 1) * 8;
    for (let k = 0; k < M; k++) { const s = t.s0 + (k + 0.5) * Q.car, cabI = k === 0 ? 0 : k === t.units - 1 ? 1 : -1, show = k < t.units && t.st !== 'loin' && s + Q.car / 2 < L2;
      if (show) { loisTrainAt(R2, s + 6.5, _lA); loisTrainAt(R2, s - 6.5, _lB); const yaw = Math.atan2(_lA.x - _lB.x, _lA.z - _lB.z), pitch = -Math.atan2(_lA.a - _lB.a, 13);
        _lq.setFromEuler(_le.set(cabI === 0 ? -pitch : pitch, cabI === 0 ? yaw + Math.PI : yaw, 0, 'YXZ')); _lm.compose(_lp.set((_lA.x + _lB.x) / 2 * u, loisY((_lA.a + _lB.a) / 2 + 0.3), (_lA.z + _lB.z) / 2 * u), _lq, _ls.set(u, u, u)); }
      Tn.car.setMatrixAt(i * M + k, show && cabI < 0 ? _lm : _l0); if (cabI >= 0) Tn.cab.setMatrixAt(i * 2 + cabI, show ? _lm : _l0); } }
  Tn.car.instanceMatrix.needsUpdate = true; Tn.cab.instanceMatrix.needsUpdate = true;
}
/* ================================================================== a BASE jumper off the tour CMA CGM */
const LOIS_BASE = { x: -1100, z: -1878, top: 150, sc: 0.8, line: 6.5 };
function loisFigGeo(up) {                                                       // a bather standing (metres, feet at 0), arms up or down; white: the instance's colour is the skin or the suit
  const fig = [loisTube([[0, 0.78, 0, 0.15, 0.11, 0.3], [0, 0.95, 0, 0.16, 0.11, 0.3], [0, 1.0, 0, 0.15, 0.1], [0, 1.3, 0, 0.17, 0.11], [0, 1.42, 0, 0.07, 0.07]], 8, 0xffffff), loisBall(0, 1.56, 0, 0.11, 0xffffff), loisBall(0, 1.6, -0.02, 0.112, 0x2a1c12, 1, 0.75, 1)];
  for (const sd of [-1, 1]) fig.push(loisTube([[sd * 0.09, 0.8, 0, 0.08, 0.08, 0.3], [sd * 0.1, 0.42, 0.02, 0.06, 0.06], [sd * 0.1, 0.04, 0, 0.045, 0.045]], 6, 0xffffff), loisTube(up ? [[sd * 0.2, 1.36, 0, 0.05, 0.05], [sd * 0.24, 1.62, 0.03, 0.042, 0.042], [sd * 0.16, 1.9, 0.02, 0.035, 0.035]] : [[sd * 0.2, 1.36, 0, 0.05, 0.05], [sd * 0.25, 1.08, 0.02, 0.042, 0.042], [sd * 0.23, 0.8, 0.06, 0.035, 0.035]], 6, 0xffffff));
  return mergeGeometries(fig);
}
function loisBaseBuild() {
  const g = new THREE.Group(), Q = LOIS_BASE, W = loisMemo('wing', loisWingGeo), yb = 7 - Q.line / Q.sc, li = []; for (const sd of [-1, 1]) for (const s of [0.45, 0.92]) li.push(loisStick([sd * 0.3, yb, 0], W.fix(sd * s, 8), 0.016, 0x2a2d33));
  const wm = { side: THREE.DoubleSide, roughness: 0.6 }, B = { g, yb, st: 'toit', t: 8, x: 0, z: 0, alt: 0, hd: 0, vy: 0, vh: 0, lx: 0, lz: 0, fig: loisInst(loisMemo('figUp', () => loisFigGeo(true)), 1, g), wa: loisInst(W.a, 1, g, { mat: wm }), wb: loisInst(W.b, 1, g, { mat: wm }), li: loisInst(mergeGeometries(li), 1, g, { basic: true }) };
  B.fig.setColorAt(0, _lc.set(0xd8342c)); B.fig.instanceColor.needsUpdate = true; B.ms = [B.wa, B.wb, B.li]; loisAdd(g, Q.x, Q.z, 80, 650); return B;
}
function loisBaseFrame(dt, cx, cz, night, storm) {
  const L = lois, Q = LOIS_BASE, far = Math.hypot(cx - Q.x, cz - Q.z) > 2600 || night || storm; if (far && !L.base) return; if (!L.base && !loisRun('base', () => loisBaseBuild())) return;
  const B = L.base, u = 1 / city.col.S; B.g.visible = !far; if (far) return; B.t -= dt; let pitch = 0, open = 0, flat = 1;
  if (B.st === 'toit') { if (B.t <= 0) { let best = 0, bh = 1e9; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832 + 0.3, h = loisGround(Q.x + Math.cos(a) * 215, Q.z + Math.sin(a) * 215), s = (h === h ? h : 40) + Math.random() * 6; if (s < bh) { bh = s; best = a; } }      // towards the most open ground round the tower
      if (bh > 30) best = Math.PI + (Math.random() - 0.5); B.hd = Math.atan2(Math.cos(best), Math.sin(best)); const c = B.hd; B.c0 = c; B.x = Q.x + Math.sin(c) * 16; B.z = Q.z + Math.cos(c) * 13; B.alt = Q.top; B.vy = 1.8; B.vh = 3.2; B.st = 'chute'; B.t = 2.7 + Math.random() * 0.8; B.col = (B.col | 0) + 1; const w = LOIS_WINGS[(B.col * 3) % LOIS_WINGS.length]; B.wa.setColorAt(0, _lc.set(w[0])); B.wb.setColorAt(0, _lc.set(w[1])); B.wa.instanceColor.needsUpdate = B.wb.instanceColor.needsUpdate = true; }
    else if (B.t > 9) { B.fig.setMatrixAt(0, _l0); B.fig.instanceMatrix.needsUpdate = true; for (const m of B.ms) { m.setMatrixAt(0, _l0); m.instanceMatrix.needsUpdate = true; } return; }
    else { const c = B.c0 || 0; B.x = Q.x + Math.sin(c) * 14; B.z = Q.z + Math.cos(c) * 11; B.alt = Q.top; B.hd = c; } }
  else if (B.st === 'chute') { B.vy -= 9.81 * dt * (1 - Math.min(1, -B.vy / 52)); B.vh = Math.min(13, B.vh + 4.5 * dt); B.alt += B.vy * dt; B.x += Math.sin(B.hd) * B.vh * dt; B.z += Math.cos(B.hd) * B.vh * dt; pitch = Math.min(1.3, (2.7 - Math.min(2.7, B.t)) * 0.9 + 0.25); if (B.t <= 0) { B.st = 'voile'; B.t = 0; B.k = 0; } }
  else if (B.st === 'voile') { B.k = Math.min(1, B.k + dt / 0.8); open = B.k; B.vy += (-4.3 - B.vy) * Math.min(1, dt * 2.2); B.vh += (9.5 - B.vh) * Math.min(1, dt * 1.5); B.w = (B.w || 0) + dt; B.hd = B.c0 + 0.55 * Math.sin(B.w * 0.5); B.alt += B.vy * dt; B.x += Math.sin(B.hd) * B.vh * dt; B.z += Math.cos(B.hd) * B.vh * dt; pitch = 0.12 * (1 - B.k);
    const gd = Math.max(0, loisAlt(B.x, B.z)); if (B.alt <= gd) { B.alt = gd; B.st = 'sol'; B.t = 7; B.w = 0; } }
  else { open = 1; flat = Math.max(0.12, (B.t - 4.5) / 2.5); if (B.t <= 0) { B.st = 'toit'; B.t = 30 + Math.random() * 50; } }
  const X = B.x * u, Y = loisY(B.alt), Z = B.z * u; _lq.setFromEuler(_le.set(pitch, B.hd, 0, 'YXZ')); _lp.set(X, Y + (B.st === 'chute' ? 0.9 * u : 0), Z); _lm.compose(_lp, _lq, _ls.set(u, u, u)); if (B.st === 'chute') _lm.multiply(_lm2.makeTranslation(0, -0.9, 0)); B.fig.setMatrixAt(0, _lm); B.fig.instanceMatrix.needsUpdate = true;
  if (open > 0) { const sc = Q.sc * u, bank = B.st === 'voile' ? 0.3 * Math.cos((B.w || 0) * 0.5) : 0; _lq.setFromEuler(_le.set(-0.1, B.hd, -bank, 'YXZ')); _lm.compose(_lp.set(0, 0, 0), _lq, _ls.set(sc * (0.25 + 0.75 * open), sc * open * flat, sc)); _lYv.set(0, 1, 0).applyQuaternion(_lq); _lm.setPosition(X - _lYv.x * B.yb * sc, Y + 1.9 * u - _lYv.y * B.yb * sc * open * flat, Z - _lYv.z * B.yb * sc); }
  for (const m of B.ms) { m.setMatrixAt(0, open > 0 ? _lm : _l0); m.instanceMatrix.needsUpdate = true; }
}
/* ================================================================== the Vieux-Port: the gabians and the rowers */
const LOIS_PORT = { x: -700, z: 300, gx: -360, gz: 300, gab: LITE ? 14 : 36, avi: LITE ? 1 : 2, v: 4.3 };
function loisGabBuild() {                                                       // gulls: a body and two wings that beat in the shader (aT: 0 at the root, 1 at the tip), unlit
  const pos = [], col = [], at = [], idx = [], quad = (a, b, c, d, ca, cb, ta, tb) => { const i = pos.length / 3; pos.push(...a, ...b, ...c, ...d); col.push(ca, ca, ca, ca, ca, ca, cb, cb, cb, cb, cb, cb); at.push(ta, ta, tb, tb); idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); };
  quad([-0.07, 0, 0.3], [0.07, 0, 0.3], [-0.05, 0, -0.26], [0.05, 0, -0.26], 1, 0.95, 0, 0); quad([-0.03, 0.02, 0.42], [0.03, 0.02, 0.42], [-0.07, 0, 0.3], [0.07, 0, 0.3], 1, 1, 0, 0);
  for (const sd of [-1, 1]) { quad([sd * 0.05, 0, 0.16], [sd * 0.05, 0, -0.1], [sd * 0.4, 0, 0.2], [sd * 0.4, 0, -0.04], 0.9, 0.72, 0, 0.5); quad([sd * 0.4, 0, 0.2], [sd * 0.4, 0, -0.04], [sd * 0.72, 0, 0.06], [sd * 0.7, 0, -0.06], 0.72, 0.2, 0.5, 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1)); geo.setIndex(idx);
  const n = LOIS_PORT.gab, uni = { uTime: { value: 0 }, uDay: { value: 1 } }, m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ vertexColors: true, side: THREE.DoubleSide, uniforms: uni,
    vertexShader: `attribute float aT; uniform float uTime; varying vec3 vC; void main() { vec3 p = position; float ph = instanceMatrix[3].x * 13.0 + instanceMatrix[3].z * 7.0 + float(gl_InstanceID) * 2.4; float beat = smoothstep(-0.2, 0.5, sin(uTime * 0.45 + float(gl_InstanceID) * 1.7)); p.y += aT * (0.1 + sin(uTime * 8.0 + ph) * 0.34 * beat) * (0.5 + aT * 0.5); vC = color; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uDay; varying vec3 vC; void main() { gl_FragColor = vec4(vC * uDay, 1.0); }` }), n); m.userData.noAO = true;
  const Gb = { g: new THREE.Group(), n, uni, m, bs: [] }; for (let i = 0; i < n; i++) { const w = Math.pow(Math.random(), 1.8); Gb.bs.push({ ox: -w * 620 + rand(-30, 60), oz: rand(-55, 55), r: 10 + Math.random() * 42, a: Math.random() * 6.28, dir: Math.random() < 0.5 ? 1 : -1, h: 16 + Math.random() * 34, ph: Math.random() * 6.28, v: 7.5 + Math.random() * 3, size: 1.5 + Math.random() * 0.5 }); m.setMatrixAt(i, _l0); }
  Gb.g.add(m); loisAdd(Gb.g, LOIS_PORT.gx - 300, LOIS_PORT.gz, 35, 520); return Gb;
}
function loisAviGeo() {                                                         // a coxless four: the shell, a rower (seat at the origin, facing +z), an oar (its rowlock at the origin, the blade towards +x)
  const shell = [loisTube([[0, 0.06, -6.2, 0.02, 0.03], [0, 0.04, -4, 0.2, 0.13], [0, 0.03, 0, 0.27, 0.15], [0, 0.04, 4, 0.2, 0.13], [0, 0.06, 6.2, 0.02, 0.03]], 8, 0xf4efe2)]; for (let k = 0; k < 4; k++) shell.push(loisBox(0, 0.2, -2.1 + k * 1.4 - 0.45, 1.5, 0.03, 0.05, 0x9aa0a8));
  const row = [loisTube([[0, 0.12, 0, 0.15, 0.11], [0, 0.42, 0.06, 0.16, 0.11], [0, 0.66, 0.14, 0.17, 0.11], [0, 0.76, 0.16, 0.07, 0.07]], 8, 0xffffff), loisBall(0, 0.9, 0.2, 0.11, 0xd9a583), loisBall(0, 0.94, 0.17, 0.112, 0x2a1c12, 1, 0.75, 1)];
  for (const sd of [-1, 1]) row.push(loisTube([[sd * 0.09, 0.14, 0.02, 0.08, 0.08], [sd * 0.12, 0.3, 0.42, 0.06, 0.06], [sd * 0.1, 0.1, 0.78, 0.045, 0.045]], 6, 0x1c2a44), loisTube([[sd * 0.2, 0.66, 0.14, 0.05, 0.05], [sd * 0.2, 0.5, 0.42, 0.042, 0.042], [sd * 0.12, 0.42, 0.68, 0.035, 0.035]], 6, 0xd9a583));
  const oar = [loisStick([-1.05, 0.04, 0], [2.5, -0.12, 0], 0.022, 0x2b2e33), loisBox(2.72, -0.14, 0, 0.5, 0.2, 0.02, 0xe23a2e)];
  return { shell: mergeGeometries(shell), row: mergeGeometries(row), oar: mergeGeometries(oar) };
}
function loisAviAxis() {                                                        // the middle of the basin, east to west: through the middle of the Ferry Boat's crossing, along the way the shuttles take out (levels/global/bateaux.json)
  const ax = []; for (let x = -470; x >= -1000; x -= 40) ax.push([x, 306 - 0.174 * (x + 653), 120]); return ax;
}
function loisAviBuild(ax) {
  const g = new THREE.Group(), n = LOIS_PORT.avi, G = loisAviGeo(), A = { g, n, ax, bs: [], shell: loisInst(G.shell, n, g, { mat: { roughness: 0.3 } }), row: loisInst(G.row, n * 4, g), oar: loisInst(G.oar, n * 4, g, { mat: { side: THREE.DoubleSide } }) };
  const KIT = [0x8fd0f2, 0xf2f2f2, 0xffd23a]; for (let i = 0; i < n; i++) { A.bs.push({ s: i ? ax.length - 1.2 : 0.2, dir: i ? -1 : 1, v: 0, rest: i * 3, ph: Math.random() * 6 }); for (let k = 0; k < 4; k++) A.row.setColorAt(i * 4 + k, _lc.set(KIT[i % 3])); } A.row.instanceColor.needsUpdate = true; A.ms = [A.shell, A.row, A.oar];
  loisAdd(g, (ax[0][0] + ax[ax.length - 1][0]) / 2, (ax[0][1] + ax[ax.length - 1][1]) / 2, 1, Math.hypot(ax[0][0] - ax[ax.length - 1][0], ax[0][1] - ax[ax.length - 1][1]) / 2 + 40); return A;
}
function loisPortFrame(dt, cx, cz, nightK, storm) {
  const L = lois, Q = LOIS_PORT, night = nightK > 0.55, far = Math.hypot(cx - Q.x, cz - Q.z) > 1700 || storm, u = 1 / city.col.S, t = L.t;
  if (!(far || night) || L.gab) { if (!L.gab) loisRun('gab', loisGabBuild); if (L.gab) { const Gb = L.gab; Gb.g.visible = !(far || night); if (Gb.g.visible) { Gb.uni.uTime.value = t; Gb.uni.uDay.value = 1 - 0.75 * nightK;
    for (let i = 0; i < Gb.n; i++) { const b = Gb.bs[i]; b.a += b.dir * b.v / b.r * dt; const r = b.r * (1 + 0.25 * Math.sin(t * 0.11 + b.ph)), x = Q.gx + b.ox + 30 * Math.sin(t * 0.021 + b.ph) + Math.cos(b.a) * r, z = Q.gz + b.oz + 20 * Math.sin(t * 0.017 + b.ph * 2) + Math.sin(b.a) * r, alt = b.h + 5 * Math.sin(t * 0.13 + b.ph * 3), s = b.size * u;
      _lq.setFromEuler(_le.set(0.06 * Math.sin(t * 0.3 + b.ph), Math.atan2(-Math.sin(b.a) * b.dir, Math.cos(b.a) * b.dir), -b.dir * 0.38, 'YXZ')); _lm.compose(_lp.set(x * u, loisY(alt), z * u), _lq, _ls.set(s, s, s)); Gb.m.setMatrixAt(i, _lm); } Gb.m.instanceMatrix.needsUpdate = true; } } }
  const off = far || night; if (off && !L.avi) return;
  if (!L.avi) { if (L.aviNo || (L.aviT = (L.aviT || 0) - dt) > 0) return; L.aviT = 3; const q = iaHere(Q.x / city.col.S, Q.z / city.col.S); if (!q || !q.col) return; if (!loisRun('avi', () => loisAviBuild(loisAviAxis()))) return; }
  const A = L.avi; A.g.visible = !off; if (off) return; const N = A.ax.length - 1;
  for (let i = 0; i < A.n; i++) { const b = A.bs[i]; if (b.rest > 0) { b.rest -= dt; b.v = Math.max(0, b.v - 1.2 * dt); } else b.v = Math.min(Q.v, b.v + 0.8 * dt);
    b.s += b.dir * b.v * dt / 40; if ((b.dir > 0 && b.s >= N - 0.15) || (b.dir < 0 && b.s <= 0.15)) { b.dir = -b.dir; b.rest = 7 + Math.random() * 8; b.s = clamp(b.s, 0.15, N - 0.15); }
    const f = clamp(b.s, 0, N - 0.001), j = f | 0, k = f - j, P0 = A.ax[j], P1 = A.ax[j + 1], tx = P1[0] - P0[0], tz = P1[1] - P0[1], tl = Math.hypot(tx, tz), lane = b.dir * 11, x = P0[0] + tx * k - tz / tl * lane, z = P0[1] + tz * k + tx / tl * lane;
    b.yaw = b.yaw === undefined ? Math.atan2(tx * b.dir, tz * b.dir) : b.yaw + Math.atan2(Math.sin(Math.atan2(tx * b.dir, tz * b.dir) - b.yaw), Math.cos(Math.atan2(tx * b.dir, tz * b.dir) - b.yaw)) * Math.min(1, dt * 0.5);
    const rate = b.v / Q.v; b.ph += dt * 2.9 * (0.25 + 0.75 * rate); const c = Math.cos(b.ph), dr = Math.sin(b.ph) > 0 ? 1 : 0, amp = rate > 0.08 ? 1 : 0.15, y = loisY(Math.min(3, Math.max(0, loisAlt(x, z))) + 0.05);
    _lq.setFromEuler(_le.set(0, b.yaw, 0)); _lM0.compose(_lp.set(x * u, y + 0.01 * u * c, z * u), _lq, _ls.set(u, u, u)); A.shell.setMatrixAt(i, _lM0);
    for (let r = 0; r < 4; r++) { const zz = -2.1 + r * 1.4, sd = r % 2 ? 1 : -1;      // the rowers face the stern; the oars sweep, blades out of the water on the way back
      _lq.setFromEuler(_le.set(-0.3 * c * amp, Math.PI, 0)); _lm.compose(_lp.set(0, 0.2, zz + 0.3 * c * amp), _lq, _ls.set(1, 1, 1)); _lm.premultiply(_lM0); A.row.setMatrixAt(i * 4 + r, _lm);
      _lq.setFromEuler(_le.set(0, -sd * 0.5 * c * amp, sd * (dr ? 0 : 0.13), 'YXZ')); _lm.compose(_lp.set(sd * 0.75, 0.24, zz - 0.45), _lq, _ls.set(sd, 1, 1)); _lm.premultiply(_lM0); A.oar.setMatrixAt(i * 4 + r, _lm); } }
  for (const m of A.ms) m.instanceMatrix.needsUpdate = true;
}
/* ================================================================== the frame */
function loisFetch() {                                                         // also asked by transPrefetch (27-tram.js) while the city's pack comes
  const L = lois; if (LITE || fx.quality === 'low' || L.data || L.loading) return; L.loading = true; fetch(LOIS.url).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j) L.data = j; }).catch(() => {});
}
function loisLeave() { const L = lois; for (const g of L.pend) { const keep = L.c; L.c = {}; loisFree(g); L.c = keep; } L.pend.clear(); L.c = {}; L.plongeS = null; L.jobs = {}; if (L.g) { L.g.traverse((o) => { const m = o.material; if (m) { if (m.map) m.map.dispose(); m.dispose(); } if (o.isInstancedMesh) o.dispose(); }); disposeTree(L.g); scene.remove(L.g); } L.g = null; L.para = L.chev = L.surf = L.roue = L.feu = L.can = L.kite = L.cerf = L.plonge = L.train = L.base = L.gab = L.avi = null; L.plongeNo = L.aviNo = false; L.plongeSpot = null; }
function loisFrame(dt) {
  const L = lois, on = !LITE && fx.quality !== 'low' && world.city && !world.monde && world.cityId === 'global', key = on ? 'global' : '';
  if (key !== L.key) { L.key = key; loisLeave(); } if (!key || !city.data || !city.col) return;      // a district jump (districtGoto) empties city.col for a while: wait, keep everything
  if (!L.data) { loisFetch(); return; }
  if (!L.g) { L.g = new THREE.Group(); L.g.name = 'loisirs'; scene.add(L.g); }
  L.busy = false; const S = city.col.S, step = Math.min(dt, 0.1), cx = camera.position.x * S, cz = camera.position.z * S;
  if ((L.dropT -= dt) <= 0) { L.dropT = 1; const D = L.data, far = (k, x, z, r) => { const o = L[k]; if (o && Math.hypot(cx - x, cz - z) > r) { loisFree(o.g); L[k] = null; } };
    if (L.paraC) far('para', L.paraC[0], L.paraC[1], LOIS_PARA.reach + 1500); far('chev', 150, 4460, 1800); far('surf', -280, 4400, 1700); if (D.roue) far('roue', D.roue.x, D.roue.z, 5300);
    far('can', (LOIS_CAN.x1 + LOIS_CAN.x2) / 2, (LOIS_CAN.zA + LOIS_CAN.zB) / 2, 3800); far('kite', LOIS_KITE.x, LOIS_KITE.z, 2200); far('cerf', LOIS_CERF.x, LOIS_CERF.z, 2100); far('plonge', LOIS_PLONGE.x, LOIS_PLONGE.z, 1400);
    far('train', LOIS_TRAIN.x, LOIS_TRAIN.z, 3900); far('base', LOIS_BASE.x, LOIS_BASE.z, 3300); far('gab', LOIS_PORT.x, LOIS_PORT.z, 2400); far('avi', LOIS_PORT.x, LOIS_PORT.z, 2400); }
  const P = amb.on ? AMBIANCES[amb.id] : null, nightK = amb.uni.uNight.value, night = nightK > 0.55, storm = !!(P && P.storm); L.t += step;
  loisParaFrame(step, cx, cz, night, storm, P); loisChevFrame(step, cx, cz, night); loisSurfFrame(step, cx, cz, night, storm); loisRoueFrame(step, cx, cz, nightK); loisFeuFrame(step, cx, cz, nightK, storm);
  loisCanFrame(step, cx, cz, night, storm); loisKiteFrame(step, cx, cz, night, storm, P); loisCerfFrame(step, cx, cz, night, storm); loisPlongeFrame(step, cx, cz, night, storm);
  loisTrainFrame(step, cx, cz, nightK); loisBaseFrame(step, cx, cz, night, storm); loisPortFrame(step, cx, cz, nightK, storm);
}
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { lois, LOIS, loisFrame, loisFeuShow, loisAlt, loisY, loisCanAt, loisGround, LOIS_CAN, LOIS_KITE, LOIS_CERF, LOIS_PLONGE, LOIS_TRAIN, LOIS_BASE, LOIS_PORT, loisTrainAt, voilesSea }); });
