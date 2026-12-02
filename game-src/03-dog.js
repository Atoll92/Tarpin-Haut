/* ------------------------------------------------------------------ the dog: a shiba, built from soft shapes */
const DOG_REACH = 1.55;                 // highest drone altitude the dog will jump for, in metres
const DOG_Y0 = 0.375;                   // body height above the floor when standing
const dog = {
  pos: new V3(), vel: new V3(), heading: 0, speed: 0, state: 'rest', t: 0, restFor: 12, chaseT: 0, repath: 0, barkT: 0, jumpCd: 0, held: false,
  path: null, pi: 0, phase: 0, blink: 2, tiltSide: 1, stepSnd: 0, root: new THREE.Group(), tilt: new THREE.Group(), parts: {},
  pose: { y: 0, pitch: 0, head: 0, headYaw: 0, headRoll: 0, ear: 0, jaw: 0, legs: [0, 0, 0, 0, 0, 0, 0, 0] },
};
function buildDog() {
  const fur = (c, sheen) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.95, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(sheen) });
  // black coat; the lighter parts are charcoal so the shapes still read, and the sheen gives the fur a cool rim
  const coat = fur(0x0b0b0d, 0x4a5873), cream = fur(0x1d1e22, 0x5d6b86), black = flat(0x030304, 0.25), pink = flat(0xb85a6c, 0.5);
  coat.sheen = cream.sheen = 0.12; coat.roughness = cream.roughness = 0.62;                // a glossy black coat, not a dusty one
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x2f9bff, emissive: 0x1b6fe0, emissiveIntensity: 0.55, roughness: 0.05, clearcoat: 1 }), pupil = flat(0x020203, 0.1), collarM = flat(0x1d5c78, 0.6), brass = flat(0xd0a24a, 0.3, 1);
  const P = dog.parts, tilt = dog.tilt; dog.root.add(tilt); tilt.position.y = DOG_Y0;
  const add = (parent, geo, mat, x, y, z, sc) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (sc) m.scale.set(sc[0], sc[1], sc[2]); m.castShadow = true; parent.add(m); return m; };
  const sph = (parent, r, mat, x, y, z, sc) => add(parent, new THREE.SphereGeometry(r, 20, 14), mat, x, y, z, sc);
  const grp = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  // body
  P.torso = add(tilt, new THREE.CapsuleGeometry(0.115, 0.26, 8, 18), coat, 0, 0, 0); P.torso.rotation.x = Math.PI / 2;
  sph(tilt, 0.13, coat, 0, -0.005, 0.15, [1, 1.05, 1]); sph(tilt, 0.122, coat, 0, 0.005, -0.16);
  sph(tilt, 0.1, cream, 0, -0.045, 0.2, [0.85, 0.82, 0.8]); sph(tilt, 0.09, cream, 0, -0.068, 0, [0.82, 0.5, 2.3]);
  // neck and head
  const neck = grp(tilt, 0, 0.075, 0.22); P.neck = neck;
  add(neck, new THREE.CapsuleGeometry(0.07, 0.08, 6, 14), coat, 0, 0.05, 0.03).rotation.x = 0.6; sph(neck, 0.06, cream, 0, 0.02, 0.075);
  add(neck, new THREE.TorusGeometry(0.079, 0.012, 8, 24), collarM, 0, 0.04, 0.025).rotation.x = Math.PI / 2 + 0.6; sph(neck, 0.012, brass, 0, -0.005, 0.1);
  const head = grp(neck, 0, 0.135, 0.085); P.head = head;
  sph(head, 0.098, coat, 0, 0, 0, [1.04, 0.94, 1]);
  for (const s of [-1, 1]) {
    sph(head, 0.058, cream, s * 0.05, -0.032, 0.04, [1, 0.9, 1]); sph(head, 0.01, cream, s * 0.036, 0.052, 0.08, [1.2, 0.7, 0.5]);
    sph(head, 0.0135, eyeM, s * 0.04, 0.022, 0.083); sph(head, 0.006, pupil, s * 0.04, 0.0215, 0.0915); sph(head, 0.003, flat(0xffffff, 0.2, 0, { emissive: 0xffffff, emissiveIntensity: 0.8 }), s * 0.04 + 0.004, 0.027, 0.0955);
    const lid = sph(head, 0.0166, coat, s * 0.04, 0.022, 0.085); lid.visible = false; (P.lids = P.lids || []).push(lid);
    const ear = grp(head, s * 0.058, 0.08, -0.005); ear.rotation.z = -s * 0.24; (P.ears = P.ears || []).push(ear);
    add(ear, new THREE.ConeGeometry(0.04, 0.09, 14), coat, 0, 0.04, 0, [1, 1, 0.6]); add(ear, new THREE.ConeGeometry(0.026, 0.062, 12), pink, 0, 0.032, 0.012, [1, 1, 0.4]);
  }
  add(head, new THREE.CapsuleGeometry(0.035, 0.032, 6, 14), cream, 0, -0.03, 0.098).rotation.x = Math.PI / 2;
  sph(head, 0.017, black, 0, -0.016, 0.143, [1.2, 0.9, 1]);
  P.jaw = grp(head, 0, -0.048, 0.06); sph(P.jaw, 0.028, cream, 0, -0.008, 0.045, [1, 0.55, 1.5]);
  P.tongue = add(P.jaw, new RoundedBoxGeometry(0.026, 0.006, 0.05, 2, 0.003), pink, 0, 0.004, 0.07);
  // legs: shoulder / knee joints
  P.legs = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const hip = grp(tilt, sx * (sz > 0 ? 0.07 : 0.075), -0.03, sz > 0 ? 0.14 : -0.15);
    sph(hip, sz > 0 ? 0.048 : 0.058, coat, 0, -0.01, 0, [1, 1.2, 1.1]);
    add(hip, new THREE.CapsuleGeometry(0.036, 0.09, 6, 12), coat, 0, -0.085, 0);
    const knee = grp(hip, 0, -0.165, 0);
    add(knee, new THREE.CapsuleGeometry(0.026, 0.1, 6, 12), cream, 0, -0.075, 0); sph(knee, 0.034, cream, 0, -0.158, 0.012, [1.05, 0.62, 1.35]);
    P.legs.push({ hip, knee });
  }
  // curled tail
  P.tail = grp(tilt, 0, 0.085, -0.2); const curl = grp(P.tail, 0, 0.06, 0.012);
  add(curl, new THREE.TorusGeometry(0.06, 0.032, 12, 22, Math.PI * 1.45), coat, 0, 0, 0).rotation.y = -Math.PI / 2;
  sph(curl, 0.033, cream, 0, 0, 0.06); sph(curl, 0.034, coat, 0, -0.059, -0.009);
  P.blob = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.22, depthWrite: false }));
  P.blob.rotation.x = -Math.PI / 2; P.blob.position.y = 0.012; P.blob.visible = false; scene.add(P.blob);
  scene.add(dog.root);
}
function placeDog() {
  dog.pos.copy(world.bed); dog.vel.set(0, 0, 0); dog.heading = Math.PI * 0.7; dog.speed = 0; dog.path = null;
  dog.state = 'rest'; dog.t = 0; dog.restFor = rand(9, 14); dog.jumpCd = 0;
}
function dogSet(s) { dog.state = s; dog.t = 0; if (s === 'alert') dog.tiltSide = Math.random() < 0.5 ? -1 : 1; }
const _m = new V3();
function dogMouth(out) {                                  // where the mouth is while leaping
  return out.set(dog.pos.x + Math.sin(dog.heading) * 0.34, dog.pos.y + 0.66, dog.pos.z + Math.cos(dog.heading) * 0.34);
}
function turnTo(angle, rate, dt) {
  let d = angle - dog.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
  dog.heading += clamp(d, -rate * dt, rate * dt);
}
function followPath(speed, dt) {
  const p = dog.path; if (!p || !p.length) { dog.speed = damp(dog.speed, 0, 10, dt); return true; }
  while (dog.pi < p.length - 1 && lineFree(dog.pos.x, dog.pos.z, p[dog.pi + 1][0], p[dog.pi + 1][1])) dog.pi++;   // cut corners when the way is clear
  const [tx, tz] = p[dog.pi], dx = tx - dog.pos.x, dz2 = tz - dog.pos.z, dist = Math.hypot(dx, dz2);
  if (dist < 0.14) { if (dog.pi >= p.length - 1) { dog.speed = damp(dog.speed, 0, 10, dt); return true; } dog.pi++; return false; }
  const want = Math.atan2(dx, dz2); turnTo(want, 9, dt);
  let off = want - dog.heading; off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
  dog.speed = damp(dog.speed, speed * clamp(1.15 - off, 0.25, 1), 6, dt);
  const step = Math.min(dist, dog.speed * dt), nx = dog.pos.x + Math.sin(dog.heading) * step, nz = dog.pos.z + Math.cos(dog.heading) * step;
  if (navFree(nx, nz)) { dog.pos.x = nx; dog.pos.z = nz; }
  else { dog.pos.x += (dx / dist) * step; dog.pos.z += (dz2 / dist) * step; }
  return false;
}
function pathTo(x, z) { dog.path = findPath(dog.pos.x, dog.pos.z, x, z); dog.pi = 0; }

