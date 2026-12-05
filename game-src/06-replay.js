/* ------------------------------------------------------------------ flight recorder
   Thirty times a second the craft, the dog, the course progress, the race clock and the pilot's own camera are written to a buffer
   (the camera so that « Vue pilote » can show the flight again exactly as it was seen).
   Sounds are logged as events so the replay can play them back at the right moment. */
const REC_HZ = 30, RS = 30, DOG_STATES = ['rest', 'alert', 'chase', 'crouch', 'jump', 'fall', 'land', 'hold', 'return'], CRAFT_STATES = ['fly', 'crash', 'held'];
const rec = { data: new Float32Array(RS * REC_HZ * 90), n: 0, t: 0, acc: 0, on: false, events: [], craft: '', world: '' };
function recPush() {
  if ((rec.n + 1) * RS > rec.data.length) {
    if (rec.n > REC_HZ * 3600) { rec.on = false; toast('Replay plein : l’heure de vol est enregistrée, la suite ne le sera pas'); return; }      // an hour (it was ten minutes: a long free flight lost its end, and « Filmer » with it); 30 floats × 30 Hz × 3600 s = 13 MB
    const nd = new Float32Array(rec.data.length * 2); nd.set(rec.data); rec.data = nd;
  }
  const o = rec.n * RS, a = rec.data, d = drone;
  a[o] = d.pos.x; a[o + 1] = d.pos.y; a[o + 2] = d.pos.z; a[o + 3] = d.quat.x; a[o + 4] = d.quat.y; a[o + 5] = d.quat.z; a[o + 6] = d.quat.w;
  a[o + 7] = isCar() ? clamp(d.thrust / 8, 0, 1) : clamp(d.thrust / (G * 2.2), 0, 1); a[o + 8] = CRAFT_STATES.indexOf(d.state) + (d.landed ? 4 : 0); a[o + 9] = game.next;
  a[o + 10] = dog.pos.x; a[o + 11] = dog.pos.y; a[o + 12] = dog.pos.z; a[o + 13] = dog.heading; a[o + 14] = DOG_STATES.indexOf(dog.state); a[o + 15] = dog.speed;
  const c = camera.position, q = camera.quaternion; a[o + 16] = c.x; a[o + 17] = c.y; a[o + 18] = c.z; a[o + 19] = q.x; a[o + 20] = q.y; a[o + 21] = q.z; a[o + 22] = q.w;
  a[o + 23] = camera.fov; a[o + 24] = game.time; a[o + 25] = viewOf() === 'fpv' && d.state !== 'held' ? 1 : 0;
  a[o + 26] = input.yaw; a[o + 27] = (typeof pro !== 'undefined' && pro.radio && pro.thr !== null) ? pro.thr * 2 - 1 : input.throttle; a[o + 28] = input.roll; a[o + 29] = input.pitch;
  rec.n++;
  if (typeof iaRecPush === 'function') iaRecPush();
  if (typeof vrecPush === 'function') vrecPush(rec.n - 1);                      // the trams, buses, boats, cars and sails near the craft (54-replay-vehicules.js)
}
function recStart() { rec.n = 0; rec.t = 0; rec.acc = 0; rec.on = true; rec.events.length = 0; rec.craft = settings.craft; rec.world = world.name; if (typeof iaRecStart === 'function') iaRecStart(); recPush(); }
function recTick(h) { if (!rec.on) return; rec.t += h; rec.acc += h; if (rec.acc >= 1 / REC_HZ) { rec.acc -= 1 / REC_HZ; recPush(); } }
function recClear() { rec.n = 0; rec.on = false; if (typeof iaRecClear === 'function') iaRecClear(); if (typeof vrecClear === 'function') vrecClear(); }
const hasReplay = () => rec.n > REC_HZ * 1.5 && rec.craft === settings.craft && rec.world === world.name;
for (const k of Object.keys(sfx)) {
  if (k === 'ui') continue;
  const f = sfx[k]; sfx[k] = (a) => { if (rec.on && game.state === 'play') rec.events.push([rec.t, k, a]); f(a); };
}

/* ------------------------------------------------------------------ replay: playback and an automatic director
   The director knows the whole flight in advance, so it can put a camera where the craft is about to pass:
   tripod fly-bys, a crane, a camera waiting behind the next gate, tracking shots, an orbit, the dog's side of the story. */
