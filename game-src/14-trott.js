/* ------------------------------------------------------------------ the scooter: rider animation, sparks and turbo trail, gauge
   The ground craft is an electric scooter ridden the Marseille way. Handling lives in driveCar (02-drone.js); here is what shows it:
   the rider leaning, crouching and kicking off, sparks under the rear wheel that change colour as a drift charges
   (blue, pastis yellow, pink), the sky-blue flame of the turbo, and the gauge at the bottom of the screen. */
const trott = { pts: null, n: 320, head: 0, pos: null, col: null, vel: null, life: null, base: null, emit: 0, wind: 0, skid: 0, say: 0, tierShown: -1, gaugeShown: -1,
  pads: [], padG: null, padKey: '', probe: 0, smoke: 0, kmh: -1, style: 0, combo: 0, comboT: 0, runT: 0, styleShown: '' };
const TROT_TIER = [0xd9d4c8, 0x35b8ff, 0xffd23a, 0xff5fa8], TROT_WORDS = [[], ['Zou !', 'Allez !', 'Vé !'], ['Tarpin bien !', 'Oh fan !', 'Ça glisse !'], ['Fada !', 'Dégun fait mieux !', 'Mamma mia !']];
const _ta = new V3(), _tb = new V3(), _tc = new V3(), _tq = new THREE.Quaternion(), _ty = new V3(0, 1, 0);

function trottSay(tier) { if (game.state !== 'play') return; const w = TROT_WORDS[tier]; if (w && w.length && performance.now() - trott.say > 1500) { trott.say = performance.now(); showBanner(w[(Math.random() * w.length) | 0], tier === 3 ? 'Turbo rose' : tier === 2 ? 'Turbo pastis' : 'Mini-turbo', 900); } }
function trottLand(air, impact) {
  const d = drone;
  const cars = d.over ? d.over.size : 0; d.over = null; let fell = false;
  if (d.trick && d.trick.t >= d.trick.dur * 0.72) { d.tricks = (d.tricks || 0) + 1; d.trickPts = (d.trickPts || 0) + (d.trick.flip ? 400 : 250); d.trickName = d.trick.flip ? 'Backflip' : d.trick.spin ? '360' : 'Tailwhip'; d.trick = null; }   // all but done: it counts
  if (d.trick) { d.trick = null; d.tricks = 0; d.trickPts = 0; d.stumble = 1; fell = true; d.shake = Math.max(d.shake, 0.5); sfx.oops(); trott.combo = 0; if (game.state === 'play') showBanner('Aïe !', 'Figure pas finie', 800, 'bad'); }
  else if (d.tricks) { const n = d.tricks, pts = d.trickPts || 250 * n; d.tricks = 0; d.trickPts = 0; trottBoost(0.7 + 0.25 * n, 1.15, 0.35); d.gauge = Math.min(1, (d.gauge || 0) + 0.14 * n); sfx.turbo(Math.min(3, n)); trottScore(pts, n > 1 ? `${n} figures` : d.trickName); if (game.state === 'play') showBanner(n > 1 ? 'Combo !' : d.trickName + ' !', n > 1 ? `${n} figures en l'air` : 'Posé propre', 900, 'good'); }
  else if (air > 0.8) { trottBoost(0.4 + Math.min(0.6, air * 0.5), 1.1, 0.15); d.gauge = Math.min(1, (d.gauge || 0) + 0.06 + Math.min(0.12, air * 0.1)); sfx.turbo(1); trottScore(Math.round(air * 120), 'Saut'); if (air > 1.2) trottSay(2); }
  if (cars && !fell) { d.gauge = Math.min(1, (d.gauge || 0) + 0.15 * cars); trottBoost(0.8, 1.12, 0.25); trottScore(300 * cars, cars > 1 ? `${cars} voitures sautées` : 'Voiture sautée'); if (game.state === 'play') showBanner(cars > 1 ? `${cars} d'un coup !` : 'Par-dessus !', cars > 1 ? 'Voitures sautées' : 'Voiture sautée', 900, 'good'); }
  for (let i = 0; i < 10; i++) trottEmit(d.pos.x + rand(-0.04, 0.04), d.pos.y - CAR_R + 0.01, d.pos.z + rand(-0.04, 0.04), rand(-0.5, 0.5), rand(0.1, 0.5), rand(-0.5, 0.5), 0.35, 0xcfc8b8);
}
/* Style: every drift, jump, trick, pad and gate scores; chained within a few seconds, each one counts for more. */
/* Wheelies. The scooter balances on one wheel like a broom on a hand: wherever it is, it wants to go further that way. Rear wheel
   (the classic): lean back as the motor pulls, then keep it up with the throttle, bring it down with the brake or by leaning forward;
   past the balance point it goes over backwards unless caught. Front wheel: lean forward under the brakes, hold it with the brake and
   the body, the throttle sets the tail down; too far and it is over the bars. Points per second, more at speed, more than double in
   the narrow band round the balance point, and growing with the time held; all lost in a fall. */
