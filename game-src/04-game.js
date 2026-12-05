/* ------------------------------------------------------------------ scanned levels (experimental)
   A Gaussian-splat file is loaded with Spark, then the level is derived from it:
   floor height, a voxel collision grid, the dog's floor map, a start point and the gates. */
const scan = {
  SPARK: null, spark: null, mesh: null, name: '', pts: null, cols: null, n: 0, stride: 1,
  orient: 1, scale: 1, floorAdj: 0, floorMode: 0, tint: '#8a8275', plane: null,
};
const ORIENTS = [[0, 0, 0], [Math.PI, 0, 0], [-Math.PI / 2, 0, 0], [Math.PI / 2, 0, 0]];
const FLOOR_MODES = ['ombres', 'parquet', 'moquette', 'beton', 'scan seul'];
const scanStatus = (t) => { $('scan-status').textContent = t; };

async function loadScanFile(file, remember = true, monde = false) {
  try {
    scanStatus('Chargement du moteur de rendu…');
    if (!scan.SPARK) {
      scan.SPARK = await import(SPARK_URL);
      scan.spark = new scan.SPARK.SparkRenderer({ renderer }); scene.add(scan.spark);
    }
    scanStatus(`Lecture de ${file.name}…`);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mesh = new scan.SPARK.SplatMesh({ fileBytes: bytes, fileName: file.name });
    await mesh.initialized;
    scanStatus('Calcul des collisions…');
    await new Promise((r) => setTimeout(r, 30));
    let total = 0; mesh.forEachSplat(() => { total++; });
    if (!total) throw new Error('aucun point lisible dans ce fichier');
    const stride = Math.max(1, Math.ceil(total / 1.5e6)), cap = Math.ceil(total / stride);
    const pts = new Float32Array(cap * 3), cols = new Uint8Array(cap * 3), ext = new Float32Array(cap * 6), alp = new Uint8Array(cap); let n = 0;
    mesh.forEachSplat((i, c, sc, q, opacity, color) => {
      // skip the far background shell some capture apps add (huge splats hundreds of metres away) and the big hazy blobs
      if (i % stride || opacity < 0.2 || n >= cap || Math.max(sc.x, sc.y, sc.z) > 0.6) return;
      pts[n * 3] = c.x; pts[n * 3 + 1] = c.y; pts[n * 3 + 2] = c.z; alp[n] = clamp(opacity, 0, 1) * 255;
      cols[n * 3] = clamp(color.r, 0, 1) * 255; cols[n * 3 + 1] = clamp(color.g, 0, 1) * 255; cols[n * 3 + 2] = clamp(color.b, 0, 1) * 255;
      // the two widest axes of the splat, as vectors: a wall is often a few wide flat splats, not a cloud of centres
      const x = q.x, y = q.y, z = q.z, w = q.w, col = [[1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]];
      const sg = [sc.x, sc.y, sc.z], lo = sg[0] <= sg[1] && sg[0] <= sg[2] ? 0 : sg[1] <= sg[2] ? 1 : 2, a1 = (lo + 1) % 3, a2 = (lo + 2) % 3, o = n * 6;
      for (let k = 0; k < 3; k++) { ext[o + k] = col[a1][k] * sg[a1]; ext[o + 3 + k] = col[a2][k] * sg[a2]; }
      n++;
    });
    if (n < 500) throw new Error('trop peu de points opaques pour calculer des collisions');
    if (scan.mesh) { scene.remove(scan.mesh); scan.mesh.dispose?.(); }
    clearPieces();
    Object.assign(scan, { mesh, name: file.name, pts, cols, ext, alp, n, stride, scale: 1, floorAdj: 0, floorAuto: true, monde, forceYaw: monde ? mondeYaw() : null });
    scan.orient = /\.spz$/i.test(file.name) ? 0 : bestOrientation();        // SPZ files are Y-up by specification
    scene.add(mesh);
    rebuildScan();
    scanStatus(`${file.name} : ${total.toLocaleString('fr-FR')} points, ${world.gateList.length} portes placées.`);
    if (monde) { syncLevelUi(); resetRun(); openMenu('menu'); return; }
    $('kicker').textContent = `Prototype · scan « ${file.name} »`; if (remember) recentsAdd(file); else syncLevelUi();
    $('lede').textContent = world.gateList.length ? `${world.gateList.length} portes ont été placées dans l'espace libre du scan. Le chien dort quelque part au sol.` : "Pas assez d'espace libre repéré pour placer des portes : vol libre, avec le chien.";
    resetRun(); openMenu('menu');
  } catch (err) {
    console.error(err);
    scanStatus(`Le scan n'a pas pu être chargé (${err && err.message ? err.message : err}). Le bureau test reste disponible.`);
  }
}
const _rot = new THREE.Matrix4(), _eu = new THREE.Euler();
function orientRow(i, row) { _rot.makeRotationFromEuler(_eu.set(...ORIENTS[i])); const e = _rot.elements; return [e[row], e[row + 4], e[row + 8]]; }
function percentile(sorted, p) { return sorted[clamp(Math.round(p * (sorted.length - 1)), 0, sorted.length - 1)]; }
/* Up is the orientation where the lowest part of the scan holds the densest horizontal layer: the floor. */
function bestOrientation() {
  const { pts, n } = scan, step = Math.max(1, Math.floor(n / 30000)); let best = 1, bs = -1;
  for (let o = 0; o < ORIENTS.length; o++) {
    const [a, b, c] = orientRow(o, 1), ys = [];
    for (let i = 0; i < n; i += step) ys.push(a * pts[i * 3] + b * pts[i * 3 + 1] + c * pts[i * 3 + 2]);
    ys.sort((p, q) => p - q);
    const lo = percentile(ys, 0.01), hi = percentile(ys, 0.99), bins = new Uint32Array(40);
    for (const y of ys) { const k = Math.floor(((y - lo) / (hi - lo || 1)) * 40); if (k >= 0 && k < 40) bins[k]++; }
    let m = 0; for (let k = 0; k < 12; k++) m = Math.max(m, bins[k]);
    const s = m / ys.length; if (s > bs + 1e-6) { bs = s; best = o; }
  }
  return best;
}
function rebuildScan() {
  const { pts, cols, n, mesh } = scan, s = scan.scale;
  leaveCity(); clearWorld(); recClear(); world.group.visible = false; world.isScan = true; world.name = scan.name;
  // a scan is already a photograph: no tone mapping, neutral light for the drone and the dog only
  renderer.toneMapping = THREE.NoToneMapping; air.group.visible = false; camera.far = 900; camera.updateProjectionMatrix();
  scene.environment = studioEnv; scene.environmentIntensity = 0.55; lights.hemi.intensity = 1.1; lights.sun.intensity = 2.6; scene.background.set(0x0b0e12);
  lights.windows.forEach((p) => { p.intensity = 0; }); lights.bounce.forEach((p) => { p.intensity = 0; }); lightsOn();
  aimSun(48, 25); syncFx();
  let rx = orientRow(scan.orient, 0), rz = orientRow(scan.orient, 2); const ry = orientRow(scan.orient, 1), { ext, alp } = scan;
  const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  const place = () => { for (let i = 0; i < n; i++) { const x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2]; X[i] = s * (rx[0] * x + rx[1] * y + rx[2] * z); Y[i] = s * (ry[0] * x + ry[1] * y + ry[2] * z); Z[i] = s * (rz[0] * x + rz[1] * y + rz[2] * z); } };
  place();
  // turn the scan so its walls run along the axes: test every degree and keep the one where points pile up into the sharpest lines
  let yaw = 0, best = -1; const stp = Math.max(1, Math.floor(n / 30000)), hu = new Float32Array(512), hv = new Float32Array(512);
  for (let deg = 0; deg < 90 && scan.forceYaw == null; deg++) {
    const c = Math.cos(deg * DEG), sn = Math.sin(deg * DEG); hu.fill(0); hv.fill(0);
    for (let i = 0; i < n; i += stp) { const u = Math.floor((X[i] * c + Z[i] * sn) / 0.06) + 256, v = Math.floor((-X[i] * sn + Z[i] * c) / 0.06) + 256; if (u >= 0 && u < 512) hu[u]++; if (v >= 0 && v < 512) hv[v]++; }
    let sc = 0; for (let k = 0; k < 512; k++) sc += hu[k] * hu[k] + hv[k] * hv[k];
    if (sc > best) { best = sc; yaw = deg; }
  }
  if (yaw > 45) yaw -= 90; yaw *= DEG; if (scan.forceYaw != null) yaw = scan.forceYaw; scan.yaw = yaw;   // the world level turns the office to face its street
  { const c = Math.cos(yaw), sn = Math.sin(yaw), nxr = rx.map((v, k) => c * v + sn * rz[k]), nzr = rx.map((v, k) => -sn * v + c * rz[k]); rx = nxr; rz = nzr; }
  place();
  const step = Math.max(1, Math.floor(n / 40000)), sx = [], sy = [], sz = [];
  for (let i = 0; i < n; i += step) { sx.push(X[i]); sy.push(Y[i]); sz.push(Z[i]); }
  for (const a of [sx, sy, sz]) a.sort((p, q) => p - q);
  const x0 = percentile(sx, 0.01), x1 = percentile(sx, 0.99), z0 = percentile(sz, 0.01), z1 = percentile(sz, 0.99);
  const ylo = percentile(sy, 0.003), yhi = percentile(sy, 0.995);
  // floor: the lowest strong horizontal layer. Not the densest one: a table or a worktop often holds more points than the floor.
  const nb = Math.max(8, Math.ceil((yhi - ylo) / 0.04)), bins = new Float32Array(nb), raw = new Uint32Array(nb);
  for (const y of sy) { const k = Math.floor((y - ylo) / 0.04); if (k >= 0 && k < nb) raw[k]++; }
  let top = 0; for (let k = 0; k < nb; k++) { bins[k] = 0.25 * (raw[k - 1] || 0) + 0.5 * raw[k] + 0.25 * (raw[k + 1] || 0); top = Math.max(top, bins[k]); }
  let fk = 0; for (let k = 1; k < nb - 1; k++) if (bins[k] >= 0.22 * top && bins[k] >= bins[k - 1] && bins[k] >= bins[k + 1]) { fk = k; break; }
  const floorY = ylo + (fk + 0.5) * 0.04 + scan.floorAdj;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  mesh.quaternion.setFromEuler(_eu.set(...ORIENTS[scan.orient])).premultiply(_q.setFromAxisAngle(_up.set(0, 1, 0), yaw)); mesh.scale.setScalar(s);
  mesh.position.set(-cx, -floorY, -cz);
  const hx = Math.min(20, (x1 - x0) / 2 + 0.2), hz = Math.min(20, (z1 - z0) / 2 + 0.2), H = clamp(yhi - floorY + 0.3, 2.2, 4.5);
  world.bounds.min.set(-hx, 0, -hz); world.bounds.max.set(hx, H, hz);

  // voxel occupancy: each splat is spread over the surface it covers, weighted by its opacity
  let cs = 0.08; const vol = (2 * hx) * H * (2 * hz); if (vol / (cs * cs * cs) > 14e6) cs = Math.cbrt(vol / 14e6);
  const nx = Math.ceil(2 * hx / cs), ny = Math.ceil(H / cs), nz = Math.ceil(2 * hz / cs), N = nx * ny * nz, cs2 = cs * cs;
  const cov = new Float32Array(N), floorCov = new Float32Array(nx * nz); let fr = 0, fg = 0, fb = 0, fc = 0;
  const put = (x, y, z, w) => {
    const a = Math.floor((x + hx) / cs), c = Math.floor((z + hz) / cs); if (a < 0 || c < 0 || a >= nx || c >= nz) return;
    if (Math.abs(y) < 0.25) floorCov[c * nx + a] += w;
    const b = Math.floor(y / cs); if (b >= 0 && b < ny) cov[(b * nz + c) * nx + a] += w;
  };
  for (let i = 0; i < n; i++) {
    const x = X[i] - cx, y = Y[i] - floorY, z = Z[i] - cz, al = alp[i] / 255, o = i * 6;
    if (Math.abs(y) < 0.15) { fr += cols[i * 3]; fg += cols[i * 3 + 1]; fb += cols[i * 3 + 2]; fc++; }
    const tv = (k) => [s * (rx[0] * ext[k] + rx[1] * ext[k + 1] + rx[2] * ext[k + 2]), s * (ry[0] * ext[k] + ry[1] * ext[k + 1] + ry[2] * ext[k + 2]), s * (rz[0] * ext[k] + rz[1] * ext[k + 1] + rz[2] * ext[k + 2])];
    const A = tv(o), B = tv(o + 3), l1 = Math.hypot(A[0], A[1], A[2]), l2 = Math.hypot(B[0], B[1], B[2]), big = Math.max(l1, l2);
    if (big < 0.03) { put(x, y, z, al * Math.min(1, Math.PI * 2.25 * l1 * l2 / cs2)); continue; }
    const n1 = Math.min(8, Math.ceil(1.5 * l1 / (cs * 0.5))), n2 = Math.min(8, Math.ceil(1.5 * l2 / (cs * 0.5)));
    const w = al * Math.min(1, (n1 ? 1.5 * l1 / n1 : Math.min(cs, 3 * l1)) * (n2 ? 1.5 * l2 / n2 : Math.min(cs, 3 * l2)) / cs2);
    for (let i1 = -n1; i1 <= n1; i1++) for (let i2 = -n2; i2 <= n2; i2++) {
      const f1 = n1 ? i1 / n1 : 0, f2 = n2 ? i2 / n2 : 0; if (f1 * f1 + f2 * f2 > 1.05) continue;
      put(x + (A[0] * f1 + B[0] * f2) * 1.5, y + (A[1] * f1 + B[1] * f2) * 1.5, z + (A[2] * f1 + B[2] * f2) * 1.5, w);
    }
  }
  // a phone scan often rebuilds the floor as a fuzzy slab some 30 cm thick: nothing below that height counts as an obstacle
  const solid = new Uint8Array(N), jMin = Math.ceil(0.32 / cs);
  for (let j = jMin; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const id = (j * nz + k) * nx + i; if (cov[id] < 0.35) continue;
    let nb2 = 0;                                   // drop isolated cells: floating specks are not walls
    for (let dj = -1; dj <= 1 && nb2 < 2; dj++) for (let dk = -1; dk <= 1 && nb2 < 2; dk++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj && !dk) continue;
      const a = i + di, b = j + dj, c = k + dk; if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
      if (cov[(b * nz + c) * nx + a] >= 0.2 && ++nb2 >= 2) break;
    }
    if (nb2 >= 2) solid[id] = 1;
  }
  world.vox = { cs, nx, ny, nz, ox: -hx, oy: 0, oz: -hz, solid, jMin };
  if (!scan.monde) {                               // a scan alone is a closed box; in the world level the city holds the craft
    addCollider(-hx - 2, -2, -hz - 2, hx + 2, 0, hz + 2, true); addCollider(-hx - 2, H, -hz - 2, hx + 2, H + 2, hz + 2, true);
    addCollider(-hx - 2, 0, hz, hx + 2, H, hz + 2, true); addCollider(-hx - 2, 0, -hz - 2, hx + 2, H, -hz, true);
    addCollider(-hx - 2, 0, -hz, -hx, H, hz, true); addCollider(hx, 0, -hz, hx + 2, H, hz, true);
  }
  scan.H = H; scan.ceilY = yhi - floorY; buildNav();
  if (fc) scan.tint = '#' + new THREE.Color().setRGB(fr / fc / 255, fg / fc / 255, fb / fc / 255, THREE.SRGBColorSpace).getHexString();

  // keep to what the scan really saw: floor cells with no floor evidence nearby are unknown ground, closed to the dog and to gates
  const nav = world.nav, NN = nav.nx * nav.nz, known = new Uint8Array(NN);
  for (let k = 0; k < nav.nz; k++) for (let i = 0; i < nav.nx; i++) {
    const a = Math.floor((navX(i) + hx) / cs), c = Math.floor((navZ(k) + hz) / cs); let f = 0;
    for (let dc = -1; dc <= 1; dc++) for (let da = -1; da <= 1; da++) { const aa = a + da, cc = c + dc; if (aa >= 0 && cc >= 0 && aa < nx && cc < nz) f += floorCov[cc * nx + aa]; }
    if (f >= 0.5) known[k * nav.nx + i] = 1;
  }
  for (let k = 0; k < nav.nz; k++) for (let i = 0; i < nav.nx; i++) {                  // close small holes: a patch the camera missed inside the room
    let near = 0; for (let dk = -2; dk <= 2 && !near; dk++) for (let di = -2; di <= 2; di++) { const a = i + di, c = k + dk; if (a >= 0 && c >= 0 && a < nav.nx && c < nav.nz && known[c * nav.nx + a]) { near = 1; break; } }
    if (!near) nav.blocked[k * nav.nx + i] = 1;
  }
  const clearAt = (x, y, z, r) => { for (let a = -r; a <= r; a += cs) for (let b = -r; b <= r; b += cs) for (let c = -r; c <= r; c += cs) if (a * a + b * b + c * c <= r * r && voxAt(x + a, y + b, z + c)) return false; return true; };
  // distance of every free cell to the nearest obstacle, by a breadth-first sweep from all blocked cells
  const dist = new Int16Array(NN).fill(-1), bq = [];
  for (let id = 0; id < NN; id++) if (nav.blocked[id]) { dist[id] = 0; bq.push(id); }
  for (let k = 0; k < nav.nz; k++) for (let i = 0; i < nav.nx; i++) if ((i === 0 || k === 0 || i === nav.nx - 1 || k === nav.nz - 1) && dist[k * nav.nx + i] < 0) { dist[k * nav.nx + i] = 1; bq.push(k * nav.nx + i); }
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let q = 0; q < bq.length; q++) { const id = bq[q], i = id % nav.nx, k = (id / nav.nx) | 0; for (const [di, dk] of N4) { const a = i + di, c = k + dk; if (a < 0 || c < 0 || a >= nav.nx || c >= nav.nz) continue; const nid = c * nav.nx + a; if (dist[nid] < 0) { dist[nid] = dist[id] + 1; bq.push(nid); } } }
  // start in the largest open area, at its roomiest spot with clear air above
  const comp = new Int32Array(NN).fill(-1), sizes = []; let bestComp = -1;
  for (let id = 0; id < NN; id++) {
    if (nav.blocked[id] || comp[id] >= 0) continue;
    const c = sizes.length, st = [id]; comp[id] = c; let sz = 0;
    while (st.length) { const cur = st.pop(), i = cur % nav.nx, k = (cur / nav.nx) | 0; sz++; for (const [di, dk] of N4) { const a = i + di, cc = k + dk; if (a < 0 || cc < 0 || a >= nav.nx || cc >= nav.nz) continue; const nid = cc * nav.nx + a; if (!nav.blocked[nid] && comp[nid] < 0) { comp[nid] = c; st.push(nid); } } }
    sizes.push(sz); if (bestComp < 0 || sz > sizes[bestComp]) bestComp = c;
  }
  const cand = []; for (let id = 0; id < NN; id++) if (comp[id] === bestComp) cand.push(id);
  cand.sort((p, q) => dist[q] - dist[p]);
  let sp = null;
  for (const id of cand.slice(0, 400)) { const x = navX(id % nav.nx), z = navZ((id / nav.nx) | 0); if (clearAt(x, 0.55, z, 0.3) && clearAt(x, 1.1, z, 0.3)) { sp = [id % nav.nx, (id / nav.nx) | 0]; break; } }
  if (!sp) sp = cand.length ? [cand[0] % nav.nx, (cand[0] / nav.nx) | 0] : nearestFree(navI(0), navK(0));
  world.spawn.pos.set(navX(sp[0]), 0, navZ(sp[1])); world.spawn.yaw = 0;
  // floor reachable from the start: keeps gates and the dog inside the scanned room
  const reach = new Uint8Array(NN), queue = [sp[1] * nav.nx + sp[0]]; reach[queue[0]] = 1;
  for (let q = 0; q < queue.length; q++) {
    const id = queue[q], i = id % nav.nx, k = (id / nav.nx) | 0;
    for (const [di, dk] of N4) {
      const a = i + di, c = k + dk; if (a < 0 || c < 0 || a >= nav.nx || c >= nav.nz) continue;
      const nid = c * nav.nx + a; if (reach[nid] || nav.blocked[nid]) continue; reach[nid] = 1; queue.push(nid);
    }
  }
  // how much of the reachable floor did the scan really capture? If little, lay a library floor tinted to the measured colour
  let seen = 0; for (const id of queue) { const a = Math.floor((navX(id % nav.nx) + hx) / cs), c = Math.floor((navZ((id / nav.nx) | 0) + hz) / cs); if (floorCov[c * nx + a] >= 0.25) seen++; }
  scan.floorCoverage = seen / Math.max(1, queue.length);
  if (scan.floorAuto) {
    scan.floorAuto = false; const hsl = {}; new THREE.Color(scan.tint).getHSL(hsl);
    scan.floorMode = scan.floorCoverage >= 0.6 ? 0 : hsl.s < 0.14 ? 3 : hsl.h > 0.03 && hsl.h < 0.15 ? 1 : 2;
  }
  // the same scan always gets the same course, so a best time means something: the draw is seeded by the file's name and size
  let seed = n >>> 0; for (const ch of scan.name) seed = (Math.imul(seed ^ ch.charCodeAt(0), 2654435761) >>> 0) || 1;
  const srnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = () => { const id = queue[(srnd() * queue.length) | 0]; return [navX(id % nav.nx), navZ((id / nav.nx) | 0)]; };
  let bed = [world.spawn.pos.x, world.spawn.pos.z], bd = -1;
  for (let t = 0; t < 60; t++) { const [x, z] = pick(), d = Math.hypot(x - world.spawn.pos.x, z - world.spawn.pos.z); if (d > bd && d < 7) { bd = d; bed = [x, z]; } }
  world.bed.set(bed[0], 0, bed[1]);
  const found = [];
  // ask for roomy spots first; in a cluttered scan, settle for tighter ones rather than a two-gate course
  for (const [room, apart] of [[0.5, 1.3], [0.42, 1.1], [0.34, 0.95]]) {
    for (let t = 0; t < 1500 && found.length < 6; t++) {
      const [x, z] = pick(), y = 0.7 + srnd() * (Math.min(1.7, H - 0.7) - 0.7);
      if (Math.abs(x) > hx - 0.7 || Math.abs(z) > hz - 0.7) continue;
      if (Math.hypot(x - world.spawn.pos.x, z - world.spawn.pos.z) < apart) continue;
      if (found.some((g) => Math.hypot(g[0] - x, g[1] - y, g[2] - z) < apart)) continue;
      if (clearAt(x, y, z, room)) found.push([x, y, z]);
    }
    if (found.length >= 5) break;
  }
  const ordered = []; let px = world.spawn.pos.x, pz = world.spawn.pos.z;
  while (found.length) {
    let bi = 0, bdist = 1e9; found.forEach((g, i) => { const d = Math.hypot(g[0] - px, g[2] - pz); if (d < bdist) { bdist = d; bi = i; } });
    const g = found.splice(bi, 1)[0]; ordered.push({ pos: g, yaw: Math.atan2(g[0] - px, g[2] - pz), r: 0.45 }); px = g[0]; pz = g[2];
  }
  if (ordered.length) world.spawn.yaw = Math.atan2(-(ordered[0].pos[0] - world.spawn.pos.x), -(ordered[0].pos[2] - world.spawn.pos.z));
  const airGates = ordered.length >= 2 ? ordered : [];
  world.courses = { air: airGates, ground: airGates.map((g) => ({ pos: [g.pos[0], 0.4, g.pos[2]], yaw: g.yaw, r: 0.4 })) };       // same spots at floor level for the car
  setGates(isCar() ? world.courses.ground : world.courses.air);
  applyFloorMode(); syncPieces();
  $('scanbar').hidden = !!scan.monde;
  if (scan.monde) attachMonde();
}
function applyFloorMode() {
  const mode = FLOOR_MODES[scan.floorMode], b = world.bounds, w = b.max.x - b.min.x, d = b.max.z - b.min.z;
  if (scan.plane) { scene.remove(scan.plane); scan.plane.geometry.dispose(); scan.plane.material.dispose(); scan.plane = null; }
  $('sc-floor').textContent = `Sol : ${mode}`;
  const blobs = world.isScan && mode === 'scan seul'; dog.parts.blob.visible = blobs; droneBlob.visible = blobs;
  if (!world.isScan || mode === 'scan seul') return;
  const mat = mode === 'ombres' ? new THREE.ShadowMaterial({ opacity: 0.36 }) : surfaceMaterial(mode, scan.tint, w, d);
  let geo = new THREE.PlaneGeometry(w, d);
  if (scan.monde) { const sh = new THREE.Shape(mondeOfficePoly(0).map(([x, z]) => new THREE.Vector2(x, -z))); geo = new THREE.ShapeGeometry(sh);
    const P = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, (P.getX(i) - b.min.x) / w, (P.getY(i) + b.max.z) / d); }   // only the office floor, the street has its own
  const plane = new THREE.Mesh(geo, mat);
  plane.rotation.x = -Math.PI / 2; plane.position.y = mode === 'ombres' ? 0.02 : 0.035; plane.receiveShadow = true; plane.renderOrder = 10; plane.userData.noAO = true;
  scene.add(plane); scan.plane = plane;
}
function leaveScan() {
  clearPieces(); if (world.monde) leaveCity(); scan.monde = false; scan.forceYaw = null;
  if (scan.mesh) { scene.remove(scan.mesh); scan.mesh.dispose?.(); scan.mesh = null; }
  if (scan.plane) { scene.remove(scan.plane); scan.plane.geometry.dispose(); scan.plane = null; }
  dog.parts.blob.visible = false; droneBlob.visible = false; world.isScan = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; air.group.visible = true; camera.far = 120; camera.updateProjectionMatrix();
  $('scanbar').hidden = true; scanStatus('');
}
const LEDE = {
  global: "Marseille en douze quartiers d'un seul tenant, d'Arenc et de la tour CMA CGM à la Pointe Rouge : le Vieux-Port, le Panier et le MUCEM, la Bonne Mère, la Corniche et le vallon des Auffes, les plages du Prado, la Cité radieuse, le Vélodrome et le château Borély. Des dizaines de milliers d'immeubles et d'arbres à l'échelle 1:4, d'après les données ouvertes de l'IGN, d'OpenStreetMap et de Panoramax. Les tramways T1, T2 et T3 roulent sur leurs vraies voies, un paquebot est à quai au J4. En vol libre, cherchez votre rue sur la carte et décollez devant chez vous ; O prend une photo, « Partager ce lieu » donne le lien de l'endroit.",
  bureau: "Sept portes à passer dans l'ordre, le plus vite possible. Le chien dort près du canapé et se réveille de temps en temps : au-dessus de 1,5\u00a0m, vous êtes hors de portée.",
  monde: "Le bureau scanné, posé à sa vraie place au deuxième étage du 18 rue d'Italie. Un tour du Carton, puis sortie par la fenêtre à barreaux du couloir, côté cour (les barreaux ont été sciés), par-dessus le toit jusqu'à la rue, et retour par la même fenêtre. En voiture, on reste dedans : l'appui est à un mètre du sol.",
  bb: "Marseille en grand : 2,4\u00a0km de côté, du Vieux-Port à la gare Saint-Charles, des Réformés à la Major, de la Plaine à Castellane et jusqu'à Notre-Dame de la Garde, 24\u00a0000 immeubles, toujours à l'échelle 1:4. Le grand tour part du bureau, remonte la Canebière jusqu'aux Réformés, grimpe l'escalier de Saint-Charles, passe la Porte d'Aix, le Panier et la Major, survole le port, monte à la Bonne Mère et revient par Castellane et la Plaine. Relief et toits d'après le LiDAR de l'IGN, voirie et arbres d'après OpenStreetMap, façades photographiées (Panoramax) là où elles existent ; le nom de la rue et le numéro s'affichent en bas à gauche (Base Adresse Nationale).",
  marseille: "Le quartier du bureau, reconstruit depuis les données ouvertes de l'IGN : relief et toits au LiDAR à 50\u00a0cm, photo aérienne à 20\u00a0cm, 2\u00a0395 immeubles sur 640\u00a0m de côté, avec chaussées, trottoirs, passages piétons, rails du tram et arbres placés d'après OpenStreetMap, lampadaires, voitures garées, et le Kiosque de la place Félix-Baret à sa vraie mesure. Cours Lieutaud, autour de la préfecture et dans quelques rues voisines, les façades sont les vraies : 2,4\u00a0km de murs habillés avec les photos de rue Panoramax. Ailleurs, là où aucune photo libre n'existe encore (la rue d'Italie en fait partie), elles viennent de la bibliothèque. Tout est à l'échelle 1:4. Douze portes entre la rue d'Italie et la rue de Rome ; pas de chien dehors.",
};
/* Levels in the menu: the two built-in ones, then the scans loaded most recently. The scans are kept in the browser
   (IndexedDB) so they are still listed on the next visit; if storage is refused they last for the session only. */
