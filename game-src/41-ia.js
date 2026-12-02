/* ------------------------------------------------------------------ AI rivals: drones that race the course beside the pilot
   In a race over a city (a circuit of one's own, one received by link, or the level's own course), up to three AI drones take the start
   beside the pilot and set off when the pilot leaves the ground. Each leaves a trail of its colour, three seconds long, so its line reads.
   They fly the same airframe as the assisted drone (same attitude dynamics, thrust, drag, collisions, crash at the same impact), steered by
   an autopilot: a route through the gates planned once (straight where the way is clear, round the buildings AND trees/poles along the streets
   otherwise, over roofs and canopies as a last resort), plus live forward obstacle avoidance and turn braking. */
const IA = {
  COL: [0x27e1ff, 0xff3df0, 0xb6ff3a], CSS: ['#27e1ff', '#ff3df0', '#b6ff3a'], NAME: ['Cyan', 'Magenta', 'Citron'], ME: 0xff7a1a,
  LVL: { facile: { vmax: 4.4, tilt: 0.62, fr: 'facile' }, moyen: { vmax: 5.8, tilt: 0.74, fr: 'moyen' }, fort: { vmax: 7.4, tilt: 0.86, fr: 'fort' } },
  PACE: [1, 0.95, 0.9], R: 0.13, CLR: 0.30, TRAIL_S: 3,
  DEF: [0.48, 0.14, 1.15, 7.5, 3.8, 0.92], SIG: [0.22, 0.07, 0.32, 2.2, 1.1, 0.12], LO: [0.22, 0, 0.2, 2.0, 1.2, 0.50], HI: [1.8, 0.5, 1.8, 16, 7, 1],
  GENS: 6, POP: 8,
};
const ia = { n: clamp(+store.get('drone-bureau-ia-n') || 0, 0, 3), lvl: IA.LVL[store.get('drone-bureau-ia-niveau')] ? store.get('drone-bureau-ia-niveau') : 'moyen',
  bots: [], route: null, key: '', train: null, trainTxt: '', started: false, group: new THREE.Group(), trails: [], me: null };
scene.add(ia.group);
const _iaE = new THREE.Euler(0, 0, 0, 'YXZ'), _iaU = new V3(), _iaT = new V3(), _iaD = new V3(), _iaA = new V3(), _iaV = new V3(), _iaW = new V3(), _iaP = new V3();
const iaWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const iaOn = () => ia.n > 0 && !!world.city && circOk() && !freeRoam() && !livOn() && settings.craft === 'quad' && world.gates.length > 0;
const iaStoreKey = () => `drone-bureau-ia-v2-${world.cityId}-${ia.key}-${ia.lvl}`;
function iaParams() { try { const s = JSON.parse(store.get(iaStoreKey()) || 'null'); if (s && Array.isArray(s.p) && s.p.length === 6) return s; } catch { /* none kept */ } return null; }

