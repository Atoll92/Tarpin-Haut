/* ------------------------------------------------------------------ the acro mode, built as a quad is built (free; settings in 38-pro.js)
   What used to turn the sticks straight into angular accelerations is now a small quad made of its parts, stepped 480 times a second:
   - Four motors on the arms of an X frame (Betaflight's order and spin directions, props in). Each one is told an output by the mixer,
     its speed follows with a spool-up time and a limit on how fast it can change, and its thrust goes as the square of its speed
     (thrust ∝ ω²). The thrust falls as the air comes through the disc faster (climbing, a punch-out: the prop's pitch speed), rises a
     little in forward flight (translational lift) and close to the ground (ground effect, Cheeseman and Bennett), and turns rough and
     uneven when she sinks into her own wake (vortex ring, « prop wash »).
   - The torques: each motor's thrust on its arm (roll, pitch), the drag of each prop on the air and the reaction of its rotor speeding
     up or slowing down (yaw: why a yaw input snaps in at once and then holds), the gyroscopic coupling of the body (ω × Iω), the
     inertia of the body per axis.
   - The flight controller: Betaflight's rate PID with its own scalings (P 0.032029, I 0.244381, D 0.000529, the sum divided by 1000 into
     the mixer, limits 500 / 500 / 400), D on the gyro through a 100 Hz low-pass, I held back while the stick moves (iterm relax) and
     while the mixer is saturated, feedforward on the stick's speed, TPA on D past 1350 µs, and the mixer of Betaflight: air mode keeps
     the whole range of the PID at zero throttle, without it the motors clip at idle; when the corrections ask for more than the motors
     have, they are scaled down and the throttle gives way.
   - The air: drag of the body per axis (a flat plate from above, a small front), the drag of the spinning props in their own plane.
   - The pack: open-circuit voltage by state of charge, sag under current (internal resistance), the motors' top speed with it; a
     5-inch 1300 mAh lasts some three minutes of hard flying. Optional.
   - Three quads with real-world numbers: a 5-inch freestyle on 6S (650 g, 8.8 : 1), a 3-inch cinewhoop with a GoPro (450 g, 4.9 : 1),
     a 65 mm tiny whoop on 1S (21 g, 3.4 : 1). Sources of the orders of size: manufacturers' thrust tables for 2306 / 1804 / 0702 motors
     on those props, the usual weights of such builds, inertias summed from the weights of motors, pack and frame on their arms.
   - Real scale: the city is drawn at 1:4 and the rest of the game falls at 9.81 game units a second², four times a real metre's
     gravity there: in acro the quad is flown in metres (gravity, thrust, drag), so that she falls, climbs and carries her speed as a
     real one does in the streets of the model. A switch puts back the game's scale.
   - Arming from a switch of the radio (refused with the gas up, as Betaflight does), turtle mode when she lies upside down (a switch,
     or by itself: the roll or pitch stick flips her), light knocks that bounce and set her tumbling, hard ones that break her.
   Everything in SI units inside; the game's units at the edges (`acroU`). */
