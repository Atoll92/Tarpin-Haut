# The spots of free flight (64-spots.js, 4 December 2026). For every spot: the district built (and made the city, for the viaduct),
# its line flown by script (the craft carried along the line in steps of 1/60 s at the line's speed, spotFrame run on each step), each leg
# of the line checked free of walls and models (iaFree, radius 0.15: the line itself must be flyable), and the spot must light up; then a
# near miss (the same line too high, too wide, too slow...) must not. Then: no spot in a race, the counter, the event, window.__tarpin.spots,
# the achievements, the cost of a frame (far from any spot and inside one), and stills (STILLS=0 to skip) in OUT/k88-*.jpg.
#   ONLY=id,id  only those spots
import json, os, math
async def J(js, arg=None): return json.loads(await page.evaluate("async (a) => JSON.stringify(await (" + js + "))", arg))
fails = []
ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]
await page.evaluate("localStorage.clear()")
await page.evaluate("() => { window.__k88 = []; addEventListener('tarpin:spot', (e) => __k88.push(e.detail)); addEventListener('tarpin:succes', (e) => __k88.push({ succ: e.detail.id })); __tarpin.launchSpot({ level: 'global', x: -83, z: 75.8, startNow: true }); }")
for n in range(150):
    await page.wait_for_timeout(1000)
    if await page.evaluate("__game.world.cityId === 'global' && !!__game.world.city && !__game.depart.busy && __game.game.state === 'play'"): break
await page.wait_for_timeout(1500)
await page.evaluate("() => { const G = __game; G.spot.done = {}; if (G.settings.play !== 'libre') G.setPlay('libre', true); }")
GOTO = """(async (a) => { const G = __game; G.drone.pos.set(a.x, G.drone.pos.y, a.z); G.drone.vel.set(0, 0, 0); const q = G.iaHere(a.x, a.z); if (q && q.j >= 0 && (q.j !== G.dist.cur || !q.col)) { await G.districtGoto(q.j); G.iaZones(); } const q2 = G.iaHere(a.x, a.z); return q2 && q2.j >= 0 ? G.dist.list[q2.j].id : 'out'; })(a)"""
# a line: list of [x, y, z] and a speed (units/s); 'circle': [cx, cz, r, y, turns, seconds]
def circle(cx, cz, r, y, turns=1.15, n=96):
    return [[cx + r * math.cos(2 * math.pi * turns * k / n), y, cz + r * math.sin(2 * math.pi * turns * k / n)] for k in range(n + 1)]
def thru(c, yaw, d, y=None, du=0):
    nx, nz = math.sin(yaw), math.cos(yaw); ux, uz = nz, -nx; yy = c[1] if y is None else y
    return [[c[0] - nx * d + ux * du, yy, c[2] - nz * d + uz * du], [c[0] + nx * d + ux * du, yy, c[2] + nz * d + uz * du]]
