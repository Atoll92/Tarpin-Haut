/* ------------------------------------------------------------------ placing a second scan by hand
   Automatic matching of two phone scans is unreliable in a place made of white walls. Here the player lays the new
   scan over the current level on a plan view; the result is shown in 3D at once, collisions included, and written
   out as a small text block (one matrix per added scan) from which the merged file can be built. */
const place = { on: false, piece: null, yaw: 0, tx: 0, tz: 0, zoom: 60, cx: 0, cz: 0, drag: null, base: null, pieces: [] };
async function readSplats(file) {
  if (!scan.SPARK) { scan.SPARK = await import(SPARK_URL); scan.spark = new scan.SPARK.SparkRenderer({ renderer }); scene.add(scan.spark); }
  const mesh = new scan.SPARK.SplatMesh({ fileBytes: new Uint8Array(await file.arrayBuffer()), fileName: file.name }); await mesh.initialized;
  let total = 0; mesh.forEachSplat(() => { total++; }); if (!total) throw new Error('aucun point lisible dans ce fichier');
  const stride = Math.max(1, Math.ceil(total / 1.5e6)), cap = Math.ceil(total / stride), pts = new Float32Array(cap * 3), cols = new Uint8Array(cap * 3), ext = new Float32Array(cap * 6), alp = new Uint8Array(cap); let n = 0;
  mesh.forEachSplat((i, c, sc, q, opacity, color) => {
    if (i % stride || opacity < 0.2 || n >= cap || Math.max(sc.x, sc.y, sc.z) > 0.6) return;
    pts[n * 3] = c.x; pts[n * 3 + 1] = c.y; pts[n * 3 + 2] = c.z; alp[n] = clamp(opacity, 0, 1) * 255;
    cols[n * 3] = clamp(color.r, 0, 1) * 255; cols[n * 3 + 1] = clamp(color.g, 0, 1) * 255; cols[n * 3 + 2] = clamp(color.b, 0, 1) * 255;
    const x = q.x, y = q.y, z = q.z, w = q.w, col = [[1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]];
    const sg = [sc.x, sc.y, sc.z], lo = sg[0] <= sg[1] && sg[0] <= sg[2] ? 0 : sg[1] <= sg[2] ? 1 : 2, a1 = (lo + 1) % 3, a2 = (lo + 2) % 3, o = n * 6;
    for (let k = 0; k < 3; k++) { ext[o + k] = col[a1][k] * sg[a1]; ext[o + 3 + k] = col[a2][k] * sg[a2]; }
    n++;
  });
  if (n < 500) throw new Error('trop peu de points opaques dans ce scan');
  return { mesh, name: file.name, pts, cols, ext, alp, n };
}
/* Points between knee and head height, seen from above: walls and furniture, without floor or ceiling. */
function planPoints(pts, cols, n, toGame, floor, max) {
  const step = Math.max(1, Math.ceil(n / max)), xs = [], zs = [], cs = [], v = new V3();
  for (let i = 0; i < n; i += step) {
    v.set(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]); if (toGame) v.applyMatrix4(toGame); else v.y -= floor;
    if (v.y < 0.35 || v.y > 1.9) continue;
    xs.push(v.x); zs.push(v.z); cs.push(cols[i * 3], cols[i * 3 + 1], cols[i * 3 + 2]);
  }
  return { x: Float32Array.from(xs), z: Float32Array.from(zs), c: Uint8Array.from(cs) };
}
function floorOf(pts, alp, n) {                                   // lowest strong horizontal layer, as for a level
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { const y = pts[i * 3 + 1]; if (Math.abs(y) < 30) { if (y < lo) lo = y; if (y > hi) hi = y; } }
  const bin = 0.04, nb = Math.max(3, Math.ceil((hi - lo) / bin) + 1), h = new Float32Array(nb); for (let i = 0; i < n; i++) { const y = pts[i * 3 + 1]; if (Math.abs(y) < 30) h[Math.floor((y - lo) / bin)] += alp[i]; }
  const s = new Float32Array(nb); let peak = 0; for (let i = 1; i < nb - 1; i++) { s[i] = 0.25 * h[i - 1] + 0.5 * h[i] + 0.25 * h[i + 1]; if (s[i] > peak) peak = s[i]; }
  for (let i = 1; i < nb - 1; i++) if (s[i] >= 0.22 * peak && s[i] >= s[i - 1] && s[i] >= s[i + 1]) return lo + (i + 0.5) * bin;
  return lo;
}
async function startPlacement(file) {
  if (!world.isScan || !scan.mesh) { scanStatus("Chargez d'abord le niveau de base (un scan), puis ajoutez-en un autre."); return; }
  try {
    scanStatus(`Lecture de ${file.name}…`); const p = await readSplats(file); p.floor = floorOf(p.pts, p.alp, p.n); p.plan = planPoints(p.pts, p.cols, p.n, null, p.floor, 70000);
    scan.mesh.updateMatrixWorld(true); place.base = planPoints(scan.pts, scan.cols, scan.n, scan.mesh.matrixWorld, 0, 110000);
    let mx = 0, mz = 0; for (let i = 0; i < p.plan.x.length; i++) { mx += p.plan.x[i]; mz += p.plan.z[i]; } mx /= Math.max(1, p.plan.x.length); mz /= Math.max(1, p.plan.z.length);
    Object.assign(place, { on: true, piece: p, yaw: 0, tx: world.bounds.max.x + 2 - mx, tz: -mz, cx: world.bounds.max.x * 0.5 + 1, cz: 0, zoom: Math.min(window.innerWidth / (world.bounds.max.x * 2 + 14), window.innerHeight / 16), drag: null });
    $('place').hidden = false; $('menu').hidden = true; scanStatus(''); drawPlacement();
  } catch (err) { console.error(err); scanStatus(`Ce scan n'a pas pu être ajouté (${err && err.message ? err.message : err}).`); }
}
function drawPlacement() {
  if (!place.on) return;
  const cv = $('place-map'), dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0b0e12'; g.fillRect(0, 0, W, H);
  const Z = place.zoom, ox = W / 2 - place.cx * Z, oz = H / 2 - place.cz * Z, sz = Math.max(2, Z * 0.05);
  g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1; g.beginPath();                                   // one-metre grid
  for (let m = Math.floor(-ox / Z); m <= (W - ox) / Z; m++) { g.moveTo(ox + m * Z, 0); g.lineTo(ox + m * Z, H); } for (let m = Math.floor(-oz / Z); m <= (H - oz) / Z; m++) { g.moveTo(0, oz + m * Z); g.lineTo(W, oz + m * Z); } g.stroke();
  const b = place.base; for (let i = 0; i < b.x.length; i++) { g.fillStyle = `rgb(${b.c[i * 3] * 0.7 + 40 | 0},${b.c[i * 3 + 1] * 0.7 + 50 | 0},${b.c[i * 3 + 2] * 0.7 + 66 | 0})`; g.fillRect(ox + b.x[i] * Z, oz + b.z[i] * Z, sz, sz); }
  const p = place.piece.plan, c = Math.cos(place.yaw), s = Math.sin(place.yaw);
  for (let i = 0; i < p.x.length; i++) { g.fillStyle = `rgb(${p.c[i * 3] * 0.5 + 127 | 0},${p.c[i * 3 + 1] * 0.5 + 61 | 0},${p.c[i * 3 + 2] * 0.5 + 13 | 0})`; g.fillRect(ox + (c * p.x[i] + s * p.z[i] + place.tx) * Z, oz + (-s * p.x[i] + c * p.z[i] + place.tz) * Z, sz, sz); }
  $('place-info').textContent = `${place.piece.name} · rotation ${((place.yaw / DEG) % 360).toFixed(1)}° · décalage ${place.tx.toFixed(2)} m, ${place.tz.toFixed(2)} m · 1 carreau = 1 m`;
}
function endPlacement() { place.on = false; place.piece = null; $('place').hidden = true; openMenu('menu'); }
function clearPieces() { for (const p of place.pieces) { scene.remove(p.mesh); p.mesh.dispose?.(); } place.pieces.length = 0; const o = $('place-out'); if (o) { o.hidden = true; o.value = ''; } }
function syncPieces() {                                             // added scans follow the base scan when the level is re-aligned
  if (!scan.mesh || !place.pieces.length) return; scan.mesh.updateMatrixWorld(true);
  for (const p of place.pieces) { p.mesh.matrixAutoUpdate = false; p.mesh.matrix.multiplyMatrices(scan.mesh.matrixWorld, p.L); p.mesh.matrixWorldNeedsUpdate = true; }
}
function applyPlacement() {
  const p = place.piece; if (!p) return; scan.mesh.updateMatrixWorld(true);
  const T = new THREE.Matrix4().makeRotationY(place.yaw).setPosition(place.tx, -p.floor, place.tz), L = new THREE.Matrix4().copy(scan.mesh.matrixWorld).invert().multiply(T), R = new THREE.Matrix3().setFromMatrix4(L);
  const n0 = scan.n, n = n0 + p.n, pts = new Float32Array(n * 3), cols = new Uint8Array(n * 3), ext = new Float32Array(n * 6), alp = new Uint8Array(n), v = new V3();
  pts.set(scan.pts.subarray(0, n0 * 3)); cols.set(scan.cols.subarray(0, n0 * 3)); ext.set(scan.ext.subarray(0, n0 * 6)); alp.set(scan.alp.subarray(0, n0)); cols.set(p.cols.subarray(0, p.n * 3), n0 * 3); alp.set(p.alp.subarray(0, p.n), n0);
  for (let i = 0; i < p.n; i++) {
    v.set(p.pts[i * 3], p.pts[i * 3 + 1], p.pts[i * 3 + 2]).applyMatrix4(L); pts.set([v.x, v.y, v.z], (n0 + i) * 3);
    for (const o of [0, 3]) { v.set(p.ext[i * 6 + o], p.ext[i * 6 + o + 1], p.ext[i * 6 + o + 2]).applyMatrix3(R); ext.set([v.x, v.y, v.z], (n0 + i) * 6 + o); }
  }
  Object.assign(scan, { pts, cols, ext, alp, n }); scene.add(p.mesh); place.pieces.push({ mesh: p.mesh, name: p.name, L, yawDeg: +(place.yaw / DEG).toFixed(2), tx: +place.tx.toFixed(3), tz: +place.tz.toFixed(3) });
  place.on = false; place.piece = null; $('place').hidden = true;
  rebuildScan(); resetRun(); openMenu('menu');
  const out = $('place-out'); out.hidden = false; out.value = JSON.stringify({ base: scan.name, pieces: place.pieces.map((q) => ({ name: q.name, yawDeg: q.yawDeg, tx: q.tx, tz: q.tz, matrix: q.L.elements.map((e) => +e.toFixed(5)) })) });
  scanStatus(`${place.pieces.length} scan${place.pieces.length > 1 ? 's' : ''} ajouté${place.pieces.length > 1 ? 's' : ''} au niveau, ${world.gateList.length} portes placées. Le placement est écrit dans le cadre ci-dessous.`);
}
{ // interaction
  const cv = $('place-map');
  cv.addEventListener('pointerdown', (e) => { if (!place.on) return; cv.setPointerCapture(e.pointerId); place.drag = { x: e.clientX, y: e.clientY, view: e.button !== 0 || e.shiftKey }; });
  cv.addEventListener('pointermove', (e) => { const d = place.drag; if (!place.on || !d) return; const dx = (e.clientX - d.x) / place.zoom, dz = (e.clientY - d.y) / place.zoom; d.x = e.clientX; d.y = e.clientY; if (d.view) { place.cx -= dx; place.cz -= dz; } else { place.tx += dx; place.tz += dz; } drawPlacement(); });
  for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, () => { place.drag = null; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => { if (!place.on) return; e.preventDefault(); place.zoom = clamp(place.zoom * Math.exp(-e.deltaY * 0.0015), 8, 600); drawPlacement(); }, { passive: false });
  const turn = (deg) => {                                           // turn the piece about the middle of the view, so what is on screen stays on screen
    const a = deg * DEG, c = Math.cos(a), s = Math.sin(a), rx = place.tx - place.cx, rz = place.tz - place.cz; place.tx = place.cx + c * rx + s * rz; place.tz = place.cz - s * rx + c * rz; place.yaw += a; drawPlacement();
  };
  window.addEventListener('keydown', (e) => {
    if (!place.on) return; const fine = e.shiftKey, k = e.code; let used = true;
    if (k === 'KeyA' || k === 'KeyQ') turn(fine ? 0.2 : 1); else if (k === 'KeyD' || k === 'KeyE') turn(fine ? -0.2 : -1);
    else if (k === 'ArrowLeft') place.tx -= fine ? 0.1 : 0.02; else if (k === 'ArrowRight') place.tx += fine ? 0.1 : 0.02; else if (k === 'ArrowUp') place.tz -= fine ? 0.1 : 0.02; else if (k === 'ArrowDown') place.tz += fine ? 0.1 : 0.02;
    else if (k === 'Enter') applyPlacement(); else if (k === 'Escape') endPlacement(); else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); drawPlacement(); }
  }, true);
  $('pl-l90').addEventListener('click', () => turn(90)); $('pl-r90').addEventListener('click', () => turn(-90));
  $('pl-ok').addEventListener('click', applyPlacement); $('pl-cancel').addEventListener('click', endPlacement);
  $('add-file').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) startPlacement(f); e.target.value = ''; });
  $('place-out').addEventListener('focus', (e) => e.target.select());
  window.addEventListener('resize', drawPlacement);
}
