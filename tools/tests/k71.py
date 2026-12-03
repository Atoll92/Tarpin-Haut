# Calanques step 1 (3 December 2026): the district global-cal1 « Les Goudes · Callelongue · Maïre » and the nature module (52-nature.js).
#  PART=enter: from Montredon (cal0) carried south across z = 2025 units: cal1 is fetched and built as a neighbour (time, slices, worst
#     slice), then becomes the city; cliffs, vegetation, trails counted; ?lieu=goudes opens in it.
#  PART=cliff: spheres of the drone's radius pushed at 2 m/s into the steepest faces whose middle stands 5, 30 and 80 m above the sea: never through
#     (the sphere stays on the open side of the face), the ground under a cliff quad is its lowest corner.
#  PART=parc: the core of the park: the banner on entering, no delivery point in it, the scooter kept to the roads.
#  PART=perf: frame time at the border of cal0 looking south, with cal1 built as a neighbour; then inside cal1 (busy ms with gl.finish).
#  PART=shots: stills (CAMS as k66) into /home/claude/test/k71-<name>.jpg.
# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k71.py
import json, os, base64
async def J(js):
    v = await page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"); return json.loads(v) if v else None
PART = os.environ.get('PART', 'all'); SKY = os.environ.get('SKY', 'jour')
async def ready():
    for n in range(150):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return n
async def open_(q):
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + q); n = await ready()
    await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1500); return n
DIST = "__game.dist.list[__game.dist.cur].id"
async def carry(x, z0, z1, target, step=2.5):
    k = 0; z = z0
    while z <= z1:
        await page.evaluate("(() => { const d = __game.drone; d.pos.x = %f; d.pos.z = %f; d.pos.y = Math.max(__game.world.groundAt(d.pos.x, d.pos.z), 0) + 30; d.vel.set(0, 0, 0); })()" % (x, z))
        await page.wait_for_timeout(400)
        if await J(DIST) == target: return True
        z += step
    return False
if PART in ('all', 'enter'):
    await open_('lieu=mont-rose'); print('start', await J(DIST))
    built = None
    for k in range(80):                                                 # hover near the border until cal1 is built as a neighbour
        await page.evaluate("(() => { const d = __game.drone; d.pos.x = -520; d.pos.z = 1990; d.pos.y = Math.max(__game.world.groundAt(-520, 1990), 0) + 30; d.vel.set(0, 0, 0); })()"); await page.wait_for_timeout(500)
        b = await J("__game.dist.built")
        if b and b.get('id') == 'global-cal1': built = b; break
    print('cal1 as a neighbour', built)
    print('PASS' if built and built['worst'] < 60 else 'CHECK', 'worst slice ms', built and built['worst'])
    ok = await carry(-520, 2000, 2060, 'global-cal1'); print('carried into cal1', ok, await J(DIST))
    print('nature', await J("({ cliffs: __game.nature.lastCliffs, veg: __game.nature.lastVeg, trails: __game.nature.lastTrails, items3: __game.city.col.items.filter((i) => i.t === 3).length })"))
    for f in range(40): await page.wait_for_timeout(100)
    print('tiles live', await J("__game.nature.sets.map((s) => ({ d: s.d, live: s.live.size }))"))
    print('goudes', await open_('lieu=goudes') is not None, await J("({ d: %s, x: +__game.drone.pos.x.toFixed(1), z: +__game.drone.pos.z.toFixed(1) })" % DIST))