function updateDog(dt) {
  const d = drone; dog.t += dt; dog.jumpCd -= dt; dog.barkT -= dt;
  const dx = d.pos.x - dog.pos.x, dzz = d.pos.z - dog.pos.z, hd = Math.hypot(dx, dzz);
  const flying = d.state === 'fly' && game.state === 'play';
  const airborne = flying && !d.landed;
  const face = () => turnTo(Math.atan2(dx, dzz), 7, dt);
  if (settings.dogAsleep && (dog.state === 'alert' || dog.state === 'chase' || dog.state === 'crouch' || dog.state === 'land')) { dogSet('return'); pathTo(world.bed.x, world.bed.z); }
  switch (dog.state) {
    case 'rest':
      dog.speed = 0;
      if (settings.dogAsleep) break;                                   // option: nothing wakes it
      if (airborne) dog.restFor -= dt;
      if (airborne && (dog.restFor <= 0 || (hd < (isCar() ? 1.2 : 2.3) && d.pos.y < 1.3))) { dogSet('alert'); sfx.bark(); }
      break;
    case 'alert':
      face();
      if (!flying) dogSet('return'); else if (dog.t > 1.1) { dogSet('chase'); dog.chaseT = 0; dog.repath = 0; }
      break;
    case 'chase': {
      dog.chaseT += dt; dog.repath -= dt;
      if (!flying || dog.chaseT > 15) { dogSet('return'); pathTo(world.bed.x, world.bed.z); break; }
      if (dog.repath <= 0) { pathTo(d.pos.x + d.vel.x * 0.3, d.pos.z + d.vel.z * 0.3); dog.repath = 0.3; }
      const low = d.pos.y < DOG_REACH;
      if (isCar()) {                                                // a car is caught on the ground: no leap, a grab
        if (hd < 0.36 && d.pos.y < 0.5) { d.state = 'held'; d.vel.set(0, 0, 0); game.caught++; dog.held = true; dogSet('hold'); sfx.caught(); showBanner('Attrapé !', 'Le chien a la voiture', 1.8); break; }
        followPath(2.7, dt); break;
      }
      if (hd < 1.2 && low && dog.jumpCd <= 0) { dogSet('crouch'); break; }
      if (hd < 0.7) { dog.speed = damp(dog.speed, 0, 10, dt); face(); if (!low && dog.barkT <= 0) { sfx.bark(); dog.barkT = rand(1.4, 2.4); } }
      else followPath(3.6, dt);
      break;
    }
    case 'crouch':
      dog.speed = damp(dog.speed, 0, 14, dt); face();
      if (dog.t > 0.24) {
        const tf = 0.34, lead = tf * rand(0.45, 0.95);           // the dog misjudges a fast drone: speed is the way out
        _m.set(d.pos.x + d.vel.x * lead, d.pos.y + d.vel.y * lead, d.pos.z + d.vel.z * lead);
        let hx = _m.x - dog.pos.x, hz = _m.z - dog.pos.z; const hl = Math.hypot(hx, hz) || 1;
        dog.heading = Math.atan2(hx, hz);
        const reach = Math.max(0, hl - 0.34); hx = (hx / hl) * reach / tf; hz = (hz / hl) * reach / tf;
        const hs = Math.hypot(hx, hz); if (hs > 4.2) { hx *= 4.2 / hs; hz *= 4.2 / hs; }
        const vy = clamp((_m.y - 0.66 + 0.5 * G * tf * tf) / tf, 2.4, 4.6), air = (2 * vy) / G;
        let k = 1;                                           // shorten the leap until it lands on free floor
        while (k > 0.05 && !lineFree(dog.pos.x, dog.pos.z, dog.pos.x + hx * air * k, dog.pos.z + hz * air * k)) k -= 0.2;
        if (k < 0.05) k = 0;
        dog.vel.set(hx * k, vy, hz * k); dogSet('jump'); sfx.bark();
      }
      break;
    case 'jump':
      dog.vel.y -= G * dt; dog.pos.addScaledVector(dog.vel, dt);
      if (flying && dogMouth(_m).distanceTo(d.pos) < 0.29) {
        d.state = 'held'; d.vel.set(0, 0, 0); game.caught++; dogSet('fall'); dog.held = true;
        sfx.caught(); showBanner('Attrapé !', isPlane() ? 'Le chien a l\'avion' : 'Le chien a le drone', 1.8);
      }
      if (dog.pos.y <= 0 && dog.vel.y < 0) { dog.pos.y = 0; dog.vel.set(0, 0, 0); dog.jumpCd = 1.1; dogSet('land'); thud(0.15, 0.12, 300); }
      break;
    case 'fall':                                             // coming down with the drone in its mouth
      dog.vel.y -= G * dt; dog.pos.addScaledVector(dog.vel, dt);
      if (dog.pos.y <= 0) { dog.pos.y = 0; dog.vel.set(0, 0, 0); dogSet('hold'); thud(0.15, 0.12, 300); }
      break;
    case 'land':
      if (dog.t > 0.45) { dogSet(flying ? 'chase' : 'return'); dog.repath = 0; pathTo(world.bed.x, world.bed.z); }
      break;
    case 'hold':
      if (dog.t > 1.7) { dog.held = false; respawnDrone(); dogSet('return'); pathTo(world.bed.x, world.bed.z); }
      break;
    case 'return':
      if (followPath(1.5, dt) || dog.t > 25) { dogSet('rest'); dog.restFor = rand(10, 17); dog.path = null; }
      break;
  }
  if (dog.held) { dogMouth(d.pos); if (dog.state === 'hold') d.pos.y -= 0.14; d.quat.setFromEuler(_e.set(0.5, dog.heading, 0.3 * Math.sin(dog.t * 14))); }
}