/* ---- the route: avoids roofs, walls, tree canopies, trunks and street furniture */
const _iaC = new V3(), iaNop = () => {};
function iaSolid(x, y, z, c) { _iaC.set(x, y, z); collideSphere(_iaC, c, iaNop); return _iaC.x !== x || _iaC.y !== y || _iaC.z !== z; }
function iaFree(a, b, c) {
  const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.12));
  for (let i = 0; i <= n; i++) { const t = i / n; if (iaSolid(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, c)) return false; }
  return true;
}
function iaSpot(g, t) {
  const ux = t.z, uz = -t.x, l = Math.hypot(ux, uz) || 1;
  for (const r of [0, 0.1, 0.18, 0.26, 0.33]) for (let k = 0; k < (r ? 8 : 1); k++) {
    const a = k * Math.PI / 4, x = g.pos.x + ux / l * Math.cos(a) * r, y = g.pos.y + Math.sin(a) * r, z = g.pos.z + uz / l * Math.cos(a) * r;
    if (!iaSolid(x, y, z, 0.18)) return new V3(x, y, z);
  }
  return g.pos.clone();
}
function iaGrid(A, B, h) {
  const pad = 16, sx = Math.abs(A.x - B.x) + 2 * pad, sz = Math.abs(A.z - B.z) + 2 * pad, cs = Math.max(0.38, Math.max(sx, sz) / 220);
  const x0 = Math.min(A.x, B.x) - pad, z0 = Math.min(A.z, B.z) - pad, nx = Math.ceil(sx / cs) + 1, nz = Math.ceil(sz / cs) + 1, N = nx * nz, e = Math.min(0.26, cs * 0.65);
  const blk = new Uint8Array(N), pen = new Uint8Array(N);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * cs, z = z0 + k * cs;
    const s = Math.max(citySurf(x, z), citySurf(x + e, z), citySurf(x - e, z), citySurf(x, z + e), citySurf(x, z - e));
    // Check both building surfaces AND 3D colliders (tree canopies, trunks, lamp posts)
    const hit3d = s > h - 0.35 || iaSolid(x, h, z, 0.26) || iaSolid(x, h + 0.32, z, 0.22);
    blk[k * nx + i] = hit3d ? 1 : 0;
  }
  // Soft clearance halo around buildings & trees so paths stay in open street lanes
  for (let k = 1; k < nz - 1; k++) for (let i = 1; i < nx - 1; i++) {
    if (blk[k * nx + i]) continue;
    if (blk[k * nx + i - 1] || blk[k * nx + i + 1] || blk[(k - 1) * nx + i] || blk[(k + 1) * nx + i]) pen[k * nx + i] = 1;
  }
  const cell = (p) => clamp(Math.round((p.z - z0) / cs), 0, nz - 1) * nx + clamp(Math.round((p.x - x0) / cs), 0, nx - 1);
  const s0 = cell(A), s1 = cell(B); blk[s0] = 0; blk[s1] = 0;
  const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), hk = [], hv = [];
  const hpush = (f, v) => { let i = hk.length; hk.push(f); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= f) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = f; hv[i] = v; };
  const hpop = () => { const v = hv[0], lk = hk.pop(), lv = hv.pop(); if (hk.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hk.length) break; if (c + 1 < hk.length && hk[c + 1] < hk[c]) c++; if (hk[c] >= lk) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = lk; hv[i] = lv; } return v; };
  const tx = s1 % nx, tz = (s1 / nx) | 0, heur = (c) => { const dx = Math.abs(c % nx - tx), dz = Math.abs(((c / nx) | 0) - tz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  g[s0] = 0; hpush(heur(s0), s0); let found = false;
  while (hk.length) {
    const c = hpop(); if (done[c]) continue; done[c] = 1; if (c === s1) { found = true; break; }
    const ci = c % nx, ck = (c / nx) | 0;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      if (!di && !dk) continue; const i = ci + di, k = ck + dk; if (i < 0 || k < 0 || i >= nx || k >= nz) continue; const q = k * nx + i;
      if (blk[q] || done[q] || (di && dk && (blk[ck * nx + i] || blk[k * nx + ci]))) continue;
      const ng = g[c] + (di && dk ? 1.414 : 1) + (pen[q] ? 0.85 : 0);
      if (ng < g[q]) { g[q] = ng; from[q] = c; hpush(ng + heur(q), q); }
    }
  }
  if (!found) return null;
  const cells = []; for (let c = s1; c >= 0; c = from[c]) cells.push(c); cells.reverse();
  const out = []; let pd = -1;
  for (let j = 1; j < cells.length - 1; j++) { const d = cells[j + 1] - cells[j]; if (d !== pd) out.push(new V3(x0 + (cells[j] % nx) * cs, h, z0 + ((cells[j] / nx) | 0) * cs)); pd = d; }
  return out;
}
function iaLeg(A, B) {
  if (iaFree(A, B, IA.CLR)) return [B.clone()];
  let h = Math.max(A.y, B.y);
  for (let k = 0; k < 6; k++, h += 2) {
    const mid = iaGrid(A, B, h); if (!mid) continue;
    const P = [A, ...(A.y < h - 0.05 ? [new V3(A.x, h, A.z)] : []), ...mid, ...(B.y < h - 0.05 ? [new V3(B.x, h, B.z)] : []), B], out = [];
    for (let i = 0; i < P.length - 1;) {
      let j = P.length - 1;
      while (j > i + 1 && !iaFree(P[i], P[j], IA.CLR)) j--;
      out.push(P[j].clone());
      i = j;
    }
    return out;
  }
  // Over roofs & tree crowns fallback: lift above both surfaces AND 3D canopy colliders
  let top = Math.max(A.y, B.y); const n = Math.max(4, Math.ceil(A.distanceTo(B) / 0.45));
  for (let i = 0; i <= n; i++) {
    const px = lerp(A.x, B.x, i / n), pz = lerp(A.z, B.z, i / n);
    top = Math.max(top, citySurf(px, pz) + 1.2);
    for (let step = 0; step < 16 && iaSolid(px, top, pz, 0.32); step++) top += 0.5;
  }
  return [new V3(A.x, top, A.z), new V3(B.x, top, B.z), B.clone()];
}
function iaKey() { const s = world.spawn.pos, parts = [s.x, s.y, s.z].map((v) => v.toFixed(1)); for (const g of world.gates) parts.push(g.pos.x.toFixed(1), g.pos.y.toFixed(1), g.pos.z.toFixed(1));
  let h = 2166136261; for (const ch of parts.join(',')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0).toString(36); }
