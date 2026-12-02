/* ------------------------------------------------------------------ world level: Le Carton inside Marseille
   The scanned office is set in the 1:1 city on the 2nd floor of its building (BD TOPO), the barred corridor window
   on the courtyard side as the way out. The scan is cropped to the office (what the phone saw through the
   glass would hang in the street), the window opening is emptied of its bars, and the city leaves out every wall
   piece that would stand inside the office or across the opening. Constants are in the scan file's own frame
   (metres, Y up) and in the city frame at 1:1 (game axes: x east, z south, origin at 18 rue d'Italie). */
const MONDE = {
  file: 'le-carton.spz', name: 'Le Carton → Marseille',
  win: [0.19, 0.70, 1.25], n: [0, 0, 1], wall: 0.4,                     // the window (bars, glass) and its outward normal, square to the scanned walls; outer face 40 cm further
  hole: { x0: -0.45, x1: 0.65, y0: 0.10, y1: 1.88, z0: 1.02 },          // the opening, measured on the scan: 1.1 m wide, sill 1 m above the floor
  outline: [[-2.9, 1.45], [8.75, 1.45], [8.75, -10.4], [2.55, -10.4], [2.55, -4.25], [-2.9, -4.25]],   // the office in plan: corridor and kitchen, open space
  parts: [[-2.55, 1.1, 8.4, -3.9], [2.9, -3.8, 8.4, -10.05]],          // the same as two convex blocks, a little inside the walls: city walls in there are left out
  skin: [0.651, 0.592, 0.526],                                         // colour of the scanned walls, for the opaque shell behind them
  yRange: [-1.6, 2.7],
  bldg: 1008, storey: 2,                                               // the office is on the 2nd floor (deuxième étage) of its building
  facade: { a: [-15.82, -6.96], b: [-7.22, 8.34], t: 0.5 },             // courtyard side of building 1008 (the window opens on the court); office centred along it
  street: { a: [6.68, 10.74], b: [-5.72, -11.26] },                     // rue d'Italie front of the same building: storey heights, and the course
};
function mondeYaw() {                                                    // turn the scan so the window faces out of the facade
  const [ax, az] = MONDE.facade.a, [bx, bz] = MONDE.facade.b, L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
  return Math.atan2(-dz, dx) - Math.atan2(MONDE.n[0], MONDE.n[2]);      // outward normal of a→b is (-dz, dx): the street side
}
function offsetPoly(P, g) {                                              // outline moved outwards by g (inwards if negative), mitred corners
  let A = 0; for (let i = 0; i < P.length; i++) { const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % P.length]; A += x0 * z1 - x1 * z0; }
  const sg = A > 0 ? 1 : -1, N = P.map((p, i) => { const q = P[(i + 1) % P.length], ex = q[0] - p[0], ez = q[1] - p[1], L = Math.hypot(ex, ez) || 1; return [sg * ez / L, -sg * ex / L]; });
  return P.map((p, i) => { const a = N[(i + P.length - 1) % P.length], b = N[i], d = 1 + a[0] * b[0] + a[1] * b[1]; return [p[0] + g * (a[0] + b[0]) / d, p[1] + g * (a[1] + b[1]) / d]; });
}
function mondeOfficePoly(grow) {                                         // the office outline in world x, z, grown (or shrunk) by `grow` metres
  const m = scan.mesh; m.updateMatrixWorld(true);
  return offsetPoly(MONDE.outline, grow).map(([x, z]) => { const v = new V3(x, 0, z).applyMatrix4(m.matrixWorld); return [v.x, v.z]; });
}
function inPoly(P, x, z) {
  let inside = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside; }
  return inside;
}
/* SPZ (v2/v3) filtered row by row: positions are decoded only to test them, every stored byte is copied as it is. */
async function spzCrop(gz, keep) {
  const raw = new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), dv = new DataView(raw.buffer);
  if (dv.getUint32(0, true) !== 0x5053474e) throw new Error('fichier SPZ illisible');
  const ver = dv.getUint32(4, true), n = dv.getUint32(8, true), sh = raw[12], frac = raw[13]; if (ver < 2) throw new Error('SPZ trop ancien');
  const rb = ver >= 3 ? 4 : 3, shd = [0, 3, 8, 15][sh] * 3, widths = [9, 1, 3, 3, rb, shd], starts = []; let o = 16;
  for (const w of widths) { starts.push(o); o += w * n; }
  const k = 1 / (1 << frac), i24 = (p) => { const v = raw[p] | (raw[p + 1] << 8) | (raw[p + 2] << 16); return (v & 0x800000 ? v - 0x1000000 : v) * k; };
  const idx = new Uint32Array(n); let m = 0;
  for (let i = 0; i < n; i++) { const p = 16 + i * 9; if (keep(i24(p), i24(p + 3), i24(p + 6))) idx[m++] = i; }
  const out = new Uint8Array(16 + m * widths.reduce((a, b) => a + b, 0)); out.set(raw.subarray(0, 16)); new DataView(out.buffer).setUint32(8, m, true);
  let q = 16; widths.forEach((w, b) => { if (!w) return; const s0 = starts[b]; for (let j = 0; j < m; j++) { const s = s0 + idx[j] * w; out.set(raw.subarray(s, s + w), q); q += w; } });
  const z = new Uint8Array(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  return { bytes: z, kept: m, total: n };
}
function mondeKeep() {
  const P = offsetPoly(MONDE.outline, 0.12), h = MONDE.hole, [y0, y1] = MONDE.yRange;
  return (x, y, z) => y > y0 && y < y1 && inPoly(P, x, z) && !(x > h.x0 && x < h.x1 && y > h.y0 && y < h.y1 && z > h.z0);
}
function packGround(D, S, x, z) {                                        // the terrain of the pack, before any city is built at that scale
  const Hd = D.head, n = Hd.n, cg = Hd.cs / S, hg = Hd.half / S, z0 = Hd.zmin - Hd.alt0, g = (i) => (z0 + D.dtm[i] / 100) / S;
  const fc = clamp((x + hg) / cg - 0.5, 0, n - 1.001), fr = clamp((z + hg) / cg - 0.5, 0, n - 1.001), c = fc | 0, r = fr | 0, a = fc - c, b = fr - r, i = r * n + c;
  return (g(i) * (1 - a) + g(i + 1) * a) * (1 - b) + (g(i + n) * (1 - a) + g(i + n + 1) * a) * b;
}

