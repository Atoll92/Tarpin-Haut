/* ------------------------------------------------------------------ « Spots »: legendary passages of free flight (4 December 2026)
   For players who do not race: passages spread over Marseille global that light up once flown, as the gaps of Tony Hawk or Forza. Each is a
   shape tested against the craft's path, never a plain hoop, and each was checked in the packs (tools/tests/k88.py: the line flown, near
   misses refused, nothing through a wall or a model without collisions). Coordinates are level axes of « Marseille global », game units
   (1 unit = 4 m), y as the world's (the sea at about -3.4).
   Kinds:
     portal  a rectangle crossed (centre c, facing yaw as the gates do, half width w across, half height h); `v` minimum speed (m/s)
     seq     portals crossed in order within `t` seconds; `agl` the highest the craft may be over the ground between them, `ymax` an altitude
     orbit   a whole turn round (c[0], c[1]) between radii rmin and r, altitudes y0..y1, within `t` seconds
     zone    `L` units flown on end inside a circle (c, r) between y0 and y1, at `v` m/s or more
     dive    from `top` or higher (inside the circle c, r0) down to `end` or lower inside the circle (c, r), at least `drop` units in `t` s;
             `box` instead of a circle; `wet`: over the sea at the end
     arch    under the viaduct of the Vallon des Auffes from one face to the other (36-arche.js); `n` different arches within `t` seconds
   Only the drone counts (every mode, acro included): the scooter cannot leave the ground, and spots are its business no more than gates.
   Only in free flight over Marseille global: never in a race, a circuit, the tutorial or a replay. Kept on the device (`tarpin-spots`:
   { id: time it was first flown }), told to the page as 'tarpin:spot' ({ id, name, district, n, total }), listed for the « Carnet de vol »
   by window.__tarpin.spots. Cost: the spots are sorted into 64-unit cells once; a frame looks up the craft's cell (one Map read) and runs
   the few spots whose reach covers it, usually none. */