function iaBuildRoute() {
  const S = world.spawn.pos, pts = [new V3(S.x, S.y + 0.65, S.z)], gateK = [], gates = world.gates.map((g) => ({ pos: g.pos.clone(), n: g.n.clone(), r: g.r }));
  for (const g of gates) {
    const prev = pts[pts.length - 1], t = g.n.clone(); if (t.dot(_iaV.copy(g.pos).sub(prev)) < 0) t.negate();
    const c = iaSpot(g, t), pre = c.clone().addScaledVector(t, -0.75), post = c.clone().addScaledVector(t, 0.75);
    const useP = iaFree(pre, c, 0.18) && prev.distanceTo(c) > 1.2;
    pts.push(...iaLeg(prev, useP ? pre : c)); if (useP) pts.push(c); gateK.push(pts.length - 1);
    if (iaFree(c, post, 0.18)) pts.push(post);
  }
  for (let i = pts.length - 1; i > 0; i--) if (pts[i].distanceTo(pts[i - 1]) < 0.05) { pts.splice(i, 1); for (let k = 0; k < gateK.length; k++) if (gateK[k] >= i) gateK[k]--; }
  const n = pts.length, s = new Float32Array(n), dir = [], len = new Float32Array(n), th = new Float32Array(n);
  for (let i = 0; i < n - 1; i++) { const d = pts[i + 1].clone().sub(pts[i]); len[i] = d.length(); dir.push(d.multiplyScalar(1 / Math.max(1e-6, len[i]))); s[i + 1] = s[i] + len[i]; }
  dir.push(dir[n - 2] ? dir[n - 2].clone() : new V3(0, 0, -1));
  for (let i = 1; i < n - 1; i++) th[i] = Math.acos(clamp(dir[i - 1].dot(dir[i]), -1, 1));
  const gt = gateK.map((k) => (k > 0 ? dir[k - 1] : dir[k]).clone());
  return { pts, s, dir, len, th, n, gateK, gates, gt, total: s[n - 1] };
}
function iaAt(R, s, out) {
  if (s >= R.total) return out.copy(R.pts[R.n - 1]).addScaledVector(R.dir[R.n - 1], s - R.total);
  let lo = 0, hi = R.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R.s[m] <= s) lo = m; else hi = m; }
  return out.copy(R.pts[lo]).addScaledVector(R.dir[lo], Math.max(0, s - R.s[lo]));
}