const ACRO = {
  RHO: 1.225, KP: 0.032029, KI: 0.244381, KD: 0.000529, KF: 0.00013754, MIX: 1000, LIM: { roll: 500, pitch: 500, yaw: 400 }, ILIM: 400, HZ: 480,
  AX: { roll: 'z', pitch: 'x', yaw: 'y' },
  // m kg; twr thrust / weight; arm m (motor's distance from each axis of the X); I kg m² about body x (pitch), y (yaw), z (roll); tau s (spool-up);
  // slew: the most a motor's speed can change, share of its top speed per second; kq: prop torque / thrust (m); jr: rotor inertia kg m²;
  // wmax rad/s at full output; vps m/s: the prop's pitch speed at full output; rp m: prop radius; cd: drag area Cd·A m² side, top, front;
  // ch: drag of the props in their plane, N per m/s at full output; pack: cells, mAh, internal resistance Ω, current at full output A
  QUADS: {
    '5': { name: '5 pouces freestyle · 6S · 650 g', m: 0.65, twr: 8.8, arm: 0.078, I: [0.0025, 0.0040, 0.0022], tau: 0.022, slew: 20, kq: 0.0115, jr: 9e-6, wmax: 3450, vps: 58, rp: 0.0635, cd: [0.012, 0.03, 0.010], ch: 0.2, cells: 6, mah: 1300, rint: 0.025, imax: 130 },
    '3': { name: '3 pouces cinewhoop · 4S · 450 g avec GoPro', m: 0.45, twr: 4.9, arm: 0.051, I: [0.0013, 0.0019, 0.0012], tau: 0.02, slew: 24, kq: 0.009, jr: 2.5e-6, wmax: 4200, vps: 34, rp: 0.038, cd: [0.018, 0.05, 0.016], ch: 0.35, cells: 4, mah: 850, rint: 0.04, imax: 60 },
    '65': { name: 'Tiny whoop 65 mm · 1S · 21 g', m: 0.021, twr: 3.4, arm: 0.023, I: [1.1e-5, 1.8e-5, 1.0e-5], tau: 0.015, slew: 30, kq: 0.0028, jr: 3e-8, wmax: 5750, vps: 18, rp: 0.0155, cd: [0.0012, 0.004, 0.0011], ch: 0.02, cells: 1, mah: 300, rint: 0.06, imax: 12 },
  },
  // the four motors in Betaflight's order: 1 rear right, 2 front right, 3 rear left, 4 front left; x right, z back (forward is -z); s +1 counter-clockwise from above
  MOT: [[1, 1, -1], [1, -1, 1], [-1, 1, 1], [-1, -1, -1]],
  LENS: { rect: 0, fpv: 0.24, fish: 0.55 },
};
const acro = {
  w: new V3(), thr: 0, r: [0, 0, 0, 0], c: [0, 0, 0, 0], wn: [0, 0, 0, 0], wt: [0, 0, 0, 0], wh: [0, 0, 0, 0], armed: true, block: false, turtle: false, sat: false, agl: 99, washS: 0,
  soc: 1, volt: 25.2, amp: 0, mah: 0, restT: 0, cost: 0,
  pid: { i: { roll: 0, pitch: 0, yaw: 0 }, dl: { roll: 0, pitch: 0, yaw: 0 }, gPrev: { roll: 0, pitch: 0, yaw: 0 }, s1: { roll: 0, pitch: 0, yaw: 0 }, s2: { roll: 0, pitch: 0, yaw: 0 }, sPrev: { roll: 0, pitch: 0, yaw: 0 }, relax: { roll: 0, pitch: 0, yaw: 0 }, sum: { roll: 0, pitch: 0, yaw: 0 } },
};
const _acOut = { roll: 0, pitch: 0, yaw: 0 }, _acSp = { roll: 0, pitch: 0, yaw: 0 }, _acMix = [0, 0, 0, 0];
const _acQ = new THREE.Quaternion(), _acQi = new THREE.Quaternion(), _acV = new V3(), _acW = new V3(), _acB = new V3(), _acT = new V3(), _acF = new V3();
const ACRO_VOC = [[0, 3.27], [0.05, 3.5], [0.1, 3.6], [0.2, 3.7], [0.4, 3.78], [0.6, 3.87], [0.8, 4.0], [0.9, 4.08], [1, 4.2]];
const _acC = { h: 0, q: null, kS: 0, kD: 0, kR: 0, kN: 0, kUp: 0, kDn: 0, vh: 1 };
const acroQuad = () => ACRO.QUADS[pro.cfg.quad] || ACRO.QUADS['5'];
/* metres in a game unit for the flight: the city's 4 in real scale, otherwise 1 (the game's own feel) */
const acroU = () => ((pro.cfg.reel || !freeRoam()) && world.city && city.col ? city.col.S : 1);      // a race is always flown at real scale: the boards compare like with like
/* open-circuit voltage of a LiPo cell by state of charge (a usual discharge curve at rest) */
function acroVoc(soc) { const P = ACRO_VOC, s = clamp(soc, 0, 1); for (let i = 1; i < P.length; i++) if (s <= P[i][0]) { const a = P[i - 1][0], va = P[i - 1][1], b = P[i][0], vb = P[i][1]; return va + (vb - va) * (s - a) / (b - a); } return 4.2; }
/* the motors' speed for an output: an ESC's duty against a loaded prop, a little under linear at the top; vf the pack's voltage against the reference */
const acroRpm = (c, vf) => vf * c * (1.15 - 0.15 * c);
const acroVf = () => (pro.cfg.batt ? clamp(acro.volt / (acroQuad().cells * 4.0), 0.3, 1.06) : 1);
/* the throttle that holds her up, level and still: what a sprung stick (keys, pad, touch, a DJI radio) gives at its centre */
function acroHover() {
  const C = pro.cfg, Q = acroQuad(), r = Math.sqrt(1 / Math.max(1.05, C.twr));
  const vf = C.batt ? clamp((Q.cells * acroVoc(acro.soc) - (Q.imax * r * r * r + 0.6 * Q.cells / 6) * Q.rint) / (Q.cells * 4.0), 0.3, 1.06) : 1;   // the pack as it sags at the hover's current
  const q = 1.3225 - 0.6 * r / vf, c = q > 0 ? (1.15 - Math.sqrt(q)) / 0.3 : 1; return clamp((c - C.idle) / (1 - C.idle), 0.02, 0.98); }
