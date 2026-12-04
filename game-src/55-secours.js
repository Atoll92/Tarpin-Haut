/* ------------------------------------------------------------------ Secours en calanques (experimental mission, a fiction)
   The owner: « le sauvetage de randonneurs sur les sentiers des calanques, on les dépose ensuite à l'hôpital la Timone sur le toit ».
   A hiker in trouble waits on a real trail of the calanques (levels/global/secours.json, made by tools/pipeline/secours/mksecours.py from the
   packs' own ground and the trails of 52-nature.js: far from the roads, under the cliffs). An orange smoke flare (a strobe at night) and the
   delivery's pointer lead to him. The pick-up is a hover: hold still in the column over him while the winch line goes down (the wind of
   34-vent.js, or the cliffs' own gusts, push); he then hangs under the craft on a stretcher that swings as the craft is flown. The gauge
   « État du randonneur » melts with time, and above all with the swing of the stretcher (the stake of the carry: SEC.SWING), with a
   stretcher dragged on the rock and with crashes. Two ways to end:
     relais   three hikers, each set down at the rescue post of Callelongue (the roundabout where the road ends), a loop of a minute or so;
     hopital  one hiker flown to a hospital roof, with the « urgence » boost on the way.
   The roofs are in one table, SEC.HOPITAUX: the first whose district is in the map is used. La Timone itself (helipads at 493, 206 units)
   lies 190 units east of the map's edge, outside every district: until a district holds it the roof is the hôpital Saint-Joseph (building
   1211 of global-sud), whose helipad is made up (the real one has none on that roof); the interface says both.
   Wording (commercial review, 4 December 2026): a fiction, light cases only, nobody dies (« Les secours prennent le relais »), no real
   service's name, logo or emblem (no red cross), the 112 and the Parc's drone rule on the result card.
   Costs nothing unless the mission runs: no fetch, no object, no per-frame work (secFrame and secTick return at once; secK is a compare).
   All top-level names: sec… / SEC… */
const SEC = { BASE: [-447.25, 2382.75], AMBU: [-451.0, 2383.3, 0.22], SPAWN: [-439.75, 2383.35], DROP_R: 1.3, LINE: 1.15, H0: 1.25, H1: 4.2, HOLD: 4.2, VHOV: 0.62, K: 1.8, KURG: 2.4, V0: 5.6, ACRO_V: 9.1,
  SWING: 32, SWING_RATE: 0.35, SWING_MAX: 14,                              // past 32° of swing the gauge loses 0.35 point a second a degree (14 at most): one full-stick launch or stop costs a few points, a craft thrown about tens
  AHEAD: 350, SLOW: 70, STOP: 22, ROOM: 14,                                          // units: the districts on the way are asked for 1 400 m ahead; the craft slows 280 m before one that is not built, and creeps 90 m before it
  WAY: [[-235, 2050], [-290, 1985], [-300, 1700], [-150, 1340], [40, 1060], [250, 862]],            // the corridor from the calanques to the Prado: the districts only touch through Montredon
  /* the hospital roofs, in the order of preference: `district` is the district that must be in the map (DISTRICTS.global), `pad` the centre of the
     helipad in units of Marseille global (its height is the roof's own, read when the district is built), `via` more corridor points after SEC.WAY,
     `fictive` when the real building has no helipad there. La Timone: the district « Timone · Baille » does not exist yet (about x 1200..2400,
     z 400..1300 m); give it its id here when it does, and the corridor points from the Prado to it. */
  HOPITAUX: [
    { id: 'timone', nom: 'hôpital de la Timone', pad: [493, 206.5], r: 2.3, district: 'global-timone', via: [], fictive: false },
    { id: 'saint-joseph', nom: 'hôpital Saint-Joseph', pad: [320.69, 611.44], r: 2.3, district: 'global-sud', via: [], fictive: true }],
  CAS: [['Cheville foulée', 0.045], ['Coup de chaud', 0.075], ['Randonneur épuisé', 0.06], ['Vertige sur la crête', 0.09], ['Genou bloqué', 0.05], ['Égaré, à bout de forces', 0.05]],
  URGENT: ['Malaise après un coup de chaud', 0.1], KEY: 'tarpin-secours',
  NOTE: 'Mission fictive : ceci est un jeu, pas une procédure de secours. En vrai : appelez le 112. Les drones sont interdits dans le cœur du Parc national.' };
const sec = { on: false, busy: false, data: null, variant: 'relais', hosp: null, prev: null, list: [], i: 0, phase: 'off', t: 0, started: false, etat: 100, rate: 0, hold: 0, inCol: false, drop: 0, aimT: 0, gust: 0, via: false, viaI: -1, touch: false,
  scores: [], vic: null, relay: null, pad: null, rope: null, hook: null, litter: null, mats: [], vmats: [], own: null, M: null, puffTex: null, rects: null, bob: new V3(), bobP: new V3(), line: SEC.LINE, taut: false, ang: 0, scrape: 0, lastPos: new V3(), aim: new V3(), tgt: new V3(), hudT: 0, said: '', fix: null, boot: null, over: false, knockCd: 0,
  kWant: 1, kNow: 1, cap: 9, capT: 0, shake: 0, shakeT: 0, shakeS: 0, carry: [], path: [], way: null, osd: '' };
const secOn = () => sec.on;
const secCarry = () => sec.on && sec.phase === 'porte';
/* the hospital of the long variant: the first of the table whose district is in the map */
function secHosp() { return sec.hosp || (sec.hosp = SEC.HOPITAUX.find((h) => DISTRICTS.global.some((d) => d.id === h.district)) || SEC.HOPITAUX[SEC.HOPITAUX.length - 1]); }
function secHospNote() { const h = secHosp(); return h.id === 'timone' ? '' : `${h.fictive ? 'hélisurface fictive ; ' : ''}la Timone est hors de la carte`; }
/* the craft of the mission is quicker than the game's drone (02-drone.js asks): 165 km/h on a call, about 225 km/h with a hiker for the hospital.
   One rule for the modes: assisted and mouse fly to V0 × k; manual gets the same thinner air and is held to the same speed (secCap); acro keeps
   its own quad (45-acro.js, about 131 km/h) and the gauge melts more slowly with time instead (secPace). The factor moves smoothly (secTick):
   a district ahead that is not built yet slows the craft (sec.cap) rather than letting it meet the wall. */
function secK() { return sec.on ? sec.kNow : 1; }
function secDrag() { const k = secK(); return k <= 1 ? 1 : 1 / Math.pow(k, 1.55); }
function secCap(v, dt) { if (!sec.on || sec.kNow === 1) return; const m = SEC.V0 * sec.kNow * 1.04, h = Math.hypot(v.x, v.z); if (h > m) { const f = 1 - Math.min(1, 2.5 * dt) * (1 - m / h); v.x *= f; v.z *= f; } }
function secPace() { return settings.mode === 'acro' ? clamp(SEC.ACRO_V / (SEC.V0 * sec.kWant), 0.4, 1) : 1; }
function secOsd() { return sec.osd; }                                      // the flight screen's first line (updateHud)
function secRecords() { try { return JSON.parse(store.get(SEC.KEY) || '{}') || {}; } catch { return {}; } }
/* events on window, and for the counter (25-lien.js, once COMPTEUR is set): mission/secours/start|finish|abandon, no identifier */
function secEvent(type, detail) {
  try { window.dispatchEvent(new CustomEvent('tarpin:secours', { detail: { type, ...detail } })); } catch { /* no events here */ }
  const name = type === 'start' ? 'start' : type === 'fin' ? 'finish' : type === 'quit' && !detail.over ? 'abandon' : '';
  try { if (name && window.goatcounter && typeof window.goatcounter.count === 'function') window.goatcounter.count({ path: `mission/secours/${name}/${sec.variant}`, title: 'Secours en calanques', event: true }); } catch { /* the counter is off or blocked */ }
}
async function secLoad() {
  if (sec.data) return sec.data;
  try { const r = await fetch('levels/global/secours.json'); if (!r.ok) return null; const j = await r.json(); if (!j.sites || !j.sites.length) return null; sec.data = j; return j; } catch { return null; }
}
/* the ground or roof under a point in whatever district is built there (41-ia.js); null where nothing is built yet */
function secSurf(x, z) { const s = iaSurf(x, z); return s > -1e8 ? s : null; }
/* the districts' rectangles with their index in dist.list, made once a mission (districtRects makes arrays: not for a loop) */
function secRects() { return sec.rects || (sec.rects = (dist.list || []).flatMap((d, i) => [d.box, ...(d.boxes || [])].map((b) => [b[0], b[1], b[2], b[3], i]))); }
function secDistAt(x, z) { const R = secRects(); for (let i = 0; i < R.length; i++) { const r = R[i]; if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return r[4]; } return -1; }
function secBuilt(i) { return i === dist.cur || !!dist.list[i].state; }
function secClear(ax, az, bx, bz, m = 0) {                                 // the straight line stays over the map (the districts' rectangles): beyond them are walls. m: room wanted on both sides of it
  const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / 10)), ox = m && len ? -(bz - az) / len * m : 0, oz = m && len ? (bx - ax) / len * m : 0;
  for (let s = 0; s <= n; s++) { const x = ax + (bx - ax) * s / n, z = az + (bz - az) * s / n; if (secDistAt(x, z) < 0 || (m && s > 0 && s < n && (secDistAt(x + ox, z + oz) < 0 || secDistAt(x - ox, z - oz) < 0))) return false; }
  return true;
}
function secWay() { const h = secHosp(); return sec.variant === 'hopital' && h.via.length ? (sec.way || (sec.way = SEC.WAY.concat(h.via))) : SEC.WAY; }
/* where the pointer leads: the target itself when a straight line reaches it, else the point of the corridor furthest along the way to it that
   can be reached straight (the corridor runs from the calanques to the Prado: its far end is the one nearer the target) */
