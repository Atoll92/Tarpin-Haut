/* ------------------------------------------------------------------ canopée: crowns one can brush (4 December 2026)
   The owner: the Aleppo pines of the calanques were either ghosts or hard walls. Before, every tree of every district was, in the collision
   grid of buildCityGen (07-city.js), a hard sphere of 0.9 × min(crown radius, crown half-height) round the crown's centre (well inside the
   drawn crown, 1.12 to 1.24 × its radius: the outer leaves were a ghost, the middle a wall) and a capsule of 0.3 m from the ground to the
   crown's centre (the trunk). In the districts of CANOP.ids the crown is no longer in the collision grid: it is a soft zone, an ellipsoid
   the size of the drawn crown, kept in a grid of its own (city.col.can); only the trunk stays solid, up to 0.35 of the crown's half-height
   under its centre (the top of the crown can be flown through), with the game's usual crash rule when it is hit hard.
   Inside a crown, for the player's craft (canopStep, from updateDrone after its collisions; every flight mode, acro included):
   - drag: the velocity is multiplied by exp(-k dt), k = depth × (KL + KQ × speed) capped at KMAX, depth 0 at the crown's skin and 1 at
     its centre (normalised ellipsoid distance, grown by the craft's radius): a pass through slows, never stops (a multiplication), and the
     loss per crossing hardly depends on the speed until the cap;
   - a small rate jolt (pitch, roll, yaw) that the flight controller takes back, and a short camera shake (drone.shake, none when the
     system asks for reduced motion);
   - a dry rustle of needles (53-son.js: noise through a band-pass, level and colour by frame from canop.snd, no audio file);
   - a few needles and bits of bark flying (burst into fxSmoke of 09-cannon.js: the shared pool of soft particles, no new draw call);
   - the crown brushed sways and settles (its instance matrix turned about the trunk's foot, two crowns at most at a time, one instance
     sent to the card: addUpdateRange).
   Nothing when no crown is within reach: one grid cell looked up a step (CANOP.CELL = 8 m).
   Rivals (41-ia.js) use cityCollide like the craft: in these districts they and their planner see the trunk only, and get no drag.
   Top-level names start with canop / CANOP (one shared scope). */
const CANOP = {
  ids: new Set(['global-cal0', 'global-cal1', 'global-cal2', 'global-ile1']),      // the calanques; the city's plane trees keep their hard crowns (courses and AI times there were made with them)
  CELL: 8,               // metres: the crowns' grid
  GROW: 1.15,            // the soft zone against the pack's crown radius and half-height (the drawn crown is 1.12 to 1.24 × them)
  TRUNK: 0.35,           // the solid trunk ends this many crown half-heights under the crown's centre
  KL: 0.6,               // drag rate (1/s) at depth 1, at rest
  KQ: 0.35,              // more drag (1/s per unit/s of speed) at depth 1
  VCAP: 9,               // speed (units/s) beyond which the drag rate stops growing
  KMAX: 3.2,             // drag rate cap (1/s)
  JOLT: 50,              // rate jolt (rad/s per second at full brush): random each step, taken back by the controller
  SHAKE: 0.2,            // camera shake at full brush (drone.shake: 1 is a hard knock)
  BITS: 70,              // needles a second at full brush
};
const canop = { I: 0, snd: 0, depth: 0, emit: 0, sway: [null, null], n: 0, stepMs: 0, steps: 0, lost: 0 };      // lost: speed taken by the crowns (units/s, summed; read by k85)

function canopOn(Hd) { return !!Hd && CANOP.ids.has(Hd.id); }

/* the crowns' grid, built once per district at the end of buildCityGen: list = [x, cy, z, rx, ry, tile, slot] per crown (city units of the
   district), sets = the tiles' instanced meshes (for the sway) */
