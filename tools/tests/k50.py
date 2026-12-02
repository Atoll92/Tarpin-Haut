# Flying from the Cité radieuse (global-s3) south into Borély · Sainte-Anne (global-s6): the district is fetched and becomes the active
# city on the way, and its ground and buildings collide. Then the two place links of the new district open there.
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
async def ready():
    for n in range(120):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(__game.world.city && __game.city.col) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?lieu=cite-radieuse'); await ready()
await page.evaluate("__game.setPlay('libre'); __game.startGame()")
print('start', await J("__game.dist.list[__game.dist.cur].name"))
for k in range(40):
    await page.evaluate("(() => { const d = __game.drone; d.pos.x = 240; d.pos.z = 1040 + %d * 2.5; d.pos.y = __game.world.groundAt(d.pos.x, d.pos.z) + 12; d.vel.set(0, 0, 0); })()" % k)
    await page.wait_for_timeout(700)
print('after', await J("({ d: __game.dist.list[__game.dist.cur].name, z: __game.drone.pos.z, solid: __game.pointBlocked ? true : null })"))
print('ground/roof at Archipel', await J("(() => { const G = __game; return { ground: +G.world.groundAt(236.5, 1125.7).toFixed(2), surf: +G.citySurf(236.5, 1125.7).toFixed(2) }; })()"))
for l in ['chateau-borely', 'archipel']:
    await page.goto('http://game.test/index.html?lieu=' + l); await ready()
    print(l, await J("({ d: __game.dist.list[__game.dist.cur].name, x: +__game.drone.pos.x.toFixed(1), z: +__game.drone.pos.z.toFixed(1) })"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
