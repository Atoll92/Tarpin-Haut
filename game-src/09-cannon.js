/* ------------------------------------------------------------------ combat mode (optional): explosive cannon and target drones
   Aim follows the camera, so in first-person you shoot where you look; D-pad up/down (T / G) tilts the cannon.
   A target near the crosshair is locked: shells lead it and steer onto it. Every impact is an explosion — fireball,
   sparks, smoke, shockwave, flash, debris, scorch, camera shake — and kills slow time for a beat. Waves keep coming. */
const cannon = { shells: [], cd: 0, mouseDown: false, shots: 0, killed: 0, score: 0, combo: 0, comboT: 0, wave: 0, waveT: 0, tilt: 0.12, lock: null, timeScale: 1, slowT: 0, flashA: 0 };
const SHELL_SPEED = 24, FIRE_CD = 0.2, SHELL_R = 0.014, BLAST_R = 0.7, TGT_R = 0.1;
GAME_KEYS.add('KeyF'); GAME_KEYS.add('KeyT'); GAME_KEYS.add('KeyG');
const cgroup = new THREE.Group(); scene.add(cgroup);
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3();

/* ---- particles: soft round sprites with their own size and alpha (fire and sparks add light, smoke covers) */
function makeEmitter(max, additive) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), alpha = new Float32Array(max), size = new Float32Array(max);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1)); geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 600 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'attribute float alpha; attribute float size; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale; void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / max(0.05, -mv.z); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; float s = 1.0 - r; gl_FragColor = vec4(vC, vA * s * s); }',
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.userData.noAO = true; pts.renderOrder = additive ? 6 : 5; scene.add(pts);
  const e = { max, pos, col, alpha, size, geo, mat, pts, next: 0, vel: new Float32Array(max * 3), life: new Float32Array(max), maxLife: new Float32Array(max), drag: new Float32Array(max), grav: new Float32Array(max), c0: new Float32Array(max * 3), c1: new Float32Array(max * 3), s0: new Float32Array(max), s1: new Float32Array(max), a0: new Float32Array(max) };
  for (let i = 0; i < max; i++) pos[i * 3 + 1] = -9999;
  return e;
}
const fxSpark = makeEmitter(1400, true), fxFire = makeEmitter(900, true), fxSmoke = makeEmitter(900, false);
// spawn n particles at p; dir (optional) biases the throw; o: { speed, life, size:[s0,s1], c0, c1, drag, grav, up, spread, alpha, jitter }
function burst(e, p, n, o, dir) {
  for (let k = 0; k < n; k++) {
    const i = e.next, s = o.speed * rand(0.3, 1); e.next = (e.next + 1) % e.max;
    let x = rand(-1, 1), y = rand(-1, 1), z = rand(-1, 1); const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    if (dir) { const sp = o.spread ?? 0.5; x = dir.x + x * sp; y = dir.y + y * sp; z = dir.z + z * sp; const m = Math.hypot(x, y, z) || 1; x /= m; y /= m; z /= m; }
    const j = i * 3, r = o.jitter ?? 0;
    e.pos[j] = p.x + rand(-r, r); e.pos[j + 1] = p.y + rand(-r, r); e.pos[j + 2] = p.z + rand(-r, r);
    e.vel[j] = x * s; e.vel[j + 1] = y * s + (o.up || 0); e.vel[j + 2] = z * s;
    e.life[i] = e.maxLife[i] = o.life * rand(0.55, 1.25); e.drag[i] = o.drag ?? 2; e.grav[i] = o.grav ?? 0;
    e.c0.set(o.c0, j); e.c1.set(o.c1 || o.c0, j); e.s0[i] = o.size[0] * rand(0.7, 1.3); e.s1[i] = o.size[1] * rand(0.7, 1.3); e.a0[i] = o.alpha ?? 1;
  }
}
function stepEmitter(e, dt) {
  for (let i = 0; i < e.max; i++) {
    const j = i * 3;
    if (e.life[i] <= 0) { if (e.alpha[i] > 0 || e.pos[j + 1] > -9000) { e.alpha[i] = 0; e.pos[j + 1] = -9999; } continue; }
    e.life[i] -= dt; const t = 1 - Math.max(0, e.life[i]) / e.maxLife[i], dg = 1 / (1 + e.drag[i] * dt);
    e.vel[j] *= dg; e.vel[j + 1] = e.vel[j + 1] * dg - e.grav[i] * dt; e.vel[j + 2] *= dg;
    e.pos[j] += e.vel[j] * dt; e.pos[j + 1] += e.vel[j + 1] * dt; e.pos[j + 2] += e.vel[j + 2] * dt;
    for (let c = 0; c < 3; c++) e.col[j + c] = e.c0[j + c] + (e.c1[j + c] - e.c0[j + c]) * t;
    e.size[i] = e.s0[i] + (e.s1[i] - e.s0[i]) * Math.sqrt(t); e.alpha[i] = e.a0[i] * (t < 0.08 ? t / 0.08 : 1 - (t - 0.08) / 0.92);
  }
  for (const k of ['position', 'color', 'alpha', 'size']) e.geo.attributes[k].needsUpdate = true;
}