/* Target pose per state: [front hip, front knee, hind hip, hind knee], body drop, pitch, head pitch, ears back, jaw open, tail wag */
const DOG_POSE = {
  rest:   { legs: [-1.35, 0.1, -0.9, 2.3], y: -0.235, pitch: 0, head: 0.75, ear: 0.3, jaw: 0, wag: 0 },
  alert:  { legs: [0, 0, 0, 0], y: 0, pitch: 0, head: -0.45, ear: -0.05, jaw: 0, wag: 9 },
  chase:  { legs: [0, 0, 0, 0], y: 0, pitch: 0.05, head: -0.3, ear: 0.35, jaw: 0.35, wag: 11 },
  crouch: { legs: [-0.45, 0.9, -0.5, 1.1], y: -0.115, pitch: 0.2, head: -0.75, ear: 0.2, jaw: 0, wag: 15 },
  jump:   { legs: [-1.1, 0.3, 0.9, 0.2], y: 0, pitch: -0.95, head: 0.45, ear: 0.55, jaw: 0.6, wag: 4 },
  fall:   { legs: [-0.6, 0.6, 0.5, 0.5], y: 0, pitch: -0.5, head: 0.2, ear: 0.4, jaw: 0.25, wag: 8 },
  land:   { legs: [-0.2, 0.5, -0.3, 0.7], y: -0.075, pitch: 0.12, head: -0.1, ear: 0.3, jaw: 0.2, wag: 6 },
  hold:   { legs: [0.5, 0, -1.2, 2.1], y: -0.07, pitch: -0.5, head: 0.2, ear: 0, jaw: 0.25, wag: 17 },
  return: { legs: [0, 0, 0, 0], y: 0, pitch: 0, head: 0.1, ear: 0.1, jaw: 0.3, wag: 5 },
};
function animateDog(dt) {
  const P = dog.parts, s = dog.state, pose = dog.pose, T = DOG_POSE[s] || DOG_POSE.alert, now = performance.now() * 0.001;
  dog.phase += dog.speed * dt * 7.2;
  const run = clamp(dog.speed * 0.32, 0, 1), k = s === 'jump' || s === 'crouch' ? 24 : 9;
  for (let i = 0; i < 4; i++) {
    const front = i < 2, ph = dog.phase + (i === 0 || i === 3 ? 0 : Math.PI);
    const hip = T.legs[front ? 0 : 2] + Math.sin(ph) * 0.6 * run, knee = T.legs[front ? 1 : 3] + Math.max(0, -Math.cos(ph)) * 1.0 * run;
    pose.legs[i * 2] = damp(pose.legs[i * 2], hip, run > 0.05 ? 34 : k, dt); pose.legs[i * 2 + 1] = damp(pose.legs[i * 2 + 1], knee, run > 0.05 ? 34 : k, dt);
    P.legs[i].hip.rotation.x = pose.legs[i * 2]; P.legs[i].knee.rotation.x = pose.legs[i * 2 + 1];
  }
  pose.y = damp(pose.y, T.y + Math.abs(Math.sin(dog.phase)) * 0.028 * run, k, dt); pose.pitch = damp(pose.pitch, T.pitch, k, dt);
  pose.head = damp(pose.head, T.head, 8, dt); pose.ear = damp(pose.ear, T.ear, 10, dt); pose.jaw = damp(pose.jaw, T.jaw, 12, dt);
  dog.root.position.copy(dog.pos); dog.root.rotation.y = dog.heading;
  dog.tilt.position.y = DOG_Y0 + pose.y; dog.tilt.rotation.x = pose.pitch;
  // breathing: slow when asleep, quick panting when excited
  const br = s === 'rest' ? Math.sin(now * 1.5) * 0.03 : pose.jaw > 0.1 ? Math.sin(now * 17) * 0.012 : Math.sin(now * 3) * 0.01;
  P.torso.scale.set(1 + br, 1, 1 + br);
  // the head follows the drone, with a puzzled tilt when the dog first notices it
  let hy = 0;
  if (s !== 'rest' && s !== 'return') { hy = Math.atan2(drone.pos.x - dog.pos.x, drone.pos.z - dog.pos.z) - dog.heading; hy = clamp(Math.atan2(Math.sin(hy), Math.cos(hy)), -1.1, 1.1); }
  pose.headYaw = damp(pose.headYaw, hy, 8, dt); pose.headRoll = damp(pose.headRoll, s === 'alert' && dog.t > 0.25 ? 0.38 * dog.tiltSide : 0, 7, dt);
  P.neck.rotation.set(pose.head * 0.6, pose.headYaw * 0.5, 0); P.head.rotation.set(pose.head * 0.4, pose.headYaw * 0.5, pose.headRoll);
  P.jaw.rotation.x = pose.jaw * (0.8 + 0.2 * Math.sin(now * 17)); P.tongue.visible = pose.jaw > 0.12; P.tongue.position.y = 0.004 - pose.jaw * 0.02;
  for (let i = 0; i < 2; i++) P.ears[i].rotation.x = -pose.ear + (s === 'rest' ? Math.max(0, Math.sin(now * 0.9 + i * 2) - 0.96) * 6 : 0);
  dog.blink -= dt; if (dog.blink < -0.12) dog.blink = rand(2, 5);
  const shut = s === 'rest' || dog.blink < 0; for (const l of P.lids) l.visible = shut;
  P.tail.rotation.z = T.wag ? Math.sin(now * T.wag) * 0.32 : 0;
  P.blob.position.set(dog.pos.x, 0.012, dog.pos.z);
  // paw taps while running
  if (run > 0.3 && game.state === 'play') { dog.stepSnd -= dt * dog.speed; if (dog.stepSnd <= 0) { dog.stepSnd = 0.42; sfx.paw(Math.hypot(drone.pos.x - dog.pos.x, drone.pos.z - dog.pos.z)); } }
}
const DOG_LABEL = {
  rest: 'dort', alert: 'vous a repéré', chase: 'vous poursuit', crouch: 'va sauter', jump: 'saute', fall: 'a le drone', land: 'se relève',
  hold: 'a le drone', return: 'retourne se coucher',
};
