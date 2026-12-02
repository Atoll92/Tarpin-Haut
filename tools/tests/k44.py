# Pictures of a district of Marseille global from points of one's own, written to look at the façade photographs of Arenc (1 December 2026).
# The level is opened by LIEU (a place link: arenc, pointe-rouge, …) or by Q (the whole query: niveau=global&d=x,z). CAMS is a JSON list of
# [name, x, z, y, look x, look z, look y, fov] in metres of the district's own frame (x east, z south, y above the level's reference height:
# the ground of Arenc is between -12 and -2). SKY=jour|nuit (or a view named …@nuit: night from there on), two views a run; the pictures go to /home/claude/test/k44-<name><TAG>.jpg.
import json, os, base64
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
SKY = os.environ.get('SKY', 'jour'); TAG = os.environ.get('TAG', ''); cams = json.loads(os.environ['CAMS'])
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + (os.environ['Q'] if os.environ.get('Q') else 'lieu=' + os.environ.get('LIEU', 'arenc'))); await page.wait_for_timeout(4000)
for n in range(200):
    await page.wait_for_timeout(2500)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks ) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
print('level', await J("({ id: __game.world.cityId, district: __game.dist.list ? __game.dist.list[__game.dist.cur].name : '', photo: __game.city.data.head.photo ? __game.city.data.head.photo.n : 0, pages: __game.city.data.photoTex.filter(Boolean).length, waited: %d })" % n))
await page.evaluate("""(() => { const G = __game, V = G.drone.pos.constructor, C = G.city, S = C.col.S; G.setPlay('libre'); G.startGame(); G.QUALITY.medium.samples = 0; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance('%s'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  window.W = (x, z, y) => new V(x / S + C.off.x, y / S + C.off.y, z / S + C.off.z);
  T.cam = (P, L, fov) => { const d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 60; d.state = 'fly'; d.landed = false; d.group.visible = false; };
  T.shot = async (n = 6) => { for (let k = 0; k < 3; k++) { G.updateFacadeLod(1); for (let w = 0; w < 60 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); }; })()""" % SKY)
for name, x, z, y, lx, lz, ly, fov in cams:
    if name.endswith('@nuit'): await page.evaluate("__game.setAmbiance('nuit')"); name = name[:-5] + '-nuit'          # a name ending in @nuit: night from that view on
    await page.evaluate("T.cam(W(%f, %f, %f), W(%f, %f, %f), %f)" % (x, z, y, lx, lz, ly, fov)); d = await page.evaluate("T.shot()"); d = await page.evaluate("T.shot()")
    open('/home/claude/test/k44-%s%s.jpg' % (name, TAG), 'wb').write(base64.b64decode(d.split(',')[1])); print('shot', name, await J("({ hi: __game.city.data.photoHi ? __game.city.data.photoHi.size : 0 })"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