/* ---- the other pieces of an explosion */
const scorchMat = new THREE.MeshBasicMaterial({ color: 0x0c0b0a, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), scorchGeo = new THREE.CircleGeometry(1, 24), scorches = [];
function scorch(p, n, size) {
  const m = scorches.length < 80 ? new THREE.Mesh(scorchGeo, scorchMat) : scorches.shift(); if (!m.parent) { m.userData.noAO = true; m.renderOrder = 2; cgroup.add(m); }
  m.position.copy(p).addScaledVector(n, 0.003); m.lookAt(_a.copy(m.position).add(n)); m.rotateZ(rand(0, 6.28)); m.scale.setScalar(size * rand(0.85, 1.2)); m.visible = true; scorches.push(m);
}
const waves = [], waveGeo = new THREE.SphereGeometry(1, 24, 14);
function shockwave(p, r) {
  const m = new THREE.Mesh(waveGeo, new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide }));
  m.position.copy(p); m.userData.noAO = true; m.renderOrder = 7; cgroup.add(m); waves.push({ m, t: 0, r });
}
const blasts = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffa050, 0, 6, 2); l.userData.noAO = true; scene.add(l); return { l, t: 0, peak: 0 }; }); let blastNext = 0;
function boomLight(p, peak, range) { const s = blasts[blastNext]; blastNext = (blastNext + 1) % blasts.length; s.l.position.copy(p); s.l.distance = range; s.t = 0; s.peak = peak; s.l.intensity = peak; }
const chunks = [], chunkGeo = new THREE.BoxGeometry(1, 1, 1), chunkMats = [flat(0x2a2a2c, 0.7, 0.3), flat(0x4a4038, 0.85, 0), flat(0xd8dde2, 0.4, 0.2), new THREE.MeshStandardMaterial({ color: 0xe03a2a, roughness: 0.4, emissive: 0x501008 })];
function spawnChunks(p, v, n, mats, big = 1) {
  for (let k = 0; k < n; k++) {
    const m = new THREE.Mesh(chunkGeo, pickOf(mats)); m.scale.set(rand(0.01, 0.04) * big, rand(0.006, 0.02) * big, rand(0.01, 0.04) * big); m.position.copy(p); m.castShadow = true; cgroup.add(m);
    chunks.push({ m, v: new V3(rand(-1, 1), rand(0.3, 1.6), rand(-1, 1)).multiplyScalar(rand(1.5, 4.5)).add(v), w: new V3(rand(-25, 25), rand(-25, 25), rand(-25, 25)), life: rand(5, 9), burn: Math.random() < 0.5 ? rand(0.6, 1.6) : 0 });
  }
  while (chunks.length > 160) cgroup.remove(chunks.shift().m);
}
const csnd = {
  fire() { thud(0.5, 0.12, 2400, 'bandpass'); blip(140, 0.12, 'square', 0.12, -90, 0, 0.6); blip(60, 0.22, 'sine', 0.35, -25, 0, 0.5); },
  boom(dist, power) {
    const k = clamp(3 / (0.8 + dist), 0.18, 1) * power;
    thud(0.8 * k, 1.1, 520); thud(0.45 * k, 0.35, 2600, 'bandpass'); blip(48, 0.9, 'sine', 0.55 * k, -20, 0, 0.9); blip(90, 0.4, 'sawtooth', 0.12 * k, -60, 0, 0.9);
    thud(0.18 * k, 1.6, 300, 'lowpass');
    for (let i = 0; i < 4; i++) blip(rand(1500, 3200), 0.05, 'triangle', 0.03 * k, -800, 0.05 + i * rand(0.04, 0.12), 0.8);
  },
  lock() { blip(1320, 0.06, 'square', 0.05, 0, 0, 0); blip(1760, 0.08, 'square', 0.05, 0, 0.07, 0); },
  wave() { [392, 523, 659].forEach((f, i) => blip(f, 0.25, 'sawtooth', 0.1, 0, i * 0.12, 0.6)); },
};
function explode(p, n, power = 1, surface = true) {
  feuHit(p);
  const s = power;
  burst(fxFire, p, Math.round(55 * s), { speed: 2.2 * s, life: 0.55, size: [0.07 * s, 0.26 * s], c0: [1.6, 1.15, 0.55], c1: [0.9, 0.18, 0.04], drag: 5, up: 0.5, jitter: 0.03 }, n);
  burst(fxFire, p, Math.round(14 * s), { speed: 0.4, life: 0.3, size: [0.18 * s, 0.38 * s], c0: [2.2, 1.9, 1.3], c1: [1.2, 0.5, 0.1], drag: 3 });
  burst(fxSpark, p, Math.round(70 * s), { speed: 7 * s, life: 0.7, size: [0.012, 0.006], c0: [1.8, 1.2, 0.5], c1: [0.8, 0.2, 0.02], drag: 1.2, grav: G * 0.6, spread: 0.9 }, n);
  burst(fxSmoke, p, Math.round(34 * s), { speed: 0.9 * s, life: 3.2, size: [0.12 * s, 0.6 * s], c0: [0.1, 0.09, 0.08], c1: [0.24, 0.23, 0.22], drag: 2.2, up: 0.35, alpha: 0.7, jitter: 0.05 }, n);
  shockwave(p, 0.9 * s); boomLight(p, 14 * s, 5 * s);
  if (n && surface) scorch(p, n, 0.09 * s);
  spawnChunks(p, _a.set(0, 0, 0), Math.round(5 * s), chunkMats.slice(0, 2));
  const dist = p.distanceTo(drone.pos);
  drone.shake = Math.max(drone.shake, clamp(1.4 * s / (0.6 + dist), 0.15, 1.2));
  cannon.flashA = Math.max(cannon.flashA, clamp(0.3 * s / (0.6 + dist), 0, 0.22));
  if (dist < 1.4 * s && dist > 0.05) drone.vel.addScaledVector(_b.copy(drone.pos).sub(p).normalize(), 2.2 * s / (0.4 + dist));
  for (const t of targets.list) if (t.alive && t.pos.distanceTo(p) < BLAST_R * s) killTarget(t, _b.copy(t.pos).sub(p).normalize().multiplyScalar(3), t.pos.distanceTo(p) < 0.2 ? 'direct' : 'splash');
  for (const c of chunks) { const d = c.m.position.distanceTo(p); if (d < 1.2 * s) { c.still = false; c.v.addScaledVector(_b.copy(c.m.position).sub(p).normalize(), 4 * s / (0.3 + d)); } }
  csnd.boom(dist, Math.min(1.3, s));
  const k = world.city && city.kiosque;                                 // shooting the Kiosque: a rain of chips, once in a while
  const kx = k ? k.x + city.off.x : 0, kz = k ? k.z + city.off.z : 0, ktop = k ? k.top + city.off.y : 0;
  if (k && k.fries.visible && Math.hypot(p.x - kx, p.z - kz) < k.R && p.y < ktop + 0.5 * k.R / 1.3) {
    k.fries.visible = false; k.regrow = 12;
    const fm = new THREE.MeshStandardMaterial({ color: 0xf2c04a, roughness: 0.6, emissive: 0x3a2200, emissiveIntensity: 0.2 });
    for (let i = 0; i < 46; i++) {
      const m = new THREE.Mesh(chunkGeo, fm); m.scale.set(0.08, 0.08, rand(0.7, 1.4)); m.position.set(kx + rand(-0.3, 0.3), ktop - 0.4, kz + rand(-0.3, 0.3)); m.castShadow = true; cgroup.add(m);
      chunks.push({ m, v: new V3(rand(-1, 1), rand(1.5, 3), rand(-1, 1)).multiplyScalar(rand(1.5, 3.2)), w: new V3(rand(-12, 12), rand(-12, 12), rand(-12, 12)), life: rand(8, 12), burn: 0 });
    }
    while (chunks.length > 200) cgroup.remove(chunks.shift().m);
    cannon.score += 1000; showBanner('FRITES !', '+1000 · le Kiosque est servi', 2); updateCombatHud(); [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.18, 'square', 0.08, 0, i * 0.08, 0.5));
  }
}

