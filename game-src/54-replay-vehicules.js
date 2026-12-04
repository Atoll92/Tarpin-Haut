/* ------------------------------------------------------------------ the vehicles in the replay (4 December 2026)
   The trams, the buses, the boats of the RTM, the cars of the traffic and the sails of the bay are simulations that move with the frame's
   time. The flight recorder (06-replay.js) kept the craft, its camera and the clock, not them: in a replay they went on running, so a pilot
   who had landed on the Ferry Boat stood on the water while the boat was elsewhere, and flew through a tram that had not been there.
   Now, five times a second (every VREC.every samples of the recorder), what is near the craft is written down, in 16-bit words:
   - a tram: its distance along its line's path (centimetres, two words) and whether it is shown (laid up at a terminus it is not);
   - a bus: its distance along its path (away between two runs it is not written, and not shown);
   - a boat of the RTM (all of them, the few there are): its distance along its route, its heading, its speed (its wake);
   - a car of the traffic, a sail of the bay: its place relative to the craft (VREC.r round it, a step of 650 m / 32 000) and its heading.
   In the replay the simulations stand still (their state is not touched, so the game goes on from where it was when the replay closes) and
   each vehicle is drawn where it was, between two records by its distance along its path (trams, buses, boats: they keep to their track)
   or in a straight line (cars, sails); a jump (a tram put back at the start of its line, a car taken off and put somewhere else) is not
   slid over. A vehicle not written down (further than VREC.r from the craft) is not drawn in the replay; the far sails stay where they are.
   Each record carries the recorder's time. Cost: about 26 MB an hour with 150 cars round the craft (8 bytes a car, 5 Hz), in blocks of 1 MB; nothing is allocated in a frame. */
const VREC = { every: 6, r: 600, blk: 1 << 19, span: 650 };
const vrec = { blocks: [], bi: 0, bo: 0, n: 0, fC: new Uint32Array(4096), fX: new Float32Array(4096), fZ: new Float32Array(4096), fT: new Float32Array(4096), q: 1, play: false, t: 0, due: false };
const VREC_SZ = [4, 3, 5, 4, 4];                                                // words an entry: tram, bus, boat, car, sail

function vrecClear() { vrec.n = 0; vrec.bi = 0; vrec.bo = 0; vrec.play = false; vrec.due = false; }
function vrecStart() { vrecClear(); vrec.q = 32000 * (city.col ? city.col.S : 1) / VREC.span; }
const vrecBytes = () => vrec.n ? (vrec.bi * VREC.blk + vrec.bo) * 2 : 0;
const vrecQ16 = (v) => (v > 32767 ? 32767 : v < -32767 ? -32767 : Math.round(v));
const vrecYaw = (a) => vrecQ16(Math.atan2(Math.sin(a), Math.cos(a)) * 10000);
/* room for a frame of at most `words` words: the next block when this one is full (blocks are kept and reused from one flight to the next) */
function vrecRoom(words) {
  const V = vrec; if (!V.blocks.length) { V.blocks.push(new Int16Array(VREC.blk)); V.bi = 0; V.bo = 0; }
  if (V.bo + words > VREC.blk) { V.bi++; V.bo = 0; if (!V.blocks[V.bi]) V.blocks.push(new Int16Array(VREC.blk)); }
  if (V.n >= V.fC.length) { const g = (a) => { const b = new a.constructor(a.length * 2); b.set(a); return b; }; V.fC = g(V.fC); V.fX = g(V.fX); V.fZ = g(V.fZ); V.fT = g(V.fT); }
  return V.blocks[V.bi];
}
/* recPush (06-replay.js) says when a record is due: every VREC.every samples. It is written at the start of the next frame, before the
   vehicles move (vrecFrame): their state is then the one of the recorder's clock rec.t, which is kept with it (fT). Written from inside the
   physics step it would be up to a frame ahead of the craft (the vehicles move at the start of a frame, the craft after them). */
