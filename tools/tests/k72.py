# Calanques step 2 (3 December 2026): the districts global-cal2 « Marseilleveyre » and global-ile1 « Jarre ».
#  D=cal2 (default) or D=ile1 picks the district.
#  PART=enter: from cal1 (Callelongue, or off Maïre for Jarre), hovering near the border until the district is built as a neighbour (time,
#     slices, worst slice), then carried across: it becomes the city; the craft then crosses the border back and forth on its own physics
#     (no wall); nature counted; ?lieu=<the district's place> opens in it.
#  PART=cliff: spheres of the drone's radius pushed at 2 m/s into the steepest faces at three heights (as k71): never through.
#  PART=perf: frame time (gl.finish, 120 frames, three runs) at the border with the district built, and inside it.
#  PART=shots: stills (CAMS as k66, or the district's own list) into /home/claude/test/k72-<D>-<name>.jpg.
# Run: GL=gpu D=cal2 .venv/bin/python tools/tests/run.py tools/tests/k72.py
import json, os, base64
async def J(js):
    v = await page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"); return json.loads(v) if v else None
PART = os.environ.get('PART', 'all'); SKY = os.environ.get('SKY', 'jour'); D = os.environ.get('D', 'cal2')
CFG = {
  'cal2': dict(id='global-cal2', start='callelongue', hover=(-238, 2300), axis='x', cross=(-240, -205), at=2300, lieu='marseilleveyre',
               inside=(-120, 2350, -60, 2470), cams=[
                 ['sommet', -160, 2010, 140, -76, 2075, 60, 60],          # the summit of Marseilleveyre from the north-west
                 ['calanque', -90, 2520, 40, -63, 2470, 5, 60],            # the Calanque de Marseilleveyre from the sea
                 ['falaises', 100, 2470, 50, 200, 2380, 40, 60],           # the cliffs of Podestat and the Piade from the sea
                 ['escu', 250, 2430, 60, 295, 2380, 20, 60],               # the Calanque de l'Escu
                 ['plateau', -100, 2380, 8, -60, 2330, 3, 65],             # low over the plateau of the Mounine
                 ['couture-cal1', -330, 2330, 150, -100, 2300, 40, 60]]),  # from over Callelongue east, across the seam
  'ile1': dict(id='global-ile1', start='callelongue', hover=(-300, 2535), axis='z', cross=(2540, 2575), at=-300, lieu='jarre',
               inside=(-242, 2700, -300, 2760), cams=[
                 ['jarre', -180, 2660, 80, -242, 2764, 20, 60],            # Jarre from the north-east
                 ['jarron', -300, 2700, 40, -353, 2723, 5, 60],            # Jarron and the strait
                 ['cabre', -212, 2740, 30, -213, 2756, 3, 65],             # the Calanque de la Cabre
                 ['detroit', -330, 2560, 120, -280, 2720, 20, 60]])}[D]   # from off Maïre across the strait
async def ready():
    for n in range(150):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return n
async def open_(q):
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + q); n = await ready()
    await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1500); return n
DIST = "__game.dist.list[__game.dist.cur].id"
def put(x, z, up=30): return "(() => { const d = __game.drone; d.pos.x = %f; d.pos.z = %f; d.pos.y = Math.max(__game.world.groundAt(d.pos.x, d.pos.z), 0) + %f; d.vel.set(0, 0, 0); })()" % (x, z, up)
async def carry(target):
    a, b = CFG['cross']; v = a
    while v <= b:
        x, z = (v, CFG['at']) if CFG['axis'] == 'x' else (CFG['at'], v)
        await page.evaluate(put(x, z)); await page.wait_for_timeout(400)
        if await J(DIST) == target: return True
        v += 2.5
    return False