/* ---- aiming */
function cannonAim(out) {
  camera.getWorldDirection(out);
  const right = _d.set(0, 1, 0).cross(out).normalize().negate(); out.applyAxisAngle(right, cannon.tilt - 0.12).normalize();
  return out;
}
function muzzle(out) { return out.copy(drone.pos).add(_c.set(0, isCar() ? 0.04 : -0.02, 0)); }
function lineFreeCam(a, b) { const n = Math.max(4, Math.ceil(a.distanceTo(b) / 0.15)); for (let k = 1; k < n; k++) { const t = k / n; if (pointBlocked(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t)) return false; } return true; }
function findLock() {
  const dir = cannonAim(new V3()), from = drone.pos; let best = null, bestA = 0.26;            // 15 degree cone
  for (const t of targets.list) {
    if (!t.alive) continue; const v = _b.copy(t.pos).sub(from), d = v.length(); if (d > 22 || d < 0.2) continue;
    const ang = Math.acos(clamp(v.dot(dir) / d, -1, 1)); if (ang < bestA && lineFreeCam(from, t.pos)) { bestA = ang; best = t; }
  }
  if (best && best !== cannon.lock) csnd.lock();
  cannon.lock = best;
}
function fire() {
  const p = muzzle(new V3()), dir = cannonAim(new V3()), t = cannon.lock;
  if (t) {                                                       // lead the target and allow for the drop
    let tt = p.distanceTo(t.pos) / SHELL_SPEED; for (let k = 0; k < 3; k++) { _b.copy(t.pos).addScaledVector(t.vel, tt); tt = p.distanceTo(_b) / SHELL_SPEED; }
    _b.y += 0.5 * G * tt * tt; dir.copy(_b).sub(p).normalize();
  }
  const m = new THREE.Mesh(new THREE.SphereGeometry(SHELL_R, 10, 8), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xff8a30, emissiveIntensity: 3 }));
  m.position.copy(p); m.userData.noAO = true; cgroup.add(m);
  cannon.shells.push({ m, p, prev: p.clone(), v: dir.clone().multiplyScalar(SHELL_SPEED).add(_c.copy(drone.vel).multiplyScalar(0.5)), life: 3, target: t });
  drone.vel.addScaledVector(dir, isCar() ? -0.15 : -0.45); drone.shake = Math.max(drone.shake, 0.35);
  const mp = _c.copy(p).addScaledVector(dir, 0.05);
  burst(fxFire, mp, 16, { speed: 3, life: 0.09, size: [0.05, 0.12], c0: [2, 1.5, 0.7], c1: [1, 0.4, 0.05], drag: 10, spread: 0.25 }, dir);
  burst(fxSmoke, mp, 6, { speed: 0.6, life: 0.9, size: [0.03, 0.12], c0: [0.3, 0.29, 0.27], drag: 3, alpha: 0.5, spread: 0.6 }, dir);
  boomLight(mp, 3, 2.5); cannon.shots++; csnd.fire();
}
function fireWanted() {
  let want = keys.has('KeyF') || cannon.mouseDown || touchBtn.fire, tilt = (keys.has('KeyT') ? 1 : 0) - (keys.has('KeyG') ? 1 : 0);
  try {
    for (const gp of navigator.getGamepads ? navigator.getGamepads() : []) {
      if (!gp || !gp.connected) continue; const b = gp.buttons;
      const trig = b[isCar() ? 5 : 7]; if (trig && (trig.pressed || trig.value > 0.3)) want = true;
      if (b[12]?.pressed) tilt += 1; if (b[13]?.pressed) tilt -= 1; break;
    }
  } catch { /* blocked */ }
  return { want, tilt };
}
canvas.addEventListener('mousedown', (e) => { if (e.button === 0 && (settings.combat || livOn()) && game.state === 'play') cannon.mouseDown = true; });
window.addEventListener('mouseup', (e) => { if (e.button === 0) cannon.mouseDown = false; });