async function enterMonde() {
  districtsLeave(); const D = await loadCityData('marseille');
  scanStatus('Téléchargement du Carton…');
  const r = await fetch('levels/' + MONDE.file); if (!r.ok) throw new Error(`levels/${MONDE.file} : ${r.status}`);
  scanStatus('Découpe du bureau…');
  const cut = await spzCrop(new Uint8Array(await r.arrayBuffer()), mondeKeep());
  city.data = D;
  await loadScanFile(new File([cut.bytes], 'le-carton-monde.spz'), false, true);
  if (!world.monde) throw new Error(document.getElementById('scan-status').textContent || 'chargement interrompu');
  scanStatus('');
}

/* Called at the end of rebuildScan: the office is in place in the world, the city is put around it. */
function attachMonde() {
  const D = city.data, M = MONDE, mesh = scan.mesh; if (!D || !mesh) return; mesh.updateMatrixWorld(true);
  const W = (x, y, z) => new V3(x, y, z).applyMatrix4(mesh.matrixWorld);
  const [ax, az] = M.facade.a, [bx, bz] = M.facade.b, L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
  const yaw = mondeYaw(), ex = Math.cos(yaw), ez = -Math.sin(yaw), ox = M.outline.reduce((s, p) => Math.min(s, p[0]), 1e9), oX = M.outline.reduce((s, p) => Math.max(s, p[0]), -1e9);
  const along = M.win[0] - (ox + oX) / 2;                                // window offset from the office centre, along the wall
  const Flx = ax + (bx - ax) * M.facade.t + ex * along, Flz = az + (bz - az) * M.facade.t + ez * along;
  const wn = M.n, w = M.win, Fw = W(w[0] + wn[0] * M.wall, w[1], w[2] + wn[2] * M.wall);
  // floor height: the storeys the city paints on the street front (ground floor band, then equal upper floors), counted up to the office's
  const [sax, saz] = M.street.a, [sbx, sbz] = M.street.b, Bh = D.head.buildings[M.bldg], gm = Math.max(packGround(D, 1, sax, saz), packGround(D, 1, sbx, sbz)), Hm = Bh[0] - gm;
  const gf = Math.min(4.0, Hm * 0.45), est = Math.max(1, Math.round((Hm - gf - 0.45) / 3.25)), nf = Bh[2] && Math.abs(Bh[2] - 1 - est) <= 1 ? Math.max(1, Bh[2] - 1) : est;
  const floorL = gm + gf + (Hm - gf - 0.45) / nf * (M.storey - 1) + 0.12;   // floor slab a hand above the painted storey line
  const off = new V3(Fw.x - Flx, -floorL, Fw.z - Flz), lift = floorL - packGround(D, 1, Flx, Flz);
  city.mondeLift = lift;
  if (city.key !== 'monde') {
    const loc = (P) => P.map(([x, z]) => [x - off.x, z - off.z]), withC = (c) => ({ ...c, cx: c.poly.reduce((s, p) => s + p[0], 0) / c.poly.length, cz: c.poly.reduce((s, p) => s + p[1], 0) / c.poly.length });
    const h = M.hole, hole = loc([[h.x0 - 0.04, h.z0], [h.x1 + 0.04, h.z0], [h.x1 + 0.04, h.z0 + 1.6], [h.x0 - 0.04, h.z0 + 1.6]].map(([x, z]) => { const v = W(x, 0, z); return [v.x, v.z]; }));
    const yl = (y) => W(0, y, 0).y - off.y;
    const block = ([xa, za, xb, zb]) => loc([[xa, za], [xb, za], [xb, zb], [xa, zb]].map(([x, z]) => { const v = W(x, 0, z); return [v.x, v.z]; }));
    const cuts = [...M.parts.map((b) => withC({ poly: block(b), y0: -0.4 - off.y, y1: scan.H + 0.25 - off.y })), withC({ poly: hole, y0: yl(h.y0) - 0.04, y1: yl(h.y1) + 0.04 })];
    city.mondeHole = { ...cuts[cuts.length - 1] };
    buildCity(D, { S: 1, cuts, key: 'monde' });
    const C = city.col, P = loc(mondeOfficePoly(0.1)); C.ceil = new Float32Array(C.n * C.n).fill(NaN); C.flr = new Float32Array(C.n * C.n).fill(NaN);
    for (let r = 0; r < C.n; r++) for (let c = 0; c < C.n; c++) {                 // roofs above the office are walked on, never felt from below
      const i = r * C.n + c, x = -C.hg + (c + 0.5) * C.cg, z = -C.hg + (r + 0.5) * C.cg;
      if (inPoly(P, x, z)) { if (C.ids[i]) C.ceil[i] = C.roof[i]; C.ids[i] = 0; C.flr[i] = -off.y - 0.02; }   // and the office floor holds the craft up
    }
  }
  const C = city.col;
  mondeSkin(off);
  city.off.copy(off); city.group.position.copy(off); city.group.visible = true;
  world.city = true; world.monde = true; world.groundAt = cityGround; world.surfAt = citySurf; world.name = M.name;
  const lim = C.hg - 1.5, top = 70, x0 = off.x - lim, x1 = off.x + lim, z0 = off.z - lim, z1 = off.z + lim;
  world.bounds.min.set(x0, C.gmin + off.y - 0.5, z0); world.bounds.max.set(x1, top, z1);
  addCollider(x0 - 4, -60, z0 - 4, x1 + 4, top + 50, z0, true); addCollider(x0 - 4, -60, z1, x1 + 4, top + 50, z1 + 4, true);
  addCollider(x0 - 4, -60, z0, x0, top + 50, z1, true); addCollider(x1, -60, z0, x1 + 4, top + 50, z1, true); addCollider(x0 - 4, top, z0 - 4, x1 + 4, top + 4, z1 + 4, true);
  // light: the city's sun and sky; the office keeps its photographed light
  camera.far = 12000; camera.updateProjectionMatrix();
  setShadowBox({ left: -15, right: 15, top: 15, bottom: -15, near: 20, far: 130, bias: -0.0005, normalBias: 0.035 });

  // the course: a lap of the office, out of the window, along the street, over the roofs and back in
  const nW = new V3(wn[0], 0, wn[2]).transformDirection(mesh.matrixWorld).setY(0).normalize();
  const winC = W((M.hole.x0 + M.hole.x1) / 2, (M.hole.y0 + M.hole.y1) / 2, w[2]), yawOut = Math.atan2(nW.x, nW.z);
  const free = (p, r) => { for (let k = 0; k < 14; k++) { const a = k * 0.9, e = (k % 3 - 1) * 0.6; if (pointBlocked(p.x + Math.cos(a) * Math.cos(e) * r, p.y + Math.sin(e) * r, p.z + Math.sin(a) * Math.cos(e) * r)) return false; } return !pointBlocked(p.x, p.y, p.z); };
  const lifted = (p, r) => { for (let k = 0; k < 24 && !free(p, r); k++) p.y += 0.5; return p; };
  // the course outside: into the court, up and over the roof, down to rue d'Italie, along it, back over the roof and in again
  const SL = Math.hypot(sbx - sax, sbz - saz), sd = new V3((sbx - sax) / SL, 0, (sbz - saz) / SL), sn = new V3(-sd.z, 0, sd.x);   // street direction, normal towards the road
  const SA = new V3(sax + off.x, 0, saz + off.z), u = Fw.clone().sub(SA).dot(sd), SF = SA.clone().addScaledVector(sd, u);   // point of the front facing the window
  const roofTop = Bh[0] + off.y, pt = (p, h, ground) => { p.y = (ground ? cityGround(p.x, p.z) : 0) + h; return lifted(p, 1.2); };
  const OUT = [
    pt(Fw.clone().addScaledVector(nW, 2.6), 1.8),
    pt(Fw.clone().addScaledVector(nW, 2.6).addScaledVector(sd, 4), roofTop + 3),
    pt(SF.clone().addScaledVector(sn, 4).addScaledVector(sd, -6), 4, true),
    pt(SF.clone().addScaledVector(sn, 4).addScaledVector(sd, 14), 3, true),
    pt(SF.clone().addScaledVector(sn, -4).addScaledVector(sd, 10), roofTop + 4),
  ];
  const indoor = (world.courses.air || []).map((g) => ({ ...g, ceil: scan.H, out: false }));
  const list = [...indoor.slice(0, 2), { pos: winC.clone().addScaledVector(nW, -0.3).toArray(), yaw: yawOut, r: 0.4, ceil: scan.H, out: false }];
  let prev = winC; for (const p of OUT) { list.push({ pos: p.toArray(), yaw: Math.atan2(p.x - prev.x, p.z - prev.z), r: 1.2, out: true }); prev = p; }
  list.push({ pos: winC.clone().addScaledVector(nW, 2.2).toArray(), yaw: yawOut + Math.PI, r: 0.45, out: true });
  if (indoor[2]) list.push(indoor[2]); else if (indoor[0]) list.push(indoor[0]);
  world.courses.air = list; setGates(isCar() ? world.courses.ground : world.courses.air);
  if (list[0]) world.spawn.yaw = Math.atan2(-(list[0].pos[0] - world.spawn.pos.x), -(list[0].pos[2] - world.spawn.pos.z));
  city.mondeView = { win: winC, n: nW };
  amb.envAt = SF.clone().addScaledVector(sn, 4).setY(cityGround(SF.x + sn.x * 4, SF.z + sn.z * 4) + 2.5); amb.id = rollAmbiance(); amb.played = false; applyAmbiance(); citySun(Fw.x, 2, Fw.z);
}

