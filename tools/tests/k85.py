# The soft canopy of the calanques (4 December 2026, 65-canopee.js): crowns one brushes, trunks that stay solid.
#  PART=crowns: in global-cal1 (?lieu=goudes), pines picked from city.col.can; the craft's own updateDrone (the page's loop stopped with
#     cine.puppet, 1/120 s steps run by the test) is thrown along x through a crown at 2, 5 and 9 units/s (8, 20, 36 m/s), through its
#     centre, its top (0.6 of the half-height up) and its side (0.8 of the radius off), in the modes assist, manual and acro; the same run
#     2 crown widths beside it in open air is the control. PASS: never crashed, no collision in the crown, slowed against the control,
#     never below 25 % of the control's speed.
#  PART=trunk: thrown into the trunk at mid height at 1.5 and 7 units/s: a collision at 1.5 (no crash), a crash at 7 (assist rule, impact > 5).
#  PART=old: global-s6 (Borély, not a canopy district): city.col.can is null and crowns are still hard spheres there.
#  PART=build: cal2, cal0 and Jarre opened: crowns in the soft grid, its build time (canopIndex) and size.
#  PART=perf: canopStep timed in an empty cell and inside a crown (200 000 calls each), and the mean per step over the crown runs.
#  PART=shots: FPV stills while brushing a crown (needles) into ~/Downloads/Tarpin-Haut-visuels/13-steam-chantiers/canopee/.
# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k85.py
import json, os, base64
async def J(js):
    v = await page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"); return json.loads(v) if v else None
PART = os.environ.get('PART', 'all'); PARTS = set(PART.split(','))      # one part, or several: PART=trunk,perf
OUTV = os.path.expanduser('~/Downloads/Tarpin-Haut-visuels/13-steam-chantiers/canopee')
async def ready():
    for n in range(150):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return n
async def open_(q):
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + q); n = await ready()
    await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1500); return n
DIST = "__game.dist.list[__game.dist.cur].id"
HELPERS = """(() => { const G = __game; window.K = {};
  // crowns well apart from others and from buildings, with a good size: the test's subjects
  K.pick = (n) => { const C = G.city.col.can, D = C.d, out = [], o = G.city.off;
    for (let i = 0; i < C.N && out.length < n; i += 13) { const x = D[i * 7], y = D[i * 7 + 1], z = D[i * 7 + 2], rx = D[i * 7 + 3], ry = D[i * 7 + 4];
      if (rx < 0.4 || ry < 0.3) continue; let lone = true;
      for (let j = 0; j < C.N && lone; j++) { if (j === i) continue; const dx = D[j * 7] - x, dz = D[j * 7 + 2] - z; if (Math.abs(dx) < rx + D[j * 7 + 3] + 0.6 && Math.abs(dz) < rx + D[j * 7 + 3] + 0.3) lone = false; }
      if (!lone) continue; let clear = true;
      for (let s = -rx - 0.4; s <= rx + 0.4 && clear; s += 0.1) for (const dz of [0, 0.8 * rx]) if (G.citySurf(x + s + o.x, z + dz + o.z) - o.y > y - ry * 0.6) clear = false;       // ground and roofs under the crown's lower part along the paths
      if (clear) out.push({ i, x, y, z, rx, ry }); }
    return out; };
  K.stats = () => { const C = G.city.col.can, D = C.d, rx = [], ry = []; for (let i = 0; i < C.N; i++) { rx.push(D[i * 7 + 3] * G.city.col.S); ry.push(D[i * 7 + 4] * G.city.col.S); } rx.sort((a, b) => a - b); ry.sort((a, b) => a - b); const q = (a, f) => +a[Math.floor(f * (a.length - 1))].toFixed(2); return { rx: [q(rx, 0.1), q(rx, 0.5), q(rx, 0.9)], ry: [q(ry, 0.1), q(ry, 0.5), q(ry, 0.9)] }; };
  // a throw along +x with the craft's own physics; returns speed at exit against speed at entry, hits, state
  K.run = (x0, y, z, v, mode, steps) => { const d = G.drone, o = G.city.off, h = 1 / 120; G.settings.mode = mode; G.cine.puppet = true;
    d.state = 'fly'; d.t = 0; d.pos.set(x0 + o.x, y + o.y, z + o.z); d.vel.set(v, 0, 0); d.yaw = -Math.PI / 2; d.quat.setFromEuler(new G.THREE.Euler(0, d.yaw, 0)); d.pr = d.rr = d.yawRate = 0; d.shake = 0; d.landed = false; d.grounded = false;
    if (G.acro && G.acro.r) G.acro.r.fill(0.3);
    const inp = G.input; let hits = 0, inside = 0, minV = 1e9, maxShake = 0, crashed = false, n0 = G.fxSmoke ? 0 : 0;
    const t0 = G.canop.stepMs, c0 = G.canop.n, l0 = G.canop.lost;
    for (let s = 0; s < steps; s++) { inp.pitch = 0; inp.roll = 0; inp.yaw = 0; inp.throttle = 0;
      const p0 = d.pos.clone(), v0 = d.vel.clone(); G.updateDrone(h);
      if (G.canop.depth > 0) inside++; maxShake = Math.max(maxShake, d.shake); if (d.state !== 'fly') crashed = true; minV = Math.min(minV, Math.abs(d.vel.x)); }
    return { sp: +d.vel.length().toFixed(3), vx: +d.vel.x.toFixed(3), vy: +d.vel.y.toFixed(3), x: +(d.pos.x - o.x - x0).toFixed(3), inside, crashed, maxShake: +maxShake.toFixed(3), state: d.state, ms: (G.canop.stepMs - t0) / Math.max(1, G.canop.n - c0), lost: +((G.canop.lost - l0) / v).toFixed(3) }; };
  // hits counted with a plain sphere along the same path (no physics): the collision grid sees nothing but the trunk
  K.hits = (x0, x1, y, z) => { const o = G.city.off, V = G.THREE.Vector3; let h = 0; for (let x = x0; x <= x1; x += 0.02) { const p = new V(x + o.x, y + o.y, z + o.z); G.collide(p, 0.13, () => { h++; }); } return h; };
  return true; })()"""