/* ---- target drones, in waves */
const targets = { list: [], group: new THREE.Group() }; scene.add(targets.group);
function buildTarget() {
  const g = new THREE.Group(), body = flat(0xd8dde2, 0.35, 0.2), red = new THREE.MeshStandardMaterial({ color: 0xe03a2a, roughness: 0.4, emissive: 0x500a04 }), dark = flat(0x16181c, 0.5, 0.3);
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  add(new THREE.SphereGeometry(0.045, 20, 14), body, 0, 0, 0).scale.set(1, 0.62, 1);
  add(new THREE.TorusGeometry(0.046, 0.007, 8, 28), red, 0, 0, 0).rotation.x = Math.PI / 2;
  const rotors = [];
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    add(new THREE.BoxGeometry(0.075, 0.006, 0.01), dark, x * 0.034, 0.004, z * 0.034).rotation.y = Math.atan2(-z, x);
    add(new THREE.TorusGeometry(0.03, 0.004, 6, 22), red, x * 0.062, 0.01, z * 0.062).rotation.x = Math.PI / 2;
    const disc = add(new THREE.CircleGeometry(0.028, 18), new THREE.MeshBasicMaterial({ color: 0x9aa0a8, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }), x * 0.062, 0.012, z * 0.062);
    disc.rotation.x = -Math.PI / 2; disc.castShadow = false; disc.userData.noAO = true; rotors.push(disc);
  }
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff2a10, emissiveIntensity: 2.2, roughness: 0.2 });
  add(new THREE.SphereGeometry(0.011, 12, 8), eyeMat, 0, -0.004, -0.044);
  return { g, rotors, eyeMat };
}
function freeAir(x, y, z, r) {
  if (pointBlocked(x, y, z)) return false;
  for (const [dx, dy, dz] of [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]]) if (pointBlocked(x + dx, y + dy, z + dz)) return false;
  const b = world.bounds; return x > b.min.x + r && x < b.max.x - r && z > b.min.z + r && z < b.max.z - r && y < b.max.y - r && y > (world.groundAt ? world.groundAt(x, z) : 0) + 0.45;
}
function randomSpot(near, minD, maxD) {
  const b = world.bounds, gy = (x, z) => (world.groundAt ? world.groundAt(x, z) : 0);
  for (let t = 0; t < 120; t++) {
    let x, z;
    if (near) { const a = rand(0, 6.28), d = rand(minD, maxD); x = near.x + Math.cos(a) * d; z = near.z + Math.sin(a) * d; } else { x = rand(b.min.x, b.max.x); z = rand(b.min.z, b.max.z); }
    const g = gy(x, z), y = g + rand(0.6, Math.min(world.city ? 4 : 2.0, b.max.y - g - 0.4));
    if (freeAir(x, y, z, 0.22) && (!near || lineFreeCam(near, new V3(x, y, z)))) return new V3(x, y, z);
  }
  return null;
}
function clearCombat() {
  for (const t of targets.list) targets.group.remove(t.g); targets.list.length = 0;
  for (const s of cannon.shells) cgroup.remove(s.m); cannon.shells.length = 0;
  for (const c of chunks) cgroup.remove(c.m); chunks.length = 0;
  for (const w of waves) cgroup.remove(w.m); waves.length = 0;
  for (const s of scorches) s.visible = false;
  for (const e of [fxSpark, fxFire, fxSmoke]) e.life.fill(0);
  Object.assign(cannon, { shots: 0, killed: 0, score: 0, combo: 0, comboT: 0, wave: 0, waveT: 0, lock: null, timeScale: 1, slowT: 0 });
}
function spawnWave() {
  cannon.wave++; const n = Math.min(12, (world.city ? 4 : 2) + cannon.wave * 2), around = drone.pos.clone();
  for (let tries = 0, made = 0; tries < 80 && made < n; tries++) {
    const p = (cannon.wave > 1 ? randomSpot(around, 2, world.city ? 14 : 6) : null) || randomSpot(null); if (!p || p.distanceTo(drone.pos) < 1.5) continue;
    const t = buildTarget(); t.g.position.copy(p); targets.group.add(t.g); made++;
    targets.list.push(Object.assign(t, { pos: p, vel: new V3(), goal: p.clone(), retarget: 0, dodge: 0, dodgeDir: 1, alive: true, bob: rand(0, 6.28), yaw: rand(0, 6.28), speed: 1 + 0.18 * cannon.wave, spawnT: 0.6 }));
    burst(fxSpark, p, 20, { speed: 1.5, life: 0.5, size: [0.015, 0.004], c0: [0.6, 1.2, 2], c1: [0.1, 0.3, 0.8], drag: 3 });
  }
  if (cannon.wave > 1) { showBanner(`Vague ${cannon.wave}`, `${targets.list.filter((t) => t.alive).length} drones en approche`, 1.8); csnd.wave(); }
  updateCombatHud();
}
function resetTargets() { clearCombat(); if (settings.combat) spawnWave(); updateCombatHud(); }
function killTarget(t, push, how) {
  if (!t.alive) return;
  t.alive = false; t.fall = true; t.spinX = rand(-10, 10); t.spinZ = rand(-10, 10); t.vel.add(push); t.vel.y += 1.2; t.eyeMat.emissiveIntensity = 0; t.rotors.forEach((r) => { r.visible = false; });
  spawnChunks(t.pos, t.vel, 8, chunkMats.slice(2), 1);
  burst(fxFire, t.pos, 30, { speed: 1.8, life: 0.45, size: [0.06, 0.18], c0: [1.6, 1.0, 0.4], c1: [0.8, 0.15, 0.03], drag: 5 });
  boomLight(t.pos, 10, 4);
  cannon.killed++; cannon.combo = cannon.comboT > 0 ? cannon.combo + 1 : 1; cannon.comboT = 3;
  const pts = 100 * cannon.combo * (how === 'direct' ? 2 : 1); cannon.score += pts;
  cannon.slowT = 0.35; hitMarker(how === 'direct' ? 'coup direct' : '', pts);
  const left = targets.list.filter((x) => x.alive).length;
  if (cannon.combo >= 2) showBanner(['', '', 'Double !', 'Triple !', 'Quadruple !'][cannon.combo] || 'Carnage !', `combo ×${cannon.combo} · +${pts}`, 1.2);
  if (!left) { cannon.waveT = 2.6; setTimeout(() => { if (settings.combat && game.state === 'play') showBanner(`Vague ${cannon.wave} nettoyée`, `${cannon.score.toLocaleString('fr-FR')} points`, 1.6); }, 300); }
  updateCombatHud();
}
function updateTargets(h) {
  const P = drone.pos, fwd = cannonAim(new V3());
  for (const t of targets.list) {
    if (!t.alive) {                                                     // falling in flames, then a second blast on the ground
      if (!t.fall) continue;
      t.vel.y -= G * h; t.vel.multiplyScalar(1 - 0.5 * h); t.pos.addScaledVector(t.vel, h);
      let landed = null; collideSphere(t.pos, 0.05, (n) => { landed = landed || n.clone(); });
      t.g.rotation.x += t.spinX * h; t.g.rotation.z += t.spinZ * h; t.g.position.copy(t.pos);
      if (Math.random() < 0.9) burst(fxFire, t.pos, 1, { speed: 0.2, life: 0.35, size: [0.05, 0.1], c0: [1.5, 0.8, 0.3], c1: [0.6, 0.1, 0.02], drag: 2 });
      if (Math.random() < 0.6) burst(fxSmoke, t.pos, 1, { speed: 0.15, life: 2.2, size: [0.05, 0.3], c0: [0.12, 0.11, 0.1], c1: [0.35, 0.34, 0.33], drag: 1.5, up: 0.3, alpha: 0.7 });
      if (landed || t.pos.y < world.bounds.min.y) { t.fall = false; explode(t.pos.clone(), landed || new V3(0, 1, 0), 1.25); t.g.visible = false; }
      continue;
    }
    const toMe = _a.copy(P).sub(t.pos), dist = toMe.length();
    t.spawnT = Math.max(0, t.spawnT - h); t.g.scale.setScalar(1 - t.spawnT / 0.6 * 0.9);
    t.retarget -= h;
    if (t.retarget <= 0 || t.pos.distanceTo(t.goal) < 0.25) {
      const g = randomSpot(dist < 9 ? P : t.pos, dist < 9 ? 1.5 : 0.8, dist < 9 ? 3.5 : 3) || randomSpot(t.pos, 0.5, 1.5);
      if (g) t.goal.copy(g); t.retarget = rand(1.6, 3.5);
    }
    const aimed = dist < 12 && -toMe.dot(fwd) / Math.max(dist, 0.01) > 0.97;
    if (aimed && t.dodge <= -0.4 && Math.random() < 1.4 * h) { t.dodge = rand(0.45, 0.8); t.dodgeDir = Math.random() < 0.5 ? -1 : 1; }
    t.dodge -= h;
    const want = _b.copy(t.goal).sub(t.pos); const wl = want.length(); want.multiplyScalar(wl > 0.01 ? Math.min(1.2 * t.speed, wl * 1.6) / wl : 0);
    want.x += Math.sin(t.bob * 1.3) * 0.25; want.z += Math.cos(t.bob * 1.1) * 0.25;
    if (t.dodge > 0) { _c.set(-toMe.z, 0, toMe.x).normalize().multiplyScalar(1.8 * t.dodgeDir); want.add(_c); want.y += 0.3 * t.dodgeDir; }
    if (dist < 1.1) want.addScaledVector(toMe, -1.5 / Math.max(dist, 0.2));
    t.vel.lerp(want, clamp(3.5 * h, 0, 1)); t.bob += h * 2.2;
    const next = _c.copy(t.pos).addScaledVector(t.vel, 0.25);
    if (!freeAir(next.x, next.y, next.z, 0.14)) { t.vel.multiplyScalar(-0.3); t.retarget = 0; }
    t.pos.addScaledVector(t.vel, h); collideSphere(t.pos, TGT_R, () => { t.retarget = 0; });
    t.g.position.set(t.pos.x, t.pos.y + Math.sin(t.bob) * 0.02, t.pos.z);
    const look = Math.atan2(-toMe.x, -toMe.z); t.yaw += Math.atan2(Math.sin(look - t.yaw), Math.cos(look - t.yaw)) * clamp(3 * h, 0, 1);
    t.g.rotation.set(0, t.yaw, 0); t.g.rotateX(clamp(-t.vel.length() * 0.2, -0.4, 0));
    for (const r of t.rotors) r.rotation.z += h * 60;
    t.eyeMat.emissiveIntensity = 2.2 + 0.8 * Math.sin(t.bob * 4) + (cannon.lock === t ? 3 : 0);
  }
}