function acroReset() { const P = acro.pid; for (const a of PRO.AXES) P.i[a] = P.dl[a] = P.gPrev[a] = P.s1[a] = P.s2[a] = P.sPrev[a] = P.relax[a] = P.sum[a] = 0; acro.wn.fill(0); }
function acroNewPack() { const Q = acroQuad(); acro.soc = 1; acro.mah = 0; acro.amp = 0; acro.volt = Q.cells * 4.2; }
acroNewPack();

/* one tick of the game (1/120 s): the sticks, the switches, then the quad stepped at 480 Hz */
function acroFly(dt) {
  const t0 = performance.now(), d = drone, C = pro.cfg, Q = acroQuad(), u = acroU(), m = Q.m, Tmax = C.twr * m * G / 4;
  _up.set(0, 1, 0).applyQuaternion(d.quat);
  // gas: a radio's whole travel through its curve; a sprung stick has the hover at its centre
  const radio = pro.radio && pro.thr !== null, sprung = !radio || C.spring, it = radio ? pro.thr * 2 - 1 : input.throttle;
  let thr; if (!sprung) thr = proThr(pro.thr); else { const hv = acroHover(); thr = it >= 0 ? hv + (1 - hv) * it : hv * (1 + it); if (d.landed && it < 0.08) thr = 0; }
  const low = sprung ? it < 0.1 : pro.thr < 0.05; acro.thr = thr;
  // arming: from the radio's switch when one is assigned (refused while the gas is up), otherwise always armed
  const sw = typeof radioSw === 'function' ? radioSw('arm') : null;
  if (sw === null) { acro.armed = true; acro.block = false; } else if (!sw) { acro.armed = false; acro.block = false; } else if (!acro.armed) { if (low) { acro.armed = true; acro.block = false; } else acro.block = true; }
  const tsw = typeof radioSw === 'function' ? radioSw('turtle') : null, turtleOk = tsw === null ? !!C.turtle : tsw;
  // the height of the props over what is under her, in metres (ground effect)
  acro.agl = typeof ecranAlt === 'function' ? ecranAlt() * u : 99;
  // the battery & props between two flights: a fresh pack (and straight props) once she has sat still on the ground for four seconds
  if (d.landed && (thr < 0.05 || !acro.armed)) {
    acro.restT += dt;
    const hadBent = typeof realisme !== 'undefined' && realisme.bent > 0.05;
    if (acro.restT > 4 && (acro.soc < 0.97 || hadBent)) {
      const needPack = acro.soc < 0.97;
      if (needPack) acroNewPack();
      if (hadBent) realismeRepair();
      if (game.state === 'play') {
        if (C.batt && needPack && hadBent) toast('Batterie et hélices neuves');
        else if (C.batt && needPack) toast('Batterie neuve');
        else if (hadBent) toast('Hélices neuves');
      }
    }
  } else acro.restT = 0;
  // setpoints in degrees per second, as before (stick right / forward / right = negative body rates)
  const sp = _acSp; sp.roll = -proRate(input.roll, 'roll'); sp.pitch = -proRate(input.pitch, 'pitch'); sp.yaw = -proRate(input.yaw, 'yaw');
  const w = acro.w.set(d.pr, d.yawRate, d.rr), n = Math.max(1, Math.ceil(dt * ACRO.HZ - 1e-6)), h = dt / n;
  if (d.landed) {                                                                                       // on the ground: she rests on her feet, or on her back
    acroReset(); w.set(0, 0, 0); acro.turtle = false;
    const inv = _up.y < 0; _e.setFromQuaternion(d.quat, 'YXZ');
    if (inv && acro.armed && turtleOk && (Math.abs(input.roll) > 0.3 || Math.abs(input.pitch) > 0.3)) {          // turtle: two motors spun backwards roll her over
      acro.turtle = true; const ax = Math.abs(input.roll) >= Math.abs(input.pitch) ? _acV.set(0, 0, -Math.sign(input.roll)) : _acV.set(-Math.sign(input.pitch), 0, 0);
      d.quat.multiply(_acQ.setFromAxisAngle(ax, 5 * dt)).normalize();
    } else {
      _acQ.setFromEuler(_e.set(0, _e.y, inv ? Math.PI : 0, 'YXZ')); d.quat.slerp(_acQ, 1 - Math.exp(-8 * dt));
    }
    for (let i = 0; i < 4; i++) { const tgt = acro.armed && !acro.turtle ? acroRpm(C.idle + (1 - C.idle) * (inv ? 0 : thr), acroVf()) : 0; acro.r[i] += (tgt - acro.r[i]) * (1 - Math.exp(-dt / Q.tau)); }
    let T = 0; for (let i = 0; i < 4; i++) T += Tmax * acro.r[i] * acro.r[i]; if (inv) T = 0;
    d.thrust = T / m; _up.set(0, 1, 0).applyQuaternion(d.quat); d.vel.addScaledVector(_up, d.thrust * dt / u); d.vel.y -= G * dt / u;
  } else for (let s = 0; s < n; s++) acroStep(h, sp, thr, Tmax, u);
  d.pr = w.x; d.yawRate = w.y; d.rr = w.z;
  _e.setFromQuaternion(d.quat, 'YXZ'); d.pitch = _e.x; d.yaw = _e.y; d.roll = _e.z; _up.set(0, 1, 0).applyQuaternion(d.quat);
  acro.cost = acro.cost * 0.98 + (performance.now() - t0) * 0.02;
}