const WH = { BAL: 0.86, FBAL: 0.72, G: 4.4, THR: 5.6, LEAN: 3.4, BRK: 4.6, DAMP: 2.0, POP: 1.45, FPOP: 1.0, OUT: 1.36, FOUT: 1.2, MIN: 0.14, ZONE: 0.17 };      // angles in radians (balance at 49° and 41°, the fall at 78° and 69°); G sets how fast it runs away: a simulated player 0.2 s late holds it, 0.3 s late does not
function trottWheelie(dt, vF, K, dk, bk, ok) {
  const d = drone, lean = input.lean || 0, popB = lean > 0.6 && !(d.leanWas > 0.6), popF = lean < -0.6 && !(d.leanWas < -0.6); d.leanWas = lean; let wh = d.wh || 0, wv = d.whV || 0;
  if (!ok) { if (wh) trottWheelieEnd(d.grounded ? 'drop' : 'air'); return; }                                   // it left the ground, or the rear broke away
  if (wh === 0) {                                                                                               // both wheels down: it takes a pull, or a push, to start
    if (popB && vF > 0.6 * K) { wh = 0.04; wv = WH.POP; d.whKind = 'rear'; }
    else if (popF && vF > 1.8 * K) { wh = -0.04; wv = -WH.FPOP; d.whKind = 'front'; }
    else return;
    d.whT = 0; d.whPts = 0; d.whSec = 0; d.whZoneT = 0; sfx.hop();
  }
  if (wh > 0) {
    wv += (-WH.G * Math.sin(WH.BAL - wh) + WH.THR * dk + WH.LEAN * lean - WH.BRK * 1.3 * bk - WH.DAMP * wv) * dt; wh += wv * dt;
    if (wh <= 0) { trottWheelieEnd('down'); return; } if (wh > WH.OUT) { trottWheelieEnd('back'); return; }
  } else {
    let f = -wh, fv = -wv; const grip = clamp(vF / (2.2 * K), 0, 1);                                            // the brake only lifts the tail while there is speed to stop
    fv += (-WH.G * Math.sin(WH.FBAL - f) + WH.BRK * 0.8 * bk * grip - WH.LEAN * 0.75 * lean - WH.THR * 0.8 * dk - (vF < 0.4 * K ? 6 : 0) - WH.DAMP * fv) * dt; f += fv * dt;
    if (f <= 0) { trottWheelieEnd('down'); return; } if (f > WH.FOUT) { trottWheelieEnd('front'); return; }
    wh = -f; wv = -fv;
  }
  d.wh = wh; d.whV = wv;
  const a = Math.abs(wh), front = wh < 0, bal = front ? WH.FBAL : WH.BAL, sp = Math.abs(vF);
  if (a > WH.MIN && sp > 0.8 * K) {
    const zone = Math.abs(a - bal) < WH.ZONE; d.whZone = zone; d.whT += dt; if (zone) d.whZoneT += dt;
    d.whPts += dt * (front ? 85 : 55) * (0.5 + sp / (CAR.VMAX * K)) * (zone ? 2.2 : 1) * (1 + Math.min(d.whT, 6) * 0.2); d.gauge = Math.min(1, (d.gauge || 0) + dt * (zone ? 0.07 : 0.03));
    if (d.whT >= d.whSec + 1) { d.whSec++; blip(500 + 85 * Math.min(d.whSec, 9), 0.07, 'triangle', zone ? 0.13 : 0.08); }              // a tick for each second held, climbing
  } else d.whZone = false;
  if (a > (front ? WH.FOUT : WH.OUT) - 0.17 && sp > 0.5 * K && Math.random() < 0.6) {                                                  // the deck scrapes: the last warning
    const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw), k = front ? 0.1 : -0.1; burst(fxSpark, _v.set(d.pos.x + fx * k, d.pos.y - CAR_R + 0.01, d.pos.z + fz * k), 2, { speed: 1.2, life: 0.3, size: [0.02, 0.005], c0: [2, 1.4, 0.5], c1: [1, 0.3, 0.05], drag: 3, up: 0.5 }); d.shake = Math.max(d.shake, 0.08);
  }
}
function trottWheelieEnd(how) {
  const d = drone, front = d.whKind === 'front', t = d.whT || 0, pts = Math.round(d.whPts || 0), zt = d.whZoneT || 0; d.wh = 0; d.whV = 0; d.whT = 0; d.whPts = 0; d.whZone = false;
  if (how === 'back' || how === 'front') {                                                                      // over backwards, or over the bars
    d.stumble = 1; trott.combo = 0; d.shake = Math.max(d.shake, 0.65); sfx.oops(); livKnock(true); arcKnock(true);
    if (game.state === 'play') showBanner(how === 'back' ? 'Sur le dos !' : 'Soleil !', pts > 40 ? `${pts} points perdus` : front ? 'trop de frein' : 'trop de gaz', 1.4, 'bad'); return;
  }
  if (t < 0.6 || pts <= 0) return;
  const total = Math.round(pts * (how === 'air' ? 1.25 : 1)); trottScore(total, `${front ? 'Roue avant' : 'Wheelie'} ${t.toFixed(1)} s${zt > t * 0.5 ? ' · en équilibre' : ''}${how === 'air' ? ' · sorti en saut' : ''}`);
  sfx.tier(t > 4 ? 3 : t > 2 ? 2 : 1); d.shake = Math.max(d.shake, 0.12); thud(0.14, 0.09, 500);
}
function trottScore(pts, what, chain = true) {                                         // chain false: it keeps the chain alive without lengthening it
  const T = trott, now = performance.now(); T.combo = now - T.comboT < 3500 ? (chain ? Math.min(9, T.combo + 1) : Math.max(1, T.combo)) : 1; T.comboT = now; T.style += pts * T.combo;
  const label = `${what} +${pts * T.combo}`;
  if (rec.on && game.state === 'play') rec.events.push([rec.t, '@style', [T.style, T.combo, label]]);
  const el = $('style'); if (el) { $('style-pts').textContent = String(T.style); $('style-what').textContent = label; $('style-combo').textContent = T.combo > 1 ? `×${T.combo}` : ''; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
}
function trottOuch(impact) {                                                           // head on into something solid
  livKnock(impact > 3); arcKnock(impact > 3);
  const d = drone; if (d.t - (d.ouchT ?? -9) < 0.8 && d.t >= (d.ouchT ?? 0)) return; d.ouchT = d.t; d.stumble = 1; trott.combo = 0; d.shake = Math.max(d.shake, 0.6); sfx.oops();
  if (game.state === 'play') showBanner('Aïe !', 'Ça, ça ne bouge pas', 800, 'bad');
}
/* Parked cars are part of the game: cleared in a jump they pay on landing, brushed at speed they pay a little, and keep the chain going.
   A slide that runs along a wall counts double. */
function trottTraffic(dt) {
  const d = drone; d.near = Math.max(0, (d.near || 0) - dt); if (d.state !== 'fly') return;
  if (d.drift && d.grounded && ((trott.probe = (trott.probe + 1) % 4) === 0)) {
    const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw), ox = fz * d.drift, oz = -fx * d.drift, k = world.city ? 1 : 0.6, y = d.pos.y + 0.06;      // the side the tail swings to
    if (pointBlocked(d.pos.x + ox * 0.3 * k, y, d.pos.z + oz * 0.3 * k) || pointBlocked(d.pos.x + (ox * 0.3 + fx * 0.2) * k, y, d.pos.z + (oz * 0.3 + fz * 0.2) * k)) { if (!d.near) trottScore(30, 'Au ras du mur'); d.near = 0.3; }
  }
  const C = world.city && !world.monde ? city.cars : null; if (!C) return;
  const x = d.pos.x - city.off.x, z = d.pos.z - city.off.z, y = d.pos.y - CAR_R - city.off.y, ci = Math.floor(x / 1.2), cj = Math.floor(z / 1.2), sp = Math.hypot(d.vel.x, d.vel.z);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const L = city.carGrid.get((cj + dj) * 8192 + ci + di); if (!L) continue;
    for (const id of L) {
      const c = C[id], bx = Math.sin(c[2]), bz = Math.cos(c[2]), ux = x - c[0], uz = z - c[1], al = ux * bx + uz * bz, t = clamp(al, -0.45, 0.45), dist = Math.hypot(ux - bx * t, uz - bz * t);
      if (!d.grounded && dist < 0.27 && y > c[3] + 0.36) (d.over || (d.over = new Set())).add(id);                                    // above its roof
      else if (d.grounded && sp > 3.4 && Math.abs(al) < 0.3 && dist < 0.39 && y < c[3] + 0.3 && Math.abs(d.vel.x * bx + d.vel.z * bz) > 0.85 * sp && (d.t - c[4] > 4 || d.t < c[4])) {
        c[4] = d.t; d.gauge = Math.min(1, (d.gauge || 0) + 0.03); sfx.near(); trottScore(40, 'Frôlé');                                    // abeam, a hand's width away
      }
    }
  }
}
/* Sardines: schools of them along the wider streets, to pick up on the way. Each gives a little turbo and keeps the chain going,
   a whole school pays more; every third school is strung over a jump. They come back after a while. */
