/* ------------------------------------------------------------------ what the pilot reads in flight: the FPV screen of the acro mode, a mini-map, a landing camera
   - The FPV screen (`fosd`): in acro the corners of the usual display give way to what an FPV pilot's goggles show: the mode and the
     battery top left, the clock and the gate top centre, a compass tape, the true horizon between two side bars, the two sticks at the bottom. Mode, altitude and speed stay where they
     always are, bottom right. Drawn on one canvas over the view.
   - The mini-map (`mini`, key I, a switch in the menu): a disc, the craft at its centre and the way it points at the top. Over a city it
     is the level's aerial photo (the one of the start map), wider the higher one flies; in a room, the walls. Gates, the delivery to
     make and the start are marked, pushed to the rim when they are off the disc.
   - The landing camera (`atterr`, key U, a switch in the menu): a second view straight down from under the craft, shown by itself when
     it comes down slowly near the ground and gone once it has landed or left. It is drawn into a corner of the same canvas after the
     frame (the scene a second time, shadows not redone), so it costs frames only while it shows. Not on the scooter. */
const fosd = { cv: null, g: null, on: false, air: 0, used: 0, volt: 16.8, w: 0, h: 0 };
const mini = { cv: null, g: null, img: null, imgFor: '', rad: 300, t: 0 };
const atterr = { cam: new THREE.PerspectiveCamera(80, 1, 0.02, 4000), on: false, down: 0, box: [0, 0, 0], h: 0 };
settings.mini = (store.get('drone-bureau-minicarte') || (window.matchMedia?.('(pointer: coarse)').matches ? 'non' : 'oui')) === 'oui';
settings.atterr = (store.get('drone-bureau-atterrissage') || (window.matchMedia?.('(pointer: coarse)').matches ? 'non' : 'oui')) === 'oui';      // both are off at first on a phone: the screen is small and the second view costs frames
GAME_KEYS.add('KeyI'); GAME_KEYS.add('KeyU');
const ecranUnit = () => (world.city && city.col ? city.col.S : 1);                                   // metres in a game unit
/* height of the craft over what lies under it (ground, roof, deck of a bridge), in game units */
function ecranAlt() { const d = drone, y = d.pos.y - craftR(); if (!world.city || !world.groundAt) return Math.max(0, y); const s = world.surfAt ? world.surfAt(d.pos.x, d.pos.z) : -1e9, g = groundUnder(d.pos); return Math.max(0, y - (s <= y + 0.05 ? Math.max(s, g) : g)); }
function setMini(on) { settings.mini = on; store.set('drone-bureau-minicarte', on ? 'oui' : 'non'); const b = $('btn-mini'); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Mini-carte : affichée' : 'Mini-carte : masquée'; }
function setAtterr(on) { settings.atterr = on; store.set('drone-bureau-atterrissage', on ? 'oui' : 'non'); const b = $('btn-atterr'); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Caméra d\'atterrissage : automatique' : 'Caméra d\'atterrissage : coupée'; if (!on) atterr.on = false; }
$('btn-mini').addEventListener('click', () => setMini(!settings.mini)); $('btn-atterr').addEventListener('click', () => setAtterr(!settings.atterr));
window.addEventListener('keydown', (e) => {
  if (game.state !== 'play' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyI') { setMini(!settings.mini); toast(settings.mini ? 'Mini-carte affichée' : 'Mini-carte masquée'); }
  else if (e.code === 'KeyU' && !isCar()) { setAtterr(!settings.atterr); toast(settings.atterr ? 'Caméra d\'atterrissage : elle paraît seule en descente près du sol' : 'Caméra d\'atterrissage coupée'); }
});

/* ---- the FPV screen of the acro mode */
function fosdText(g, t, x, y, size, align = 'left', col = '#fff') {
  g.font = `${size.toFixed(1)}px "Share Tech Mono", ui-monospace, Menlo, Consolas, monospace`; g.textAlign = align; g.textBaseline = 'middle';
  g.lineWidth = Math.max(2, size * 0.16); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y);
}
const fosdClock = (t) => { const m = Math.floor(t / 60), s = Math.floor(t % 60), ms = Math.floor((t * 1000) % 1000); return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(ms).padStart(3, '0')}`; };
function fosdFrame(dt) {
  const d = drone, on = hudLive() && settings.craft === 'quad' && settings.mode === 'acro' && d.state !== 'held', O = $('osd');
  if (on !== fosd.on) { fosd.on = on; O.classList.toggle('fpv', on); $('fosd').hidden = !on; }
  if (!on) return;
  const cv = fosd.cv || (fosd.cv = $('fosd')), W = window.innerWidth, H = window.innerHeight, dpr = Math.min(1.5, window.devicePixelRatio || 1);
  if (fosd.w !== Math.round(W * dpr) || fosd.h !== Math.round(H * dpr)) { fosd.w = cv.width = Math.round(W * dpr); fosd.h = cv.height = Math.round(H * dpr); fosd.g = cv.getContext('2d'); }
  const g = fosd.g, u = clamp(Math.min(H / 720, W / 900), 0.62, 1.7), cx = W / 2, cy = H / 2, unit = ecranUnit();
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  // the battery: the pack of the acro model (45-acro.js) when it is on, its voltage under load, what has been drawn; otherwise a gauge only read
  const thr = clamp(d.thrust / (G * pro.cfg.twr), 0, 1), batt = pro.cfg.batt && game.state !== 'replay', Q = acroQuad(); if (d.landed && d.thrust < 0.5) { if (fosd.air > 20) { fosd.used = 0; fosd.air = 0; } } else fosd.air += dt;
  if (batt) { fosd.used = 1 - acro.soc; fosd.volt = damp(fosd.volt, acro.volt, 12, dt); } else { fosd.used = Math.min(1, fosd.used + (d.landed && d.thrust < 0.5 ? 0 : dt * (0.12 + 0.88 * thr * thr) / 150)); fosd.volt = damp(fosd.volt, Q.cells * (4.2 - 0.6 * fosd.used) - Q.cells * 0.27 * thr, 3, dt); }
  // top left: the mode in its box, the battery
  { const x = 22 * u, y = 34 * u, bw = 78 * u, bh = 30 * u; g.lineWidth = 2 * u; g.strokeStyle = 'rgba(0,0,0,.6)'; g.strokeRect(x - 1, y - bh / 2 - 1, bw + 2, bh + 2); g.strokeStyle = '#fff'; g.beginPath(); g.roundRect(x, y - bh / 2, bw, bh, 9 * u); g.stroke();
    fosdText(g, 'ACRO', x + bw / 2, y + u, 20 * u, 'center'); const low = fosd.volt < Q.cells * 3.5; fosdText(g, `${fosd.volt.toFixed(1)}V`, x + bw + 18 * u, y + u, 17 * u, 'left', low ? '#ff5a4a' : '#fff');
    if (batt) fosdText(g, `${Math.round(acro.mah)} mAh  ${acro.amp.toFixed(1)} A`, x, y + 30 * u, 14 * u, 'left');
    const bx = x + bw + 76 * u; g.strokeStyle = '#fff'; g.lineWidth = 1.5 * u; g.strokeRect(bx, y - 7 * u, 26 * u, 14 * u); g.fillStyle = low ? '#ff5a4a' : '#fff'; g.fillRect(bx + 26 * u, y - 3 * u, 2.5 * u, 6 * u); g.fillRect(bx + 2 * u, y - 5 * u, 22 * u * clamp(1 - fosd.used, 0.04, 1), 10 * u); }
  // top centre: the clock of the course (or of the flight), the gate and the time since the last one
  { const gates = world.gates.length, lv = livOn(), t = lv ? liv.clock : gates ? game.time : fosd.air, lap = gates ? game.time - (game.splits[game.splits.length - 1] || 0) : 0;
    fosdText(g, fosdClock(Math.max(0, t)), cx, 34 * u, 26 * u, 'center');
    fosdText(g, lv ? `SERVICE · ${liv.n} LIVRÉ${liv.n > 1 ? 'S' : ''}` : gates ? `PORTE ${Math.min(game.next + 1, gates)}/${gates}   ${fosdClock(lap)}` : 'VOL LIBRE', cx, 62 * u, 15 * u, 'center'); }
  // top right (when physical VTX link is active): LQ / RSSI dBm (or O3 bitrate)
  if (typeof realisme !== 'undefined' && pro.cfg.vtx && pro.cfg.vtx !== 'off' && game.state !== 'replay') {
    const xR = W - 22 * u, yR = 34 * u, lq = realisme.lq, rssi = realisme.rssi;
    const col = lq < 45 ? '#ff5a4a' : lq < 72 ? '#ffd23a' : '#fff';
    if (pro.cfg.vtx === 'o3') {
      const mbps = Math.max(4, Math.round(50 * (1 - realisme.vtxLoss * 0.88)));
      fosdText(g, `O3 ${mbps} Mbps  ${rssi} dBm`, xR, yR + u, 15 * u, 'right', col);
    } else {
      fosdText(g, `LQ ${lq}%  ${rssi} dBm`, xR, yR + u, 15 * u, 'right', col);
    }
  }
  // what Betaflight's OSD says in the middle: disarmed, the arming refused for the gas, turtle, low VTX signal, bent prop, a pack at its end
  { const vtxLow = typeof realisme !== 'undefined' && pro.cfg.vtx !== 'off' && realisme.vtxLoss > 0.55;
    const bentProp = typeof realisme !== 'undefined' && realisme.bent > 0.25;
    const warn = game.state === 'replay' ? '' : acro.turtle ? 'TURTLE' : acro.block ? 'ARMEMENT : GAZ EN BAS' : !acro.armed ? 'DÉSARMÉ' : vtxLow ? 'SIGNAL FAIBLE' : batt && fosd.volt < Q.cells * 3.3 ? 'BATTERIE FAIBLE' : bentProp ? 'HÉLICE TORDUE' : '';
    if (warn) fosdText(g, warn, cx, H * 0.33, 24 * u, 'center', vtxLow ? '#ff5a4a' : acro.armed ? '#ffd23a' : '#fff'); }
  // the compass tape: the heading at its middle, a mark every 15 degrees, the four winds named
  { const hd = ((-d.yaw / DEG) % 360 + 360) % 360, y = Math.max(104 * u, H * 0.17), half = 150 * u, pxDeg = half / 67.5, N = { 0: 'N', 90: 'E', 180: 'S', 270: 'O' };
    for (let a = Math.ceil((hd - 67.5) / 15) * 15; a <= hd + 67.5; a += 15) { const x = cx + (a - hd) * pxDeg, n = ((a % 360) + 360) % 360, big = n % 90 === 0;
      if (big) fosdText(g, N[n], x, y, 21 * u, 'center'); else { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - 1.5 * u, y - (n % 45 ? 5 : 8) * u - 1, 3 * u, (n % 45 ? 10 : 16) * u + 2); g.fillStyle = '#fff'; g.fillRect(x - u, y - (n % 45 ? 5 : 8) * u, 2 * u, (n % 45 ? 10 : 16) * u); } }
    fosdText(g, '▾', cx, y - 20 * u, 14 * u, 'center'); }
  // the side bars, and between them the true horizon as the camera sees it
  { const half = Math.min(170 * u, W * 0.3), top = H * 0.42, bot = H * 0.76; g.fillStyle = '#fff';
    for (const sx of [-1, 1]) for (let i = 0; i <= 10; i++) { const y = top + (bot - top) * i / 10, long = i % 5 === 0, w = (long ? 11 : 6) * u, x = cx + sx * half - (sx < 0 ? w : 0); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x - 1, y - 2.5 * u - 1, w + 2, 5 * u + 2); g.fillStyle = '#fff'; g.fillRect(x, y - 2.5 * u, w, 5 * u); }
    camera.matrixWorld.extractBasis(_cr, _cu, _cf); const roll = Math.atan2(_cr.y, _cu.y), off = Math.asin(clamp(-_cf.y, -1, 1)) * H / (camera.fov * DEG);
    if (Math.abs(off) < H * 0.42) { g.save(); g.translate(cx, cy); g.rotate(roll); g.translate(0, off); g.setLineDash([14 * u, 9 * u]); g.lineWidth = 4 * u; g.strokeStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.moveTo(-half * 0.72, 0); g.lineTo(-26 * u, 0); g.moveTo(26 * u, 0); g.lineTo(half * 0.72, 0); g.stroke(); g.lineWidth = 2 * u; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke(); g.restore(); }
    g.setLineDash([]); g.lineWidth = 4 * u; g.strokeStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(cx, cy, 8 * u, 0, 6.2832); g.stroke(); g.lineWidth = 2 * u; g.strokeStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 8 * u, 0, 6.2832); g.moveTo(cx, cy + 8 * u); g.lineTo(cx, cy + 14 * u); g.moveTo(cx - 8 * u, cy); g.lineTo(cx - 14 * u, cy); g.moveTo(cx + 8 * u, cy); g.lineTo(cx + 14 * u, cy); g.stroke(); }
  // bottom: the two sticks, gas and yaw on the left, pitch and roll on the right
  { const s = 78 * u, gap = 14 * u, y = H - 46 * u - s, radio = pro.radio && pro.thr !== null, inRp = game.state === 'replay';
    const L = inRp ? [rp.sticks.yaw, rp.sticks.thr] : [input.yaw, radio ? pro.thr * 2 - 1 : input.throttle], R = inRp ? [rp.sticks.roll, rp.sticks.pitch] : [input.roll, input.pitch];
    for (const [k, P] of [[0, L], [1, R]]) { const x = cx + (k ? gap / 2 : -gap / 2 - s); g.fillStyle = 'rgba(10,14,18,.28)'; g.fillRect(x, y, s, s); g.setLineDash([5 * u, 4 * u]); g.lineWidth = 1.5 * u; g.strokeStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.moveTo(x + s / 2, y); g.lineTo(x + s / 2, y + s); g.moveTo(x, y + s / 2); g.lineTo(x + s, y + s / 2); g.stroke(); g.setLineDash([]);
      const px = x + s / 2 + clamp(P[0], -1, 1) * (s / 2 - 5 * u), py = y + s / 2 - clamp(P[1], -1, 1) * (s / 2 - 5 * u); g.lineWidth = 4 * u; g.strokeStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(px, py, 5 * u, 0, 6.2832); g.stroke(); g.lineWidth = 2 * u; g.strokeStyle = '#fff'; g.beginPath(); g.arc(px, py, 5 * u, 0, 6.2832); g.stroke(); }
    fosdText(g, `GAZ ${Math.round((game.state === 'replay' ? thr : acro.thr) * 100)} %`, cx, y + s + 15 * u, 13 * u, 'center');
    if (rec.on) { const ry = H * 0.8; g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(30 * u, ry, 6 * u, 0, 6.2832); g.fill(); fosdText(g, 'Rec.', 42 * u, ry + u, 16 * u, 'left', '#ff5a4a'); } }
}

/* ---- the mini-map */
function miniImage() {
  const id = world.cityId; if (!departOk()) return null; if (depart.img && depart.imgFor === id) return depart.img;
  if (mini.imgFor !== id) { mini.imgFor = id; mini.img = null; const im = new Image(); if (ASSETS_BASE) im.crossOrigin = 'anonymous'; im.onload = () => { if (mini.imgFor === id) mini.img = im; }; im.src = assetUrl(MAPS[id].src); }
  return mini.img;
}
/* Is the disc on the canvas already the one this frame would draw? Everything miniFrame reads is in the key. Exactly: the canvas (size,
   pixel ratio), the photograph and its box, the start, the gates (how many, which is next, where: a sum over them), the delivery's mark and
   its colour, the scale's label. Within a tenth of a device pixel since the last drawing (not since the last frame: it cannot add up):
   where the craft is, its heading at the rim, the radius shown at the rim. Never the same: indoors (walls and furniture are read from the
   level), a dog or AI rivals on the map (they move), after the canvas was hidden or resized, after a font came (the N and the label). */
const MINI_TOL = 0.1;
function miniSame(css, dpr, px, R, k, yaw, X, Z, outdoors, im) {
  const E = mini.key || (mini.key = new Float64Array(20)), gates = world.gates, lv = livOn(), lvMark = lv && !!liv.zone && !!liv.order, B = im ? departBox() : null;
  if (mini.fonts === undefined) { mini.fonts = 0; try { document.fonts.addEventListener('loadingdone', () => { mini.dirty = true; }); } catch { /* no font events: the labels were drawn with what there was */ } }
  let h = 0; for (let i = 0; i < gates.length; i++) h += (gates[i].pos.x * 1.618 + gates[i].pos.z) * (i + 1);
  const lab = mini.rad >= 100 ? Math.round(mini.rad / 10) * 10 : +mini.rad.toFixed(0);
  let same = outdoors && !mini.dirty && mini.im === im && !world.monde && !(typeof ia !== 'undefined' && ia.group.visible && ia.bots.some((b) => b.mesh && b.mesh.visible)), n = 0;
  const put = (v) => { if (E[n] !== v) { E[n] = v; same = false; } n++; };
  put(css); put(dpr); put(px); put(world.spawn.pos.x); put(world.spawn.pos.z); put(gates.length); put(game.next); put(h); put(lv ? 1 : 0); put(lvMark ? 1 : 0);
  put(lvMark ? liv.zoneAt.x : 0); put(lvMark ? liv.zoneAt.z : 0); put(lvMark && liv.state === 'drop' ? 1 : 0); put(lab); put(B ? B[0] : 0); put(B ? B[1] : 0); put(B ? B[2] : 0); put(B ? B[3] : 0); put(im ? im.naturalWidth : 0); put(im ? im.naturalHeight : 0);
  const D = mini.drawn || (mini.drawn = [NaN, NaN, NaN, NaN]), t = MINI_TOL / dpr;                     // X, Z, yaw, radius as last drawn
  if (same && Math.abs(X - D[0]) * k < t && Math.abs(Z - D[1]) * k < t && Math.abs(yaw - D[2]) * R < t && Math.abs(mini.rad - D[3]) / mini.rad * R < t) return true;
  D[0] = X; D[1] = Z; D[2] = yaw; D[3] = mini.rad; mini.im = im; mini.dirty = false; return false;
}
function miniFrame(dt) {
  const cv = mini.cv || (mini.cv = $('minimap')), d = drone, on = settings.mini && hudLive() && d.state !== 'held';
  if (cv.hidden === on) { cv.hidden = !on; mini.snap = true; mini.dirty = true; } if (!on) return;
  const css = cv.clientWidth || 160, dpr = Math.min(2, window.devicePixelRatio || 1), px = Math.round(css * dpr); if (cv.width !== px) { cv.width = cv.height = px; mini.g = cv.getContext('2d'); mini.dirty = true; }
  const g = mini.g || (mini.g = cv.getContext('2d')), R = css / 2, unit = ecranUnit(), outdoors = world.city && !!world.groundAt;
  const want = outdoors ? clamp(170 + ecranAlt() * unit * 2.4, 170, 900) : 7; mini.rad = mini.snap || mini.out !== outdoors ? want : damp(mini.rad, want, 2.5, dt); mini.snap = false; mini.out = outdoors;                      // metres from the centre to the rim: wider from higher up
  const k = (R - 3) / (mini.rad / unit), yaw = d.yaw, X = d.pos.x, Z = d.pos.z, c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (x, z) => { const dx = (x - X) * k, dz = (z - Z) * k; return [dx * c - dz * s, dx * s + dz * c]; };             // level axes -> the disc, the craft's nose up
  const im = outdoors ? miniImage() : null;
  if (miniSame(css, dpr, px, R, k, yaw, X, Z, outdoors, im)) return;                     // landed, hovering, in pause: the disc on the canvas is already this one
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, css, css); g.save(); g.beginPath(); g.arc(R, R, R - 2, 0, 6.2832); g.clip(); g.fillStyle = outdoors ? '#16242f' : 'rgba(12,24,34,.72)'; g.fillRect(0, 0, css, css);
  g.translate(R, R); g.save(); g.rotate(yaw); g.scale(k, k); g.translate(-X, -Z);
  if (im) { const B = departBox(), bw = B[2] - B[0], bh = B[3] - B[1], m = (R / k) * 1.45, x0 = Math.max(B[0], X - m), z0 = Math.max(B[1], Z - m), x1 = Math.min(B[2], X + m), z1 = Math.min(B[3], Z + m);
    if (x1 > x0 && z1 > z0) { g.imageSmoothingQuality = 'high'; g.drawImage(im, (x0 - B[0]) / bw * im.naturalWidth, (z0 - B[1]) / bh * im.naturalHeight, (x1 - x0) / bw * im.naturalWidth, (z1 - z0) / bh * im.naturalHeight, x0, z0, x1 - x0, z1 - z0); } }
  else if (!outdoors) { const b = world.bounds; g.lineWidth = 2 / k; g.strokeStyle = 'rgba(243,239,228,.8)'; g.strokeRect(b.min.x, b.min.z, b.max.x - b.min.x, b.max.z - b.min.z);
    g.fillStyle = 'rgba(243,239,228,.16)'; for (const o of world.colliders) if (o.max[1] - o.min[1] > 0.35 && o.min[1] < 1.2) g.fillRect(o.min[0], o.min[2], o.max[0] - o.min[0], o.max[2] - o.min[2]); }
  g.restore();
  // marks: pushed to the rim when they are further than the disc shows
  const mark = (x, z, draw) => { let [mx, my] = at(x, z); const r = Math.hypot(mx, my), lim = R - 9, far = r > lim; if (far) { mx *= lim / r; my *= lim / r; } draw(mx, my, far); };
  const dot = (col, rad, ring) => (mx, my, far) => { g.beginPath(); g.arc(mx, my, far ? rad * 0.7 : rad, 0, 6.2832); if (ring) { g.lineWidth = 3.5; g.strokeStyle = 'rgba(8,14,20,.8)'; g.stroke(); g.lineWidth = 1.8; g.strokeStyle = col; g.stroke(); } else { g.fillStyle = col; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(8,14,20,.85)'; g.stroke(); } };
  mark(world.spawn.pos.x, world.spawn.pos.z, dot('#fff', 4.5, true));
  const gates = world.gates; for (let i = gates.length - 1; i >= 0; i--) if (i !== game.next) mark(gates[i].pos.x, gates[i].pos.z, dot(i < game.next ? 'rgba(243,239,228,.45)' : '#f3efe4', 2.6));
  if (gates[game.next] && !livOn()) mark(gates[game.next].pos.x, gates[game.next].pos.z, dot('#ff7a1a', 5.5));
  if (livOn() && liv.zone && liv.order) mark(liv.zoneAt.x, liv.zoneAt.z, dot(liv.state === 'drop' ? '#35d07f' : '#ff7a1a', 5.5));
  if (!world.city || world.monde) { if (dog.root.visible) mark(dog.pos.x, dog.pos.z, dot('#ffc629', 3.2)); }
  if (typeof ia !== 'undefined' && ia.group.visible) { for (const b of ia.bots) if (b.mesh && b.mesh.visible) mark(b.pos.x, b.pos.z, dot(IA.CSS[b.i] || '#27e1ff', 3.8)); }
  // the craft, the north, the scale
  g.fillStyle = '#ff7a1a'; g.strokeStyle = '#0b0e12'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3.5); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke();
  g.restore(); g.lineWidth = 2; g.strokeStyle = 'rgba(243,239,228,.75)'; g.beginPath(); g.arc(R, R, R - 2, 0, 6.2832); g.stroke();
  const nx = R + s * (R - 12), ny = R - c * (R - 12); g.font = '700 11px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(8,14,20,.8)'; g.beginPath(); g.arc(nx, ny, 8, 0, 6.2832); g.fill(); g.fillStyle = '#fff'; g.fillText('N', nx, ny + 0.5);
  g.font = '10px "Share Tech Mono", ui-monospace, monospace'; g.lineWidth = 3; g.strokeStyle = 'rgba(8,14,20,.8)'; const lab = mini.rad >= 100 ? `${Math.round(mini.rad / 10) * 10} m` : `${mini.rad.toFixed(0)} m`; g.strokeText(lab, R, css - 13); g.fillStyle = '#f3efe4'; g.fillText(lab, R, css - 13);
}

/* ---- the landing camera */
function atterrWanted(dt) {
  const A = atterr, d = drone; if (!settings.atterr || !hudLive() || isCar() || d.state !== 'fly' || clip.on || pro.exp || cine.on) { A.on = false; return false; }
  const unit = ecranUnit(), out = world.city && !!world.groundAt, sc = out ? 1 : 0.045, alt = ecranAlt() * unit, vy = d.vel.y * unit, hs = Math.hypot(d.vel.x, d.vel.z) * unit; A.h = alt;
  A.down = d.landed ? A.down + dt : 0;
  if (!A.on) { if (!d.landed && d.airT > 0.6 && (secLook() || (alt < 14 * sc && vy < -0.4 * sc && hs < 7 * sc) || (alt < 4.5 * sc && hs < 3.5 * sc && vy < 0.3 * sc))) A.on = true; }
  else if (secLook() ? A.down > 1.1 : A.down > 1.1 || alt > 20 * sc || hs > 12 * sc || (vy > 1.2 * sc && alt > 5 * sc)) A.on = false;
  return A.on;
}
function atterrDraw(dt) {
  const A = atterr, el = $('atterr'), show = atterrWanted(dt); if (el.hidden === show) el.hidden = !show; if (!show) return;
  const d = drone, w = window.innerWidth, h = window.innerHeight, s = Math.round(clamp(Math.min(w, h) * 0.27, 132, 290)), x = w - s - 16, top = Math.round(clamp(h * 0.42, 150, h - s - 150)), unit = ecranUnit();
  if (A.box[0] !== x || A.box[1] !== top || A.box[2] !== s) { A.box = [x, top, s]; el.style.left = x + 'px'; el.style.top = top + 'px'; el.style.width = el.style.height = s + 'px'; }
  $('atterr-h').textContent = `${A.h < 10 ? A.h.toFixed(1).replace('.', ',') : Math.round(A.h)} m`; const vy = d.vel.y * unit; $('atterr-v').textContent = d.landed ? 'posé' : `${vy < -0.05 ? '↓' : vy > 0.05 ? '↑' : '·'} ${Math.abs(vy).toFixed(1).replace('.', ',')} m/s`;
  const C = A.cam; C.position.copy(d.pos); C.position.y -= craftR() * 0.85; C.quaternion.setFromEuler(_e.set(-Math.PI / 2, d.yaw, 0, 'YXZ')); C.near = Math.max(0.004, craftR() * 0.1); C.far = camera.far; C.updateProjectionMatrix(); C.updateMatrixWorld();
  const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(null); renderer.setScissorTest(true); renderer.setViewport(x, h - top - s, s, s); renderer.setScissor(x, h - top - s, s, s);
  try { renderer.render(scene, C); } finally { renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.shadowMap.autoUpdate = auto; }
}
function ecranFrame(dt) { fosdFrame(dt); miniFrame(dt); }