/* 1/480 s of flight: the flight controller, the mixer, the motors, the pack, the forces and torques */
function acroStep(h, sp, thr, Tmax, u) {
  const d = drone, C = pro.cfg, Q = acroQuad(), P = acro.pid, w = acro.w, m = Q.m, vf = acroVf();
  // cache per-step exponential filters & hover inflow speed (h is constant 1/480 except on dt changes)
  if (_acC.h !== h || _acC.q !== Q) {
    _acC.h = h; _acC.q = Q;
    _acC.kS = 1 - Math.exp(-2 * Math.PI * 35 * h); _acC.kD = 1 - Math.exp(-2 * Math.PI * 100 * h);
    _acC.kR = 1 - Math.exp(-2 * Math.PI * 15 * h); _acC.kN = 1 - Math.exp(-2 * Math.PI * 20 * h);
    _acC.kUp = 1 - Math.exp(-h / Q.tau); _acC.kDn = 1 - Math.exp(-h / (Q.tau * 1.3));
    _acC.vh = Math.sqrt(Math.max(0.01, m * G / 4) / (2 * ACRO.RHO * Math.PI * Q.rp * Q.rp));
  }
  const kS = _acC.kS, kD = _acC.kD, kR = _acC.kR;
  const tpa = 1 - (C.tpa[0] / 100) * clamp((thr - (C.tpa[1] - 1000) / 1000) / Math.max(0.05, 1 - (C.tpa[1] - 1000) / 1000), 0, 1);
  const out = _acOut;                                                       // no allocation in the 480 Hz loop
  for (const a of PRO.AXES) {
    const g = w[ACRO.AX[a]] / DEG, K = C.pid[a];
    P.s1[a] += (sp[a] - P.s1[a]) * kS; P.s2[a] += (P.s1[a] - P.s2[a]) * kS; const spS = P.s2[a], dsp = (spS - P.sPrev[a]) / h; P.sPrev[a] = spS;
    const e = spS - g; P.relax[a] += (spS - P.relax[a]) * kR; const relax = a === 'yaw' ? 1 : clamp(1 - Math.abs(spS - P.relax[a]) / 40, 0, 1);
    if (!acro.sat && acro.armed) P.i[a] = clamp(P.i[a] + ACRO.KI * K[1] * e * h * relax, -ACRO.ILIM, ACRO.ILIM);
    const dg = (g - P.gPrev[a]) / h; P.gPrev[a] = g; P.dl[a] += (dg - P.dl[a]) * kD;
    const sum = ACRO.KP * K[0] * e + P.i[a] - ACRO.KD * K[2] * P.dl[a] * tpa + ACRO.KF * C.ff[a] * dsp;
    out[a] = clamp(sum, -ACRO.LIM[a], ACRO.LIM[a]) / ACRO.MIX; P.sum[a] = out[a];
  }
  // the mixer (Betaflight's): corrections first, the throttle placed where they fit
  const mix = _acMix; let lo = 1e9, hi = -1e9;
  for (let i = 0; i < 4; i++) { const M = ACRO.MOT[i]; mix[i] = out.roll * M[0] - out.pitch * M[1] - out.yaw * M[2]; lo = Math.min(lo, mix[i]); hi = Math.max(hi, mix[i]); }
  let t = thr; const range = hi - lo; acro.sat = range > 1;
  if (range > 1) { for (let i = 0; i < 4; i++) mix[i] /= range; if (C.air) t = 0.5; lo /= range; hi /= range; }
  else if (C.air || t > 0.5) t = clamp(t, -lo, 1 - hi);
  // the motors: output -> speed (spool-up, slew limit, the pack's voltage), the yaw of their rotors speeding up
  let yawRotor = 0, cube = 0;
  for (let i = 0; i < 4; i++) {
    const c = acro.armed ? clamp(C.idle + (1 - C.idle) * (mix[i] + t), C.idle, 1) : 0, tgt = acroRpm(c, vf), r0 = acro.r[i]; acro.c[i] = c;
    let dr = (tgt - r0) * (tgt >= r0 ? _acC.kUp : _acC.kDn); dr = clamp(dr, -Q.slew * h, Q.slew * h); acro.r[i] = r0 + dr;
    yawRotor += -ACRO.MOT[i][2] * Q.jr * Q.wmax * dr / h; cube += acro.r[i] * acro.r[i] * acro.r[i];
  }
  // the pack
  if (C.batt) { const I = Q.imax * cube / 4 / Math.max(0.3, vf) + 0.6 * Q.cells / 6; acro.amp = I; acro.mah += I * h / 3.6; acro.soc = Math.max(0, 1 - acro.mah / Q.mah); acro.volt = Q.cells * acroVoc(acro.soc) - I * Q.rint; }
  else { acro.amp = 0; acro.volt = Q.cells * 4.0; }
  // the air seen from the body (m/s): x right, y up, z back
  _acQi.copy(d.quat).invert(); _acB.copy(d.vel).multiplyScalar(u).applyQuaternion(_acQi);
  const vAx = _acB.y, vPl = Math.hypot(_acB.x, _acB.z);
  // vortex ring: sinking along her thrust into her own wake, slowly enough across it
  const vh = _acC.vh, sink = -vAx / vh;
  const washS = acro.washS = C.wash * clamp((sink - 0.3) / 0.5, 0, 1) * clamp((2.4 - sink) / 0.9, 0, 1) * clamp(1 - vPl / (1.6 * vh), 0, 1);
  const kN = _acC.kN, ge = Math.min(1.3, 1 / (1 - Math.pow(Q.rp / (4 * Math.max(acro.agl, Q.rp * 0.6)), 2)));     // ground effect (Cheeseman and Bennett)
  let T = 0; const tq = _acT.set(0, yawRotor, 0);
  const bent = typeof realisme !== 'undefined' ? realisme.bent : 0, bentM = bent > 0.02 ? realisme.bentMot : -1;
  const bentVib = bentM >= 0 ? Math.sin(performance.now() * 0.21) * 0.06 * bent : 0;
  for (let i = 0; i < 4; i++) {
    const M = ACRO.MOT[i], r = acro.r[i], vp = Math.max(1, r * Q.vps);
    let k = vAx > 0 ? clamp(1 - vAx / (1.25 * vp), 0, 1) : 1 + Math.min(0.12, -vAx / vp * 0.3);                  // the blades unload as the air comes faster (a little past their pitch speed)
    k *= 1 + 0.08 * Math.min(1, vPl / (0.5 * vp));                                                                  // translational lift
    if (washS > 0) { if ((acro.wt[i] -= h) <= 0) { acro.wt[i] = 0.02 + Math.random() * 0.05; acro.wh[i] = Math.random(); } acro.wn[i] += (acro.wh[i] - acro.wn[i]) * kN; k *= 1 - washS * (0.1 + 0.45 * acro.wn[i]); } else acro.wn[i] *= 1 - kN;     // gusts of her own wake, a few hundredths of a second each, each prop its own
    if (i === bentM) k *= 1 - 0.14 * bent + bentVib;                                                                 // progressive bent-prop efficiency loss & flutter (72-realisme.js)
    const Ti = Tmax * r * r * k * Math.min(1.25, ge); T += Ti;
    tq.x += -M[1] * Q.arm * Ti; tq.z += M[0] * Q.arm * Ti; tq.y += -M[2] * Q.kq * Ti;
  }
  // the body turns: torques, a little air damping, ω × Iω
  const I = Q.I; _acW.set(w.x * I[0], w.y * I[1], w.z * I[2]); _acV.crossVectors(w, _acW);
  w.x += (tq.x - _acV.x - 0.02 * I[0] * w.x) / I[0] * h; w.y += (tq.y - _acV.y - 0.05 * I[1] * w.y) / I[1] * h; w.z += (tq.z - _acV.z - 0.02 * I[2] * w.z) / I[2] * h;
  const wl = w.length(); if (wl > 1e-9) d.quat.multiply(_acQ.setFromAxisAngle(_acV.copy(w).divideScalar(wl), wl * h)).normalize();
  // the forces: thrust, the drag of the body per axis, the drag of the props in their plane; then gravity
  const half = 0.5 * ACRO.RHO * C.drag, rm = (acro.r[0] + acro.r[1] + acro.r[2] + acro.r[3]) / 4;
  _acF.set(-half * Q.cd[0] * Math.abs(_acB.x) * _acB.x - Q.ch * rm * _acB.x, T - half * Q.cd[1] * Math.abs(_acB.y) * _acB.y, -half * Q.cd[2] * Math.abs(_acB.z) * _acB.z - Q.ch * rm * _acB.z).applyQuaternion(d.quat);
  d.vel.addScaledVector(_acF, h / (m * u)); d.vel.y -= G * h / u;
  d.thrust = T / m;
}

