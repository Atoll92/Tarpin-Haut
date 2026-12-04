/* ------------------------------------------------------------------ the start: in free roam the player says where the flight begins
   A full-screen map of the level (its aerial photo, levels/maps/<level>.webp) on which a tap picks the place. The start is set on the
   nearest street (or the nearest free, dry ground), in whichever district it falls: that district is fetched and made the active one
   before take-off. The choice is kept per level. A course always starts at the level's own start. */
const MAPS = { global: { src: 'levels/maps/global.webp', box: [-1025, -737.5, 437.5, 2925] }, bb: { src: 'levels/maps/bb.webp' }, marseille: { src: 'levels/maps/marseille.webp' } };
const depart = { at: null, want: null, label: '', busy: false, token: 0, home: new V3(), homeYaw: 0, img: null, imgFor: '', imgFail: false, pick: null, view: { x: 0, z: 0, k: 1 }, ptr: new Map(), moved: false, pinch: 0, open: false };
const departKey = () => 'drone-bureau-depart-' + world.cityId;
function departSaved() { try { const p = JSON.parse(store.get(departKey()) || 'null'); return p && Number.isFinite(p.x) && Number.isFinite(p.z) ? { x: p.x, z: p.z } : null; } catch { return null; } }
const departOk = () => world.city && !world.monde && !!MAPS[world.cityId] && !!city.data;
/* the rectangles one can play in (level axes, game units): every district of the level, built or not */
function departRects() {
  if (dist.list) return dist.list.flatMap((d, i) => districtRects(d, i));
  const H = city.data.head, g = H.half / H.S; return [H.box || [-g, -g, g, g], ...(H.boxes || (H.box2 ? [H.box2] : []))];
}
function departBox() { const m = MAPS[world.cityId]; if (m && m.box) return m.box; const H = (dist.list ? dist.list[0].data || city.data : city.data).head, g = H.half / H.S; return [-g, -g, g, g]; }
const departIn = (x, z, pad = 3) => departRects().some((r) => x > r[0] + pad && x < r[2] - pad && z > r[1] + pad && z < r[3] - pad);
function departHome() { depart.home.copy(world.spawn.pos); depart.homeYaw = world.spawn.yaw; depart.at = null; depart.want = null; depart.label = ''; depart.token++; depart.busy = false; }
function departLeave() { depart.token++; depart.busy = false; depart.at = null; depart.want = null; if (depart.open) departClose(); }
/* Where to put the craft down near (x, z), in the active district: on the nearest street within 80 m, facing along it; failing that the nearest
   ground that is dry and free of walls within 240 m. Null when there is none (open sea). */