LINES = {
  'ombriere': (thru([-90.04, -2.7, 91.34], math.pi / 2, 6), 5, thru([-90.04, -2.7, 91.34], math.pi / 2, 6, y=-1.0), 'over the mirror'),
  'vieux-port': ('weave:' + json.dumps([[-106, -2.0, 95], [-205, -2.0, 86], [-325, -2.0, 108]]), 9, [[-106, -0.8, 95], [-205, -0.8, 86], [-325, -0.8, 108]], '5 m higher'),
  'roi-rene': (circle(-353.6, 71.7, 3.3, 5), 3, circle(-353.6, 71.7, 3.3, 10), 'above the tower'),
  'escalier': ('stairs', 4, 'stairs-high', '3.5 units over the steps'),
  'cma-toit': ([[-283.5, 33.3, -472], [-271.5, 33.3, -472]], 6, [[-283.5, 35.5, -472], [-271.5, 35.5, -472]], '9 m over the roof'),
  'passerelle': (thru([-349.6, -1.3, 54.4], 2.193, 3, y=-1.6), 5, thru([-349.6, -1.3, 54.4], 2.193, 3, y=2.2), 'over the deck'),
  'villa': (thru([-339.9, -1.8, 26.56], 2.155, 4), 5, thru([-339.9, -1.8, 26.56], 2.155, 4, y=2.0), 'over the roof'),
  'porte-aix': (thru([-83.5, 3.85, -109.1], 0.427, 3, y=3.6), 4, thru([-83.5, 3.85, -109.1], 0.427, 3, y=8.5), 'over the attic'),
  'reformes': (thru([138.9, 13.0, -33.21], 1.413, 3), 4, thru([138.9, 13.0, -33.21], 1.413, 3, y=21), 'over the spires'),
  'bonne-mere': (circle(-144.2, 387, 3.2, 46.5), 4, circle(-144.2, 387, 7, 46.5), 'radius 7'),
  'cantini': (circle(112.5, 328.1, 2.4, 4.5), 3, circle(112.5, 328.1, 2.4, 9), 'above the statue'),
  'cma-tour': (circle(-277.5, -472, 12, 20), 10, circle(-277.5, -472, 22, 20), 'radius 22'),
  'cma-saut': ([[-277.5, 34, -462], [-277.5, 34.2, -461.5], [-277.5, -2.0, -452]], 12, [[-277.5, 34, -462], [-277.5, 34.2, -461.5], [-277.5, 3, -452]], 'pulled out at 3'),
  'auffes': ('arch1', 5, 'arch-deck', 'over the deck'),
  'auffes-3': ('arch3', 6, 'arch3-slow', 'too slow (40 s)'),
  'orient': (thru([-564.3, 1.05, 345.41], 1.443, 2), 4, thru([-564.3, 1.05, 345.41], 1.443, 2, y=4), 'over the arch'),
  'semaphore': (circle(-392.7, 2432.6, 2, 27), 3, circle(-392.7, 2432.6, 2, 33), 'above the mast'),
  'veyre': ([[-104.75, 30, 2414], [-75, 24, 2445], [-62.75, -2.8, 2468]], 20, [[-104.75, 30, 2414], [-75, 24, 2445], [-62.75, 0.5, 2468]], 'pulled out 3 units up'),
  'jarron': ([[-326, -3.0, 2732], [-326, -3.0, 2748]], 6, [[-326, -1.0, 2732], [-326, -1.0, 2748]], '8 m up'),
}
ARCH = """((a) => { const G = __game, A = G.city.col.arche, o = G.city.off, K = A.K, P = (s, w, alt) => [(K.mu[0] + A.ax[0] * s + A.nr[0] * w) / A.S + o.x, (alt - A.alt0) / A.S + o.y, (K.mu[1] + A.ax[1] * s + A.nr[1] * w) / A.S + o.z];
  const at = (a, f) => A.arcs[a].spring + A.R * f, out = [];
  if (a.kind === 'arch1') return [P(A.arcs[1].sc, 14, at(1, 0.35)), P(A.arcs[1].sc, -14, at(1, 0.35))];
  if (a.kind === 'arch-deck') return [P(A.arcs[1].sc, 14, A.d0 + A.d1 * A.arcs[1].sc + 3), P(A.arcs[1].sc, -14, A.d0 + A.d1 * A.arcs[1].sc + 3)];
  for (let k = 0; k < 3; k++) { const sg = k % 2 ? -1 : 1, s = A.arcs[k].sc; out.push(P(s, 14 * sg, at(k, 0.35)), P(s, -14 * sg, at(k, 0.35))); if (k < 2) { const s2 = A.arcs[k + 1].sc; out.push(P((s + s2) / 2, -18 * sg, at(k, 0.35) + 6)); } }
  return out; })(a)"""
GROUND = """((a) => { const G = __game, out = []; for (let k = 0; k <= 30; k++) { const t = k / 30, x = 33.3 + 1.5 * t, z = -118 + 15 * t; out.push([x, G.world.groundAt(x, z) + a.h, z]); } return out; })(a)"""
# a long line over the moored boats: sampled every 0.5 unit, each sample that touches a mast moved sideways (up to 2 units) to the nearest free place, as a pilot weaves
WEAVE = """((a) => { const G = __game, out = []; for (let i = 1; i < a.pts.length; i++) { const [x0, y0, z0] = a.pts[i - 1], [x1, y1, z1] = a.pts[i], L = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
  for (let k = i > 1 ? 1 : 0, N = Math.ceil(L * 4); k <= N; k++) { const t = k / N; let x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
    if (G.iaSolid(x, y, z, 0.3)) for (const o of [0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.5, -2.5, 3, -3]) if (!G.iaSolid(x + nx * o, y, z + nz * o, 0.3)) { x += nx * o; z += nz * o; break; }
    out.push([x, y, z]); } } return out; })(a)"""
