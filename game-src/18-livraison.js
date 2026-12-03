/* ------------------------------------------------------------------ Livraison (experimental)
   A five-minute shift as a courier, by drone or by scooter: an order names a real restaurant of the level (OpenStreetMap) and a real
   address (Base Adresse Nationale). Each has a zone on the roadway in front of it: stop in the first to take the bag, in the second
   to hand it over. The clock of the order starts at the pick-up; the fare is a base, the distance, and a tip that melts with the
   delay and with every knock the bag takes. Deliveries in a row on time raise the fares. The best shift of each craft is kept. */
const LIV = { SHIFT: 300, RZ: 3.4, HOLD: 0.55, THROW: 10.5, GRAV: 5.2, KINDS: ['Restaurant', 'Snack', 'Café', 'Bar', 'Pub', 'Glacier', 'Boulangerie', 'Pâtisserie'], PICK: 0xff7a1a, DROP: 0x35d07f };
GAME_KEYS.add('KeyK');
const liv = { ready: false, key: '', restos: [], segs: null, state: 'off', order: null, clock: LIV.SHIFT, started: false, last: false, over: false, earned: 0, n: 0, streak: 0, hold: 0, t: 0, dmg: 0, dmgCd: 0,
  safe: new V3(), safeYaw: 0, safeT: 0, hasSafe: false, zone: null, zoneAt: new V3(), pkg: null, best: 0, sig: '', shot: null, fly: null, arc: null, arcOn: false, fireWas: false, pop: 0, longest: 0, a: new V3(), b: new V3() };
const eur = (v) => v.toFixed(2).replace('.', ',') + ' €', mmss = (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const livOn = () => settings.delivery && world.city && !world.monde && liv.ready;
const livRecKey = () => `${world.cityId || 'ville'}:${settings.craft}`;
function livRecords() { try { return JSON.parse(store.get('drone-bureau-livraison') || '{}') || {}; } catch { return {}; } }

/* what the level offers: its restaurants (pack) and its roadways, as segments [ax, az, bx, bz, width in metres] */
function livPrepare() {
  const key = world.city && !world.monde && city.data ? city.key : ''; if (key === liv.key) return; liv.key = key; liv.ready = false; liv.restos = []; liv.segs = null; if (!key || !streetView.ix) return;
  const H = city.data.head, S = city.col.S, seg = [];
  for (const r of H.roads || []) for (let i = 0; i < r.pts.length - 1; i++) seg.push(r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1], r.w || 5);
  liv.segs = new Float32Array(seg); liv.restos = (H.restos || []).map(([x, z, kind, name]) => ({ x: x / S, z: z / S, kind, name, zone: undefined }));
  liv.ready = seg.length > 0 && streetView.ix.A.length > 0;
}
function livInPlay(x, z) {
  const H = city.data.head, m = 12 / city.col.S, inb = (b) => b && x > b[0] + m && x < b[2] - m && z > b[1] + m && z < b[3] - m, wb = world.bounds;
  return H.box ? inb(H.box) || (H.boxes || [H.box2]).some(inb) : x > wb.min.x + m && x < wb.max.x - m && z > wb.min.z + m && z < wb.max.z - m;
}
/* the spot on the roadway in front of a door: on the nearest street, on the door's side of it */
function livStreet(x, z) {
  if (natureCoreLocal(x, z)) return null;                                  // no kitchen and no customer in the core of the Parc national (52-nature.js)
  const S = city.col.S, G = liv.segs; let best = 60 / S, px = 0, pz = 0, w = 5;
  for (let i = 0; i < G.length; i += 5) {
    const ax = G[i], az = G[i + 1], ex = G[i + 2] - ax, ez = G[i + 3] - az, L2 = ex * ex + ez * ez || 1e-9, t = clamp(((x - ax) * ex + (z - az) * ez) / L2, 0, 1), qx = ax + ex * t, qz = az + ez * t, d = Math.hypot(x - qx, z - qz);
    if (d < best) { best = d; px = qx; pz = qz; w = G[i + 4]; }
  }
  if (best >= 60 / S) return null;
  const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz) || 1, off = Math.max(0, Math.min(d - 2.5 / S, (w / 2 - 1.3) / S));
  for (const k of [1, 0.5, 0]) { const zx = px + dx / d * off * k, zz = pz + dz / d * off * k, gy = world.groundAt(zx, zz); if (livInPlay(zx, zz) && !pointBlocked(zx, gy + 0.3, zz) && !pointBlocked(zx, gy + 0.9, zz)) return { x: zx, z: zz, y: gy }; }
  return null;
}
function livAddress(i) { const X = streetView.ix, A = X.A, s = A[i * 4 + 3] & 4095; return `${A[i * 4 + 2]}${REP_LABEL[(A[i * 4 + 3] >> 12) & 7]} ${X.names[s]}`; }