if PART in ('all', 'cliff'):
    await open_('lieu=goudes'); print('level', await J(DIST))
    r = await J("""(() => { const G = __game, C = G.city.col, n = C.n, cg = C.cg, hg = C.hg, g = C.gnd, m = C.cliff, S = C.S, o = G.city.off, out = { quads: 0, tests: [] };
      if (!m) return { error: 'no cliff mask' }; for (let i = 0; i < m.length; i++) out.quads += m[i];
      const X = (c) => -hg + (c + 0.5) * cg, R = 0.1;
      // tall faces: cliff quads whose drop is the largest, picked at three heights over their foot (5, 30, 80 m)
      const cand = []; for (let r = 2; r < n - 3; r += 3) for (let c = 2; c < n - 3; c += 3) { const i = r * n + c; if (!m[i]) continue; const lo = Math.min(g[i], g[i + 1], g[i + n], g[i + n + 1]), hi = Math.max(g[i], g[i + 1], g[i + n], g[i + n + 1]); cand.push([lo, hi, r, c]); }
      for (const want of [5, 30, 80]) {
        let best = null; for (const q of cand) { const alt = (q[0] + q[1]) / 2 * S + G.city.data.head.alt0; if (Math.abs(alt - want) < 4 && (q[1] - q[0]) * S > 3 && (!best || (q[1] - q[0]) > (best[1] - best[0]))) best = q; }      // the face of greatest drop whose middle stands at that altitude
        if (!best) { out.tests.push({ want, none: true }); continue; }
        const [lo, hi, r, c] = best, x = X(c + 0.5), z = X(r + 0.5), gx = (C.groundAt(x + cg, z) - C.groundAt(x - cg, z)), gz = (C.groundAt(x, z + cg) - C.groundAt(x, z - cg));
        const L = Math.hypot(gx, gz) || 1, ux = gx / L, uz = gz / L, y = (lo + hi) / 2;          // uphill direction: the face is met going uphill
        const p = new G.THREE.Vector3(x - ux * 2, y, z - uz * 2), V = G.THREE.Vector3; let hits = 0, through = false, minAbove = 1e9;
        for (let s = 0; s < 400; s++) { p.x += ux * 2 / S / 60; p.z += uz * 2 / S / 60; const w = new V(p.x + o.x, p.y + o.y, p.z + o.z); G.collide(w, R, () => { hits++; }); p.set(w.x - o.x, w.y - o.y, w.z - o.z);
          const gy = C.groundAt(p.x, p.z); }
        // through = the sphere's centre ended inside the rock: below the surface the bilinear grid gives there, and not on a cliff quad
        const fc = Math.floor((p.x + hg) / cg - 0.5), fr = Math.floor((p.z + hg) / cg - 0.5), i = fr * n + fc, bil = Math.max(g[i], g[i + 1], g[i + n], g[i + n + 1]);
        out.tests.push({ want, drop: +((hi - lo) * S).toFixed(1), hits, moved: +(Math.hypot(p.x - (x - ux * 2), p.z - (z - uz * 2)) * S).toFixed(2), inRockQuad: !m[i] && p.y < Math.min(g[i], g[i + 1], g[i + n], g[i + n + 1]) });
      }
      // the ground on a cliff quad is its lowest corner
      const q = cand[cand.length >> 1]; if (q) { const x = X(q[3] + 0.5), z = X(q[2] + 0.5); out.groundLow = +(C.groundAt(x, z) - q[0]).toFixed(5); }
      return out; })()""")
    print('cliff', r)
    print('PASS' if r.get('tests') and all(t.get('none') or (t['hits'] > 0 and not t['inRockQuad']) for t in r['tests']) and r.get('groundLow') == 0 else 'FAIL', 'cliff collisions')
if PART in ('all', 'parc'):
    await open_('lieu=goudes')
    await page.wait_for_timeout(1500)
    r = await J("""(async () => { const G = __game; await G.natureParc(); const S = G.city.col.S, out = {};
      // a point of the core inland of the Goudes, and the village (a hole in the core)
      out.coreAtMarseilleveyre = G.natureCore(-1700, 8700); out.coreAtGoudes = G.natureCore(-2432, 8820); out.coreAtCallelongue = G.natureCore(-1808, 9512);
      return out; })()""")
    print('parc', r)
    r = await J("""(async () => { const G = __game, d = G.drone; let x = 0, z = 0; for (let k = 0; k < 4000; k++) { x = -1000 + Math.random() * 800; z = 2050 + Math.random() * 450; if (G.natureCoreWorld(x, z) && G.world.groundAt(x, z) > 5) break; }
      d.pos.set(x, G.world.groundAt(x, z) + 10, z); d.vel.set(0, 0, 0); document.getElementById('nature-parc').hidden = true; G.nature.shown = -1e9; G.nature.inCore = false;
      await new Promise((r) => setTimeout(r, 1500)); const el = document.getElementById('nature-parc'); return { x, z, inCore: G.nature.inCore, banner: !el.hidden, text: el.textContent }; })()""")
    print('banner', r, 'PASS' if r['banner'] else 'FAIL')
    if os.environ.get('STILL', '1') == '1':
        d = await page.screenshot(type='jpeg', quality=85); open('/home/claude/test/k71-bandeau.jpg', 'wb').write(d)