const sard = { mesh: null, key: '', n: 0, pos: null, mats: null, grid: new Map(), gone: [], clock: 0, chain: 0, chainT: -9, school: -1, inSchool: 0 };
function trottSardines() {
  const key = isCar() && world.city && !world.monde && city.data && city.data.head.roads ? `${world.cityId}:${city.data.head.roads.length}` : '';
  if (key === sard.key) return; sard.key = key;
  if (sard.mesh) { scene.remove(sard.mesh); sard.mesh.geometry.dispose(); sard.mesh.material.dispose(); sard.mesh = null; } sard.grid.clear(); sard.gone.length = 0; sard.n = 0; if (!key) return;
  let seed = 4242; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, o = city.off, P = [], S = city.col.S;
  for (const r of city.data.head.roads) {
    if (r.w < 4.5 || P.length > 1500 * 4) continue; const pts = r.pts; let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (L < 14) continue;
    const at = (s) => { for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (s <= l || i === pts.length - 1) { const t = l > 0 ? s / l : 0; return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, Math.atan2(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])]; } s -= l; } return null; };
    for (let s0 = 5 + rnd() * 12, k = 0; s0 + 6 < L - 4; s0 += 26 + rnd() * 14, k++) {
      const arc = (P.length / 24 | 0) % 3 === 2, school = []; let ok = true;
      for (let j = 0; j < 6 && ok; j++) { const q = at(s0 + j * 0.95), x = q[0] + o.x, z = q[1] + o.z, gy = world.groundAt(x, z), h = arc ? 0.2 + 0.52 * Math.sin((j + 0.5) / 6 * Math.PI) : 0.17; if (pointBlocked(x, gy + 0.1, z) || pointBlocked(x, gy + h, z) || pointBlocked(x, gy + h + 0.12, z)) ok = false; if (ok && city.carGrid) { const cx = Math.floor(q[0] / 1.2), cz = Math.floor(q[1] / 1.2); for (let dj = -1; dj <= 1 && ok; dj++) for (let di = -1; di <= 1 && ok; di++) for (const id of city.carGrid.get((cz + dj) * 8192 + cx + di) || []) if (Math.hypot(city.cars[id][0] - q[0], city.cars[id][1] - q[1]) < 0.75) ok = false; } school.push(x, gy + h, z, q[2]); }
      if (ok) P.push(...school);
    }
  }
  const n = sard.n = P.length / 4; if (!n) return; sard.pos = new Float32Array(P);
  const geo = new THREE.LatheGeometry([[0, 0], [0.011, 0.012], [0.019, 0.036], [0.019, 0.062], [0.011, 0.092], [0.004, 0.106], [0.019, 0.13]].map(([a, b]) => new THREE.Vector2(a, b)), 10); geo.translate(0, -0.06, 0); geo.rotateX(Math.PI / 2); geo.scale(0.8, 1.7, 1.7);                 // a fat sardine, to be seen from a scooter at speed
  const mat = new THREE.MeshStandardMaterial({ color: 0xcfeaff, emissive: 0x2fa8e0, emissiveIntensity: 1.3, metalness: 0.75, roughness: 0.22, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => { sh.uniforms.uTime = amb.uni.uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  { float ph = uTime * 2.6 + instanceMatrix[3].x * 3.0 + instanceMatrix[3].z * 2.0, a = ph; transformed.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * transformed.xz; transformed.y += 0.012 * sin(ph * 0.7); }'); };
  mat.customProgramCacheKey = () => 'sardine';
  const m = sard.mesh = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new V3(1, 1, 1); sard.mats = new Float32Array(n * 16);
  for (let i = 0; i < n; i++) { M.compose(_ta.set(P[i * 4], P[i * 4 + 1], P[i * 4 + 2]), q.setFromEuler(e.set(0, P[i * 4 + 3], 0)), one); m.setMatrixAt(i, M); M.toArray(sard.mats, i * 16); const k = Math.floor(P[i * 4 + 2] / 1.2) * 8192 + Math.floor(P[i * 4] / 1.2), L = sard.grid.get(k); if (L) L.push(i); else sard.grid.set(k, [i]); }
  m.frustumCulled = false; m.userData.noAO = true; scene.add(m);
}
function trottSardineHits(dt) {
  const d = drone, Sd = sard; if (!Sd.mesh || d.state !== 'fly') return; Sd.clock += dt;
  while (Sd.gone.length && Sd.clock - Sd.gone[0][1] > 40) { const i = Sd.gone.shift()[0]; Sd.mesh.instanceMatrix.array.set(Sd.mats.subarray(i * 16, i * 16 + 16), i * 16); Sd.pos[i * 4 + 3] = Math.abs(Sd.pos[i * 4 + 3]) - 100; Sd.mesh.instanceMatrix.needsUpdate = true; }
  const ci = Math.floor(d.pos.x / 1.2), cj = Math.floor(d.pos.z / 1.2), P = Sd.pos;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const L = Sd.grid.get((cj + dj) * 8192 + ci + di); if (!L) continue;
    for (const i of L) {
      if (P[i * 4 + 3] > 50 || Math.hypot(P[i * 4] - d.pos.x, P[i * 4 + 2] - d.pos.z) > 0.24 || Math.abs(P[i * 4 + 1] - d.pos.y - 0.1) > 0.3) continue;
      P[i * 4 + 3] += 100; Sd.gone.push([i, Sd.clock]); Sd.mesh.instanceMatrix.array.fill(0, i * 16, i * 16 + 16); Sd.mesh.instanceMatrix.needsUpdate = true;       // a yaw past 50 marks it as taken
      Sd.chain = Sd.clock - Sd.chainT < 1.5 ? Sd.chain + 1 : 1; Sd.chainT = Sd.clock; const school = (i / 6) | 0; Sd.inSchool = school === Sd.school ? Sd.inSchool + 1 : 1; Sd.school = school;
      d.gauge = Math.min(1, (d.gauge || 0) + 0.025); sfx.sardine(Sd.chain); quartierAdd('sard', 1);
      if (Sd.inSchool === 6) { d.gauge = Math.min(1, d.gauge + 0.1); trottScore(150, 'Banc de sardines'); } else trottScore(10, 'Sardine', false);
    }
  }
}
function trottGate() { const d = drone; d.gauge = Math.min(1, (d.gauge || 0) + 0.18); trottScore(100, 'Porte'); }

/* Boost pads and ramps along the scooter's course: one on each leg long and clear enough, pads and ramps in turn.
   A ramp is a wedge to look at and a launch when ridden up; the faster, the higher. */
function trottPads() {
  const T = trott, key = isCar() && world.gates.length ? `${world.name}:${world.gates.length}:${world.gates[0].pos.x.toFixed(2)}:${world.gates[0].pos.z.toFixed(2)}` : '';
  if (key === T.padKey) return; T.padKey = key;
  if (T.padG) { disposeTree(T.padG); scene.remove(T.padG); T.padG = null; } T.pads.length = 0; if (!key) return;
  const G_ = T.padG = new THREE.Group(); scene.add(G_); const city = !!world.city, k = city ? 1 : 0.55, minLeg = city ? 7 : 2.6, gy = (x, z) => (world.groundAt ? world.groundAt(x, z) : 0);
  const chev = (bg, fg) => { const c = newCanvas(64, 128), x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 64, 128); x.strokeStyle = fg; x.lineWidth = 9; x.lineJoin = 'miter'; for (let y = 118; y > -20; y -= 30) { x.beginPath(); x.moveTo(8, y); x.lineTo(32, y - 24); x.lineTo(56, y); x.stroke(); } return toTex(c, true, false); };
  const padMat = new THREE.MeshStandardMaterial({ map: chev('#12324a', '#ffd23a'), emissive: 0xffd23a, emissiveMap: chev('#06202e', '#ffd23a'), emissiveIntensity: 0.9, roughness: 0.5 }), wood = new THREE.MeshStandardMaterial({ map: chev('#d9b98a', '#2fa8e0'), roughness: 0.8 }), side = flat(0x2fa8e0, 0.6);
  const pts = [world.spawn.pos, ...world.gates.map((g) => g.pos)]; let n = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < minLeg) continue;
    const ux = dx / L, uz = dz / L, ramp = n % 2 === 1, t = ramp ? 0.5 : 0.45, x = a.x + dx * t, z = a.z + dz * t, y = gy(x, z); let clear = true;
    for (let s = -2.2 * k; s <= 4.2 * k && clear; s += 0.35 * k) { const px = x + ux * s, pz = z + uz * s, py = gy(px, pz); if (Math.abs(py - y) > 0.5 * k + Math.abs(s) * 0.25 || pointBlocked(px, py + 0.12, pz) || pointBlocked(px, py + 0.35, pz) || pointBlocked(px - uz * 0.45 * k, py + 0.15, pz + ux * 0.45 * k) || pointBlocked(px + uz * 0.45 * k, py + 0.15, pz - ux * 0.45 * k)) clear = false; }
    if (!clear) continue; n++;
    const yaw = Math.atan2(-ux, -uz), slope = Math.atan2(gy(x + ux * 0.5 * k, z + uz * 0.5 * k) - gy(x - ux * 0.5 * k, z - uz * 0.5 * k), k), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(slope, yaw, 0, 'YXZ'); G_.add(g);
    if (ramp) {
      const w = 0.95 * k, len = 1.05 * k, h = 0.3 * k, sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(len, 0), new THREE.Vector2(len, h)]), geo = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }); geo.translate(-len / 2, 0, -w / 2); geo.rotateY(Math.PI / 2);   // rises towards -Z, the way of travel
      const m = new THREE.Mesh(geo, side); m.castShadow = m.receiveShadow = true; g.add(m);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, Math.hypot(len, h)), wood); top.rotation.x = -Math.PI / 2 + Math.atan2(h, len); top.position.set(0, h / 2 + 0.004, 0); top.receiveShadow = true; g.add(top);
      T.pads.push({ ramp: true, x, z, y, ux, uz, hw: w / 2, hl: len / 2, cd: 0 });
    } else {
      const w = 0.8 * k, len = 1.3 * k, m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), padMat); m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.receiveShadow = true; g.add(m);
      T.pads.push({ ramp: false, x, z, y, ux, uz, hw: w / 2 + 0.08 * k, hl: len / 2, cd: 0 });
    }
  }
}
function trottPadHits(dt) {
  const d = drone; if (d.state !== 'fly') return;
  for (const P of trott.pads) {
    P.cd -= dt; if (P.cd > 0) continue; const dx = d.pos.x - P.x, dz = d.pos.z - P.z, a = dx * P.ux + dz * P.uz, b = -dx * P.uz + dz * P.ux;
    if (Math.abs(a) > P.hl || Math.abs(b) > P.hw || d.pos.y - CAR_R - P.y > 0.25) continue;
    const along = d.vel.x * P.ux + d.vel.z * P.uz;
    if (P.ramp) { if (along < 1.0 || !d.grounded) continue; P.cd = 1.2; d.hopV = Math.min(5.6, 1.5 + 0.55 * Math.abs(d.vF || along)); sfx.ramp(); d.gauge = Math.min(1, (d.gauge || 0) + 0.05); }
    else { P.cd = 1.0; trottBoost(1.1, 1.2, along > 0 ? 0.6 : 0.2); d.gauge = Math.min(1, (d.gauge || 0) + 0.08); sfx.pad(); d.shake = Math.max(d.shake, 0.3); trottScore(50, 'Boost'); }
  }
}