/* ---- the zone: a ring on the ground, a column of light seen from afar, a sign with the name */
function livZone(z, kind, text) {
  if (liv.zone) { disposeTree(liv.zone); scene.remove(liv.zone); liv.zone = null; } if (!z) return;
  const S = city.col.S, u = 1 / S, col = kind === 'pick' ? LIV.PICK : LIV.DROP;
  const g = liv.zone = new THREE.Group(); g.position.set(z.x, z.y, z.z); liv.zoneAt.set(z.x, z.y + 1.5 * u, z.z);
  const ring = new THREE.Mesh(new THREE.RingGeometry((LIV.RZ - 0.45) * u, LIV.RZ * u, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthWrite: false, fog: false })); ring.position.y = 0.06 * u;
  const disc = new THREE.Mesh(new THREE.CircleGeometry((LIV.RZ - 0.45) * u, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false, fog: false })); disc.position.y = 0.05 * u;
  const fill = new THREE.Mesh(new THREE.CircleGeometry((LIV.RZ - 0.45) * u, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, fog: false })); fill.position.y = 0.07 * u; fill.scale.setScalar(0.001);
  const beamG = new THREE.CylinderGeometry(LIV.RZ * 0.22 * u, LIV.RZ * 0.62 * u, 46 * u, 24, 1, true); beamG.translate(0, 23 * u, 0);
  const beam = new THREE.Mesh(beamG, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const c = newCanvas(640, 160), x = c.getContext('2d'); x.fillStyle = 'rgba(12,24,34,0.88)'; x.beginPath(); x.roundRect(4, 4, 632, 152, 28); x.fill(); x.lineWidth = 8; x.strokeStyle = '#' + col.toString(16).padStart(6, '0'); x.stroke();
  x.fillStyle = '#' + col.toString(16).padStart(6, '0'); x.font = '700 40px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(kind === 'pick' ? 'RETRAIT' : 'LIVRAISON', 320, 46);
  x.fillStyle = '#f3efe4'; let fs = 62; x.font = `800 ${fs}px system-ui, sans-serif`; while (x.measureText(text).width > 590 && fs > 26) { fs -= 4; x.font = `800 ${fs}px system-ui, sans-serif`; } x.fillText(text, 320, 106);
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: toTex(c, true, false), transparent: true, depthTest: false, fog: false })); sign.scale.set(11 * u, 2.75 * u, 1); sign.position.y = 9.5 * u; sign.renderOrder = 20;
  for (const m of [ring, disc, fill, beam, sign]) { m.userData.noAO = true; m.renderOrder = m.renderOrder || 8; g.add(m); } g.userData = { ring, fill, beam, sign }; scene.add(g);
}
function livPackage(on) {
  if (!liv.pkg) { const g = liv.pkg = new THREE.Group(), bag = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.046, 0.04), new THREE.MeshStandardMaterial({ color: 0xc9a26b, roughness: 0.9 })), band = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.012, 0.042), new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6, emissive: 0x7a3000, emissiveIntensity: 0.6 })); band.position.y = 0.006; bag.castShadow = true; g.add(bag, band); drone.group.add(g); }
  liv.pkg.visible = !!on; if (isCar()) liv.pkg.position.set(0, 0.012, 0.075); else liv.pkg.position.set(0, -0.036, 0);
}

/* ---- what is in the bag, and what is said on the doorstep: Marseille on the menu and in the mouth
   A dish that fits the kind of kitchen the order comes from, a word of the street for a long throw, and the customer's own on delivery
   (quick, on time, late, or the bag in pieces). */
const LIV_PLATS = {
  Restaurant: ['une bouillabaisse', 'des pieds paquets', 'un aïoli complet', 'une daube provençale', 'des supions en persillade', 'des alouettes sans tête', 'une soupe au pistou', 'une pizza moitié-moitié'],
  Snack: ['un cornet de panisses', 'une pizza moitié-moitié', 'un chichi frégi', 'un pan-bagnat', 'une barquette de panisses, sel et poivre'],
  'Café': ['deux cafés serrés', 'un café serré et son verre d\'eau', 'une noisette et un croissant'],
  Bar: ['un pastis et sa carafe', 'une mauresque', 'une tomate', 'un perroquet'], Pub: ['un pastis et sa carafe', 'une mauresque', 'une tomate', 'un perroquet'],
  Glacier: ['deux boules, calisson et lavande', 'un cornet pistache qui fond déjà', 'une glace à la fleur d\'oranger'],
  Boulangerie: ['des navettes à la fleur d\'oranger', 'une pompe à l\'huile', 'une fougasse aux olives', 'six navettes et une baguette'],
  'Pâtisserie': ['un colombier', 'des navettes de Saint-Victor', 'un gibassié', 'une tarte tropézienne'], Cuisine: ['le plat du jour', 'une pizza moitié-moitié', 'un cornet de panisses', 'des navettes à la fleur d\'oranger', 'deux cafés serrés'] };