/* a knock in acro (called by the collision of updateDrone): light ones bounce and turn her, a prop strike sets her tumbling, a hard one breaks her */
function acroHit(n, vn) {
  const d = drone, C = pro.cfg, Q = acroQuad(), u = acroU(), imp = -vn * u;
  if (imp > C.solid) { d.vel.addScaledVector(n, -1.3 * vn); crashDrone(); return; }
  const e = imp < 1.5 ? 0.05 : imp < 4 ? 0.25 : 0.35;
  d.vel.addScaledVector(n, -(1 + e) * vn);
  _acT.copy(d.vel).addScaledVector(n, -d.vel.dot(n)); const vt = _acT.length() * u, jt = Math.min(vt, 0.35 * (1 + e) * imp);
  if (vt > 1e-4) d.vel.addScaledVector(_acT, -jt / vt);
  // the angular impulse of the rub at the edge of the frame, and of a prop that strikes
  if (vt > 1e-4) {
    _acV.copy(n).multiplyScalar(-Q.arm * 1.4); _acB.copy(_acT).multiplyScalar(-Q.m * jt / vt); _acW.crossVectors(_acV, _acB).applyQuaternion(_acQi.copy(d.quat).invert());
    _acW.set(_acW.x / Q.I[0], _acW.y / Q.I[1], _acW.z / Q.I[2]); const L = _acW.length(); if (L > 25) _acW.multiplyScalar(25 / L);
    d.pr += _acW.x; d.yawRate += _acW.y; d.rr += _acW.z;
  }
  if (imp > 2.5) { const k = Math.min(15, imp * 1.2); d.pr += rand(-1, 1) * k; d.rr += rand(-1, 1) * k; d.yawRate += rand(-1, 1) * k * 0.4; }
  if (imp > 1.1) { sfx.bump(clamp(imp / 2, 1, 5)); d.shake = Math.max(d.shake, Math.min(1, imp / 8)); }
  if (typeof realismeBentProp === 'function') realismeBentProp(imp);
}