function secAim() {
  const p = drone.pos, T = sec.tgt, W = secWay(), n = W.length - 1, up = Math.hypot(T.x - W[n][0], T.z - W[n][1]) < Math.hypot(T.x - W[0][0], T.z - W[0][1]); let bi = -1;
  const via = (m) => { for (let j = 0; j <= n; j++) { const i = up ? n - j : j, w = W[i]; if (Math.hypot(w[0] - p.x, w[1] - p.z) > 25 && secClear(p.x, p.z, w[0], w[1], m)) return i; } return -1; };
  if (!secClear(p.x, p.z, T.x, T.z, SEC.ROOM)) {                           // in this order: a way with room on both sides, the straight line without, the point of the corridor the craft is at, a way without room
    bi = via(SEC.ROOM);
    if (bi < 0 && !secClear(p.x, p.z, T.x, T.z)) { for (let i = 0; i <= n && bi < 0; i++) if (Math.hypot(W[i][0] - p.x, W[i][1] - p.z) <= 25) bi = i; if (bi < 0) bi = via(0); }
  }
  const v = bi >= 0, bx = v ? W[bi][0] : T.x, bz = v ? W[bi][1] : T.z; sec.aim.set(bx, v ? Math.max(p.y, (secSurf(bx, bz) || 0) + 8) : T.y, bz); sec.via = v; sec.viaI = bi;
}
/* the districts the way crosses are fetched and built in the order the craft will meet them, SEC.AHEAD units ahead (the game's own rule,
   dist.near = 600 m from a border, is 7 s at the urgent speed and builds whatever is near, not what is next): the first one not built is
   built (one job at a time, a slice a frame, as any neighbour), the pack of the one after it is fetched. Not on phones (memory). */