const LIV_MOTS = {
  loin: ['T\'es un fada !', 'Oh fan de chichourle !', 'Tarpin loin !', 'Dégun lance comme ça !', 'Mamma mia, ce bras !'], panier: ['Panier !', 'Vé, le lancer !', 'Bien joué, collègue !'], court: ['Largué !', 'Zou, c\'est livré !'],
  vite: ['« Déjà ? T\'es un chef ! »', '« Encore chaud, merci minot ! »', '« Tarpin rapide ! »'], bien: ['« Merci, collègue ! »', '« Adieu, et merci ! »', '« Impeccable. »'],
  tard: ['« C\'est froid, peuchère… »', '« Il était temps ! »', '« Tu es passé par Aubagne ? »'], casse: ['« C\'est quoi, cette bouillie ? »', '« Oh, tu l\'as fait tomber ou quoi ? »'] };
const livPick = (list) => list[(Math.random() * list.length) | 0], livCap = (s) => s[0].toUpperCase() + s.slice(1);
/* ---- orders */
function livNewOrder(quiet) {
  const car = isCar(), S = city.col.S, p = drone.pos, X = streetView.ix, A = X.A, na = A.length / 4, R = liv.restos;
  const [p0, p1] = car ? [70, 380] : [90, 520], [d0, d1] = car ? [220, 620] : [300, 950]; let from = null;
  for (const wide of [1, 1.8, 4]) {                                                              // a kitchen at the right distance; wider if the neighbourhood has none
    const pool = R.filter((r) => { const d = Math.hypot(r.x - p.x, r.z - p.z) * S; return d > p0 / wide && d < p1 * wide && r.zone !== false && r !== liv.lastFrom; });
    for (let k = 0; k < 14 && pool.length && !from; k++) { const r = pool.splice((Math.random() * pool.length) | 0, 1)[0]; if (r.zone === undefined) r.zone = livStreet(r.x, r.z) || false; if (r.zone) from = { name: r.name, kind: LIV.KINDS[r.kind] || 'Restaurant', zone: r.zone, r }; }
    if (from) break;
  }
  for (let k = 0; k < 200 && !from; k++) { const i = (Math.random() * na) | 0, x = A[i * 4] / 2 / S, z = A[i * 4 + 1] / 2 / S, d = Math.hypot(x - p.x, z - p.z) * S; if (d < p0 || d > p1 * 2.5) continue; const zn = livStreet(x, z); if (zn) from = { name: livAddress(i), kind: 'Cuisine', zone: zn }; }   // a level without restaurants: an address plays the kitchen
  let to = null;
  for (let k = 0; k < 400 && from && !to; k++) { const i = (Math.random() * na) | 0, x = A[i * 4] / 2 / S, z = A[i * 4 + 1] / 2 / S, d = Math.hypot(x - from.zone.x, z - from.zone.z) * S; if (d < d0 || d > d1 * (k > 250 ? 2 : 1)) continue; const zn = livStreet(x, z); if (zn) to = { label: livAddress(i), zone: zn }; }
  if (!from || !to) { liv.order = null; liv.state = 'none'; livZone(null); return; }
  const dist = Math.hypot(to.zone.x - from.zone.x, to.zone.z - from.zone.z) * S, route = dist * (car ? 1.35 : 1.08), par = route / (car ? 7.8 : 12.5) + 8, km = route / 1000;
  from.plat = livPick(LIV_PLATS[from.kind] || LIV_PLATS.Cuisine); liv.lastFrom = from.r || null; liv.order = { from, to, dist, route, par, base: 2.5 + 1.3 * km, tipMax: 2 + 2 * km }; liv.state = 'pick'; liv.hold = 0; liv.t = 0; liv.dmg = 0; livPackage(false); livZone(from.zone, 'pick', from.name);
  const what = `${from.plat}, à livrer : ${to.label} · ${Math.round(route / 10) * 10} m · jusqu'à ${eur((liv.order.base + liv.order.tipMax + 1.5) * livMult())}`;
  if (quiet) toast(`Commande : ${from.name} — ${what}`); else { showBanner(`${from.kind} · ${from.name}`, what, 3.2); blip(880, 0.09, 'triangle', 0.16); blip(1175, 0.12, 'triangle', 0.16, 0, 0.1); }
}
const livMult = () => 1 + 0.05 * Math.min(5, liv.streak);
function livFare(o, t, dmg) { const late = t / o.par, tip = o.tipMax * clamp((1.6 - late) / 0.6, 0, 1) * Math.max(0, 1 - 0.34 * dmg), express = late <= 0.75 && !dmg ? 1.5 : 0; return { tip, express, total: (o.base + tip + express) * livMult(), late }; }
function livReset() {
  livPrepare(); Object.assign(liv, { state: 'off', order: null, clock: LIV.SHIFT, started: false, last: false, over: false, earned: 0, n: 0, streak: 0, hold: 0, t: 0, dmg: 0, hasSafe: false, lastFrom: null, sig: '', shot: null, again: null, track: null, againOn: false, fireWas: true, longest: 0, slowT: 0 }); if (liv.fly) liv.fly.visible = false; if (liv.ghost) { disposeTree(liv.ghost); scene.remove(liv.ghost); liv.ghost = null; }
  livZone(null); if (liv.pkg) liv.pkg.visible = false; world.gateGroup.visible = !livOn() && !freeRoam(); liv.best = livRecords()[livRecKey()] || 0;
  if (livOn()) livNewOrder();
}
function livEnd() {
  liv.over = true; liv.state = 'over'; liv.order = null; livZone(null); livPackage(false); const rec = livRecords(), k = livRecKey(), best = rec[k] || 0, isRec = liv.earned > best + 0.005;
  if (isRec) { rec[k] = Math.round(liv.earned * 100) / 100; store.set('drone-bureau-livraison', JSON.stringify(rec)); liv.best = rec[k]; }
  showBanner(`Fin du service · ${eur(liv.earned)}`, `${liv.n} livraison${liv.n > 1 ? 's' : ''} · ${liv.n ? eur(liv.earned / liv.n) : eur(0)} par course${isRec ? ' · record !' : best ? ` · record ${eur(best)}` : ''} — K : nouveau service`, 9, isRec ? 'good' : '');
  [523, 659, 784, 1047, 1319].forEach((f, i) => blip(f, 0.16, 'triangle', 0.14, 0, i * 0.09));
}
/* a knock on the way: the bag suffers and the tip with it */
function livKnock(hard) { if (!livOn() || liv.state !== 'drop' || liv.dmgCd > 0) return; liv.dmg = Math.min(3, liv.dmg + (hard ? 2 : 1)); liv.dmgCd = 1.2; toast(liv.dmg >= 3 ? 'Colis en miettes : plus de pourboire' : 'Colis secoué : le pourboire fond'); }