const SPOT_CELL = 64;
const SPOTS = [
  { id: 'ombriere', d: 'Centre', fr: 'Sous l’Ombrière', en: 'Under the Ombrière', hint: 'Le miroir du Vieux-Port, par en dessous', hintEn: 'The Old Port’s mirror, from below',
    k: 'zone', c: [-90.04, 91.34], r: 3, y0: -3.3, y1: -2.05, L: 4, v: 6 },
  { id: 'vieux-port', d: 'Centre', fr: 'Le Vieux-Port au ras de l’eau', en: 'The Old Port, wave-top high', hint: 'Des Belges à la passe, jamais plus haut que les bateaux', hintEn: 'From the quay to the harbour mouth, never above the boats',
    k: 'seq', t: 60, ymax: -1.6, p: [{ c: [-110, -2.3, 96], yaw: 1.378, w: 4, h: 0.7 }, { c: [-200, -2.3, 85], yaw: 1.62, w: 9, h: 0.7 }, { c: [-315, -2.3, 108], yaw: 1.575, w: 4, h: 0.7 }] },
  { id: 'passerelle', d: 'Centre', fr: 'Sous la passerelle du fort Saint-Jean', en: 'Under the Fort Saint-Jean footbridge', hint: 'Entre le J4 et le fort, sous le pont de béton', hintEn: 'Between the J4 and the fort, under the concrete bridge',
    k: 'portal', c: [-349.6, -1.3, 54.4], yaw: 2.193, w: 3.5, h: 1.5 },
  { id: 'villa', d: 'Centre', fr: 'Sous le porte-à-faux de la Villa', en: 'Under the Villa’s cantilever', hint: 'La Villa Méditerranée avance sur l’eau : passez dessous', hintEn: 'The Villa Méditerranée hangs over the water: go under it',
    k: 'portal', c: [-339.9, -1.8, 26.56], yaw: 2.155, w: 2.8, h: 1.0 },
  { id: 'porte-aix', d: 'Centre', fr: 'Sous l’arc de la Porte d’Aix', en: 'Through the Porte d’Aix', hint: 'L’arc de triomphe a une arche ouverte', hintEn: 'The triumphal arch is open',
    k: 'portal', c: [-83.5, 3.85, -109.1], yaw: 0.427, w: 0.6, h: 1.05 },
  { id: 'reformes', d: 'Centre', fr: 'Entre les flèches des Réformés', en: 'Between the Réformés spires', hint: 'Deux clochers, un passage', hintEn: 'Two spires, one gap',
    k: 'portal', c: [138.9, 13.0, -33.21], yaw: 1.413, w: 1.1, h: 0.6 },
  { id: 'bonne-mere', d: 'Centre', fr: 'Le tour de la Bonne Mère', en: 'Round the Bonne Mère', hint: 'Un tour serré du clocher de la basilique', hintEn: 'A tight turn round the basilica’s bell tower',
    k: 'orbit', c: [-144.2, 387], rmin: 1.6, r: 5, y0: 43, y1: 52, t: 12 },
  { id: 'cantini', d: 'Centre', fr: 'Le manège de Castellane', en: 'The Castellane roundabout', hint: 'Un tour de la fontaine, sous la statue', hintEn: 'A lap of the fountain, below the statue',
    k: 'orbit', c: [112.5, 328.1], rmin: 1.2, r: 3.5, y0: 2.4, y1: 7.5, t: 8 },
  { id: 'cma-tour', d: 'Arenc', fr: 'Le tour de la tour CMA CGM', en: 'Round the CMA CGM tower', hint: 'Un tour complet de la plus haute tour de Marseille', hintEn: 'A full lap of Marseille’s tallest tower',
    k: 'orbit', c: [-277.5, -472], rmin: 7, r: 18, y0: 8, y1: 60, t: 20 },
  { id: 'cma-saut', d: 'Arenc', fr: 'Le saut de la tour', en: 'The tower jump', hint: 'Du sommet de la tour CMA CGM jusqu’au sol, d’une traite', hintEn: 'From the top of the CMA CGM tower to the ground, in one go',
    k: 'dive', c: [-277.5, -472], r0: 12, r: 32, top: 32, end: -1.4, drop: 30, t: 6 },
  { id: 'roi-rene', d: 'Centre', fr: 'Le tour du Roi René', en: 'Round King René’s tower', hint: 'La tour carrée du fort Saint-Jean, de près', hintEn: 'Fort Saint-Jean’s square tower, up close',
    k: 'orbit', c: [-353.6, 71.7], rmin: 2.2, r: 4.6, y0: 1.5, y1: 8.4, t: 8 },
  { id: 'escalier', d: 'Centre', fr: 'La descente de Saint-Charles', en: 'Down the Saint-Charles steps', hint: 'Le grand escalier de la gare, à ras des marches', hintEn: 'The station’s grand staircase, skimming the steps',
    k: 'seq', t: 6, agl: 2.2, p: [{ c: [33.3, 9.6, -116.6], yaw: 0.117, w: 3, h: 3 }, { c: [34.8, 5.6, -104.1], yaw: 0.117, w: 3, h: 3 }] },
  { id: 'cma-toit', d: 'Arenc', fr: 'Le toit de la tour CMA CGM', en: 'The CMA CGM rooftop', hint: 'Raser le sommet de la tour, à 147 m', hintEn: 'Skim the top of the tower, 147 m up',
    k: 'zone', c: [-277.5, -472], r: 6, y0: 32.6, y1: 34.2, L: 6, v: 6 },
  { id: 'auffes', d: 'Corniche', fr: 'Sous le viaduc des Auffes', en: 'Under the Auffes viaduct', hint: 'Le pont de la Corniche a des arches', hintEn: 'The Corniche bridge has arches',
    k: 'arch', n: 1, t: 30 },
  { id: 'auffes-3', d: 'Corniche', fr: 'Le slalom des trois arches', en: 'The three-arch slalom', hint: 'Les trois arches du viaduc, en moins de 20 s', hintEn: 'All three arches of the viaduct, in under 20 s',
    k: 'arch', n: 3, t: 20 },
  { id: 'orient', d: 'Corniche', fr: 'Sous l’arche de l’Armée d’Orient', en: 'Through the Armée d’Orient arch', hint: 'Le monument de la Corniche a une porte ronde', hintEn: 'The Corniche monument has a round door',
    k: 'portal', c: [-564.3, 1.05, 345.41], yaw: 1.443, w: 0.42, h: 0.7 },
  { id: 'semaphore', d: 'Calanques', fr: 'Le tour du sémaphore', en: 'Round the semaphore', hint: 'Le mât de Callelongue, au plus près', hintEn: 'The Callelongue mast, as close as you dare',
    k: 'orbit', c: [-392.7, 2432.6], rmin: 0.8, r: 3.2, y0: 25, y1: 30, t: 9 },
  { id: 'veyre', d: 'Calanques', fr: 'Le plongeon de Marseilleveyre', en: 'The Marseilleveyre plunge', hint: 'Des hauteurs du massif jusqu’à la mer, en piqué', hintEn: 'From the massif’s heights down to the sea, nose first',
    k: 'dive', box: [-225, 2025, 325, 2550], top: 22, end: -2.4, drop: 22, t: 5, wet: true },
  { id: 'jarron', d: 'Calanques', fr: 'Le détroit de Jarron', en: 'The Jarron strait', hint: 'Entre Jarre et Jarron, au ras de l’eau', hintEn: 'Between Jarre and Jarron, on the water',
    k: 'portal', c: [-326, -3.0, 2740], yaw: 0, w: 1.6, h: 0.45 },
];
const spot = { on: false, grid: new Map(), prev: new V3(), have: false, st: [], done: {}, hinted: new Set(), pop: 0, frameMs: 0,
  arch: { side: 0, under: -1, underT: 9, hits: [] } };