const rp = {
  pilot: false, film: null, view: 'auto',          // cam: 'auto' (the director cuts between shots), 'pilot' (the pilot's own camera) or one kind of shot kept
  t: 0, dur: 0, speed: 1, slow: 1, paused: false, from: 'finished', live: null, passes: [], evI: 0, shot: null, cuts: 0, lastKind: '', lost: 0, onboard: false,
  cam: new V3(), look: new V3(), dir: new V3(1, 0, 0), fov: 50, lastNext: -1, lastDog: -1, dogT: 0, crashT: -9, wasCrash: false,
  sticks: { yaw: 0, thr: 0, roll: 0, pitch: 0 },
  style: { pts: 0, combo: 0, what: '', popT: 0 },
};
const SHOT_NAME = { start: 'Ouverture', flyby: 'Trépied', crane: 'Grue', gate: 'Porte', chase: 'Poursuite', lead: 'Face', side: 'Travelling', orbit: 'Orbite', corner: 'Plongée', dog: 'Chien', onboard: 'Embarquée', impact: 'Ralenti' };
const SPEEDS = [1, 0.5, 0.25];
const small = () => isCar();
const rigScale = () => (isCar() ? 0.5 : 1);   // cameras sit closer to the small craft
const _ra = new V3(), _rb = new V3(), _rc = new V3(), _rd = new V3(), _rq = new THREE.Quaternion(), _rq2 = new THREE.Quaternion(), _re = new THREE.Euler(0, 0, 0, 'YXZ');
function recPos(t, out) {
  const f = clamp(t * REC_HZ, 0, rec.n - 1), i = Math.min(rec.n - 2, Math.floor(f)), k = f - i, a = rec.data, o = i * RS, p = o + RS;
  return out.set(lerp(a[o], a[p], k), lerp(a[o + 1], a[p + 1], k), lerp(a[o + 2], a[p + 2], k));
}
function recVel(t, out) { recPos(t + 0.05, out); recPos(t - 0.05, _rd); return out.sub(_rd).multiplyScalar(10); }
function snapLive() {
  const d = drone, g = dog, pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]));
  return {
    d: pick(d, ['yaw', 'pitch', 'roll', 'pr', 'rr', 'yawRate', 'thrust', 'throttle', 'state', 'landed', 'grounded', 'airT', 't', 'autoLift', 'launchCd', 'stall', 'bank']),
    dv: [d.pos.clone(), d.vel.clone(), d.quat.clone(), d.omega.clone(), d.spin.clone()],
    g: pick(g, ['heading', 'speed', 'state', 't', 'restFor', 'chaseT', 'repath', 'barkT', 'jumpCd', 'held']), gv: [g.pos.clone(), g.vel.clone()],
    game: pick(game, ['next', 'time', 'running', 'caught', 'crashes', 'record']), splits: game.splits.slice(), prev: game.prev.clone(), aim: { ...aim },
    ia: typeof iaSnapLive === 'function' ? iaSnapLive() : null,
  };
}
function restoreLive(s) {
  const d = drone, g = dog; Object.assign(d, s.d); d.pos.copy(s.dv[0]); d.vel.copy(s.dv[1]); d.quat.copy(s.dv[2]); d.omega.copy(s.dv[3]); d.spin.copy(s.dv[4]);
  Object.assign(g, s.g); g.pos.copy(s.gv[0]); g.vel.copy(s.gv[1]); g.path = null;
  Object.assign(game, s.game); game.splits = s.splits; game.prev.copy(s.prev); Object.assign(aim, s.aim); paintGates(game.next); updatePips();
  if (s.ia && typeof iaRestoreLive === 'function') iaRestoreLive(s.ia);
}
function startReplay() {
  if (!hasReplay()) return;
  if (rec.on) recPush();
  rp.live = snapLive(); rp.from = game.menuKind || 'menu'; rp.dur = (rec.n - 1) / REC_HZ; rp.speed = 1; rp.paused = false; rp.cuts = 0; rp.passes = [];
  for (let i = 1; i < rec.n; i++) { const a = rec.data[i * RS + 9], b = rec.data[(i - 1) * RS + 9]; if (a === b + 1) rp.passes.push({ t: i / REC_HZ, idx: b }); }
  seekReplay(0, true);
  game.state = 'replay'; unlockMouse(); $('menu').hidden = true; $('osd').hidden = true; $('touch').hidden = true; touchRelease(); $('replay').hidden = false; initAudio();
  $('rp-play').textContent = 'Pause'; $('rp-speed').textContent = 'Vitesse 1×'; rpPilotUi();
}
function stopReplay() { if (rp.film) { rpFilmStop(); return; } livReplayEnd(); rp.onboard = false; rp.pilot = false; rp.view = 'auto'; rpPilotUi(); $('replay').hidden = true; restoreLive(rp.live); openMenu(rp.from); }
function seekReplay(t, fade) {
  rp.t = clamp(t, 0, rp.dur); rp.shot = null; rp.slow = 1; rp.lastNext = -1; rp.lastDog = -1; rp.crashT = -9; rp.wasCrash = false; if (fade) fx.fade = 0;
  rp.style.pts = 0; rp.style.combo = 0; rp.style.what = ''; rp.style.popT = 0;
  rp.evI = rec.events.findIndex((e) => e[0] >= rp.t); if (rp.evI < 0) rp.evI = rec.events.length;
  for (let ei = 0; ei < rp.evI; ei++) { const e = rec.events[ei]; if (e[1] === '@style') { rp.style.pts = e[2][0]; rp.style.combo = e[2][1]; } }
  const stEl = $('style'); if (stEl && rp.pilot) { stEl.hidden = rp.style.pts <= 0; $('style-pts').textContent = String(rp.style.pts); $('style-combo').textContent = rp.style.combo > 1 ? `×${rp.style.combo}` : ''; $('style-what').textContent = ''; }
}
function updateReplay(dt) {
  const playing = !rp.paused;
  if (rp.style.popT > 0) rp.style.popT = Math.max(0, rp.style.popT - dt);
  if (playing) {
    // slow motion on the moments worth a second look
    const s = rp.shot; let slow = 1;
    if (s && s.kind === 'gate' && Math.abs(rp.t - s.passT) < 0.2) slow = 0.4;
    if (dog.state === 'jump' || dog.state === 'fall') slow = 0.3;
    if (rp.t - rp.crashT < 0.5) slow = 0.35;
    if (rp.view !== 'auto') slow = 1;                                                   // the pilot's view and a camera chosen keep the flight's own time
    rp.slow = damp(rp.slow, slow, 9, dt); rp.t += dt * rp.speed * rp.slow;
    if (rp.t >= rp.dur) { if (rp.film) { rp.t = rp.dur; rpFilmStop(); } else seekReplay(0, true); }
    while (rp.evI < rec.events.length && rec.events[rp.evI][0] <= rp.t) {
      const e = rec.events[rp.evI++];
      if (e[0] > rp.t - 0.3) {
        if (e[1] === '@banner') { if (rp.pilot) showBanner(...e[2]); }
        else if (e[1] === '@delta') { if (rp.pilot) chronoShow(...e[2]); }
        else if (e[1] === '@style') {
          rp.style.pts = e[2][0]; rp.style.combo = e[2][1]; rp.style.what = e[2][2]; rp.style.popT = 1.6;
          if (rp.pilot) { const el = $('style'); if (el) { el.hidden = false; $('style-pts').textContent = String(rp.style.pts); $('style-what').textContent = rp.style.what; $('style-combo').textContent = rp.style.combo > 1 ? `×${rp.style.combo}` : ''; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } }
        } else sfx[e[1]](e[2]);
      }
    }
  }
  // ---- put the world in its recorded state
  const f = clamp(rp.t * REC_HZ, 0, rec.n - 1), i = Math.min(rec.n - 2, Math.floor(f)), a = rec.data, o = i * RS, p = o + RS, d = drone;
  let k = f - i; if (Math.hypot(a[p] - a[o], a[p + 1] - a[o + 1], a[p + 2] - a[o + 2]) > 0.6) k = k < 0.5 ? 0 : 1;      // respawn: jump, do not slide
  d.pos.set(lerp(a[o], a[p], k), lerp(a[o + 1], a[p + 1], k), lerp(a[o + 2], a[p + 2], k));
  d.quat.copy(_rq.set(a[o + 3], a[o + 4], a[o + 5], a[o + 6])).slerp(_rq2.set(a[p + 3], a[p + 4], a[p + 5], a[p + 6]), k);
  const code = a[k < 0.5 ? o + 8 : p + 8], pw = lerp(a[o + 7], a[p + 7], k); d.state = CRAFT_STATES[code & 3]; d.landed = code >= 4;
  _re.setFromQuaternion(d.quat, 'YXZ'); d.pitch = _re.x; d.yaw = _re.y; d.roll = _re.z;
  d.thrust = isCar() ? pw * 8 : pw * G * 2.2;
  rp.sticks.yaw = lerp(a[o + 26], a[p + 26], k); rp.sticks.thr = lerp(a[o + 27], a[p + 27], k);
  rp.sticks.roll = lerp(a[o + 28], a[p + 28], k); rp.sticks.pitch = lerp(a[o + 29], a[p + 29], k);
  recVel(rp.t, d.vel);
  if (isCar()) d.vF = -d.vel.x * Math.sin(d.yaw) - d.vel.z * Math.cos(d.yaw);
  if (d.state === 'crash' && !rp.wasCrash) { rp.crashT = rp.t; if (rp.pilot && playing) flashStatic(0.9); } rp.wasCrash = d.state === 'crash';
  const next = a[o + 9];
  if (next !== rp.lastNext) {
    if (playing && next === rp.lastNext + 1 && world.gates[next - 1]) { world.gates[next - 1].flash = 1; triggerGateBurst(world.gates[next - 1]); }
    game.next = next; paintGates(next); updatePips(); rp.lastNext = next;
    window.dispatchEvent(new CustomEvent('tarpin:tick'));
  }
  dog.pos.set(lerp(a[o + 10], a[p + 10], k), lerp(a[o + 11], a[p + 11], k), lerp(a[o + 12], a[p + 12], k));
  let dh = a[p + 13] - a[o + 13]; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); dog.heading = a[o + 13] + dh * k; dog.speed = playing ? lerp(a[o + 15], a[p + 15], k) * rp.slow * rp.speed : 0;
  const ds = a[o + 14]; if (ds !== rp.lastDog) { dog.state = DOG_STATES[ds] || 'rest'; rp.dogT = 0; rp.lastDog = ds; } else rp.dogT += dt * rp.slow; dog.t = rp.dogT;
  if (rp.pilot) { game.time = lerp(a[o + 24], a[p + 24], k); rp.onboard = a[k < 0.5 ? o + 25 : p + 25] > 0.5; } else directReplay(dt);
  $('rp-fill').style.width = `${(rp.t / rp.dur * 100).toFixed(2)}%`;
  const mm = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; $('rp-time').textContent = `${mm(rp.t)} / ${mm(rp.dur)}`;
}