const recents = { list: [], max: 5 };
/* Scans shipped with the site (a levels/ folder next to the page, listed in levels/index.json). Absent when the page is served alone. */
const bundled = { list: [] };
async function bundledLoad() {
  try { const r = await fetch('levels/index.json'); if (!r.ok) return; const j = await r.json(); if (Array.isArray(j)) bundled.list = j.filter((e) => e && typeof e.file === 'string' && /^[\w.-]+$/.test(e.file)).map((e) => ({ file: e.file, name: String(e.name || e.file) })); } catch { return; }
  syncLevelUi();
}
async function loadBundled(i) {
  const e = bundled.list[i]; if (!e) return;
  try { scanStatus(`Téléchargement de « ${e.name} »…`); const r = await fetch('levels/' + e.file); if (!r.ok) throw new Error(r.status); await loadScanFile(new File([await r.blob()], e.file), false); }
  catch (err) { console.error(err); scanStatus(`« ${e.name} » n'a pas pu être téléchargé.`); syncLevelUi(); }
}
function scanDb() {
  return new Promise((res, rej) => { try { const r = indexedDB.open('drone-bureau', 1); r.onupgradeneeded = () => r.result.createObjectStore('scans', { keyPath: 'name' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
}
async function recentsLoad() {
  try {
    const db = await scanDb(), all = await new Promise((res, rej) => { const q = db.transaction('scans').objectStore('scans').getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    for (const r of all.sort((a, b) => b.time - a.time)) if (recents.list.length < recents.max && !recents.list.some((e) => e.name === r.name)) recents.list.push({ name: r.name, file: new File([r.blob], r.name), time: r.time });
  } catch { /* no storage here: the list simply starts empty */ }
  syncLevelUi();
}
async function recentsAdd(file) {
  const dropped = recents.list.filter((e) => e.name !== file.name).slice(recents.max - 1);
  recents.list = [{ name: file.name, file, time: Date.now() }, ...recents.list.filter((e) => e.name !== file.name)].slice(0, recents.max); syncLevelUi();
  try { const db = await scanDb(), st = db.transaction('scans', 'readwrite').objectStore('scans'); st.put({ name: file.name, blob: file, time: Date.now() }); for (const e of dropped) st.delete(e.name); } catch { /* kept for this session only */ }
}
function syncLevelUi() {
  const lvl = world.monde ? 'monde' : world.city ? (world.cityId || 'marseille') : world.isScan ? '' : 'bureau', sel = $('level-select'), opt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; };
  sel.textContent = ''; sel.append(opt('bureau', 'Bureau · niveau par défaut'), opt('marseille', "Marseille · rue d'Italie"), opt('bb', 'Marseille BB · de Saint-Charles à la Bonne Mère'), opt('global', 'Marseille global · BB, MUCEM, Corniche, plages, Prado et Vélodrome'));
  if (bundled.list.some((e) => e.file === MONDE.file)) sel.append(opt('monde', 'Le Carton → Marseille · par la fenêtre'));
  if (bundled.list.length) { const grp = document.createElement('optgroup'); grp.label = 'Niveaux scannés'; bundled.list.forEach((e, i) => grp.append(opt('lvl:' + i, e.name))); sel.append(grp); }
  if (recents.list.length) { const grp = document.createElement('optgroup'); grp.label = 'Derniers scans chargés'; recents.list.forEach((e, i) => grp.append(opt('scan:' + i, e.name))); sel.append(grp); }
  const cur = recents.list.findIndex((e) => e.name === scan.name), shipped = bundled.list.findIndex((e) => e.file === scan.name);
  if (world.isScan && !world.monde && cur < 0 && shipped < 0) sel.append(opt('scan', scan.name || 'Scan'));
  sel.value = lvl || (shipped >= 0 ? 'lvl:' + shipped : cur >= 0 ? 'scan:' + cur : 'scan');
  departUi(); $('btn-dog').hidden = world.city && !world.monde; $('credits').hidden = !world.city; $('btn-street').hidden = !(world.city && streetView.ix); $('btn-liv').hidden = !(world.city && !world.monde && streetView.ix); $('amb-row').hidden = !world.city; ambLabel();
  if (!levelRestore.busy) store.set('drone-bureau-niveau', lvl || (shipped >= 0 ? 'lvl:' + bundled.list[shipped].file : cur >= 0 ? 'scan:' + scan.name : ''));
  if (lvl) { $('kicker').textContent = { bureau: 'Niveau « Bureau test »', marseille: "Niveau « Marseille, rue d'Italie »", bb: 'Niveau « Marseille BB » · 5,8 km²', global: 'Niveau « Marseille global » · 12 quartiers', monde: 'Niveau « Le Carton → Marseille »' }[lvl]; $('lede').textContent = LEDE[lvl]; }
}
function backToOffice() {
  recClear(); buildRoom(LEVEL_BUREAU); syncFx(); syncLevelUi();
  resetRun(); openMenu('menu');
}
function exitScan() { leaveScan(); backToOffice(); }
/* Come back to the level played last. A level that failed to open is not tried again automatically. */
const levelRestore = { busy: true };
async function restoreLevel() {
  lienBoot(); const want = store.get('drone-bureau-niveau') || tutoDefaultLevel(), failed = store.get('drone-bureau-niveau-essai') === want;
  levelRestore.busy = false;
  if (!want || want === 'bureau' || failed || game.state === 'play') return;
  store.set('drone-bureau-niveau-essai', want);
  try {
    if (want === 'marseille' || want === 'monde' || want === 'bb' || want === 'global') await setLevel(want);
    else if (want.startsWith('lvl:')) { const i = bundled.list.findIndex((e) => e.file === want.slice(4)); if (i >= 0) await loadBundled(i); }
    else if (want.startsWith('scan:')) { const r = recents.list.find((e) => e.name === want.slice(5)); if (r) await loadScanFile(r.file); }
  } finally { store.set('drone-bureau-niveau-essai', ''); }
}
let levelBusy = false;
async function setLevel(id) {
  if (levelBusy || game.state === 'play') return;
  if (feug.on) feugStop();                                   // an exercise of 56-feu.js does not outlive its level
  if (id === 'monde') {
    if (world.monde) return;
    levelBusy = true; scanStatus('Chargement du Carton dans Marseille…');
    try { await new Promise((r) => setTimeout(r, 30)); await enterMonde(); syncLevelUi(); }
    catch (e) { console.error(e); scanStatus(`Le niveau Le Carton → Marseille n'a pas pu être chargé (${e.message}).`); if (world.isScan) leaveScan(); leaveCity(); backToOffice(); }
    levelBusy = false;
  } else if (id === 'marseille' || id === 'bb' || id === 'global') {
    if (world.city && !world.monde && world.cityId === id) return;
    levelBusy = true; scanStatus(id === 'bb' ? 'Chargement de Marseille BB (une quarantaine de Mo)…' : id === 'global' ? 'Chargement de Marseille global (une cinquantaine de Mo)…' : 'Chargement de Marseille…');
    const far = id !== 'marseille' || !document.getElementById('data-marseille'); if (far) loadBegin(id === 'bb' ? 'Marseille BB arrive' : 'Marseille arrive');
    try { await new Promise((r) => setTimeout(r, 30)); if (world.monde && world.isScan) leaveScan(); await enterCity(id, districtFirst(id)); scanStatus(''); syncLevelUi(); resetRun(); openMenu('menu'); circSync(); await departSync(); if (lien.note) { scanStatus(lien.note); lien.note = ''; } }
    catch (e) { console.error(e); scanStatus(`Le niveau Marseille n'a pas pu être chargé (${e.message}).`); if (world.city) { leaveCity(); backToOffice(); } }
    finally { if (far) loadEnd(); }
    levelBusy = false;
    if (typeof lienOfferPending === 'function' && lien.pending) lienOfferPending();
  } else if (world.city || world.isScan) { if (world.isScan) leaveScan(); leaveCity(); backToOffice(); }
}
const droneBlob = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false }));
droneBlob.rotation.x = -Math.PI / 2; droneBlob.visible = false; droneBlob.userData.noAO = true; scene.add(droneBlob);

/* ------------------------------------------------------------------ game flow */
const game = { state: 'menu', next: 0, time: 0, running: false, caught: 0, crashes: 0, prev: new V3(), orbit: 0, splits: [], best: null, record: false, safe: new V3(), safeYaw: 0, safeT: 0, hasSafe: false };
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`; };
const bestKey = () => (circIsOn() ? circRecKey(circ.cur) : world.city && world.cityId === 'global' && !world.isScan ? officialCourseBestKey(activeOfficialCourse().id, settings.craft) : `drone-bureau-record-${world.isScan ? 'scan-' + scan.name : world.city ? (world.cityId === 'marseille' ? 'marseille-italie' : 'ville-' + world.cityId) : LEVEL_BUREAU.id}-${settings.craft}`);      // one record per level, official course, and craft
function loadBest() { try { const b = JSON.parse(store.get(bestKey()) || 'null'); return b && b.time > 0 && Array.isArray(b.splits) ? b : null; } catch { return null; } }
const MEDAL_NAME = { fort: 'Médaille Tarpin Fort', or: 'Médaille d\'or', argent: 'Médaille d\'argent', bronze: 'Médaille de bronze' };      // fort: the hidden fourth one (68-tarpin-fort.js)
function activeMedals() {
  if (world.isScan || circIsOn()) return null;
  if (world.city) return world.cityId === 'global' && !isCar() ? activeOfficialCourse().medals[settings.craft] || null : null;
  return LEVEL_BUREAU.medals[settings.craft] || null;
}
function medalFor(t) { const m = activeMedals(); if (!m) return null; return m.fort && t <= m.fort ? 'fort' : t <= m.or ? 'or' : t <= m.argent ? 'argent' : t <= m.bronze ? 'bronze' : null; }

function resetRun() {
  Object.assign(game, { next: 0, time: 0, running: false, caught: 0, crashes: 0, splits: [], best: loadBest(), hasSafe: false, safeT: 0, lastDelta: null });
  if (typeof viral !== 'undefined' && viral.daily.active && viral.daily.mode === 'race') {
    const D = viral.daily;
    D.timeLeft = D.targetSec; D.elapsed = 0; D.paceDelta = 0; D.stress = 0;
    D.won = false; D.finished = false; D.lastTickStep = -1; D.lastWarnMark = 999; D.recFrames = []; D.recTimer = 0;
  }
  placeDrone(world.spawn.pos, world.spawn.yaw, true); game.prev.copy(drone.pos);
  if (typeof realismeReset === 'function') realismeReset(false);
  dog.held = false; placeDog(); paintGates(0); updatePips(); resetTargets(); livReset(); iaPrepare(); chronoReset(); secReset(); arcReset();
}
function startHint() {
  if (!world.gateList.length && !world.city) return ['Vol libre', 'Aucune porte sur ce scan'];
  if (!freeRoam() && !isCar() && world.gates[0] && world.gates[0].name) return [`${circIsOn() ? circ.cur.nom || 'Votre circuit' : activeOfficialCourse().title} · ${world.gates.length} portes`, `Cap sur ${world.gates[0].name} — passez la porte orange`];
  const t = freeRoam() ? (isCar() ? 'Balade libre' : 'Vol libre') : isCar() ? 'Zou !' : 'Gaz !';
  if (isCar()) return [t, touchAxes.active ? 'Stick gauche pour rouler, boutons Saut et Turbo à droite' : 'Flèches pour rouler, Espace pour sauter et déraper, Maj pour le turbo'];
  if (settings.mode === 'mouse') return [t, 'Espace pour monter, Z (W) pour avancer'];
  if (settings.mode === 'assist' && !touchAxes.active) return [t, 'Z (W) pour monter, flèches pour avancer'];
  return [t, freeRoam() ? 'Allez où vous voulez' : 'Passez la porte orange'];
}
function startGame() {
  if (depart.busy) return;                                   // the district of the chosen start is still on its way
  if (world.city && settings.weather && amb.played) { const id = rollAmbiance(); if (id !== amb.id || settings.ambChoice === 'alea') setAmbiance(id); } amb.played = true;      // a new flight, another sky
  showCraft(); resetRun(); recStart(); game.state = 'play';
  if ($('defi-ami')) $('defi-ami').hidden = true;
  $('menu').hidden = true; $('osd').hidden = false; $('touch').hidden = !touchAxes.active; labelSticks(); circUi();      // the « Porte » button follows Libre / Course even when a launcher changed it quietly
  initAudioSoon(); if (usesMouse()) lockMouse(); canvas.focus?.();
  if (typeof realismeEscChime === 'function' && settings.mode === 'acro' && !isCar()) setTimeout(realismeEscChime, 140);
  const [a, b] = startHint(); showBanner(a, b, 2.4);
  bienvFlight();                                             // the very first flight of this device: the controls and what to do first (47-accueil.js)
}
const usesMouse = () => !isCar() && settings.mode === 'mouse';
function resumeGame() { game.state = 'play'; $('menu').hidden = true; $('osd').hidden = false; $('touch').hidden = !touchAxes.active; initAudioSoon(); if (usesMouse()) lockMouse(); }
function openMenu(kind) {
  game.state = kind === 'pause' ? 'paused' : kind === 'finished' ? 'finished' : 'menu'; game.menuKind = kind;
  unlockMouse(); renderKeys(); $('btn-replay').hidden = !hasReplay(); $('btn-clip15').hidden = !hasReplay() || !clip15Can(); $('replay').hidden = true;
  $('menu').hidden = false; $('touch').hidden = true; touchRelease(); setMotorSound(0, 0);
  $('osd').hidden = true;
  $('scanbar').hidden = !world.isScan || world.monde || kind === 'pause'; $('add-label').hidden = !world.isScan || world.monde || kind === 'pause';
  $('btn-play').textContent = kind === 'pause' ? 'Reprendre' : kind === 'finished' ? 'Rejouer' : 'Décoller';
  $('btn-restart').hidden = kind !== 'pause'; departUi();
  const M = $('menu'), screen = kind === 'pause' ? 'm-pause' : kind === 'finished' ? 'm-done' : 'm-home';           // one sheet, three screens: the home menu, the pause, the result
  for (const c of ['m-home', 'm-pause', 'm-done']) M.classList.toggle(c, c === screen);
  const ms = $('menu-state'); ms.hidden = kind !== 'pause' && kind !== 'finished'; ms.textContent = kind === 'pause' ? 'En pause' : 'Arrivée';
  $('btn-help').hidden = kind !== 'pause'; $('btn-home').hidden = kind === 'menu'; $('btn-share-res').hidden = kind !== 'finished' || freeRoam();
  if (kind !== 'menu') $('menu-more').open = false;
  M.scrollTop = 0;
  const res = $('result'), best = freeRoam() ? null : loadBest(), medal = $('res-medal');
  res.className = ''; medal.textContent = ''; $('res-delta').textContent = ''; $('res-delta').className = '';
  if (kind === 'finished') {
    const m = medalFor(game.time), mm = activeMedals(), d = game.lastDelta ?? null;
    res.hidden = false; $('res-time').textContent = fmt(game.time); if (m) { res.className = 'medal-' + m; medal.textContent = MEDAL_NAME[m]; } else medal.textContent = 'Parcours bouclé';
    if (game.record) { $('res-delta').textContent = d === null ? 'Premier temps sur ce parcours' : `Nouveau record · ${fmtDelta(d)}`; $('res-delta').className = 'good'; }
    else if (d !== null && best) { $('res-delta').textContent = `${fmtDelta(d)} sur votre record (${fmt(best.time)})`; $('res-delta').className = 'bad'; }
    const next = mm && m !== 'fort' ? (m === 'or' ? (mm.fort && tfortRevealed(tfortCourse()) ? ['fort', mm.fort] : null) : m === 'argent' ? ['or', mm.or] : m === 'bronze' ? ['argent', mm.argent] : ['bronze', mm.bronze]) : null;      // after gold, the hidden Tarpin Fort shows itself
    const parts = []; if (next) parts.push(`${MEDAL_NAME[next[0]]} à ${(game.time - next[1]).toFixed(1).replace('.', ',')} s`);
    if (!world.city || world.monde) parts.push(`attrapé ${game.caught} fois`);
    parts.push(game.crashes ? `${game.crashes} crash${game.crashes > 1 ? 's' : ''}` : 'sans un crash');
    $('res-detail').textContent = parts.join(' · ');
  } else if (best && kind !== 'pause') {
    const m = medalFor(best.time); res.hidden = false; $('res-time').textContent = fmt(best.time); $('res-detail').textContent = 'Votre meilleur temps sur ce parcours';
    if (m) { res.className = 'medal-' + m; medal.textContent = MEDAL_NAME[m]; }
  } else res.hidden = true;
  const md = $('medals'), mm = freeRoam() ? null : activeMedals(); md.hidden = !mm; if (mm) { md.innerHTML = `<span class="m-or">Or ${fmt(mm.or)}</span><span class="m-argent">Argent ${fmt(mm.argent)}</span><span class="m-bronze">Bronze ${fmt(mm.bronze)}</span>` + (mm.fort && tfortRevealed(tfortCourse()) ? `<span class="m-fort">Tarpin Fort ${fmt(mm.fort)}</span>` : ''); }
  circUi(); quartierUi(); proUi();
}
const fmtDelta = (d) => `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2).replace('.', ',')} s`;
function finishRun() {
  const best = loadBest(); game.record = !best || game.time < best.time; game.lastDelta = best ? game.time - best.time : null;
  if (game.record) { store.set(bestKey(), JSON.stringify({ time: +game.time.toFixed(2), splits: game.splits.map((v) => +v.toFixed(2)) })); chronoSavePb(); }
  sfx.finish(); if (game.record && best) fanfare(); recPush(); rec.on = false; openMenu('finished');
  const medal = $('res-medal').textContent; iaResult(); if (medal && $('res-medal').textContent !== medal) $('res-medal').textContent = medal + ' · ' + $('res-medal').textContent;      // the rivals' verdict after the medal, not instead of it
  succFinish(false);                                                     // achievements of the Steam edition (51-succes.js)
  tfortFinish();                                                         // the hidden fourth medal (68-tarpin-fort.js)
}
/* a new record: three rising notes over the finish */
function fanfare() { if (!audio.ctx) return; blip(523.25, 0.14, 'triangle', 0.18, 659.25, 0, 0.5); setTimeout(() => blip(783.99, 0.16, 'triangle', 0.18, 1046.5, 0, 0.55), 120); setTimeout(() => blip(1046.5, 0.32, 'triangle', 0.2, 1318.5, 0, 0.6), 250); }
function checkGate() {
  const g = world.gates[game.next]; if (!g || drone.state !== 'fly' || livOn()) { game.prev.copy(drone.pos); return; }      // on delivery the course is closed
  const s0 = _v.copy(game.prev).sub(g.pos).dot(g.n), s1 = _v.copy(drone.pos).sub(g.pos).dot(g.n);
  if (s0 * s1 < 0) {
    const t = s0 / (s0 - s1); _v.copy(game.prev).lerp(drone.pos, t);
    if ((isCar() ? Math.hypot(_v.x - g.pos.x, _v.z - g.pos.z) : _v.distanceTo(g.pos)) < g.r * 0.95) {
      g.flash = 1; game.fovPunch = 6.5; triggerGateBurst(g); game.splits.push(game.time); game.next++; paintGates(game.next); sfx.gate(); updatePips(); if (isCar()) trottGate();
      window.dispatchEvent(new CustomEvent('tarpin:tick'));
      if (tuto.on) { tutoGate(); game.prev.copy(drone.pos); return; }          // the tutorial's own gates: its next step, never a finish (48-tuto.js)
      const isDailyRace = typeof viral !== 'undefined' && viral.daily.active && viral.daily.mode === 'race';
      chronoGate(isDailyRace);                                               // the big split under the banner (50-chrono.js)
      if (game.next >= world.gates.length) {
        if (isDailyRace) {
          const best = loadBest(); game.record = !best || game.time < best.time; game.lastDelta = best ? game.time - best.time : null;
          if (game.record) { store.set(bestKey(), JSON.stringify({ time: +game.time.toFixed(2), splits: game.splits.map((v) => +v.toFixed(2)) })); chronoSavePb(); }
          sfx.finish(); recPush(); rec.on = false;
          finishDailyRace(true);
          return;
        }
        finishRun(); return;
      }
      if (isDailyRace) {
        const aiSplit = viral.daily.gateSplits && viral.daily.gateSplits[game.next - 1];
        const dlt = typeof aiSplit === 'number' ? game.time - aiSplit : null;
        if (dlt !== null) {
          viral.daily.paceDelta = dlt;
          if (dlt <= 0) blip(740, 0.12, 'triangle', 0.16, 1080, 0, 0.45);
          else blip(320, 0.16, 'sawtooth', 0.14, 210, 0, 0.5);
        }
        const nextG = world.gates[game.next];
        const title = g.name ? `${game.next}/${world.gates.length} · ${g.name}` : `Porte ${game.next}/${world.gates.length}`;
        const subParts = [];
        if (dlt !== null) subParts.push(dlt <= 0 ? `−${Math.abs(dlt).toFixed(2)} s AVANCE IA` : `+${Math.abs(dlt).toFixed(2)} s RETARD IA`);
        if (nextG && nextG.name) subParts.push(`→ ${nextG.name}`);
        showBanner(title, subParts.join('  ·  '), 1.7, dlt === null ? '' : dlt <= 0 ? 'good' : 'bad');
      } else {
        const dlt = chrono.last;                                             // the split itself is drawn large by chronoGate, with its tone
        const nextG = world.gates[game.next], title = g.name ? `${game.next}/${world.gates.length} · ${g.name}` : `Porte ${game.next}/${world.gates.length}`;
        showBanner(title, nextG && nextG.name ? `→ ${nextG.name}` : '', g.name ? 1.5 : 1.1, dlt === null ? '' : dlt <= 0 ? 'good' : 'bad');
      }
    }
  }
  game.prev.copy(drone.pos);
}
const MODE_LABEL = { assist: 'Assisté', mouse: 'Souris', manual: 'Manuel', acro: 'Acro' };          // acro is free since 2 December 2026 (38-pro.js, PRO_PASS)
function setMode(m) {
  settings.mode = MODE_LABEL[m] ? m : 'assist';
  for (const k of Object.keys(MODE_LABEL)) $('mode-' + k).setAttribute('aria-pressed', String(k === settings.mode));
  $('btn-mode').textContent = MODE_LABEL[settings.mode]; renderKeys();
  if (game.state === 'play') { if (usesMouse()) lockMouse(); else unlockMouse(); }
}
function nextMode() { const ks = Object.keys(MODE_LABEL); setMode(ks[(ks.indexOf(settings.mode) + 1) % ks.length]); }
const VIEW_LABEL = { quad: { fpv: 'Vue FPV', chase: 'Vue suivie' }, car: { fpv: 'Vue guidon', chase: 'Vue poursuite' } };
function labelView() { $('btn-cam').textContent = VIEW_LABEL[settings.craft][viewOf()]; }
function toggleCam() { const k = isCar() ? 'camCar' : 'cam'; settings[k] = settings[k] === 'fpv' ? 'chase' : 'fpv'; labelView(); }
function setCraft(c) {
  if (c !== settings.craft) recClear();
  settings.craft = c; store.set('drone-bureau-engin', c);
  for (const k of ['quad', 'car']) $('craft-' + k).setAttribute('aria-pressed', String(k === c));
  $('mode-seg').hidden = c !== 'quad'; $('btn-mode').hidden = c !== 'quad';
  if (world.courses) setGates(c === 'car' ? world.courses.ground : world.courses.air);       // the car has its own course on the floor
  if (world.city && world.courseSpawns && !circIsOn()) {
    const sp0 = c === 'car' ? world.courseSpawns.ground : world.courseSpawns.air;
    depart.home.copy(sp0.pos); depart.homeYaw = sp0.yaw; world.bed.copy(depart.home);
    if (!freeRoam()) { world.spawn.pos.copy(sp0.pos); world.spawn.yaw = sp0.yaw; }
  } else if (world.city && world.gates[0]) world.spawn.yaw = Math.atan2(-(world.gates[0].pos.x - world.spawn.pos.x), -(world.gates[0].pos.z - world.spawn.pos.z));
  const nl = lightsCount(); showCraft(); lightsWarm(nl); labelView(); labelSticks(); renderKeys();
  if (game.state !== 'play') { resetRun(); openMenu('menu'); }
}
function motorPower() { return settings.mode === 'acro' ? clamp((acro.r[0] + acro.r[1] + acro.r[2] + acro.r[3]) / 4, 0, 1) : clamp(drone.thrust / (G * 2.2), 0, 1); }      // acro: the motors' mean speed, as a real quad sounds
function setPlay(p, quiet) {
  if (p !== 'course') { circOff(); if (typeof viral !== 'undefined' && viral.daily.mode === 'race') { viral.daily.active = false; viral.daily.stress = 0; } }                                     // free roam gives the level its own course back
  settings.play = p === 'course' ? 'course' : 'libre'; store.set('drone-bureau-jeu', settings.play);
  $('play-libre').setAttribute('aria-pressed', String(freeRoam())); $('play-course').setAttribute('aria-pressed', String(!freeRoam()));
  const nl = lightsCount(); world.gateGroup.visible = !freeRoam() && !livOn(); syncGateGuides(game.next); lightsOn(); lightsWarm(nl); renderKeys();
  if (!quiet && game.state !== 'play') { recClear(); resetRun(); openMenu('menu'); departSync(); }
}
function setDelivery(on) {
  settings.delivery = on; store.set('drone-bureau-livraison-on', on ? 'oui' : 'non');
  $('btn-liv').setAttribute('aria-pressed', String(on)); $('btn-liv').textContent = on ? 'Livraison (expérimental) : service de 5 min, drone ou trottinette' : 'Livraison (expérimental) : désactivée';
  if (game.state !== 'play') livReset(); syncGateGuides(game.next); renderKeys();
}
function setCombat(on) {
  settings.combat = on; store.set('drone-bureau-combat', on ? 'oui' : 'non');
  const nl = lightsCount(); lightsOn(); lightsWarm(nl); $('btn-combat').setAttribute('aria-pressed', String(on)); $('btn-combat').textContent = on ? 'Combat : activé · cibles Marseille' : 'Combat : désactivé';
  if (game.state !== 'play') resetTargets(); renderKeys();
}
function setDogAsleep(on) {
  settings.dogAsleep = on; store.set('drone-bureau-chien', on ? 'dort' : 'actif');
  $('btn-dog').setAttribute('aria-pressed', String(on)); $('btn-dog').textContent = on ? 'Chien : il dort, quoi qu\'il arrive' : 'Chien : il se réveille et vous chasse';
}
/* The key list in the menu follows the craft and the mode. Letters are given for AZERTY, then QWERTY. */
const backWord = () => (freeRoam() ? 'revenir au départ' : tuto.on ? 'revenir à la dernière porte' : 'recommencer la course (Retour arrière : la dernière porte)');      // R in a race: the instant restart (67-relance.js)
function renderKeys() {
  const rows = isCar() ? [
    ['Flèches', 'Accélérer, freiner (puis reculer), tourner. Jusqu\'à 90 km/h en ville'], ['Z Q S D', 'Font la même chose (W A S D)'], ['Espace', 'Saut ; maintenu, il monte plus haut : de quoi passer une voiture'], ['Espace + virage', 'Dérapage. Guidon dans le virage : plus d\'angle, ça charge plus vite (bleu, jaune, rose). Trop : tête-à-queue. Relâchez : mini-turbo'], ['Frein + virage', 'À vive allure, l\'arrière décroche : dérapage au frein'], ['Espace en l\'air', 'Figure : tailwhip, 360 avec une flèche, backflip avec le frein. À finir avant de retomber'], ['A / E', 'Wheelie (Q / E) : A penché en arrière avec les gaz lève la roue avant ; on le tient aux gaz, on le rattrape au frein ou avec E. E penché en avant avec le frein lève la roue arrière. Dans la bande verte, les points doublent ; la chute les efface'], ['Maj', 'Turbo, tant que la jauge en a'], ['B', 'Sonnette'], ['C · R', 'Vue, ' + backWord()],
  ] : settings.mode === 'assist' ? [
    ['Z / S', 'Monter, descendre (W / S)'], ['Q / D', 'Pivoter à gauche, à droite (A / D)'], ['Flèches', 'Avancer, reculer, glisser : il freine seul au relâché'], ['C · M · R', 'Vue, mode, ' + backWord()],
  ] : settings.mode === 'mouse' ? [
    ['Souris', 'Tourne et regarde : le drone va où vous regardez'], ['Z Q S D', 'Avancer, reculer, glisser (W A S D)'], ['Espace · Maj', 'Monter, descendre'], ['A / E', 'Pivoter sans souris (Q / E)'],
    ['Flèches', 'Tournent le regard sans souris'], ['C · M · R', 'Vue, mode, ' + backWord()],
  ] : [
    ['Z / S', 'Gaz : monter, descendre (W / S)'], ['Q / D', 'Pivoter à gauche, à droite (A / D)'], ['Flèches', 'Incliner : avancer, reculer, glisser'], ['C · M · R', 'Vue, mode, ' + backWord()],
  ];
  const pad = (isCar() ? [['R2 · L2', 'Accélérer · freiner, reculer'], ['Stick gauche', 'Tourner'], ['Croix', 'Saut (maintenue : plus haut), dérapage (maintenue en virage), figure en l\'air'], ['Stick droit haut · bas', 'Se pencher : en arrière pour le wheelie, en avant pour la roue avant'], ['L1', 'Turbo']] : [['Stick gauche', 'Gaz (haut, bas) et rotation (gauche, droite)'], ['Stick droit', 'Tangage et roulis : avancer, reculer, glisser']]).concat([['Croix · Options', 'Décoller, reprendre · pause'], ['Carré · Triangle', 'Revenir à la dernière porte · changer de vue'], ['Share · Select', 'Recommencer la course']], settings.combat ? [[isCar() ? 'R1' : 'R2', 'Tirer (verrouillage auto près du viseur)'], ['Croix directionnelle ↑ ↓', 'Incliner le canon']] : []);
  if (world.city) rows.push(['Vent', 'Par mistral ou par orage, le vent pousse le drone, par rafales : calme à l\'abri des immeubles, fort sur les quais, les toits et les crêtes, plus fort en altitude']);
  if (world.city) rows.push(['L', 'Ambiances activées : passer à la suivante (heure dorée, plein jour, mistral, aube, orage, nuit)']);
  if (settings.craft === 'quad' && settings.mode === 'acro') rows.push(['Acro', 'Les manches règlent des vitesses de rotation, les gaz la poussée ; rien ne remet le drone à plat. Radio, rates, PID et gaz : « Pilote Pro » dans le menu']);
  if (world.city && settings.craft === 'quad') rows.push(['Style', 'En ville le drone marque des points de style : rase-mottes (sol, eau, toits), mur frôlé, passage étroit, plongeon redressé, figure à l\'envers, l\'Ombrière par-dessous. Ils s\'enchaînent tant qu\'on ne casse rien']);
  if (circOk()) rows.push(['X', 'En mode Libre : poser ici une porte de votre circuit (Retour arrière : retirer la dernière). Le menu le fait courir et donne son lien']);
  rows.push(['I · U', isCar() ? 'Mini-carte (I)' : 'Mini-carte (I) · caméra d\'atterrissage (U) : une vue vers le bas qui paraît seule en descente près du sol']);
  rows.push(['O', 'Photo de la vue' + (world.city ? ', signée du nom de la rue' : '')]); rows.push(['J', 'Clip 15 s : les 15 dernières secondes en vidéo, prête pour TikTok, Shorts ou Reddit (manette : stick droit enfoncé)']);
  if (settings.delivery && world.city) rows.push(['Livraison', 'S\'arrêter dans la zone orange pour prendre le colis, dans la verte pour le livrer'], ['F · clic gauche', 'Lancer le colis : livré s\'il traverse la colonne verte, bonus selon la distance'], ['K', 'Nouveau service']);
  if (settings.combat) rows.push(['F · clic gauche', 'Tirer : le canon suit la caméra, verrouille la cible la plus proche du viseur'], ['T / G', 'Incliner le canon vers le haut, le bas']);
  if (isCar()) pad.push(['Tactile : Saut · Turbo', 'Les boutons près du stick droit : Saut fait tout ce que fait Espace (maintenu : plus haut ; en virage : dérapage ; en l\'air : figure), Turbo se maintient']);
  if (settings.combat || (settings.delivery && world.city)) pad.push(['Tactile : Lancer · Tirer', 'Le bouton paraît quand il y a un colis à bord ou un canon : à droite en trottinette, au-dessus du stick gauche en vol']);
  const el = $('keys'); el.textContent = '';
  const group = (title, list) => { const g = document.createElement('div'); g.className = 'grp'; g.textContent = title; el.appendChild(g); for (const [k, v] of list) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; el.append(dt, dd); } };
  group('Clavier et souris', rows); group('Manette ou tactile', pad);
}

/* ------------------------------------------------------------------ camera */
const camPos = new V3(0, 1.8, 4), _look = new V3(), _tilt = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), 0.35), _cf = new V3(), _cr = new V3(), _cu = new V3();
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let fpvFov = 96;
function setFov(f) { if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } }
const cine = { on: false, pos: new V3(), look: new V3(), fov: 70, roll: 0 };
function updateCamera(dt) {
  if (cine.on) { camera.position.copy(cine.pos); camera.up.set(0, 1, 0); camera.lookAt(cine.look); if (cine.roll) camera.rotateZ(cine.roll); setFov(cine.fov); camPos.copy(cine.pos); return; }   // a camera on rails, for filming
  const d = drone, b = world.bounds;
  if (game.state === 'replay') { replayCamera(dt); return; }
  if (game.state === 'menu' || game.state === 'finished') {
    if (!reduceMotion) game.orbit += dt * 0.06;
    setFov(46);
    if (game.shot) { camera.position.fromArray(game.shot.pos); camera.lookAt(game.shot.look[0], game.shot.look[1], game.shot.look[2]); if (game.shot.fov) setFov(game.shot.fov); return; }
    if (world.city) {                                              // the street: a slow rise behind the craft, looking down the first leg
      const u = 0.5 - 0.5 * Math.cos(game.orbit * 1.4), s = world.spawn, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
      setFov(52); camera.position.set(s.pos.x - fx * lerp(1.5, 2.3, u) - fz * 0.25, s.pos.y + lerp(0.34, 1.5, u), s.pos.z - fz * lerp(1.5, 2.3, u) + fx * 0.25); camera.lookAt(s.pos.x + fx * 5, s.pos.y + lerp(0.5, 1.3, u), s.pos.z + fz * 5);
    } else if (world.isScan) {                                     // unknown layout: slow circle around the centre
      const a = game.orbit * 0.7 + 0.75; camera.position.set(Math.cos(a) * (b.max.x - b.min.x) * 0.3, Math.min(1.4, b.max.y - 0.5), Math.sin(a) * (b.max.z - b.min.z) * 0.3); camera.lookAt(0, 0.8, 0);
    } else {                                                       // the office: a slow dolly past the sofa, windows and dog in frame
      const u = 0.5 - 0.5 * Math.cos(game.orbit);                  // low, by the landing pad: drone in front, lit gate, dog in its sun patch
      setFov(50); camera.position.set(lerp(-5.45, -5.32, u), lerp(0.76, 0.7, u), lerp(0.6, 0.85, u)); camera.lookAt(lerp(-2.02, -1.9, u), lerp(0.2, 0.24, u), lerp(2.66, 2.74, u));
    }
    camPos.copy(camera.position); return;
  }
  const punch = reduceMotion ? 0 : (game.fovPunch = damp(game.fovPunch || 0, 0, 5.5, dt));
  const view = viewOf(), sp = d.vel.length();
  if (isCar()) {
    if (view === 'fpv' && d.state !== 'held') {                    // hood camera
      fpvFov = damp(fpvFov, 84 + 20 * Math.pow(clamp(sp / (CAR.VMAX * carK() * 1.2), 0, 1), 0.8) + (d.turbo ? 10 : d.miniT > 0 ? 6 : 0) + punch, 4, dt); setFov(fpvFov);                  // the rider's eyes, over the bars
      camera.quaternion.setFromEuler(_e.set(-0.24 + d.pitch * 0.5, d.yaw, d.roll * 0.55, 'YXZ')); camera.position.set(d.pos.x + Math.sin(d.yaw) * 0.035 + Math.cos(d.yaw) * d.roll * -0.12, d.pos.y + 0.34 - Math.abs(d.roll) * 0.05, d.pos.z + Math.cos(d.yaw) * 0.035 - Math.sin(d.yaw) * d.roll * -0.12); camPos.copy(camera.position); return;
    }
    // pursuit: low behind the car, turning a little late so a slide shows
    const sk = clamp(sp / (CAR.VMAX * carK() * 1.2), 0, 1);                                // the faster, the wider the lens and the further back
    fpvFov = damp(fpvFov, 60 + 24 * Math.pow(sk, 0.8) + (d.turbo ? 10 : d.miniT > 0 ? 6 : 0) + punch, 3, dt); setFov(fpvFov);
    const hs = Math.hypot(d.vel.x, d.vel.z), way = d.drift && hs > 0.5 ? d.yaw + Math.atan2(Math.sin(Math.atan2(-d.vel.x, -d.vel.z) - d.yaw), Math.cos(Math.atan2(-d.vel.x, -d.vel.z) - d.yaw)) * 0.6 : d.yaw;   // in a slide it looks along the travel: the scooter shows side on
    d.camYaw += Math.atan2(Math.sin(way - d.camYaw), Math.cos(way - d.camYaw)) * (1 - Math.exp(-(d.drift ? 4.5 : 5.5) * dt));
    const cx = Math.sin(d.camYaw), cz = Math.cos(d.camYaw), CD = 0.82 + 0.26 * sk - (d.turbo ? 0.1 : 0), CH = 0.3 + 0.05 * sk; let ok = 0;
    for (let s = 1; s <= 8; s++) { const f = s / 8; if (pointBlocked(d.pos.x + cx * CD * f, d.pos.y + 0.1 + CH * f, d.pos.z + cz * CD * f)) break; ok = f; }
    _v.set(d.pos.x + cx * CD * ok, d.pos.y + 0.12 + CH * ok, d.pos.z + cz * CD * ok);
    camPos.x = damp(camPos.x, _v.x, 12, dt); camPos.y = damp(camPos.y, _v.y, 12, dt); camPos.z = damp(camPos.z, _v.z, 12, dt);
    camPos.x = clamp(camPos.x, b.min.x + 0.05, b.max.x - 0.05); camPos.z = clamp(camPos.z, b.min.z + 0.05, b.max.z - 0.05);
    camera.position.copy(camPos);
    if (d.state === 'held') _look.copy(dog.pos).setY(dog.pos.y + 0.4); else _look.set(d.pos.x - cx * 0.6, d.pos.y + 0.2, d.pos.z - cz * 0.6);
    camera.lookAt(_look); const rumble = Math.max(d.shake, sk > 0.72 && d.state === 'fly' ? (sk - 0.72) * 0.5 : 0); if (rumble > 0) camera.quaternion.multiply(_q.setFromEuler(_e.set(rand(-1, 1) * rumble * 0.02, 0, rand(-1, 1) * rumble * 0.035))); return;
  }
  const assisted = !proRaw(), lp = assisted ? aim.pitch : 0;
  if (view === 'fpv' && d.state !== 'held') {
    if (settings.mode === 'acro' && acroCam()) return;                                          // acro: a fixed lens (45-acro.js)
    fpvFov = damp(fpvFov, 96 + Math.min(14, sp * 1.75) + punch, 5, dt); setFov(fpvFov);
    if (assisted) camera.quaternion.setFromEuler(_e.set(lp, d.yaw, d.roll * 0.44));          // stabilised camera: it looks where you look, with crisp bank feel
    else camera.quaternion.copy(d.quat).multiply(settings.mode === 'acro' ? pro.tiltQ : _tilt);
    const airBuzz = !reduceMotion && d.state === 'fly' && sp > 3.6 ? clamp((sp - 3.6) / 7, 0, 1) * 0.065 : 0;
    const sh = Math.max(d.shake, airBuzz);
    if (sh > 0) camera.quaternion.multiply(_q.setFromEuler(_e.set(rand(-1, 1) * sh * 0.03, 0, rand(-1, 1) * sh * 0.05)));
    camera.position.copy(d.pos).addScaledVector(_up.set(0, 1, 0).applyQuaternion(d.quat), 0.03); camPos.copy(camera.position);
    return;
  }
  fpvFov = damp(fpvFov, 62 + Math.min(12, sp * 1.45) + punch * 0.75, 4, dt); setFov(fpvFov);
  const cpk = Math.cos(lp * 0.7), spk = Math.sin(lp * 0.7), bx = Math.sin(d.yaw) * cpk, bz = Math.cos(d.yaw) * cpk, by = 0.36 - spk * 1.15, CD = 1.15; let ok = 0;
  for (let s = 1; s <= 10; s++) {                              // pull the camera in when furniture is in the way
    const f = s / 10; if (pointBlocked(d.pos.x + bx * CD * f, d.pos.y + by * f, d.pos.z + bz * CD * f)) break; ok = f;
  }
  _v.set(d.pos.x + bx * CD * ok, d.pos.y + by * ok + 0.04, d.pos.z + bz * CD * ok);
  camPos.x = damp(camPos.x, _v.x, 10, dt); camPos.y = damp(camPos.y, _v.y, 10, dt); camPos.z = damp(camPos.z, _v.z, 10, dt);
  camPos.x = clamp(camPos.x, b.min.x + 0.12, b.max.x - 0.12); camPos.y = clamp(camPos.y, b.min.y + 0.12, b.max.y - 0.12); camPos.z = clamp(camPos.z, b.min.z + 0.12, b.max.z - 0.12);
  camera.position.copy(camPos);
  if (d.state === 'held') _look.copy(dog.pos).setY(dog.pos.y + 0.45); else _look.set(d.pos.x - bx * 1.4, d.pos.y + spk * 1.4 + 0.02, d.pos.z - bz * 1.4);
  camera.lookAt(_look);
}

/* ------------------------------------------------------------------ on-screen display */
const osd = { t: 0, bannerT: 0, staticLvl: 0, banner: null };
function showBanner(text, sub, dur, tone = '') {
  if (rec.on && game.state === 'play') rec.events.push([rec.t, '@banner', [text, sub, dur, tone]]);      // seen again in « Vue pilote »
  const el = $('banner'); el.textContent = text;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; s.className = tone; el.appendChild(s); }
  el.classList.add('on'); osd.bannerT = dur; osd.banner = { text, sub: sub || '', tone: tone || '' };
}
function toast(text, ms = 3200) { const el = $('toast'); el.textContent = text; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), ms); }      // ms: longer for a message that must be read (a mission that could not start)
function updatePips() {
  const el = $('pips'), n = world.gates.length;
  if (el.childElementCount !== n) { el.textContent = ''; for (let i = 0; i < n; i++) el.appendChild(document.createElement('i')); }
  [...el.children].forEach((c, i) => { c.className = i < game.next ? 'done' : i === game.next ? 'next' : ''; });
}
/* Edge-of-screen pointer toward a world position; hidden while the target is comfortably in view. */
/* The pointer to a target. Off screen: an arrow on a circle round the centre, towards it (a target behind the camera is given by its
   bearing: turn that way, never the flicker of a point that projects through the eye). On screen: a marker over the target itself,
   so that a goal hidden by buildings or lost in the distance stays shown. near: closer than this and in view, nothing is drawn. */
function pointAt(el, pos, label, near = 0) {
  _v.copy(pos).applyMatrix4(camera.matrixWorldInverse);
  const w = window.innerWidth, h = window.innerHeight, t = Math.tan(camera.fov * DEG / 2), front = _v.z < -0.02, sx = front ? _v.x / (-_v.z * t * camera.aspect) : 0, sy = front ? _v.y / (-_v.z * t) : 0, vis = front && Math.abs(sx) < 0.9 && Math.abs(sy) < 0.84;
  if (vis && _v.length() < near) { if (!el.hidden) el.hidden = true; return; }
  if (el.hidden) el.hidden = false; if (el._on !== vis) { el.classList.toggle('on', vis); el._on = vis; } hudTx(el.lastElementChild, label);
  if (vis) { hudTf(el, `translate(${(sx * w / 2).toFixed(0)}px,${(-sy * h / 2).toFixed(0)}px)`); hudTf(el.firstElementChild, 'rotate(3.1416rad)'); return; }
  const a = front ? Math.atan2(_v.x, _v.y) : Math.atan2(_v.x, -Math.max(_v.z, 0.35 * Math.abs(_v.x), 1e-3)), R = Math.min(w, h) * 0.34;
  hudTf(el, `translate(${(Math.sin(a) * R).toFixed(0)}px,${(-Math.cos(a) * R).toFixed(0)}px)`); hudTf(el.firstElementChild, `rotate(${a.toFixed(2)}rad)`);
}
/* What the frame writes on the flight screen is written only when it changes: the same text or transform set again sixty times a second is
   work for nothing (and a style to look at again). The last value is kept on the element itself (`_tf` transform, `_tx` text, `_on` the
   pointer's class, `_cl` the delivery/rescue arrow colour, `_dp` display): each of these is written by these functions only, here, in
   48-tuto.js through pointAt, and in 55-secours.js through hudArrowCls. `hidden` has other writers (the tutorial, this file): it is read
   from the element, never remembered. */
const hudTf = (el, v) => { if (el._tf !== v) { el.style.transform = v; el._tf = v; } };
const hudTx = (el, v) => { if (el._tx !== v) { el.textContent = v; el._tx = v; } };
const hudArrowCls = (el, cl) => { if (el._cl !== cl) { el.classList.toggle('to-drop', cl === 1); el.classList.toggle('to-pick', cl === 2); el._cl = cl; } };
const staticCtx = $('static').getContext('2d'), staticImg = staticCtx.createImageData(160, 90);
function flashStatic(level) { if (!reduceMotion) osd.staticLvl = level; }
function updateHud(dt) {
  if (osd.bannerT > 0 && (osd.bannerT -= dt) <= 0) $('banner').classList.remove('on');
  const st = $('static');
  if (osd.staticLvl > 0.02) {
    osd.staticLvl *= Math.exp(-dt * 2.2); const px = staticImg.data;
    for (let i = 0; i < px.length; i += 4) { const v = Math.random() * 255; px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255; }
    staticCtx.putImageData(staticImg, 0, 0); st.style.opacity = osd.staticLvl.toFixed(2);
  } else if (st.style.opacity !== '0') st.style.opacity = '0';
  { // manual mode & pilot-view replay: both sticks shown live, throttle and yaw on the left, pitch and roll on the right
    const sk = $('sticks'), inRp = game.state === 'replay' && rp.pilot;
    const show = ((game.state === 'play' && proRaw()) || inRp) && settings.craft === 'quad' && drone.state !== 'held';
    if (sk.hidden === show) sk.hidden = !show;
    if (show) {
      const R = 34;
      const sy = inRp ? rp.sticks.yaw : input.yaw;
      const st = inRp ? rp.sticks.thr : (typeof pro !== 'undefined' && pro.radio && pro.thr !== null ? pro.thr * 2 - 1 : input.throttle);
      const sr = inRp ? rp.sticks.roll : input.roll;
      const sp = inRp ? rp.sticks.pitch : input.pitch;
      hudTf($('sb-l'), `translate(${(clamp(sy, -1, 1) * R).toFixed(1)}px,${(-clamp(st, -1, 1) * R).toFixed(1)}px)`);
      hudTf($('sb-r'), `translate(${(clamp(sr, -1, 1) * R).toFixed(1)}px,${(-clamp(sp, -1, 1) * R).toFixed(1)}px)`);
      const thrMax = settings.mode === 'acro' ? G * pro.cfg.twr : G * 2.2;
      hudTx($('sb-thr'), `${Math.round(clamp(drone.thrust / thrMax, 0, 1) * 100)} %`);
    }
  }
  if (!hudLive()) return;
  if (game.state === 'play') touchSync();
  const d = drone, fpv = (game.state === 'replay' ? rp.onboard : viewOf() === 'fpv') && d.state !== 'held', h = window.innerHeight, w = window.innerWidth;
  const car = isCar();
  { const dp = fpv && !car ? '' : 'none', a = $('reticle'), b = $('fpvmark'); if (a._dp !== dp) a.style.display = a._dp = dp; if (b._dp !== dp) b.style.display = b._dp = dp; }      // the cannon's cross, and the dot and horizon of the FPV view (they shared an id, and the second sat in the corner of the screen)
  if (fpv && !car) {                                            // artificial horizon, read from the camera itself
    camera.matrixWorld.extractBasis(_cr, _cu, _cf);
    hudTf($('horizon'), `rotate(${Math.atan2(_cr.y, _cu.y).toFixed(3)}rad) translateY(${(Math.asin(clamp(-_cf.y, -1, 1)) * h / (camera.fov * DEG)).toFixed(1)}px)`);
  }
  const g = world.gates[game.next], unit = world.city ? city.col.S : 1, arrow = $('arrow'), lv = livOn() && liv.zone && liv.order;
  if (secPoint(arrow, d, unit) || arcPoint(arrow, d, unit)) { /* the mission's or the arcade's own target and arrow colour (55-secours.js, 71-arcade.js) */ }
  else {
    hudArrowCls(arrow, !lv ? 0 : liv.state === 'drop' ? 1 : liv.state === 'pick' ? 2 : 0);      // names of their own: `pick` is the menu's start button, and the pointer wore its dark box and pin
    if (lv) pointAt(arrow, liv.zoneAt, `${(liv.zoneAt.distanceTo(d.pos) * unit).toFixed(0)} m`, 3);
    else if (g && !livOn()) { const dist = g.pos.distanceTo(d.pos) * unit; pointAt(arrow, g.pos, dist < 100 ? `${dist.toFixed(1)} m` : `${dist.toFixed(0)} m`, world.city ? 12 : 2.5); } else if (!arrow.hidden) arrow.hidden = true;
  }
  const hunting = dog.state === 'chase' || dog.state === 'crouch' || dog.state === 'jump';
  if (hunting) pointAt($('dogarrow'), _t.set(dog.pos.x, dog.pos.y + 0.4, dog.pos.z), 'chien'); else if (!$('dogarrow').hidden) $('dogarrow').hidden = true;
  if ((osd.t -= dt) > 0) return; osd.t = 0.08;
  const total = world.gates.length, lvOn = livOn();
  const dailyCd = typeof viral !== 'undefined' && viral.daily.active && viral.daily.mode === 'race';
  const timeEl = $('osd-time');
  timeEl.textContent = lvOn ? mmss(liv.clock) : dailyCd ? fmt(viral.daily.timeLeft) : total ? fmt(game.time) : '';
  timeEl.style.color = dailyCd && viral.daily.timeLeft <= 15 ? '#ff3b3b' : dailyCd && viral.daily.timeLeft <= 35 ? '#ffb020' : '';
  $('pips').style.visibility = lvOn ? 'hidden' : '';
  $('osd-gates').innerHTML = secOn() ? secOsd() : arcOn() ? arcOsd() : lvOn ? `Service · <b>${liv.n}</b> livré${liv.n > 1 ? 's' : ''}` : total ? `Porte <b>${Math.min(game.next + 1, total)}</b>/${total}` : car ? 'Balade libre' : 'Vol libre';
  $('osd-mode').textContent = car ? 'Trottinette' : MODE_LABEL[settings.mode];
  $('osd-alt').textContent = car ? (d.drift ? 'Dérapage' : d.turbo ? 'Turbo' : '') : (world.city ? `Alt ${Math.max(0, (d.pos.y - craftR() - groundUnder(d.pos)) * city.col.S).toFixed(0)} m` : `Alt ${Math.max(0, d.pos.y - craftR()).toFixed(1)} m`);
  $('osd-spd').textContent = car ? `${Math.round(Math.abs(d.vF || 0) * (world.city ? city.col.S : 1) * 3.6)} km/h` : `Vit ${d.vel.length().toFixed(1)} m/s`;
  const dd = Math.hypot(d.pos.x - dog.pos.x, d.pos.z - dog.pos.z), el = $('osd-dog'); el.hidden = world.city && !world.monde;
  el.textContent = settings.dogAsleep ? 'Chien · dort pour de bon' : `Chien · ${DOG_LABEL[dog.state]} · ${dd.toFixed(1)} m`;
  el.classList.toggle('hot', dog.state === 'chase' || dog.state === 'crouch' || dog.state === 'jump');
}

/* ------------------------------------------------------------------ main loop */
const STEP = 1 / 120; let last = performance.now(), acc = 0;
function tick(h) {
  if (cine.puppet) return;                     // filming: the craft is posed by hand
  updateDrone(h); checkGate(); updateCannon(h); if (game.state !== 'play') return;
  if (drone.state === 'crash' && drone.t > 0.6 && crashSkip()) respawnDrone();          // a key, a stick or a finger after the crash: off again, without waiting the whole 1.7 s
  iaTick(h);
  if (!world.city || world.monde) updateDog(h); recTick(h); updateDelivery(h); secTick(h); arcTick(h);
  if (!game.running && !drone.landed && world.gates.length) game.running = true;
  if (drone.state === 'fly' && (game.safeT -= h) <= 0 && (isCar() ? drone.grounded : true) && !pointBlocked(drone.pos.x, drone.pos.y, drone.pos.z)) { game.safeT = 1.5; game.safe.copy(drone.pos); game.safeYaw = drone.yaw; game.hasSafe = true; }
  if (game.running) game.time += h;
}
function crashSkip() {
  if (keys.size || touchAxes.lx || touchAxes.ly || touchAxes.rx || touchAxes.ry || touchBtn.hop || touchBtn.boost) return true;
  try { for (const gp of navigator.getGamepads?.() || []) if (gp && gp.buttons.some((b) => b.pressed)) return true; } catch { /* no gamepads here */ }
  return false;
}
/* ?prof=1 : where the time of a frame goes (window.__prof.t, milliseconds summed by stage; n frames), and a handle on the scene to try things live */
const PROF = /[?&]prof=1/.test(location.search) ? (window.__prof = { n: 0, t: {}, calls: 0, tris: 0, renderer, scene, city, camera, world, fx, dist, amb }) : null;
const pf = PROF ? (k, f) => { const a = performance.now(); f(); PROF.t[k] = (PROF.t[k] || 0) + performance.now() - a; } : (k, f) => f();
function afterDraw(cb) {
  try {
    const gl = renderer.getContext();
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) window.setTimeout(poll, 5);
      else { if (sync) gl.deleteSync(sync); window.setTimeout(() => requestAnimationFrame(cb), 80); }
    };
    window.setTimeout(poll, 5);
  } catch { window.setTimeout(() => requestAnimationFrame(cb), 80); }
}
function frame(now) {
  const film = pro.exp && now === pro.exp.now; if (pro.exp && !film) { requestAnimationFrame(frame); return; }      // a film is being written (Pilote Pro): the export steps the frames itself
  if (city.building) { last = now; requestAnimationFrame(frame); return; }      // the first district is being built in slices (buildCityAsync, 07-city.js): nothing runs on, nor draws, a half-built city; the loading screen stays
  if (PROF) { PROF.n++; renderer.info.autoReset = false; PROF.calls = renderer.info.render.calls; PROF.tris = renderer.info.render.triangles; renderer.info.reset(); }
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.1, raw); last = now;   // up to 10 fps the game keeps real time
  if (city.mirror) { const M = city.mirror; M.mesh.visible = !!world.city && fx.quality !== 'low' && camera.position.y < M.y + city.off.y && Math.hypot(camera.position.x - M.x - city.off.x, camera.position.z - M.z - city.off.z) < 32; }
  watchFrameRate(raw); pf('fx', () => { updateCannonFx(dt); if (world.city) animateKiosque(dt); trottFx(dt); });
  if (world.city) {
    pf('facadeLod', () => updateFacadeLod(dt)); pf('streetOsd', () => updateStreetOsd(dt)); pf('ambiance', () => updateAmbiance(dt, now));
    pf('places', () => { updateFete(dt); updateFeu(dt); updateLongchamp(dt); updateVelodrome(dt); updateConcert(dt); updatePort(); vrecFrame(dt); updateTram(dt); updateBateaux(dt); updateLampes(dt); updateBus(dt); updateTrafic(dt); natureFrame(dt); feugFrame(dt); loisFrame(dt); });
    pf('terrasses', () => terrFrame(dt));
    pf('delivery', () => updateDeliveryHud(dt)); pf('districts', () => { districtUpdate(dt); updateTiers(dt); });
  }
  if (game.state === 'play') {
    readInput(dt); acc += dt * (settings.combat ? cannon.timeScale : 1) * (liv.slowT > 0 ? 0.3 : 1); let n = 0;
    pf('physics', () => { while (acc >= STEP && n < 14 && game.state === 'play') { tick(STEP); acc -= STEP; n++; } });
    if (n === 14) acc = 0;
    updateFreestyle(dt); quartierTick(dt);
    const loud = viewOf() === 'fpv' ? 1 : clamp(1.6 / (0.6 + camPos.distanceTo(drone.pos)), 0.25, 1), fly = drone.state === 'fly';
    if (isCar()) setMotorSound(fly ? 0.1 + 0.2 * drone.vel.length() / (CAR.VMAX * carK() / 3.5) + 0.1 * Math.abs(input.throttle) + (drone.turbo ? 0.25 : drone.miniT > 0 ? 0.12 : 0) : 0, fly ? loud * 0.55 : 0, true);
    else setMotorSound(fly ? motorPower() : 0, fly ? loud : 0);
  }
  else if (game.state !== 'replay') setMotorSound(0, 0);              // menu, pause, result, editor's map: the motors and the air are silent whatever opened them (sonSet skips what is already at 0)
  if (game.state === 'replay') {
    updateReplay(dt);
    const fly = drone.state === 'fly' && !rp.paused, dist = camera.position.distanceTo(drone.pos), loud = rp.onboard ? 1 : rp.pilot ? clamp(1.6 / (0.6 + dist), 0.25, 1) : clamp(1.3 / (0.4 + dist / rigScale()), 0.12, 1), rate = 0.55 + 0.45 * rp.slow * rp.speed;
    if (isCar()) setMotorSound(fly ? 0.08 + 0.3 * drone.vel.length() / (CAR.VMAX * carK() / 3.5) : 0, fly ? loud * 0.7 : 0, true, rate);
    else setMotorSound(fly ? motorPower() : 0, fly ? loud : 0, false, rate);
  }
  pf('craft', () => { if (!world.city || world.monde) animateDog(dt); syncDroneMesh(dt); animateGates(dt, now); });
  if (!world.city) droneBlob.position.set(drone.pos.x, 0.014, drone.pos.z);
  pf('sun', () => { if (world.city) { const c = game.state === 'play' || game.state === 'replay' || game.state === 'paused' ? drone.pos : world.spawn.pos; citySun(c.x, c.y, c.z); } });
  pf('camera', () => updateCamera(dt)); pf('ia', () => iaFrame(dt)); pf('hud', () => { updateHud(dt); ventFrame(dt); ecranFrame(dt); bienvTick(dt); tutoTick(dt); secFrame(dt); arcFrame(dt); });
  if (typeof realismeFrame === 'function') pf('realisme', () => realismeFrame(dt, now));
  if (typeof viralFrame === 'function') viralFrame(dt, now);
  spotFrame(dt);                                                         // the spots of free flight (64-spots.js)
  // in FPV the camera sits inside the airframe: stop drawing it but keep its shadow
  ghostDrone(((game.state === 'play' || game.state === 'paused') && viewOf() === 'fpv' && drone.state !== 'held') || (game.state === 'replay' && rp.onboard));      // in « Vue pilote », onboard = the recorded view was FPV
  pf('render', () => renderFrame(dt, now)); if (photo.want) photoTake(); if (clip.on) clipFrame(dt); pf('atterr', () => atterrDraw(dt)); if (rp.film) rpFilmFrame(); relanceDrawn();     // the landing camera goes over the finished frame, after a photo has been taken of it
  if (!film) { if (IS_SOFTWARE_GL) afterDraw(frame); else requestAnimationFrame(frame); }
}
function ghostDrone(on) {
  if (drone.ghost === on) return; drone.ghost = on; drone.group.userData.noAO = on; drone.glow.intensity = on ? 0 : DRONE_GLOW;      // put out, not hidden: a hidden light changes the count of lights, and every program with it (lightsCount, 01d-room.js)
  drone.group.traverse((o) => { if (o.isMesh) { o.material.colorWrite = !on; if (!o.material.transparent && o.material !== drone.surf.bladeMat) o.material.depthWrite = !on; } });
}

/* ------------------------------------------------------------------ wiring and start-up */
$('btn-play').addEventListener('click', () => { if (game.state === 'paused') resumeGame(); else startGame(); });
$('btn-restart').addEventListener('click', startGame);
$('play-libre').addEventListener('click', () => setPlay('libre')); $('play-course').addEventListener('click', () => setPlay('course'));
$('btn-replay').addEventListener('click', startReplay);
$('btn-menu').addEventListener('click', () => openMenu('pause'));
$('btn-cam').addEventListener('click', toggleCam);
$('btn-mode').addEventListener('click', nextMode);
$('mode-mouse').addEventListener('click', () => setMode('mouse'));
$('btn-snd').addEventListener('click', toggleSound);
for (const q of ['auto', 'ultra', 'high', 'medium', 'low']) if ($('q-' + q)) $('q-' + q).addEventListener('click', () => setQualityChoice(q));
$('btn-home').addEventListener('click', goHome); $('btn-help').addEventListener('click', () => bienvOpen(null)); $('btn-share-res').addEventListener('click', shareResult);
$('menu-more').addEventListener('toggle', () => { if (game.state === 'menu') store.set('tarpin-reglages-ouverts', $('menu-more').open ? '1' : ''); });
if (DESKTOP && $('q-ultra')) $('q-ultra').hidden = false;      // « Ultra » only in the desktop build (05-fx.js)
/* the desktop build (Electron): window and quit, through the bridge of desktop/preload.cjs */
if (window.tarpinDesktop) {
  const D = window.tarpinDesktop, fs = $('btn-fullscreen'), qu = $('btn-quit');
  const label = async () => { try { fs.textContent = (await D.isFullscreen()) ? 'Fenêtre' : 'Plein écran'; } catch { /* bridge gone */ } };
  fs.hidden = false; qu.hidden = false; label();
  fs.addEventListener('click', async () => { await D.toggleFullscreen(); setTimeout(label, 300); });
  qu.addEventListener('click', () => D.quit());
  if (D.onSaved) D.onSaved((f) => toast('Enregistré : ' + f));
}
$('craft-quad').addEventListener('click', () => setCraft('quad'));
$('craft-car').addEventListener('click', () => setCraft('car'));
$('btn-dog').addEventListener('click', () => setDogAsleep(!settings.dogAsleep));
$('btn-combat').addEventListener('click', () => setCombat(!settings.combat)); $('btn-liv').addEventListener('click', () => setDelivery(!settings.delivery));
$('btn-street').addEventListener('click', () => setStreetNames(!settings.streetNames));
$('vol').value = String(Math.round(settings.volume * 100)); $('vol-out').textContent = Math.round(settings.volume * 100) + ' %';
$('vol').addEventListener('input', (e) => setVolume(+e.target.value / 100));
$('amb-select').addEventListener('change', (e) => { e.target.blur(); setAmbChoice(e.target.value); });
document.querySelector('.osd-btns').addEventListener('click', (e) => e.target.blur?.());   // keep Space for the throttle
$('mode-assist').addEventListener('click', () => setMode('assist'));
$('mode-manual').addEventListener('click', () => setMode('manual')); $('mode-acro').addEventListener('click', () => setMode('acro'));
$('scan-file').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) loadScanFile(f); e.target.value = ''; });
const retune = (fn) => () => { fn(); rebuildScan(); resetRun(); if (game.state !== 'menu') openMenu('menu'); };
$('sc-flip').addEventListener('click', retune(() => { scan.orient = (scan.orient + 1) % ORIENTS.length; scan.floorAdj = 0; }));
$('sc-up').addEventListener('click', retune(() => { scan.floorAdj += 0.03; }));
$('sc-down').addEventListener('click', retune(() => { scan.floorAdj -= 0.03; }));
$('sc-small').addEventListener('click', retune(() => { scan.scale *= 0.9; scan.floorAdj = 0; }));
$('sc-big').addEventListener('click', retune(() => { scan.scale *= 1.1; scan.floorAdj = 0; }));
$('sc-floor').addEventListener('click', () => { scan.floorMode = (scan.floorMode + 1) % FLOOR_MODES.length; applyFloorMode(); });
$('sc-exit').addEventListener('click', exitScan);
$('level-select').addEventListener('change', (e) => { const v = e.target.value; e.target.blur(); if (v.startsWith('lvl:')) loadBundled(+v.slice(4)); else if (v.startsWith('scan:')) { const r = recents.list[+v.slice(5)]; if (r) loadScanFile(r.file); } else if (v !== 'scan') setLevel(v); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f && game.state !== 'play') loadScanFile(f); });

/* Accueil: leave the flight (a race, a pause, a result) for the home menu, where the places, the circuits and the challenge are */
function goHome() {
  if (clip.on) clipStop(); if (typeof viral !== 'undefined') { viral.daily.active = false; viral.daily.stress = 0; if (viral.daily.ghostMesh) viral.daily.ghostMesh.visible = false; }
  resetRun(); openMenu('menu'); if (store.get('tarpin-reglages-ouverts') === '1') $('menu-more').open = true;
}
/* the time just made, as a message and a link: a circuit of one's own carries its gates, an official course its start */
async function shareResult() {
  if (circIsOn()) { circShare(circ.cur); return; }
  const official = world.city && world.cityId === 'global' && !world.isScan && !isCar(), c = official ? activeOfficialCourse() : null, u = new URL(location.href); u.search = ''; u.hash = '';
  if (c) u.searchParams.set('lieu', c.id === CORNICHE_TOUR.id ? 'velodrome' : 'vieux-port'); else if (world.city) u.searchParams.set('niveau', world.cityId);
  const name = c ? c.title : world.city ? $('kicker').textContent.replace(/^Niveau\s*/, '') : 'le bureau', m = medalFor(game.time), url = u.toString();
  const text = `${fmt(game.time)} sur ${name} en ${isCar() ? 'trottinette' : 'drone'}${m ? ' (' + MEDAL_NAME[m].toLowerCase() + ')' : ''} : à toi de faire mieux sur Tarpin Haut.`;
  if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) { try { await navigator.share({ title: MARQUE, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text + ' ' + url); toast('Temps et lien copiés : collez-les à qui vous voulez'); }
  catch { scanStatus(text + ' ' + url); }
}
function start(saved) {
  if (saved && saved.mode) settings.mode = saved.mode;
  if (saved && saved.cam) settings.cam = saved.cam;
  if (saved && saved.craft) settings.craft = saved.craft;
  initFx(); buildDrone(); buildDog(); buildRoom(LEVEL_BUREAU);
  const q = store.get('drone-bureau-qualite');
  if (q === 'high' || q === 'medium' || q === 'low' || (q === 'ultra' && DESKTOP)) setQuality(q, true); else setQuality(qualityAuto(), false);
  if (store.get('tarpin-reglages-ouverts') === '1') $('menu-more').open = true;
  setPlay(settings.play, true); setMode(settings.mode); setDogAsleep(settings.dogAsleep); setCombat(settings.combat); setDelivery(settings.delivery); setCraft(settings.craft); setStreetNames(settings.streetNames); setMini(settings.mini); setAtterr(settings.atterr);
  Promise.all([recentsLoad(), bundledLoad()]).then(restoreLevel);
  requestAnimationFrame(frame);
}
window.claude?.hot?.snapshot?.(() => ({ mode: settings.mode, cam: settings.cam, craft: settings.craft }));
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
window.__game = { spot, SPOTS, spotFrame, spotHit, spotList, spotCross, teinte, TEINTE, paintGates, succ, succ_, succFrame, succFinish, iaSurf, chrono, chronoFrame, chronoSetPb, chronoRef, chronoReset, rpSetCam, showBanner, rpSetPilot, rpFilm, rpFilmStop, rec, farSea, ia, IA, iaTick, iaFree, iaTrailPush, cine, citySurf, iaPrepare, iaBuildRoute, iaTrainGen, iaStep, iaLap, iaSetN, iaSetLvl, iaParams, iaResult, iaPlace1, iaFrame, iaZones, iaHere, iaSolid, iaCollide, iaJobNeed, STEP, toggleCam, proExport, proBf, proActual, proThr, proPid, proOpen, proClose, proPad, fosd, mini, atterr, ecranAlt, setMini, setAtterr, atterrWanted, miniFrame, fosdFrame, atterrDraw, startReplay, pro, PRO, proRate, proRadio, flyAcro, proWizard, setMode, readInput, voit, trafic, recTick, stopReplay, hasReplay, livAgain, livReplayCam, rp, rec, livFlight, livThrow, districtFirst, districtGoto, districtDrop, districtWalls, districtFar, DISTRICTS, groundUnder, ARCHE, archUnder, archBlocked, archCollide, archFloor, archDeckAt, archPt, collideSphere, pointBlocked, quartier, quartierTick, quartierUi, quartierAdd, QUARTIERS, LIV_PLATS, LIV_MOTS, livDeliver, livNewOrder, vent, VENT, ventPush, ventFrame, ventOn, updateDrone, free, FREE, updateFreestyle, trott, checkGate, finishRun, circ, circDrop, circRun, circEnc, circDec, circUrl, circIsOn, circSync, circBest, fmt, touchBtn, touchSync, touchRelease, openMenu, resumeGame, THREE, LITE, clip, clipToggle, clipStop, trafic, updateTrafic, bus, updateBus, lampes, updateBateaux, boats, BATEAU, updateTram, port, tram, PAQUEBOT, TRAM, lien, lienHere, lienShare, photo, photoAsk, loadUi, watchFrameRate, LIEUX, ruesFind, setAmbChoice, AMBIANCES, FLOCK, amb, FEU, concert, CONCERT, VELO_M, musicStream, camera, audio, depart, departApply, departSpot, departOpen, departRects, setPlay, settings, districtGoto, velo, DISTRICTS, dist, districtUpdate, districtBuild, districtSwap, loadCityData, streetAt, scene, touchAxes, FEU_M, longchamp, liv, LIV, livReset, livNewOrder, setDelivery, updateDelivery, livStreet, pointAt, livThrow, WH, trott, updateFacadeLod, citySurf, collide: collideSphere, sard, fete, feu, FETE, FEU, feuHit, explode, updateFeu, updateFete, audio, initAudio, tick, trott, setAmbiance, setAmbChoice2: setAmbChoice, amb, fx, setQuality, QUALITY, frame, cine, lights, setCombat, cannon, canvas, applyAmbiance, respawnDrone, updateHud, renderer, pointBlocked, camera, scene, readInput, aim, mouse, setCraft, setMode, setDogAsleep, rec, rp, startReplay, stopReplay, seekReplay, updateReplay, replayCamera, game, drone, dog, world, input, keys, scan, settings, fx, lights, startGame, loadScanFile, setLevel, city, recents, readInput, cannon, targets, setCombat, place, startPlacement, applyPlacement, drawPlacement, tick, placeDrone, findPath, navFree, setQuality, camera };