/* ---- one AI drone: assisted flight dynamics + live obstacle/tree avoidance & gate recovery */
function iaBot(i, sim) {
  const b = { i, sim, pos: new V3(), vel: new V3(), prev: new V3(), quat: new THREE.Quaternion(), pitch: 0, roll: 0, pr: 0, rr: 0, yaw: 0, yawRate: 0, thrust: 0,
    state: 'fly', ct: 0, seg: 0, s: 0, next: 0, stuck: 0, crashes: 0, legCrashes: 0, altBoost: 0, reenter: false, time: 0, t: 0, p: IA.DEF, vmax: 5.8, tilt: 0.74, landed: true, mesh: null, trail: null, rpm: 0 };
  b.hit = (n) => {
    const vn = b.vel.dot(n);
    if (vn >= 0) return;
    if (b.state !== 'fly') { b.vel.addScaledVector(n, -1.35 * vn); return; }
    b.vel.addScaledVector(n, -1.35 * vn);
    if (-vn > 6.2) iaCrash(b);
    else if (-vn > 1.1) { b.pr += rand(-0.6, 0.6) * -vn; b.rr += rand(-0.6, 0.6) * -vn; }
  };
  return b;
}
function iaPlace(b, p, yaw, ground) {
  b.pos.copy(p); b.prev.copy(p); b.vel.set(0, 0, 0); b.gT = b.t; b.pitch = b.roll = b.pr = b.rr = b.yawRate = 0; b.yaw = yaw; b.thrust = ground ? 0 : G; b.landed = !!ground;
  b.quat.setFromEuler(_iaE.set(0, yaw, 0)); b.state = 'fly'; b.stuck = 0; b.reenter = false;
}
function iaCrash(b) { b.why = 'hit'; b.state = 'crash'; b.ct = 1.1; b.crashes++; b.legCrashes++; b.thrust = 0; }
function iaRespawn(b, R) {
  const k = b.next > 0 ? R.gateK[b.next - 1] : 0, d = R.dir[Math.min(k, R.n - 1)];
  b.altBoost = Math.min(2.4, b.legCrashes * 0.9);
  const spawnPos = R.pts[k].clone();
  if (b.altBoost > 0) {
    spawnPos.y += b.altBoost * 0.5;
    for (let step = 0; step < 6 && iaSolid(spawnPos.x, spawnPos.y, spawnPos.z, 0.25); step++) spawnPos.y += 0.45;
  }
  iaPlace(b, spawnPos, Math.atan2(-d.x, -d.z), false);
  b.seg = Math.min(k, R.n - 2); b.s = R.s[k];
}
function iaStep(b, R, h) {
  const P = b.pos, V = b.vel; b.t += h;
  if (b.state === 'crash') { V.y -= G * h; V.multiplyScalar(1 - 0.4 * h); P.addScaledVector(V, h); collideSphere(P, IA.R, b.hit); b.pitch += 9 * h; b.roll += 6 * h; b.quat.setFromEuler(_iaE.set(b.pitch, b.yaw, b.roll)); if ((b.ct -= h) <= 0) iaRespawn(b, R); return; }
  if (b.state === 'done') { V.multiplyScalar(1 - Math.min(1, 2.5 * h)); P.addScaledVector(V, h); collideSphere(P, IA.R, b.hit); return; }

  // Progress along route segments
  let bd = Infinity, bk = b.seg, bs = b.s;
  for (let k = b.seg; k < Math.min(R.n - 1, b.seg + 8); k++) {
    const a = R.pts[k], t = clamp(_iaV.copy(P).sub(a).dot(R.dir[k]), 0, R.len[k]);
    _iaW.copy(a).addScaledVector(R.dir[k], t);
    const d2 = _iaW.distanceToSquared(P);
    if (d2 < bd) { bd = d2; bk = k; bs = R.s[k] + t; }
  }
  b.seg = bk; if (bs > b.s) b.s = bs;
  b.stuck = V.lengthSq() < 0.12 ? b.stuck + h : 0;
  const legT = b.next < R.gates.length ? 14 + 3.2 * (R.s[R.gateK[b.next]] - (b.next ? R.s[R.gateK[b.next - 1]] : 0)) / b.vmax : 1e9;
  if (b.stuck > 2.2 || bd > 25 || b.t - b.gT > legT) {
    b.why = b.stuck > 2.2 ? 'stuck' : bd > 25 ? 'lost' : 'slow';
    b.crashes++; b.legCrashes++;
    iaRespawn(b, R);
    return;
  }

  const gs = b.next < R.gates.length ? R.s[R.gateK[b.next]] : Infinity;
  const p = b.p, spd = V.length();
  let missedGate = false;

  // Clean recovery if the bot overshot the current gate hoop
  if (gs < Infinity) {
    const g = R.gates[b.next], gt = R.gt[b.next];
    const pastPlane = _iaV.copy(P).sub(g.pos).dot(gt);
    if (b.reenter || (pastPlane > 0.35 && P.distanceTo(g.pos) > g.r * 0.65)) {
      b.reenter = true;
      missedGate = true;
      _iaT.copy(g.pos).addScaledVector(gt, -1.4);
      if (pastPlane < -0.5) b.reenter = false;
    }
  }

  if (!missedGate) {
    iaAt(R, Math.min(b.s + p[0] + p[1] * spd, gs + 0.35), _iaT);
    if (b.altBoost > 0 && gs < Infinity && P.distanceTo(R.gates[b.next].pos) > 1.8) {
      _iaT.y += b.altBoost;
    }
  }

  // Live forward collision probe (avoids trees, lamp posts and wall corners before impact)
  _iaD.copy(_iaT).sub(P);
  const dl0 = _iaD.length();
  if (dl0 > 0.15) {
    _iaD.multiplyScalar(1 / dl0);
    const probeDist = clamp(0.65 + spd * 0.25, 0.7, 2.0);
    if (iaSolid(P.x + _iaD.x * probeDist, P.y + _iaD.y * probeDist, P.z + _iaD.z * probeDist, 0.26)) {
      // Pick clearest lateral or upward escape vector
      const rx = -_iaD.z, rz = _iaD.x, rl = Math.hypot(rx, rz) || 1;
      const nx = rx / rl, nz = rz / rl;
      const clearL = !iaSolid(P.x + (_iaD.x + nx * 0.9) * probeDist, P.y + 0.2, P.z + (_iaD.z + nz * 0.9) * probeDist, 0.25);
      const clearR = !iaSolid(P.x + (_iaD.x - nx * 0.9) * probeDist, P.y + 0.2, P.z + (_iaD.z - nz * 0.9) * probeDist, 0.25);
      if (clearL) { _iaT.x += nx * 1.4; _iaT.z += nz * 1.4; _iaT.y += 0.35; }
      else if (clearR) { _iaT.x -= nx * 1.4; _iaT.z -= nz * 1.4; _iaT.y += 0.35; }
      else { _iaT.y += 1.6; }
    }
  }

  // Speed regulated by upcoming corner angles & braking distance
  const vm = b.vmax * p[5];
  let vl = missedGate ? Math.min(vm, 3.2) : vm;
  for (let k = b.seg + 1; k < R.n - 1 && R.s[k] - b.s < 40; k++) {
    const vc = Math.max(0.85, vm * clamp(1 - p[2] * R.th[k] / Math.PI, 0.18, 1));
    vl = Math.min(vl, Math.sqrt(vc * vc + 2 * p[3] * Math.max(0, R.s[k] - b.s)));
  }

  _iaD.copy(_iaT).sub(P);
  const dl = _iaD.length();
  if (dl > 1e-4) _iaD.multiplyScalar(vl / dl);
  _iaA.copy(_iaD).sub(V).multiplyScalar(p[4]).addScaledVector(V, 0.3 + 0.1 * spd);
  _iaA.y = clamp(_iaA.y, -8, 11.5);
  const gy = G + _iaA.y, ah = Math.hypot(_iaA.x, _iaA.z), am = gy * Math.tan(b.tilt);
  if (ah > am) { _iaA.x *= am / ah; _iaA.z *= am / ah; }

  const hv = Math.hypot(_iaD.x, _iaD.z);
  b.yawRate = damp(b.yawRate, hv > 0.4 ? clamp(iaWrap(Math.atan2(-_iaD.x, -_iaD.z) - b.yaw) * 4, -3.5, 3.5) : 0, 12, h);
  b.yaw += b.yawRate * h;
  const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw), af = -_iaA.x * sy - _iaA.z * cy, ar = _iaA.x * cy - _iaA.z * sy;
  const tp = -Math.atan2(af, gy), tr = -Math.atan2(ar, gy);
  b.pr += ((tp - b.pitch) * 210 - b.pr * 27) * h; b.pitch += b.pr * h;
  b.rr += ((tr - b.roll) * 210 - b.rr * 27) * h; b.roll += b.rr * h;
  b.quat.setFromEuler(_iaE.set(b.pitch, b.yaw, b.roll));
  _iaU.set(0, 1, 0).applyQuaternion(b.quat);
  b.thrust = damp(b.thrust, clamp(gy / Math.max(0.5, _iaU.y), 0, 27), 20, h);
  b.landed = false;
  V.addScaledVector(_iaU, b.thrust * h);
  V.y -= G * h;
  V.addScaledVector(V, -(0.3 + 0.1 * spd) * h);
  b.prev.copy(P);
  P.addScaledVector(V, h);
  collideSphere(P, IA.R, b.hit);

  const g = R.gates[b.next]; if (!g || b.state !== 'fly') return;
  const s0 = _iaV.copy(b.prev).sub(g.pos).dot(g.n), s1 = _iaP.copy(P).sub(g.pos).dot(g.n);
  if (s0 * s1 <= 0 && Math.abs(s0 - s1) > 1e-6) {
    _iaV.copy(b.prev).lerp(P, s0 / (s0 - s1));
    if (_iaV.distanceTo(g.pos) < g.r * 0.98) {
      b.next++;
      b.gT = b.t;
      b.legCrashes = 0;
      b.altBoost = 0;
      b.reenter = false;
      if (b.next >= R.gates.length) { b.state = 'done'; b.time = b.t; }
    }
  }
}

