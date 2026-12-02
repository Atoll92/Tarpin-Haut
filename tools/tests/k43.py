# The eleven districts of Marseille global are all in the list, and the link to the Vélodrome opens the level on « Prado · Vélodrome »
# (src/20-districts.js). Written after that district had dropped out of the list for a few hours: a comment set in the middle of the
# line had swallowed its entry, and no test counted the districts.
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
packs = []; page.on('request', lambda r: packs.append(r.url.split('/levels/')[1]) if r.url.endswith('city.pack') else None)
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?lieu=velodrome'); await page.wait_for_timeout(3000)
print('list', await J("__game.DISTRICTS.global.map((d) => d.id + ' · ' + d.name)"))
for n in range(200):
    await page.wait_for_timeout(2500)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.dist.list) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
print('opened', await J("""(() => { const G = __game, D = G.dist, d = D.list[D.cur], s = G.world.spawn.pos, R = G.departRects(); return { waited: %d, count: D.list.length, district: d.id, name: d.name, start: [+s.x.toFixed(1), +s.z.toFixed(1)], startInItsRectangle: s.x > d.box[0] && s.x < d.box[2] && s.z > d.box[1] && s.z < d.box[3],
  ground: +G.world.groundAt(s.x, s.z).toFixed(2), playableRectangles: R.length, veloInPlayArea: R.some((r) => 337.5 > r[0] && 337.5 < r[2] && 747.1 > r[1] && 747.1 < r[3]), startLabel: document.getElementById('start-label').textContent }; })()""" % n))
print('packs fetched first', packs[:3])
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