function trottEmit(x, y, z, vx, vy, vz, life, color) {
  const T = trott; if (!T.pts) return; const i = T.head; T.head = (T.head + 1) % T.n;
  T.pos[i * 3] = x; T.pos[i * 3 + 1] = y; T.pos[i * 3 + 2] = z; T.vel[i * 3] = vx; T.vel[i * 3 + 1] = vy; T.vel[i * 3 + 2] = vz; T.life[i * 2] = life; T.life[i * 2 + 1] = life;
  T.base[i * 3] = ((color >> 16) & 255) / 255; T.base[i * 3 + 1] = ((color >> 8) & 255) / 255; T.base[i * 3 + 2] = (color & 255) / 255;
}
function trottFx(dt) {
  const T = trott, d = drone;
  if (!T.pts) {
    T.pos = new Float32Array(T.n * 3); T.col = new Float32Array(T.n * 3); T.vel = new Float32Array(T.n * 3); T.base = new Float32Array(T.n * 3); T.life = new Float32Array(T.n * 2);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(T.pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(T.col, 3));
    const c = newCanvas(32), x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    T.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.035, map: toTex(c, true, false), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true })); T.pts.frustumCulled = false; T.pts.renderOrder = 5; scene.add(T.pts);
  }
  const on = isCar() && (game.state === 'play' || game.state === 'replay'); T.pts.visible = on;
  trottPads(); trottSardines(); if (sard.mesh) sard.mesh.visible = on;
  const sty = $('style'), showSty = (isCar() || freeOn()) && game.state === 'play'; if (sty.hidden === showSty) sty.hidden = !showSty;
  if (game.state === 'play') { if (game.time < T.runT - 0.5) { T.style = 0; T.combo = 0; $('style-pts').textContent = '0'; $('style-what').textContent = ''; $('style-combo').textContent = ''; } T.runT = game.time; }
  const hud = $('turbo'); if (hud.hidden !== !(isCar() && game.state === 'play')) hud.hidden = !(isCar() && game.state === 'play');
  if (!on) return;
  // emission: sparks from the rear wheel in a drift, the trail of a boost
  if (game.state === 'play' && d.state === 'fly') {
    const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw), rx = -fz, rz = fx, bx = d.pos.x - fx * 0.11, by = d.pos.y - CAR_R + 0.012, bz = d.pos.z - fz * 0.11;
    if (d.drift && d.grounded) {
      T.emit += dt * (20 + 26 * d.tier + 0.5 * Math.abs(d.slipDeg || 0)); const col = TROT_TIER[d.tier];
      while (T.emit >= 1) { T.emit--; const out = -d.drift * rand(0.3, 1.1), back = rand(0.2, 0.9); trottEmit(bx, by, bz, rx * out - fx * back + d.vel.x * 0.25, rand(0.25, 0.9 + 0.2 * d.tier), rz * out - fz * back + d.vel.z * 0.25, rand(0.18, 0.4), col); }
      if ((T.skid -= dt) <= 0) { T.skid = 0.085; sfx.skid(d.tier / 3); }
    }
    const sp = Math.abs(d.vF || 0);
    if (d.grounded && sp > 1.2 && (d.braking > 0.6 || d.drift)) {                        // tyre smoke: a locked wheel, a slide
      T.smoke += dt * (d.drift ? 10 + 0.5 * Math.abs(d.slipDeg || 0) : 34);
      while (T.smoke >= 1) { T.smoke--; trottEmit(bx + rand(-0.02, 0.02), by + 0.01, bz + rand(-0.02, 0.02), d.vel.x * 0.2 + rand(-0.15, 0.15), rand(0.15, 0.5), d.vel.z * 0.2 + rand(-0.15, 0.15), rand(0.35, 0.7), 0x595650); }
      if (!d.drift && (T.skid -= dt) <= 0) { T.skid = 0.11; sfx.skid(0.15); }
    }
    if (sp > 2.5) {                                                                    // air rushing past: motes ahead that the scooter runs through
      T.wind += dt * (sp - 2.2) * 26;
      while (T.wind >= 1) { T.wind--; const ahead = rand(1.2, 3.6), sidew = rand(-1.1, 1.1); trottEmit(d.pos.x + fx * ahead + rx * sidew, d.pos.y + rand(0, 0.8), d.pos.z + fz * ahead + rz * sidew, 0, 0.5, 0, rand(0.35, 0.6), 0x5d7684); }
    }
    if (d.turbo || d.miniT > 0) {
      T.emit += dt * 70;
      while (T.emit >= 1) { T.emit--; trottEmit(bx + rand(-0.012, 0.012), by + 0.02 + rand(0, 0.02), bz + rand(-0.012, 0.012), -fx * rand(0.2, 0.8) + d.vel.x * 0.15, rand(-0.05, 0.25), -fz * rand(0.2, 0.8) + d.vel.z * 0.15, rand(0.2, 0.42), d.turbo ? (Math.random() < 0.5 ? 0x6fd0ff : 0xffffff) : TROT_TIER[1 + ((Math.random() * 3) | 0)]); }
    }
  }
  for (let i = 0; i < T.n; i++) {
    const l = T.life[i * 2]; if (l <= 0) { if (T.col[i * 3] || T.col[i * 3 + 1] || T.col[i * 3 + 2]) T.col[i * 3] = T.col[i * 3 + 1] = T.col[i * 3 + 2] = 0; continue; }
    const nl = l - dt, k = Math.max(0, nl / T.life[i * 2 + 1]); T.life[i * 2] = nl; T.vel[i * 3 + 1] -= 2.6 * dt;
    T.pos[i * 3] += T.vel[i * 3] * dt; T.pos[i * 3 + 1] += T.vel[i * 3 + 1] * dt; T.pos[i * 3 + 2] += T.vel[i * 3 + 2] * dt;
    T.col[i * 3] = T.base[i * 3] * k; T.col[i * 3 + 1] = T.base[i * 3 + 1] * k; T.col[i * 3 + 2] = T.base[i * 3 + 2] * k;
  }
  T.pts.geometry.attributes.position.needsUpdate = true; T.pts.geometry.attributes.color.needsUpdate = true;
  // gauge and drift lights
  if (game.state === 'play') {
    const gq = Math.round((d.gauge || 0) * 100); if (gq !== T.gaugeShown) { T.gaugeShown = gq; $('turbo-fill').style.width = gq + '%'; hud.classList.toggle('full', gq >= 99); }
    const ang = d.drift ? Math.max(0, Math.round((d.slipDeg || 0) / 2) * 2) : 0, tier = d.drift ? d.tier + 1 : 0, key = tier + (d.turbo ? 10 : 0) + (d.miniT > 0 ? 20 : 0) + ang * 100 + (d.near > 0 ? 50 : 0);
    if (key !== T.tierShown) { T.tierShown = key; hud.dataset.tier = String(tier); hud.classList.toggle('on', !!d.turbo || d.miniT > 0); $('turbo-tag').textContent = tier ? `${ang}°${d.near > 0 ? ' mur' : ''}` : d.turbo ? 'Turbo !' : d.miniT > 0 ? 'Zou !' : 'Turbo'; }
    { const el = $('wh'), on = !!d.wh && d.state === 'fly'; if (el.hidden === on) el.hidden = !on;                                   // the balance: a needle between the ground and the fall, the band to hold it in
      if (on) { const front = d.wh < 0, lim = front ? WH.FOUT : WH.OUT, bal = front ? WH.FBAL : WH.BAL, a = Math.abs(d.wh), key2 = (front ? 1 : 0) + (d.whZone ? 2 : 0);
        $('wh-needle').style.left = `${(clamp(a / lim, 0, 1) * 100).toFixed(1)}%`; $('wh-pts').textContent = String(Math.round(d.whPts || 0));
        if (key2 !== T.whKey) { T.whKey = key2; el.dataset.zone = d.whZone ? '1' : '0'; $('wh-name').textContent = front ? 'Roue avant' : 'Wheelie'; const z = $('wh-zone'); z.style.left = `${((bal - WH.ZONE) / lim * 100).toFixed(1)}%`; z.style.width = `${(2 * WH.ZONE / lim * 100).toFixed(1)}%`; } } }
    const kmh = Math.round(Math.abs(d.vF || 0) * (world.city ? city.col.S : 1) * 3.6); if (kmh !== T.kmh) { T.kmh = kmh; $('kmh').textContent = String(kmh); hud.classList.toggle('fast', kmh >= 80); }
    if (d.state === 'fly' && d.grounded && Math.abs(d.vF || 0) > 0.8 * CAR.VMAX * carK() && T.combo > 0) T.comboT = performance.now();      // flat out, the chain does not run out
  }
}

