/* ------------------------------------------------------------------ monuments of the large Marseille level
   Hand-built models for what an extruded footprint cannot say: the twin spires of the Réformés, the Porte d'Aix one can fly through,
   the Cantini fountain of place Castellane, the striped domes of the Major, the steps of Saint-Charles, the Monument des Mobiles.
   Each is placed, turned and sized from the pack (OpenStreetMap outline, LiDAR heights); the models are written in real metres
   in a frame whose +X is the monument's front, then scaled by 1/S. */
/* A hand-built monument is a hundred small parts; drawn one by one they cost the processor far more than they are worth.
   The parts that never move and share a material are welded into one mesh (same look, same shadows): a monument is then a handful of draw calls.
   Left alone: instanced meshes, transparent or multi-material parts, anything with children or marked userData.keep. */
const STATIC_MONUMENTS = new Set(['reformes', 'aix', 'mobiles', 'major', 'escalier', 'tour', 'pharo', 'mucem', 'villamed', 'passerelle', 'david', 'lcwing', 'longchamp']);
/* Also left alone: a part mirrored by its scale (baked into the vertices its triangles would wind the other way).
   window.__weldLog (an array the tests set before the level loads; never in play) receives what each call welded, so that a test can draw
   the same frame with the parts apart and welded and compare the two pictures (tools/tests/kp-monuments.py). */
