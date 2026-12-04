/* ------------------------------------------------------------------ AI rivals: drones that race the course beside the pilot
   In a race over a city (a circuit of one's own, one received by link, or the level's own course), up to three AI drones take the start
   beside the pilot and set off when the pilot leaves the ground. Each leaves a trail of its colour, three seconds long, so its line reads.
   They fly the same airframe as the assisted drone (same attitude dynamics, thrust, drag, collisions, crash at the same impact), steered by
   an autopilot: a route through the gates (straight where the way is clear, round the buildings along the streets otherwise, over the roofs
   as a last resort; planned again where districts of the level are built during the race), followed with a lookahead point and a speed limited by the turns ahead and the braking it takes to make them.
   The six numbers of that autopilot are learnt for each course by self-play: simulated laps, no drawing, the best tried around the best so far
   (a cross-entropy search), a crash costing six seconds; the result is kept on the device for that course and level. */
const IA = {
  COL: [0x27e1ff, 0xff3df0, 0xb6ff3a], CSS: ['#27e1ff', '#ff3df0', '#b6ff3a'], NAME: ['Cyan', 'Magenta', 'Citron'], ME: 0xff7a1a,
  LVL: { facile: { vmax: 4.2, tilt: 0.6, fr: 'facile' }, moyen: { vmax: 5.6, tilt: 0.72, fr: 'moyen' }, fort: { vmax: 7.4, tilt: 0.86, fr: 'fort' } },
  PACE: [1, 0.95, 0.9], R: 0.13, CLR: 0.22, TRAIL_S: 3,
  DEF: [0.55, 0.16, 0.9, 6, 3.2, 1], SIG: [0.25, 0.08, 0.35, 2.5, 1.2, 0.15], LO: [0.2, 0, 0.1, 1.5, 1, 0.45], HI: [2, 0.6, 1.8, 16, 7, 1],     // lookahead, lookahead per m/s, corner bite, braking, speed gain, share of the top speed used
  GENS: 10, POP: 10,
  SYNC: 150, BUDGET: 3,         // SYNC: units of the way planned at once before the start, the rest by the job; BUDGET: milliseconds a frame for the job in a race
};
const ia = { n: clamp(+store.get('drone-bureau-ia-n') || 0, 0, 3), lvl: IA.LVL[store.get('drone-bureau-ia-niveau')] ? store.get('drone-bureau-ia-niveau') : 'moyen',
  bots: [], route: null, key: '', train: null, trainTxt: '', started: false, group: new THREE.Group(), trails: [], me: null,
  rec: { data: null, n: 0, bots: 0 }, job: null, splices: [], dl: Infinity, colSeen: null,
  stats: { jobs: 0, routes: 0, adopt: 0, splices: 0, ms: 0, legs: 0, maxMs: 0 } };
scene.add(ia.group);
const IA_STATES = ['fly', 'crash', 'done'], IA_RS = 11;
const _iaE = new THREE.Euler(0, 0, 0, 'YXZ'), _iaU = new V3(), _iaT = new V3(), _iaD = new V3(), _iaA = new V3(), _iaV = new V3(), _iaW = new V3();
const _iaQ1 = new THREE.Quaternion(), _iaQ2 = new THREE.Quaternion();
const iaWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const iaOn = () => ia.n > 0 && !!world.city && circOk() && !freeRoam() && !livOn() && settings.craft === 'quad' && world.gates.length > 0;
const iaStoreKey = () => `drone-bureau-ia-${world.cityId}-${ia.key}-${ia.lvl}`;
function iaParams() { try { const s = JSON.parse(store.get(iaStoreKey()) || 'null'); if (s && Array.isArray(s.p) && s.p.length === 6) return s; } catch { /* none kept */ } return null; }

/* ---- the route */
/* Over a level of several districts (Marseille global) the ground, roofs and walls are known only where a district is built: the active one
   and the neighbours built round the pilot (20-districts.js), which is not where the rivals are when they fly ahead or behind. So the planner
   and the rivals look up the district under each point and test it against that district's own grids (`iaCollide`: city.col and city.off
   swapped for the call), whichever is active. Where the district is not built nothing is known: the point counts as free, a rival flying
   there is stopped by nothing (« ghost »: no one sees it, it keeps to its line), and a leg planned through it is « blind » (its districts
   noted in leg.unk); it is planned again, a few milliseconds a frame, once one of them is built (iaFrame, iaPlanG). The walls that close the
   built area (`edge`, 20-districts.js) are not for rivals. A level of one district keeps the plain collisions. */
const _iaC = new V3(), iaNop = () => {}, IA_OUT = { j: -1, col: null };
const iaZ = { sig: null, list: null, lv: null };
let iaUnk = null;                                                          // the districts not built that the leg being planned asked about
function iaZones() {                                                       // the districts' rectangles, with the grids of those built
  const L = dist.list; iaZ.lv = L; if (!L || !world.city) { iaZ.list = null; iaZ.sig = null; return; }
  let sig = ''; for (let i = 0; i < L.length; i++) sig += i === dist.cur ? 'A' : L[i].state ? '1' : '0';
  if (sig === iaZ.sig && iaZ.list) return; iaZ.sig = sig; iaZ.list = [];
  L.forEach((d, i) => { const col = i === dist.cur ? city.col : d.state ? d.state.col : null, off = i === dist.cur ? city.off.clone() : d.state ? d.state.off : null;
    for (const r of districtRects(d, i)) iaZ.list.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3], j: i, col, off }); });
}
const iaBuilt = (j) => !!dist.list && !!dist.list[j] && (j === dist.cur || !!dist.list[j].state);
function iaHere(x, z) { if (iaZ.lv !== dist.list) iaZones(); const Z = iaZ.list; if (!Z) return null; for (let i = 0; i < Z.length; i++) { const q = Z[i]; if (x >= q.x0 && x < q.x1 && z >= q.z0 && z < q.z1) return q; } return IA_OUT; }
const iaGhostAt = (x, z) => { const q = iaHere(x, z); return !!q && !q.col && q.j >= 0; };
function iaCollide(p, r, onHit) {                                          // collideSphere for a rival: -1, or the district not built where it is
  const q = iaHere(p.x, p.z); if (!q) { collideSphere(p, r, onHit); return -1; }
  const cs = world.colliders;
  for (let i = 0; i < cs.length; i++) { const c = cs[i]; if (c.edge) continue; if (c.obb) sphereObb(p, r, c, onHit); else { const a = c.min, b = c.max; sphereBox(p, r, a[0], a[1], a[2], b[0], b[1], b[2], onHit); } }
  if (!q.col) { if (q.j >= 0) return q.j; cityCollide(p, r, onHit); return -1; }          // outside every district: the active one's grids, as before
  if (q.col === city.col) { cityCollide(p, r, onHit); return -1; }
  const c0 = city.col, o0 = city.off; city.col = q.col; city.off = q.off; cityCollide(p, r, onHit); city.col = c0; city.off = o0; return -1;
}
function iaSurf(x, z) {                                                    // citySurf in the district under the point; nothing where it is not built
  const q = iaHere(x, z); if (!q || q === IA_OUT || q.col === city.col) return citySurf(x, z);
  if (!q.col) { if (iaUnk) iaUnk.add(q.j); return -1e9; }
  const c0 = city.col, o0 = city.off; city.col = q.col; city.off = q.off; const s = citySurf(x, z); city.col = c0; city.off = o0; return s;
}
function iaSolid(x, y, z, c) {                                             // roofs, ground, trees, lamp posts: whatever the craft would hit
  _iaC.set(x, y, z); const u = iaCollide(_iaC, c, iaNop); if (u >= 0 && iaUnk) iaUnk.add(u);
  return Math.abs(_iaC.x - x) + Math.abs(_iaC.y - y) + Math.abs(_iaC.z - z) > 1e-7;      // not an exact compare: a district away from the origin gives its point back off by a rounding
}
/* The planner runs as generators that yield once the frame's budget is spent (ia.dl, a time of performance.now), so that a long plan is spread
   over frames; iaRun drives one to its end at once. */
