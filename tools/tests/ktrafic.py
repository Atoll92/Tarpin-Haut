# The cars and the walkers, the same before and after a change that must not change them (4 December 2026, the perf package « trafic »).
# Marseille global at the Vieux-Port; the districts round it left to build until their set stays the same. Then, PART by PART:
#   det    the simulation replayed from a known state with a seeded Math.random: every car and walker is taken off, what was drawn at
#          random when the meshes were built (a car's pace, a junction's phase, a walker's pace, side, size) is set from its index, the trams,
#          buses and sails are kept out of it (they depend on the real time the page has run), the camera is set, and updateTrafic(1 / 30)
#          is called STEPS times in one task. The state of every car and walker is then written to OUT/ktrafic-det-<TAG>.json with a hash.
#          Two builds that simulate alike give the same file: CMP=<other TAG> compares (PASS: identical).
#          Not comparable across a change of the number or order of Math.random calls in the simulation (the walkers' spawn, WALK=0 leaves
#          the walkers out of the hash for that case).
#   mesh   what the card is given: instances and triangles of the cars' meshes, each car's matrix where its mesh should hold it and
#          nothing else drawn, and at pause no matrix sent again once the cars have settled (the buffers' versions stand still).
#   crowd  the walkers' spawn: SEEDS runs of SECS seconds from an empty pavement, camera still, then carried along the Canebière at
#          V m/s: walkers on and shown at the end of each, calls and successes of viePlace, time in viePlace and in vieUpdate.
#          FILL=1 sets VIE.fill (every try lands near the camera: the crowd fills faster; not the game's setting).
#   place  viePlace against the loop it replaces (N calls each, default 150 000): same share of calls that put a walker down, same
#          distances and weights of the lines drawn, and every line within VIE.near of the camera among the candidates.
#   pre    viePrebuild(): after leaving and coming back to the level's key, called by hand: the nets and meshes are there before any
#          frame's update, and the first updateTrafic after it builds nothing (its time is given).
# ROOT=<folder> serves another build (run.py). TAG names the output. PART=det,mesh,crowd,pre (default det,mesh).
import json, os, hashlib
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
async def JA(js): return json.loads(await page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"))
TAG = os.environ.get('TAG', 'run'); PARTS = os.environ.get('PART', 'det,mesh').split(','); STEPS = int(os.environ.get('STEPS', '900')); CMP = os.environ.get('CMP', '')
WALK = os.environ.get('WALK', '1') == '1'
async def ready():
    for n in range(300):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?lieu=vieux-port'); await page.wait_for_timeout(3000); await ready()
await page.evaluate("""(() => { const G = __game, S = G.city.col.S; G.setPlay('libre'); G.startGame(); G.QUALITY.medium.samples = 0; G.setQuality('medium', true); G.setAmbiance('jour'); G.settings.cam = 'chase';
  window.T = { t: 1e7, S };
  T.gy = (x, z) => { try { const y = G.citySurf(x, z); return Number.isFinite(y) ? y : 0; } catch { return 0; } };
  T.run = (n) => { for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } };
  T.hold = (x, z, h) => { const d = G.drone; d.pos.set(x, T.gy(x, z) + h / S, z); d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; };
  T.built = () => (G.dist.list || []).map((d, i) => (i === G.dist.cur || (d.state && d.state.col) ? d.id : null)).filter(Boolean).sort().join(' ');
  T.cam = (x, z, h) => { const c = G.camera; c.position.set(x, T.gy(x, z) + h / S, z); c.quaternion.set(0, 0, 0, 1); c.rotation.set(-0.5, 0.6, 0, 'YXZ'); c.updateMatrixWorld(true); };
  T.rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  T.h = (i, k) => { let t = Math.imul(i + 1, 0x9E3779B1) ^ Math.imul(k + 7, 0x85EBCA6B); t ^= t >>> 15; t = Math.imul(t, 0x2C1B3C6D); t ^= t >>> 12; return (t >>> 0) / 4294967296; };
  /* every car and walker off, the nets as traficLeave and vieLeave leave them, the build's random draws replaced by index */
  T.clear = () => { const R = G.trafic, N = R.net, V = G.vie;
    for (const L of N.occ) L.length = 0; N.nodes.forEach((n, i) => { n.occ = 0; n.from = -1; n.grp = -1; n.nl = 0; n.starve = -1; n.ph = T.h(i, 1) * 56; });
    for (const e of N.E) if (e.xo) e.xo.fill(0);
    R.cars.forEach((c, i) => { c.d = -1; c.on = false; c.prev = -1; c.hold = -1; c.left = false; c.yaw = null; c.stuck = 0; c.v = 0; c.s = 0; c.lat = 0; c.latT = 0; c.next = -1; c.stopT = 0; c.wait = 0; c.ask = false; c.vt = 99; c.di = -1; c.x = 0; c.z = 0; c.hx = 1; c.hz = 0; c.vm = 0.85 + T.h(i, 2) * 0.25; });
    V.ppl.forEach((p, i) => { p.on = false; p.xing = -1; p.wait = 0; p.nx = -1; p.ndir = 1; p.yaw = null; p.e = 0; p.s = 0; p.dir = 1; p.x = 0; p.z = 0; p.lat = 0.3 + T.h(i, 3) * 0.7; p.v = 1.05 + T.h(i, 4) * 0.5; p.h = 0.92 + T.h(i, 5) * 0.16; p.ph = T.h(i, 6) * 6.28; p.night = T.h(i, 7) < 0.5; });
    R.t = 0; R.first = true; V.first = true; V.acc = 0; };
  /* trams, buses and sails out of the cars' way and of the random draws: where they are depends on how long the page has run */
  T.alone = (on) => { const vis = !on; if (G.bus.mesh) G.bus.mesh.visible = vis; if (G.tram.cab) { G.tram.cab.visible = vis; G.tram.mid.visible = vis; }
    if (on) { T.vbox = G.VOILES.box; G.VOILES.box = [1e9, 1e9, -1e9, -1e9]; for (const b of G.voiles.boats) b.on = false; } else if (T.vbox) G.VOILES.box = T.vbox; };
  T.seeded = (seed, fn) => { const r0 = Math.random; Math.random = T.rng(seed); try { return fn(); } finally { Math.random = r0; } };
  T.state = () => ({ cars: G.trafic.cars.map((c) => [c.on ? 1 : 0, c.d, c.s, c.lat, c.v, c.x, c.z, c.yaw, c.next, c.prev, c.hold]), ppl: G.vie.ppl.map((p) => [p.on ? 1 : 0, p.e, p.s, p.dir, p.x, p.z, p.yaw, p.wait, p.xing]) });
})()""")
S = await J("T.S")
prev = None; same = 0
for k in range(150):                                                                 # the vehicles' data and the districts round the Vieux-Port, until nothing more is built
    await page.evaluate("T.hold(-83, 75.8, 30); T.run(10)"); await page.wait_for_timeout(400)
    st = await J("({ built: T.built(), job: !!(__game.dist.job), cars: __game.trafic.cars.filter((c) => c.on).length, ppl: __game.vie.ppl.length, tram: !!__game.tram.flat, mod: !!__game.trafic.mod })")
    same = same + 1 if st == prev or (prev and st['built'] == prev['built'] and not st['job']) else 0; prev = st
    if k > 20 and same >= 12 and st['cars'] > 30 and st['ppl'] and st['tram']: break
print('loaded', st, flush=True)
out = {'tag': TAG, 'built': st['built'], 'mod': st['mod']}

if 'det' in PARTS:
    r = await J("""(() => { const G = __game; T.alone(true); T.clear(); T.cam(-83, 75.8, 40); const gs = G.game.state; G.game.state = 'play';
      const snaps = []; T.seeded(20261204, () => { for (let i = 1; i <= %d; i++) { G.updateTrafic(1 / 30); if (i === 30 || i === %d >> 1 || i === %d) snaps.push(T.state()); } });
      G.game.state = gs; T.alone(false); return { snaps, on: G.trafic.cars.filter((c) => c.on).length, walk: G.vie.ppl.filter((p) => p.on).length, shown: G.vie.shown }; })()""" % (STEPS, STEPS, STEPS))
    snaps = r['snaps']
    if not WALK:
        for s in snaps: s['ppl'] = []
    blob = json.dumps(snaps, separators=(',', ':'))
    out['det'] = {'steps': STEPS, 'cars_on': r['on'], 'walkers_on': r['walk'], 'walkers_shown': r['shown'], 'walk_in_hash': WALK, 'sha': hashlib.sha256(blob.encode()).hexdigest(), 'bytes': len(blob)}
    open(OUT + '/ktrafic-det-' + TAG + '.json', 'w').write(blob)
    print('det', out['det'], flush=True)
    if CMP:
        other = json.loads(open(OUT + '/ktrafic-det-' + CMP + '.json').read()); mine = json.loads(blob); nd = 0; first = None
        for si, (a, b) in enumerate(zip(other, mine)):
            if not WALK: a['ppl'] = []
            for kind in ('cars', 'ppl'):
                for i, (x, y) in enumerate(zip(a[kind], b[kind])):
                    if x != y:
                        nd += 1
                        if first is None: first = (si, kind, i, x, y)
        print('det compare with', CMP, ':', 'PASS identical (%d cars, %d walkers, %d snapshots)' % (len(mine[0]['cars']), len(mine[0]['ppl']), len(mine)) if nd == 0 and len(other) == len(mine) else 'FAIL %d rows differ, first %s' % (nd, first), flush=True)
        out['det']['cmp'] = {'with': CMP, 'differ': nd}

if 'mesh' in PARTS:
    r = await J("""(() => { const G = __game, R = G.trafic, M = R.mod || [R.body, R.cabin, R.wheel], K = R.mod ? R.mod.length : 0, tri = (m) => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
      T.hold(-83, 75.8, 30); T.run(20);
      const o = { models: K, counts: M.map((m) => m.count), tris: M.map(tri), cars: R.cars.length };
      o.instances = M.filter((m) => m.visible).reduce((s, m) => s + m.count, 0); o.submitted = M.filter((m) => m.visible).reduce((s, m) => s + m.count * tri(m), 0);
      o.matrixBytes = M.reduce((s, m) => s + m.instanceMatrix.array.byteLength, 0);
      /* each car where its mesh should hold it, and nothing else drawn: both layouts (one place a car in every mesh; a mesh's own cars only) */
      const packed = K && M[0].count < R.cars.length, used = M.map((m) => new Uint8Array(m.count)); let bad = 0, drawn = 0, on = 0, worst = 0;
      R.cars.forEach((c, i) => { const m = K ? M[i % K] : M[0], k = packed ? (i / K) | 0 : i, a = m.instanceMatrix.array, q = k * 16, sx = Math.hypot(a[q], a[q + 1], a[q + 2]); used[K ? i % K : 0][k] = 1;
        if (c.on && c.yaw !== null) { on++; if (sx < 1e-6) bad++; else { const d = Math.hypot(a[q + 12] - c.x, a[q + 14] - c.z) * T.S; worst = Math.max(worst, d); if (d > 0.01) bad++; } } else if (sx > 1e-6) bad++; });
      if (K) M.forEach((m, mi) => { const a = m.instanceMatrix.array; for (let k = 0; k < m.count; k++) { const sx = Math.hypot(a[k * 16], a[k * 16 + 1], a[k * 16 + 2]); if (sx > 1e-6) { drawn++; if (!used[mi][k]) bad++; } } });
      Object.assign(o, { packed, on, drawn, bad, worstM: +worst.toFixed(4) });
      G.renderer.info.autoReset = false; G.renderer.info.reset(); T.run(1); o.frameTriangles = G.renderer.info.render.triangles; o.frameCalls = G.renderer.info.render.calls; G.renderer.info.reset(); G.renderer.info.autoReset = true;      /* a whole frame, every pass */
      /* at pause: the cars settle (their heading eases to its value), then nothing is sent to the card */
      const gs = G.game.state; G.game.state = 'pause'; for (let i = 0; i < 400; i++) G.updateTrafic(1 / 30);
      const v0 = M.map((m) => m.instanceMatrix.version); for (let i = 0; i < 60; i++) G.updateTrafic(1 / 30); o.pauseUploads = M.map((m, i) => m.instanceMatrix.version - v0[i]);
      G.game.state = gs; const v1 = M.map((m) => m.instanceMatrix.version); for (let i = 0; i < 60; i++) G.updateTrafic(1 / 30); o.playUploads = M.map((m, i) => m.instanceMatrix.version - v1[i]);
      return o; })()""")
    out['mesh'] = r; print('mesh', r, flush=True)
    print('mesh layout:', 'PASS' if r['bad'] == 0 and r['on'] > 30 and (not r['models'] or r['drawn'] == r['on']) else 'FAIL', flush=True)

if 'crowd' in PARTS:
    SEEDS = int(os.environ.get('SEEDS', '4')); SECS = int(os.environ.get('SECS', '40')); V = float(os.environ.get('V', '15')); FILL = os.environ.get('FILL', '0') == '1'
    await page.evaluate("""(() => { const G = __game; if (%s) G.VIE.fill = true;
      T.crowd = (seed, secs, v) => { T.alone(true); T.clear(); const gs = G.game.state; G.game.state = 'play', n = secs * 30, A = [-83, 75.8], B = [151, 91], L = Math.hypot(B[0] - A[0], B[1] - A[1]) * T.S, hist = [];
        let tv = 0, on = 0, shown = 0, k = 0;
        T.seeded(seed, () => { for (let i = 0; i < n; i++) { const s = v * i / 30, f = L ? (s %% (2 * L)) / L : 0, u = f > 1 ? 2 - f : f; T.cam(A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, 40);
          const t0 = performance.now(); G.updateTrafic(1 / 30); tv += performance.now() - t0;
          if (i %% 150 === 149) hist.push(G.vie.ppl.filter((p) => p.on).length);
          if (i >= n / 2) { on += G.vie.ppl.filter((p) => p.on).length; shown += G.vie.shown; k++; } } });
        G.game.state = gs; T.alone(false); return { on: +(on / k).toFixed(1), shown: +(shown / k).toFixed(1), msUpdateTrafic: +(tv / n).toFixed(4), every5s: hist }; }; })()""" % ('true' if FILL else 'false'))
    res = {'still': [], 'moving': []}
    for sd in range(SEEDS):
        res['still'].append(await J("T.crowd(%d, %d, 0)" % (1000 + sd, SECS))); res['moving'].append(await J("T.crowd(%d, %d, %g)" % (2000 + sd, SECS, V)))
        print('crowd seed', sd, 'still', res['still'][-1], 'moving', res['moving'][-1], flush=True)
    for k in ('still', 'moving'):
        L = res[k]; print('crowd', k, 'mean walkers on %.1f, shown %.1f, updateTrafic %.4f ms' % (sum(x['on'] for x in L) / len(L), sum(x['shown'] for x in L) / len(L), sum(x['msUpdateTrafic'] for x in L) / len(L)), flush=True)
    out['crowd'] = {'fill': FILL, 'secs': SECS, 'v': V, **res}

if 'place' in PARTS:
    # viePlace against the loop it replaces, written out here over all the live lines: N calls each at two camera places, the share that
    # put a walker down and where (distance, weight of the line), with the spread a share of N draws has
    N = int(os.environ.get('N', '150000'))
    r = await J("""(() => { const G = __game, V = G.vie, W = V.net, S = T.S, VIE = G.VIE;
      if (!W.grid) return { has: false };
      const old = (p, first, cx, cz) => { const lo = first ? 0 : 150 / S, hi = VIE.near / S;
        for (let t = 0; t < 24; t++) { const i = W.live[(Math.random() * W.live.length) | 0], e = W.E[i], d = Math.hypot(e.mx - cx, e.mz - cz); if (d < lo || d > hi || Math.random() > e.hot || !T.ground(e.di)) continue;
          p.e = i; p.dir = Math.random() < 0.5 ? 1 : -1; p.s = Math.random() * e.len; p.on = true; return; } p.on = false; };
      T.ground = (di) => di >= 0 && (di === G.dist.cur || !!(G.dist.list[di] && G.dist.list[di].state && G.dist.list[di].state.col));
      const stat = (fn, cx, cz, n) => { const p = {}, o = { hit: 0, d: 0, hot: 0, bins: [0, 0, 0, 0, 0, 0], lines: new Set() }; const t0 = performance.now();
        for (let k = 0; k < n; k++) { fn(p, cx, cz); if (!p.on) continue; const e = W.E[p.e], d = Math.hypot(e.mx - cx, e.mz - cz) * S; o.hit++; o.d += d; o.hot += e.hot; o.bins[Math.min(5, Math.max(0, Math.floor((d - 140) / 20)))]++; o.lines.add(p.e); }
        return { ms: +(performance.now() - t0).toFixed(1), rate: o.hit / n, meanD: o.d / (o.hit || 1), meanHot: o.hot / (o.hit || 1), bins: o.bins.map((b) => b / (o.hit || 1)), lines: o.lines.size }; };
      const out = [], n = %d;
      for (const [x, z, name] of [[-83, 75.8, 'vieux-port'], [151, 91, 'reformes'], [-59, 1052, 'prado-plages']]) { T.cam(x, z, 40); const c = G.camera.position;
        const near = W.live.filter((i) => Math.hypot(W.E[i].mx - c.x, W.E[i].mz - c.z) <= VIE.near / S);
        const a = T.seeded(11, () => stat((p, cx, cz) => old(p, false, cx, cz), c.x, c.z, n)), b = T.seeded(12, () => stat((p) => G.viePlace(V, p, false), c.x, c.z, n));
        const inC = new Set(W.cand.subarray(0, W.nc)); out.push({ name, live: W.live.length, near: near.length, cand: W.nc, covers: near.every((i) => inC.has(i)), old: a, now: b, sigmaRate: Math.sqrt(a.rate * (1 - a.rate) / n) }); }
      return { has: true, n, out }; })()""" % N)
    if r.get('has'):
        okp = True
        for o in r['out']:
            a, b = o['old'], o['now']; z = abs(a['rate'] - b['rate']) / max(1e-9, o['sigmaRate'] * 2 ** 0.5)
            good = o['covers'] and z < 4 and abs(a['meanD'] - b['meanD']) < 2 and abs(a['meanHot'] - b['meanHot']) < 0.02 and max(abs(x - y) for x, y in zip(a['bins'], b['bins'])) < 0.02
            okp = okp and good
            print('place', o['name'], 'live', o['live'], 'near', o['near'], 'cand', o['cand'], 'covers', o['covers'], '| rate old %.4f now %.4f (z %.2f) | mean d %.1f / %.1f m | mean weight %.3f / %.3f | lines %d / %d | ms %s / %s' % (a['rate'], b['rate'], z, a['meanD'], b['meanD'], a['meanHot'], b['meanHot'], a['lines'], b['lines'], a['ms'], b['ms']), flush=True)
            print('   bins of 20 m from 140 m: old', [round(x, 3) for x in a['bins']], 'now', [round(x, 3) for x in b['bins']], flush=True)
        print('place:', 'PASS' if okp else 'FAIL', flush=True)
    else: print('place: this build has no grid (the old viePlace)')
    out['place'] = r

if 'pre' in PARTS:
    r = await JA("""(async () => { const G = __game, R = G.trafic, V = G.vie; if (typeof G.viePrebuild !== 'function') return { has: false };
      /* as on entering the level: nothing built (the keys left, the walkers' net forgotten) */
      R.key = ''; V.key = ''; G.game.state = 'pause';
      const stop = G.updateTrafic; let calls = 0;
      R.key = 'x'; V.key = 'x'; const g0 = R.g, vg0 = V.g; V.net = null; V.netFor = null;
      const t0 = performance.now(); await G.viePrebuild(); const ms = performance.now() - t0;
      const o = { has: true, ms: +ms.toFixed(1), rebuiltCars: !!R.g && R.g !== g0, rebuiltWalkers: !!V.g && V.g !== vg0, net: !!V.net, keyT: R.key, keyV: V.key, first: R.first === true && V.first === true };
      const g1 = R.g, vg1 = V.g, n1 = V.net; G.game.state = 'play'; const t1 = performance.now(); G.updateTrafic(1 / 30); o.firstUpdateMs = +(performance.now() - t1).toFixed(2);
      o.kept = R.g === g1 && V.g === vg1 && V.net === n1; o.cars = R.cars.filter((c) => c.on).length; o.walkers = V.ppl.filter((p) => p.on).length;
      const t2 = performance.now(); await G.viePrebuild(); o.againMs = +(performance.now() - t2).toFixed(1); o.idempotent = R.g === g1 && V.g === vg1 && V.net === n1;
      /* trafic.json failed or not there: returns at once, builds nothing */
      const d = R.data; R.data = null; R.failed = true; const t3 = performance.now(); await G.viePrebuild(); o.failedMs = +(performance.now() - t3).toFixed(2); R.data = d; R.failed = false; o.failedKept = R.g === g1;
      return o; })()""")
    out['pre'] = r; print('pre', r, flush=True)
    if r.get('has'): print('pre:', 'PASS' if r['rebuiltCars'] and r['rebuiltWalkers'] and r['net'] and r['kept'] and r['idempotent'] and r['failedKept'] and r['failedMs'] < 5 and r['cars'] > 0 else 'FAIL', flush=True)

open(OUT + '/ktrafic-' + TAG + '.json', 'w').write(json.dumps(out))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l][:6])