function canopIndex(list, hg, S, sets) {
  const N = list.length / 7; if (!N) return null; const t0 = performance.now();
  const cell = CANOP.CELL / S, gw = Math.ceil(2 * hg / cell), pad = DRONE_R + 0.05, d = Float32Array.from(list), off = new Uint32Array(gw * gw + 1);
  const each = (i, fn) => { const x = d[i * 7], z = d[i * 7 + 2], r = d[i * 7 + 3] + pad;
    const j0 = clamp(Math.floor((x - r + hg) / cell), 0, gw - 1), j1 = clamp(Math.floor((x + r + hg) / cell), 0, gw - 1), k0 = clamp(Math.floor((z - r + hg) / cell), 0, gw - 1), k1 = clamp(Math.floor((z + r + hg) / cell), 0, gw - 1);
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) fn(k * gw + j); };
  const cnt = (c) => { off[c + 1]++; }; for (let i = 0; i < N; i++) each(i, cnt);
  for (let c = 0; c < gw * gw; c++) off[c + 1] += off[c];
  const idx = new Uint32Array(off[gw * gw]), fill = off.slice(0, gw * gw);
  let cur = 0; const put = (c) => { idx[fill[c]++] = cur; }; for (cur = 0; cur < N; cur++) each(cur, put);
  return { N, d, off, idx, gw, cell, hg, sets, ms: performance.now() - t0 };      // ms: its build time (k85; the perf reviewer's budget: under 5 ms on the M1, else slice it)
}

/* ---- a step of the player's craft */
/* the bits that fly (burst options kept, not made a step): needles, and now and then a flake of bark */
const CANOP_NEEDLE = { speed: 1, life: 1.3, size: [0.014, 0.009], c0: [0.17, 0.2, 0.09], drag: 2.2, grav: G * 0.3, up: 0.25, jitter: 0.06, alpha: 0.95 }, CANOP_BARK = { ...CANOP_NEEDLE, c0: [0.32, 0.24, 0.13] };
const _cpM = new THREE.Matrix4(), _cpR = new THREE.Matrix4(), _cpT = new THREE.Matrix4(), _cpA = new V3(), _cpV = new V3();
function canopStep(dt) {
  const d = drone;
  canop.I = 0;
  const C = world.city && city.col && city.col.can; if (!C || d.state === 'held' || dt <= 0) { canop.snd = 0; canop.depth = 0; canopSwayStep(dt); return; }
  const t0 = performance.now();
  const o = city.off, px = d.pos.x - o.x, py = d.pos.y - o.y, pz = d.pos.z - o.z;
  const j = Math.floor((px + C.hg) / C.cell), k = Math.floor((pz + C.hg) / C.cell);
  let depth = 0, best = -1, bx = 0, bz = 0;
  if (j >= 0 && k >= 0 && j < C.gw && k < C.gw) {
    const D = C.d, R = craftR(), c = k * C.gw + j;
    for (let q = C.off[c], qe = C.off[c + 1]; q < qe; q++) {
      const i = C.idx[q] * 7, dx = px - D[i], dy = py - D[i + 1], dz = pz - D[i + 2], ex = D[i + 3] + R, ey = D[i + 4] + R;
      const q2 = (dx * dx + dz * dz) / (ex * ex) + dy * dy / (ey * ey); if (q2 >= 1) continue;
      const dep = 1 - Math.sqrt(q2); if (dep > depth) { depth = dep; best = C.idx[q]; bx = dx; bz = dz; }
    }
  }
  canop.depth = depth;
  if (depth > 0) {
    canop.steps++;
    const sp = d.vel.length(), car = isCar(), kd = Math.min(CANOP.KMAX, depth * (CANOP.KL + CANOP.KQ * Math.min(sp, CANOP.VCAP)));
    if (!car) { const e = Math.exp(-kd * dt); canop.lost += sp * (1 - e); d.vel.multiplyScalar(e); }               // the scooter's speed is its own (vF): it only rustles
    const I = clamp(depth * 1.6, 0, 1) * (0.25 + 0.75 * Math.min(1, sp / 4)); canop.I = I;
    if (!car && d.state === 'fly') { const a = CANOP.JOLT * I * dt; d.pr += rand(-1, 1) * a; d.rr += rand(-1, 1) * a; d.yawRate += rand(-1, 1) * a * 0.4; }
    if (typeof reduceMotion === 'undefined' || !reduceMotion) d.shake = Math.max(d.shake, CANOP.SHAKE * I);
    canop.emit += dt * CANOP.BITS * (LITE ? 0.5 : 1) * I;
    if (canop.emit >= 1) { const n = Math.min(6, canop.emit | 0); canop.emit -= n;
      _cpV.copy(d.vel).multiplyScalar(0.35);
      const B = Math.random() < 0.7 ? CANOP_NEEDLE : CANOP_BARK; B.speed = 0.5 + 0.12 * Math.min(sp, 9); burst(fxSmoke, d.pos, n, B);
      for (let m = 0; m < n; m++) { const s = ((fxSmoke.next - 1 - m) % fxSmoke.max + fxSmoke.max) % fxSmoke.max; fxSmoke.vel[s * 3] += _cpV.x; fxSmoke.vel[s * 3 + 1] += _cpV.y; fxSmoke.vel[s * 3 + 2] += _cpV.z; } }      // they leave with the craft's wake
    if (best >= 0) canopSwayKick(C, best, bx, bz, I, d.vel);
  }
  canop.snd = canop.I;
  canopSwayStep(dt);
  const ms = performance.now() - t0; canop.stepMs += ms; canop.n++;
}