const iaLate = () => performance.now() > ia.dl;
function iaRun(gen, unk = null) { const d0 = ia.dl, u0 = iaUnk; ia.dl = Infinity; iaUnk = unk; try { let r; while (!(r = gen.next()).done); return r.value; } finally { ia.dl = d0; iaUnk = u0; } }
function* iaFreeG(a, b, c) {                                               // a segment with room round it
  const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.12));
  for (let i = 0; i <= n; i++) { if ((i & 31) === 31 && iaLate()) yield; const t = i / n; if (iaSolid(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, c)) return false; }
  return true;
}
const iaFree = (a, b, c) => iaRun(iaFreeG(a, b, c), iaUnk);
function iaSpot(g, t) {                                                    // where to go through a gate: its centre, or the nearest clear point inside its hoop
  const ux = t.z, uz = -t.x, l = Math.hypot(ux, uz) || 1;
  for (const r of [0, 0.1, 0.18, 0.26, 0.33]) for (let k = 0; k < (r ? 8 : 1); k++) { const a = k * Math.PI / 4, x = g.pos.x + ux / l * Math.cos(a) * r, y = g.pos.y + Math.sin(a) * r, z = g.pos.z + uz / l * Math.cos(a) * r; if (!iaSolid(x, y, z, 0.15)) return new V3(x, y, z); }
  return g.pos.clone();
}
function* iaGridG(A, B, h) {                                               // the streets at height h between two points: A* over the roofs that stand lower
  const pad = 14, sx = Math.abs(A.x - B.x) + 2 * pad, sz = Math.abs(A.z - B.z) + 2 * pad, cs = Math.max(0.4, Math.max(sx, sz) / 240);
  const x0 = Math.min(A.x, B.x) - pad, z0 = Math.min(A.z, B.z) - pad, nx = Math.ceil(sx / cs) + 1, nz = Math.ceil(sz / cs) + 1, N = nx * nz, e = Math.min(0.25, cs * 0.6);
  const blk = new Uint8Array(N);
  for (let k = 0; k < nz; k++) { if (k && iaLate()) yield; for (let i = 0; i < nx; i++) { const x = x0 + i * cs, z = z0 + k * cs;
    const s = Math.max(iaSurf(x, z), iaSurf(x + e, z), iaSurf(x - e, z), iaSurf(x, z + e), iaSurf(x, z - e)); blk[k * nx + i] = s > h - 0.3 ? 1 : 0; } }
  const cell = (p) => clamp(Math.round((p.z - z0) / cs), 0, nz - 1) * nx + clamp(Math.round((p.x - x0) / cs), 0, nx - 1);
  const s0 = cell(A), s1 = cell(B); blk[s0] = 0; blk[s1] = 0;
  const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), hk = [], hv = [];
  const hpush = (f, v) => { let i = hk.length; hk.push(f); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= f) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = f; hv[i] = v; };
  const hpop = () => { const v = hv[0], lk = hk.pop(), lv = hv.pop(); if (hk.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hk.length) break; if (c + 1 < hk.length && hk[c + 1] < hk[c]) c++; if (hk[c] >= lk) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = lk; hv[i] = lv; } return v; };
  const tx = s1 % nx, tz = (s1 / nx) | 0, heur = (c) => { const dx = Math.abs(c % nx - tx), dz = Math.abs(((c / nx) | 0) - tz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  g[s0] = 0; hpush(heur(s0), s0); let found = false, pops = 0;
  while (hk.length) {
    if ((++pops & 2047) === 0 && iaLate()) yield;
    const c = hpop(); if (done[c]) continue; done[c] = 1; if (c === s1) { found = true; break; }
    const ci = c % nx, ck = (c / nx) | 0;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      if (!di && !dk) continue; const i = ci + di, k = ck + dk; if (i < 0 || k < 0 || i >= nx || k >= nz) continue; const q = k * nx + i;
      if (blk[q] || done[q] || (di && dk && (blk[ck * nx + i] || blk[k * nx + ci]))) continue;
      const ng = g[c] + (di && dk ? 1.414 : 1); if (ng < g[q]) { g[q] = ng; from[q] = c; hpush(ng + heur(q), q); }
    }
  }
  if (!found) return null;
  const cells = []; for (let c = s1; c >= 0; c = from[c]) cells.push(c); cells.reverse();
  const out = []; let pd = -1;
  for (let j = 1; j < cells.length - 1; j++) { const d = cells[j + 1] - cells[j]; if (d !== pd) out.push(new V3(x0 + (cells[j] % nx) * cs, h, z0 + ((cells[j] / nx) | 0) * cs)); pd = d; }
  return out;
}
function* iaLegG(A, B) {                                                   // the points after A that lead to B
  if (yield* iaFreeG(A, B, IA.CLR)) return [B.clone()];
  let h = Math.max(A.y, B.y);
  for (let k = 0; k < 5; k++, h += 2) {
    const mid = yield* iaGridG(A, B, h); if (!mid) continue;
    const P = [A, ...(A.y < h - 0.05 ? [new V3(A.x, h, A.z)] : []), ...mid, ...(B.y < h - 0.05 ? [new V3(B.x, h, B.z)] : []), B], out = [];
    for (let i = 0; i < P.length - 1;) { let j = P.length - 1; while (j > i + 1 && !(yield* iaFreeG(P[i], P[j], IA.CLR))) j--; out.push(P[j].clone()); i = j; }
    return out;
  }
  let top = Math.max(A.y, B.y); const n = Math.ceil(A.distanceTo(B) / 0.5);                                   // over the roofs
  for (let i = 0; i <= n; i++) top = Math.max(top, iaSurf(lerp(A.x, B.x, i / n), lerp(A.z, B.z, i / n)) + 1.2);
  return [new V3(A.x, top, A.z), new V3(B.x, top, B.z), B.clone()];
}
const iaLeg = (A, B) => iaRun(iaLegG(A, B), iaUnk);
function* iaGateLegG(prev, g, job) {                                       // one leg: from prev through gate g, and the districts it could not see
  const unk = new Set(); iaUnk = unk; if (job) job.unk = unk;
  const t = g.n.clone(); if (t.dot(_iaV.copy(g.pos).sub(prev)) < 0) t.negate();
  const c = iaSpot(g, t), pre = c.clone().addScaledVector(t, -0.7), post = c.clone().addScaledVector(t, 0.7), useP = (yield* iaFreeG(pre, c, 0.15)) && prev.distanceTo(c) > 1.2;
  const pts = yield* iaLegG(prev, useP ? pre : c); if (useP) pts.push(c); const gk = pts.length - 1;
  if (yield* iaFreeG(c, post, 0.15)) pts.push(post);
  return { A: prev.clone(), pts, gk, unk: [...unk], todo: false };
}
function iaKey() { const s = world.spawn.pos, parts = [world.cityId, ...[s.x, s.y, s.z].map((v) => v.toFixed(1))];      // the course (start and gates), not its obstacles: the route is planned again as they come
  for (const g of world.gates) parts.push(g.pos.x.toFixed(1), g.pos.y.toFixed(1), g.pos.z.toFixed(1));
  let h = 2166136261; for (const ch of parts.join(',')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0).toString(36); }