function departSpot(x, z) {
  const H = city.data.head, S = H.S, o = city.off, sea = (0.4 - H.alt0) / S + o.y, R = departRects();
  const free = (px, pz) => { if (!R.some((r) => px > r[0] + 2 && px < r[2] - 2 && pz > r[1] + 2 && pz < r[3] - 2)) return false; const g = world.groundAt(px, pz); return g > sea && !pointBlocked(px, g + 0.4, pz) && !pointBlocked(px, g + 1.2, pz); };
  let best = (80 / S) ** 2, hit = null; const lx = x - o.x, lz = z - o.z;
  for (const r of H.roads || []) for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue;
    const t = clamp(((lx - a[0]) * dx + (lz - a[1]) * dz) / l2, 0, 1), px = a[0] + dx * t, pz = a[1] + dz * t, d2 = (px - lx) ** 2 + (pz - lz) ** 2;
    if (d2 < best && free(px + o.x, pz + o.z)) { best = d2; hit = { x: px + o.x, z: pz + o.z, yaw: Math.atan2(-dx, -dz) }; }
  }
  if (hit) return hit;
  for (let r = 0; r <= 240 / S; r += 0.75) { const n = r ? Math.ceil(r * 6) : 1; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (free(px, pz)) return { x: px, z: pz, yaw: 0 }; } }
  return null;
}
/* Make pt (level axes) the start of the flight, or the level's own start when pt is null. The craft is set down there and the menu shows the place. */
async function departApply(pt) {
  if (!departOk()) return false;
  const id = world.cityId, tk = ++depart.token, live = () => tk === depart.token && world.city && world.cityId === id; let L = dist.list, missed = false; depart.busy = true; depart.want = pt; departUi();
  try {
    let j = 0; if (pt && L) { j = L.findIndex((d, i) => districtRects(d, i).some((r) => pt.x > r[0] + 3 && pt.x < r[2] - 3 && pt.z > r[1] + 3 && pt.z < r[3] - 3)); if (j < 0) { pt = null; j = 0; missed = true; } }
    if (pt && !L && !departIn(pt.x, pt.z)) { pt = null; missed = true; }
    if (L && j !== dist.cur) { scanStatus('Chargement du quartier ' + L[j].name + '…'); const far = !L[j].data; if (far) loadBegin(L[j].name.split(' · ')[0]); try { await districtGoto(j); } finally { if (far) loadEnd(); } if (!live()) return false; }
    const s = pt && departSpot(pt.x, pt.z);
    if (pt && !s) { missed = true; if (L && dist.cur !== 0) { await districtGoto(0); if (!live()) return false; } }
    if (s) { world.spawn.pos.set(s.x, world.groundAt(s.x, s.z), s.z); world.spawn.yaw = s.yaw; depart.at = { x: s.x, z: s.z }; const o = city.off, st = streetAt(s.x - o.x, s.z - o.z); depart.label = [st, L ? L[dist.cur].name : ''].filter(Boolean).join(' · '); }
    else { world.spawn.pos.copy(depart.home); world.spawn.yaw = depart.homeYaw; depart.at = null; depart.label = ''; }
    scanStatus(missed ? "Pas de sol ferme près du point choisi : départ au point d'origine." : ''); if (missed && freeRoam()) store.set(departKey(), ''); circAim();
    if (game.state !== 'play' && game.state !== 'replay') { resetRun(); game.orbit = 0; }
    return !missed;
  } catch (e) { console.error(e); if (live()) scanStatus(`Le départ choisi n'a pas pu être chargé (${e.message}).`); return false; }
  finally { if (tk === depart.token) { depart.busy = false; departUi(); } }
}
/* after a level opens, or the way of playing changes: the saved start in free roam, the level's own on a course */
function departSync() {
  if (!departOk()) { departUi(); return; }
  const want = freeRoam() ? departSaved() : circStart();
  if (!want && !depart.at && (!dist.list || dist.cur === 0)) { departUi(); return; }
  return departApply(want);
}
function departUi() {
  const b = $('btn-start'), ok = departOk() && freeRoam() && game.menuKind !== 'pause'; b.hidden = !ok;
  $('start-label').textContent = depart.busy ? 'Départ : chargement du quartier…' : depart.at ? 'Départ : ' + (depart.label || 'point choisi') : "Départ : point d'origine";
  $('btn-play').disabled = depart.busy; $('btn-share').hidden = !departOk() || depart.busy;
}