/* ---- HUD: crosshair where shells will go, lock box, hit marker, screen flash */
const hud = { cross: $('reticle'), lock: $('lockbox'), mark: $('hitmark'), flash: $('screenflash'), info: $('osd-targets'), markT: 0 };
function hitMarker(text, pts) { hud.markT = 0.6; hud.mark.textContent = `+${pts}${text ? ' · ' + text : ''}`; }
function updateCombatHud() {
  hud.info.hidden = !settings.combat || !cannon.wave;
  hud.info.textContent = `Vague ${cannon.wave} · ${cannon.score.toLocaleString('fr-FR')} pts${cannon.combo > 1 && cannon.comboT > 0 ? ' · ×' + cannon.combo : ''}`;
}
const _sp = { x: 0, y: 0 };
function project(p, out) { _a.copy(p).project(camera); out.x = (_a.x * 0.5 + 0.5) * window.innerWidth; out.y = (-_a.y * 0.5 + 0.5) * window.innerHeight; return _a.z < 1; }
function drawCombatHud(dt) {
  const on = settings.combat && game.state === 'play';
  hud.cross.hidden = !on;
  if (on) { const p = muzzle(new V3()).addScaledVector(cannonAim(new V3()), 6); if (project(p, _sp)) hud.cross.style.transform = `translate(${_sp.x}px,${_sp.y}px)`; hud.cross.classList.toggle('locked', !!cannon.lock); }
  const t = cannon.lock;
  if (on && t && t.alive && project(t.pos, _sp)) { hud.lock.hidden = false; const s = clamp(60 / Math.max(0.3, camera.position.distanceTo(t.pos)), 26, 90); hud.lock.style.transform = `translate(${_sp.x}px,${_sp.y}px)`; hud.lock.style.width = hud.lock.style.height = `${s}px`; }
  else hud.lock.hidden = true;
  hud.markT -= dt; hud.mark.style.opacity = String(clamp(hud.markT * 3, 0, 1));
  if (hud.markT > 0) hud.mark.style.transform = `translate(${window.innerWidth / 2}px,${window.innerHeight / 2 - 60 - (0.6 - hud.markT) * 60}px)`;
  cannon.flashA = Math.max(0, cannon.flashA - dt * 2.2); hud.flash.style.opacity = String(cannon.flashA);
}