function secAhead() {
  const L = dist.list; if (!L || LITE || sec.over || game.state !== 'play') return;
  const W = secWay(), P = sec.path; P.length = 0; P.push(sec.aim.x, sec.aim.z);
  if (sec.via) { const n = W.length - 1, up = Math.hypot(sec.tgt.x - W[n][0], sec.tgt.z - W[n][1]) < Math.hypot(sec.tgt.x - W[0][0], sec.tgt.z - W[0][1]); for (let k = sec.viaI + (up ? 1 : -1); k >= 0 && k <= n; k += up ? 1 : -1) P.push(W[k][0], W[k][1]); P.push(sec.tgt.x, sec.tgt.z); }
  let ax = drone.pos.x, az = drone.pos.z, left = SEC.AHEAD, first = -1;
  for (let j = 0; j < P.length && left > 0; j += 2) {
    const bx = P[j], bz = P[j + 1], len = Math.hypot(bx - ax, bz - az), n = Math.ceil(Math.min(len, left) / 12);
    for (let s = 1; s <= n; s++) {
      const f = Math.min(1, s * 12 / len), i = secDistAt(ax + (bx - ax) * f, az + (bz - az) * f); if (i < 0 || i === first || secBuilt(i)) continue;
      const d = L[i]; if (d.failed) return;
      if (!d.data) { if (!d.loading) { d.loading = true; loadCityData(d.id, false).then((D) => { d.data = D; d.loading = false; }).catch((e) => { console.error(e); d.failed = true; d.loading = false; }); } }
      else if (first < 0 && !dist.job) { if (!d.told) { d.told = true; toast('Quartier ' + d.name + '…'); } districtJobStart(i); }
      if (first >= 0) return; first = i;
    }
    left -= len; ax = bx; az = bz;
  }
}
/* how far ahead of the craft (along its speed, or towards the pointer when slow) the next district is not built: the speed factor's ceiling */
function secCapWatch() {
  const L = dist.list, d = drone; if (!L) { sec.cap = 9; return; }
  let dx = d.vel.x, dz = d.vel.z, sp = Math.hypot(dx, dz); if (sp < 1.5) { dx = sec.aim.x - d.pos.x; dz = sec.aim.z - d.pos.z; sp = Math.hypot(dx, dz); } if (sp < 1e-3) { sec.cap = 9; return; }
  dx /= sp; dz /= sp; const un = (m) => { const i = secDistAt(d.pos.x + dx * m, d.pos.z + dz * m); return i >= 0 && !secBuilt(i) && !L[i].failed; };
  sec.cap = un(SEC.STOP) || un(SEC.STOP / 2) ? 0.3 : un(SEC.SLOW) || un(SEC.SLOW * 0.66) ? 1 : 9;
}
/* called from updateHud in the place of the delivery's pointer: true when the mission has drawn it */
function secPoint(arrow, d, unit) {
  if (!sec.on || sec.over || sec.phase === 'off') return false;
  const m = Math.hypot(sec.tgt.x - d.pos.x, sec.tgt.z - d.pos.z, sec.tgt.y - d.pos.y) * unit, drop = sec.phase === 'porte';
  arrow.classList.toggle('to-drop', drop); arrow.classList.toggle('to-pick', !drop);
  pointAt(arrow, sec.aim, m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${m.toFixed(0)} m`, 3); return true;
}

/* the landing camera (39-ecran.js) is wanted over the hiker and over the place of the drop: what matters is under the craft */
function secLook() {
  if (!sec.on || sec.over) return false; const p = drone.pos;
  if (sec.phase === 'vers') { const v = sec.list[sec.i]; return !!v && Math.hypot(p.x - v.x, p.z - v.z) < 3.5 && p.y - v.y < 8; }
  return sec.phase === 'porte' && Math.hypot(p.x - sec.tgt.x, p.z - sec.tgt.z) < 5 && p.y - sec.tgt.y < 8;
}

/* ---- what is seen. Few draw calls and few programs: the solid parts of an object are one mesh with colours on its vertices, on one material
   shared by the whole mission (sec.M); the smoke is one instanced mesh; no light is added (emissive only). What a hiker's marker owns (its
   sign, its translucent column, ring, beam) goes to sec.vmats and is freed with him; the rest to sec.mats, freed on leaving. */
function secKeep(m) { (sec.own || sec.mats).push(m); return m; }
function secMat(o) { return secKeep(new THREE.MeshStandardMaterial({ roughness: 0.85, ...o })); }
function secBasic(o) { return secKeep(new THREE.MeshBasicMaterial({ fog: false, ...o })); }
function secMats() {
  if (sec.M) return sec.M; const own = sec.own; sec.own = null;
  sec.M = { std: secMat({ vertexColors: true, roughness: 0.8 }), gold: secMat({ color: 0xe8c040, metalness: 0.75, roughness: 0.32, emissive: 0x5a4300, emissiveIntensity: 0.5 }), rope: secMat({ color: 0x2e3338, roughness: 0.5 }), hook: secMat({ color: 0xffc21a, emissive: 0x6a4a00 }) };
  sec.own = own; return sec.M;
}
const _secM4 = new THREE.Matrix4(), _secE = new THREE.Euler(), _secQ = new THREE.Quaternion(), _secS = new V3(), _secCol = new THREE.Color();
/* a geometry painted one colour, turned and placed, added to the list an object is merged from */
function secG(list, geo, col, x, y, z, ry = 0, rx = 0, rz = 0) {
  const c = _secCol.set(col), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (rx || ry || rz) geo.applyMatrix4(_secM4.makeRotationFromEuler(_secE.set(rx, ry, rz))); geo.translate(x, y, z); list.push(geo); return geo;
}
function secB(list, w, h, d, col, x, y, z, ry, rx, rz) { return secG(list, new THREE.BoxGeometry(w, h, d), col, x, y, z, ry, rx, rz); }
function secMesh(list, mat = secMats().std) { const g = list.length > 1 ? mergeGeometries(list, false) : list[0]; if (list.length > 1) for (const q of list) q.dispose(); const m = new THREE.Mesh(g, mat); m.castShadow = true; return m; }
/* a blocky figure of the walkers' kind, 1.75 m: legs, chest and head into `list` (at x, y, z, turned ry); its arms too unless they are to move */
function secFigureG(list, shirt, pants, x, y, z, ry, arms) {
  const u = 0.25, L = []; secB(L, 0.34 * u, 0.82 * u, 0.22 * u, pants, 0, 0.41 * u, 0); secB(L, 0.42 * u, 0.6 * u, 0.24 * u, shirt, 0, 1.12 * u, 0); secB(L, 0.22 * u, 0.24 * u, 0.22 * u, 0xd9a37c, 0, 1.56 * u, 0);
  if (arms) for (const s of [-1, 1]) secB(L, 0.11 * u, 0.62 * u, 0.11 * u, shirt, s * 0.27 * u, 1.1 * u, 0);
  _secM4.makeRotationY(ry || 0).setPosition(x, y, z); for (const g of L) { g.applyMatrix4(_secM4); list.push(g); }
}
function secSign(kicker, text, col) {
  const c = newCanvas(640, 160), x = c.getContext('2d'), hex = '#' + col.toString(16).padStart(6, '0'); x.fillStyle = 'rgba(12,24,34,0.88)'; x.beginPath(); x.roundRect(4, 4, 632, 152, 28); x.fill(); x.lineWidth = 8; x.strokeStyle = hex; x.stroke();
  x.fillStyle = hex; x.font = '700 40px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(kicker, 320, 46);
  x.fillStyle = '#f3efe4'; let fs = 62; x.font = `800 ${fs}px system-ui, sans-serif`; while (x.measureText(text).width > 590 && fs > 26) { fs -= 4; x.font = `800 ${fs}px system-ui, sans-serif`; } x.fillText(text, 320, 106);
  const t = toTex(c, true, false), m = secKeep(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false }));
  const s = new THREE.Sprite(m); s.scale.set(2.75, 0.69, 1); s.renderOrder = 20; s.userData.noAO = true; return s;
}
function secBeam(col, h, r) { const g = new THREE.CylinderGeometry(r * 0.35, r, h, 20, 1, true); g.translate(0, h / 2, 0); const m = new THREE.Mesh(g, secBasic({ color: col, transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.userData.noAO = true; m.renderOrder = 8; return m; }
function secRing(col, r, w = 0.11) { const m = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 56).rotateX(-Math.PI / 2), secBasic({ color: col, transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.userData.noAO = true; m.renderOrder = 8; return m; }
/* a ring laid on the ground it stands on (cx, cz: its centre in the world, y0: the height of its object): each vertex takes the ground's own height */
function secDrape(ring, cx, cz, y0, lift = 0.06) { const p = ring.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const s = secSurf(cx + p.getX(i), cz + p.getZ(i)); p.setY(i, (s === null ? y0 : s) - y0 + lift); } p.needsUpdate = true; ring.geometry.computeBoundingSphere(); }
function secPuffTex() { if (sec.puffTex) return sec.puffTex; const c = newCanvas(64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.6, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (sec.puffTex = toTex(c, true, false)); }
/* the hiker: lying under a survival blanket, a companion standing who waves both arms, the smoke flare, the column to hover in */
function secVictimBuild(v) {
  secVictimFree(); const M = secMats(), g = sec.vic = new THREE.Group(), u = 0.25; sec.own = sec.vmats;
  const wav = new THREE.Group(), wl = []; secFigureG(wl, 0xff5a1f, 0x2b3a4d, 0, 0, 0, 0, false); wav.add(secMesh(wl)); wav.position.set(0.32, 0, 0.12); g.add(wav);
  const arms = [-1, 1].map((s) => { const a = secMesh([secB([], 0.11 * u, 0.62 * u, 0.11 * u, 0xff5a1f, 0, -0.28 * u, 0)]); a.position.set(s * 0.27 * u, 1.38 * u, 0); wav.add(a); return a; });
  const ll = []; secB(ll, 0.22 * u, 0.22 * u, 0.22 * u, 0xd9a37c, 0, 0.13 * u, -0.98 * u); secB(ll, 0.4 * u, 0.3 * u, 0.3 * u, 0x2f6fd0, 0.5 * u, 0.15 * u, 0.3 * u);
  const lie = new THREE.Group(), bl = new THREE.Mesh(new THREE.BoxGeometry(0.5 * u, 0.2 * u, 1.75 * u), M.gold); bl.position.y = 0.11 * u; bl.castShadow = true; lie.add(secMesh(ll), bl); g.add(lie);
  /* the smoke: one instanced mesh of puffs turned to the camera; each puff's fade is its instance colour's red, read as alpha */
  const N = LITE ? 6 : 12, pm = secBasic({ map: secPuffTex(), color: 0xff5200, transparent: true, depthWrite: false });
  pm.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#ifdef USE_COLOR\n diffuseColor.a *= vColor.r;\n#endif'); }; pm.customProgramCacheKey = () => 'sec-puff';
  const puffs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), pm, N); puffs.frustumCulled = false; puffs.userData.noAO = true; puffs.renderOrder = 7; for (let i = 0; i < N; i++) { puffs.setColorAt(i, _secCol.setRGB(0, 0, 0)); puffs.setMatrixAt(i, _secM4.makeScale(0, 0, 0)); } g.add(puffs);
  const beam = secBeam(0xff6a12, 60, 0.22); g.add(beam);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(v.r, v.r, SEC.H1 - SEC.H0, 28, 1, true).translate(0, (SEC.H0 + SEC.H1) / 2, 0), secBasic({ color: 0xff7a1a, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })); col.userData.noAO = true; col.renderOrder = 9; g.add(col);
  const ring = secRing(0xff7a1a, v.r, 0.13); g.add(ring);
  const strobe = new THREE.Sprite(secKeep(new THREE.SpriteMaterial({ map: secPuffTex(), color: 0xffffff, transparent: true, depthWrite: false, depthTest: false, fog: false, blending: THREE.AdditiveBlending }))); strobe.position.set(0.32, 0.6, 0.12); strobe.userData.noAO = true; g.add(strobe);
  const sign = secSign('SECOURS', v.cas, 0xff7a1a); sign.position.y = 2.6; g.add(sign);
  sec.own = null; g.userData = { wav, arms, lie, puffs, beam, col, ring, strobe, sign }; g.position.set(v.x, v.y, v.z); scene.add(g);
  if (v.fixed) secDrape(ring, v.x, v.z, v.y);
}
function secVictimFree() {
  if (sec.vic) { disposeTree(sec.vic); scene.remove(sec.vic); sec.vic = null; }
  for (const m of sec.vmats) { if (m.map && m.map !== sec.puffTex) m.map.dispose(); m.dispose(); } sec.vmats.length = 0;
}
/* the rescue post at Callelongue: a white van marked SECOURS with its blue lights, two rescuers, the circle to set the stretcher in */
function secRelayBuild() {
  if (sec.relay) return; secMats(); const g = sec.relay = new THREE.Group(), u = 0.25, [bx, bz] = SEC.BASE, by = secSurf(bx, bz) ?? 0; g.position.set(bx, by, bz);
  const [ax, az, yaw] = SEC.AMBU, vy = (secSurf(ax, az) ?? by) - by, S = [], van = [], W = 0xf4f4f0, D = 0x18222c;
  secB(van, 5.4 * u, 2.1 * u, 2.1 * u, W, 0, 1.45 * u, 0); secB(van, 1.5 * u, 0.9 * u, 1.9 * u, D, 2.1 * u, 1.75 * u, 0); secB(van, 5.4 * u, 0.35 * u, 2.0 * u, D, 0, 0.3 * u, 0);
  _secM4.makeRotationY(yaw).setPosition(ax - bx, vy, az - bz); for (const q of van) { q.applyMatrix4(_secM4); S.push(q); }
  for (const [fx, fz, ry] of [[-0.95, 1.5, 2.4], [-1.45, 1.1, 2.0]]) secFigureG(S, 0xd8281c, D, fx, (secSurf(bx + fx, bz + fz) ?? by) - by, fz, ry, true);
  g.add(secMesh(S));
  const c = newCanvas(512, 128), x = c.getContext('2d'); x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#d8281c'; x.fillRect(0, 84, 512, 20); x.fillStyle = '#e8d21c'; x.fillRect(0, 104, 512, 8); x.fillStyle = '#1c2a3a'; x.font = '800 58px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SECOURS', 256, 44);
  const sides = [new THREE.PlaneGeometry(5.4 * u, 2.1 * u).translate(0, 1.45 * u, 1.055 * u), new THREE.PlaneGeometry(5.4 * u, 2.1 * u).rotateY(Math.PI).translate(0, 1.45 * u, -1.055 * u)]; for (const q of sides) q.applyMatrix4(_secM4);
  g.add(secMesh(sides, secMat({ map: toTex(c, true, false), roughness: 0.5 })));
  const blue = [-0.55, 0.55].map((z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.3 * u, 0.16 * u, 0.5 * u).translate(1.9 * u, 2.6 * u, z * u).applyMatrix4(_secM4), secMat({ color: 0x1a4cff, emissive: 0x2a6cff, emissiveIntensity: 2.2 })); g.add(m); return m; });
  const ring = secRing(0x35d07f, SEC.DROP_R); const disc = new THREE.Mesh(new THREE.CircleGeometry(SEC.DROP_R - 0.11, 44).rotateX(-Math.PI / 2), secBasic({ color: 0x35d07f, transparent: true, opacity: 0.2, depthWrite: false })); disc.position.y = 0.035; disc.userData.noAO = true; disc.renderOrder = 8;
  secDrape(ring, bx, bz, by, 0.04);
  const beam = secBeam(0x35d07f, 40, 0.22), sign = secSign('RELAIS SECOURS', 'Callelongue', 0x35d07f); sign.position.y = 3.3;
  g.add(ring, disc, beam, sign); for (const z of [ring, disc, beam, sign]) z.visible = false; g.userData = { blue, zone: [ring, disc, beam, sign] }; scene.add(g);
}
/* the roof helipad: a deck with its yellow circle and white H (no cross: the red cross is a protected emblem), green edge lights, a windsock
   that follows the wind of the sky */
function secPadBuild(y) {
  secMats(); const H = secHosp(), g = sec.pad = new THREE.Group(), R = H.r, [px, pz] = H.pad; g.position.set(px, y, pz);
  const c = newCanvas(512), x = c.getContext('2d'); x.fillStyle = '#39424a'; x.fillRect(0, 0, 512, 512); x.strokeStyle = '#f2c81e'; x.lineWidth = 18; x.beginPath(); x.arc(256, 256, 230, 0, 7); x.stroke(); x.strokeStyle = '#f4f4f0'; x.lineWidth = 8; x.beginPath(); x.arc(256, 256, 168, 0, 7); x.stroke();
  x.fillStyle = '#f4f4f0'; x.fillRect(176, 150, 40, 212); x.fillRect(296, 150, 40, 212); x.fillRect(176, 236, 160, 40);
  const top = new THREE.Mesh(new THREE.CircleGeometry(R, 40).rotateX(-Math.PI / 2), secMat({ map: toTex(c, true, false), roughness: 0.8 })); top.position.y = 0.066; top.receiveShadow = true; g.add(top);
  const S = []; secG(S, new THREE.CylinderGeometry(R, R, 0.062, 40, 1, true), 0x2b3238, 0, 0.035, 0); secB(S, 0.035, 1.3, 0.035, 0xdadada, R + 0.25, 0.65, -R * 0.2); g.add(secMesh(S));
  const lm = secMat({ color: 0x35ff8a, emissive: 0x35ff8a, emissiveIntensity: 2.4 }), lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), lm, 12); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; lights.setMatrixAt(i, _secM4.makeTranslation(Math.cos(a) * (R - 0.06), 0.09, Math.sin(a) * (R - 0.06))); } g.add(lights);
  const sock = new THREE.Group(); sock.position.set(R + 0.25, 1.3, -R * 0.2);
  const sc = newCanvas(64, 16), sx = sc.getContext('2d'); for (let i = 0; i < 5; i++) { sx.fillStyle = i % 2 ? '#f4f4f0' : '#ff5a1f'; sx.fillRect(i * 13, 0, 13, 16); }
  sock.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.055, 0.8, 12, 1, true).rotateZ(Math.PI / 2).translate(0.4, 0, 0), secMat({ map: toTex(sc, true, false), side: THREE.DoubleSide }))); g.add(sock);
  const ring = secRing(0x35d07f, R + 0.12); ring.position.y = 0.08; const beam = secBeam(0x35d07f, 50, 0.3), sign = secSign(H.fictive ? 'HÉLISURFACE FICTIVE · DÉPOSE' : 'HÉLISURFACE · DÉPOSE', H.nom.charAt(0).toUpperCase() + H.nom.slice(1), 0x35d07f); sign.position.y = 3.6;
  g.add(ring, beam, sign); g.userData = { sock, lm, zone: [ring, beam, sign] }; scene.add(g);
}
/* the winch line (a thin bar stretched between two points), its hook, and the stretcher */
function secRopeBuild() {
  if (sec.rope) return; const M = secMats(), u = 0.25;
  sec.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 1, 5), M.rope); sec.rope.visible = false; sec.rope.frustumCulled = false; scene.add(sec.rope);
  sec.hook = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.05), M.hook); sec.hook.visible = false; scene.add(sec.hook);
  const L = sec.litter = new THREE.Group(), S = [], O = 0xff5a1f;
  secB(S, 0.62 * u, 0.1 * u, 2.1 * u, O, 0, 0, 0); secB(S, 0.66 * u, 0.2 * u, 0.06 * u, O, 0, 0.1 * u, 1.05 * u); secB(S, 0.66 * u, 0.2 * u, 0.06 * u, O, 0, 0.1 * u, -1.05 * u); secB(S, 0.22 * u, 0.22 * u, 0.22 * u, 0xd9a37c, 0, 0.17 * u, -0.85 * u);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) secB(S, 0.008, 0.3, 0.008, 0x2e3338, sx * 0.07, 0.15, sz * 0.2, 0, -sz * 0.6, sx * 0.22);
  const bl = new THREE.Mesh(new THREE.BoxGeometry(0.46 * u, 0.2 * u, 1.6 * u), M.gold); bl.position.set(0, 0.15 * u, 0.1 * u); bl.castShadow = true;
  L.add(secMesh(S), bl); L.visible = false; scene.add(L);
}
const _secA = new V3(), _secB = new V3(), _secC = new V3(), _secUp = new V3(0, 1, 0);
function secRopeDraw(a, b) { const R = sec.rope, len = a.distanceTo(b); R.visible = len > 0.02; if (!R.visible) return; R.position.copy(a).add(b).multiplyScalar(0.5); R.quaternion.setFromUnitVectors(_secUp, _secC.copy(a).sub(b).divideScalar(len)); R.scale.set(1, len, 1); }
function secFree() {
  secVictimFree(); for (const k of ['relay', 'pad', 'rope', 'hook', 'litter']) { const o = sec[k]; if (o) { disposeTree(o); scene.remove(o); sec[k] = null; } }
  for (const m of sec.mats) { if (m.map && m.map !== sec.puffTex) m.map.dispose(); m.dispose(); } sec.mats.length = 0; sec.M = null; if (sec.puffTex) { sec.puffTex.dispose(); sec.puffTex = null; }
}
/* the mission's programs are compiled before the take-off (for the frame's own target: fxCompile), not in the first frames of the flight */
async function secWarm() {
  if (IS_SOFTWARE_GL) return; const v = { x: SEC.BASE[0], y: -50, z: SEC.BASE[1], r: 1, cas: '…', fixed: false };
  try { secRelayBuild(); secRopeBuild(); secVictimBuild(v); for (const o of [sec.relay, sec.vic, sec.litter, sec.rope, sec.hook]) { const p = renderer.compileAsync ? fxCompile(o, scene, true) : null; if (p) await p; } } catch { /* compiled on first sight then */ }
  secVictimFree();
}

/* ---- the run */
function secPick() {
  const S = sec.data.sites, [bx, bz] = SEC.BASE, from = (s) => Math.hypot(s.x / 4 - bx, s.z / 4 - bz), rnd = (a) => a[(Math.random() * a.length) | 0], out = [];
  const mk = (s, urgent) => { const c = urgent ? SEC.URGENT : rnd(SEC.CAS); return { x: s.x / 4, z: s.z / 4, y: s.y / 4, fixed: false, n: s.n, r: [1.25, 1.05, 0.9][s.n - 1], cas: c[0], rate: c[1] * (urgent ? 1 : 0.8 + 0.2 * s.n), site: S.indexOf(s) }; };
  if (sec.fix) return sec.fix.filter((i) => S[i]).map((i, k) => mk(S[i], sec.variant === 'hopital' && k === 0));
  if (sec.variant === 'hopital') { const pool = S.filter((s) => s.n >= 2 && from(s) < 520); return [mk(rnd(pool.length ? pool : S), true)]; }
  for (const [n, far] of [[1, 260], [2, 420], [3, 560]]) { const free = (s) => from(s) < far && from(s) > 60 && !out.some((o) => o.site === S.indexOf(s)); let pool = S.filter((s) => s.n === n && free(s)); if (!pool.length) pool = S.filter(free); if (pool.length) out.push(mk(rnd(pool), false)); }
  return out;
}
/* every way out of a start that fails says why: a toast that stays 9 s, the same line under the menu's title until something else is said
   there, and console.warn('secours: …') with what was found (the level, the district, the start) */
function secFail(why, info) {
  secFree(); secGiveBack(); const msg = 'Secours en calanques : ' + why;
  try { scanStatus(msg); } catch { /* no status line */ }
  try { console.warn('secours: ' + why, JSON.stringify({ level: world.cityId, district: dist.list ? dist.list[dist.cur].id : '', state: game.state, at: depart.at, busy: depart.busy, lite: LITE, ...(info || {}) })); } catch { /* nothing to print */ }
  toast(msg, 9000); secEvent('echec', { why }); return false;
}
async function secStart(opt) {
  if (sec.on) return false;
  if (sec.busy) { console.warn('secours: a start is already under way'); return false; }
  if (typeof tuto !== 'undefined' && tuto.on) { console.warn('secours: the tutorial is running'); toast('Secours en calanques : termine ou passe d\'abord le tutoriel.', 6000); return false; }
  sec.busy = true; let saved, prevPlay = null;                                            // saved: the start of free roam the player had kept for Marseille global, while the level opens on Callelongue
  try {
    const o = typeof opt === 'string' ? { variante: opt } : opt || {}; let variant = o.variante === 'hopital' ? 'hopital' : 'relais';
    if (LITE && variant === 'hopital') { variant = 'relais'; toast('Sur téléphone : le relais de Callelongue (l\'héliportage traverse toute la ville).', 5000); }
    if (game.state === 'replay') stopReplay(); if (game.state === 'play' || game.state === 'paused' || game.state === 'finished') goHome();
    if (!(await tutoLourdOk('global'))) { console.warn('secours: the whole city was refused on this phone (« Rester léger »)'); return false; }
    prevPlay = settings.play;
    if (world.cityId !== 'global' || !world.city || world.monde) {
      /* the level opens straight on Callelongue (districtFirst reads the saved start of free roam): neither the 50 MB of the centre
         nor a jump of 2 km across the map, which a phone pays for in memory and seconds */
      saved = store.get('drone-bureau-depart-global'); if (saved === null || saved === undefined) saved = '';
      store.set('drone-bureau-depart-global', JSON.stringify({ x: SEC.SPAWN[0], z: SEC.SPAWN[1] })); if (!freeRoam()) setPlay('libre', true);
      for (let n = 0; levelBusy && n < 240; n++) await new Promise((r) => setTimeout(r, 250));      // a level still opening (the one played last): setLevel would do nothing
      await setLevel('global');
      store.set('drone-bureau-depart-global', saved); saved = undefined;
    }
    if (world.cityId !== 'global' || !world.city) return secFail('Marseille global n\'a pas pu s\'ouvrir.', { prevPlay });
    if (!(await secLoad())) return secFail('les données de la mission manquent (levels/global/secours.json).');
    for (let n = 0; (depart.busy || levelBusy) && n < 240; n++) await new Promise((r) => setTimeout(r, 250));       // a start still being applied (the level just opened): departApply would be refused
    if (isCar()) setCraft('quad');
    sec.prev = { play: prevPlay, delivery: settings.delivery, combat: settings.combat, near: dist.near, at: depart.at ? { x: depart.at.x, z: depart.at.z } : null, ia: ia.n };
    if (settings.delivery) setDelivery(false); if (settings.combat) setCombat(false); setPlay('libre', true); ia.n = 0;
    const here = () => !!dist.list && dist.list[dist.cur].id === 'global-cal1' && !!depart.at && Math.hypot(depart.at.x - SEC.SPAWN[0], depart.at.z - SEC.SPAWN[1]) < 6;
    let went = here() ? true : await departApply({ x: SEC.SPAWN[0], z: SEC.SPAWN[1] });
    if (world.cityId !== 'global' || !dist.list || dist.list[dist.cur].id !== 'global-cal1') {
      const line = $('scan-status') ? $('scan-status').textContent : '';
      return secFail(went === false && depart.busy ? 'un autre chargement était en cours. Réessaie.' : 'Callelongue n\'a pas pu se charger' + (line ? ` (${line})` : '') + '. Réessaie.', { went, line });
    }
    sec.variant = variant; sec.fix = Array.isArray(o.sites) ? o.sites : null; sec.rects = null; sec.way = null; sec.hosp = null;
    await secWarm();                                                       // before sec.on: secFrame leaves a mission it finds in the menu
    for (let n = 0; depart.busy && n < 240; n++) await new Promise((r) => setTimeout(r, 250));      // another start applied meanwhile (a place link still settling): ours again
    if (!here()) went = await departApply({ x: SEC.SPAWN[0], z: SEC.SPAWN[1] });
    if (depart.busy || game.state !== 'menu' || world.cityId !== 'global' || dist.list[dist.cur].id !== 'global-cal1') return secFail('le départ a changé pendant la préparation. Réessaie.', { went });
    sec.on = true;
    document.body.classList.add('sec-on'); secUi();
    startGame();                                                           // → resetRun → secReset: the run itself
    if (game.state !== 'play') { sec.on = false; document.body.classList.remove('sec-on'); return secFail('le décollage a été refusé. Réessaie.'); }
    secEvent('start', { variant });
    return true;
  } catch (e) { console.error(e); sec.on = false; document.body.classList.remove('sec-on'); secFree(); return secFail('la mission n\'a pas pu démarrer (' + (e && e.message || e) + ').'); }
  finally { if (saved !== undefined) store.set('drone-bureau-depart-global', saved); if (!sec.on && prevPlay && settings.play !== prevPlay && game.state !== 'play') setPlay(prevPlay, true); sec.busy = false; }
}
/* from resetRun (04-game.js): a new run of the mission (take-off, « Recommencer ») */
function secReset() {
  if (!sec.on) return;
  secRelayBuild(); secRopeBuild(); sec.rope.visible = sec.hook.visible = sec.litter.visible = false;
  Object.assign(sec, { list: secPick(), i: 0, t: 0, started: false, scores: [], over: false, scrape: 0, knockCd: 0, said: '', kWant: SEC.K, kNow: SEC.K, cap: 9, capT: 0, shake: 0, shakeT: 0, shakeS: 0 }); sec.carry.length = 0; $('sec-fin').hidden = true;
  if (typeof nature !== 'undefined') { nature.shown = -1e9; nature.inCore = false; }       // the Parc's line again at the start of every run
  if (!sec.list.length) { sec.phase = 'off'; return; }
  secNext(true);
}
function secNext(first) {
  const v = sec.list[sec.i], n = sec.list.length; Object.assign(sec, { phase: 'vers', etat: 100, rate: v.rate, hold: 0, drop: 0, inCol: false, aimT: 0, kWant: SEC.K });
  secVictimBuild(v); sec.tgt.set(v.x, v.y + 0.4, v.z); secAim(); sec.lastPos.copy(drone.pos);
  sec.osd = `Secours · randonneur <b>${sec.i + 1}</b>/${n}`;
  const where = sec.variant === 'hopital' ? `héliportage : ${secHosp().nom}` : 'dépose : relais de Callelongue';
  if (first) showBanner('Secours en calanques · mission fictive', `Repérer : ${v.cas.toLowerCase()} sur un sentier, fumigène orange — ${where}`, 4.2);
  else showBanner(`Randonneur ${sec.i + 1}/${n} · ${v.cas}`, 'Repérer : fumigène orange, suis la flèche', 3);
  blip(660, 0.12, 'square', 0.1); blip(880, 0.12, 'square', 0.1, 0, 0.16); blip(660, 0.12, 'square', 0.1, 0, 0.32);
}
function secPicked() {
  const v = sec.list[sec.i], d = drone, U = sec.vic.userData, hosp = sec.variant === 'hopital', H = secHosp(); sec.phase = 'porte'; sec.hold = 0; U.lie.visible = U.col.visible = U.ring.visible = U.beam.visible = U.sign.visible = false;
  sec.bob.set(d.pos.x, v.y + 0.08, d.pos.z); sec.bobP.copy(sec.bob); sec.line = Math.max(SEC.LINE, d.pos.y - sec.bob.y); sec.litter.visible = true; sec.hook.visible = false; sec.carry.push([rec.t, 1e9]);
  if (hosp) { sec.tgt.set(H.pad[0], sec.pad ? sec.pad.position.y + 0.1 : 5, H.pad[1]); sec.kWant = SEC.KURG; } else sec.tgt.set(SEC.BASE[0], sec.relay.position.y + 0.1, SEC.BASE[1]); sec.aimT = 0;
  showBanner('Randonneur hélitreuillé', hosp ? `Déposer sur le toit de l'${H.nom} : vite, mais sans secousses` : 'Déposer au relais de Callelongue, en douceur : chaque secousse lui coûte', 3.4, 'good');
  blip(523, 0.1, 'triangle', 0.16); blip(784, 0.16, 'triangle', 0.16, 0, 0.1); secEvent('treuil', { n: sec.i + 1, etat: Math.round(sec.etat) });
}
function secDelivered(lost) {
  const sc = lost ? 0 : Math.round(sec.etat), c = sec.carry[sec.carry.length - 1]; sec.scores.push(sc); sec.litter.visible = false; sec.rope.visible = false; secVictimFree(); if (c && c[1] > 1e8) c[1] = rec.t;
  secEvent(lost ? 'perdu' : 'depose', { n: sec.i + 1, etat: sc });
  if (!lost) { fanfare(); if (sec.i + 1 < sec.list.length) toast(`Randonneur ${sec.i + 1} à l'abri · état ${sc} %`); }
  if (++sec.i < sec.list.length) { secNext(false); return; }
  secEnd();
}
function secStars(sc) { return sc >= 85 ? 3 : sc >= 65 ? 2 : sc >= 40 ? 1 : 0; }
function secEnd() {
  sec.over = true; sec.phase = 'fin'; sec.kWant = 1; const n = sec.scores.length, ok = sec.scores.filter((s) => s > 0).length, sc = Math.round(sec.scores.reduce((a, b) => a + b, 0) / n), st = secStars(sc), rec0 = secRecords(), old = rec0[sec.variant];
  const isRec = sc > 0 && (!old || sc > old.score || (sc === old.score && sec.t < old.t));         // a run where nobody was brought back is not a record
  if (isRec) { rec0[sec.variant] = { score: sc, t: +sec.t.toFixed(1), n }; store.set(SEC.KEY, JSON.stringify(rec0)); }
  $('sec-fin-k').textContent = sec.variant === 'hopital' ? `Mission fictive · héliportage · ${secHosp().nom}` : 'Mission fictive · relais de Callelongue';
  $('sec-fin-stars').textContent = '★'.repeat(st) + '☆'.repeat(3 - st); $('sec-fin-t').textContent = ok ? `${ok} randonneur${ok > 1 ? 's' : ''} à l'abri · ${fmt(sec.t)}` : 'Les secours prennent le relais';
  $('sec-fin-d').textContent = `État moyen ${sc} % · ${sec.scores.map((s, i) => `randonneur ${i + 1} : ${s ? s + ' %' : 'rejoint par l\'équipe au sol'}`).join(' · ')}${sec.shake >= 1 ? ` · secousses : −${Math.round(sec.shake)} points` : ''}${game.crashes ? ` · ${game.crashes} crash${game.crashes > 1 ? 's' : ''}` : ''}`;
  const R = $('sec-fin-r'); R.hidden = sc <= 0 && !old; R.className = isRec ? 'rec' : ''; R.textContent = isRec ? (old ? `Record battu (avant : ${old.score} % en ${fmt(old.t)})` : 'Premier sauvetage enregistré sur cet appareil') : old ? `Record : ${old.score} % en ${fmt(old.t)}` : '';
  $('sec-fin').hidden = false; $('sec-hud').hidden = true; $('arrow').hidden = true; unlockMouse(); secUi(); secEvent('fin', { variant: sec.variant, score: sc, t: +sec.t.toFixed(1), stars: st, record: isRec, sauves: ok });
}
/* give everything back: the way of playing, the options, the districts' reach, the rivals, the start chosen before */
function secGiveBack() { const P = sec.prev; sec.prev = null; if (!P) return null; dist.near = P.near; ia.n = P.ia; if (P.delivery) setDelivery(true); if (P.combat) setCombat(true); setPlay(P.play, true); return P; }
function secStop(stay) {
  if (!sec.on) return; const over = sec.over; sec.on = false; sec.over = false; sec.phase = 'off'; sec.kNow = sec.kWant = 1; sec.osd = ''; secFree(); document.body.classList.remove('sec-on');
  $('sec-hud').hidden = true; $('sec-fin').hidden = true; $('sec-quit').hidden = true; $('arrow').classList.remove('to-drop', 'to-pick');
  const P = secGiveBack(); secEvent('quit', { over }); secUi();
  if (stay) return;
  if (game.state !== 'menu') goHome();
  if (P && world.cityId === 'global') departApply(P.at);                   // the start the player had before the mission (its district comes back)
}
/* a crash with the hiker under the craft */
function secKnock() { if (!secCarry() || sec.over || sec.knockCd > 0) return; sec.knockCd = 2; sec.etat = Math.max(0, sec.etat - 30); sec.shakeT = 0.8; toast('Crash : le randonneur est secoué, son état chute'); }

/* ---- per physics step (tick, 04-game.js; only in play) */
function secTick(h) {
  if (!sec.on) return;
  const kT = sec.over ? 1 : Math.min(sec.kWant, sec.cap); if (sec.kNow !== kT) sec.kNow = sec.kNow < kT ? Math.min(kT, sec.kNow + 0.8 * h) : Math.max(kT, sec.kNow - 0.6 * h);      // the speed factor never jumps: a jump is a jolt for the stretcher
  if (sec.over) return;
  const d = drone, v = sec.list[sec.i]; if (!v) return; sec.knockCd = Math.max(0, sec.knockCd - h); if (sec.shakeT > 0) sec.shakeT -= h;
  if (!sec.started && !d.landed) sec.started = true; if (sec.started) { sec.t += h; sec.etat = Math.max(0, sec.etat - sec.rate * secPace() * h); }
  if (d.pos.distanceToSquared(sec.lastPos) > 9) { sec.bob.set(d.pos.x, d.pos.y - sec.line, d.pos.z); sec.bobP.copy(sec.bob); sec.hold = 0; sec.drop = 0; }      // put back after a crash, or carried by a test: the stretcher comes with the craft
  sec.lastPos.copy(d.pos);
  if (sec.phase === 'vers') {
    if (!v.fixed) { const s = secSurf(v.x, v.z); if (s !== null) { v.y = s; v.fixed = true; sec.vic.position.y = s; sec.tgt.y = s + 0.4; secDrape(sec.vic.userData.ring, v.x, v.z, s); } }
    const dx = d.pos.x - v.x, dz = d.pos.z - v.z, hd = Math.hypot(dx, dz), up = d.pos.y - v.y, near = hd < 9 && d.state === 'fly';
    if (near && !ventOn() && !d.landed) {                                  // no wind in the sky: the cliffs' own air still moves the craft (a slow swell, a burst now and then)
      const t = (sec.gust += h), a = (0.22 + 0.2 * v.n) * (0.55 + 0.45 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1) + 0.9 * Math.max(0, Math.sin(t * 0.5 + 2)) ** 6), th = 0.6 * Math.sin(t * 0.21) + 1.9 * Math.sin(t * 0.083 + v.x);
      d.vel.x += Math.cos(th) * a * h; d.vel.z += Math.sin(th) * a * h;
    }
    sec.inCol = d.state === 'fly' && !d.landed && hd < v.r && up > SEC.H0 && up < SEC.H1; const slow = d.vel.length() < SEC.VHOV;
    if (sec.inCol && slow) sec.hold += h / SEC.HOLD; else sec.hold = Math.max(0, sec.hold - h / SEC.HOLD * (sec.inCol ? 0.35 : 0.8));
    if (sec.hold >= 1) secPicked();
  } else if (sec.phase === 'porte') {
    secBob(h);
    const hosp = sec.variant === 'hopital', H = secHosp(), cx = hosp ? H.pad[0] : SEC.BASE[0], cz = hosp ? H.pad[1] : SEC.BASE[1], R = hosp ? H.r : SEC.DROP_R, zy = hosp ? (sec.pad && sec.pad.visible ? sec.pad.position.y : null) : sec.relay.position.y;
    const inZone = zy !== null && Math.hypot(sec.bob.x - cx, sec.bob.z - cz) < R && Math.hypot(d.pos.x - cx, d.pos.z - cz) < R + 0.4, low = inZone && sec.bob.y - zy < 0.32, calm = d.vel.length() < 0.55;
    const over = sec.ang / DEG - SEC.SWING;
    if (over > 0 && !sec.touch) {                                          // the stake of the carry: a stretcher that swings past SEC.SWING hurts, the further the more (the gauge flashes and ticks)
      const c = Math.min(SEC.SWING_MAX, over * SEC.SWING_RATE) * h; sec.etat = Math.max(0, sec.etat - c); sec.shake += c; sec.shakeT = 0.35;
      if ((sec.shakeS -= h) <= 0) { sec.shakeS = 0.3; blip(170 + Math.min(40, over) * 3, 0.07, 'sawtooth', 0.09); }
    } else if (sec.shakeS > 0) sec.shakeS -= h;
    if (sec.touch && !inZone) { sec.etat = Math.max(0, sec.etat - 11 * h); sec.shakeT = 0.35; if ((sec.scrape -= h) <= 0) { sec.scrape = 2.5; toast('La civière racle le sol : remonte !'); } }
    if (low && (calm || d.landed)) sec.drop += h / 1.4; else sec.drop = Math.max(0, sec.drop - h);
    if (sec.drop >= 1) { secDelivered(false); return; }
  }
  if (sec.etat <= 0 && !sec.over) { showBanner('Les secours prennent le relais', 'L\'équipe au sol rejoint le randonneur', 3, 'bad'); secDelivered(true); }
}
/* the stretcher: a mass on a rope under the craft (Verlet), dragged a little by the air, stopped by the ground and the roofs */
function secBob(h) {
  const d = drone, B = sec.bob, P = sec.bobP, ax = d.pos.x, ay = d.pos.y - 0.05, az = d.pos.z, vx = B.x - P.x, vy = B.y - P.y, vz = B.z - P.z, k = 1 - 2.2 * h, air = 1 - 0.1 * h;      // the line is damped hard: the stretcher trails the craft's own acceleration, it does not swing back to twice that
  P.copy(B); B.x += ((vx - d.vel.x * h) * k + d.vel.x * h) * air; B.z += ((vz - d.vel.z * h) * k + d.vel.z * h) * air; B.y += vy * (1 - 0.35 * h) - G * h * h;
  if (sec.line > SEC.LINE) sec.line = Math.max(SEC.LINE, sec.line - 0.9 * h);                  // the winch reels in after the pick-up
  const dx = B.x - ax, dy = B.y - ay, dz = B.z - az, L = Math.hypot(dx, dy, dz); sec.taut = L >= sec.line;
  if (sec.taut) { const f = sec.line / L; B.set(ax + dx * f, ay + dy * f, az + dz * f); }
  const g = secSurf(B.x, B.z); sec.touch = g !== null && B.y < g + 0.05; if (sec.touch) { B.y = g + 0.05; B.x -= (B.x - P.x) * Math.min(1, 6 * h); B.z -= (B.z - P.z) * Math.min(1, 6 * h); }
  sec.ang = sec.taut ? Math.acos(clamp((ay - B.y) / sec.line, -1, 1)) : 0;
}