function iaAssemble(S, legs, gates) {                                      // a start and its legs: the route the autopilot reads
  const pts = [S], gateK = [];
  for (const L of legs) L.pts.forEach((p, k) => { if (p.distanceTo(pts[pts.length - 1]) >= 0.05) pts.push(p); if (k === L.gk) gateK.push(pts.length - 1); });
  const n = pts.length, s = new Float32Array(n), dir = [], len = new Float32Array(n), th = new Float32Array(n);
  for (let i = 0; i < n - 1; i++) { const d = pts[i + 1].clone().sub(pts[i]); len[i] = d.length(); dir.push(d.multiplyScalar(1 / Math.max(1e-6, len[i]))); s[i + 1] = s[i] + len[i]; }
  dir.push(dir[n - 2] ? dir[n - 2].clone() : new V3(0, 0, -1));
  for (let i = 1; i < n - 1; i++) th[i] = Math.acos(clamp(dir[i - 1].dot(dir[i]), -1, 1));
  const gt = gateK.map((k) => (k > 0 ? dir[k - 1] : dir[k]).clone());
  return { pts, s, dir, len, th, n, gateK, gates, gt, total: s[n - 1], legs, blind: legs.some((L) => L.unk.length > 0), todo: legs.some((L) => L.todo) };
}
const iaLegTodo = (prev, g) => ({ A: prev.clone(), pts: [g.pos.clone()], gk: 0, unk: [], todo: true });            // not planned yet: the job plans it before a rival gets there
const iaLegEnd = (L) => L.pts[L.pts.length - 1];
/* The route, leg by leg from the start. A first plan (no `old`) plans at once the legs up to `sync` units of the way (the first seconds of
   the race) and leaves the others to the job (iaFrame). A leg is planned again when it is not planned yet, when it was blind over a district
   built since, or when the leg before it now ends elsewhere; the legs ahead of the rivals come first, and each one is published as it is done. */
function* iaPlanG(job, old, opt = {}) {
  const gates = old ? old.gates : world.gates.map((g) => ({ pos: g.pos.clone(), n: g.n.clone(), r: g.r })), G = gates.length;
  const S = old ? old.pts[0] : new V3(world.spawn.pos.x, world.spawn.pos.y + 0.6, world.spawn.pos.z), legs = old ? old.legs.slice() : new Array(G).fill(null);
  const prevOf = (i) => (i ? iaLegEnd(legs[i - 1]) : S);
  const need = (i) => { const L = legs[i]; return opt.all || !L || L.todo || L.redo || L.unk.some(iaBuilt) || L.A.distanceToSquared(prevOf(i)) > 1e-6 || (!!opt.near && L.pts.some((p) => p.distanceToSquared(opt.near) < opt.nearR2)); };
  let i0 = 0; if (old && ia.started) { i0 = G; for (const b of ia.bots) if (b.state !== 'done') i0 = Math.min(i0, b.next); if (i0 >= G) i0 = 0; }
  let way = 0, R = old;
  for (let k = 0; k < G; k++) {
    const i = (i0 + k) % G; if (!old && i && !legs[i - 1]) continue;
    if (!need(i)) continue;
    const prev = prevOf(i);
    if (!old && opt.sync !== undefined && way > opt.sync) { legs[i] = iaLegTodo(prev, gates[i]); continue; }
    const t0 = performance.now(); legs[i] = yield* iaGateLegG(prev, gates[i], job); way += prev.distanceTo(gates[i].pos);
    if (job) { job.legs++; job.ms += performance.now() - t0; }
    if (old) { R = iaAssemble(S, legs, gates); if (job) job.publish(R); }
  }
  return old ? R : iaAssemble(S, legs, gates);
}
function iaBuildRoute(sync) { iaZones(); return iaRun(iaPlanG(null, null, { sync })); }
function iaAt(R, s, out) {                                                 // the point at distance s along the route
  if (s >= R.total) return out.copy(R.pts[R.n - 1]).addScaledVector(R.dir[R.n - 1], s - R.total);
  let lo = 0, hi = R.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R.s[m] <= s) lo = m; else hi = m; }
  return out.copy(R.pts[lo]).addScaledVector(R.dir[lo], Math.max(0, s - R.s[lo]));
}
const _iaN = [0, 0, 0];
function iaNear(R, b) {                                                    // the nearest point of the leg b is flying on route R: squared distance, segment, way along
  const k0 = b.next > 0 ? R.gateK[b.next - 1] : 0, k1 = b.next < R.gates.length ? Math.min(R.n - 2, R.gateK[b.next] + 1) : R.n - 2; let bd = Infinity, bk = k0, bs = R.s[k0];
  for (let k = k0; k <= k1; k++) { const a = R.pts[k], t = clamp(_iaV.copy(b.pos).sub(a).dot(R.dir[k]), 0, R.len[k]); _iaW.copy(a).addScaledVector(R.dir[k], t); const d2 = _iaW.distanceToSquared(b.pos); if (d2 < bd) { bd = d2; bk = k; bs = R.s[k] + t; } }
  _iaN[0] = bd; _iaN[1] = bk; _iaN[2] = bs; return _iaN;
}
function iaAdopt(b, R) { iaNear(R, b); b.R = R; b.seg = _iaN[1]; b.s = _iaN[2]; b.splice = null; }
/* A rival whose route was planned again takes the new one where it passes within half a unit of it (at once on a leg that did not change).
   A ghost keeps its line. On a leg that was blind and now lies over a built district, it gets a leg of its own from where it is (a « splice »,
   planned by the job): it neither jumps nor flies on into what it could not see. On a leg planned over built districts, it keeps it to its gate. */