if PARTS & {'all', 'crowns', 'perf', 'trunk', 'shots'}:
    await open_('lieu=goudes'); print('level', await J(DIST))
    await page.evaluate(HELPERS)
    info = await J("({ N: __game.city.col.can && __game.city.col.can.N, gw: __game.city.col.can && __game.city.col.can.gw, idx: __game.city.col.can && __game.city.col.can.idx.length, ms: __game.city.col.can && +__game.city.col.can.ms.toFixed(2), t1: __game.city.col.items.filter((i) => i.t === 1).length })")
    print('canopy', info, 'PASS' if info['N'] and info['t1'] == 0 else 'FAIL', 'crowns out of the collision grid')
    print('crown sizes m (10/50/90 %)', await J("K.stats()")); trees = await J("K.pick(6)"); print('picked', len(trees), [(round(t['rx'] * 4, 1), round(t['ry'] * 4, 1)) for t in trees])
if PARTS & {'all', 'crowns'}:
    rows, ok = [], True
    for t in trees[:3]:
        for where in ('centre', 'top', 'side'):
            y = t['y'] + (0.6 * t['ry'] if where == 'top' else 0); z = t['z'] + (0.8 * t['rx'] if where == 'side' else 0)
            h = await J("K.hits(%f, %f, %f, %f)" % (t['x'] - t['rx'] - 0.3, t['x'] + t['rx'] + 0.3, y, z))
            for mode in ('assist', 'manual', 'acro'):
                for v in (2, 5, 9):
                    span = 2 * t['rx'] + 0.5; steps = int(120 * span / v) + 1; x0 = t['x'] - t['rx'] - 0.25
                    a = await J("K.run(%f, %f, %f, %f, '%s', %d)" % (x0, y, z, v, mode, steps))
                    b = await J("(() => { const C = __game.city.col, k = C.can; C.can = null; try { return K.run(%f, %f, %f, %f, '%s', %d); } finally { C.can = k; } })()" % (x0, y, z, v, mode, steps))      # control: the same throw with the canopy off
                    ratio = a['sp'] / b['sp'] if b['sp'] else 0      # speeds, not their x: the rate jolt may turn the craft a little
                    good = not a['crashed'] and a['inside'] > 0 and b['inside'] == 0 and h == 0 and ratio > 0.25 and 0.005 < a['lost'] < 0.75
                    ok = ok and good
                    rows.append((t['i'], where, mode, v, a['lost'], round(ratio, 3), a['inside'], a['maxShake'], a['state'], h, 'ok' if good else 'BAD'))
    for r in rows: print('crown (tree, where, mode, u/s, drag share, exit/control, steps inside, max shake, state, hits, verdict)', r)
    import statistics
    for where in ('centre', 'top', 'side'):
        for v in (2, 5, 9):
            rs = [r[4] for r in rows if r[1] == where and r[3] == v]; ks = [r[5] for r in rows if r[1] == where and r[3] == v]; print('drag took (share of entry speed)', where, v, 'u/s mean', round(statistics.mean(rs), 3), 'max', max(rs), '| exit speed against control mean', round(statistics.mean(ks), 3), 'min', min(ks))
    print('PASS' if ok else 'FAIL', 'crowns slow, never stop, never crash')