/* ---- per frame (the frame's hud step) */
function secFrame(dt) {
  if (!sec.on) return;
  if (!world.city || world.cityId !== 'global' || world.monde) { secStop(true); return; }       // the level changed under the mission
  if (game.state === 'menu') { secStop(); return; }                                         // « Accueil »: the mission is left
  const q = $('sec-quit'), pause = game.state === 'paused', replay = game.state === 'replay', play = game.state === 'play'; if (q.hidden === pause) q.hidden = !pause;
  const F = $('sec-fin'), fin = sec.over && play; if (F.hidden === fin) F.hidden = !fin;       // the result card gives way to the pause sheet (Échap) and to the replay, and comes back
  const d = drone, t = performance.now() / 1000, night = amb.uni.uNight.value || 0, v = sec.list[sec.i];
  if ((sec.aimT -= dt) <= 0 && !sec.over) { sec.aimT = 0.4; secAim(); if (sec.variant === 'hopital') secPadWatch(); secAhead(); }
  if ((sec.capT -= dt) <= 0) { sec.capT = 0.15; if (play && !sec.over) secCapWatch(); else sec.cap = 9; }
  if (sec.vic) { const U = sec.vic.userData, W = amb.uni.uWindDir.value, PF = U.puffs, N = PF.count, wave = Math.sin(t * 7), P = sec.vic.position, base = (sec.phase === 'vers' ? 0.95 : 0.35) * (1 - 0.5 * night);
    U.arms[0].rotation.z = -2.5 + 0.45 * wave; U.arms[1].rotation.z = 2.5 - 0.45 * wave; U.wav.rotation.y = Math.atan2(d.pos.x - P.x, d.pos.z - P.z);
    for (let i = 0; i < N; i++) { const k = (t * 0.16 + i / N) % 1, sz = 0.25 + 1.7 * k; _secA.set(-0.3 + W.x * k * k * 4.5 + 0.12 * Math.sin(i * 2.4 + t), 0.15 + k * 9, -0.2 + W.y * k * k * 4.5 + 0.12 * Math.cos(i * 1.7 + t)); PF.setMatrixAt(i, _secM4.compose(_secA, camera.quaternion, _secS.set(sz, sz, 1))); PF.setColorAt(i, _secCol.setRGB(base * Math.min(1, k * 8) * (1 - k), 0, 0)); }
    PF.instanceMatrix.needsUpdate = true; PF.instanceColor.needsUpdate = true;
    U.strobe.material.opacity = ((t * 1.6) % 1 < 0.12 ? 1 : 0) * (0.25 + 0.75 * night); U.strobe.scale.setScalar(0.5 + 2.2 * night);
    if (sec.phase === 'vers') { const ok = sec.inCol, c = ok ? 0x35d07f : 0xff7a1a; U.col.material.color.setHex(c); U.ring.material.color.setHex(c); U.col.material.opacity = ok ? 0.05 : 0.09 + 0.03 * Math.sin(t * 3); U.beam.material.opacity = ok ? 0.05 : 0.17 + 0.2 * night; const far = Math.hypot(d.pos.x - P.x, d.pos.z - P.z); U.sign.visible = far < 70 && far > 9; } }      // in the column its wall and the beam fade: the camera is inside them, the ring on the ground turns green
  if (sec.relay) { const U = sec.relay.userData, on = (t * 2.2) % 1 < 0.5; U.blue[0].material.emissiveIntensity = on ? 3 : 0.3; U.blue[1].material.emissiveIntensity = on ? 0.3 : 3; const show = sec.phase === 'porte' && sec.variant === 'relais'; for (const z of U.zone) z.visible = show; if (show) U.zone[3].visible = Math.hypot(d.pos.x - SEC.BASE[0], d.pos.z - SEC.BASE[1]) > 9; }
  if (sec.pad) { const U = sec.pad.userData, H = secHosp(), W = amb.uni.uWindDir.value, w = amb.uni.uWind.value || 0.3; U.sock.rotation.y = Math.atan2(-W.y, W.x) + 0.12 * Math.sin(t * 2.3); U.sock.rotation.z = -Math.max(0.05, 0.9 - w * 1.2) + 0.06 * Math.sin(t * 5.1); U.lm.emissiveIntensity = (1.2 + 2.6 * night) * (0.7 + 0.3 * Math.sin(t * 4)); const show = sec.phase === 'porte'; for (const z of U.zone) z.visible = show; if (show) U.zone[2].visible = Math.hypot(d.pos.x - H.pad[0], d.pos.z - H.pad[1]) > 9; }
  // the winch line going down during the hover; the rope and the stretcher during the carry. In the replay (the stretcher's swing is not
  // recorded) it hangs straight under the replayed craft for the stretches of the flight where a hiker was carried
  if (replay) { let on = false; for (const c of sec.carry) if (rp.t >= c[0] && rp.t < c[1]) on = true; sec.hook.visible = false; sec.litter.visible = on;
    if (on) { _secA.set(d.pos.x, d.pos.y - 0.05, d.pos.z); sec.litter.position.set(d.pos.x, d.pos.y - 0.05 - SEC.LINE, d.pos.z); sec.litter.rotation.set(0, d.yaw, 0); _secB.copy(sec.litter.position); _secB.y += 0.28; secRopeDraw(_secA, _secB); } else sec.rope.visible = false; }
  else if (sec.phase === 'vers' && sec.hold > 0.01 && v) { _secA.set(d.pos.x, d.pos.y - 0.05, d.pos.z); _secB.set(d.pos.x, d.pos.y - 0.05 - sec.hold * Math.max(0, d.pos.y - v.y - 0.25), d.pos.z); sec.hook.visible = true; sec.hook.position.copy(_secB); sec.litter.visible = false; secRopeDraw(_secA, _secB); }
  else if (sec.phase === 'porte') { _secA.set(d.pos.x, d.pos.y - 0.05, d.pos.z); sec.litter.visible = true; sec.litter.position.copy(sec.bob); sec.litter.rotation.set(0, d.yaw, 0); _secB.copy(sec.bob); _secB.y += 0.28; secRopeDraw(_secA, _secB); sec.hook.visible = false; }
  else if (sec.rope) { sec.rope.visible = false; sec.hook.visible = false; sec.litter.visible = false; }
  // the display: who, the gauge, the winch, what to do now
  const H = $('sec-hud'), show = (play || pause) && !sec.over; if (H.hidden === show) H.hidden = !show; if (!show || (sec.hudT -= dt) > 0 || !v) return; sec.hudT = 0.1;
  const e = Math.round(sec.etat), hd = Math.hypot(d.pos.x - v.x, d.pos.z - v.z), up = d.pos.y - v.y, hosp = sec.variant === 'hopital', hit = sec.shakeT > 0, slowed = sec.cap < sec.kWant && sec.kNow < sec.kWant;
  let tip = '';
  if (slowed) tip = 'Quartier en chargement devant : le drone ralentit';
  else if (sec.phase === 'vers') tip = hd > 9 ? 'Repérer : rejoins le fumigène orange' : !sec.inCol ? (hd >= v.r ? 'Hélitreuiller : place-toi à la verticale du randonneur' : up < SEC.H0 ? 'Trop bas : monte à 5 – 15 m' : up > SEC.H1 ? 'Trop haut : descends à 5 – 15 m' : 'Stabilise') : d.vel.length() >= SEC.VHOV ? 'Stationnaire : ne bouge plus' : 'Hélitreuillage… tiens le stationnaire';
  else if (sec.phase === 'porte') tip = hit ? 'Secousses ! La civière se balance : adoucis les commandes' : sec.drop > 0 ? 'Dépose… ne bouge plus' : hosp ? `Déposer : la civière sur l'hélisurface du toit, ${secHosp().nom}` : 'Déposer : la civière dans le cercle vert du relais';
  const sig = `${sec.i}|${sec.phase}|${e}|${Math.round(sec.hold * 50)}|${Math.round(sec.drop * 20)}|${tip}|${Math.floor(sec.t)}|${hit}`; if (sig === sec.said) return; sec.said = sig;
  $('sec-who').textContent = `Randonneur ${sec.i + 1}/${sec.list.length}`; $('sec-what').textContent = `${v.cas} · ${fmt(sec.t)}`;
  $('sec-etat').style.width = e + '%'; $('sec-etat').className = e < 35 ? 'bad' : e < 65 ? 'mid' : ''; $('sec-pct').textContent = e + ' %'; H.classList.toggle('hit', hit);
  const tr = $('sec-treuil-row'), w = sec.phase === 'vers' ? sec.hold : sec.drop, on = w > 0.005; if (tr.hidden === on) tr.hidden = !on; if (on) { $('sec-treuil').style.width = Math.round(w * 100) + '%'; $('sec-treuil-l').textContent = sec.phase === 'vers' ? 'Treuil' : 'Dépose'; }
  $('sec-tip').textContent = tip;
}
/* the helipad is set on the roof once its district is built (the height is the roof's own), and hidden when that district is let go */
function secPadWatch() {
  const H = secHosp(), [px, pz] = H.pad; let top = null;
  for (let a = 0; a < 8; a++) { const s = secSurf(px + Math.cos(a * 0.785) * H.r * 0.8, pz + Math.sin(a * 0.785) * H.r * 0.8); if (s === null) { top = null; break; } top = Math.max(top ?? -1e9, s); }
  if (top === null) { if (sec.pad) sec.pad.visible = false; return; }
  if (!sec.pad) secPadBuild(top); sec.pad.visible = true; if (Math.abs(sec.pad.position.y - top) > 0.01) sec.pad.position.y = top; if (sec.phase === 'porte') sec.tgt.y = top + 0.1;
}