/* ---- director */
function clearView(a, b) {
  const n = Math.min(500, Math.max(2, Math.ceil(a.distanceTo(b) / 0.08)));
  for (let s = 1; s < n; s++) { const f = s / n; if (pointBlocked(lerp(a.x, b.x, f), lerp(a.y, b.y, f), lerp(a.z, b.z, f))) return false; }
  return true;
}
function camOk(p) {
  const b = world.bounds;
  return p.x > b.min.x + 0.15 && p.x < b.max.x - 0.15 && p.z > b.min.z + 0.15 && p.z < b.max.z - 0.15 && p.y > b.min.y + 0.08 && p.y < b.max.y - 0.12 && !pointBlocked(p.x, p.y, p.z) && !pointBlocked(p.x, p.y - 0.06, p.z);
}
function makeShot(kind, pass) {
  const t = rp.t, P = recPos(t, new V3()), Vv = recVel(t, new V3()), F = world.groundAt ? world.groundAt(P.x, P.z) : 0, H = world.city ? Math.min(world.bounds.max.y, P.y + 5) : world.bounds.max.y, cs = rigScale();
  const dir = Vv.clone().setY(0); if (dir.lengthSq() < 0.1) dir.set(0, 0, -1).applyQuaternion(drone.quat).setY(0); if (dir.lengthSq() < 1e-4) dir.set(1, 0, 0); dir.normalize();
  const perp = new V3(-dir.z, 0, dir.x), s = { kind, t0: t, dur: 3, pos: new V3(), fov: 46, k: 7, side: Math.random() < 0.5 ? -1 : 1 };
  const sides = Math.random() < 0.5 ? [1, -1] : [-1, 1];
  if (kind === 'start') {
    for (const sd of sides) { s.pos.copy(P).addScaledVector(dir, 0.6 * cs).addScaledVector(perp, 0.42 * sd * cs); s.pos.y = Math.max(F + 0.09, P.y + 0.02); if (camOk(s.pos) && clearView(s.pos, P)) { s.fov = 38; s.dur = 2.4; s.k = 10; return s; } }
    return null;
  }
  if (kind === 'flyby' || kind === 'crane') {
    for (let tries = 0; tries < 3; tries++) {
      const ta = Math.min(rp.dur, t + rand(0.8, 1.5)), A = recPos(ta, new V3()), dA = recVel(ta, new V3()).setY(0); if (dA.lengthSq() < 0.05) dA.copy(dir); dA.normalize();
      const pr = new V3(-dA.z, 0, dA.x);
      for (const sd of sides) for (const dist of [1.0, 0.7, 1.4]) for (const h of kind === 'crane' ? [F + 0.14] : isCar() ? [F + 0.12, F + 0.26, F + 0.5] : [F + 0.22, A.y + 0.28, F + 0.95]) {
        s.pos.copy(A).addScaledVector(pr, sd * dist * cs); s.pos.y = clamp(h, F + 0.12, H - 0.25);
        if (!camOk(s.pos) || !clearView(s.pos, A) || !clearView(s.pos, P)) continue;
        if (kind === 'crane') { s.y0 = s.pos.y; s.y1 = clamp(A.y + 0.75 * cs, F + (small() ? 0.3 : 0.9), H - 0.3); _ra.copy(s.pos).setY(s.y1); if (!camOk(_ra) || !clearView(_ra, A)) continue; }
        s.fov = dist > 1.2 ? 34 : 42; s.dur = ta - t + rand(1.3, 2.0); return s;
      }
    }
    return null;
  }
  if (kind === 'gate') {
    if (!pass) return null;
    const g = world.gates[pass.idx], vd = recVel(pass.t, new V3()); if (!g || vd.lengthSq() < 0.2) return null; vd.normalize();
    const pr = new V3(-vd.z, 0, vd.x);
    for (const dist of [1.15, 0.8, 0.55]) for (const sd of sides) {
      s.pos.copy(g.pos).addScaledVector(vd, dist * (small() ? 0.6 : 1)).addScaledVector(pr, 0.2 * sd * cs); s.pos.y = isCar() ? F + 0.12 : clamp(g.pos.y - 0.06 + vd.y * dist, F + 0.12, H - 0.25);
      if (camOk(s.pos) && clearView(s.pos, g.pos)) { s.fov = 44; s.dur = pass.t - t + 0.5; s.passT = pass.t; s.k = 9; return s; }
    }
    return null;
  }
  if (kind === 'corner') {
    const b = world.bounds, corners = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const c = new V3(sx > 0 ? b.max.x - 0.35 : b.min.x + 0.35, H - 0.35, sz > 0 ? b.max.z - 0.35 : b.min.z + 0.35); if (camOk(c) && clearView(c, P) && c.distanceTo(P) > 2) corners.push(c); }
    if (!corners.length) return null; s.pos.copy(pickOf(corners)); s.zoom = 0.85 * cs; s.fov = 30; s.dur = rand(3.2, 4.4); s.k = 4; return s;
  }
  if (kind === 'impact') {
    for (let i = 0; i < 10; i++) { const a = rand(0, 6.28), r = rand(0.9, 1.5) * cs; s.pos.set(P.x + Math.cos(a) * r, clamp(P.y + rand(-0.2, 0.5) * cs, F + 0.12, H - 0.25), P.z + Math.sin(a) * r); if (camOk(s.pos) && clearView(s.pos, P)) { s.fov = 40; s.dur = 1.6; s.k = 6; return s; } }
    return null;
  }
  if (kind === 'dog') { s.dur = 5; s.fov = 48; s.ang = rand(0, 6.28); }
  else if (kind === 'chase') { s.dur = rand(3.6, 5); s.fov = 54; s.k = 6; }
  else if (kind === 'lead') { s.dur = rand(3, 4.2); s.fov = 48; }
  else if (kind === 'side') { s.dur = rand(3.2, 4.6); s.fov = 44; }
  else if (kind === 'orbit') { s.dur = rand(3.6, 5); s.fov = 46; s.ang = Math.atan2(-dir.z, -dir.x) + rand(-0.6, 0.6); s.rad = rand(0.8, 1.1) * cs; s.w = (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.0); }
  else if (kind === 'onboard') { if (drone.state !== 'fly' || (drone.landed && !isCar())) return null; s.dur = rand(2.2, 3.2); s.fov = 96; }
  rigTarget(s, P, s.pos); if (!camOk(s.pos)) { for (const f of [0.7, 0.45, 0.25]) { _ra.copy(P).lerp(s.pos, f); if (camOk(_ra)) { s.pos.copy(_ra); break; } } }
  return s;
}
/* Where a moving camera rig wants to be right now. */
function rigTarget(s, P, out) {
  const dir = rp.dir, px = -dir.z, pz = dir.x, c = rigScale();
  if (s.kind === 'chase') out.set(P.x - dir.x * 1.3 * c, P.y + 0.38 * c, P.z - dir.z * 1.3 * c);
  else if (s.kind === 'lead') out.set(P.x + (dir.x * 1.25 + px * 0.3 * s.side) * c, P.y + 0.1 * c, P.z + (dir.z * 1.25 + pz * 0.3 * s.side) * c);
  else if (s.kind === 'side') out.set(P.x + (px * 1.05 * s.side + dir.x * 0.25) * c, P.y + 0.04 * c, P.z + (pz * 1.05 * s.side + dir.z * 0.25) * c);
  else if (s.kind === 'orbit') out.set(P.x + Math.cos(s.ang) * s.rad, P.y + 0.28 * c, P.z + Math.sin(s.ang) * s.rad);
  else if (s.kind === 'dog') {
    const D = dog.pos;
    if (dog.state === 'hold') out.set(D.x + Math.cos(s.ang) * 0.95, D.y + 0.36, D.z + Math.sin(s.ang) * 0.95);
    else { let tx = P.x - D.x, tz = P.z - D.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; out.set(D.x - tx * 0.9 - tz * 0.5 * s.side, 0.32, D.z - tz * 0.9 + tx * 0.5 * s.side); }
  } else out.copy(P);
  return out;
}
function pickShot() {
  const t = rp.t, last = rp.lastKind, hunting = dog.state === 'chase' || dog.state === 'crouch' || dog.state === 'jump' || dog.state === 'fall' || dog.state === 'hold', order = [];
  if (t < 0.8) order.push('start');
  if (drone.state === 'crash') order.push('impact');
  if (hunting && last !== 'dog') order.push('dog');
  const pass = rp.passes.find((p) => p.t > t + 0.7 && p.t < t + 2.8);
  if (pass && last !== 'gate' && Math.random() < 0.6) order.push('gate');
  if (rp.view !== 'auto' && rp.view !== 'pilot') order.length = 0;                     // one kind of shot chosen: that one, the chase if it cannot be placed
  const pool = [['flyby', 2.6], ['crane', 1.1], ['side', 1.3], ['corner', 1], ['orbit', 1], ['chase', 1.2], ['lead', 1], ['onboard', 0.55]].filter((e) => e[0] !== last && !(world.city && e[0] === 'corner'));      // a city has no room corner to shoot from: the search for one cost long rays for nothing
  if (rp.view !== 'auto' && rp.view !== 'pilot') { order.push(rp.view); pool.length = 0; }
  while (pool.length) { let r = Math.random() * pool.reduce((a, e) => a + e[1], 0), i = 0; while (i < pool.length - 1 && (r -= pool[i][1]) > 0) i++; order.push(pool.splice(i, 1)[0][0]); }
  order.push('chase');
  if (drone.vel.lengthSq() > 0.2) rp.dir.copy(drone.vel).setY(0).normalize();
  for (const k of order) {
    const s = makeShot(k, pass); if (!s) continue;
    if (rp.view !== 'auto' && RP_HOLD.has(k)) s.dur = Infinity;                       // a moving camera chosen stays on the craft the whole flight
    rp.shot = s; rp.lastKind = k; rp.cam.copy(s.pos); rp.look.copy(drone.pos); rp.fov = s.fov; rp.lost = 0;
    $('rp-cam').textContent = `Cam ${(rp.cuts++ % 8) + 1} · ${SHOT_NAME[k]}`; return;
  }
}
function directReplay(dt) {
  const s = rp.shot, t = rp.t, P = drone.pos, hunting = dog.state === 'jump' || dog.state === 'fall' || dog.state === 'hold';
  let cut = !s || t - s.t0 > s.dur || t < s.t0;
  if (s && !cut) {
    if (s.kind !== 'onboard') { rp.lost = clearView(rp.cam, P) ? 0 : rp.lost + dt; if (rp.lost > 0.45 || (s.kind !== 'corner' && rp.cam.distanceTo(P) > 7 * rigScale())) cut = true; }
    if (rp.view === 'auto' && drone.state === 'crash' && s.kind !== 'impact' && t - rp.crashT < 0.1) cut = true;
    if (rp.view === 'auto' && hunting && s.kind !== 'dog' && t - s.t0 > 0.5) cut = true;
    if (s.kind === 'onboard' && drone.state !== 'fly' && rp.view === 'auto') cut = true;
    if (isCar() && s.kind === 'corner' && t - s.t0 > 2.5) cut = true;
  }
  if (cut) pickShot();
}
function replayCamera(dt) {
  if (rp.pilot) {                                                                      // the pilot's own camera, as it was during the flight
    const f = clamp(rp.t * REC_HZ, 0, rec.n - 1), i = Math.min(rec.n - 2, Math.floor(f)), a = rec.data, o = i * RS, p = o + RS;
    let k = f - i; if (Math.hypot(a[p + 16] - a[o + 16], a[p + 17] - a[o + 17], a[p + 18] - a[o + 18]) > 0.6) k = k < 0.5 ? 0 : 1;
    camera.position.set(lerp(a[o + 16], a[p + 16], k), lerp(a[o + 17], a[p + 17], k), lerp(a[o + 18], a[p + 18], k));
    camera.quaternion.copy(_rq.set(a[o + 19], a[o + 20], a[o + 21], a[o + 22])).slerp(_rq2.set(a[p + 19], a[p + 20], a[p + 21], a[p + 22]), k);
    setFov(lerp(a[o + 23], a[p + 23], k)); camPos.copy(camera.position); return;
  }
  if (livReplayCam()) return;                                                          // a long throw seen again: the camera by the customer's door
  const s = rp.shot; if (!s) return; const P = drone.pos, V = drone.vel, now = performance.now() * 0.001, tl = rp.t - s.t0;
  rp.onboard = s.kind === 'onboard';
  if (rp.onboard) {
    setFov(small() ? 88 : 96); camera.position.copy(P).addScaledVector(_up.set(0, 1, 0).applyQuaternion(drone.quat), 0.03);
    camera.quaternion.slerp(small() ? drone.quat : _rq.copy(drone.quat).multiply(_tilt), 1 - Math.exp(-20 * dt)); return;
  }
  if (V.lengthSq() > 0.25) rp.dir.lerp(_rb.copy(V).setY(0).normalize(), 1 - Math.exp(-3 * dt)).normalize();
  const moving = s.kind === 'chase' || s.kind === 'lead' || s.kind === 'side' || s.kind === 'orbit' || s.kind === 'dog';
  if (moving) {
    if (s.kind === 'orbit' || s.kind === 'dog') s.ang += (s.w || 0.5) * dt;
    rigTarget(s, P, _rc);
    if (!camOk(_rc)) { for (const f of [0.75, 0.5, 0.3]) { _ra.copy(s.kind === 'dog' ? dog.pos : P).lerp(_rc, f); _ra.y = Math.max(_ra.y, 0.2); if (camOk(_ra)) { _rc.copy(_ra); break; } } }
    const kk = s.kind === 'chase' ? 3.5 : 5; rp.cam.x = damp(rp.cam.x, _rc.x, kk, dt); rp.cam.y = damp(rp.cam.y, _rc.y, kk, dt); rp.cam.z = damp(rp.cam.z, _rc.z, kk, dt);
  } else if (s.kind === 'start') rp.cam.addScaledVector(_rb.copy(P).sub(rp.cam).setY(0).normalize(), 0.06 * dt);          // slow push-in
  else if (s.kind === 'crane') { const u = clamp(tl / s.dur, 0, 1); rp.cam.y = lerp(s.y0, s.y1, u * u * (3 - 2 * u)); }
  // look: lead the craft a little so it has room in front of it
  if (s.kind === 'dog') { _ra.set(dog.pos.x, dog.pos.y + 0.4, dog.pos.z); if (dog.state !== 'hold') _ra.lerp(P, 0.5); } else _ra.copy(P).addScaledVector(V, s.kind === 'start' ? 0 : 0.12 * rigScale());
  rp.look.x = damp(rp.look.x, _ra.x, s.k, dt); rp.look.y = damp(rp.look.y, _ra.y, s.k, dt); rp.look.z = damp(rp.look.z, _ra.z, s.k, dt);
  if (s.zoom) rp.fov = damp(rp.fov, clamp(2 * Math.atan(s.zoom / Math.max(0.5, rp.cam.distanceTo(P))) / DEG, 14, 52), 3, dt);
  else if (s.kind === 'flyby' || s.kind === 'start') rp.fov = Math.max(s.fov - 6, rp.fov - 1.4 * dt);                      // slow zoom-in
  camera.position.copy(rp.cam); camera.lookAt(rp.look); setFov(rp.fov);
  const hh = rp.fov / 50; camera.rotateZ((Math.sin(now * 1.1) * 0.004 + Math.sin(now * 2.7) * 0.0025) * hh); camera.rotateX(Math.sin(now * 1.7) * 0.002 * hh);   // a hand on the camera
}
function replayKey(code) {
  if (code === 'Escape') stopReplay();
  else if (code === 'Space' || code === 'KeyP') toggleReplayPause();
  else if (code === 'ArrowLeft') seekReplay(rp.t - 3);
  else if (code === 'ArrowRight') seekReplay(rp.t + 3);
  else if (code === 'KeyV') cycleReplaySpeed();
  else if (code === 'KeyJ') clip15Key();                                              // the 15 s ending here, with the replay's camera (70-clip.js)
  else if (code === 'KeyC' && !rp.film) { const i = RP_CAMS.findIndex((c) => c[0] === rp.view); rpSetCam(RP_CAMS[(i + 1) % RP_CAMS.length][0]); }
}
function toggleReplayPause() { rp.paused = !rp.paused; $('rp-play').textContent = rp.paused ? 'Lecture' : 'Pause'; }
function cycleReplaySpeed() { rp.speed = SPEEDS[(SPEEDS.indexOf(rp.speed) + 1) % SPEEDS.length]; $('rp-speed').textContent = `Vitesse ${String(rp.speed).replace('.', ',')}×`; }
$('rp-play').addEventListener('click', toggleReplayPause);
$('rp-speed').addEventListener('click', cycleReplaySpeed);
$('rp-exit').addEventListener('click', stopReplay);