function compactGroup(g) {
  const log = window.__weldLog, t0 = log ? performance.now() : 0; let mir = 0;
  g.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), B = new Map(), m4 = new THREE.Matrix4();
  g.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.children.length || o.userData.keep || o.material.transparent || !o.visible || !o.geometry.attributes.position) return; if (m4.multiplyMatrices(inv, o.matrixWorld).determinant() <= 0) { mir++; return; }
    const k = [o.material.uuid, +o.castShadow, +o.receiveShadow, +!!o.userData.noAO, o.renderOrder, Object.keys(o.geometry.attributes).sort().join()].join('|'), L = B.get(k); if (L) L.push(o); else B.set(k, [o]); });
  for (const L of B.values()) { if (L.length < 2) continue;
    const geos = L.map((o) => { const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld)); return q; }), merged = mergeGeometries(geos, false); if (!merged) continue;
    const o0 = L[0], m = new THREE.Mesh(merged, o0.material); m.castShadow = o0.castShadow; m.receiveShadow = o0.receiveShadow; m.renderOrder = o0.renderOrder; if (o0.userData.noAO) m.userData.noAO = true;
    if (log) log.push({ g, m, parts: L.map((o) => [o, o.parent]), geos });
    for (const o of L) o.parent.remove(o); if (!log) for (const q of geos) q.dispose(); g.add(m); }
  if (log) log.push({ g, ms: performance.now() - t0, mir });
}
function buildMonuments(D, G, groundAt, segs, spheres, S) { for (const _ of buildMonumentsGen(D, G, groundAt, segs, spheres, S)) { /* all at once */ } }
function* buildMonumentsGen(D, G, groundAt, segs, spheres, S) {
  const LM = D.head.landmarks, list = LM && LM.models; if (!list) return;
  const std = (color, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const mk = (g, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const box = (g, w, h, d, x, y, z, mat) => mk(g, new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z);                       // y: the bottom
  const cyl = (g, rb, rt, h, x, y, z, mat, seg = 16) => mk(g, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y + h / 2, z);
  const prism = (g, w, h, len, x, y, z, mat, alongX = true) => {                                                               // a gable roof: ridge along X (or Z)
    const sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), geo = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }); geo.translate(0, 0, -len / 2);
    if (alongX) geo.rotateY(Math.PI / 2); return mk(g, geo, mat, x, y, z); };
  function* place(g, M, sink = 0) { if (STATIC_MONUMENTS.has(M.type)) { yield; compactGroup(g); } g.scale.setScalar(1 / S); g.position.set(M.x / S, M.base / S - sink / S, M.z / S); g.rotation.y = Math.atan2(-M.ax[1], M.ax[0]); G.add(g); yield; }
  const world = (M, lx, lz) => { const c = M.ax[0], s = M.ax[1]; return [(M.x + lx * c - lz * s) / S, (M.z + lx * s + lz * c) / S]; };          // model metres -> level axes (the frame turned so that +X is ax)
  const capsule = (M, x0, z0, x1, z1, y0, y1, r) => { const a = world(M, x0, z0), b = world(M, x1, z1); segs.push([a[0], a[1], b[0], b[1], (M.base + y0) / S, (M.base + y1) / S, r / S]); };
  const obb = (M, cx, cz, w, d, y0, y1) => { const p = world(M, cx, cz); segs.push(['obb', p[0], p[1], (M.base + y0) / S, (M.base + y1) / S, w * 0.5 / S, d * 0.5 / S, M.ax[0], M.ax[1]]); };
  // stone with courses, and openings drawn on it: [x, y, w, h, kind] in metres from the bottom left; kind: 'lancet', 'door', 'rose', 'arch', 'louvre', 'panel'
  const wall = (wM, hM, base, open = [], opt = {}) => {
    const ppm = opt.ppm || 12, c = newCanvas(Math.max(8, Math.round(wM * ppm)), Math.max(8, Math.round(hM * ppm))), x = c.getContext('2d'), W = c.width, H = c.height, Y = (m) => H - m * ppm;
    x.fillStyle = base; x.fillRect(0, 0, W, H);
    if (opt.bands) for (let y = 0; y < hM; y += opt.bands * 2) { x.fillStyle = opt.band || '#8f9c90'; x.fillRect(0, Y(y + opt.bands), W, opt.bands * ppm); }
    x.strokeStyle = 'rgba(70,60,45,0.13)'; x.lineWidth = 1; for (let y = 0.6; y < hM; y += 0.6) { x.beginPath(); x.moveTo(0, Y(y)); x.lineTo(W, Y(y)); x.stroke(); }
    for (let i = 0; i < W * H / 260; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,250,235' : '60,50,40'},${0.03 + Math.random() * 0.05})`; x.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 5, 1 + Math.random() * 3); }
    const g = x.createLinearGradient(0, H, 0, H - 3 * ppm); g.addColorStop(0, 'rgba(40,35,30,0.28)'); g.addColorStop(1, 'rgba(40,35,30,0)'); x.fillStyle = g; x.fillRect(0, H - 3 * ppm, W, 3 * ppm);       // grime at the foot
    for (const [ox, oy, ow, oh, kind] of open) {
      const l = ox * ppm, r = (ox + ow) * ppm, b = Y(oy), t = Y(oy + oh), cx = (l + r) / 2;
      x.fillStyle = kind === 'door' ? '#3a2a1e' : kind === 'panel' ? 'rgba(90,75,55,0.22)' : '#252b33'; x.strokeStyle = 'rgba(250,244,228,0.75)'; x.lineWidth = Math.max(1.5, ppm * 0.16);
      x.beginPath();
      if (kind === 'rose') { x.arc(cx, (b + t) / 2, (r - l) / 2, 0, 6.2832); }
      else if (kind === 'arch') { const rr = (r - l) / 2; x.moveTo(l, b); x.lineTo(l, t + rr); x.arc(cx, t + rr, rr, Math.PI, 0); x.lineTo(r, b); }
      else if (kind === 'lancet' || kind === 'door' || kind === 'louvre') { const sp = t + (r - l) * 0.9; x.moveTo(l, b); x.lineTo(l, sp); x.quadraticCurveTo(l, t + (r - l) * 0.25, cx, t); x.quadraticCurveTo(r, t + (r - l) * 0.25, r, sp); x.lineTo(r, b); }
      else x.rect(l, t, r - l, b - t);
      x.closePath(); x.fill(); if (kind !== 'panel') x.stroke();
      if (kind === 'rose') { x.strokeStyle = 'rgba(250,244,228,0.7)'; x.lineWidth = Math.max(1, ppm * 0.09); const cy = (b + t) / 2, rr = (r - l) / 2; for (let a = 0; a < 12; a++) { x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a * 0.5236) * rr, cy + Math.sin(a * 0.5236) * rr); x.stroke(); } x.beginPath(); x.arc(cx, cy, rr * 0.45, 0, 6.2832); x.stroke(); x.fillStyle = '#5b6f8a'; x.beginPath(); x.arc(cx, cy, rr * 0.18, 0, 6.2832); x.fill(); }
      if (kind === 'louvre') { x.strokeStyle = 'rgba(210,205,190,0.55)'; x.lineWidth = Math.max(1, ppm * 0.08); for (let yy = b - 0.5 * ppm; yy > t + (r - l) * 0.6; yy -= 0.5 * ppm) { x.beginPath(); x.moveTo(l + 1, yy); x.lineTo(r - 1, yy); x.stroke(); } }
      if (kind === 'lancet') { x.strokeStyle = 'rgba(250,244,228,0.5)'; x.lineWidth = Math.max(1, ppm * 0.07); x.beginPath(); x.moveTo(cx, b); x.lineTo(cx, t + (r - l) * 0.5); x.stroke(); }
    }
    return new THREE.MeshStandardMaterial({ map: toTex(c, true, false), roughness: 0.9 });
  };
  const faces = (side, front, top, back) => [front || side, back || side, top || side, top || side, side, side];                 // BoxGeometry order: +x, -x, +y, -y, +z, -z
  const water = () => new THREE.MeshStandardMaterial({ color: 0x2f7f8a, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.2 });

  for (const M of list) {
    const g = new THREE.Group(), H = M.top - M.base; if (!M.ax) M.ax = [1, 0];
    if (M.type === 'lcwing') { buildLongchampWing(M, g, { std, mk, box, cyl, wall, faces, capsule, obb, world, prism, S }); yield* place(g, M); continue; }
    if (M.type === 'velodrome') { buildVelodrome(M, g, { std, mk, box, cyl, capsule, obb, S }); yield* place(g, M); continue; }
    if (M.type === 'david') { buildDavid(M, g, { std, mk, box, cyl, capsule, obb, S }); yield* place(g, M); continue; }
    if (M.type === 'tour') { buildTour(M, g, { std, mk, box, cyl, wall, faces, S }); yield* place(g, M); continue; }
    if (M.type === 'pharo') { buildPharo(M, g, { std, mk, box, cyl, wall, faces, prism, capsule, obb, S }); yield* place(g, M); continue; }
    if (M.type === 'mucem') { yield* mucemNetGen(); buildMucem(M, g, { std, mk, box, cyl, capsule, obb, S }); yield* place(g, M); continue; }
    if (M.type === 'villamed') { if (!M.turned) { M.ax = [-M.ax[0], -M.ax[1]]; M.turned = true; }      // the footprint was measured with the overhang landward: it points out to sea
      buildVillaMed(M, g, { std, mk, box, cyl, capsule, obb, S }); yield* place(g, M); continue; }
    if (M.type === 'passerelle') { buildPasserelle(M, g, { std, mk, box, cyl, capsule, obb, S }); yield* place(g, M); continue; }
    if (M.type === 'longchamp') { buildLongchamp(M, g, { std, mk, box, cyl, wall, faces, capsule, obb, world, S }); yield* place(g, M); continue; }
    if (M.type === 'reformes') {
      // Saint-Vincent-de-Paul: neo-Gothic, two stone spires over the top of the Canebière
      const L = M.len, k = H / 69, stone = '#d6ccb8', sm = std(0xd6ccb8), slate = std(0x59626b, 0.6, 0.15), fx = L / 2, tw = 8.6, tz = 10.2, th = 37 * k, bh = 9.5 * k;
      const lanc = (w, h, rows) => { const o = []; for (const [y0, hh] of rows) for (const dx of [-1.6, 1.6]) o.push([w / 2 + dx - 0.85, y0, 1.7, hh, 'lancet']); return o; };
      const towerSide = wall(tw, th, stone, [[tw / 2 - 1.5, 0.3, 3, 6.5, 'door'], ...lanc(tw, th, [[12 * k, 8 * k], [24 * k, 9 * k]])]), belfry = wall(7.4, bh, stone, [[1.2, 1, 2, bh - 2.2, 'louvre'], [4.2, 1, 2, bh - 2.2, 'louvre']]);
      for (const sz of [-1, 1]) {
        box(g, tw, th, tw, fx - tw / 2, -2, sz * tz, faces(towerSide, towerSide, sm)); box(g, tw + 0.8, 0.9, tw + 0.8, fx - tw / 2, th - 2, sz * tz, sm);
        box(g, 7.4, bh, 7.4, fx - tw / 2, th - 1.1, sz * tz, faces(belfry, belfry, sm));
        const sp0 = th - 1.1 + bh, sp = cyl(g, 3.95, 0.12, Math.max(6, H - sp0), fx - tw / 2, sp0, sz * tz, sm, 8); sp.rotation.y = Math.PI / 8;
        for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) cyl(g, 0.75, 0.05, 6.5 * k, fx - tw / 2 + dx * 3.3, sp0, sz * tz + dz * 3.3, sm, 6);
        cyl(g, 0.16, 0.16, 2.2, fx - tw / 2, H - 0.4, sz * tz, std(0x2c2c2c, 0.5, 0.6), 6);
        obb(M, fx - tw / 2, sz * tz, tw, tw, -2, th - 1.1); obb(M, fx - tw / 2, sz * tz, 7.4, 7.4, th - 1.1, sp0);
        const spH = Math.max(6, H - sp0);
        capsule(M, fx - tw / 2, sz * tz, fx - tw / 2, sz * tz, sp0, sp0 + spH * 0.36, 3.2);
        capsule(M, fx - tw / 2, sz * tz, fx - tw / 2, sz * tz, sp0 + spH * 0.36, sp0 + spH * 0.72, 1.85);
        capsule(M, fx - tw / 2, sz * tz, fx - tw / 2, sz * tz, sp0 + spH * 0.72, H, 0.75);
      }
      const cw = 2 * tz - tw, ch = 30 * k, front = wall(cw, ch, stone, [[cw / 2 - 2.6, 0.3, 5.2, 10.5 * k, 'door'], [cw / 2 - 3.4, 15.5 * k, 6.8, 6.8, 'rose'], ...[-4, -2.4, -0.8, 0.8, 2.4, 4].map((dx) => [cw / 2 + dx - 0.5, 12 * k, 1, 2.6 * k, 'lancet'])]);
      box(g, 3, ch, cw, fx - 2.6, -2, 0, faces(sm, front, sm)); prism(g, cw, 6.5 * k, 3, fx - 2.6, ch - 2, 0, sm);
      yield;
      const nl = L - tw - 9, nx = fx - tw - nl / 2, nh = 25 * k, bay = 6.2, nb = Math.max(3, Math.floor(nl / bay));
      const clere = wall(nl, nh, stone, Array.from({ length: nb }, (_, i) => [(i + 0.5) * nl / nb - 1.1, 14 * k, 2.2, 8.5 * k, 'lancet'])), aisle = wall(nl, 12 * k, stone, Array.from({ length: nb }, (_, i) => [(i + 0.5) * nl / nb - 1, 3, 2, 6.5 * k, 'lancet']));
      box(g, nl, nh, 12.4, nx, -2, 0, [sm, sm, sm, sm, clere, clere]); prism(g, 13.2, 7.5 * k, nl + 0.6, nx, nh - 2, 0, slate);
      box(g, nl, 12 * k, 27, nx, -2, 0, [sm, sm, slate, sm, aisle, aisle]);
      for (let i = 0; i <= nb; i++) for (const sz of [-1, 1]) {                                                                   // buttresses, their pinnacles, the flying arches up to the nave
        const bxp = nx - nl / 2 + i * nl / nb; box(g, 1.1, 15.5 * k, 2.6, bxp, -2, sz * 14.3, sm); cyl(g, 0.6, 0.05, 4 * k, bxp, 15.5 * k - 2, sz * 14.6, sm, 4);
        const fb = box(g, 0.8, 0.8, 9.2, bxp, 0, 0, sm); fb.position.set(bxp, 17.5 * k, sz * 10.2); fb.rotation.x = sz * 0.5;
      }
      const tx = nx - nl / 2 + 11, trans = wall(9, nh, stone, [[2.6, 9 * k, 3.8, 12 * k, 'lancet']]); box(g, 9, nh, 31, tx, -2, 0, [sm, sm, sm, sm, trans, trans]); prism(g, 9.6, 6 * k, 31.4, tx, nh - 2, 0, slate, false);
      const ax0 = nx - nl / 2, apse = wall(19.5, nh, stone, [1.6, 5.5, 9.4, 13.3, 17.2].map((u) => [u - 0.2, 12 * k, 1.9, 9 * k, 'lancet'])); apse.map.repeat.set(1, 1);
      const ap = mk(g, new THREE.CylinderGeometry(6.2, 6.2, nh, 12, 1, true, Math.PI, Math.PI), apse, ax0, nh / 2 - 2, 0); ap.material.side = THREE.DoubleSide;
      mk(g, new THREE.ConeGeometry(6.6, 7 * k, 12, 1, true, Math.PI, Math.PI), slate, ax0, nh - 2 + 3.5 * k, 0).material.side = THREE.DoubleSide;
      const amb = mk(g, new THREE.CylinderGeometry(13.5, 13.5, 12 * k, 14, 1, false, Math.PI, Math.PI), sm, ax0, 6 * k - 2, 0); amb.material = [sm, slate, sm];
      yield* place(g, M);
    } else if (M.type === 'aix') {
      // Porte d'Aix: a single arch between two piers, columns on both faces, an attic on top; the passage is open
      const Wa = Math.min(M.len, 18.2), Dp = 8.6, body = H * 0.8, ow = 6.4, oy = body * 0.5, stone = '#d9cdb2', sm = std(0xd9cdb2);
      const sh = new THREE.Shape(); sh.moveTo(-Wa / 2, -1.5); sh.lineTo(-ow / 2, -1.5); sh.lineTo(-ow / 2, oy); sh.absarc(0, oy, ow / 2, Math.PI, 0, true); sh.lineTo(ow / 2, -1.5); sh.lineTo(Wa / 2, -1.5); sh.lineTo(Wa / 2, body); sh.lineTo(-Wa / 2, body); sh.closePath();
      const pw = (Wa - ow) / 2, face = wall(Wa, body + 1.5, stone, [[0.9, 3.2, pw - 1.8, 5.2, 'panel'], [Wa - pw + 0.9, 3.2, pw - 1.8, 5.2, 'panel'], [0.9, 10, pw - 1.8, 3, 'panel'], [Wa - pw + 0.9, 10, pw - 1.8, 3, 'panel']]);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: Dp, bevelEnabled: false, curveSegments: 14 }); geo.translate(0, 0, -Dp / 2);
      const uv = geo.attributes.uv, pos = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + Wa / 2) / Wa, (pos.getY(i) + 1.5) / (body + 1.5));
      mk(g, geo, [face, sm], 0, 0, 0);
      box(g, Wa + 1.6, 0.9, Dp + 1.6, 0, body - 0.2, 0, sm); const attic = wall(Wa - 1.4, H - body - 0.7, stone, [[Wa / 2 - 0.7 - 4.2, 0.6, 8.4, H - body - 2, 'panel']]); box(g, Wa - 1.4, H - body - 0.7, Dp - 1, 0, body + 0.7, 0, [sm, sm, sm, sm, attic, attic]); box(g, Wa - 0.4, 0.6, Dp, 0, H - 0.6, 0, sm);
      for (const sz of [-1, 1]) for (const cx of [-pw / 2 - ow / 2 - 1.5, -pw / 2 - ow / 2 + 1.5, pw / 2 + ow / 2 - 1.5, pw / 2 + ow / 2 + 1.5]) {
        const z = sz * (Dp / 2 + 0.75); box(g, 1.3, 2.6, 1.3, cx, -1.5, z, sm); cyl(g, 0.46, 0.4, body * 0.56, cx, 1.1, z, sm, 12); box(g, 1.2, 0.5, 1.2, cx, 1.1 + body * 0.56, z, sm); box(g, 0.8, 2.3, 0.6, cx, body + 0.7, sz * (Dp / 2 + 0.2), std(0xcfc3a8));
      }
      for (const sx of [-1, 1]) obb(M, sx * (ow / 2 + pw / 2), 0, pw, Dp, -1.5, body + 0.7);
      obb(M, 0, 0, Wa, Dp, oy + ow / 2, body + 0.7); obb(M, 0, 0, Wa - 1.4, Dp - 1, body + 0.7, H);
      yield* place(g, { ...M, ax: M.ax });
    } else if (M.type === 'cantini') {
      // Fontaine Cantini (1911), place Castellane, after Street View (October 2025, looked at): a low round basin inside an iron railing; in it an
      // octagonal plinth, a massif carrying four sculpted groups (a reclining colossal figure against the stone, a child beside it) over four
      // great shells that spill into the basin; above, a round pedestal hung with garlands, then a tall white column in three drums parted by
      // rings, a leafy capital and the standing statue of Marseille on top. Proportions from the photograph, height from the LiDAR (25 m).
      const k = H / 25, marble = std(0xf2eee5, 0.5), shade = std(0xe2dccf, 0.65), wm = water(), iron = std(0x1f2a24, 0.5, 0.5);
      const veil = new THREE.MeshStandardMaterial({ color: 0xdff1f4, roughness: 0.15, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
      const lathe = (pts, mat, y, seg = 24) => mk(g, new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h * k)), seg), mat, 0, y, 0);
      const ring = (r, t, y, mat = marble) => { const m = mk(g, new THREE.TorusGeometry(r, t, 6, 32), mat, 0, y, 0); m.rotation.x = Math.PI / 2; return m; };
      // the basin, its rim, the railing round it
      lathe([[0, 0], [9.9, 0], [9.9, 0.75 / k], [9.45, 0.75 / k], [9.45, 0.35 / k], [0, 0.35 / k]], shade, -0.3, 48); mk(g, new THREE.CircleGeometry(9.45, 48).rotateX(-Math.PI / 2), wm, 0, 0.3, 0);
      { const n = 90, im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1.05, 0.05), iron, n), m4 = new THREE.Matrix4(); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; m4.makeTranslation(Math.cos(a) * 12, 0.5, Math.sin(a) * 12); im.setMatrixAt(i, m4); } g.add(im);
        for (const y of [0.15, 1.0]) ring(12, 0.035, y, iron); }
      // the plinth and the massif
      cyl(g, 6.2, 6.0, 0.6, 0, 0, 0, shade, 8); cyl(g, 5.3, 5.1, 0.8, 0, 0.6, 0, marble, 8);
      lathe([[3.7, 0], [3.5, 0.5], [3.2, 1.2], [3.1, 4.6], [3.4, 5.0], [3.4, 5.3], [2.6, 5.5], [0, 5.5]], marble, 1.4, 8);
      for (let q = 0; q < 4; q++) {                                                                                         // the four groups, each over its shell
        const a = q * Math.PI / 2 + Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a), grp = new THREE.Group(); grp.position.set(ca * 2.7, 1.3, sa * 2.7); grp.rotation.y = -a + Math.PI / 2; grp.scale.setScalar(1.5); g.add(grp);
        const part = (geo, mat, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = m.receiveShadow = true; grp.add(m); return m; };
        part(new THREE.BoxGeometry(2.6, 1.1 * k, 1.8), marble, 0, 0.55 * k, 0.5);                                         // the rock the figure lies on
        part(new THREE.CapsuleGeometry(0.55, 1.6 * k, 4, 8), marble, -0.2, 2.3 * k, 0.55, -0.35, 0.25);                  // the torso, leaning back on the stone
        part(new THREE.SphereGeometry(0.38, 10, 8), marble, -0.05, 3.6 * k, 0.95);                                         // the head
        part(new THREE.CapsuleGeometry(0.32, 1.7, 4, 8), marble, 0.35, 1.35 * k, 1.25, 1.35, -0.2);                       // the legs, drawn up
        part(new THREE.CapsuleGeometry(0.3, 1.5, 4, 8), marble, -0.35, 1.45 * k, 1.35, 1.2, 0.25);
        part(new THREE.CapsuleGeometry(0.2, 1.3, 4, 6), marble, 0.75, 2.6 * k, 0.75, 0.2, -0.9);                         // an arm on an urn
        part(new THREE.CylinderGeometry(0.42, 0.3, 0.8, 10), marble, 1.15, 1.6 * k, 0.9);
        part(new THREE.SphereGeometry(0.85, 10, 6, 0, 6.28, 0, 1.4), shade, -0.1, 2.0 * k, 0.15);                        // the drapery behind
        part(new THREE.CapsuleGeometry(0.3, 0.6, 4, 8), marble, -1.0, 1.5 * k, 1.2, 0, 0.2); part(new THREE.SphereGeometry(0.25, 8, 6), marble, -1.0, 2.15 * k, 1.25);      // the child
        const shell = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 6, 0, Math.PI, 0, Math.PI / 2), marble); shell.scale.set(1, 0.45, 1); shell.rotation.set(Math.PI, 0, 0); shell.position.set(0, 0.55, 2.35); shell.castShadow = true; grp.add(shell);   // the shell under it
        for (let f = 0; f < 7; f++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 1.5), shade); m.position.set(0, 0.6, 2.35); m.rotation.y = (f - 3) * 0.42; m.translateZ(0.72); grp.add(m); }
        const v = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.75, 1.0, 16, 1, true, -Math.PI / 2, Math.PI), veil); v.position.set(0, 0.05, 2.35); v.rotation.y = Math.PI; grp.add(v);       // its water falling into the basin
      }
      // the pedestal with its garlands, the column, the capital, the statue
      lathe([[2.5, 0], [2.5, 0.35], [2.15, 0.6], [2.05, 2.4], [2.4, 2.65], [2.4, 2.95], [1.6, 3.2], [0, 3.2]], marble, 6.9 * k, 16);
      for (let q = 0; q < 8; q++) { const a = q * Math.PI / 4, m = mk(g, new THREE.TorusGeometry(0.82, 0.16, 5, 12, Math.PI), shade, Math.cos(a + Math.PI / 8) * 2.1, 6.9 * k + 2.4 * k, Math.sin(a + Math.PI / 8) * 2.1); m.rotation.set(Math.PI, -(a + Math.PI / 8) + Math.PI / 2, 0); }
      const shaft = []; for (let i = 0; i <= 12; i++) { const t = i / 12; shaft.push([0.98 - 0.12 * t + 0.03 * Math.sin(t * Math.PI), t * 10.2]); }
      const y0c = 6.9 * k + 3.2 * k; ring(1.15, 0.22, y0c + 0.15); ring(1.05, 0.16, y0c + 0.45);
      lathe([[0, 0], ...shaft, [0, 10.2]], marble, y0c + 0.5, 28);
      for (const f of [0.33, 0.66]) { ring(0.98 - 0.12 * f + 0.05, 0.16, y0c + 0.5 + 10.2 * k * f); ring(0.98 - 0.12 * f + 0.02, 0.08, y0c + 0.5 + 10.2 * k * f + 0.3); }
      const yc = y0c + 0.5 + 10.2 * k; lathe([[0.85, 0], [0.95, 0.4], [1.25, 1.0], [1.4, 1.3], [0, 1.3]], marble, yc, 20);
      for (let q = 0; q < 8; q++) { const a = q * Math.PI / 4, m = mk(g, new THREE.ConeGeometry(0.22, 0.9 * k, 5), shade, Math.cos(a) * 1.12, yc + 0.75 * k, Math.sin(a) * 1.12); m.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); }      // acanthus leaves
      box(g, 2.9, 0.35 * k, 2.9, 0, yc + 1.3 * k, 0, marble); cyl(g, 0.95, 0.85, 0.6 * k, 0, yc + 1.65 * k, 0, marble, 12);
      const ys = yc + 2.25 * k; lathe([[0.75, 0], [0.62, 0.6], [0.5, 1.5], [0.42, 2.1], [0.3, 2.35], [0, 2.4]], marble, ys, 14);      // the statue: robe to the shoulders
      mk(g, new THREE.SphereGeometry(0.27, 10, 8), marble, 0, ys + 2.62 * k, 0);
      const arm = box(g, 0.22, 1.3 * k, 0.22, 0.38, ys + 2.6 * k, 0, marble); arm.rotation.z = -0.45; mk(g, new THREE.SphereGeometry(0.18, 8, 6), marble, 0.65, ys + 3.15 * k, 0);
      capsule(M, 0, 0, 0, 0, -0.3, 0.75, 9.9); capsule(M, 0, 0, 0, 0, 0, 1.4, 6.2); capsule(M, 0, 0, 0, 0, 1.4, 6.9 * k, 4.6);
      capsule(M, 0, 0, 0, 0, 6.9 * k, y0c, 2.5); capsule(M, 0, 0, 0, 0, y0c, yc, 1.1); capsule(M, 0, 0, 0, 0, yc, H, 1.45);
      const [bx0, bz0] = world(M, 0, 0);
      yield; compactGroup(g); g.scale.setScalar(1 / S); g.position.set(bx0, M.base / S, bz0); G.add(g); yield;                  // its still parts welded (the railing, the veils and the water stay as they are)
    } else if (M.type === 'mobiles') {
      // Monument des Mobiles: a stone pedestal, the armed figure of France on top, bronze soldiers at its foot
      const k = H / 14, sm = std(0xd2c8b4), bronze = std(0x3f4f47, 0.5, 0.6);
      box(g, 7, 1.2, 7, 0, -0.6, 0, sm); box(g, 4.4, 6.2 * k, 4.4, 0, 0.6, 0, wall(4.4, 6.2 * k, '#d2c8b4', [[0.7, 1.2, 3, 3.6 * k, 'panel']])); box(g, 5, 0.6, 5, 0, 0.6 + 6.2 * k, 0, sm);
      cyl(g, 0.9, 0.5, 4.6 * k, 0, 1.2 + 6.2 * k, 0, bronze, 8); mk(g, new THREE.SphereGeometry(0.5, 8, 6), bronze, 0, 1.2 + 11.2 * k, 0); const fl = box(g, 0.14, 3.4 * k, 0.14, 0.7, 1.2 + 9 * k, 0, bronze); fl.rotation.z = -0.25;
      for (const [dx, dz] of [[2.9, 0], [-2.9, 0], [0, 2.9], [0, -2.9]]) { cyl(g, 0.55, 0.4, 2.4, dx, 0.6, dz, bronze, 6); mk(g, new THREE.SphereGeometry(0.36, 6, 5), bronze, dx, 3.3, dz); }
      obb(M, 0, 0, 7, 7, -0.6, 0.6); obb(M, 0, 0, 4.4, 4.4, 0.6, 1.2 + 6.2 * k); capsule(M, 0, 0, 0, 0, 1.2 + 6.2 * k, H, 0.85); yield* place(g, M);
    } else if (M.type === 'major') {
      // Cathédrale de la Major: bands of white and green stone, two towers on the front, a tall dome over the crossing and smaller ones around.
      // After a photograph by Matthieu Colin (the cathedral seen from the MUCEM): the bands are narrow (some 65 cm each) and the dark ones much darker than
      // the light; the domes are bare stone, a shade greyer than the walls, with paler ribs, the great one pierced by two rows of small round openings and
      // crowned by an open lantern and a cross; under each dome the drum ends in a gable on every face, a rose in the gables of the great one; the lead is on the roofs only.
      const L = Math.min(M.len, 142), k = H / 64, stone = '#e9e1cf', band = { bands: 0.65, band: '#747a6b', ppm: 8 }, lead = std(0x8b948f, 0.55, 0.25), sm = std(0xe9e1cf), fx = L / 2;
      const domeM = std(0xb4b3aa, 0.84), ribM = std(0xdbd5c5, 0.8), holeM = std(0x1d2024, 0.7), gold = std(0x8f7a45, 0.45, 0.6);
      const gable = (w, h, x, y, z, ang, mat) => { const geo = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), { depth: 0.5, bevelEnabled: false }); geo.translate(0, 0, -0.25); const m = mk(g, geo, mat, x, y, z); m.rotation.y = ang; return m; };
      const disc = (r, x, y, z, nx, ny, nz, mat) => { const m = mk(g, new THREE.CircleGeometry(r, 12), mat, x, y, z); m.castShadow = false; m.lookAt(x + nx, y + ny, z + nz); return m; };
      const striped = (w, h, open = []) => wall(w, h, stone, open, band), dome = (r, x, y, z, drumH = 0, seg = 8, great = false) => {
        if (drumH) { const dm = striped(2 * Math.PI * r, drumH, Array.from({ length: seg }, (_, i) => [(i + 0.5) * 2 * Math.PI * r / seg - 0.7, drumH * 0.2, 1.4, drumH * 0.6, 'arch'])); cyl(g, r, r, drumH, x, y, z, dm, 24);
          const gw = 2 * Math.PI * r / seg * 0.82, gh = great ? r * 0.42 : r * 0.34; for (let i = 0; i < seg; i++) { const a = (i + 0.5) / seg * 6.2832, cx2 = Math.sin(a), cz2 = Math.cos(a); gable(gw, gh, x + cx2 * r * 0.99, y + drumH - 0.05, z + cz2 * r * 0.99, a, sm);
            if (great) { disc(gh * 0.24, x + cx2 * (r + 0.3), y + drumH + gh * 0.32, z + cz2 * (r + 0.3), cx2, 0, cz2, holeM); disc(1.15, x + cx2 * (r + 0.04), y + drumH * 0.84, z + cz2 * (r + 0.04), cx2, 0, cz2, holeM); } } }
        const y0 = y + drumH; mk(g, new THREE.SphereGeometry(r * 0.98, 24, 12, 0, 6.2832, 0, 1.5708), domeM, x, y0, z);
        for (let i = 0; i < seg; i++) { const a = i / seg * 6.2832, rb = mk(g, new THREE.TorusGeometry(r * 0.985, r * (great ? 0.022 : 0.03), 5, 10, Math.PI / 2), ribM, x, y0, z); rb.rotation.y = a; }      // a rib from the foot of the dome to its top, between two faces of the drum
        if (great) for (const [lat, rr] of [[0.5, 0.3], [0.95, 0.24]]) for (let i = 0; i < seg; i++) { const a = (i + 0.5) / seg * 6.2832, nx = Math.sin(a) * Math.cos(lat), ny = Math.sin(lat), nz = Math.cos(a) * Math.cos(lat); disc(rr, x + nx * r, y0 + ny * r, z + nz * r, nx, ny, nz, holeM); }
        if (great) { const ly = y0 + r * 0.96, lr = r * 0.17, lh = r * 0.36; cyl(g, lr * 1.25, lr * 1.25, 0.35, x, ly, z, sm, 8); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; cyl(g, lr * 0.13, lr * 0.13, lh, x + Math.sin(a) * lr, ly + 0.35, z + Math.cos(a) * lr, sm, 6); } cyl(g, lr * 0.55, lr * 0.55, lh, x, ly + 0.35, z, holeM, 8);
          cyl(g, lr * 1.25, lr * 1.25, 0.3, x, ly + 0.35 + lh, z, sm, 8); mk(g, new THREE.SphereGeometry(lr * 1.1, 10, 6, 0, 6.2832, 0, 1.5708), domeM, x, ly + 0.65 + lh, z); const cy = ly + 0.65 + lh + lr * 1.1; cyl(g, 0.09, 0.09, 2.6, x, cy, z, gold, 6); mk(g, new THREE.SphereGeometry(0.3, 8, 6), gold, x, cy + 0.5, z); box(g, 0.16, 1.5, 0.16, x, cy + 2.5, z, gold); box(g, 0.16, 0.16, 1.0, x, cy + 3.4, z, gold); }
        else { cyl(g, r * 0.16, r * 0.14, r * 0.35, x, y0 + r * 0.95, z, sm, 8); mk(g, new THREE.SphereGeometry(r * 0.17, 8, 6), domeM, x, y0 + r * 1.38, z); } };
      // front: a great porch arch between two domed towers
      const pf = striped(20, 30 * k, [[4.5, 0.4, 11, 21 * k, 'arch']]); box(g, 12, 30 * k, 20, fx - 6, -2, 0, faces(striped(12, 30 * k), pf, sm)); prism(g, 20, 5 * k, 12, fx - 6, 30 * k - 2, 0, lead, true);
      for (const sz of [-1, 1]) { const ts = striped(9, 44 * k, [[3.4, 3, 2.2, 6, 'arch'], [3.4, 20 * k, 2.2, 7 * k, 'arch'], [2.4, 33 * k, 4.2, 7 * k, 'louvre']]); box(g, 9, 44 * k, 9, fx - 5, -2, sz * 14.5, faces(ts, ts, sm)); box(g, 9.8, 0.8, 9.8, fx - 5, 44 * k - 2, sz * 14.5, sm); dome(4.1, fx - 5, 44 * k - 1.2, sz * 14.5, 3.5 * k, 8); for (const [px, pz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { cyl(g, 0.55, 0.55, 3.4 * k, fx - 5 + px * 4.3, 44 * k - 1.2, sz * 14.5 + pz * 4.3, sm, 6); mk(g, new THREE.ConeGeometry(0.75, 2.4 * k, 6), domeM, fx - 5 + px * 4.3, 44 * k - 1.2 + 3.4 * k + 1.2 * k, sz * 14.5 + pz * 4.3); }
        obb(M, fx - 5, sz * 14.5, 9, 9, -2, 44 * k - 1.2); capsule(M, fx - 5, sz * 14.5, fx - 5, sz * 14.5, 44 * k - 1.2, 47.5 * k - 1.2, 4.1);
        const [twx, twz] = world(M, fx - 5, sz * 14.5); spheres.push([twx, (M.base + 47.5 * k - 1.2) / S, twz, 4.0 / S]); }
      // nave and aisles
      yield;
      const nl = L * 0.42, nx = fx - 12 - nl / 2, nave = striped(nl, 30 * k, Array.from({ length: 6 }, (_, i) => [(i + 0.5) * nl / 6 - 1.6, 19 * k, 3.2, 7.5 * k, 'arch'])), ais = striped(nl, 17 * k, Array.from({ length: 6 }, (_, i) => [(i + 0.5) * nl / 6 - 1.4, 5, 2.8, 8 * k, 'arch']));
      box(g, nl, 30 * k, 17, nx, -2, 0, [sm, sm, sm, sm, nave, nave]); prism(g, 17.8, 5.5 * k, nl, nx, 30 * k - 2, 0, lead); box(g, nl, 17 * k, 40, nx, -2, 0, [sm, sm, lead, sm, ais, ais]);
      // transept, crossing dome, the domes of the arms
      yield;
      const tx = nx - nl / 2 - 11, tr = striped(22, 32 * k, [[6.5, 6, 9, 20 * k, 'arch']]), trs = striped(50, 32 * k); box(g, 22, 32 * k, 50, tx, -2, 0, [trs, trs, sm, sm, tr, tr]);
      dome(9.5, tx, 32 * k - 2, 0, 17 * k, 8, true); for (const sz of [-1, 1]) dome(5.6, tx, 32 * k - 2, sz * 17.5, 4 * k, 8);
      { const dBase = 32 * k - 2, dTop = dBase + 17 * k, [dxw, dzw] = world(M, tx, 0);
        capsule(M, tx, 0, tx, 0, dBase, dTop, 9.5); spheres.push([dxw, (M.base + dTop) / S, dzw, 9.3 / S]); capsule(M, tx, 0, tx, 0, dTop + 9.0, H, 1.7); }
      // choir, its dome, the apse and its chapels
      yield;
      const cl = L * 0.2, cx = tx - 11 - cl / 2, ch = striped(cl, 28 * k, [[cl / 2 - 6, 17 * k, 3, 7 * k, 'arch'], [cl / 2 + 3, 17 * k, 3, 7 * k, 'arch']]); box(g, cl, 28 * k, 18, cx, -2, 0, [sm, sm, sm, sm, ch, ch]); box(g, cl, 15 * k, 40, cx, -2, 0, [sm, sm, lead, sm, striped(cl, 15 * k), striped(cl, 15 * k)]); dome(6.2, cx, 28 * k - 2, 0, 5 * k, 8);
      const ax0 = cx - cl / 2, apm = striped(63, 26 * k); mk(g, new THREE.CylinderGeometry(9, 9, 26 * k, 16, 1, false, Math.PI, Math.PI), apm, ax0, 13 * k - 2, 0); mk(g, new THREE.SphereGeometry(9, 16, 8, Math.PI * 1.5, Math.PI, 0, 1.5708), domeM, ax0, 26 * k - 2, 0);
      mk(g, new THREE.CylinderGeometry(20, 20, 13 * k, 20, 1, false, Math.PI, Math.PI), [striped(63, 13 * k), lead, sm], ax0, 6.5 * k - 2, 0);
      for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) dome(4.2, ax0 - Math.cos(a) * 17, 13 * k - 2, Math.sin(a) * 17, 2 * k, 8);
      yield* place(g, M);
    } else if (M.type === 'escalier') {
      // the great staircase of Saint-Charles: treads laid across the outline, each strip at the height the terrain has there
      const ring = M.ring.map(([x, z]) => [x / S, z / S]), ux = M.ax[0], uz = M.ax[1], vx = -uz, vz = ux, tread = 0.62 / S, strip = 3.2 / S, cx = M.x / S, cz = M.z / S, half = M.len / 2 / S, wide = M.wid / 2 / S, M4 = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.atan2(-uz, ux)), p = new V3(), sc = new V3();
      for (let t = -half; t < half; t += tread) for (let w = -wide; w < wide; w += strip) {
        const x = cx + ux * (t + tread / 2) + vx * (w + strip / 2), z = cz + uz * (t + tread / 2) + vz * (w + strip / 2); if (!inPoly(ring, x, z)) continue;
        const up = groundAt(x - ux * tread / 2, z - uz * tread / 2), dn = groundAt(x + ux * tread / 2, z + uz * tread / 2), rise = up - dn; if (rise < 0.12 * tread || rise > 1.4 * tread) continue;           // landings and walls stay as the ground has them
        M4.push(m4.compose(p.set(x, up - 0.3 / S, z), q, sc.set(tread * 1.02, 0.66 / S, strip * 1.01)).clone());
      }
      if (M4.length) { const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xddd6c6, 0.9), M4.length); M4.forEach((m, i) => steps.setMatrixAt(i, m)); steps.castShadow = steps.receiveShadow = true; steps.computeBoundingSphere(); G.add(steps); }
      yield; continue;
    }
  }
}