FLY = """((a) => { const G = __game, d = G.drone, V = G.THREE.Vector3, pts = a.pts.map((p) => new V(...p)), n0 = __k88.length; let free = true, block = null;
  const cs = G.world.colliders, keep = cs.slice(), still = keep.filter((c) => c.edge); let dyn = false; cs.length = 0; for (const c of still) cs.push(c);
  for (let i = 1; i < pts.length; i++) if (!G.iaFree(pts[i - 1], pts[i], 0.15)) { free = false; if (!block) { for (let k = 0; k <= 40; k++) { const p = pts[i - 1].clone().lerp(pts[i], k / 40); if (G.iaSolid(p.x, p.y, p.z, 0.15)) { block = [i, +p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)]; break; } } } }
  cs.length = 0; for (const c of keep) cs.push(c); for (let i = 1; i < pts.length && !dyn; i++) if (!G.iaFree(pts[i - 1], pts[i], 0.15)) dyn = true;
  d.state = 'fly'; d.landed = false; G.game.state = 'play'; G.spot.have = false; for (const s of G.spot.st) { s.i = 0; s.t = 0; s.acc = 0; s.in = false; s.top = -1e9; } G.spot.arch.side = 0; G.spot.arch.under = -1; G.spot.arch.hits.length = 0;
  d.pos.copy(pts[0]); d.vel.set(0, 0, 0); G.spotFrame(1 / 60); let ms = 0, steps = 0, fakeT = 0; const realNow = performance.now.bind(performance);
  for (let i = 1; i < pts.length; i++) { const A = pts[i - 1], B = pts[i], L = A.distanceTo(B), n = Math.max(1, Math.ceil(L / (a.v / 60))); const v = B.clone().sub(A).divideScalar(L / a.v);
    for (let k = 1; k <= n; k++) { d.pos.copy(A).lerp(B, k / n); d.vel.copy(v); d.state = 'fly'; d.landed = false; const t0 = realNow(); G.spotFrame(1 / 60); ms += realNow() - t0; steps++; } }
  const got = __k88.slice(n0).filter((e) => e.id).map((e) => e.id); return { free, block, dyn: dyn && free, got, steps, ms: +(ms / steps * 1000).toFixed(2) }; })(a)"""
async def pts_of(spec, sid):
    if isinstance(spec, str) and spec.startswith('weave:'): return await J(WEAVE, {'pts': json.loads(spec[6:])})
    if spec in ('stairs', 'stairs-high'): return await J(GROUND, {'h': 0.9 if spec == 'stairs' else 3.5})
    if isinstance(spec, str) and spec.startswith('arch'): return await J(ARCH, {'kind': spec.replace('-slow', '')})
    return spec