function iaFollow(b) {
  const R = ia.route; if (!b.R || b.state === 'done' || b.next >= R.gates.length) { b.R = R; return; }
  if (b.state !== 'fly') return;
  if (iaNear(R, b)[0] < 0.25) { iaAdopt(b, R); ia.stats.adopt++; return; }
  if ((b.splice === R && b.spliceLeg === b.next) || iaGhostAt(b.pos.x, b.pos.z)) return;          // its splice asked for or flown; a ghost
  const L = b.R.legs && b.R.legs[b.next]; if (L && !L.unk.length && !L.todo) return;
  b.splice = R; b.spliceLeg = b.next; ia.splices.push(b);
}
function* iaSpliceG(job, b) {
  const R = ia.route, i = b.next; if (b.splice !== R || b.spliceLeg !== i || b.state !== 'fly' || i >= R.gates.length || !R.legs) return;
  const from = b.pos.clone(), t0 = performance.now(), L = yield* iaGateLegG(from, R.gates[i], job);
  L.pts.unshift(from); L.gk++; job.ms += performance.now() - t0; ia.stats.splices++;
  if (b.splice !== R || b.next !== i || b.state !== 'fly') return;                     // through its gate, crashed or given a newer route meanwhile: it is taken up again by iaFollow
  const legs = R.legs.slice(); legs[i] = L; iaAdopt(b, iaAssemble(R.pts[0], legs, R.gates)); b.splice = R; b.spliceLeg = i;
}
/* The job: the legs to plan again, then the rivals' splices; at most one at a time, run by iaFrame within its budget */
function* iaJobG(job) {
  if (job.plan) { const R = yield* iaPlanG(job, ia.route, job.plan); if (R !== ia.route) job.publish(R); }
  while (ia.splices.length) { const b = ia.splices.shift(); yield* iaSpliceG(job, b); }
}
function iaJobStart(plan) {
  const job = { plan, unk: null, legs: 0, ms: 0, publish: (R) => { if (ia.job === job) { ia.route = R; ia.stats.routes++; } } };
  job.gen = iaJobG(job); ia.job = job; ia.stats.jobs++;
}
function iaJobNeed() { const R = ia.route; return !!R && !!R.legs && R.legs.some((L, i) => L.todo || L.redo || L.unk.some(iaBuilt) || L.A.distanceToSquared(i ? iaLegEnd(R.legs[i - 1]) : R.pts[0]) > 1e-6); }