/* ---- per physics step */
function updateDelivery(h) {
  if (liv.fireHeld && !fireWanted().want) liv.fireHeld = false;
  if (!settings.delivery) return; livPrepare(); if (!livOn()) { if (liv.zone) livZone(null); return; }
  const d = drone, S = city.col.S, car = isCar(), sp = d.vel.length() * S; liv.dmgCd = Math.max(0, liv.dmgCd - h);
  if (liv.state === 'off' && !liv.over) livNewOrder();
  if (d.state === 'fly' && (liv.safeT -= h) <= 0 && (car ? d.grounded : true) && !pointBlocked(d.pos.x, d.pos.y, d.pos.z)) { liv.safeT = 1.5; liv.safe.copy(d.pos); liv.safeYaw = d.yaw; liv.hasSafe = true; }
  if (!liv.started && (sp > 1.5 || (!car && !d.landed))) liv.started = true;
  if (liv.started && !liv.over) { liv.clock -= h; if (liv.clock <= 0) { liv.clock = 0; if (liv.state === 'drop') { if (!liv.last) { liv.last = true; toast('Dernière course : livrez ce colis'); } } else { livEnd(); return; } } }
  const o = liv.order; if (!o || liv.over) return;
  { const want = fireWanted().want; if (want && !liv.fireWas) livThrow(); liv.fireWas = want; }
  if (liv.shot) { liv.t += h; livFlight(h); return; }
  if (liv.state === 'drop') { liv.t += h; if (liv.t > o.par * 2.5) { liv.streak = 0; showBanner('Commande annulée', 'le client est parti', 2.2, 'bad'); blip(300, 0.3, 'sawtooth', 0.12, -120); livPackage(false); if (liv.last) { livEnd(); return; } livNewOrder(true); return; } }
  const z = liv.state === 'pick' ? o.from.zone : o.to.zone, dh = Math.hypot(d.pos.x - z.x, d.pos.z - z.z) * S, alt = (d.pos.y - z.y) * S, inside = d.state === 'fly' && dh < LIV.RZ && alt < 5.5 && alt > -2, slow = sp < (car ? 5 : 4.2);
  liv.hold = inside && slow ? liv.hold + h : Math.max(0, liv.hold - h * 2); liv.near = inside && !slow;
  if (liv.zone) { const U = liv.zone.userData, k = clamp(liv.hold / LIV.HOLD, 0, 1); U.fill.scale.setScalar(Math.max(0.001, k)); }
  if (liv.hold < LIV.HOLD) return;
  liv.hold = 0;
  if (liv.state === 'pick') { liv.state = 'drop'; liv.t = 0; liv.dmg = 0; livPackage(true); livZone(o.to.zone, 'drop', o.to.label); showBanner(`${livCap(o.from.plat)} à bord`, `${o.to.label} · ${mmss(o.par)} pour le pourboire entier`, 2.4, 'good'); blip(660, 0.08, 'square', 0.12); blip(990, 0.12, 'square', 0.12, 0, 0.09); return; }
  livDeliver(0);
}
/* the bag is handed over (thrown from `far` metres if it came through the air): the fare falls, and the next order with it */
function livDeliver(far) {
  const o = liv.order, f = livFare(o, liv.t, liv.dmg), bonus = far ? clamp(far * 0.035, 0.5, 4.5) * livMult() : 0, total = f.total + bonus, z = o.to.zone, S = city.col.S;
  liv.earned += total; liv.n++; quartierAdd('eur', total); succ('livraison'); liv.streak = f.late <= 1.6 && liv.dmg < 3 ? liv.streak + 1 : 0; livPackage(false);
  if (far) {                                                                       // through the column: the full show
    if (liv.zone) { if (liv.ghost) { disposeTree(liv.ghost); scene.remove(liv.ghost); } liv.ghost = liv.zone; liv.zone = null; liv.ghostT = 1; liv.ghost.userData.sign.visible = false; liv.ghost.userData.fill.scale.setScalar(1); }      // the column stays a moment and flares
    const c = new V3(z.x, z.y + 0.5, z.z), isRec = far > liv.longest + 0.5; liv.longest = Math.max(liv.longest, far);
    const seen = far >= 50 && liv.track && liv.track.length >= 12; if (seen) liv.again = { pts: liv.track, to: { x: z.x, y: z.y, z: z.z }, until: performance.now() + 12000, cam: null }; liv.track = null;
    showBanner(far >= 50 ? livPick(LIV_MOTS.loin) : far >= 30 ? livPick(LIV_MOTS.panier) : livPick(LIV_MOTS.court), `+ ${eur(total)} · lancer de ${Math.round(far)} m${isRec && liv.n > 1 ? ' (record du service)' : ''} · bonus ${eur(bonus)}${f.express ? ' · express' : ''}${liv.streak > 1 ? ` · série ×${liv.streak}` : ''}${seen ? ' · V : revoir' : ''}`, 3, 'good');
    burst(fxSpark, c, 90, { speed: 4.2, life: 1.1, size: [0.05, 0.012], c0: [2.2, 1.7, 0.5], c1: [0.4, 1.4, 0.6], drag: 1.6, up: 2.2 }); for (const hgt of [5, 9, 13]) burst(fxSpark, new V3(z.x, z.y + hgt / S, z.z), 50, { speed: 3.4, life: 1.5, size: [0.07, 0.015], c0: [0.7, 2.4, 1.1], c1: [1.8, 1.5, 0.3], drag: 1.1, up: 2.0 });
    burst(fxSpark, new V3(z.x, z.y + 2.5, z.z), 60, { speed: 2.6, life: 1.4, size: [0.04, 0.01], c0: [0.6, 2.2, 1.0], c1: [1.6, 1.4, 0.3], drag: 1.2, up: 3.2 });
    boomLight(c, 7, 3.5); thud(0.35, 0.3, 160, 'lowpass'); [784, 988, 1175, 1568, 1976, 2349].forEach((fr, i) => blip(fr, 0.13, 'triangle', 0.15, 0, i * 0.055)); blip(3136, 0.5, 'sine', 0.09, 0, 0.36); blip(1568, 0.6, 'sine', 0.08, 0, 0.36); drone.shake = Math.max(drone.shake, 0.12);
  } else {
    showBanner(`+ ${eur(total)}`, `${mmss(liv.t)}${f.express ? ' · express' : f.late > 1.6 ? ' · en retard' : ''} · pourboire ${eur(f.tip + f.express)}${liv.streak > 1 ? ` · série ×${liv.streak}` : ''} · ${livPick(LIV_MOTS[liv.dmg >= 2 ? 'casse' : f.late <= 0.75 ? 'vite' : f.late <= 1.6 ? 'bien' : 'tard'])}`, 3, f.late > 1.6 ? 'bad' : 'good');
    [1319, 1760, 2093].forEach((fr, i) => blip(fr, 0.11, 'triangle', 0.15, 0, i * 0.07)); blip(2637, 0.3, 'sine', 0.1, 0, 0.22);
  }
  if (liv.last || liv.clock <= 0) { livEnd(); return; } livNewOrder(true);
}
/* F or the left button with a bag on board: it leaves along the line of sight, like a shell but slower. Through the column of the
   address, anywhere along its height: delivered, with a bonus that grows with the distance of the throw. Anywhere else: lost. */