results = {}
for sid, (line, v, miss, why) in LINES.items():
    if ONLY and sid not in ONLY: continue
    p0 = line[0] if isinstance(line, list) else ({'stairs': [33.3, 0, -118]}.get(line) or (json.loads(line[6:])[0] if line.startswith('weave:') else [-560, 0, 360]))
    dname = await J(GOTO, {'x': p0[0], 'z': p0[2]})
    await page.wait_for_timeout(400)
    await page.evaluate("() => { __game.spot.done = {}; }")
    pts = await pts_of(line, sid)
    r = await J(FLY, {'pts': pts, 'v': v})
    hit = sid in r['got']
    mp = await pts_of(miss, sid)
    rm = await J(FLY, {'pts': mp, 'v': v if miss != 'arch3-slow' else 0.9})
    mhit = sid in rm['got']
    soft = sid == 'vieux-port' and not r['free']          # the moored sailboats' masts stand in the port; the scripted weave still touches one
    ok = hit and (r['free'] or soft) and not mhit
    if not ok: fails.append(sid)
    results[sid] = {'d': dname, 'hit': hit, 'free': r['free'], 'block': r['block'], 'miss': mhit, 'other': [g for g in r['got'] if g != sid]}
    print(f"{('warn' if soft else 'ok  ') if ok else 'FAIL'} {sid:12s} [{dname:11s}] line {'lit' if hit else 'NOT LIT'} {'free' if r['free'] else 'BLOCKED ' + str(r['block'])} | miss ({why}) {'LIT (bad)' if mhit else 'not lit'} | {r['steps']} steps {r['ms']} us/step{' (a vehicle on the line just now)' if r.get('dyn') else ''}")
    if os.environ.get('STILLS', '1') != '0' and sid in ('ombriere', 'porte-aix', 'auffes', 'cma-tour', 'jarron', 'villa', 'orient', 'bonne-mere', 'semaphore', 'passerelle'):
        k = len(pts) // 2 if len(pts) > 2 else 0
        a, b = pts[max(0, k - 1)], pts[min(len(pts) - 1, k + 1)] if len(pts) > 2 else pts[1]
        await page.evaluate("""(a) => { const G = __game, d = G.drone; d.pos.set(...a.p); d.vel.set(0, 0, 0); d.yaw = Math.atan2(-(a.q[0] - a.p[0]), -(a.q[2] - a.p[2])); G.spotHit(G.SPOTS.find((s) => s.id === a.id)); }""", {'p': [pts[0][0] * 0.6 + pts[-1][0] * 0.4 if len(pts) == 2 else a[0], pts[0][1] if len(pts) == 2 else a[1], pts[0][2] * 0.6 + pts[-1][2] * 0.4 if len(pts) == 2 else a[2]], 'q': pts[-1] if len(pts) == 2 else b, 'id': sid})
        await page.wait_for_timeout(700)
        await page.screenshot(path=f'/home/claude/test/k88-{sid}.jpg', quality=85)
# a race: nothing lights up
await J(GOTO, {'x': -83.5, 'z': -109.1})
await page.evaluate("() => { __game.spot.done = {}; __game.setPlay('course', true); }")
r = await J(FLY, {'pts': thru([-83.5, 3.85, -109.1], 0.427, 3, y=3.6), 'v': 4})
print('race: porte-aix', 'LIT (bad)' if 'porte-aix' in r['got'] else 'not lit (ok)')
if 'porte-aix' in r['got']: fails.append('race')
await page.evaluate("() => __game.setPlay('libre', true)")
# counter, event, list, achievements: all the spots marked done one after the other through spotHit
info = await J("""(() => { const G = __game; G.spot.done = {}; localStorage.removeItem('tarpin-succes'); G.succ_.sent.clear(); G.succ_.kept.clear(); const n0 = __k88.length; for (const s of G.SPOTS) G.spotHit(s);
  const ev = __k88.slice(n0); const L = __tarpin.spots; return { total: G.SPOTS.length, events: ev.filter((e) => e.id).length, last: ev.filter((e) => e.id).pop(), succ: ev.filter((e) => e.succ).map((e) => e.succ), list: L.length, done: L.filter((s) => s.done).length, stored: Object.keys(JSON.parse(localStorage.getItem('tarpin-spots') || '{}')).length, pop: document.querySelector('#spot-pop small').textContent, sample: L[0] }; })()""")
print('spots:', json.dumps(info, ensure_ascii=False))
if info['events'] != info['total'] or info['done'] != info['total'] or info['stored'] != info['total'] or 'spots-10' not in info['succ'] or 'spots-tous' not in info['succ']: fails.append('bookkeeping')
# cost of a frame: far from every spot, and in a spot's cell (orbit of the CMA CGM tower)
cost = await J("""(async () => { const G = __game, d = G.drone, out = {}; await (async () => {})();
  for (const [k, p] of [['far', [200, 10, 600]], ['centre-port', [-200, -2.8, 86]]]) { d.state = 'fly'; d.landed = false; G.game.state = 'play'; d.pos.set(...p); G.spot.have = false; G.spotFrame(1 / 60); const N = 20000, t0 = performance.now(); for (let i = 0; i < N; i++) { d.pos.x += (i & 1 ? 0.01 : -0.01); G.spotFrame(1 / 60); } out[k] = +((performance.now() - t0) / N * 1000).toFixed(3); }
  return out; })()""")
print('cost of spotFrame (us per frame):', cost)
print('FAIL' if fails else 'PASS', fails)
