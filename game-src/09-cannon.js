/* ------------------------------------------------------------------ combat mode (optional): explosive cannon, Marseille comic antagonists & mega cartoon blasts
   STRICTLY active ONLY when settings.combat is true. Zero targets, zero updates, zero HUD when disabled.
   Aim follows the camera; D-pad up/down (T / G) tilts the cannon. A target near the crosshair is locked:
   shells lead and home onto it. Every kill triggers a comically huge multi-stage blast: flash core, double
   Mach shockwave rings, towering mushroom fireball & smoke plume, themed Marseille confetti/debris fountain,
   cartoon slide-whistle + sub-bass boom synth, brief slow-mo hitstop, FOV punch, and local punchlines. */
const cannon = { shells: [], cd: 0, mouseDown: false, shots: 0, killed: 0, score: 0, combo: 0, comboT: 0, wave: 0, waveT: 0, tilt: 0.12, lock: null, timeScale: 1, slowT: 0, flashA: 0 };
const SHELL_SPEED = 26, FIRE_CD = 0.19, SHELL_R = 0.016, BLAST_R = 0.78, TGT_R = 0.12;
GAME_KEYS.add('KeyF'); GAME_KEYS.add('KeyT'); GAME_KEYS.add('KeyG');
const cgroup = new THREE.Group(); scene.add(cgroup);
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _cAim = new V3(), _cMuz = new V3(), _cFwd = new V3(), _cUp = new V3(0, 1, 0), _cTmp = new V3();

const cityK = () => (world.city ? 2.7 : 1);
const lockRange = () => (world.city ? 75 : 22);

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
  const e = { max, pos, col, alpha, size, geo, mat, pts, next: 0, vel: new Float32Array(max * 3), life: new Float32Array(max), maxLife: new Float32Array(max), drag: new Float32Array(max), grav: new Float32Array(max), c0: new Float32Array(max * 3), c1: new Float32Array(max * 3), s0: new Float32Array(max), s1: new Float32Array(max), a0: new Float32Array(max), active: false };
  for (let i = 0; i < max; i++) pos[i * 3 + 1] = -9999;
  return e;
}
const fxSpark = makeEmitter(1800, true), fxFire = makeEmitter(1100, true), fxSmoke = makeEmitter(1000, false);

function burst(e, p, n, o, dir) {
  e.active = true;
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
  if (!e.active) return;
  let alive = 0;
  for (let i = 0; i < e.max; i++) {
    const j = i * 3;
    if (e.life[i] <= 0) { if (e.alpha[i] > 0 || e.pos[j + 1] > -9000) { e.alpha[i] = 0; e.pos[j + 1] = -9999; } continue; }
    alive++;
    e.life[i] -= dt; const t = 1 - Math.max(0, e.life[i]) / e.maxLife[i], dg = 1 / (1 + e.drag[i] * dt);
    e.vel[j] *= dg; e.vel[j + 1] = e.vel[j + 1] * dg - e.grav[i] * dt; e.vel[j + 2] *= dg;
    e.pos[j] += e.vel[j] * dt; e.pos[j + 1] += e.vel[j + 1] * dt; e.pos[j + 2] += e.vel[j + 2] * dt;
    for (let c = 0; c < 3; c++) e.col[j + c] = e.c0[j + c] + (e.c1[j + c] - e.c0[j + c]) * t;
    e.size[i] = e.s0[i] + (e.s1[i] - e.s0[i]) * Math.sqrt(t); e.alpha[i] = e.a0[i] * (t < 0.08 ? t / 0.08 : 1 - (t - 0.08) / 0.92);
  }
  e.active = alive > 0;
  for (const k of ['position', 'color', 'alpha', 'size']) e.geo.attributes[k].needsUpdate = true;
}

/* ---- shared geometries & materials (zero per-shot/per-explosion GC) */
const shellGeo = new THREE.SphereGeometry(SHELL_R, 10, 8);
const shellMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xff8a30, emissiveIntensity: 3.4 });
const scorchMat = new THREE.MeshBasicMaterial({ color: 0x0c0b0a, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), scorchGeo = new THREE.CircleGeometry(1, 24), scorches = [];
function scorch(p, n, size) {
  const m = scorches.length < 70 ? new THREE.Mesh(scorchGeo, scorchMat) : scorches.shift(); if (!m.parent) { m.userData.noAO = true; m.renderOrder = 2; cgroup.add(m); }
  m.position.copy(p).addScaledVector(n, 0.003); m.lookAt(_a.copy(m.position).add(n)); m.rotateZ(rand(0, 6.28)); m.scale.setScalar(size * rand(0.85, 1.2)); m.visible = true; scorches.push(m);
}
const waves = [], waveGeo = new THREE.SphereGeometry(1, 20, 12), ringGeo = new THREE.TorusGeometry(1, 0.07, 8, 36);
function shockwave(p, r, col = 0xffd9a0, ring = false, dur = 0.42, tiltX = Math.PI / 2, tiltZ = 0) {
  const m = new THREE.Mesh(ring ? ringGeo : waveGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: ring ? 0.85 : 0.34, depthWrite: false, blending: THREE.AdditiveBlending, side: ring ? THREE.DoubleSide : THREE.BackSide }));
  m.position.copy(p); if (ring) { m.rotation.x = tiltX; m.rotation.z = tiltZ; }
  m.userData.noAO = true; m.renderOrder = 7; cgroup.add(m); waves.push({ m, t: 0, r, dur, op: ring ? 0.85 : 0.34, ring });
}
const blasts = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffa850, 0, 12, 2); l.userData.noAO = true; scene.add(l); return { l, t: 0, peak: 0 }; }); let blastNext = 0;
function boomLight(p, peak, range) { const s = blasts[blastNext]; blastNext = (blastNext + 1) % blasts.length; s.l.position.copy(p); s.l.distance = range; s.t = 0; s.peak = peak; s.l.intensity = peak; }