/* ---- self-play: simulated laps, nothing drawn, fast convergence */
function iaLap(R, p, L) {
  const b = iaBot(0, true); b.p = p; b.vmax = L.vmax; b.tilt = L.tilt; const d = R.dir[0]; iaPlace(b, R.pts[0], Math.atan2(-d.x, -d.z), false);
  return { b, limit: 28 + R.total / 0.9 };
}
function* iaTrainGen(R, lvl) {
  const L = IA.LVL[lvl], kept = iaParams(), seeds = Object.values(IA.LVL).map((o) => [...IA.DEF.slice(0, 5), Math.min(1, o.vmax / L.vmax)]); let sig = IA.SIG.slice(), best = null, laps = 0, total = IA.GENS * IA.POP;
  for (const k of Object.keys(IA.LVL)) { try { const o = JSON.parse(store.get(`drone-bureau-ia-v2-${world.cityId}-${ia.key}-${k}`) || 'null'); if (o && o.p && o.p.length === 6) seeds.push([...o.p.slice(0, 5), clamp(o.p[5] * IA.LVL[k].vmax / L.vmax, IA.LO[5], 1)]); } catch { /* none */ } }
  let mu = (kept ? kept.p : seeds[seeds.length - 1]).slice();
  const cost = (b, lim) => (b.state === 'done' ? b.time : lim + 200 + (R.gates.length - b.next) * 20) + 6 * b.crashes;
  for (let gen = 0; gen < IA.GENS; gen++) {
    const tried = [];
    for (let j = 0; j < IA.POP; j++) {
      const p = j === 0 ? mu.slice() : gen === 0 && j < seeds.length + 1 ? seeds[j - 1].slice() : mu.map((m, k) => clamp(m + sig[k] * (Math.random() + Math.random() + Math.random() - 1.5) * 1.3, IA.LO[k], IA.HI[k]));
      const { b, limit } = iaLap(R, p, L); let n = 0;
      while (b.state !== 'done' && b.t < limit) { iaStep(b, R, STEP); if (++n % 450 === 0) yield; }
      const c = cost(b, limit); tried.push([c, p, b]); laps++; ia.trainTxt = `Les rivaux apprennent ce parcours : tour d'essai ${laps}/${total}`; iaUi();
      if (!best || c < best.c) best = { c, p: p.slice(), t: b.state === 'done' ? b.time : 0, crashes: b.crashes };
    }
    tried.sort((a, b) => a[0] - b[0]); const top = tried.slice(0, 3);
    mu = mu.map((_, k) => top.reduce((a, e) => a + e[1][k], 0) / top.length);
    sig = sig.map((s, k) => Math.max(IA.SIG[k] * 0.15, Math.sqrt(top.reduce((a, e) => a + (e[1][k] - mu[k]) ** 2, 0) / top.length) * 1.2 + s * 0.2));
  }
  if (best && best.t > 0 && (!kept || best.c < kept.c)) store.set(iaStoreKey(), JSON.stringify({ p: best.p.map((v) => +v.toFixed(3)), c: +best.c.toFixed(2), t: +best.t.toFixed(2) }));
  const k = iaParams(); ia.trainTxt = k ? `Rivaux entraînés sur ce parcours · meilleur tour d'essai ${fmt(k.t)}` : 'Les rivaux courront avec leurs réglages optimisés';
  for (const b of ia.bots) b.p = k ? k.p : IA.DEF;
  return best;
}