/* ------------------------------------------------------------------ the CMA CGM tower, seen from the level
   Arenc lies north of the first district of Marseille global, outside what can be flown: the far relief (one height every 20 m) gave the
   tower as a rough spike. Here it stands as itself, 147 m, where the relief has it, and the spike is levelled under it.
   After three photographs by Matthieu Colin: two glass bodies side by side, one a little lower, a dark seam between them, their long sides
   spreading at the foot like a skirt, thin uprights that follow the curve; grey-blue glass by day, floors lit a cold white at night. */
const FAR_TOWERS = { global: [{ x: -1100, z: -1878, h: 147, yaw: 0.3 }] };
function farTower(D, G, S) {
  ilesSink(D);                                                                                                            // the islands' sea (42-iles.js)
  const list = FAR_TOWERS[D.head.id], C = D.head.ctx; if (!list || !C) return;
  for (const T of list) {
    const m = C.n, col = Math.floor((T.x + C.half) / C.cs), row = Math.floor((T.z + C.half) / C.cs), ring = []; if (col < 4 || row < 4 || col > m - 5 || row > m - 5) continue;
    for (let r = -4; r <= 4; r++) for (let c = -4; c <= 4; c++) if (Math.max(Math.abs(r), Math.abs(c)) === 4) ring.push(D.ctx[(row + r) * m + col + c]);
    ring.sort((a, b) => a - b); const base = ring[ring.length >> 1];                                                          // the ground round the tower: the middle height of the cells 80 m away
    for (let r = -3; r <= 3; r++) for (let c = -3; c <= 3; c++) { const i = (row + r) * m + col + c; if (D.ctx[i] > base + 250) D.ctx[i] = base; }          // whatever stands more than 25 m over it there is the spike
    const y0 = (C.zmin - D.head.alt0 + base / 10) / S, g = towerModel(T.h);
    g.scale.setScalar(1 / S); g.position.set(T.x / S, y0, T.z / S); g.rotation.y = T.yaw; G.add(g); farTower.g = g; if (farTower.real) g.visible = false;      // the district of Arenc is on show: the real tower stands there
  }
}
/* the two glass bodies of the tower, in metres, standing on y = 0, their long sides along Z */
function towerModel(h, low) {
  const T = { h, low }, g = new THREE.Group(), fl = 37, ppm = 3;
    const skin = (wM) => { const c = newCanvas(Math.round(wM * ppm), Math.round(T.h * ppm)), x = c.getContext('2d'), W = c.width, H = c.height, e = newCanvas(W, H), y = e.getContext('2d'); x.fillStyle = '#5b7482'; x.fillRect(0, 0, W, H); y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
      const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(150,190,215,0.5)'); gr.addColorStop(0.5, 'rgba(110,140,160,0.12)'); gr.addColorStop(1, 'rgba(40,52,62,0.35)'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
      for (let f = 0; f < fl; f++) { const fy = f * H / fl; x.fillStyle = 'rgba(22,30,38,0.55)'; x.fillRect(0, fy, W, Math.max(1, H / fl * 0.22)); for (let u = 0; u < W;) { const span = (6 + Math.random() * 22) * ppm, lit = Math.random() < 0.62; if (lit) { y.fillStyle = `rgba(214,232,255,${0.35 + Math.random() * 0.6})`; y.fillRect(u, fy + H / fl * 0.3, span - ppm, H / fl * 0.6); } u += span; } }
      x.fillStyle = 'rgba(20,28,36,0.5)'; for (let u = 0; u < wM; u += 1.5) x.fillRect(u * ppm, 0, 1, H);
      const mat = new THREE.MeshStandardMaterial({ map: toTex(c, true, false), roughness: 0.2, metalness: 0.6, envMapIntensity: 1.2, emissive: 0xffffff, emissiveMap: toTex(e, true, false), emissiveIntensity: 0 }); amb.night.push({ mat, key: 'emissiveIntensity', day: 0, night: 1.1 }); return mat; };
    // a body: a rounded box whose long sides spread towards the foot
    const body = (hw, hd, h, cx) => { const N = 28, M = 20, pos = [], uv = [], idx = [], per = 4 * (hw + hd);
      for (let j = 0; j <= M; j++) { const v = j / M, yy = v * h, flare = 1 + 0.75 * Math.exp(-yy / 24);
        for (let i = 0; i <= N; i++) { const a = i / N * 6.2832, ca = Math.cos(a), sa = Math.sin(a), px = Math.sign(ca) * Math.pow(Math.abs(ca), 0.35) * hw, pz = Math.sign(sa) * Math.pow(Math.abs(sa), 0.35) * hd * flare; pos.push(cx + px, yy, pz); uv.push(i / N, v); } }
      for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      g.add(new THREE.Mesh(geo, skin(per))); const cap = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.9, 1.2, hd * 1.9), new THREE.MeshStandardMaterial({ color: 0x2b333a, roughness: 0.7 })); cap.position.set(cx, h, 0); g.add(cap); };
    body(9.5, 15, T.h, -8.5); body(8, 14, T.h * (T.low || 0.9), 9.5);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(3.2, T.h * 0.93, 22), new THREE.MeshStandardMaterial({ color: 0x1b2127, roughness: 0.6, metalness: 0.3 })); seam.position.set(0.6, T.h * 0.465, 0); g.add(seam);
  return g;
}