/* ---- the map */
function departFit() { const cv = $('sm-canvas'), B = departBox(), w = cv.clientWidth, h = Math.max(120, cv.clientHeight - 120); depart.fit = Math.min(w / (B[2] - B[0]), h / (B[3] - B[1])) * 0.96; return depart.fit; }
function departClampView() { const V = depart.view, B = departBox(); V.k = clamp(V.k, depart.fit * 0.85, Math.max(depart.fit * 2, 6)); V.x = clamp(V.x, B[0], B[2]); V.z = clamp(V.z, B[1], B[3]); }
function departOpen() {
  if (!departOk() || depart.busy) return; const id = world.cityId, m = MAPS[id]; depart.open = true; $('startmap').hidden = false;
  const B = departBox(), V = depart.view; departFit(); V.k = depart.fit; V.x = (B[0] + B[2]) / 2; V.z = (B[1] + B[3]) / 2 + 60 / V.k;
  depart.pick = depart.at ? { ...depart.at } : null; departInfo(); ruesLoad();
  if (depart.imgFor !== id) { depart.img = null; depart.imgFor = id; depart.imgFail = false; const im = new Image(); if (ASSETS_BASE) im.crossOrigin = 'anonymous'; im.onload = () => { if (depart.imgFor === id) { depart.img = im; departDraw(); } }; im.onerror = () => { if (depart.imgFor === id) { depart.imgFail = true; departDraw(); } }; im.src = assetUrl(m.src); }
  departDraw(); $('sm-ok').focus?.();
}
function departClose() { depart.open = false; depart.ptr.clear(); $('startmap').hidden = true; $('btn-start').focus?.(); }
function departInfo(note) {
  const p = depart.pick, L = dist.list; let t = note || '';
  if (!t && p) { const d = L && L.find((q, i) => districtRects(q, i).some((r) => p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3])); t = (d ? d.name + ' · ' : '') + 'point choisi : « Partir d\'ici » pour valider'; }
  $('sm-info').textContent = t || "Départ actuel : point d'origine (anneau blanc)"; $('sm-ok').disabled = !p;
}
function departDraw() {
  if (!depart.open) return; const cv = $('sm-canvas'), dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'), V = depart.view, B = departBox(), X = (x) => (x - V.x) * V.k + w / 2, Z = (z) => (z - V.z) * V.k + h / 2, R = departRects();
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0b0e12'; g.fillRect(0, 0, w, h);
  if (depart.img) { g.imageSmoothingQuality = 'high'; g.drawImage(depart.img, X(B[0]), Z(B[1]), (B[2] - B[0]) * V.k, (B[3] - B[1]) * V.k); }
  else { g.fillStyle = '#16242f'; g.fillRect(X(B[0]), Z(B[1]), (B[2] - B[0]) * V.k, (B[3] - B[1]) * V.k); g.fillStyle = '#9fb2bf'; g.font = '14px Barlow, sans-serif'; g.textAlign = 'center'; g.fillText(depart.imgFail ? 'Photo de la carte indisponible : les zones jouables restent cliquables' : 'Chargement de la carte…', w / 2, 40); }
  g.beginPath(); g.rect(0, 0, w, h); for (const r of R) g.rect(X(r[0]), Z(r[1]), (r[2] - r[0]) * V.k, (r[3] - r[1]) * V.k); g.fillStyle = 'rgba(8,14,20,.66)'; g.fill('evenodd');       // what cannot be played is dimmed
  if (dist.list) {                                                                                                                           // the districts: a thin frame and their names
    g.lineWidth = 1; g.strokeStyle = 'rgba(243,239,228,.5)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 13px Barlow, sans-serif';
    dist.list.forEach((d, i) => { const rs = districtRects(d, i); for (const r of rs) g.strokeRect(X(r[0]) + 0.5, Z(r[1]) + 0.5, (r[2] - r[0]) * V.k, (r[3] - r[1]) * V.k);
      const r = rs[0], cw = (r[2] - r[0]) * V.k, words = d.name.split(' · '), fits = words.every((s) => g.measureText(s).width < cw - 8); if (!fits) return;
      words.forEach((s, k) => { const y = Z((r[1] + r[3]) / 2) + (k - (words.length - 1) / 2) * 16; g.lineWidth = 3; g.strokeStyle = 'rgba(8,14,20,.75)'; g.strokeText(s, X((r[0] + r[2]) / 2), y); g.fillStyle = '#f3efe4'; g.fillText(s, X((r[0] + r[2]) / 2), y); }); g.lineWidth = 1; g.strokeStyle = 'rgba(243,239,228,.5)'; });
  } else { g.lineWidth = 1; g.strokeStyle = 'rgba(243,239,228,.5)'; for (const r of R) g.strokeRect(X(r[0]) + 0.5, Z(r[1]) + 0.5, (r[2] - r[0]) * V.k, (r[3] - r[1]) * V.k); }
  const hx = X(depart.home.x), hz = Z(depart.home.z); g.lineWidth = 2.5; g.strokeStyle = '#0b0e12'; g.beginPath(); g.arc(hx, hz, 8, 0, 6.2832); g.stroke(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(hx, hz, 7, 0, 6.2832); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(hx, hz, 2, 0, 6.2832); g.fill();
  const p = depart.pick; if (p) { const px = X(p.x), pz = Z(p.z); g.fillStyle = '#ff7a1a'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(px, pz); g.bezierCurveTo(px - 14, pz - 16, px - 10, pz - 32, px, pz - 32); g.bezierCurveTo(px + 10, pz - 32, px + 14, pz - 16, px, pz); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(px, pz - 21, 4, 0, 6.2832); g.fill(); }
}
function departZoom(f, cx, cy) { const cv = $('sm-canvas'), V = depart.view, w = cv.clientWidth, h = cv.clientHeight, ax = cx === undefined ? w / 2 : cx, ay = cy === undefined ? h / 2 : cy, wx = V.x + (ax - w / 2) / V.k, wz = V.z + (ay - h / 2) / V.k; V.k *= f; departClampView(); V.x = wx - (ax - w / 2) / V.k; V.z = wz - (ay - h / 2) / V.k; departClampView(); departDraw(); }
{
  const cv = $('sm-canvas'), P = depart.ptr, at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, spread = () => { const [a, b] = [...P.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture?.(e.pointerId); const p = at(e); P.set(e.pointerId, [p[0], p[1], p[0], p[1]]); if (P.size === 1) depart.moved = false; else { depart.moved = true; depart.pinch = spread(); } });
  cv.addEventListener('pointermove', (e) => { const q = P.get(e.pointerId); if (!q) return; const p = at(e), dx = p[0] - q[0], dy = p[1] - q[1]; q[0] = p[0]; q[1] = p[1];
    if (P.size === 1) { if (!depart.moved && Math.hypot(p[0] - q[2], p[1] - q[3]) < 7) return; depart.moved = true; depart.view.x -= dx / depart.view.k; depart.view.z -= dy / depart.view.k; departClampView(); departDraw(); }
    else if (P.size === 2) { const s = spread(), [a, b] = [...P.values()]; if (depart.pinch > 0 && s > 0) departZoom(s / depart.pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); depart.pinch = s; } });
  const up = (e) => { const q = P.get(e.pointerId); if (!q) return; P.delete(e.pointerId); if (e.type === 'pointercancel' || depart.moved || P.size) return;
    const V = depart.view, x = V.x + (q[0] - cv.clientWidth / 2) / V.k, z = V.z + (q[1] - cv.clientHeight / 2) / V.k;
    if (departIn(x, z)) { depart.pick = { x, z }; departInfo(); } else departInfo('Hors de la zone jouable : choisissez un point dans la partie claire de la carte');
    departDraw(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const p = at(e); departZoom(Math.exp(-e.deltaY * 0.0015), p[0], p[1]); }, { passive: false });
  $('sm-in').addEventListener('click', () => departZoom(1.5)); $('sm-out').addEventListener('click', () => departZoom(1 / 1.5));
  $('sm-cancel').addEventListener('click', departClose);
  $('sm-home').addEventListener('click', () => { store.set(departKey(), ''); departClose(); departApply(null); });
  $('sm-ok').addEventListener('click', () => { const p = depart.pick; if (!p) return; store.set(departKey(), JSON.stringify({ x: +p.x.toFixed(2), z: +p.z.toFixed(2) })); departClose(); departApply(p); });
  $('startmap').addEventListener('keydown', (e) => { if (e.code === 'Escape') { e.stopPropagation(); departClose(); } });
  $('btn-start').addEventListener('click', departOpen);
  window.addEventListener('resize', () => { if (depart.open) { departFit(); departClampView(); departDraw(); } });
}