/* ---- debris & themed Marseille comic confetti (castShadow = false for silky zero-stutter performance!) */
const chunks = [], chunkGeo = new THREE.BoxGeometry(1, 1, 1), confettiGeo = new THREE.PlaneGeometry(1, 0.6);
const chunkMats = [
  flat(0x2a2a2c, 0.7, 0.3),
  flat(0x4a4038, 0.85, 0),
  flat(0xf4f7fa, 0.35, 0.1),
  new THREE.MeshStandardMaterial({ color: 0xff6b2a, roughness: 0.35, emissive: 0x601808 }),
];
const CONFETTI_MATS = {
  gabian: [flat(0xffffff, 0.5, 0), flat(0xdbe3ec, 0.5, 0), flat(0xf6c952, 0.6, 0), flat(0x20242b, 0.3, 0.4)],
  sardine: [flat(0x9be7ff, 0.2, 0.7), flat(0xe8f4ff, 0.15, 0.85), flat(0x2fa8e0, 0.3, 0.5), flat(0xffd23a, 0.3, 0.5)],
  tmax: [flat(0x1b1d22, 0.4, 0.5), flat(0xff7a1a, 0.3, 0.3), flat(0xffd23a, 0.25, 0.7), flat(0xd8dde2, 0.2, 0.85)],
  psg: [flat(0x35d4ff, 0.3, 0.1), flat(0xffffff, 0.3, 0.1), flat(0x35d4ff, 0.25, 0.2), flat(0xffd23a, 0.3, 0.4)],
  radar: [flat(0xf8f6ef, 0.7, 0), flat(0xfffdf5, 0.7, 0), flat(0xff3b30, 0.3, 0.2), flat(0x35b8ff, 0.3, 0.2)],
};
for (const list of Object.values(CONFETTI_MATS)) for (const m of list) m.side = THREE.DoubleSide;

function spawnChunks(p, v, n, mats, big = 1, flatConfetti = false) {
  const sc = cityK() * big;
  for (let k = 0; k < n; k++) {
    const m = new THREE.Mesh(flatConfetti ? confettiGeo : chunkGeo, pickOf(mats));
    if (flatConfetti) m.scale.set(rand(0.05, 0.11) * sc, rand(0.035, 0.085) * sc, 1);
    else m.scale.set(rand(0.015, 0.048) * sc, rand(0.008, 0.028) * sc, rand(0.015, 0.048) * sc);
    m.position.copy(p); m.castShadow = false; m.userData.noAO = true; cgroup.add(m);
    const spd = rand(flatConfetti ? 2.4 : 1.6, flatConfetti ? 7.2 : 5.2) * (world.city ? 1.55 : 1);
    chunks.push({
      m,
      v: new V3(rand(-1, 1), rand(0.4, 2.0), rand(-1, 1)).multiplyScalar(spd).add(v),
      w: new V3(rand(-24, 24), rand(-24, 24), rand(-24, 24)),
      life: rand(3.5, 6.5),
      burn: !flatConfetti && Math.random() < 0.45 ? rand(0.5, 1.3) : 0,
      flutter: flatConfetti,
    });
  }
  while (chunks.length > 180) cgroup.remove(chunks.shift().m);
}

/* ---- comical + punchy Web Audio synth */
const csnd = {
  fire() { thud(0.45, 0.11, 2400, 'bandpass'); blip(150, 0.11, 'square', 0.11, -95, 0, 0.6); blip(64, 0.2, 'sine', 0.32, -26, 0, 0.5); },
  boom(dist, power) {
    const k = clamp(5 / (0.8 + dist * (world.city ? 0.3 : 1)), 0.22, 1.15) * power;
    thud(0.95 * k, 1.25, 480); thud(0.55 * k, 0.4, 2400, 'bandpass');
    blip(44, 1.05, 'sine', 0.62 * k, -22, 0, 0.92); blip(95, 0.45, 'sawtooth', 0.15 * k, -65, 0, 0.9);
    thud(0.24 * k, 1.8, 260, 'lowpass');
    for (let i = 0; i < 6; i++) blip(rand(1200, 3400), 0.055, 'triangle', 0.036 * k, -700, 0.04 + i * rand(0.035, 0.1), 0.85);
  },
  comicKill(combo) {
    // Cartoon falling slide-whistle + big comical pop + Marseille brass victory chord!
    blip(940, 0.22, 'sine', 0.11, -720, 0, 0.4);
    blip(190, 0.14, 'triangle', 0.24, 320, 0.16, 0.5);
    const root = 392 * Math.pow(1.06, Math.min(combo, 6));
    [root, root * 1.25, root * 1.5, root * 2].forEach((f, i) => blip(f, 0.22, 'triangle', 0.085, 0, 0.2 + i * 0.055, 0.6));
  },
  lock() { blip(1320, 0.05, 'square', 0.045, 0, 0, 0); blip(1760, 0.07, 'square', 0.045, 0, 0.055, 0); },
  wave() { [392, 523, 659, 784].forEach((f, i) => blip(f, 0.22, 'sawtooth', 0.085, 0, i * 0.09, 0.6)); },
};