function livThrow() {
  const o = liv.order; if (!o || liv.state !== 'drop' || liv.shot || drone.state !== 'fly' || !liv.pkg || !liv.pkg.visible) return;
  const dir = cannonAim(new V3()), p = muzzle(new V3()).addScaledVector(dir, 0.06);
  if (!liv.fly) {                                                                  // the bag in flight: three times its size, with a glow that carries at a distance
    liv.fly = new THREE.Group(); const bag = liv.pkg.clone(); bag.position.set(0, 0, 0); bag.visible = true; bag.scale.setScalar(3); liv.fly.add(bag); liv.flyBag = bag;
    const c = newCanvas(64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(0.35, 'rgba(255,140,40,0.55)'); gr.addColorStop(1, 'rgba(255,110,20,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: toTex(c, true, false), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); glow.scale.set(0.5, 0.5, 1); glow.userData.noAO = true; liv.fly.add(glow); scene.add(liv.fly);
  }
  liv.fireHeld = true; liv.fly.visible = true; liv.fly.position.copy(p); liv.shot = { p, v: dir.clone().multiplyScalar(LIV.THROW).addScaledVector(drone.vel, 0.6), t: 0, from: p.clone(), trail: 0 }; livPackage(false); liv.track = []; livTrack(p);
  drone.vel.addScaledVector(dir, isCar() ? -0.12 : -0.38); drone.shake = Math.max(drone.shake, 0.3);                                   // the kick of the launch
  burst(fxSpark, p, 18, { speed: 3.2, life: 0.22, size: [0.05, 0.012], c0: [2.2, 1.5, 0.6], c1: [1, 0.35, 0.05], drag: 7, spread: 0.35 }, dir); burst(fxSmoke, p, 7, { speed: 0.8, life: 0.7, size: [0.04, 0.14], c0: [0.85, 0.82, 0.78], drag: 3, alpha: 0.45, spread: 0.6 }, dir); boomLight(p, 2.4, 2.2);
  thud(0.4, 0.13, 240, 'lowpass'); blip(190, 0.09, 'square', 0.1, -90); blip(1500, 1.1, 'sine', 0.05, -1000); thud(0.14, 0.3, 2400, 'highpass');       // thump, pop, and the whistle of the bag going away
}
function livLost() {
  if (liv.shot) { const q = liv.shot.p; burst(fxSmoke, q, 16, { speed: 1.1, life: 0.9, size: [0.06, 0.2], c0: [0.8, 0.72, 0.6], drag: 2.5, alpha: 0.5, up: 0.5 }); burst(fxSpark, q, 12, { speed: 1.6, life: 0.35, size: [0.035, 0.01], c0: [1.6, 1.1, 0.6], c1: [0.6, 0.3, 0.1], drag: 4, up: 0.8 }); thud(0.3 * clamp(1.6 / (0.6 + camera.position.distanceTo(q) * 0.25), 0.2, 1), 0.2, 300, 'lowpass'); }
  liv.shot = null; if (liv.fly) liv.fly.visible = false; liv.streak = 0; showBanner('Raté !', 'colis perdu, commande annulée', 2.2, 'bad'); blip(300, 0.3, 'sawtooth', 0.12, -120);
  if (liv.last || liv.clock <= 0) { livEnd(); return; } livNewOrder(true);
}
/* ---- a long throw, seen again. The path of the bag is kept with the clock of the flight recorder; after a throw of 50 m or more, V (or
   the button « Revoir ») pauses the service and plays the last seconds again, the camera standing by the customer's door to watch the bag
   come in. Échap comes back to the pause menu, and « Reprendre » to the service where it was. */
function livTrack(p) { const T = liv.track; if (T && rec.on && (!T.length || rec.t - T[T.length - 4] >= 0.03)) T.push(rec.t, p.x, p.y, p.z); }
function livAgain() {
  const A = liv.again; if (!A || game.state !== 'play' || !hasReplay()) return;
  openMenu('pause'); startReplay(); if (game.state !== 'replay') return; liv.againOn = true; A.cam = null; seekReplay(Math.max(0, A.pts[0] - 3.5), true);
}
/* per frame of that replay: the bag back on its path; true while the camera by the door has the shot */
function livReplayCam() {
  const A = liv.again; if (!A || !liv.againOn || !liv.fly) return false; const P = A.pts, n = P.length / 4, t = rp.t, t1 = P[(n - 1) * 4], z = A.to, S = city.col.S;
  if (t < P[0] || t > t1) liv.fly.visible = false;
  else { let i = 0; while (i < n - 2 && P[(i + 1) * 4] < t) i++; const a = i * 4, b = a + 4, k = clamp((t - P[a]) / Math.max(1e-3, P[b] - P[a]), 0, 1); liv.fly.visible = true; liv.fly.position.set(lerp(P[a + 1], P[b + 1], k), lerp(P[a + 2], P[b + 2], k), lerp(P[a + 3], P[b + 3], k)); liv.flyBag.rotation.x = t * 11; liv.flyBag.rotation.z = t * 7; }
  if (t < P[0] - 1.2 || t > t1 + 1.6) return false;
  if (!A.cam) { const fx = z.x - P[1], fz = z.z - P[3], L = Math.hypot(fx, fz) || 1, ux = fx / L, uz = fz / L; A.cam = new V3();                 // a little past the column and off to one side; straight above it when walls are in the way
    const m = (n >> 1) * 4, sees = (i) => { for (let k = 1; k < 16; k++) { const f = k / 16; if (pointBlocked(lerp(A.cam.x, P[i + 1], f), lerp(A.cam.y, P[i + 2], f), lerp(A.cam.z, P[i + 3], f))) return false; } return true; };      // from where the bag is seen at mid-flight and as it comes in
    for (const [back, side, up] of [[5, 6, 4], [5, -6, 4], [-4, 7, 6], [6, 8, 14], [6, -8, 14], [-6, 0, 24], [0, 0, 40]]) { A.cam.set(z.x + (ux * back - uz * side) / S, z.y + up / S, z.z + (uz * back + ux * side) / S); if (!pointBlocked(A.cam.x, A.cam.y, A.cam.z) && sees(m) && sees((n - 2) * 4)) break; } }
  rp.onboard = false; setFov(58); camera.position.copy(A.cam); camera.lookAt(liv.fly.visible ? liv.fly.position : t < P[0] ? drone.pos : liv.a.set(z.x, z.y + 1.5 / S, z.z)); return true;
}
$('btn-again').addEventListener('click', livAgain);
function livReplayEnd() { if (!liv.againOn) return; liv.againOn = false; if (liv.fly && !liv.shot) liv.fly.visible = false; }
function livFlight(h) {
  const s = liv.shot, z = liv.order.to.zone, S = city.col.S; s.v.y -= LIV.GRAV * h; s.p.addScaledVector(s.v, h); s.t += h; liv.fly.position.copy(s.p); liv.flyBag.rotation.x += 11 * h; liv.flyBag.rotation.z += 7 * h; livTrack(s.p);
  if ((s.trail -= h) <= 0) { s.trail = 0.012; burst(fxSpark, s.p, 2, { speed: 0.25, life: 0.55, size: [0.045, 0.006], c0: [2.0, 1.25, 0.4], c1: [0.9, 0.2, 0.02], drag: 3, jitter: 0.02 }); }     // a ribbon of sparks behind it
  const dh = Math.hypot(s.p.x - z.x, s.p.z - z.z) * S, up = (s.p.y - z.y) * S;
  if (dh < LIV.RZ && up > -1.5 && up < 46) { const far = Math.hypot(s.from.x - z.x, s.from.z - z.z) * S; liv.shot = null; liv.fly.visible = false; liv.slowT = 0.32; livDeliver(Math.max(1, far)); return; }
  if (s.t > 9 || s.p.y < groundUnder(s.p) + 0.01 || pointBlocked(s.p.x, s.p.y, s.p.z)) livLost();
}
/* the aiming aid, while a bag is on board: nine dots for the first instants of the flight; green when
   the whole throw would cross the column (the full path is worked out, only its start is drawn) */
function livArc() {
  const show = livOn() && game.state === 'play' && liv.state === 'drop' && !liv.shot && !liv.over && drone.state === 'fly' && liv.order, N = 9;
  if (!liv.dots) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const c = newCanvas(32), x = c.getContext('2d'), dummy = 0; x.fillStyle = 'rgba(0,0,0,0.6)'; x.beginPath(); x.arc(16, 16, 15, 0, 6.2832); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(16, 16, 10, 0, 6.2832); x.fill();       // a bright dot with a dark rim: read on the sky as on a wall
    liv.dots = new THREE.Points(g, new THREE.PointsMaterial({ size: 11, sizeAttenuation: false, map: toTex(c, true, false), vertexColors: true, transparent: true, depthTest: false, depthWrite: false, fog: false })); liv.dots.frustumCulled = false; liv.dots.renderOrder = 19; liv.dots.userData.noAO = true; scene.add(liv.dots); }
  liv.dots.visible = !!show; liv.arcOn = false; if (!show) return;
  const P = liv.dots.geometry.attributes.position, C = liv.dots.geometry.attributes.color, z = liv.order.to.zone, S = city.col.S, p = muzzle(liv.a), v = cannonAim(liv.b), dt = 0.085; p.addScaledVector(v, 0.06); v.multiplyScalar(LIV.THROW).addScaledVector(drone.vel, 0.6); let n = 0, hit = false;
  for (let k = 0; k < 64; k++) {                                                   // steps 2 to 12 are drawn; the rest only says whether the column is reached
    v.y -= LIV.GRAV * dt; p.addScaledVector(v, dt);
    if (k >= 1 && n < N) { P.setXYZ(n, p.x, p.y, p.z); n++; }
    const dh = Math.hypot(p.x - z.x, p.z - z.z) * S, up = (p.y - z.y) * S; if (dh < LIV.RZ && up > -1.5 && up < 46) { hit = true; break; }
    if (p.y < groundUnder(p) || pointBlocked(p.x, p.y, p.z)) break;
  }
  const r = hit ? 0.2 : 1, g2 = hit ? 1 : 0.48, b2 = hit ? 0.45 : 0.1; for (let i = 0; i < n; i++) C.setXYZ(i, r, g2, b2);
  P.needsUpdate = C.needsUpdate = true; liv.dots.geometry.setDrawRange(0, n); liv.arcOn = hit;
}
/* ---- per frame: the zone breathes, the board is kept up to date */
function updateDeliveryHud(dt) {
  if (liv.ghost) { liv.ghostT -= dt * 0.8; const k = Math.max(0, liv.ghostT), U = liv.ghost.userData, e = 1 - k; U.beam.material.opacity = 0.75 * k; U.beam.scale.set(1 + 1.8 * e, 1 + 0.4 * e, 1 + 1.8 * e); U.ring.scale.set(1 + 3 * e, 1, 1 + 3 * e); U.ring.material.opacity = k; U.fill.material.opacity = 0.7 * k; if (k <= 0) { disposeTree(liv.ghost); scene.remove(liv.ghost); liv.ghost = null; } }
  if (liv.slowT > 0) liv.slowT -= dt;
  livArc(); const el = $('liv'), on = livOn() && game.state === 'play'; if (el.hidden === on) el.hidden = !on;
  { const b = $('btn-again'), show = on && !!liv.again && performance.now() < liv.again.until; if (b.hidden === show) b.hidden = !show; }
  if (!on) return;
  if (liv.zone) { const U = liv.zone.userData, t = performance.now() * 0.001, k = 1 + 0.06 * Math.sin(t * 4); U.ring.scale.set(k, 1, k); U.beam.material.opacity = 0.13 + 0.05 * Math.sin(t * 2.3); const dc = camera.position.distanceTo(liv.zone.position), s = clamp(dc / 14, 1, 7) / city.col.S; U.sign.scale.set(11 * s, 2.75 * s, 1); U.sign.position.y = (7 + 2.5 * clamp(dc / 14, 1, 7)) / city.col.S; }
  const o = liv.order, S = city.col.S; let step = '', name = '', sub = '', fill = 0, tone = '';
  if (liv.over) { step = 'Service terminé'; name = eur(liv.earned); sub = 'K : nouveau service'; }
  else if (!o) { step = 'Aucune commande'; sub = 'pas de restaurant à portée'; }
  else if (liv.state === 'pick') { step = `Retrait · ${o.from.kind}`; name = o.from.name; sub = `puis ${o.to.label} · ${Math.round(Math.hypot(drone.pos.x - o.from.zone.x, drone.pos.z - o.from.zone.z) * S)} m${liv.near ? ' · ralentissez dans la zone' : ''}`; }
  else { const f = livFare(o, liv.t, liv.dmg); step = `${liv.last ? 'Dernière course' : 'Livraison'} · ${o.from.plat}`; name = o.to.label; sub = `${mmss(liv.t)} / ${mmss(o.par)} · ${eur(f.total)}${liv.dmg ? ' · colis secoué' : ''}${liv.near ? ' · ralentissez dans la zone' : liv.shot ? ' · colis en vol' : liv.arcOn ? ' · F : lancez !' : ''}`; fill = clamp(liv.t / (o.par * 1.6), 0, 1); tone = f.late <= 0.75 ? 'fast' : f.late <= 1 ? '' : f.late <= 1.6 ? 'slow' : 'late'; }
  const sig = `${step}|${name}|${sub}|${liv.n}|${liv.earned.toFixed(2)}|${Math.round(fill * 100)}|${tone}`; if (sig === liv.sig) return; liv.sig = sig;
  $('liv-money').textContent = eur(liv.earned); $('liv-n').textContent = `${liv.n} livraison${liv.n > 1 ? 's' : ''}${liv.streak > 1 ? ` · série ×${liv.streak}` : ''}`; $('liv-rec').textContent = liv.best ? `record ${eur(liv.best)}` : '';
  $('liv-step').textContent = step; $('liv-name').textContent = name; $('liv-sub').textContent = sub; $('liv-fill').style.width = `${(fill * 100).toFixed(0)}%`; el.dataset.tone = tone; el.dataset.state = liv.state;
}