function vrecPush(idx) { if (idx === 0) vrecStart(); if (idx % VREC.every === 0) vrec.due = true; }
function vrecWrite() {
  const V = vrec; V.due = false; if (V.n && rec.t <= V.fT[V.n - 1]) return;
  if (!world.city || world.cityId !== 'global' || !city.col) { vrecRoom(5); const A = V.blocks[V.bi]; V.fC[V.n] = V.bi * VREC.blk + V.bo; V.fX[V.n] = drone.pos.x; V.fZ[V.n] = drone.pos.z; V.fT[V.n] = rec.t; A.fill(0, V.bo, V.bo + 5); V.bo += 5; V.n++; return; }
  const S = city.col.S, r = VREC.r / S, r2 = r * r, px = drone.pos.x, pz = drone.pos.z, q = V.q;
  const nT = tram.flat ? tram.flat.length : 0, nB = bus.flat ? bus.flat.length : 0, nO = boats.list.length, nC = trafic.cars.length, nS = voiles.boats.length;
  const A = vrecRoom(5 + nT * 4 + nB * 3 + nO * 5 + nC * 4 + nS * 4), o0 = V.bo; let o = o0 + 5;
  V.fC[V.n] = V.bi * VREC.blk + o0; V.fX[V.n] = px; V.fZ[V.n] = pz; V.fT[V.n] = rec.t;
  let c0 = 0;
  for (let i = 0; i < nT; i++) {                                                // trams: id, s (cm, low and high words), shown
    const c = tram.flat[i], P = c.P, k = Math.min(P.n - 1, Math.max(0, Math.round(c.s / TRAM.step))), dx = P.X[k] - px, dz = P.Z[k] - pz; if (dx * dx + dz * dz > r2) continue;
    const s = Math.round(c.s * 100); A[o] = i; A[o + 1] = s & 0xffff; A[o + 2] = s >> 16; A[o + 3] = !c.end || c.wait > TRAM.lay - 8 ? 1 : 0; o += 4; c0++;
  }
  A[o0] = c0; c0 = 0;
  for (let i = 0; i < nB; i++) {                                                // buses: id, s
    const c = bus.flat[i]; if (c.away) continue; const P = c.P, k = Math.min(P.n - 1, Math.max(0, Math.round(c.s / TRAM.step))), dx = P.X[k] - px, dz = P.Z[k] - pz; if (dx * dx + dz * dz > r2) continue;
    const s = Math.round(c.s * 100); A[o] = i; A[o + 1] = s & 0xffff; A[o + 2] = s >> 16; o += 3; c0++;
  }
  A[o0 + 1] = c0; c0 = 0;
  for (let i = 0; i < nO; i++) {                                                // boats (all that are shown): id, s, heading, speed
    const b = boats.list[i]; if (!b.g.visible || b.yaw === null) continue;
    const s = Math.round(b.s * 100); A[o] = i; A[o + 1] = s & 0xffff; A[o + 2] = s >> 16; A[o + 3] = vrecYaw(b.yaw); A[o + 4] = vrecQ16(b.v * 1000); o += 5; c0++;
  }
  A[o0 + 2] = c0; c0 = 0;
  for (let i = 0; i < nC; i++) {                                                // cars: id, x and z from the craft, heading
    const c = trafic.cars[i]; if (!c.on || c.yaw === null) continue; const dx = c.x - px, dz = c.z - pz; if (dx * dx + dz * dz > r2) continue;
    A[o] = i; A[o + 1] = vrecQ16(dx * q); A[o + 2] = vrecQ16(dz * q); A[o + 3] = vrecYaw(c.yaw); o += 4; c0++;
  }
  A[o0 + 3] = c0; c0 = 0;
  if (nS) { const u = 1 / S, night = amb.on && AMBIANCES[amb.id] && AMBIANCES[amb.id].night > 0.5, storm = amb.on && AMBIANCES[amb.id] && AMBIANCES[amb.id].storm;
    for (let i = 0; i < nS; i++) {                                              // sails: id, x and z from the craft (game units), heading
      const b = voiles.boats[i]; if (!b.on || storm || (night && !b.motor)) continue; const dx = b.x * u - px, dz = b.z * u - pz; if (dx * dx + dz * dz > r2) continue;
      A[o] = i; A[o + 1] = vrecQ16(dx * q); A[o + 2] = vrecQ16(dz * q); A[o + 3] = vrecYaw(b.yaw); o += 4; c0++;
    } }
  A[o0 + 4] = c0; V.bo = o; V.n++;
}