/* ---- the crown brushed sways: a damped spring on an angle about a horizontal axis through the trunk's foot */
function canopSwayKick(C, i, dx, dz, I, vel) {
  if (!C.sets) return;
  let s = canop.sway.find((w) => w && w.C === C && w.i === i);
  if (!s) {
    const slot = canop.sway[0] === null ? 0 : canop.sway[1] === null ? 1 : (Math.abs(canop.sway[0].a) < Math.abs(canop.sway[1].a) ? 0 : 1);
    if (canop.sway[slot]) canopSwayEnd(slot);
    const D = C.d, set = C.sets[D[i * 7 + 5]]; if (!set) return;
    const si = D[i * 7 + 6], m0 = [new THREE.Matrix4(), new THREE.Matrix4()]; set.crowns.getMatrixAt(si, m0[0]); set.cores.getMatrixAt(si, m0[1]);
    s = canop.sway[slot] = { C, i, set, si, m0, a: 0, w: 0, ax: 0, az: 1, fx: D[i * 7], fy: D[i * 7 + 1] - D[i * 7 + 4] * 1.6, fz: D[i * 7 + 2] };
  }
  // pushed the way the craft goes, harder the deeper and faster
  const hx = vel.x, hz = vel.z, hl = Math.hypot(hx, hz);
  if (hl > 1e-3) { s.ax = hz / hl; s.az = -hx / hl; }                    // axis ⟂ to the travel, horizontal: the crown leans along it
  s.w += I * Math.min(hl, 9) * 0.02;
}
function canopSwayStep(dt) {
  const cur = world.city && city.col ? city.col.can : null;
  for (let k = 0; k < 2; k++) { const s = canop.sway[k]; if (!s) continue;
    if (s.C !== cur) { canopSwayEnd(k); continue; }                      // another district became the city: the crown is put back at once, nothing of the old district kept
    s.w += (-38 * s.a - 3.2 * s.w) * dt; s.a += s.w * dt; s.a = clamp(s.a, -0.12, 0.12);
    if (Math.abs(s.a) < 4e-4 && Math.abs(s.w) < 4e-3) { canopSwayEnd(k); continue; }
    _cpA.set(s.ax, 0, s.az); _cpR.makeRotationAxis(_cpA, s.a);
    _cpT.makeTranslation(s.fx, s.fy, s.fz).multiply(_cpR).multiply(_cpM.makeTranslation(-s.fx, -s.fy, -s.fz));
    canopSwaySet(s, _cpT); }
}
function canopSwaySet(s, M) {
  // one instance sent: three r180 merges the ranges, sends each with bufferSubData and clears them after the upload. Nothing else sets
  // needsUpdate on these instanceMatrix after the build; if something did while a range waits, only the range would be sent.
  for (let m = 0; m < 2; m++) { const mesh = m ? s.set.cores : s.set.crowns; _cpM.multiplyMatrices(M, s.m0[m]); mesh.setMatrixAt(s.si, _cpM);
    const A = mesh.instanceMatrix; if (A.addUpdateRange) A.addUpdateRange(s.si * 16, 16); A.needsUpdate = true; }
}
function canopSwayEnd(k) { const s = canop.sway[k]; if (!s) return; _cpT.identity(); canopSwaySet(s, _cpT); canop.sway[k] = null; }

queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { canop, CANOP, canopOn, canopStep, canopIndex }); });