/* Two bones from a to b with the joint pushed towards the pole: thigh and shin, upper arm and forearm. */
function trottLimb(m1, m2, jt, a, b, len, pole) {
  _tc.subVectors(b, a); const dist = Math.min(_tc.length(), len * 1.999), h = Math.sqrt(Math.max(0, len * len - dist * dist / 4));
  _ta.copy(a).add(b).multiplyScalar(0.5).addScaledVector(pole, h);                    // the joint
  const put = (m, p, q) => { _tc.subVectors(q, p); const L = _tc.length() || 1e-6; m.position.copy(p).add(q).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(_ty, _tc.multiplyScalar(1 / L)); m.scale.set(1, L, 1); };
  put(m1, a, _ta); put(m2, _ta, b); if (jt) jt.position.copy(_ta);
}
const _hip = new V3(), _sh = new V3(), _ft = new V3(), _hd = new V3(), _pole = new V3();
function syncTrott(dt) {
  const d = drone, G_ = d.rig, replay = game.state === 'replay', vF = replay ? d.thrust : d.vF || 0, sp = Math.abs(vF), playing = game.state === 'play' && d.state === 'fly';
  if (replay) { d.pitch = damp(d.pitch, 0, 6, dt); d.roll = damp(d.roll, 0, 6, dt); d.steer = damp(d.steer, 0, 6, dt); }                // a replay stores where the scooter was, not how it leaned
  for (const w of d.wheels) w.spin.rotation.x -= vF / 0.027 * dt;
  d.fork.rotation.y = -d.steer * 0.9;
  // the whole machine leans, rears up on a boost and points into the slide
  G_.yaw = damp(G_.yaw, playing && d.drift ? -d.drift * (0.42 + 0.12 * input.roll * d.drift) : 0, 9, dt);
  const tr = playing ? d.trick : null, tp = tr ? clamp(tr.t / tr.dur, 0, 1) : 0, ease = tp * tp * (3 - 2 * tp);
  d.deckG.rotation.y = tr && !tr.spin && !tr.flip ? ease * Math.PI * 2 : 0;               // tailwhip: the deck goes round the stem
  G_.tuck = damp(G_.tuck, tr && !tr.spin ? 1 : !d.grounded && playing ? 0.35 : 0, 14, dt);
  const brk = playing ? d.braking || 0 : 0; G_.brk = damp(G_.brk || 0, brk, 10, dt); if (d.tail) d.tail.material.emissiveIntensity = brk > 0.05 ? 12 : 2.5;
  const flip = tr && tr.flip ? ease * Math.PI * 2 : 0;
  d.carBody.rotation.set(d.pitch + flip, G_.yaw + (tr && tr.spin ? -tr.dir * ease * Math.PI * 2 : 0), d.roll, 'YXZ'); d.carBody.position.y = Math.abs(Math.sin(d.pitch)) * 0.108 + (flip ? Math.sin(ease * Math.PI) * 0.16 : 0);   // a wheelie turns about the rear wheel, a hard stop about the front one
  const boost = playing && (d.turbo || d.miniT > 0);
  d.flame.visible = boost; if (boost) { const s = (d.turbo ? 1.25 : 0.9) * (0.8 + Math.random() * 0.4); d.flame.scale.set(s, s * (0.8 + Math.random() * 0.5), s); d.flame.material.color.setHex(d.turbo ? 0x8fdcff : TROT_TIER[1 + ((d.t * 14 | 0) % 3)]); }
  // rider
  G_.R.visible = !(((game.state === 'play' && viewOf() === 'fpv') || (game.state === 'replay' && rp.onboard)) && d.state !== 'held');
  G_.crouch = damp(G_.crouch, boost ? 1 : d.drift ? 0.75 : !d.grounded ? 0.55 : clamp(sp / CAR.VMAX, 0, 1) * 0.35, 7, dt);
  const pushing = playing && d.grounded && input.throttle > 0.2 && vF > -0.1 && vF < 1.0 && !d.drift; G_.kickW = damp(G_.kickW, pushing ? 1 : 0, 8, dt); if (G_.kickW > 0.02) G_.kick += dt * (7 + sp * 3);
  const c = G_.crouch, lean = 0.2 + 0.5 * c - 0.3 * G_.brk;                               // under the brakes the rider sits back
  _hip.set(0, 0.214 - 0.05 * c + 0.03 * G_.tuck - 0.02 * G_.brk, 0.03 + 0.03 * c + 0.035 * G_.brk); G_.torso.position.copy(_hip); G_.torso.rotation.set(-lean, 0, 0);
  G_.head.rotation.set(lean * 0.75, clamp(-d.steer * 0.9 - G_.yaw * 0.6, -0.8, 0.8), 0);
  for (let i = 0; i < 2; i++) {
    const sx = i ? 1 : -1;
    // legs: one foot ahead of the other on the deck; the back one pushes off the ground at low speed
    _ta.set(sx * 0.02, _hip.y - 0.012, _hip.z); _ft.set(sx * (0.011 + 0.02 * G_.tuck), 0.052 + 0.075 * G_.tuck, i ? 0.072 - 0.03 * G_.tuck : -0.036);
    if (i && G_.kickW > 0.02) { const ph = G_.kick, kx = 0.05, kz = 0.06 + 0.11 * Math.sin(ph), ky = 0.012 + 0.04 * Math.max(0, Math.cos(ph)); _ft.x += (kx - _ft.x) * G_.kickW; _ft.y += (ky - _ft.y) * G_.kickW; _ft.z += (kz - _ft.z) * G_.kickW; }
    _hd.copy(_ta); trottLimb(G_.thigh[i], G_.shin[i], G_.knee[i], _hd, _ft, 0.1, _pole.set(sx * 0.25, 0.1, -1).normalize());
    G_.shoe[i].position.set(_ft.x, _ft.y - 0.008, _ft.z - 0.008); G_.shoe[i].rotation.y = i ? 0.5 : -0.2;
    // arms: shoulders follow the torso, hands stay on the grips as the bars turn
    _sh.set(sx * 0.044, 0.112, 0).applyEuler(G_.torso.rotation).add(_hip);
    const a = d.fork.rotation.y; _hd.set(sx * 0.052 * Math.cos(a) + 0.024 * Math.sin(a), 0.278, -0.1 + 0.024 * Math.cos(a) - sx * 0.052 * Math.sin(a));
    trottLimb(G_.upper[i], G_.fore[i], null, _sh, _hd, 0.074, _pole.set(sx * 0.7, -0.6, 0.35).normalize()); G_.hand[i].position.copy(_hd);
  }
}