/* ---- comically impressive explosion! */
function explode(p, n, power = 1, surface = true, theme = null) {
  feuHit(p);
  const ck = cityK(), s = power * (world.city ? 1.85 : 1.15);
  // 1. Blinding white-gold comic flash core
  burst(fxFire, p, Math.round(24 * power), { speed: 0.65 * s, life: 0.34, size: [0.22 * s, 0.58 * s], c0: [2.6, 2.25, 1.5], c1: [1.4, 0.55, 0.08], drag: 2.8 });
  // 2. Massive fireball bloom + rising mushroom stem
  burst(fxFire, p, Math.round(70 * power), { speed: 2.9 * s, life: 0.68, size: [0.11 * s, 0.42 * s], c0: [1.9, 1.25, 0.45], c1: [0.95, 0.16, 0.03], drag: 4.2, up: 1.4 * s, jitter: 0.06 * ck }, n);
  // 3. Towering cartoon mushroom smoke cap
  burst(fxSmoke, p, Math.round(46 * power), { speed: 1.4 * s, life: 3.6, size: [0.18 * s, 0.95 * s], c0: [0.14, 0.12, 0.11], c1: [0.34, 0.32, 0.30], drag: 1.8, up: 1.15 * s, alpha: 0.76, jitter: 0.08 * ck }, n);
  // 4. Fireworks spark shower
  burst(fxSpark, p, Math.round(95 * power), { speed: 8.5 * s, life: 0.95, size: [0.022 * ck, 0.008 * ck], c0: [2.1, 1.45, 0.55], c1: [1.0, 0.25, 0.04], drag: 1.1, grav: G * 0.55, spread: 1.1 }, n);
  // Extra celebratory colored spark burst when a comic antagonist pops!
  if (theme) {
    const colA = theme === 'psg' ? [0.25, 1.55, 2.4] : theme === 'sardine' ? [0.4, 1.9, 2.2] : theme === 'radar' ? [2.2, 0.3, 0.35] : [2.2, 1.8, 0.4];
    const colB = theme === 'psg' ? [2.0, 2.0, 2.1] : theme === 'radar' ? [0.3, 1.2, 2.4] : [1.8, 0.65, 0.15];
    burst(fxSpark, p, Math.round(70 * power), { speed: 10 * s, life: 1.25, size: [0.03 * ck, 0.01 * ck], c0: colA, c1: colB, drag: 0.85, grav: G * 0.42, up: 2.2 * s });
  }
  // 5. Double Mach shockwaves (expanding luminous sphere + twin tilted rings)
  shockwave(p, 1.45 * s, 0xffe4a8, false, 0.38);
  shockwave(p, 2.25 * s, 0xff9438, true, 0.48, Math.PI / 2, rand(0, 6.28));
  if (power >= 1.15) shockwave(p, 2.85 * s, theme === 'psg' ? 0x35d4ff : 0xfff0b8, true, 0.58, Math.PI / 2 + rand(-0.45, 0.45), rand(0, 6.28));
  boomLight(p, 20 * power, 9 * s);
  if (n && surface) scorch(p, n, 0.12 * s);
  spawnChunks(p, _a.set(0, 0, 0), Math.round(7 * power), chunkMats.slice(0, 2), 1.15, false);
  if (theme && CONFETTI_MATS[theme]) spawnChunks(p, _a.set(0, 0.8, 0), Math.round(22 * power), CONFETTI_MATS[theme], 1.25, true);

  const dist = p.distanceTo(drone.pos);
  const kDist = world.city ? dist * 0.4 : dist;
  drone.shake = Math.max(drone.shake, clamp(1.7 * power / (0.6 + kDist), 0.18, 1.45));
  cannon.flashA = Math.max(cannon.flashA, clamp(0.36 * power / (0.6 + kDist), 0, 0.28));
  if (dist < 1.8 * s && dist > 0.05) drone.vel.addScaledVector(_b.copy(drone.pos).sub(p).normalize(), 2.2 * power / (0.4 + kDist));
  const blastRad = BLAST_R * (world.city ? 2.6 : 1) * power;
  for (const t of targets.list) if (t.alive && t.pos.distanceTo(p) < blastRad) killTarget(t, _b.copy(t.pos).sub(p).normalize().multiplyScalar(3.5 * ck), t.pos.distanceTo(p) < TGT_R * ck * 1.9 ? 'direct' : 'splash');
  for (const c of chunks) { const d = c.m.position.distanceTo(p); if (d < 1.8 * s) { c.still = false; c.v.addScaledVector(_b.copy(c.m.position).sub(p).normalize(), 4.5 * power / (0.3 + d)); } }
  csnd.boom(dist, Math.min(1.4, power));
  const k = world.city && city.kiosque;                                 // shooting the Kiosque: a rain of chips, once in a while
  const kx = k ? k.x + city.off.x : 0, kz = k ? k.z + city.off.z : 0, ktop = k ? k.top + city.off.y : 0;
  if (k && k.fries.visible && Math.hypot(p.x - kx, p.z - kz) < k.R && p.y < ktop + 0.5 * k.R / 1.3) {
    k.fries.visible = false; k.regrow = 12;
    const fm = new THREE.MeshStandardMaterial({ color: 0xf2c04a, roughness: 0.6, emissive: 0x3a2200, emissiveIntensity: 0.2 });
    for (let i = 0; i < 46; i++) {
      const m = new THREE.Mesh(chunkGeo, fm); m.scale.set(0.08, 0.08, rand(0.7, 1.4)); m.position.set(kx + rand(-0.3, 0.3), ktop - 0.4, kz + rand(-0.3, 0.3)); m.castShadow = false; cgroup.add(m);
      chunks.push({ m, v: new V3(rand(-1, 1), rand(1.5, 3), rand(-1, 1)).multiplyScalar(rand(1.5, 3.2)), w: new V3(rand(-12, 12), rand(-12, 12), rand(-12, 12)), life: rand(8, 12), burn: 0 });
    }
    while (chunks.length > 200) cgroup.remove(chunks.shift().m);
    cannon.score += 1000; showBanner('FRITES !', '+1000 · le Kiosque est servi', 2); updateCombatHud(); [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.18, 'square', 0.08, 0, i * 0.08, 0.5));
  }
}

