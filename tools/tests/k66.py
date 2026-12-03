# Step 0 of the calanques (3 December 2026): the district global-cal0 « Montredon · Mont Rose » south of the Pointe Rouge, the far
# islands (Tiboulen de Maïre, Maïre, Jarre and Jarron, Plane, Riou, Congloué) and the real coast (SEA_COAST).
#  1. from the Pointe Rouge, the craft flown south across z = 1650 (6600 m): cal0 is fetched, built (its build time is printed) and becomes
#     the active city; then flown on by its own physics across the border: no wall stops it.
#  2. the place links ?lieu=montredon and ?lieu=mont-rose open in cal0.
#  3. stills (CAMS as k60.py: [name, x, z, h, lx, lz, lh, fov] in game units; the district holding the point looked at is made active first)
#     and, with FPS=1, the frame time at each (150 real frames). Pictures: /home/claude/test/k66-<name>.jpg.
# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k66.py   (PART=fly or PART=shots for one half)
import json, os, base64
async def J(js): return json.loads(await page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"))
PART = os.environ.get('PART', 'all'); SKY = os.environ.get('SKY', 'mistral')
async def ready():
    for n in range(150):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(__game.world.city && __game.city.col) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return n
async def open_(q):
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + q); n = await ready()
    await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1500); return n
DIST = "__game.dist.list[__game.dist.cur].id"
if PART in ('all', 'fly'):
    await open_('lieu=pointe-rouge'); print('start', await J(DIST))
    for k in range(60):                                                 # carried south, 12 m up, as k50 does, until cal0 is the city
        await page.evaluate("(() => { const d = __game.drone; d.pos.x = -330; d.pos.z = 1560 + %d * 2.5; d.pos.y = __game.world.groundAt(d.pos.x, d.pos.z) + 12; d.vel.set(0, 0, 0); })()" % k)
        await page.wait_for_timeout(500)
        if await J(DIST) == 'global-cal0': break
    print('carried', await J("({ d: %s, z: +__game.drone.pos.z.toFixed(1), built: __game.dist.built })" % DIST))
    # back north of the border, then let the craft cross it by itself at 15 m/s (4 m above the ground, heading south)
    r = await J("""(async () => { const G = __game, d = G.drone; d.pos.set(-235, 0, 1640); d.pos.y = G.world.groundAt(-235, 1640) + 20 / 4; d.vel.set(0, 0, 15 / 4); d.state = 'fly'; d.landed = false;
      const out = []; for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 100)); d.vel.x = 0; d.vel.z = 15 / 4; d.vel.y = 0; out.push(+d.pos.z.toFixed(2)); } return { z: out.filter((v, i) => i % 8 === 0), last: out[out.length - 1], d: G.dist.list[G.dist.cur].id, crashed: d.state }; })()""")
    print('crossing', r, 'PASS' if r['last'] > 1651 else 'FAIL: stopped at the border')
    print('walls between', await J("__game.world.colliders.filter((c) => c.min && c.max && c.min.z < 1651 && c.max.z > 1649 && c.min.x < -200 && c.max.x > -300).length"))
    print('ground across', await J("[1640, 1648, 1652, 1660].map((z) => +__game.world.groundAt(-235, z).toFixed(2))"))
    for l in ['montredon', 'mont-rose']:
        await open_('lieu=' + l); print(l, await J("({ d: %s, x: +__game.drone.pos.x.toFixed(1), z: +__game.drone.pos.z.toFixed(1), y: +__game.drone.pos.y.toFixed(1) })" % DIST))