/* ---- what is seen: the drones in their colours, and their trails */
function iaMesh(i) {
  const src = drone.quadG, cl = src.clone(true), a = [], c = []; src.traverse((o) => a.push(o)); cl.traverse((o) => c.push(o));
  const col = IA.COL[i], mats = new Map();
  cl.traverse((o) => { if (o.isPointLight) o.visible = false; if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0xff7a1a) { if (!mats.has(o.material)) { const m = o.material.clone(); m.color.setHex(col); m.emissive = new THREE.Color(col); m.emissiveIntensity = 0.6; mats.set(o.material, m); } o.material = mats.get(o.material); } });
  const props = drone.props.map((p) => ({ blade: c[a.indexOf(p.blade)], dir: p.dir }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.006, 6, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.03; cl.add(ring);
  cl.visible = true; const g = new THREE.Group(); g.add(cl); g.userData.props = props; return g;
}
function iaTrail(col) {
  const N = 180, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 2 * 3), al = new Float32Array(N * 2), side = new Float32Array(N * 2), idx = [];
  for (let i = 0; i < N; i++) { side[2 * i] = -1; side[2 * i + 1] = 1; } for (let i = 0; i < N - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aA', new THREE.BufferAttribute(al, 1)); geo.setAttribute('aS', new THREE.BufferAttribute(side, 1)); geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(col) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute float aA; attribute float aS; varying float vA; varying float vS; void main(){ vA = aA; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uCol; varying float vA; varying float vS; void main(){ float e = 1.0 - vS * vS; float a = vA * e; gl_FragColor = vec4(uCol * (0.6 + 1.6 * a) + vec3(0.7) * a * a * e, a); }' });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.userData.noAO = true; ia.group.add(mesh);
  return { mesh, N, pts: [], ts: [] };
}
function iaTrailPush(T, p, now) { const L = T.pts.length; if (!L || T.pts[L - 1].distanceToSquared(p) > 0.0009) { T.pts.push(p.clone()); T.ts.push(now); } while (T.pts.length > T.N || (T.ts.length && now - T.ts[0] > IA.TRAIL_S)) { T.pts.shift(); T.ts.shift(); } }
function iaTrailDraw(T, now) {
  const P = T.pts, n = P.length, pos = T.mesh.geometry.attributes.position.array, al = T.mesh.geometry.attributes.aA.array; T.mesh.visible = n > 1;
  for (let i = 0; i < T.N; i++) {
    const j = Math.min(i, n - 1); if (j < 0) break; const p = P[j], a = P[Math.max(0, j - 1)], b = P[Math.min(n - 1, j + 1)];
    _iaD.copy(b).sub(a); _iaV.copy(camera.position).sub(p); _iaW.crossVectors(_iaD, _iaV); const l = _iaW.length();
    const u = n > 1 ? j / (n - 1) : 0, age = clamp((now - T.ts[j]) / IA.TRAIL_S, 0, 1), w = (0.018 + 0.07 * u) * (i < n ? 1 : 0);
    if (l > 1e-6) _iaW.multiplyScalar(w / l); else _iaW.set(0, 0, 0);
    pos.set([p.x - _iaW.x, p.y - _iaW.y, p.z - _iaW.z, p.x + _iaW.x, p.y + _iaW.y, p.z + _iaW.z], i * 6);
    const k = i < n ? Math.pow(1 - age, 1.6) * 0.95 : 0; al[2 * i] = k; al[2 * i + 1] = k;
  }
  T.mesh.geometry.attributes.position.needsUpdate = true; T.mesh.geometry.attributes.aA.needsUpdate = true;
}
function iaTrailClear(T) { if (T) { T.pts.length = 0; T.ts.length = 0; T.mesh.visible = false; } }