/* ---- aiming (zero per-tick allocations) */
function cannonAim(out) {
  camera.getWorldDirection(out);
  const right = _d.set(0, 1, 0).cross(out).normalize().negate(); out.applyAxisAngle(right, cannon.tilt - 0.12).normalize();
  return out;
}
function muzzle(out) { return out.copy(drone.pos).add(_c.set(0, isCar() ? 0.04 : -0.02, 0)); }
function lineFreeCam(a, b) {
  const dist = a.distanceTo(b), step = world.city ? 0.55 : 0.16;
  const n = Math.min(36, Math.max(4, Math.ceil(dist / step)));
  for (let k = 1; k < n; k++) { const t = k / n; if (pointBlocked(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t)) return false; }
  return true;
}
function findLock() {
  const dir = cannonAim(_cAim), from = drone.pos, maxD = lockRange();
  let best = null, bestA = world.city ? 0.30 : 0.26;
  for (const t of targets.list) {
    if (!t.alive) continue; const v = _b.copy(t.pos).sub(from), d = v.length(); if (d > maxD || d < 0.25) continue;
    const ang = Math.acos(clamp(v.dot(dir) / d, -1, 1)); if (ang < bestA && lineFreeCam(from, t.pos)) { bestA = ang; best = t; }
  }
  if (best && best !== cannon.lock) csnd.lock();
  cannon.lock = best;
}
function fire() {
  if (feug.on) { feugFire(); return; }                                      // « Feu de garrigue » (56-feu.js): a water capsule instead, allowed in the Parc's core for the time of the exercise
  if (natureNoFire()) return;                                               // not in the core of the Parc national (52-nature.js)
  const p = muzzle(_cMuz).clone(), dir = cannonAim(_cAim).clone(), t = cannon.lock;
  const spd = SHELL_SPEED * (world.city ? 1.45 : 1);
  if (t) {                                                       // lead the target and allow for the drop
    let tt = p.distanceTo(t.pos) / spd; for (let k = 0; k < 3; k++) { _b.copy(t.pos).addScaledVector(t.vel, tt); tt = p.distanceTo(_b) / spd; }
    _b.y += 0.5 * G * tt * tt; dir.copy(_b).sub(p).normalize();
  }
  const m = new THREE.Mesh(shellGeo, shellMat);
  m.scale.setScalar(world.city ? 2.1 : 1);
  m.position.copy(p); m.userData.noAO = true; cgroup.add(m);
  cannon.shells.push({ m, p, prev: p.clone(), v: dir.clone().multiplyScalar(spd).add(_c.copy(drone.vel).multiplyScalar(0.5)), life: 3.4, target: t });
  drone.vel.addScaledVector(dir, isCar() ? -0.15 : -0.38); drone.shake = Math.max(drone.shake, 0.32);
  const mp = _c.copy(p).addScaledVector(dir, 0.06);
  burst(fxFire, mp, 14, { speed: 3, life: 0.09, size: [0.05, 0.13], c0: [2, 1.5, 0.7], c1: [1, 0.4, 0.05], drag: 10, spread: 0.25 }, dir);
  burst(fxSmoke, mp, 5, { speed: 0.6, life: 0.85, size: [0.03, 0.12], c0: [0.3, 0.29, 0.27], drag: 3, alpha: 0.48, spread: 0.6 }, dir);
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

/* ---- 5 hilarious Marseille local-culture comic roaming antagonists (procedural composite 3D models) */
const targets = { list: [], group: new THREE.Group() }; scene.add(targets.group);

const MARSEILLE_FOES = [
  {
    id: 'gabian',
    name: 'Gabian Voleur de Panini',
    short: 'GABIAN PANINI',
    pts: 150,
    quips: ['GABIAN DÉPLUMÉ !', 'RENDS LE PANINI !', 'PLUMES SUR LE VIEUX-PORT !', 'OH FAN DE CHICHOURLE !'],
  },
  {
    id: 'sardine',
    name: 'La Sardine du Vieux-Port',
    short: 'SARDINE GÉANTE',
    pts: 180,
    quips: ['LA SARDINE A SAUTÉ !', 'VIEUX-PORT DÉBOUCHÉ !', 'EN ESCABÈCHE !', 'TARPIN GRILLÉE !'],
  },
  {
    id: 'tmax',
    name: 'T-Max Volant Akrapovič',
    short: 'T-MAX AKRA',
    pts: 200,
    quips: ['T-MAX EN FOURRIÈRE !', 'POT AKRA PULVÉRISÉ !', 'FINI LES RUPTEURS !', 'ÇA SENT LA GOMME !'],
  },
  {
    id: 'psg',
    name: 'Ballon Égaré de Paris',
    short: 'BALLON DE PARIS',
    pts: 250,
    quips: ['RETOUR À PARIS !', 'ICI C\'EST MARSEILLE !', 'DROIT AU BUT !', 'ALLEZ L\'OM !'],
  },
  {
    id: 'radar',
    name: 'Radar Automatique Volant',
    short: 'RADAR À PV',
    pts: 220,
    quips: ['RADAR FLASHÉ !', 'ZÉRO POINT RETIRÉ !', 'PV ANNULÉ !', 'TROP RAPIDE POUR TOI !'],
  },
];

let _foeRes = null;
function foeResources() {
  if (_foeRes) return _foeRes;
  const G_ = {
    sphere: new THREE.SphereGeometry(1, 16, 12),
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
    cone: new THREE.ConeGeometry(1, 1, 10),
    torus: new THREE.TorusGeometry(1, 0.22, 8, 20),
  };
  const M_ = {
    white: flat(0xf6f8fb, 0.38, 0.08),
    grey: flat(0x8896a6, 0.45, 0.2),
    dark: flat(0x16191f, 0.42, 0.35),
    beak: flat(0xffb822, 0.4, 0.1),
    panini: flat(0xd99642, 0.72, 0),
    cheese: flat(0xffe066, 0.5, 0),
    silver: flat(0xb8d4e8, 0.18, 0.78),
    azure: flat(0x1890d8, 0.25, 0.55),
    chrome: flat(0xe4ebf2, 0.12, 0.9),
    navy: flat(0x0d2149, 0.35, 0.15),
    red: new THREE.MeshStandardMaterial({ color: 0xe63228, roughness: 0.3, emissive: 0x550804 }),
    gold: flat(0xffc93c, 0.25, 0.72),
    metal: flat(0x5d6772, 0.42, 0.5),
    lens: new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.1, metalness: 0.9 }),
    glowRed: new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2a18, emissiveIntensity: 2.8, roughness: 0.2 }),
    glowBlue: new THREE.MeshStandardMaterial({ color: 0x2ec5ff, emissive: 0x1fb6ff, emissiveIntensity: 2.8, roughness: 0.2 }),
    glowAmber: new THREE.MeshStandardMaterial({ color: 0xffc83d, emissive: 0xffa61a, emissiveIntensity: 2.6, roughness: 0.2 }),
  };
  return (_foeRes = { G: G_, M: M_ });
}