try { spot.done = JSON.parse(store.get('tarpin-spots') || '{}') || {}; } catch { spot.done = {}; }
const spotLang = typeof tutoLang !== 'undefined' ? tutoLang : 'fr';
const spotName = (s) => (spotLang === 'en' ? s.en : s.fr);
const spotCount = () => SPOTS.filter((s) => spot.done[s.id]).length;
const spotKey = (cx, cz) => (cx + 2048) * 4096 + (cz + 2048);
/* each spot's reach (a circle round what it tests) sorted into the cells it covers, once */
(function spotIndex() {
  SPOTS.forEach((s, i) => {
    let x0, z0, x1, z1;
    if (s.k === 'portal' || s.k === 'seq') { const P = s.k === 'portal' ? [s] : s.p; x0 = Math.min(...P.map((p) => p.c[0] - p.w)); x1 = Math.max(...P.map((p) => p.c[0] + p.w)); z0 = Math.min(...P.map((p) => p.c[2] - p.w)); z1 = Math.max(...P.map((p) => p.c[2] + p.w)); }
    else if (s.k === 'arch') { x0 = -600; x1 = -520; z0 = 320; z1 = 400; }
    else if (s.box) [x0, z0, x1, z1] = s.box;
    else { x0 = s.c[0] - s.r; x1 = s.c[0] + s.r; z0 = s.c[1] - s.r; z1 = s.c[1] + s.r; }
    const m = 12; s.bx = [x0 - m, z0 - m, x1 + m, z1 + m]; s.mx = (x0 + x1) / 2; s.mz = (z0 + z1) / 2;
    for (let cx = Math.floor(s.bx[0] / SPOT_CELL); cx <= Math.floor(s.bx[2] / SPOT_CELL); cx++) for (let cz = Math.floor(s.bx[1] / SPOT_CELL); cz <= Math.floor(s.bx[3] / SPOT_CELL); cz++) {
      const k = spotKey(cx, cz); let L = spot.grid.get(k); if (!L) spot.grid.set(k, (L = [])); L.push(i); }
    spot.st[i] = { i: 0, t: 0, acc: 0, a: 0, top: -1e9, in: false };
  });
})();
const spotOn = () => game.state === 'play' && !!world.city && world.cityId === 'global' && drone.state === 'fly' && !drone.landed && !isCar() && freeRoam()
  && !(typeof tuto !== 'undefined' && tuto.on) && !(typeof circIsOn === 'function' && circIsOn());