/* ---- the menu, the address, the bridge */
function secUi() {
  if (!$('sec-go-relais')) return; const rec0 = secRecords(), txt = (k) => (rec0[k] && rec0[k].score > 0 ? ` · record ${rec0[k].score} % en ${fmt(rec0[k].t)}` : ''), note = secHospNote();
  $('sec-go-relais').lastElementChild.textContent = `Mission fictive · trois randonneurs à hélitreuiller sur les sentiers, déposés au relais de Callelongue${txt('relais')}`;
  $('sec-go-hopital').lastElementChild.textContent = `Mission fictive · un randonneur à héliporter jusqu'au toit de l'${secHosp().nom}${note ? ` (${note})` : ''}${txt('hopital')}`;
  $('sec-go-hopital').hidden = LITE;
}
{ const M = $('missions');
  if (M) {
    M.hidden = false;
    M.insertAdjacentHTML('beforeend', '<button type="button" class="mission" id="sec-go-relais"><b>Secours en calanques · relais</b><span></span></button><button type="button" class="mission" id="sec-go-hopital"><b>Secours en calanques · héliportage</b><span></span></button>');
    $('sec-go-relais').addEventListener('click', () => secStart('relais')); $('sec-go-hopital').addEventListener('click', () => secStart('hopital'));
  }
  $('sec-quit').addEventListener('click', () => secStop()); $('sec-fin-quit').addEventListener('click', () => secStop());
  $('sec-fin-again').addEventListener('click', () => { $('sec-fin').hidden = true; startGame(); });
  $('sec-fin-note').textContent = SEC.NOTE;
  if (window.__tarpin) { window.__tarpin.missions = window.__tarpin.missions || {}; window.__tarpin.missions.secours = (opt) => secStart(opt); window.__tarpin.missions.secoursQuitter = () => secStop(); }
  /* ?mission=secours (&variante=hopital): Marseille global opens on Callelongue, then the mission starts by itself */
  let q = null; try { q = new URLSearchParams(location.search); } catch { /* no address */ }
  if (q && q.get('mission') === 'secours') {
    sec.boot = q.get('variante') === 'hopital' ? 'hopital' : 'relais'; let dep;
    if (!LITE || TELEPHONE_GRAND) { store.set('drone-bureau-niveau', 'global'); store.set('drone-bureau-niveau-essai', ''); dep = store.get('drone-bureau-depart-global') || ''; store.set('drone-bureau-depart-global', JSON.stringify({ x: SEC.SPAWN[0], z: SEC.SPAWN[1] })); }
    try { q.delete('mission'); q.delete('variante'); const s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch { /* the address stays */ }
    let n = 0; const iv = setInterval(() => {
      const ready = game.state === 'menu' && !levelRestore.busy && !levelBusy && !depart.busy && $('loading').hidden !== false && (LITE || (world.city && world.cityId === 'global' && city.col));
      if (!ready && ++n < 240) return; clearInterval(iv);
      if (dep !== undefined) store.set('drone-bureau-depart-global', dep);       // the start saved before the link is the player's again
      secStart(sec.boot);
    }, 500);
  }
}
queueMicrotask(() => { secUi(); if (window.__game) Object.assign(window.__game, { sec, SEC, secStart, secStop, secSurf, secAim, secClear, secK, secHosp, secAhead, secDistAt, secBuilt }); });