function buildTarget(foeDef) {
  const { G: G_, M: M_ } = foeResources();
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    m.castShadow = !world.city; m.userData.noAO = true;
    parent.add(m); return m;
  };
  const rotors = [], wings = [];
  let tail = null, beaconL = null, beaconR = null, exhaustPos = null;
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff5a2a, emissive: 0xff3b18, emissiveIntensity: 2.4, roughness: 0.2 });

  if (foeDef.id === 'gabian') {
    // Smug Marseille seagull with sunglasses and a toasted panini in its beak!
    add(G_.sphere, M_.white, 0, 0, 0, 0.055, 0.042, 0.088); // plump body
    add(G_.sphere, M_.white, 0, 0.036, -0.068, 0.032, 0.03, 0.034); // head
    const beak = add(G_.cone, M_.beak, 0, 0.032, -0.105, 0.011, 0.042, 0.011); beak.rotation.x = -Math.PI / 2;
    // Toasted panini clamped in beak!
    add(G_.box, M_.panini, 0, 0.025, -0.112, 0.072, 0.018, 0.024);
    add(G_.box, M_.cheese, 0, 0.025, -0.112, 0.074, 0.007, 0.026);
    // Cool black sunglasses
    add(G_.box, M_.dark, -0.016, 0.043, -0.095, 0.02, 0.012, 0.008);
    add(G_.box, M_.dark, 0.016, 0.043, -0.095, 0.02, 0.012, 0.008);
    add(G_.box, M_.dark, 0, 0.044, -0.096, 0.012, 0.004, 0.006);
    // Glowing mischievous visor strip
    add(G_.box, eyeMat, 0, 0.043, -0.099, 0.042, 0.003, 0.002);
    // Articulated flapping wings
    for (const sd of [-1, 1]) {
      const piv = new THREE.Group(); piv.position.set(sd * 0.042, 0.012, -0.005); g.add(piv);
      add(G_.box, M_.grey, sd * 0.055, 0, 0, 0.11, 0.01, 0.052, piv);
      add(G_.box, M_.dark, sd * 0.125, -0.004, 0.01, 0.045, 0.008, 0.038, piv);
      wings.push({ piv, sd });
    }
    add(G_.box, M_.white, 0, 0.005, 0.092, 0.042, 0.008, 0.038); // tail feathers
  } else if (foeDef.id === 'sardine') {
    // Legendary giant silver-blue Sardine of the Vieux-Port
    add(G_.sphere, M_.silver, 0, 0, 0, 0.042, 0.052, 0.135);
    add(G_.sphere, M_.azure, 0, 0.024, 0, 0.034, 0.026, 0.122);
    // Dorsal fin
    add(G_.box, M_.azure, 0, 0.056, 0.005, 0.008, 0.032, 0.06);
    // Googly cartoon eyes + glowing crown
    for (const sd of [-1, 1]) {
      add(G_.sphere, M_.white, sd * 0.028, 0.012, -0.092, 0.016, 0.016, 0.016);
      add(G_.sphere, M_.dark, sd * 0.036, 0.012, -0.10, 0.008, 0.008, 0.008);
    }
    add(G_.torus, eyeMat, 0, 0.052, -0.075, 0.018, 0.018, 0.018).rotation.x = Math.PI / 2;
    // Wiggling forked tail fin
    tail = new THREE.Group(); tail.position.set(0, 0, 0.122); g.add(tail);
    const tTop = add(G_.box, M_.azure, 0, 0.024, 0.032, 0.008, 0.044, 0.046, tail); tTop.rotation.x = 0.45;
    const tBot = add(G_.box, M_.silver, 0, -0.024, 0.032, 0.008, 0.044, 0.046, tail); tBot.rotation.x = -0.45;
  } else if (foeDef.id === 'tmax') {
    // Flying Matte-Black T-Max Scooter with giant chrome Akrapovic exhaust!
    add(G_.box, M_.dark, 0, 0.005, 0, 0.054, 0.044, 0.15); // chassis
    add(G_.box, M_.dark, 0, 0.046, -0.052, 0.05, 0.056, 0.036); // front fairing
    add(G_.box, M_.chrome, 0, 0.074, -0.046, 0.115, 0.009, 0.012); // handlebars
    add(G_.box, M_.gold, 0, 0.028, 0.03, 0.044, 0.016, 0.068); // sporty gold seat trim
    // Twin wheels
    for (const wz of [-0.068, 0.068]) {
      const w = add(G_.torus, M_.dark, 0, -0.034, wz, 0.028, 0.028, 0.028); w.rotation.y = Math.PI / 2;
      const rim = add(G_.cyl, M_.gold, 0, -0.034, wz, 0.016, 0.016, 0.016); rim.rotation.z = Math.PI / 2;
    }
    // Bright amber headlight & glowing red taillight
    add(G_.box, M_.glowAmber, 0, 0.042, -0.074, 0.034, 0.016, 0.008);
    add(G_.box, eyeMat, 0, 0.026, 0.078, 0.036, 0.014, 0.008);
    // Comically huge chrome Akrapovic exhaust pipe
    const pipe = add(G_.cyl, M_.chrome, 0.044, -0.004, 0.062, 0.017, 0.115, 0.017);
    pipe.rotation.x = Math.PI / 2 - 0.32;
    exhaustPos = new V3(0.044, 0.012, 0.12);
  } else if (foeDef.id === 'psg') {
    // Rogue navy/red Paris football orb with spinning brass propeller beanie!
    add(G_.sphere, M_.navy, 0, 0, 0, 0.078, 0.078, 0.078);
    // Classic red & white center stripe
    add(G_.torus, M_.red, 0, 0, 0, 0.076, 0.076, 0.076).rotation.y = Math.PI / 2;
    add(G_.torus, M_.white, 0.016, 0, 0, 0.073, 0.073, 0.073).rotation.y = Math.PI / 2;
    add(G_.torus, M_.white, -0.016, 0, 0, 0.073, 0.073, 0.073).rotation.y = Math.PI / 2;
    // Cheeky glowing eyes
    add(G_.sphere, eyeMat, -0.028, 0.012, -0.072, 0.012, 0.012, 0.01);
    add(G_.sphere, eyeMat, 0.028, 0.012, -0.072, 0.012, 0.012, 0.01);
    // Propeller beanie on top!
    add(G_.cyl, M_.gold, 0, 0.088, 0, 0.008, 0.028, 0.008);
    const prop = new THREE.Group(); prop.position.set(0, 0.104, 0); g.add(prop);
    add(G_.box, M_.gold, 0, 0, 0, 0.14, 0.008, 0.022, prop);
    add(G_.box, M_.red, 0, 0, 0, 0.022, 0.008, 0.14, prop);
    rotors.push(prop);
  } else {
    // Overzealous Flying Speed-Camera Radar Drone ("Radar à PV")
    add(G_.box, M_.metal, 0, 0, 0, 0.076, 0.112, 0.064);
    add(G_.box, M_.dark, 0, 0.022, -0.034, 0.054, 0.044, 0.012);
    // Big glowing camera lens
    const lens = add(G_.cyl, M_.lens, 0, 0.022, -0.042, 0.021, 0.012, 0.021); lens.rotation.x = Math.PI / 2;
    add(G_.torus, eyeMat, 0, 0.022, -0.045, 0.022, 0.022, 0.018);
    // Amber flash lamp below lens
    add(G_.box, M_.glowAmber, 0, -0.024, -0.036, 0.044, 0.018, 0.008);
    // Flashing red & blue police beacon bar on top
    beaconL = add(G_.box, M_.glowRed, -0.024, 0.068, 0, 0.03, 0.02, 0.024);
    beaconR = add(G_.box, M_.glowBlue, 0.024, 0.068, 0, 0.03, 0.02, 0.024);
    // Little hover rotor on top
    const prop = new THREE.Group(); prop.position.set(0, 0.092, 0); g.add(prop);
    add(G_.box, M_.dark, 0, 0, 0, 0.16, 0.006, 0.018, prop);
    rotors.push(prop);
  }

  return { g, foe: foeDef, rotors, wings, tail, beaconL, beaconR, exhaustPos, eyeMat };
}

function freeAir(x, y, z, r) {
  if (pointBlocked(x, y, z)) return false;
  for (const [dx, dy, dz] of [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]]) if (pointBlocked(x + dx, y + dy, z + dz)) return false;
  const b = world.bounds; return x > b.min.x + r && x < b.max.x - r && z > b.min.z + r && z < b.max.z - r && y < b.max.y - r && y > (world.groundAt ? world.groundAt(x, z) : 0) + (world.city ? 1.1 : 0.45);
}
function randomSpot(near, minD, maxD) {
  const b = world.bounds, gy = (x, z) => (world.groundAt ? world.groundAt(x, z) : 0);
  const pad = world.city ? 0.55 : 0.22;
  for (let t = 0; t < 90; t++) {
    let x, z;
    if (near) { const a = rand(0, 6.28), d = rand(minD, maxD); x = near.x + Math.cos(a) * d; z = near.z + Math.sin(a) * d; }
    else { x = rand(b.min.x, b.max.x); z = rand(b.min.z, b.max.z); }
    const g = gy(x, z), y = g + rand(world.city ? 1.8 : 0.6, Math.min(world.city ? 11.5 : 2.0, b.max.y - g - 0.5));
    if (freeAir(x, y, z, pad)) {
      _cTmp.set(x, y, z);
      if (!near || lineFreeCam(near, _cTmp)) return _cTmp.clone();
    }
  }
  return null;
}