/* ---- one AI drone: the same airframe as the assisted drone, the autopilot on the sticks */
function iaBot(i, sim) {
  const b = { i, sim, pos: new V3(), vel: new V3(), prev: new V3(), quat: new THREE.Quaternion(), pitch: 0, roll: 0, pr: 0, rr: 0, yaw: 0, yawRate: 0, thrust: 0,
    state: 'fly', ct: 0, seg: 0, s: 0, next: 0, stuck: 0, crashes: 0, time: 0, t: 0, p: IA.DEF, vmax: 5.6, tilt: 0.72, landed: true, mesh: null, trail: null, rpm: 0,
    R: null, splice: null, ghost: false };      // R: the route it flies (ia.route, or one of its own while it changes over); ghost: flew where no district was built
  b.hit = (n) => { const vn = b.vel.dot(n); if (vn >= 0) return; if (b.state !== 'fly') { b.vel.addScaledVector(n, -1.35 * vn); return; }
    b.vel.addScaledVector(n, -1.3 * vn); if (-vn > 5) iaCrash(b); else if (-vn > 1.1) { b.pr += rand(-1, 1) * -vn; b.rr += rand(-1, 1) * -vn; } };
  return b;
}
function iaPlace(b, p, yaw, ground) {
  b.pos.copy(p); b.prev.copy(p); b.vel.set(0, 0, 0); b.gT = b.t; b.pitch = b.roll = b.pr = b.rr = b.yawRate = 0; b.yaw = yaw; b.thrust = ground ? 0 : G; b.landed = !!ground;
  b.quat.setFromEuler(_iaE.set(0, yaw, 0)); b.state = 'fly'; b.stuck = 0;
}
function iaCrash(b) { b.why = 'hit'; b.state = 'crash'; b.ct = 1.4; b.crashes++; b.thrust = 0; }
function iaRespawn(b, R) {
  if (!b.sim && ia.route && b.R !== ia.route) { b.R = R = ia.route; b.splice = null; }                         // back at its gate: on the newest route
  const k = b.next > 0 ? R.gateK[b.next - 1] : 0, d = R.dir[Math.min(k, R.n - 1)];
  iaPlace(b, R.pts[k], Math.atan2(-d.x, -d.z), false); b.seg = Math.min(k, R.n - 2); b.s = R.s[k];
}
function iaStep(b, R, h) {
  const P = b.pos, V = b.vel; b.t += h;
  if (b.state === 'crash') { V.y -= G * h; V.multiplyScalar(1 - 0.4 * h); P.addScaledVector(V, h); iaCollide(P, IA.R, b.hit); b.pitch += 9 * h; b.roll += 6 * h; b.quat.setFromEuler(_iaE.set(b.pitch, b.yaw, b.roll)); if ((b.ct -= h) <= 0) iaRespawn(b, R); return; }
  if (b.state === 'done') { V.multiplyScalar(1 - Math.min(1, 2.5 * h)); P.addScaledVector(V, h); iaCollide(P, IA.R, b.hit); return; }
  // where it is along the route: the nearest point of the next few segments, never going back
  let bd = Infinity, bk = b.seg, bs = b.s;
  for (let k = b.seg; k < Math.min(R.n - 1, b.seg + 6); k++) { const a = R.pts[k], t = clamp(_iaV.copy(P).sub(a).dot(R.dir[k]), 0, R.len[k]); _iaW.copy(a).addScaledVector(R.dir[k], t); const d2 = _iaW.distanceToSquared(P); if (d2 < bd) { bd = d2; bk = k; bs = R.s[k] + t; } }
  b.seg = bk; if (bs > b.s) b.s = bs; b.stuck = V.lengthSq() < 0.09 ? b.stuck + h : 0;
  const legT = b.next < R.gates.length ? 12 + 3 * (R.s[R.gateK[b.next]] - (b.next ? R.s[R.gateK[b.next - 1]] : 0)) / b.vmax : 1e9;
  if (b.stuck > 2.5 || bd > 16 || b.t - b.gT > legT) { b.why = b.stuck > 2.5 ? 'stuck' : bd > 16 ? 'lost' : 'slow'; b.crashes++; iaRespawn(b, R); return; }                                   // wedged or lost: back to the last gate, like a crash
  const gs = b.next < R.gates.length ? R.s[R.gateK[b.next]] : Infinity;
  if (b.s > gs + 2.5) { b.s = Math.max(0, gs - 2); while (b.seg > 0 && R.s[b.seg] > b.s) b.seg--; }          // the gate went by outside its hoop: back to it
  const p = b.p, spd = V.length(); iaAt(R, Math.min(b.s + p[0] + p[1] * spd, gs + 0.35), _iaT);                 // never aim past a gate not yet passed: no corner cut round it
  if (gs < Infinity) { const g = R.gates[b.next], t = R.gt[b.next]; const dg = P.distanceTo(g.pos); if (dg < 2.5 && dg > g.r * 0.7 && _iaV.copy(P).sub(g.pos).dot(t) > -0.05) _iaT.copy(R.pts[R.gateK[b.next]]).addScaledVector(t, -1.1); }   // past its plane outside the hoop: come round in front of it again
  const vm = b.vmax * p[5]; let vl = vm;                                             // the speed the turns ahead allow, braking included
  for (let k = b.seg + 1; k < R.n - 1 && R.s[k] - b.s < 40; k++) { const vc = Math.max(0.8, vm * clamp(1 - p[2] * R.th[k] / Math.PI, 0.16, 1)); vl = Math.min(vl, Math.sqrt(vc * vc + 2 * p[3] * Math.max(0, R.s[k] - b.s))); }
  _iaD.copy(_iaT).sub(P); const dl = _iaD.length(); if (dl > 1e-4) _iaD.multiplyScalar(vl / dl);
  _iaA.copy(_iaD).sub(V).multiplyScalar(p[4]).addScaledVector(V, 0.3 + 0.1 * spd); _iaA.y = clamp(_iaA.y, -8, 11);
  const gy = G + _iaA.y, ah = Math.hypot(_iaA.x, _iaA.z), am = gy * Math.tan(b.tilt); if (ah > am) { _iaA.x *= am / ah; _iaA.z *= am / ah; }
  const hv = Math.hypot(_iaD.x, _iaD.z);
  b.yawRate = damp(b.yawRate, hv > 0.4 ? clamp(iaWrap(Math.atan2(-_iaD.x, -_iaD.z) - b.yaw) * 4, -3.5, 3.5) : 0, 12, h); b.yaw += b.yawRate * h;
  const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw), af = -_iaA.x * sy - _iaA.z * cy, ar = _iaA.x * cy - _iaA.z * sy;
  const tp = -Math.atan2(af, gy), tr = -Math.atan2(ar, gy);
  b.pr += ((tp - b.pitch) * 210 - b.pr * 27) * h; b.pitch += b.pr * h; b.rr += ((tr - b.roll) * 210 - b.rr * 27) * h; b.roll += b.rr * h;
  b.quat.setFromEuler(_iaE.set(b.pitch, b.yaw, b.roll)); _iaU.set(0, 1, 0).applyQuaternion(b.quat);
  b.thrust = damp(b.thrust, clamp(gy / Math.max(0.5, _iaU.y), 0, 27), 20, h); b.landed = false;
  V.addScaledVector(_iaU, b.thrust * h); V.y -= G * h; V.addScaledVector(V, -(0.3 + 0.1 * spd) * h);
  b.prev.copy(P); P.addScaledVector(V, h); if (iaCollide(P, IA.R, b.hit) >= 0) b.ghost = true;
  const g = R.gates[b.next]; if (!g || b.state !== 'fly') return;                     // its own next gate, crossed the way the pilot's are
  const s0 = _iaV.copy(b.prev).sub(g.pos).dot(g.n), s1 = _iaV.copy(P).sub(g.pos).dot(g.n);
  if (s0 * s1 < 0) { _iaV.copy(b.prev).lerp(P, s0 / (s0 - s1)); if (_iaV.distanceTo(g.pos) < g.r * 0.95) { b.next++; b.gT = b.t; if (b.next >= R.gates.length) { b.state = 'done'; b.time = b.t; if (!b.sim && !b.ghost && world.cityId === 'global' && !circIsOn() && typeof officialRecordAiTime === 'function') officialRecordAiTime(activeOfficialCourse().id, b.time); } } }
}