if PARTS & {'all', 'trunk'}:
    # each trunk met from a side where the ground stays clear of the path (on a slope, coming downhill hits the ground first): the craft's
    # own updateDrone in assist, the trunk's collision answering with the usual rule (impact > 5 units/s: crash)
    await page.evaluate("""(() => { const G = __game;
      K.trunk = (t, y, v) => { const o = G.city.off, d = G.drone, h = 1 / 120; let best = null;
        for (let k = 0; k < 16 && !best; k++) { const a = k * Math.PI / 8, c = Math.cos(a), s = Math.sin(a); let ok = true;
          for (let r = 0.12; r <= 0.75 && ok; r += 0.03) if (G.citySurf(t.x - c * r + o.x, t.z - s * r + o.z) - o.y > y - 0.2) ok = false;
          if (ok) best = [c, s]; }
        if (!best) return { none: true };
        const [c, s] = best; G.settings.mode = 'assist'; G.cine.puppet = true; d.state = 'fly'; d.t = 0; d.pos.set(t.x - c * 0.6 + o.x, y + o.y, t.z - s * 0.6 + o.z); d.vel.set(v * c, 0, v * s); d.pr = d.rr = d.yawRate = 0; d.landed = d.grounded = false;
        let crashed = false, hit = false; const R = 0.13, tr = 0.3 / G.city.col.S;
        for (let i = 0; i < 90; i++) { G.updateDrone(h); if (d.state !== 'fly') crashed = true; if (Math.hypot(d.pos.x - o.x - t.x, d.pos.z - o.z - t.z) < R + tr + 0.01) hit = true; }
        const along = (d.pos.x - o.x - (t.x - c * 0.6)) * c + (d.pos.z - o.z - (t.z - s * 0.6)) * s;
        return { crashed, state: d.state, along: +along.toFixed(3), touched: hit }; };
      return true; })()""")
    res = []
    for t in trees[:4]:
        seg = await J("(() => { const it = __game.city.col.items.find((i) => i.t === 0 && Math.abs(i.ax - %f) < 1e-4 && Math.abs(i.az - %f) < 1e-4); return it ? [it.y0, it.y1, it.r] : null; })()" % (t['x'], t['z']))
        y = (seg[0] + seg[1]) / 2; print('trunk segment', t['i'], [round(v, 3) for v in seg], 'm tall', round((seg[1] - seg[0]) * 4, 1))      # mid height of the trunk's own capsule (the build's ground, not the cliff ground)
        for v in (1.5, 7):
            a = await J("K.trunk(%s, %f, %f)" % (json.dumps(t), y, v))
            res.append((t['i'], v, a))
    for r in res: print('trunk (tree, u/s, result)', r)
    met = [r for r in res if not r[2].get('none')]
    good = len(met) >= 4 and all((r[1] < 2 and not r[2]['crashed'] and r[2]['along'] < 0.6 - 0.2) or (r[1] > 5 and r[2]['crashed']) for r in met)
    print('PASS' if good else 'FAIL', 'trunk solid: held at 1.5 u/s without a crash (never past the trunk), crash at 7 u/s')
