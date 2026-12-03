# The villages of the calanques (4 December 2026, 40-colin.js colinVillage / colinSemaphore): open ?lieu=goudes (cal1 the city, cal0 a neighbour)
# and ?lieu=montredon (cal0 the city), read what colinVillage did in each district (wall triangles recoloured, triangles whose building was not
# found, buildings given the Callelongue mix, ms of work), and check the sémaphore's mast is there and solid (a sphere of 0.2 units set 6 m up the mast, above the roof, is pushed out; the mast is one merged mesh).
# Pass: at least 95 % of the library's wall triangles matched to a building in both districts; the mast found and blocking.
# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k72.py
import json
async def J(js):
    v = await page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"); return json.loads(v) if v else None
async def ready():
    for n in range(150):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return n
async def open_(q):
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + q); await ready()
    await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1500)
ok = True
for q, kind in (('lieu=goudes', 'goudes'), ('lieu=montredon', 'montredon')):
    await open_(q)
    for k in range(40):
        v = await J("__game.city.villages || {}")
        if kind in v: break
        await page.wait_for_timeout(1000)
    r = v.get(kind); print(q, kind, r)
    if not r or r['tris'] < 1000 or r['miss'] > 0.05 * (r['tris'] + r['miss']): ok = False
    if kind == 'goudes':
        if r and r['callelongue'] < 20: ok = False
        m = await J("""(() => { const G = __game, S = G.city.col.S, x = -392.7, z = 2432.6; let top = -1e9, at = null, nm = 0;
          G.scene.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0x8e9296 && o.material.metalness === 0.6) { const p = new G.THREE.Vector3(); o.getWorldPosition(p); if (Math.hypot(p.x - x, p.z - z) < 6) { nm++; if (p.y > top) { top = p.y; at = p; } } } });
          const p = new G.THREE.Vector3(at.x, top + 1.5, at.z), q = p.clone(); let hits = 0; G.collide(p, 0.2, () => { hits++; });
          return { top: +top.toFixed(2), meshes: nm, hits, pushed: +p.distanceTo(q).toFixed(3) }; })()""")
        print('mast', m)
        if m['top'] < -1e8 or not (m['hits'] or m['pushed'] > 0): ok = False
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
print('PASS' if ok else 'FAIL')