if PART in ('all', 'enter'):
    await open_('lieu=' + CFG['start']); print('start', await J(DIST))
    built = None
    for k in range(120):
        await page.evaluate(put(*CFG['hover'])); await page.wait_for_timeout(500)
        b = await J("__game.dist.built")
        if b and b.get('id') == CFG['id']: built = b; break
    print(D, 'as a neighbour', built)
    print('PASS' if built else 'FAIL', 'built; worst slice ms', built and built.get('worst'))
    ok = await carry(CFG['id']); print('carried in', ok, await J(DIST))
    # back across the border and over it again on the craft's own physics, 15 m/s, 20 m up
    ax = CFG['axis']
    edge = {'cal2': -225, 'ile1': 2550}[D]
    for sgn in (-1, 1):
        r = await J("""(async () => { const G = __game, d = G.drone, ax = '%s', e = %f, s = %d, at = %f; const p0 = e - s * 10;
          if (ax === 'x') d.pos.set(p0, 0, at); else d.pos.set(at, 0, p0); d.pos.y = Math.max(G.world.groundAt(d.pos.x, d.pos.z), 0) + 20 / 4; d.state = 'fly'; d.landed = false;
          const out = []; for (let i = 0; i < 70; i++) { await new Promise((r) => setTimeout(r, 100)); d.vel.set(ax === 'x' ? s * 15 / 4 : 0, 0, ax === 'z' ? s * 15 / 4 : 0); out.push(+(ax === 'x' ? d.pos.x : d.pos.z).toFixed(2)); }
          return { from: p0, last: out[out.length - 1], d: G.dist.list[G.dist.cur].id, state: d.state }; })()""" % (ax, edge, sgn, CFG['at']))
        crossed = (r['last'] - edge) * sgn > 2
        print('crossing', sgn, r, 'PASS' if crossed else 'FAIL: stopped at the border')
    await carry(CFG['id'])
    print('nature', await J("({ d: %s, cliffs: __game.nature.lastCliffs, veg: __game.nature.lastVeg, trails: __game.nature.lastTrails, items3: __game.city.col.items.filter((i) => i.t === 3).length, buildings: __game.city.data.buildings ? __game.city.data.buildings.length : null })" % DIST))
    n = await open_('lieu=' + CFG['lieu'])
    r = await J("({ d: %s, x: +__game.drone.pos.x.toFixed(1), z: +__game.drone.pos.z.toFixed(1) })" % DIST)
    print('lieu', CFG['lieu'], r, 'PASS' if r['d'] == CFG['id'] else 'FAIL')
if PART in ('all', 'cliff'):
    await open_('lieu=' + CFG['lieu']); print('level', await J(DIST))
    r = await J("""(() => { const G = __game, C = G.city.col, n = C.n, cg = C.cg, hg = C.hg, g = C.gnd, m = C.cliff, S = C.S, o = G.city.off, out = { quads: 0, tests: [] };
      if (!m) return { error: 'no cliff mask' }; for (let i = 0; i < m.length; i++) out.quads += m[i];
      const X = (c) => -hg + (c + 0.5) * cg, R = 0.1;
      const cand = []; for (let r = 2; r < n - 3; r += 3) for (let c = 2; c < n - 3; c += 3) { const i = r * n + c; if (!m[i]) continue; const lo = Math.min(g[i], g[i + 1], g[i + n], g[i + n + 1]), hi = Math.max(g[i], g[i + 1], g[i + n], g[i + n + 1]); cand.push([lo, hi, r, c]); }
      for (const want of [5, 30, 80]) {
        let best = null; for (const q of cand) { const alt = (q[0] + q[1]) / 2 * S + G.city.data.head.alt0; if (Math.abs(alt - want) < 4 && (q[1] - q[0]) * S > 3 && (!best || (q[1] - q[0]) > (best[1] - best[0]))) best = q; }
        if (!best) { out.tests.push({ want, none: true }); continue; }
        const [lo, hi, r, c] = best, x = X(c + 0.5), z = X(r + 0.5), gx = (C.groundAt(x + cg, z) - C.groundAt(x - cg, z)), gz = (C.groundAt(x, z + cg) - C.groundAt(x, z - cg));
        const L = Math.hypot(gx, gz) || 1, ux = gx / L, uz = gz / L, y = (lo + hi) / 2;
        const p = new G.THREE.Vector3(x - ux * 2, y, z - uz * 2), V = G.THREE.Vector3; let hits = 0;
        for (let s = 0; s < 400; s++) { p.x += ux * 2 / S / 60; p.z += uz * 2 / S / 60; const w = new V(p.x + o.x, p.y + o.y, p.z + o.z); G.collide(w, R, () => { hits++; }); p.set(w.x - o.x, w.y - o.y, w.z - o.z); }
        const fc = Math.floor((p.x + hg) / cg - 0.5), fr = Math.floor((p.z + hg) / cg - 0.5), i = fr * n + fc;
        out.tests.push({ want, drop: +((hi - lo) * S).toFixed(1), hits, inRockQuad: !m[i] && p.y < Math.min(g[i], g[i + 1], g[i + n], g[i + n + 1]) });
      }
      const q = cand[cand.length >> 1]; if (q) { const x = X(q[3] + 0.5), z = X(q[2] + 0.5); out.groundLow = +(C.groundAt(x, z) - q[0]).toFixed(5); }
      return out; })()""")
    print('cliff', r)
    print('PASS' if r.get('tests') and all(t.get('none') or (t['hits'] > 0 and not t['inRockQuad']) for t in r['tests']) and r.get('groundLow') == 0 else 'FAIL', 'cliff collisions')
    print('core', await J("(async () => { await __game.natureParc(); return { here: __game.natureCoreWorld(__game.drone.pos.x, __game.drone.pos.z) }; })()"))