function clearCombat() {
  for (const t of targets.list) targets.group.remove(t.g); targets.list.length = 0;
  for (const s of cannon.shells) cgroup.remove(s.m); cannon.shells.length = 0;
  for (const c of chunks) cgroup.remove(c.m); chunks.length = 0;
  for (const w of waves) { cgroup.remove(w.m); w.m.material.dispose(); } waves.length = 0;
  for (const s of scorches) s.visible = false;
  for (const e of [fxSpark, fxFire, fxSmoke]) { e.life.fill(0); e.active = true; stepEmitter(e, 0.016); }
  Object.assign(cannon, { shots: 0, killed: 0, score: 0, combo: 0, comboT: 0, wave: 0, waveT: 0, lock: null, timeScale: 1, slowT: 0 });
}

function spawnWave() {
  if (!settings.combat || feug.on) return;                                  // no targets during a mission (56-feu.js)
  cannon.wave++;
  const n = Math.min(10, (world.city ? 5 : 3) + cannon.wave), around = drone.pos.clone();
  for (let tries = 0, made = 0; tries < 90 && made < n; tries++) {
    const p = randomSpot(around, world.city ? 6 : 1.6, world.city ? 28 : 6.5) || randomSpot(null);
    if (!p || p.distanceTo(drone.pos) < (world.city ? 4 : 1.4)) continue;
    const foeDef = MARSEILLE_FOES[(made + cannon.wave - 1) % MARSEILLE_FOES.length];
    const t = buildTarget(foeDef);
    t.g.position.copy(p); targets.group.add(t.g); made++;
    targets.list.push(Object.assign(t, {
      pos: p, vel: new V3(), goal: p.clone(), retarget: 0, dodge: 0, dodgeDir: 1,
      alive: true, bob: rand(0, 6.28), yaw: rand(0, 6.28),
      speed: (world.city ? 2.1 : 1.0) + 0.18 * cannon.wave, spawnT: 0.55,
    }));
    burst(fxSpark, p, 18, { speed: 1.8 * cityK(), life: 0.45, size: [0.02 * cityK(), 0.005], c0: [0.4, 1.5, 2.3], c1: [0.1, 0.4, 0.9], drag: 3 });
  }
  if (cannon.wave > 1) {
    showBanner(`Vague ${cannon.wave} · Alerte Marseille !`, `${targets.list.filter((t) => t.alive).length} zigotos en vadrouille`, 2.0);
    csnd.wave();
  }
  updateCombatHud();
}

function resetTargets() { clearCombat(); if (settings.combat) spawnWave(); updateCombatHud(); }

function killTarget(t, push, how) {
  if (!t.alive) return;
  t.alive = false; t.fall = true; t.spinX = rand(-14, 14); t.spinZ = rand(-14, 14);
  t.vel.add(push); t.vel.y += world.city ? 3.2 : 1.4;
  t.eyeMat.emissiveIntensity = 0;
  // Immediate comical sky-burst + themed confetti + brief slow-mo + FOV punch!
  explode(t.pos, _cUp, 1.35, false, t.foe.id);
  cannon.killed++; cannon.combo = cannon.comboT > 0 ? cannon.combo + 1 : 1; cannon.comboT = 4.2;
  const basePts = t.foe.pts || 150;
  const pts = basePts * cannon.combo * (how === 'direct' ? 2 : 1);
  cannon.score += pts;
  cannon.slowT = 0.42;
  game.fovPunch = Math.max(game.fovPunch || 0, 8.5);
  csnd.comicKill(cannon.combo);
  hitMarker(how === 'direct' ? 'EN PLEIN MILLE !' : t.foe.short, pts);
  const quip = pickOf(t.foe.quips);
  const sub = cannon.combo >= 2
    ? `COMBO ×${cannon.combo} · ${t.foe.name} · +${pts} PTS`
    : `${t.foe.name} · +${pts} PTS`;
  showBanner(quip, sub, 1.8, 'good');
  const left = targets.list.filter((x) => x.alive).length;
  if (!left) {
    cannon.waveT = 2.8;
    setTimeout(() => {
      if (settings.combat && game.state === 'play') showBanner(`Vague ${cannon.wave} nettoyée !`, `${cannon.score.toLocaleString('fr-FR')} pts · prochains zigotos en approche`, 1.8, 'good');
    }, 550);
  }
  updateCombatHud();
}