/* ---- self-play: simulated laps, nothing drawn, a few milliseconds a frame */
function iaLap(R, p, L) {
  const b = iaBot(0, true); b.p = p; b.vmax = L.vmax; b.tilt = L.tilt; const d = R.dir[0]; iaPlace(b, R.pts[0], Math.atan2(-d.x, -d.z), false);
  return { b, limit: 30 + R.total / 0.8 };
}
function* iaTrainGen(R, lvl) {
  const L = IA.LVL[lvl], kept = iaParams(), seeds = Object.values(IA.LVL).map((o) => [...IA.DEF.slice(0, 5), Math.min(1, o.vmax / L.vmax)]); let sig = IA.SIG.slice(), best = null, laps = 0, total = IA.GENS * IA.POP;
  for (const k of Object.keys(IA.LVL)) { try { const o = JSON.parse(store.get(`drone-bureau-ia-${world.cityId}-${ia.key}-${k}`) || 'null'); if (o && o.p && o.p.length === 6) seeds.push([...o.p.slice(0, 5), clamp(o.p[5] * IA.LVL[k].vmax / L.vmax, IA.LO[5], 1)]); } catch { /* none */ } }      // what was learnt at the other levels is a good first guess, at the same speed
  let mu = (kept ? kept.p : seeds[seeds.length - 1]).slice();
  const cost = (b, lim) => (b.state === 'done' ? b.time : lim + 200 + (R.gates.length - b.next) * 20) + 6 * b.crashes;
  for (let gen = 0; gen < IA.GENS; gen++) {
    const tried = [];
    for (let j = 0; j < IA.POP; j++) {
      const p = j === 0 ? mu.slice() : gen === 0 && j < seeds.length + 1 ? seeds[j - 1].slice() : mu.map((m, k) => clamp(m + sig[k] * (Math.random() + Math.random() + Math.random() - 1.5) * 1.4, IA.LO[k], IA.HI[k]));
      const { b, limit } = iaLap(R, p, L); let n = 0;
      while (b.state !== 'done' && b.t < limit) { iaStep(b, R, STEP); if (++n % 500 === 0) yield; }
      const c = cost(b, limit); tried.push([c, p, b]); laps++; ia.trainTxt = `Les rivaux apprennent ce parcours : tour d'essai ${laps}/${total}`; iaUi();
      if (!best || c < best.c) best = { c, p: p.slice(), t: b.state === 'done' ? b.time : 0, crashes: b.crashes, ghost: b.ghost };
    }
    tried.sort((a, b) => a[0] - b[0]); const top = tried.slice(0, 3);
    mu = mu.map((_, k) => top.reduce((a, e) => a + e[1][k], 0) / top.length);
    sig = sig.map((s, k) => Math.max(IA.SIG[k] * 0.15, Math.sqrt(top.reduce((a, e) => a + (e[1][k] - mu[k]) ** 2, 0) / top.length) * 1.2 + s * 0.2));
  }
  const blind = R.blind || R.todo || best.ghost;                                   // learnt over districts not built: kept, and learnt again once the whole route is known
  if (best && best.t > 0 && (!kept || kept.b || best.c < kept.c)) store.set(iaStoreKey(), JSON.stringify({ p: best.p.map((v) => +v.toFixed(3)), c: +best.c.toFixed(2), t: +best.t.toFixed(2), ...(blind ? { b: 1 } : {}) }));
  if (best && best.t > 0 && !blind && world.cityId === 'global' && !circIsOn() && typeof officialRecordAiTime === 'function') officialRecordAiTime(activeOfficialCourse().id, best.t);
  const k = iaParams(); ia.trainTxt = k ? `Rivaux entraînés sur ce parcours · meilleur tour d'essai ${fmt(k.t)}` : 'Les rivaux n\'ont pas trouvé de tour sans faute : ils courront avec leurs réglages de base';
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
  const pool = Array.from({ length: N }, () => new V3());
  return { mesh, N, pts: [], ts: [], pool };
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
  iaZones(); const key = iaKey();
  ia.splices.length = 0; ia.trainFor = null;
  if (key !== ia.key || !ia.route) { ia.key = key; ia.train = null; ia.job = null; ia.route = iaBuildRoute(IA.SYNC); ia.colSeen = new Set(world.colliders); }
  else iaColNew();
  ia.nCol = world.colliders.length;
  if (ia.bots.length !== ia.n) { iaClear(); for (let i = 0; i < ia.n; i++) { const b = iaBot(i, false); b.mesh = iaMesh(i); ia.group.add(b.mesh); b.trail = iaTrail(IA.COL[i]); ia.trails.push(b.trail); ia.bots.push(b); } ia.me = iaTrail(IA.ME); }
  const L = IA.LVL[ia.lvl], kept = iaParams(), S = world.spawn, rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw), bx = Math.sin(S.yaw), bz = Math.cos(S.yaw), OFF = [[-0.7, 0.3], [0.7, 0.3], [0, 1.2]];
  ia.bots.forEach((b, i) => {
    let x = S.pos.x + rx * OFF[i][0] + bx * OFF[i][1], z = S.pos.z + rz * OFF[i][0] + bz * OFF[i][1];
    if (pointBlocked(x, world.groundAt(x, z) + 0.3, z)) { x = S.pos.x + bx * (1 + i * 0.6); z = S.pos.z + bz * (1 + i * 0.6); }
    iaPlace(b, _iaV.set(x, world.groundAt(x, z) + IA.R, z), S.yaw, true); b.seg = 0; b.s = 0; b.next = 0; b.crashes = 0; b.time = 0; b.t = b.gT = 0; b.R = ia.route; b.splice = null; b.ghost = false;
    b.p = kept ? kept.p : IA.DEF; b.vmax = L.vmax * IA.PACE[i]; b.tilt = L.tilt; iaTrailClear(b.trail);
  });
  iaTrailClear(ia.me);
  if (!ia.train && iaTrainWanted(kept)) ia.trainTxt = 'Les rivaux apprennent ce parcours…';
  else if (kept && !ia.train) ia.trainTxt = `Rivaux entraînés sur ce parcours · meilleur tour d'essai ${fmt(kept.t)}`;
  iaUi();
}
const iaTrainWanted = (kept) => !kept || (!!kept.b && !ia.route.blind && !ia.route.todo);      // self-play starts once the route is all planned (iaFrame)
function iaColNew() {                                                      // obstacles that came since the route was planned (the liner, things near the start): the legs they touch are planned again
  if (!ia.colSeen || !ia.route || !ia.route.legs) return; const fresh = [];
  for (const c of world.colliders) if (!ia.colSeen.has(c)) { ia.colSeen.add(c); if (!c.edge && c.max[1] > -9000) fresh.push(c); }
  if (!fresh.length) return; const m = 1.5;
  const box = (L) => { let x0 = L.A.x, x1 = x0, y0 = L.A.y, y1 = y0, z0 = L.A.z, z1 = z0; for (const p of L.pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); } return [x0 - m, y0 - m, z0 - m, x1 + m, y1 + m, z1 + m]; };
  for (const L of ia.route.legs) { const B = box(L); if (fresh.some((c) => c.min[0] < B[3] && c.max[0] > B[0] && c.min[1] < B[4] && c.max[1] > B[1] && c.min[2] < B[5] && c.max[2] > B[2])) L.redo = true; }
}
function iaTick(h) {
  if (!ia.route || !ia.bots.length) return;
  if (!ia.started) { if (!game.running) return; ia.started = true; for (const b of ia.bots) b.t = b.gT = 0; }
  iaZones();
  for (const b of ia.bots) { if (b.R !== ia.route) iaFollow(b); iaStep(b, b.R || ia.route, h); }
}
function iaPlace1() {                                                      // the pilot's place: gates passed, then the distance to the next one
  const gates = (ia.route && ia.route.gates) || world.gates; if (!gates || !gates.length) return [1, 1];
  const nBots = game.state === 'replay' && ia.rec.bots > 0 ? Math.min(ia.rec.bots, ia.bots.length) : ia.bots.length;
  const me = game.next * 1e4 - (gates[game.next] ? drone.pos.distanceTo(gates[game.next].pos) : 0);
  let ahead = 0; for (let i = 0; i < nBots; i++) { const b = ia.bots[i]; const v = b.state === 'done' ? 1e9 - b.time : b.next * 1e4 - (gates[b.next] ? b.pos.distanceTo(gates[b.next].pos) : 0); if (v > me) ahead++; }
  return [ahead + 1, nBots + 1];
}
/* ---- rival flight recorder & replay playback (so Replay, Filmer & Export 4K show every rival and its trail) */
function iaRecStart() {
  const R = ia.rec;
  if (iaOn() && ia.bots.length > 0) {
    R.bots = ia.bots.length; R.n = 0;
    R.data = new Float32Array(R.bots * IA_RS * REC_HZ * 90);
  } else { R.bots = 0; R.n = 0; R.data = null; }
}
function iaRecPush() {
  const R = ia.rec; if (!R.bots || !R.data) return;
  const stride = R.bots * IA_RS;
  if ((R.n + 1) * stride > R.data.length) {
    const nd = new Float32Array(R.data.length * 2); nd.set(R.data); R.data = nd;
  }
  const a = R.data, base = R.n * stride;
  for (let i = 0; i < R.bots; i++) {
    const b = ia.bots[i]; if (!b) continue;
    const o = base + i * IA_RS;
    a[o] = b.pos.x; a[o + 1] = b.pos.y; a[o + 2] = b.pos.z;
    a[o + 3] = b.quat.x; a[o + 4] = b.quat.y; a[o + 5] = b.quat.z; a[o + 6] = b.quat.w;
    a[o + 7] = clamp(b.thrust / 27, 0, 1);
    a[o + 8] = Math.max(0, IA_STATES.indexOf(b.state)) + (b.landed ? 4 : 0) + (ia.started ? 8 : 0);
    a[o + 9] = b.next; a[o + 10] = b.time;
  }
  R.n++;
}
function iaRecClear() { ia.rec.bots = 0; ia.rec.n = 0; ia.rec.data = null; }
function iaSnapLive() {
  return {
    started: ia.started, clock: ia.clock || 0,
    bots: ia.bots.map((b) => ({
      pos: b.pos.clone(), vel: b.vel.clone(), prev: b.prev.clone(), quat: b.quat.clone(),
      pitch: b.pitch, roll: b.roll, pr: b.pr, rr: b.rr, yaw: b.yaw, yawRate: b.yawRate, thrust: b.thrust,
      state: b.state, landed: b.landed, next: b.next, time: b.time, s: b.s, seg: b.seg,
      crashes: b.crashes, t: b.t, gT: b.gT, rpm: b.rpm, ct: b.ct, stuck: b.stuck, R: b.R, ghost: b.ghost,
    })),
  };
}
function iaRestoreLive(snap) {
  if (!snap) return;
  ia.started = snap.started; ia.clock = snap.clock;
  ia.bots.forEach((b, i) => {
    const s = snap.bots[i]; if (!s) return;
    b.pos.copy(s.pos); b.vel.copy(s.vel); b.prev.copy(s.prev); b.quat.copy(s.quat);
    b.pitch = s.pitch; b.roll = s.roll; b.pr = s.pr; b.rr = s.rr; b.yaw = s.yaw; b.yawRate = s.yawRate; b.thrust = s.thrust;
    b.state = s.state; b.landed = s.landed; b.next = s.next; b.time = s.time; b.s = s.s; b.seg = s.seg;
    b.crashes = s.crashes; b.t = s.t; b.gT = s.gT; b.rpm = s.rpm; b.ct = s.ct; b.stuck = s.stuck; b.R = s.R || ia.route; b.ghost = !!s.ghost; b.splice = null;
    iaTrailClear(b.trail);
  });
  iaTrailClear(ia.me);
}
function iaEnsureReplayMeshes(count) {
  while (ia.bots.length < count) {
    const i = ia.bots.length, b = iaBot(i, false);
    b.mesh = iaMesh(i); ia.group.add(b.mesh);
    b.trail = iaTrail(IA.COL[i]); ia.trails.push(b.trail);
    ia.bots.push(b);
  }
  if (!ia.me) ia.me = iaTrail(IA.ME);
}
function iaTrailFromRec(T, tEnd, headPos, nFrames, stride, offset, isValid) {
  T.pts.length = 0; T.ts.length = 0;
  const maxIdx = Math.min(nFrames - 1, Math.floor(tEnd * REC_HZ));
  const minIdx = Math.max(0, Math.floor((tEnd - IA.TRAIL_S) * REC_HZ));
  let start = maxIdx + 1, px = headPos.x, py = headPos.y, pz = headPos.z;
  for (let idx = maxIdx; idx >= minIdx; idx--) {
    const o = idx * stride + offset;
    if (!isValid(idx, o)) break;
    const x = isValid.arr[o], y = isValid.arr[o + 1], z = isValid.arr[o + 2];
    const dx = x - px, dy = y - py, dz = z - pz;
    if (dx * dx + dy * dy + dz * dz > 0.36) break;
    start = idx; px = x; py = y; pz = z;
  }
  let cnt = 0;
  const arr = isValid.arr, lim = T.N - 1;
  for (let idx = start; idx <= maxIdx && cnt < lim; idx++) {
    const o = idx * stride + offset;
    const x = arr[o], y = arr[o + 1], z = arr[o + 2];
    if (cnt > 0) {
      const prev = T.pool[cnt - 1];
      if ((x - prev.x) * (x - prev.x) + (y - prev.y) * (y - prev.y) + (z - prev.z) * (z - prev.z) < 0.0009) continue;
    }
    T.pool[cnt].set(x, y, z); T.pts.push(T.pool[cnt]); T.ts.push(idx / REC_HZ); cnt++;
  }
  if (cnt < T.N) { T.pool[cnt].copy(headPos); T.pts.push(T.pool[cnt]); T.ts.push(tEnd); }
  iaTrailDraw(T, tEnd);
}
function iaFrame(dt) {
  if (!ia.started && ia.route && ia.nCol !== world.colliders.length && game.state !== 'replay') { ia.nCol = world.colliders.length; iaColNew(); }          // obstacles that come after the level (the liner at the J4): the legs they touch are planned again before the start
  const t0 = performance.now(), play = game.state === 'play', budget = play ? IA.BUDGET : 8; iaZones();
  if (ia.route && ia.route.legs && game.state !== 'replay' && iaOn()) {           // the job: legs planned again as districts are built, the rivals' splices
    if (!ia.job && (ia.splices.length || iaJobNeed())) iaJobStart({});
    if (ia.job) { const J = ia.job; ia.dl = t0 + budget; iaUnk = J.unk; let r; try { r = J.gen.next(); } catch (e) { console.error(e); r = { done: true }; } iaUnk = null; ia.dl = Infinity;
      if (r.done && ia.job === J) { ia.job = null; ia.stats.ms += J.ms; ia.stats.legs += J.legs; } }
    if (!ia.train && !ia.route.todo && ia.trainFor !== ia.route && (ia.trainFor = ia.route) && iaTrainWanted(iaParams())) { ia.train = iaTrainGen(ia.route, ia.lvl); ia.trainTxt = 'Les rivaux apprennent ce parcours…'; iaUi(); }
  }
  if (ia.train) { const left = (play ? IA.BUDGET + 0.5 : 8) - (performance.now() - t0); if (left > 0.3) { const t1 = performance.now(); while (performance.now() - t1 < Math.min(play ? 2 : 8, left)) { if (ia.train.next().done) { ia.train = null; iaUi(); break; } } } }
  ia.stats.last = performance.now() - t0; ia.stats.maxMs = Math.max(ia.stats.maxMs, ia.stats.last);
  const R = ia.rec, replayIa = game.state === 'replay' && R.bots > 0 && R.n >= 2 && R.data;
  if (replayIa) {
    iaEnsureReplayMeshes(R.bots);
    ia.group.visible = true;
    const t = rp.t, f = clamp(t * REC_HZ, 0, R.n - 1), i = Math.min(R.n - 2, Math.floor(f)), stride = R.bots * IA_RS, a = R.data;
    const effDt = rp.paused ? 0 : dt * rp.speed * rp.slow;
    let anyStarted = false;
    const botValid = (idx, o) => { const fl = a[o + 8]; return !!(fl & 8) && (fl & 3) !== 1; };
    botValid.arr = a;
    for (let bi = 0; bi < ia.bots.length; bi++) {
      const b = ia.bots[bi];
      if (bi >= R.bots) { b.mesh.visible = false; iaTrailClear(b.trail); continue; }
      const o = i * stride + bi * IA_RS, p = o + stride;
      let k = f - i; if (Math.hypot(a[p] - a[o], a[p + 1] - a[o + 1], a[p + 2] - a[o + 2]) > 0.6) k = k < 0.5 ? 0 : 1;
      b.pos.set(lerp(a[o], a[p], k), lerp(a[o + 1], a[p + 1], k), lerp(a[o + 2], a[p + 2], k));
      if (k === 0 || k === 1) b.vel.set(0, 0, 0); else b.vel.set((a[p] - a[o]) * REC_HZ, (a[p + 1] - a[o + 1]) * REC_HZ, (a[p + 2] - a[o + 2]) * REC_HZ);       // for the Doppler of their sound (53-son.js)
      b.quat.copy(_iaQ1.set(a[o + 3], a[o + 4], a[o + 5], a[o + 6])).slerp(_iaQ2.set(a[p + 3], a[p + 4], a[p + 5], a[p + 6]), k);
      b.thrust = lerp(a[o + 7], a[p + 7], k) * 27;
      const fl = a[k < 0.5 ? o + 8 : p + 8];
      b.state = IA_STATES[fl & 3] || 'fly'; b.landed = !!(fl & 4); if (fl & 8) anyStarted = true;
      b.next = a[k < 0.5 ? o + 9 : p + 9]; b.time = a[k < 0.5 ? o + 10 : p + 10];
      b.mesh.visible = true; b.mesh.position.copy(b.pos); b.mesh.quaternion.copy(b.quat);
      b.rpm = damp(b.rpm, b.state === 'fly' ? (b.landed ? 14 : 34 + b.thrust * 5) : 6, 6, dt);
      for (const pr of b.mesh.userData.props) if (pr.blade) pr.blade.rotation.y += pr.dir * b.rpm * effDt;
      if ((fl & 8) && b.state !== 'crash') iaTrailFromRec(b.trail, t, b.pos, R.n, stride, bi * IA_RS, botValid);
      else iaTrailClear(b.trail);
    }
    ia.started = anyStarted;
    if (ia.me) {
      if (anyStarted && !rp.onboard && drone.state === 'fly') {
        const meValid = (idx, o) => {
          const rIdx = Math.min(R.n - 1, idx), fl = a[rIdx * stride + 8];
          return !!(fl & 8) && (rec.data[o + 8] & 3) === 0;
        };
        meValid.arr = rec.data;
        iaTrailFromRec(ia.me, t, drone.pos, rec.n, RS, 0, meValid);
      } else iaTrailClear(ia.me);
    }
    const el = $('osd-ia'); el.hidden = !hudLive();
    if (!el.hidden && (osd.iaT = (osd.iaT || 0) - dt) <= 0) {
      osd.iaT = 0.2; const [k, n] = iaPlace1();
      el.innerHTML = `Position <b>${k}</b>/${n} ` + ia.bots.slice(0, R.bots).map((b) => `<i style="color:${IA.CSS[b.i]}">${b.state === 'done' ? '✓' : b.state === 'crash' ? '✕' : '●'}</i>`).join('');
    }
    return;
  }
  const show = !!ia.route && ia.bots.length > 0 && game.state !== 'replay' && iaOn(); ia.group.visible = show; if (!show) { $('osd-ia').hidden = true; return; }
  if (game.state === 'play') ia.clock = (ia.clock || 0) + dt; const now = ia.clock || 0;                // the trails age with the race: a pause freezes them
  for (const b of ia.bots) {
    b.mesh.visible = true; b.mesh.position.copy(b.pos); b.mesh.quaternion.copy(b.quat);
    b.rpm = damp(b.rpm, b.state === 'fly' ? (b.landed ? 14 : 34 + b.thrust * 5) : 6, 6, dt); for (const p of b.mesh.userData.props) if (p.blade) p.blade.rotation.y += p.dir * b.rpm * dt;
    if (game.state === 'play' && ia.started && b.state !== 'crash') iaTrailPush(b.trail, b.pos, now); iaTrailDraw(b.trail, now);
  }
  if (game.state === 'play' && ia.started && drone.state === 'fly') iaTrailPush(ia.me, drone.pos, now); if (ia.me) { ia.me.mesh.visible = viewOf() !== 'fpv'; iaTrailDraw(ia.me, now); if (viewOf() === 'fpv') ia.me.mesh.visible = false; }
  const el = $('osd-ia'); el.hidden = game.state !== 'play';
  if (!el.hidden && (osd.iaT = (osd.iaT || 0) - dt) <= 0) { osd.iaT = 0.2; const [k, n] = iaPlace1();
    el.innerHTML = `Position <b>${k}</b>/${n} ` + ia.bots.map((b) => `<i style="color:${IA.CSS[b.i]}">${b.state === 'done' ? '✓' : b.state === 'crash' ? '✕' : '●'}</i>`).join(''); }
}
function iaResult() {                                                      // the race's ranking, after the pilot's own result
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