if PART in ('all', 'perf'):
    await open_('lieu=' + CFG['start'])
    for k in range(60):
        await page.evaluate(put(*CFG['hover'], 20)); await page.wait_for_timeout(500)
        b = await J("__game.dist.built")
        if b and b.get('id') == CFG['id'] and k > 10: break
    print('built', await J("({ cur: %s, near: __game.dist.list.filter((d) => d.state).map((d) => d.id), last: __game.dist.built })" % DIST))
    hx, hz = CFG['hover']; ix, iz, lx2, lz2 = CFG['inside']
    for where, (px, pz, lx, lz) in {'border': (hx, hz, ix, iz), 'inside': (ix, iz, lx2, lz2)}.items():
        if where == 'inside': await carry(CFG['id'])
        await page.evaluate("(() => { const G = __game; G.setQuality('high', true); G.setAmbiance('jour'); const d = G.drone; d.pos.set(%f, Math.max(G.world.groundAt(%f, %f), 0) + 15, %f); d.vel.set(0, 0, 0); G.cine.on = true; G.cine.puppet = true; G.cine.pos.set(%f, Math.max(G.world.groundAt(%f, %f), 0) + 12, %f); G.cine.look.set(%f, 0, %f); G.cine.fov = 60; })()" % (px, px, pz, pz, px, px, pz, pz, lx, lz))
        await page.wait_for_timeout(4000)
        for r in range(3):
            print(where, 'busy ms', await page.evaluate("(() => { const G = __game, gl = G.renderer.getContext(), t = []; let T = 1e7; for (let i = 0; i < 120; i++) { const a = performance.now(); T += 16; G.frame(T); gl.finish(); t.push(performance.now() - a); } t.sort((a, b) => a - b); return { mean: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2), p50: +t[60].toFixed(2), p95: +t[114].toFixed(2) }; })()"),
                  await J("({ d: %s, calls: __game.renderer.info.render.calls, tris: __game.renderer.info.render.triangles, tex: __game.renderer.info.memory.textures, geo: __game.renderer.info.memory.geometries, live: __game.nature.sets.map((s) => s.live.size) })" % DIST))
if PART in ('all', 'shots'):
    cams = json.loads(os.environ['CAMS']) if os.environ.get('CAMS') else CFG['cams']
    await open_('lieu=' + CFG['lieu']); print('level', await J(DIST))
    await page.evaluate("""(() => { const G = __game, V = G.drone.pos.constructor, S = G.city.col.S; G.QUALITY.medium.samples = 0; G.setQuality('high', true); G.setAmbiance('""" + SKY + """'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
      T.gy = (x, z) => { try { const y = G.citySurf(x, z); return Number.isFinite(y) ? Math.max(0, y) : 0; } catch { return 0; } };
      T.go = async (x, z) => { const L = G.dist.list; G.drone.pos.x = x; G.drone.pos.z = z; G.drone.vel.set(0, 0, 0); const j = L.findIndex((d) => d.box && x > d.box[0] && x < d.box[2] && z > d.box[1] && z < d.box[3]); if (j >= 0 && j !== G.dist.cur) await Promise.race([G.districtGoto(j), new Promise((r) => setTimeout(r, 150000))]); return G.dist.list[G.dist.cur].id; };
      T.cam = (x, z, h, lx, lz, lh, fov) => { const d = G.drone, L = new V(lx, T.gy(lx, lz) + lh / S, lz), P = new V(x, T.gy(x, z) + h / S, z); G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.set(x, P.y + 40 / S, z); d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; d.group.visible = false; };
      T.shot = async (n = 8) => { for (let k = 0; k < 3; k++) { G.updateFacadeLod(1); for (let w = 0; w < 60 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); }; })()""")
    await page.wait_for_timeout(3000)
    for name, x, z, h, lx, lz, lh, fov in cams:
        dd = await page.evaluate("T.go(%f, %f)" % (lx, lz)); await page.wait_for_timeout(2500)
        await page.evaluate("T.cam(%f, %f, %f, %f, %f, %f, %f)" % (x, z, h, lx, lz, lh, fov))
        for k in range(30): await page.evaluate("__game.natureFrame(0.016)")
        await page.evaluate("T.shot(12)"); await page.wait_for_timeout(1000)
        d = await page.evaluate("T.shot()"); open('/home/claude/test/k72-%s-%s.jpg' % (D, name), 'wb').write(base64.b64decode(d.split(',')[1]))
        print('shot', name, dd)
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