function updateTargets(h) {
  const P = drone.pos, fwd = cannonAim(_cFwd), ck = cityK(), hitR = TGT_R * ck;
  for (const t of targets.list) {
    if (!t.alive) {                                                     // spiraling down in flames, then a SECOND giant ground blast!
      if (!t.fall) continue;
      t.vel.y -= G * h; t.vel.multiplyScalar(1 - 0.45 * h); t.pos.addScaledVector(t.vel, h);
      let landed = null; collideSphere(t.pos, 0.08 * ck, (n) => { landed = landed || n.clone(); });
      t.g.rotation.x += t.spinX * h; t.g.rotation.z += t.spinZ * h; t.g.position.copy(t.pos);
      if (Math.random() < 0.85) burst(fxFire, t.pos, 1, { speed: 0.35 * ck, life: 0.35, size: [0.06 * ck, 0.16 * ck], c0: [1.7, 0.95, 0.3], c1: [0.7, 0.12, 0.02], drag: 2 });
      if (Math.random() < 0.65) burst(fxSmoke, t.pos, 1, { speed: 0.25 * ck, life: 2.2, size: [0.08 * ck, 0.45 * ck], c0: [0.14, 0.13, 0.12], c1: [0.35, 0.34, 0.33], drag: 1.5, up: 0.45 * ck, alpha: 0.72 });
      if (landed || t.pos.y < world.bounds.min.y) {
        t.fall = false;
        explode(t.pos.clone(), landed || _cUp, 1.55, true, t.foe.id);
        t.g.visible = false;
      }
      continue;
    }
    const toMe = _a.copy(P).sub(t.pos), dist = toMe.length();
    // In huge Marseille, relocate far-away antagonists smoothly into the player's current neighborhood so the sky always stays lively
    if (world.city && dist > 62) {
      const ahead = _cTmp.copy(P).addScaledVector(fwd, 18);
      const p = randomSpot(ahead, 6, 22) || randomSpot(P, 8, 24);
      if (p) { t.pos.copy(p); t.goal.copy(p); t.spawnT = 0.5; }
    }
    t.spawnT = Math.max(0, t.spawnT - h);
    t.g.scale.setScalar(ck * (1 - t.spawnT / 0.55 * 0.88));
    t.retarget -= h;
    if (t.retarget <= 0 || t.pos.distanceTo(t.goal) < 0.35 * ck) {
      const nearRad = world.city ? 28 : 9;
      const g = randomSpot(dist < nearRad ? P : t.pos, world.city ? 5 : 1.2, world.city ? 24 : 3.8) || randomSpot(t.pos, 2, 6);
      if (g) t.goal.copy(g); t.retarget = rand(1.8, 3.8);
    }
    const aimed = dist < (world.city ? 38 : 12) && -toMe.dot(fwd) / Math.max(dist, 0.01) > 0.96;
    if (aimed && t.dodge <= -0.4 && Math.random() < 1.35 * h) { t.dodge = rand(0.45, 0.85); t.dodgeDir = Math.random() < 0.5 ? -1 : 1; }
    t.dodge -= h;
    const want = _b.copy(t.goal).sub(t.pos); const wl = want.length();
    want.multiplyScalar(wl > 0.01 ? Math.min(1.25 * t.speed, wl * 1.45) / wl : 0);
    want.x += Math.sin(t.bob * 1.3) * 0.35 * ck; want.z += Math.cos(t.bob * 1.1) * 0.35 * ck;
    if (t.dodge > 0) { _c.set(-toMe.z, 0, toMe.x).normalize().multiplyScalar(2.1 * ck * t.dodgeDir); want.add(_c); want.y += 0.35 * ck * t.dodgeDir; }
    if (dist < 1.3 * ck) want.addScaledVector(toMe, -1.6 * ck / Math.max(dist, 0.2));
    t.vel.lerp(want, clamp(3.4 * h, 0, 1)); t.bob += h * 2.6;
    const next = _c.copy(t.pos).addScaledVector(t.vel, 0.25);
    if (!freeAir(next.x, next.y, next.z, 0.16 * ck)) { t.vel.multiplyScalar(-0.3); t.retarget = 0; }
    t.pos.addScaledVector(t.vel, h); collideSphere(t.pos, hitR, () => { t.retarget = 0; });
    t.g.position.set(t.pos.x, t.pos.y + Math.sin(t.bob) * 0.04 * ck, t.pos.z);
    // Face flight direction (or cheeky look at player when close)
    const lookX = t.vel.lengthSq() > 0.15 ? t.vel.x : -toMe.x;
    const lookZ = t.vel.lengthSq() > 0.15 ? t.vel.z : -toMe.z;
    const look = Math.atan2(-lookX, -lookZ);
    t.yaw += Math.atan2(Math.sin(look - t.yaw), Math.cos(look - t.yaw)) * clamp(3.5 * h, 0, 1);
    t.g.rotation.set(0, t.yaw, 0);
    t.g.rotateX(clamp(-t.vel.length() * 0.12, -0.32, 0.15));

    // Animate character-specific comedy details!
    for (const r of t.rotors) r.rotation.y += h * 28;
    if (t.wings.length) {
      const flap = Math.sin(t.bob * 3.8) * 0.62;
      for (const w of t.wings) w.piv.rotation.z = w.sd * flap;
    }
    if (t.tail) t.tail.rotation.y = Math.sin(t.bob * 5.2) * 0.42;
    if (t.beaconL && t.beaconR) {
      const alt = Math.sin(t.bob * 6.5) > 0;
      t.beaconL.visible = alt; t.beaconR.visible = !alt;
    }
    if (t.exhaustPos && Math.random() < 12 * h) {
      _cTmp.copy(t.exhaustPos).multiplyScalar(ck).applyEuler(t.g.rotation).add(t.g.position);
      burst(fxSpark, _cTmp, 1, { speed: 0.9 * ck, life: 0.2, size: [0.024 * ck, 0.006 * ck], c0: [2.0, 1.1, 0.3], c1: [0.8, 0.2, 0.0], drag: 3 });
    }
    t.eyeMat.emissiveIntensity = 2.2 + 0.9 * Math.sin(t.bob * 4) + (cannon.lock === t ? 3.2 : 0);
  }
}

/* ---- HUD: crosshair where shells will go, lock box with target name, hit marker, screen flash */
const hud = { cross: $('reticle'), lock: $('lockbox'), mark: $('hitmark'), flash: $('screenflash'), info: $('osd-targets'), markT: 0 };
function hitMarker(text, pts) { hud.markT = 0.72; hud.mark.textContent = `+${pts}${text ? ' · ' + text : ''}`; }
function updateCombatHud() {
  hud.info.hidden = !settings.combat || !cannon.wave;
  const alive = targets.list.filter((t) => t.alive).length;
  hud.info.textContent = `Combat · Vague ${cannon.wave} · ${alive} cible${alive > 1 ? 's' : ''} · ${cannon.score.toLocaleString('fr-FR')} pts${cannon.combo > 1 && cannon.comboT > 0 ? ' · ×' + cannon.combo : ''}`;
}
const _sp = { x: 0, y: 0 };
function project(p, out) { _a.copy(p).project(camera); out.x = (_a.x * 0.5 + 0.5) * window.innerWidth; out.y = (-_a.y * 0.5 + 0.5) * window.innerHeight; return _a.z < 1; }
function drawCombatHud(dt) {
  const on = settings.combat && game.state === 'play';
  if (hud.cross.hidden === on) hud.cross.hidden = !on;      // written only when it changes (an attribute set again to the same value is still a write)
  if (on) {
    const p = muzzle(_cMuz).addScaledVector(cannonAim(_cAim), 6);
    if (project(p, _sp)) hudTf(hud.cross, `translate(${_sp.x}px,${_sp.y}px)`);
    { const lk = !!cannon.lock; if (hud.cross._lk !== lk) { hud.cross.classList.toggle('locked', lk); hud.cross._lk = lk; } }
  }
  const t = cannon.lock;
  if (on && t && t.alive && project(t.pos, _sp)) {
    hud.lock.hidden = false;
    const s = clamp((world.city ? 150 : 60) / Math.max(0.3, camera.position.distanceTo(t.pos)), 30, 96);
    hud.lock.style.transform = `translate(${_sp.x}px,${_sp.y}px)`;
    hud.lock.style.width = hud.lock.style.height = `${s}px`;
    if (hud.lock.dataset.lbl !== t.foe.short) { hud.lock.dataset.lbl = t.foe.short; }
  } else {
    hud.lock.hidden = true;
  }
  hud.markT -= dt; hud.mark.style.opacity = String(clamp(hud.markT * 2.6, 0, 1));
  if (hud.markT > 0) hud.mark.style.transform = `translate(${window.innerWidth / 2}px,${window.innerHeight / 2 - 64 - (0.72 - hud.markT) * 65}px)`;
  cannon.flashA = Math.max(0, cannon.flashA - dt * 2.4); hud.flash.style.opacity = String(cannon.flashA);
}