if PART in ('all', 'shots'):
    cams = json.loads(os.environ['CAMS']) if os.environ.get('CAMS') else [
        ['iles-goudes', -600, 2020, 40, -830, 2430, 30, 50],            # from the sea off Samena, south-west to Maïre and Tiboulen
        ['iles-riou', -420, 2300, 40, 60, 3150, 30, 50],                # from the sea off Callelongue, south-east: Jarre and Jarron, Plane, Riou
        ['corniche-sud', -560, 420, 70, -300, 3000, 40, 55],            # from the Corniche looking south: the coast to the Goudes and the islands
        ['couture', -330, 1590, 160, -330, 1720, 0, 70],                # the seam between the Pointe Rouge and cal0, from above
        ['mont-rose', -650, 1780, 50, -480, 1880, 10, 60],              # Mont Rose and the Madrague from the sea
        ['cote-haut', -250, 1550, 300, -500, 2500, 0, 60]]              # high over the Pointe Rouge: the coast, the islands, the sea mask
    await open_('lieu=mont-rose'); print('level', await J(DIST))
    await page.evaluate("""(() => { const G = __game, V = G.drone.pos.constructor, S = G.city.col.S; G.QUALITY.medium.samples = 0; G.setQuality('medium', true); G.setAmbiance('""" + SKY + """'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
      T.gy = (x, z) => { try { const y = G.citySurf(x, z); return Number.isFinite(y) ? Math.max(0, y) : 0; } catch { return 0; } };
      T.go = async (x, z) => { const L = G.dist.list; G.drone.pos.x = x; G.drone.pos.z = z; G.drone.vel.set(0, 0, 0); const j = L.findIndex((d) => d.box && x > d.box[0] && x < d.box[2] && z > d.box[1] && z < d.box[3]); if (j >= 0 && j !== G.dist.cur) await Promise.race([G.districtGoto(j), new Promise((r) => setTimeout(r, 150000))]); return G.dist.list[G.dist.cur].id; };
      T.cam = (x, z, h, lx, lz, lh, fov) => { const d = G.drone, gy = T.gy(lx, lz), L = new V(lx, gy + lh / S, lz), P = new V(x, T.gy(x, z) + h / S, z); G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.set(x, P.y + 40 / S, z); d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; d.group.visible = false; };
      T.shot = async (n = 8) => { for (let k = 0; k < 3; k++) { G.updateFacadeLod(1); for (let w = 0; w < 60 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); };
      T.fps = () => new Promise((res) => { const t = []; let last = 0; const f = (now) => { if (last) t.push(now - last); last = now; if (t.length < 150) { T.t += 16; G.frame(T.t); requestAnimationFrame(f); } else { t.sort((a, b) => a - b); res({ mean: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2), p50: +t[75].toFixed(2), p95: +t[142].toFixed(2) }); } }; requestAnimationFrame(f); }); })()""")
    await page.wait_for_timeout(4000)
    for name, x, z, h, lx, lz, lh, fov in cams:
        dd = await page.evaluate("T.go(%f, %f)" % (x, z)); await page.wait_for_timeout(2500)
        await page.evaluate("T.cam(%f, %f, %f, %f, %f, %f, %f)" % (x, z, h, lx, lz, lh, fov)); await page.evaluate("T.shot(12)"); await page.wait_for_timeout(1500)
        d = await page.evaluate("T.shot()"); open('/home/claude/test/k66-%s.jpg' % name, 'wb').write(base64.b64decode(d.split(',')[1]))
        print('shot', name, dd, await J("({ calls: __game.renderer.info.render.calls, tris: __game.renderer.info.render.triangles, iles: (() => { let n = 0, v = 0; __game.scene.traverse((o) => { if (o.name === 'iles') { n++; if (o.parent && o.parent.visible) v++; } }); return [n, v]; })() })"))
        if os.environ.get('FPS'): print('  frame ms', name, await page.evaluate("T.fps()"))
if PART == 'perf':                                                     # frame time at the Pointe Rouge looking south, near the border (cal0 built as a neighbour when it exists)
    await open_('lieu=pointe-rouge')
    for k in range(30):
        await page.evaluate("(() => { const d = __game.drone; d.pos.x = -330; d.pos.z = 1600; d.pos.y = __game.world.groundAt(-330, 1600) + 15; d.vel.set(0, 0, 0); })()"); await page.wait_for_timeout(500)
    print('built', await J("({ cur: %s, near: __game.dist.list.filter((d) => d.state).map((d) => d.id), last: __game.dist.built })" % DIST))
    await page.evaluate("(() => { const G = __game; G.setQuality('high', true); G.setAmbiance('jour'); G.cine.on = true; G.cine.puppet = true; G.cine.pos.set(-300, G.world.groundAt(-300, 1560) + 15, 1560); G.cine.look.set(-380, 0, 1800); G.cine.fov = 60; })()")
    for r in range(2):
        print('frame ms', await page.evaluate("new Promise((res) => { const t = []; let last = 0; const f = (now) => { if (last) t.push(now - last); last = now; if (t.length < 240) requestAnimationFrame(f); else { t.sort((a, b) => a - b); res({ mean: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2), p50: +t[120].toFixed(2), p95: +t[228].toFixed(2) }); } }; requestAnimationFrame(f); })"),
              await J("({ calls: __game.renderer.info.render.calls, tris: __game.renderer.info.render.triangles, tex: __game.renderer.info.memory.textures, geo: __game.renderer.info.memory.geometries })"))
    for r in range(3):                                                  # the frame drawn and waited for (gl.finish): what the vsync-capped rate hides
        print('busy ms', await page.evaluate("(() => { const G = __game, gl = G.renderer.getContext(), t = []; let T = 1e7; for (let i = 0; i < 120; i++) { const a = performance.now(); T += 16; G.frame(T); gl.finish(); t.push(performance.now() - a); } t.sort((a, b) => a - b); return { mean: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2), p50: +t[60].toFixed(2), p95: +t[114].toFixed(2) }; })()"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