/* ---- playback: each frame of the replay, before the vehicles are drawn (04-game.js), every vehicle gets where it was (fields r*) */
function vrecHideAll() {
  if (tram.flat) for (const c of tram.flat) c.rv = 0;
  if (bus.flat) for (const c of bus.flat) c.rv = 0;
  for (const b of boats.list) b.rv = 0;
  for (const c of trafic.cars) c.rv = 0;
  for (const b of voiles.boats) b.rv = 0;
}
function vrecFrame(dt) {
  const V = vrec; if (V.due && rec.on && game.state === 'play') vrecWrite();
  V.play = game.state === 'replay' && V.n > 0 && world.cityId === 'global'; if (!V.play) return;
  const t = clamp(rp.t + (rp.paused ? 0 : dt * rp.speed * rp.slow), 0, rp.dur), T = V.fT;      // the time the replay will show this frame (updateReplay runs after the vehicles)
  let j = Math.min(Math.max(0, V.n - 2), Math.floor(t * REC_HZ / VREC.every)); while (j > 0 && T[j] > t) j--; while (j < V.n - 2 && T[j + 1] <= t) j++;
  const j1 = Math.min(V.n - 1, j + 1), k = j1 > j && T[j1] > T[j] ? clamp((t - T[j]) / (T[j1] - T[j]), 0, 1) : 0;
  V.t = t; vrecHideAll();
  const ca = V.fC[j], cb = V.fC[j1], A = V.blocks[Math.floor(ca / VREC.blk)], B = V.blocks[Math.floor(cb / VREC.blk)]; let oa = ca % VREC.blk, ob = cb % VREC.blk;
  const ha = oa, hb = ob; oa += 5; ob += 5;
  for (let kind = 0; kind < 5; kind++) {
    const na = A[ha + kind], nb = B[hb + kind], sz = VREC_SZ[kind];
    let m = 0;
    for (let i = 0; i < na; i++) {
      const p = oa + i * sz, id = A[p];
      while (m < nb && B[ob + m * sz] < id) m++;
      if (m < nb && B[ob + m * sz] === id) vrecSet(kind, id, A, p, B, ob + m * sz, k, j, j1); else vrecSet(kind, id, A, p, A, p, 0, j, j);
    }
    m = 0;                                                                      // written down in the next record only (a car just put on its street): shown there at once, not a fifth of a second late
    for (let i = 0; i < nb; i++) {
      const q = ob + i * sz, id = B[q];
      while (m < na && A[oa + m * sz] < id) m++;
      if (m >= na || A[oa + m * sz] !== id) vrecSet(kind, id, B, q, B, q, 0, j1, j1);
    }
    oa += na * sz; ob += nb * sz;
  }
}
const vrecS = (A, p) => ((A[p + 2] << 16) | (A[p + 1] & 0xffff)) / 100;
function vrecAng(a, b, k) { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; }
function vrecSet(kind, id, A, p, B, q, k, ja, jb) {
  const V = vrec;
  if (kind <= 2) {                                                              // along a path
    const sa = vrecS(A, p), sb = vrecS(B, q), jump = Math.abs(sb - sa) > (kind === 2 ? 5 : 8), kk = jump ? (k < 0.5 ? 0 : 1) : k, s = sa + (sb - sa) * kk;
    if (kind === 0) { const c = tram.flat && tram.flat[id]; if (!c) return; c.rs = s; c.rv = (kk < 0.5 ? A[p + 3] : B[q + 3]) ? 1 : 2; }       // rv 2: written down but laid up, not shown
    else if (kind === 1) { const c = bus.flat && bus.flat[id]; if (!c) return; c.rs = s; c.rv = 1; }
    else { const b = boats.list[id]; if (!b) return; b.rs = s; b.rv = 1; b.ryaw = vrecAng(A[p + 3] / 10000, B[q + 3] / 10000, kk); b.rsp = (A[p + 4] + (B[q + 4] - A[p + 4]) * kk) / 1000; }
    return;
  }
  const iq = 1 / V.q, xa = V.fX[ja] + A[p + 1] * iq, za = V.fZ[ja] + A[p + 2] * iq, xb = V.fX[jb] + B[q + 1] * iq, zb = V.fZ[jb] + B[q + 2] * iq;
  const S = city.col ? city.col.S : 1, jump = Math.hypot(xb - xa, zb - za) * S > 10, kk = jump ? (k < 0.5 ? 0 : 1) : k;
  const o = kind === 3 ? trafic.cars[id] : voiles.boats[id]; if (!o) return;
  const ya = A[p + 3] / 10000, yb = B[q + 3] / 10000; o.rx = xa + (xb - xa) * kk; o.rz = za + (zb - za) * kk; o.ryaw = vrecAng(ya, yb, kk); o.rv = 1;
  if (kind === 3 && !jump && kk > 0 && kk < 1) {                                // a car through a turn: a cubic along its headings at both ends rather than the chord (a fifth of a second of a junction's curve)
    const L = Math.hypot(xb - xa, zb - za), ax = Math.cos(ya), az = -Math.sin(ya), bx = Math.cos(yb), bz = -Math.sin(yb);
    if (L > 1e-5 && (ax * (xb - xa) + az * (zb - za)) > 0.3 * L && (bx * (xb - xa) + bz * (zb - za)) > 0.3 * L) {
      const t = kk, t2 = t * t, t3 = t2 * t, h10 = (t3 - 2 * t2 + t) * L, h11 = (t3 - t2) * L, h01 = -2 * t3 + 3 * t2;
      o.rx = xa + (xb - xa) * h01 + ax * h10 + bx * h11; o.rz = za + (zb - za) * h01 + az * h10 + bz * h11;
    }
  }
}
/* the cars in the replay: drawn where they were, nothing of the simulation touched (31-trafic.js calls this instead of its own loop) */
function vrecTrafic() {
  const T = trafic, cars = T.cars;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i]; if (!c.rv) { traficPut(i, _tr0); continue; }
    const g = traficGround(traficDi(c.rx, c.rz)); if (!g) { traficPut(i, _tr0); continue; }
    const y = g[0].groundAt(c.rx - g[1].x, c.rz - g[1].z) + g[1].y; _fm.compose(_fp.set(c.rx, y, c.rz), _fq.setFromEuler(_fe.set(0, c.ryaw, 0)), _fs); traficPut(i, _fm);
  }
  for (const b of T.boxes) { b.min[1] = -9999; b.max[1] = -9998; }
  for (const m of T.mod || [T.body, T.cabin, T.wheel]) m.instanceMatrix.needsUpdate = true;
}
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { vrec, VREC, vrecBytes, vrecFrame, vrecWrite, tram, bus, boats, trafic, voiles }); });