/* ---- per tick (STRICTLY gated on settings.combat!) */
function updateCannon(h) {
  if (!settings.combat) return;
  if (game.state === 'play') {
    cannon.cd -= h; const inp = fireWanted();
    cannon.tilt = clamp(cannon.tilt + inp.tilt * 0.9 * h, -0.35, 0.7);
    findLock();
    if (inp.want && cannon.cd <= 0 && drone.state === 'fly' && !liv.fireHeld && !(livOn() && (liv.state === 'drop' || liv.shot))) { fire(); cannon.cd = FIRE_CD; }
    cannon.comboT -= h; if (cannon.comboT <= 0 && cannon.combo) { cannon.combo = 0; updateCombatHud(); }
    if (cannon.waveT > 0) { cannon.waveT -= h; if (cannon.waveT <= 0) spawnWave(); }
  } else cannon.mouseDown = false;

  const ck = cityK(), hitRad = (TGT_R + 0.08) * ck;
  for (let i = cannon.shells.length - 1; i >= 0; i--) {
    const s = cannon.shells[i]; s.life -= h;
    if (s.target && s.target.alive) {                                   // homing: steer aggressively onto locked target
      const want = _a.copy(s.target.pos).sub(s.p).normalize(), cur = _b.copy(s.v).normalize(), ang = Math.acos(clamp(cur.dot(want), -1, 1)), turn = Math.min(1, (5.2 * h) / Math.max(ang, 1e-4));
      if (ang < 1.35) s.v.copy(cur.lerp(want, turn).normalize().multiplyScalar(s.v.length()));
    }
    s.v.y -= G * h; s.prev.copy(s.p); s.p.addScaledVector(s.v, h); s.m.position.copy(s.p);
    if (s.eau) feugTrail(s.p); else burst(fxSpark, s.p, 2, { speed: 0.2 * ck, life: 0.18, size: [0.022 * ck, 0.005 * ck], c0: [1.9, 1.2, 0.4], c1: [0.7, 0.15, 0], drag: 4 });
    let hitN = null, at = null;
    for (const t of targets.list) {
      if (!t.alive) continue;
      const seg = _a.copy(s.p).sub(s.prev), l2 = seg.lengthSq(), u = l2 > 1e-9 ? clamp(_b.copy(t.pos).sub(s.prev).dot(seg) / l2, 0, 1) : 0;
      if (_c.copy(s.prev).addScaledVector(seg, u).distanceTo(t.pos) < hitRad) { at = _c.clone(); break; }
    }
    if (!at) { const q = _cTmp.copy(s.p); collideSphere(q, SHELL_R, (n) => { hitN = hitN || n.clone(); }); if (hitN) at = q.clone(); }
    if (!at && feuBlocks(s.p)) at = s.p.clone();
    if (!at && s.life <= 0) at = s.p.clone();
    if (at) { cgroup.remove(s.m); cannon.shells.splice(i, 1); if (s.eau) feugSplash(at); else explode(at, hitN, 1.15, !!hitN); }
  }
  for (const c of chunks) {
    c.life -= h; if (c.life <= 0) { c.m.visible = false; continue; } if (c.still) continue;
    c.v.y -= (c.flutter ? G * 0.26 : G) * h;
    c.v.multiplyScalar(1 - (c.flutter ? 1.8 : 0.4) * h);
    if (c.flutter) { c.v.x += Math.sin(c.life * 9 + c.w.x) * 0.25 * h; c.v.z += Math.cos(c.life * 8 + c.w.z) * 0.25 * h; }
    c.m.position.addScaledVector(c.v, h);
    collideSphere(c.m.position, 0.015, (n) => { const vn = c.v.dot(n); if (vn < 0) { c.v.addScaledVector(n, -1.4 * vn).multiplyScalar(0.5); c.w.multiplyScalar(0.55); if (c.v.length() < 0.12 && n.y > 0.6) c.still = true; } });
    c.m.rotation.x += c.w.x * h; c.m.rotation.y += c.w.y * h; c.m.rotation.z += c.w.z * h;
    if (c.burn > 0) { c.burn -= h; if (Math.random() < 0.45) burst(fxFire, c.m.position, 1, { speed: 0.1, life: 0.24, size: [0.025 * ck, 0.055 * ck], c0: [1.5, 0.75, 0.2], c1: [0.5, 0.1, 0], drag: 2, up: 0.22 * ck }); }
  }
  updateTargets(h);
  if (game.state === 'play') updateCombatHud();
}

/* ---- per frame (real time): particles, lights, shockwaves, slow motion, HUD */
function updateCannonFx(dt) {
  const sim = dt * cannon.timeScale;
  const uScale = window.innerHeight * renderer.getPixelRatio() / (2 * Math.tan(camera.fov * DEG / 2));
  for (const e of [fxSpark, fxFire, fxSmoke]) {
    if (!e.active) continue;
    e.mat.uniforms.uScale.value = uScale;
    stepEmitter(e, sim);
  }
  for (const s of blasts) { if (s.l.intensity > 0.01) { s.t += sim; s.l.intensity = s.peak * Math.exp(-s.t * 8.5); if (s.l.intensity < 0.01) s.l.intensity = 0; } }
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i]; w.t += sim; const k = w.t / w.dur;
    const sc = w.r * (0.14 + 0.86 * Math.sqrt(Math.min(1, k)));
    w.m.scale.setScalar(sc);
    if (w.ring) w.m.scale.z = sc * 0.4;
    w.m.material.opacity = w.op * Math.max(0, 1 - k * k);
    if (k >= 1) { cgroup.remove(w.m); w.m.material.dispose(); waves.splice(i, 1); }
  }
  cannon.slowT -= dt; cannon.timeScale = cannon.slowT > 0 ? 0.34 : Math.min(1, cannon.timeScale + dt * 3.2);
  drawCombatHud(dt);
}
