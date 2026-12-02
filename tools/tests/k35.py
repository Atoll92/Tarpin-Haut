# A level opened on the district asked for (src/20-districts.js, enterCity): a link to the Vallon des Auffes fetches the pack of its own
# district and not the 44 MB of the centre; the centre comes when the craft nears it, and brings the level's start and course with it.
import json, time
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
packs = []; page.on('request', lambda r: packs.append(r.url.split('/levels/')[1]) if r.url.endswith('city.pack') else None)
await page.evaluate("localStorage.clear()"); t0 = time.time()
await page.goto('http://game.test/index.html?lieu=vallon-des-auffes&ciel=jour')
for k in range(110):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col && __game.world.cityId === 'global') && !__game.depart.busy && __game.game.state === 'menu'"): break
print('ready after', round(time.time() - t0), 's · packs fetched', packs)
print('opened on', await J("""(() => { const G = __game, D = G.dist, s = G.world.spawn.pos; return { district: D.list[D.cur].id, cur: D.cur, pending: D.pending, centreLoaded: !!(D.list[0].data || D.list[0].state), spawn: [+s.x.toFixed(1), +s.z.toFixed(1)], label: G.depart.label, play: G.settings.play,
  gates: G.world.gateList ? G.world.gateList.length : null, arche: !!G.city.col.arche, off: [G.city.off.x, G.city.off.z], bounds: [G.world.bounds.min.x, G.world.bounds.max.x, G.world.bounds.min.z, G.world.bounds.max.z].map((v) => +v.toFixed(1)), status: document.getElementById('scan-status').textContent }; })()"""))
await page.evaluate("__game.startGame(); window.requestAnimationFrame = () => 0"); await page.wait_for_timeout(300)
# the craft goes north-east, to 200 m from the western annex of the centre (the MUCEM side): the centre is fetched and built as a neighbour
await page.evaluate("(() => { const G = __game, d = G.drone; d.pos.set(-412.5 - 200 / 4, d.pos.y + 30, 100); d.state = 'fly'; d.landed = false; })()")
for k in range(150):
    await page.evaluate("__game.districtUpdate(0.4)"); await page.wait_for_timeout(1500)
    if await page.evaluate("!!__game.dist.list[0].state"): break
print('centre as a neighbour', await J("""(() => { const G = __game, D = G.dist; return { built: !!D.list[0].state, cur: D.cur, pending: D.pending, courseAir: G.world.courses.air.length, courseGround: G.world.courses.ground.length, home: [+G.depart.home.x.toFixed(1), +G.depart.home.z.toFixed(1)], top: +G.world.bounds.max.y.toFixed(1) }; })()"""), 'packs', packs)
# the level's own course is asked for: back to the first district and its start
await page.evaluate("__game.openMenu('pause'); __game.setPlay('course')")
for k in range(60):
    await page.wait_for_timeout(1000)
    if not await page.evaluate("__game.depart.busy"): break
print('course', await J("""(() => { const G = __game, D = G.dist, s = G.world.spawn.pos; return { cur: D.cur, district: D.list[D.cur].id, gates: G.world.gates.length, spawn: [+s.x.toFixed(1), +s.z.toFixed(1)], facingGate1: (() => { const g = G.world.gates[0].pos, f = [-Math.sin(G.world.spawn.yaw), -Math.cos(G.world.spawn.yaw)], to = [g.x - s.x, g.z - s.z], L = Math.hypot(...to); return +((f[0] * to[0] + f[1] * to[1]) / L).toFixed(2); })() }; })()"""))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