if PART in ('all', 'perf'):
    await open_('lieu=mont-rose')
    for k in range(40):
        await page.evaluate("(() => { const d = __game.drone; d.pos.x = -520; d.pos.z = 1990; d.pos.y = Math.max(__game.world.groundAt(-520, 1990), 0) + 20; d.vel.set(0, 0, 0); })()"); await page.wait_for_timeout(500)
    print('built', await J("({ cur: %s, near: __game.dist.list.filter((d) => d.state).map((d) => d.id), last: __game.dist.built })" % DIST))
    for where, (px, pz, lx, lz) in {'border': (-520, 1990, -700, 2300), 'goudes': (-720, 2290, -800, 2450)}.items():
        if where == 'goudes': await carry(-520, 2000, 2060, 'global-cal1')
        await page.evaluate("(() => { const G = __game; G.setQuality('high', true); G.setAmbiance('jour'); const d = G.drone; d.pos.set(%f, Math.max(G.world.groundAt(%f, %f), 0) + 15, %f); d.vel.set(0, 0, 0); G.cine.on = true; G.cine.puppet = true; G.cine.pos.set(%f, Math.max(G.world.groundAt(%f, %f), 0) + 12, %f); G.cine.look.set(%f, 0, %f); G.cine.fov = 60; })()" % (px, px, pz, pz, px, px, pz, pz, lx, lz))
        await page.wait_for_timeout(4000)
        for r in range(3):
            print(where, 'busy ms', await page.evaluate("(() => { const G = __game, gl = G.renderer.getContext(), t = []; let T = 1e7; for (let i = 0; i < 120; i++) { const a = performance.now(); T += 16; G.frame(T); gl.finish(); t.push(performance.now() - a); } t.sort((a, b) => a - b); return { mean: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2), p50: +t[60].toFixed(2), p95: +t[114].toFixed(2) }; })()"),
                  await J("({ calls: __game.renderer.info.render.calls, tris: __game.renderer.info.render.triangles, tex: __game.renderer.info.memory.textures, geo: __game.renderer.info.memory.geometries, live: __game.nature.sets.map((s) => s.live.size) })"))
if PART in ('all', 'shots'):
    cams = json.loads(os.environ['CAMS']) if os.environ.get('CAMS') else [
        ['goudes-village', -680, 2170, 60, -608, 2205, 5, 60],      # from the sea west of the Goudes
        ['massif', -640, 2230, 70, -520, 2260, 60, 55],               # from over the village east to the Rocher des Goudes
        ['callelongue', -500, 2350, 50, -452, 2378, 5, 60],          # Callelongue from above
        ['maire', -560, 2380, 50, -780, 2470, 40, 55],               # Maïre and Tiboulen from the sea off Callelongue
        ['garrigue', -540, 2240, 8, -525, 2255, 3, 65],              # low over the slopes above the village
        ['cal0-vers-cal1', -560, 1900, 150, -560, 2300, 30, 60]]
    await open_('lieu=goudes'); print('level', await J(DIST))
    await page.evaluate("""(() => { const G = __game, V = G.drone.pos.constructor, S = G.city.col.S; G.QUALITY.medium.samples = 0; G.setQuality('high', true); G.setAmbiance('""" + SKY + """'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
      T.gy = (x, z) => { try { const y = G.citySurf(x, z); return Number.isFinite(y) ? Math.max(0, y) : 0; } catch { return 0; } };
      T.go = async (x, z) => { const L = G.dist.list; G.drone.pos.x = x; G.drone.pos.z = z; G.drone.vel.set(0, 0, 0); const j = L.findIndex((d) => d.box && x > d.box[0] && x < d.box[2] && z > d.box[1] && z < d.box[3]); if (j >= 0 && j !== G.dist.cur) await Promise.race([G.districtGoto(j), new Promise((r) => setTimeout(r, 150000))]); return G.dist.list[G.dist.cur].id; };
      T.cam = (x, z, h, lx, lz, lh, fov) => { const d = G.drone, L = new V(lx, T.gy(lx, lz) + lh / S, lz), P = new V(x, T.gy(x, z) + h / S, z); G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.set(x, P.y + 40 / S, z); d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; d.group.visible = false; };
      T.shot = async (n = 8) => { for (let k = 0; k < 3; k++) { G.updateFacadeLod(1); for (let w = 0; w < 60 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); }; })()""")
    await page.wait_for_timeout(3000)
    for name, x, z, h, lx, lz, lh, fov in cams:
        dd = await page.evaluate("T.go(%f, %f)" % (x, z)); await page.wait_for_timeout(2500)
        await page.evaluate("T.cam(%f, %f, %f, %f, %f, %f, %f)" % (x, z, h, lx, lz, lh, fov))
        for k in range(30): await page.evaluate("__game.natureFrame(0.016)")
        await page.evaluate("T.shot(12)"); await page.wait_for_timeout(1000)
        d = await page.evaluate("T.shot()"); open('/home/claude/test/k71-%s.jpg' % name, 'wb').write(base64.b64decode(d.split(',')[1]))
        print('shot', name, dd, await J("__game.nature.sets.map((s) => [s.d, s.live.size, [...s.live.values()].reduce((a, g) => a + g.children.reduce((b, m) => b + m.count, 0), 0)])"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