/* a portal crossed between a and b (x, y, z of each), or not */
function spotCross(p, ax, ay, az, bx, by, bz) {
  const nx = Math.sin(p.yaw), nz = Math.cos(p.yaw), s0 = (ax - p.c[0]) * nx + (az - p.c[2]) * nz, s1 = (bx - p.c[0]) * nx + (bz - p.c[2]) * nz;
  if (s0 * s1 > 0 || s0 === s1) return false;
  const t = s0 / (s0 - s1), x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t, u = (x - p.c[0]) * nz - (z - p.c[2]) * nx;
  return Math.abs(u) <= p.w && Math.abs(y - p.c[1]) <= p.h;
}
function spotStep(s, st, dt, a, b, vms) {
  if (s.k === 'portal') return (!s.v || vms >= s.v) && spotCross(s, a.x, a.y, a.z, b.x, b.y, b.z);
  if (s.k === 'seq') {
    if (st.i > 0) { st.t += dt; const low = s.ymax !== undefined ? b.y <= s.ymax : b.y - world.groundAt(b.x, b.z) <= s.agl; if (!low || st.t > s.t) st.i = 0; }
    if (spotCross(s.p[st.i], a.x, a.y, a.z, b.x, b.y, b.z)) { if (st.i === 0) st.t = 0; if (++st.i >= s.p.length) { st.i = 0; return true; } }
    else if (st.i > 0 && spotCross(s.p[0], a.x, a.y, a.z, b.x, b.y, b.z)) { st.i = 1; st.t = 0; }
    return false;
  }
  if (s.k === 'orbit') {
    const dx = b.x - s.c[0], dz = b.z - s.c[1], r = Math.hypot(dx, dz), inside = r >= s.rmin && r <= s.r && b.y >= s.y0 && b.y <= s.y1, an = Math.atan2(dz, dx);
    if (!inside) { st.in = false; st.acc = 0; return false; }
    if (!st.in) { st.in = true; st.acc = 0; st.t = 0; st.a = an; return false; }
    let da = an - st.a; if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI; st.a = an; st.acc += da; st.t += dt;
    if (st.t > s.t) { st.acc = 0; st.t = 0; }                                                     // too slow: the turn starts again from here
    if (Math.abs(st.acc) >= 2 * Math.PI) { st.in = false; st.acc = 0; return true; }
    return false;
  }
  if (s.k === 'zone') {
    const inside = Math.hypot(b.x - s.c[0], b.z - s.c[1]) <= s.r && b.y >= s.y0 && b.y <= s.y1 && vms >= s.v;
    if (!inside) { st.acc = 0; return false; } st.acc += Math.hypot(b.x - a.x, b.z - a.z); if (st.acc >= s.L) { st.acc = 0; return true; } return false;
  }
  if (s.k === 'dive') {
    const inBox = (x, z, r) => (s.box ? x >= s.box[0] && x <= s.box[2] && z >= s.box[1] && z <= s.box[3] : Math.hypot(x - s.c[0], z - s.c[1]) <= r);
    if (b.y >= s.top && inBox(b.x, b.z, s.r0)) { st.top = st.in ? Math.max(st.top, b.y) : b.y; st.t = 0; st.in = true; return false; }
    if (!st.in) return false; st.t += dt;
    if (st.t > s.t || !inBox(b.x, b.z, s.r)) { st.in = false; st.top = -1e9; return false; }
    if (b.y <= s.end && st.top - b.y >= s.drop && (!s.wet || world.groundAt(b.x, b.z) <= -3.2)) { st.in = false; st.top = -1e9; return true; }
    return false;
  }
  return false;
}
/* the viaduct: a crossing is under an arch from one face to the other; both arch spots read it */
function spotArch(dt, b) {
  const A = city.col && city.col.arche, R = spot.arch; if (!A) { R.side = 0; R.under = -1; return -1; }
  const o = city.off, sw = archLocal(A, b.x - o.x, b.z - o.z), sLoc = sw[0], w = sw[1]; R.underT += dt; let hit = -1;
  if (archUnder(b.x, b.y, b.z) !== null) { R.under = archOf(A, sLoc); R.underT = 0; }
  else if (Math.abs(w) > A.K.half + 1 && sLoc > A.SA0 && sLoc < A.SA1) {
    const side = w < 0 ? -1 : 1;
    if (R.side && side !== R.side && R.under >= 0 && R.underT < 1.5) hit = R.under;
    R.side = side; R.under = -1;
  } else if (sLoc <= A.SA0 || sLoc >= A.SA1) { R.side = 0; R.under = -1; }
  return hit;
}
function spotFrame(dt) {
  const t0 = performance.now();
  if (!spotOn()) { spot.have = false; return; }
  const b = drone.pos; if (!spot.have || spot.prev.distanceToSquared(b) > 36) { spot.prev.copy(b); spot.have = true; return; }      // a respawn or a jump is not a path
  const L = spot.grid.get(spotKey(Math.floor(b.x / SPOT_CELL), Math.floor(b.z / SPOT_CELL)));
  if (L) {
    const S = city.col ? city.col.S : 4, vms = drone.vel.length() * S;
    let archHit = -2;
    for (const i of L) {
      const s = SPOTS[i]; if (b.x < s.bx[0] || b.x > s.bx[2] || b.z < s.bx[1] || b.z > s.bx[3]) continue;
      let ok;
      if (s.k === 'arch') {
        if (archHit === -2) { archHit = spotArch(dt, b); const H = spot.arch.hits, now = performance.now() / 1000; if (archHit >= 0) H.push([archHit, now]); while (H.length && now - H[0][1] > 30) H.shift(); }
        const now = performance.now() / 1000; ok = archHit >= 0 && new Set(spot.arch.hits.filter((h) => now - h[1] <= s.t).map((h) => h[0])).size >= s.n;
      } else ok = spotStep(s, spot.st[i], dt, spot.prev, b, vms);
      if (ok) spotHit(s);
      else if (!spot.done[s.id] && !spot.hinted.has(s.id) && Math.hypot(b.x - s.mx, b.z - s.mz) < 14) { spot.hinted.add(s.id); spotHint(s); }
    }
  }
  spot.prev.copy(b);
  spot.frameMs = performance.now() - t0;
}
function spotHint(s) {                                                    // first time near an undiscovered spot this visit: a faint line, never its name
  const el = $('spot-hint'); if (!el) return; el.textContent = (spotLang === 'en' ? 'A spot hides here · ' : 'Un spot se cache ici · ') + (spotLang === 'en' ? s.hintEn : s.hint);
  el.classList.add('on'); clearTimeout(spotHint.t); spotHint.t = setTimeout(() => el.classList.remove('on'), 4200);
}
function spotHit(s) {
  const fresh = !spot.done[s.id];
  if (fresh) { spot.done[s.id] = Date.now(); store.set('tarpin-spots', JSON.stringify(spot.done)); }
  const n = spotCount(), el = $('spot-pop');
  if (el && (fresh || performance.now() - spot.pop > 4000)) {
    spot.pop = performance.now(); el.querySelector('b').textContent = spotName(s);
    el.querySelector('small').textContent = fresh ? `${n} / ${SPOTS.length} spots` : (spotLang === 'en' ? 'Spot flown again' : 'Spot refait');
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(spotHit.t); spotHit.t = setTimeout(() => el.classList.remove('on'), 2800);
    if (typeof audio !== 'undefined' && audio.ctx && typeof blip === 'function') { blip(587, 0.08, 'triangle', 0.09, 784, 0, 0.5); blip(880, 0.1, 'triangle', 0.1, 1175, 0.07, 0.5); if (fresh) blip(1319, 0.22, 'sine', 0.08, 1760, 0.15, 0.6); }
  }
  if (fresh) {
    if (typeof succ === 'function') { if (n >= 10) succ('spots-10'); if (n >= SPOTS.length) succ('spots-tous'); }
    window.dispatchEvent(new CustomEvent('tarpin:spot', { detail: { id: s.id, name: s.fr, nameEn: s.en, district: s.d, n, total: SPOTS.length, date: spot.done[s.id] } }));
  }
}
/* for the « Carnet de vol » (another page): every spot, with its name only once flown (a hint before) */
function spotList() { return SPOTS.map((s) => ({ id: s.id, name: spot.done[s.id] ? s.fr : null, nameEn: spot.done[s.id] ? s.en : null, hint: s.hint, hintEn: s.hintEn, district: s.d, done: !!spot.done[s.id], date: spot.done[s.id] || null })); }
if (window.__tarpin) Object.defineProperty(window.__tarpin, 'spots', { get: spotList, configurable: true, enumerable: true });
/* the « Carnet de vol » (another branch) takes a tab through carnetSection when both are there; nothing happens without it */
function spotCarnet() {
  if (typeof carnetSection !== 'function' || spotCarnet.done) return; spotCarnet.done = true;
  carnetSection({ id: 'spots', title: spotLang === 'en' ? 'Spots' : 'Spots', order: 30, count: () => `${spotCount()} / ${SPOTS.length}`,
    render(el) { el.innerHTML = ''; const ul = document.createElement('ul'); ul.className = 'carnet-spots'; for (const s of spotList()) { const li = document.createElement('li'); li.className = s.done ? 'fait' : 'cache';
      li.textContent = s.done ? `${spotLang === 'en' ? s.nameEn : s.name} · ${s.district}` : `? · ${s.district} · ${spotLang === 'en' ? s.hintEn : s.hint}`; ul.appendChild(li); } el.appendChild(ul); } });
}
spotCarnet(); addEventListener('tarpin:carnet-pret', spotCarnet);