/* ---- The camera of the replay, chosen in its bar (key C goes round them): « Montage auto » (the director, as before), « Vue pilote » (the flight seen
   again through the pilot's own camera, with the screen he had: time, gates, pointer, mini-map, acro screen, banners), or one kind of shot kept
   for the whole flight (chase, face, tracking, orbit, onboard; tripod and crane are placed again as the craft goes). « Filmer »: the view chosen recorded with its sound by the browser's own capture of the tab (getDisplayMedia: Chrome and Edge on a computer ask
   which tab to share, this one is offered first; the sound comes with « partager l'audio de l'onglet »). The replay plays once from the start at
   its own speed; the replay's bar, the buttons of the screen and the pointer are hidden while it films; Échap stops and keeps what is done. */
const hudLive = () => game.state === 'play' || (game.state === 'replay' && rp.pilot);
const RP_CAMS = [['auto', 'Montage auto'], ['pilot', 'Vue pilote'], ['chase', 'Poursuite'], ['lead', 'Face'], ['side', 'Travelling'], ['orbit', 'Orbite'], ['onboard', 'Embarquée'], ['flyby', 'Trépied'], ['crane', 'Grue']];
const RP_HOLD = new Set(['chase', 'lead', 'side', 'orbit', 'onboard']);
function rpPilotUi() {
  const on = game.state === 'replay' && rp.pilot, sel = $('rp-camsel'); if (sel.value !== rp.view) sel.value = rp.view;
  $('osd').hidden = !(on || game.state === 'play'); $('osd').classList.toggle('rp-pilot', on); $('replay').classList.toggle('rp-pilot', on);
  if (on) { $('rp-cam').textContent = 'Vue pilote'; osd.t = 0; const stEl = $('style'); if (stEl) stEl.hidden = rp.style.pts <= 0; }
  else if (game.state === 'replay') { const stEl = $('style'); if (stEl) stEl.hidden = true; }
  $('rp-film').hidden = !(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
}
function rpSetCam(v) {
  if (game.state !== 'replay' || !RP_CAMS.some((c) => c[0] === v)) return; rp.view = v; rp.pilot = v === 'pilot'; rp.shot = null; rp.onboard = false;
  if (!rp.pilot) { const L = rp.live; game.time = L ? L.game.time : game.time; seekReplay(rp.t); }
  rpPilotUi();
}
const rpSetPilot = (on) => rpSetCam(on ? 'pilot' : 'auto');
function rpFilmFrame() {
  const F = rp.film; if (!F) return;
  F.g.drawImage(canvas, 0, 0, F.w, F.h);
  if (rp.pilot && typeof proDrawPilotHud === 'function') proDrawPilotHud(F.g, F.w, F.h);
}
async function rpFilm() {
  if (rp.film) { rpFilmStop(); return; }
  if (game.state !== 'replay' || !window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { toast('Ce navigateur ne sait pas enregistrer de vidéo'); return; }
  initAudio();
  if (audio.ctx && audio.ctx.state === 'suspended') { try { await audio.ctx.resume(); } catch { /* ignore */ } }
  if (game.state !== 'replay') return;
  const cw = canvas.width || innerWidth || 1280, ch = canvas.height || innerHeight || 720;
  const sc = Math.min(1, 1920 / cw, 1080 / ch);
  const w = Math.max(320, Math.round(cw * sc) & ~1), h = Math.max(240, Math.round(ch * sc) & ~1);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { alpha: false });
  seekReplay(0, false); rp.shot = null; $('banner').classList.remove('on'); osd.bannerT = 0; rp.paused = false; rp.speed = 1; $('rp-play').textContent = 'Pause'; $('rp-speed').textContent = 'Vitesse 1×';
  g.drawImage(canvas, 0, 0, w, h);
  if (rp.pilot && typeof proDrawPilotHud === 'function') proDrawPilotHud(g, w, h);
  const vStream = cv.captureStream(60), tracks = [...vStream.getVideoTracks()];
  let recDest = null, hasAudio = false;
  if (audio.ctx && audio.comp && audio.ctx.createMediaStreamDestination) {
    try {
      recDest = audio.ctx.createMediaStreamDestination();
      audio.comp.connect(recDest);
      const aTracks = recDest.stream.getAudioTracks();
      if (aTracks.length) { tracks.push(aTracks[0]); hasAudio = true; }
    } catch { recDest = null; }
  }
  const stream = new MediaStream(tracks), bps = Math.round(clamp(w * h * 6, 8e6, 24e6)), chunks = [];
  const candidates = [
    'video/mp4;codecs=avc1.640028,mp4a.40.2',
    'video/mp4;codecs=avc1,opus',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    '',
  ];
  let mr = null, type = '';
  for (const c of candidates) {
    if (c && !MediaRecorder.isTypeSupported(c)) continue;
    try {
      const m = new MediaRecorder(stream, c ? { mimeType: c, videoBitsPerSecond: bps, audioBitsPerSecond: 192000 } : { videoBitsPerSecond: bps, audioBitsPerSecond: 192000 });
      m.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      m.onstop = () => rpFilmSave(rp.filmDone);
      m.start(500);
      mr = m; type = m.mimeType || c || 'video/webm'; break;
    } catch { /* try next codec */ }
  }
  if (!mr) {
    if (recDest && audio.comp) { try { audio.comp.disconnect(recDest); } catch { /* ignore */ } }
    stream.getTracks().forEach((t) => t.stop());
    toast('Impossible de démarrer l\'enregistrement vidéo dans ce navigateur');
    return;
  }
  rp.film = { mr, stream, recDest, cv, g, w, h, chunks, type, sound: hasAudio && !settings.muted };
  $('rp-film').textContent = '● Arrêter'; $('rp-film').classList.add('rec');
  toast((settings.muted ? 'Enregistrement en cours (son coupé : réactivez-le pour l\'avoir dans la vidéo)' : 'Enregistrement en cours avec le son') + (DESKTOP ? ' — enregistré dans Vidéos › Tarpin Haut à la fin du replay' : ' — le fichier se téléchargera à la fin du replay') + ' (Échap pour arrêter plus tôt)');
}
function rpFilmStop() {
  const F = rp.film; if (!F) return; rp.film = null; rp.filmDone = F;
  $('rp-film').textContent = 'Filmer'; $('rp-film').classList.remove('rec');
  rp.paused = true; $('rp-play').textContent = 'Lecture';
  try { if (F.mr.state !== 'inactive') F.mr.stop(); else rpFilmSave(F); } catch { rpFilmSave(F); }
}
function rpFilmSave(F) {
  if (!F || F.saved) return; F.saved = true;
  if (F.recDest && audio.comp) { try { audio.comp.disconnect(F.recDest); } catch { /* ignore */ } }
  F.stream.getTracks().forEach((t) => t.stop());
  if (!F.chunks.length) { toast('Rien n\'a été filmé'); return; }
  const ext = /mp4/.test(F.type) ? 'mp4' : 'webm', blob = new Blob(F.chunks, { type: (F.type || 'video/webm').split(';')[0] }), d = new Date(), pad = (n) => String(n).padStart(2, '0');
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = `tarpin-haut-vol-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.${ext}`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast(`${DESKTOP ? 'Film enregistré dans Vidéos › Tarpin Haut' : 'Film téléchargé dans vos Téléchargements'} (${ext.toUpperCase()}, ${(blob.size / 1e6).toFixed(1)} Mo${F.sound ? ', avec le son' : ', sans le son'})`);
}
{ const sel = $('rp-camsel'); for (const [v, t] of RP_CAMS) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); } sel.addEventListener('change', () => { rpSetCam(sel.value); sel.blur(); }); }
$('rp-film').addEventListener('click', rpFilm);
$('rp-line').addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); seekReplay((e.clientX - r.left) / r.width * rp.dur); });