/* ---- per tick */
function updateCannon(h) {
  if (!settings.combat) return;
  if (game.state === 'play') {
    cannon.cd -= h; const inp = fireWanted();
    cannon.tilt = clamp(cannon.tilt + inp.tilt * 0.9 * h, -0.35, 0.7);
    findLock();
    if (inp.want && cannon.cd <= 0 && drone.state === 'fly' && !liv.fireHeld && !(livOn() && (liv.state === 'drop' || liv.shot))) { fire(); cannon.cd = FIRE_CD; }      // with a bag on board the trigger throws the bag (Livraison)
    cannon.comboT -= h; if (cannon.comboT <= 0 && cannon.combo) { cannon.combo = 0; updateCombatHud(); }
    if (cannon.waveT > 0) { cannon.waveT -= h; if (cannon.waveT <= 0) spawnWave(); }
  } else cannon.mouseDown = false;
  for (let i = cannon.shells.length - 1; i >= 0; i--) {
    const s = cannon.shells[i]; s.life -= h;
    if (s.target && s.target.alive) {                                   // homing: turn up to 4 rad/s toward the target
      const want = _a.copy(s.target.pos).sub(s.p).normalize(), cur = _b.copy(s.v).normalize(), ang = Math.acos(clamp(cur.dot(want), -1, 1)), turn = Math.min(1, (4 * h) / Math.max(ang, 1e-4));
      if (ang < 1.2) s.v.copy(cur.lerp(want, turn).normalize().multiplyScalar(s.v.length()));
    }
    s.v.y -= G * h; s.prev.copy(s.p); s.p.addScaledVector(s.v, h); s.m.position.copy(s.p);
    burst(fxSpark, s.p, 2, { speed: 0.15, life: 0.18, size: [0.02, 0.004], c0: [1.8, 1.1, 0.4], c1: [0.6, 0.1, 0], drag: 4 });
    let hitN = null, at = null;
    for (const t of targets.list) {
      if (!t.alive) continue; const seg = _a.copy(s.p).sub(s.prev), l2 = seg.lengthSq(), u = l2 > 1e-9 ? clamp(_b.copy(t.pos).sub(s.prev).dot(seg) / l2, 0, 1) : 0;
      if (_c.copy(s.prev).addScaledVector(seg, u).distanceTo(t.pos) < TGT_R + 0.05) { at = _c.clone(); break; }
    }
    if (!at) { const q = s.p.clone(); collideSphere(q, SHELL_R, (n) => { hitN = hitN || n.clone(); }); if (hitN) at = q; }
    if (!at && feuBlocks(s.p)) at = s.p.clone();                        // the bonfire of La Plaine stops a shell: that is how its fireworks are lit
    if (!at && s.life <= 0) at = s.p.clone();
    if (at) { cgroup.remove(s.m); cannon.shells.splice(i, 1); explode(at, hitN, 1, !!hitN); }
  }
  for (const c of chunks) {
    c.life -= h; if (c.life <= 0) { c.m.visible = false; continue; } if (c.still) continue;
    c.v.y -= G * h; c.v.multiplyScalar(1 - 0.4 * h); c.m.position.addScaledVector(c.v, h);
    collideSphere(c.m.position, 0.012, (n) => { const vn = c.v.dot(n); if (vn < 0) { c.v.addScaledVector(n, -1.4 * vn).multiplyScalar(0.55); c.w.multiplyScalar(0.6); if (c.v.length() < 0.1 && n.y > 0.6) c.still = true; } });
    c.m.rotation.x += c.w.x * h; c.m.rotation.y += c.w.y * h; c.m.rotation.z += c.w.z * h;
    if (c.burn > 0) { c.burn -= h; if (Math.random() < 0.5) burst(fxFire, c.m.position, 1, { speed: 0.1, life: 0.25, size: [0.025, 0.05], c0: [1.4, 0.7, 0.2], c1: [0.5, 0.1, 0], drag: 2, up: 0.2 }); }
  }
  updateTargets(h);
  if (game.state === 'play') updateCombatHud();
}
/* ---- per frame (real time): particles, lights, shockwaves, slow motion, HUD */
function updateCannonFx(dt) {
  const sim = dt * cannon.timeScale;
  for (const e of [fxSpark, fxFire, fxSmoke]) { e.mat.uniforms.uScale.value = window.innerHeight * renderer.getPixelRatio() / (2 * Math.tan(camera.fov * DEG / 2)); stepEmitter(e, sim); }
  for (const s of blasts) { s.t += sim; s.l.intensity = s.peak * Math.exp(-s.t * 9); }
  for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i]; w.t += sim; const k = w.t / 0.35; w.m.scale.setScalar(w.r * (0.15 + 0.85 * Math.sqrt(Math.min(1, k)))); w.m.material.opacity = 0.3 * Math.max(0, 1 - k); if (k >= 1) { cgroup.remove(w.m); w.m.material.dispose(); waves.splice(i, 1); } }
  cannon.slowT -= dt; cannon.timeScale = cannon.slowT > 0 ? 0.3 : Math.min(1, cannon.timeScale + dt * 3);
  drawCombatHud(dt);
}