/* ---- the race */
function iaClear() { for (const b of ia.bots) { if (b.mesh) { ia.group.remove(b.mesh); } } ia.bots = []; for (const T of ia.trails) { T.mesh.geometry.dispose(); T.mesh.material.dispose(); ia.group.remove(T.mesh); } ia.trails = []; if (ia.me) { ia.me.mesh.geometry.dispose(); ia.me.mesh.material.dispose(); ia.group.remove(ia.me.mesh); ia.me = null; } }
function iaPrepare() {
  ia.started = false;
  if (!iaOn()) { iaClear(); ia.route = null; $('osd-ia').hidden = true; iaUi(); return; }
  const key = iaKey(); if (key !== ia.key || !ia.route) { ia.key = key; ia.train = null; ia.route = iaBuildRoute(); }
  if (ia.bots.length !== ia.n) { iaClear(); for (let i = 0; i < ia.n; i++) { const b = iaBot(i, false); b.mesh = iaMesh(i); ia.group.add(b.mesh); b.trail = iaTrail(IA.COL[i]); ia.trails.push(b.trail); ia.bots.push(b); } ia.me = iaTrail(IA.ME); }
  const L = IA.LVL[ia.lvl], kept = iaParams(), S = world.spawn, rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw), bx = Math.sin(S.yaw), bz = Math.cos(S.yaw), OFF = [[-0.7, 0.3], [0.7, 0.3], [0, 1.2]];
  ia.bots.forEach((b, i) => {
    let x = S.pos.x + rx * OFF[i][0] + bx * OFF[i][1], z = S.pos.z + rz * OFF[i][0] + bz * OFF[i][1];
    if (pointBlocked(x, world.groundAt(x, z) + 0.3, z)) { x = S.pos.x + bx * (1 + i * 0.6); z = S.pos.z + bz * (1 + i * 0.6); }
    iaPlace(b, _iaV.set(x, world.groundAt(x, z) + IA.R, z), S.yaw, true);
    b.seg = 0; b.s = 0; b.next = 0; b.crashes = 0; b.legCrashes = 0; b.altBoost = 0; b.time = 0; b.t = b.gT = 0;
    b.p = kept ? kept.p : IA.DEF; b.vmax = L.vmax * IA.PACE[i]; b.tilt = L.tilt; iaTrailClear(b.trail);
  });
  iaTrailClear(ia.me);
  if (!kept && !ia.train) { ia.train = iaTrainGen(ia.route, ia.lvl); ia.trainTxt = 'Les rivaux apprennent ce parcours…'; }
  else if (kept && !ia.train) ia.trainTxt = `Rivaux entraînés sur ce parcours · meilleur tour d'essai ${fmt(kept.t)}`;
  iaUi();
}
function iaTick(h) {
  if (!ia.route || !ia.bots.length) return;
  if (!ia.started) { if (!game.running) return; ia.started = true; for (const b of ia.bots) b.t = b.gT = 0; }
  for (const b of ia.bots) iaStep(b, ia.route, h);
}
function iaPlace1() {
  const R = ia.route; if (!R) return [1, 1];
  const me = game.next * 1e4 - (world.gates[game.next] ? drone.pos.distanceTo(world.gates[game.next].pos) : 0);
  let ahead = 0; for (const b of ia.bots) { const v = b.state === 'done' ? 1e9 - b.time : b.next * 1e4 - (R.gates[b.next] ? b.pos.distanceTo(R.gates[b.next].pos) : 0); if (v > me) ahead++; }
  return [ahead + 1, ia.bots.length + 1];
}
function iaFrame(dt) {
  if (ia.train) { const t0 = performance.now(), budget = game.state === 'play' ? 2 : 8; while (performance.now() - t0 < budget) { if (ia.train.next().done) { ia.train = null; iaUi(); break; } } }
  const show = !!ia.route && ia.bots.length > 0 && game.state !== 'replay' && iaOn(); ia.group.visible = show; if (!show) { $('osd-ia').hidden = true; return; }
  if (game.state === 'play') ia.clock = (ia.clock || 0) + dt; const now = ia.clock || 0;
  for (const b of ia.bots) {
    b.mesh.position.copy(b.pos); b.mesh.quaternion.copy(b.quat);
    b.rpm = damp(b.rpm, b.state === 'fly' ? (b.landed ? 14 : 34 + b.thrust * 5) : 6, 6, dt); for (const p of b.mesh.userData.props) if (p.blade) p.blade.rotation.y += p.dir * b.rpm * dt;
    if (game.state === 'play' && ia.started && b.state !== 'crash') iaTrailPush(b.trail, b.pos, now); iaTrailDraw(b.trail, now);
  }
  if (game.state === 'play' && ia.started && drone.state === 'fly') iaTrailPush(ia.me, drone.pos, now); if (ia.me) { ia.me.mesh.visible = viewOf() !== 'fpv'; iaTrailDraw(ia.me, now); if (viewOf() === 'fpv') ia.me.mesh.visible = false; }
  const el = $('osd-ia'); el.hidden = game.state !== 'play';
  if (!el.hidden && (osd.iaT = (osd.iaT || 0) - dt) <= 0) { osd.iaT = 0.2; const [k, n] = iaPlace1();
    el.innerHTML = `Position <b>${k}</b>/${n} ` + ia.bots.map((b) => `<i style="color:${IA.CSS[b.i]}">${b.state === 'done' ? '✓' : b.state === 'crash' ? '✕' : '●'}</i>`).join(''); }
}
function iaResult() {
  if (!ia.bots.length || !ia.route || !ia.started) return;
  const rows = [{ name: 'Vous', t: game.time }, ...ia.bots.map((b) => ({ name: IA.NAME[b.i], t: b.state === 'done' ? b.time : Infinity }))].sort((a, b) => a.t - b.t);
  const k = rows.findIndex((r) => r.name === 'Vous') + 1, beat = rows.filter((r) => r.name !== 'Vous' && r.t < game.time);
  $('res-detail').textContent += ` · ${k === 1 ? 'Premier' : k + 'e'} sur ${rows.length} contre les rivaux${beat.length ? ' (' + beat.map((r) => `${r.name} ${fmt(r.t)}`).join(', ') + ')' : ''}`;
  if (k === 1) $('res-medal').textContent = 'Victoire contre les rivaux';
}