/* the FPV camera of acro: a fixed lens (no field of view that breathes with speed), tilted up, shaken by knocks and bent-prop / propwash micro-jello */
function acroCam() {
  const C = pro.cfg, d = drone; setFov(clamp(2 * Math.atan(Math.tan(C.fov * DEG / 2) / (16 / 9)) / DEG, 30, 150));
  camera.quaternion.copy(d.quat).multiply(pro.tiltQ);
  if (d.shake > 0) camera.quaternion.multiply(_q.setFromEuler(_e.set(rand(-1, 1) * d.shake * 0.03, 0, rand(-1, 1) * d.shake * 0.05)));
  const j = !reduceMotion && typeof realisme !== 'undefined' ? realisme.jello : 0;
  if (j > 0.02) { const t = performance.now() * 0.17; camera.quaternion.multiply(_q.setFromEuler(_e.set(Math.sin(t * 1.13) * j * 0.0042, 0, Math.sin(t) * j * 0.0065))); }
  camera.position.copy(d.pos).addScaledVector(_up.set(0, 1, 0).applyQuaternion(d.quat), 0.03); camPos.copy(camera.position);
  return true;
}
/* the lens pass of the acro view: its distortion, no speed streaks or zoom blur, the clean picture of a digital link or the noise of analogue */
let acroDvrEl = null;
function acroLens(U, fpv) {
  const on = fpv && settings.mode === 'acro' && !isCar(), dvr = on && pro.cfg.look === 'dvr';
  if (on) { U.uK.value = ACRO.LENS[pro.cfg.lens] ?? 0.24; U.uBlur.value = 0; U.uSpeed.value = 0; U.uGrain.value = dvr ? 0.09 : 0.02; U.uCA.value = dvr ? 0.0035 : 0.0006; U.uVig.value = dvr ? 0.46 : 0.3; }
  if (!acroDvrEl && dvr) { const el = acroDvrEl = document.createElement('div'); el.id = 'acro-dvr'; el.setAttribute('aria-hidden', 'true'); $('view').insertAdjacentElement('afterend', el); }
  if (acroDvrEl) { if (acroDvrEl.hidden === dvr) acroDvrEl.hidden = !dvr; if (dvr) { acroDvrEl.style.opacity = (0.75 + Math.random() * 0.25).toFixed(2); acroDvrEl.style.backgroundPositionY = `${Math.floor(Math.random() * 3)}px`; } }
}