/* An opaque shell just behind the scanned walls and ceiling: a phone scan is a haze, and with a street behind it the walls
   would show the houses across the road. Plain plaster in the colour of the scan, unlit like the scan, open at the window. */
function mondeSkin(off) {
  mondeSkinClear();
  const P = mondeOfficePoly(0.1), H = scan.ceilY + 0.12, h = city.mondeHole, hole = { ...h, poly: h.poly.map(([x, z]) => [x + off.x, z + off.z]), cx: h.cx + off.x, cz: h.cz + off.z, y0: h.y0 + off.y, y1: h.y1 + off.y };
  const pos = [], quad = (ax, az, bx, bz, y0, y1) => pos.push(ax, y0, az, bx, y1, bz, bx, y0, bz, ax, y0, az, ax, y1, az, bx, y1, bz);
  for (let i = 0; i < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], ex = bx - ax, ez = bz - az;
    for (const [ta, tb, ya, yb] of cutRects(ax, az, bx, bz, -0.1, H, [hole])) quad(ax + ex * ta, az + ez * ta, ax + ex * tb, az + ez * tb, ya, yb);
  }
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...MONDE.skin, THREE.SRGBColorSpace), side: THREE.DoubleSide, fog: false });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const walls = new THREE.Mesh(geo, mat), ceil = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z)))), mat);
  ceil.rotation.x = -Math.PI / 2; ceil.position.y = H;
  const flr = ceil.clone(); flr.position.y = -0.06;
  city.mondeSkin = new THREE.Group(); city.mondeSkin.add(walls, ceil, flr); city.mondeSkin.traverse((o) => { o.userData.noAO = true; }); scene.add(city.mondeSkin);
}
function mondeSkinClear() { if (city.mondeSkin) { scene.remove(city.mondeSkin); disposeTree(city.mondeSkin); city.mondeSkin = null; } }