/* ---- the menu */
function iaUi() {
  const n = $('ia-n'), l = $('ia-lvl'), t = $('ia-txt'); if (!n) return;
  n.textContent = `Rivaux IA : ${ia.n ? ia.n : 'aucun'}`; n.setAttribute('aria-pressed', String(ia.n > 0)); l.hidden = !ia.n; l.textContent = `Niveau : ${IA.LVL[ia.lvl].fr}`;
  let txt = '';
  if (ia.n) txt = !world.city || !circOk() ? '' : freeRoam() ? 'Les rivaux courent en mode Course : votre circuit ou celui du niveau' : livOn() ? 'Pas de rivaux pendant une livraison' : settings.craft !== 'quad' ? 'Les rivaux sont des drones : prenez le drone pour les affronter' : ia.trainTxt;
  t.hidden = !txt; t.textContent = txt;
}
function iaSetN(v) { ia.n = v; store.set('drone-bureau-ia-n', String(v)); if (game.state !== 'play') iaPrepare(); else iaUi(); }
function iaSetLvl(v) { ia.lvl = v; store.set('drone-bureau-ia-niveau', v); ia.train = null; if (game.state !== 'play') iaPrepare(); else iaUi(); }
$('ia-n').addEventListener('click', () => iaSetN((ia.n + 1) % 4));
$('ia-lvl').addEventListener('click', () => { const ks = Object.keys(IA.LVL); iaSetLvl(ks[(ks.indexOf(ia.lvl) + 1) % ks.length]); });