if PARTS & {'all', 'perf'}:
    t = trees[0]
    r = await J("""(() => { const G = __game, d = G.drone, o = G.city.off; G.cine.puppet = true; d.state = 'fly'; d.vel.set(0, 0, 0); const N = 200000, out = {};
      d.pos.set(%f + o.x, %f + 40 + o.y, %f + 40 + o.z); let a = performance.now(); for (let i = 0; i < N; i++) G.canopStep(1 / 120); out.emptyUs = (performance.now() - a) / N * 1000;
      d.pos.set(%f + o.x, %f + o.y, %f + o.z); a = performance.now(); for (let i = 0; i < N; i++) { d.vel.set(0.001, 0, 0); G.canopStep(1 / 120); } out.insideUs = (performance.now() - a) / N * 1000; out.depth = G.canop.depth;
      const C = G.city.col.can; let mx = 0, sum = 0, ne = 0; for (let c = 0; c < C.gw * C.gw; c++) { const k = C.off[c + 1] - C.off[c]; if (k) { ne++; sum += k; } if (k > mx) mx = k; } out.cellMax = mx; out.cellMean = +(sum / Math.max(1, ne)).toFixed(2);
      out.buildBytes = C.d.byteLength + C.off.byteLength + C.idx.byteLength; return out; })()""" % (t['x'], t['y'], t['z'], t['x'], t['y'], t['z']))
    print('perf', r)
    print('PASS' if r['emptyUs'] < 2 and r['insideUs'] < 20 else 'CHECK', 'canopStep microseconds')
if PARTS & {'all', 'shots'}:
    os.makedirs(OUTV, exist_ok=True)
    t = trees[1] if len(trees) > 1 else trees[0]
    for name, mode, view, v in (('fpv-centre', 'acro', 'fpv', 4), ('poursuite', 'assist', 'chase', 3)):
        await page.evaluate("(() => { const G = __game; G.setQuality('high', true); G.setAmbiance('jour'); G.settings.cam = '%s'; G.cine.on = false; })()" % view)
        await page.wait_for_timeout(1500)
        x0 = t['x'] - t['rx'] - 0.8
        await J("K.run(%f, %f, %f, %f, '%s', 1)" % (x0, t['y'] + 0.25 * t['ry'], t['z'], v, mode)); await page.evaluate("(() => { const G = __game, v = G.drone.vel.clone(), p = G.drone.pos.clone(); window._kv = [v, p]; })()"); await page.wait_for_timeout(1200); await page.evaluate("(() => { const G = __game; G.drone.vel.copy(_kv[0]); G.drone.pos.copy(_kv[1]); })()")      # let the page draw a second there (the tiles of near trees follow the camera five times a second)
        for k in range(60):
            await page.evaluate("(() => { const G = __game; G.updateDrone(1 / 120); G.updateDrone(1 / 120); })()")
            if k in (34, 44, 54):
                await page.evaluate("(() => { const G = __game; G.frame(performance.now()); })()")
                d = await page.screenshot(type='jpeg', quality=88); fn = '%s/k85-%s-%d.jpg' % (OUTV, name, k); open(fn, 'wb').write(d)
                print('shot', fn, await J("({ depth: +__game.canop.depth.toFixed(3), I: +__game.canop.I.toFixed(3), sway: __game.canop.sway.map((s) => s && +s.a.toFixed(4)) })"))
if PARTS & {'all', 'build'}:
    for q in ('lieu=marseilleveyre', 'lieu=montredon', 'lieu=jarre'):
        await open_(q); print('build', q, await J(DIST), await J("(() => { const C = __game.city.col.can; return C ? { N: C.N, ms: +C.ms.toFixed(2), kB: Math.round((C.d.byteLength + C.off.byteLength + C.idx.byteLength) / 1024), t1: __game.city.col.items.filter((i) => i.t === 1).length } : null; })()"))
if PARTS & {'all', 'old'}:
    await open_('lieu=chateau-borely')
    print('old level', await J(DIST), await J("({ can: __game.city.col.can, t1: __game.city.col.items.filter((i) => i.t === 1).length })"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
