# Stills of Marseille global from points given in the level's own axes (game units, as LIEUX in 25-lien.js), written for the audit of the level
# and to look at the monuments of 2 December 2026 (evening). LIEU (default vieux-port) or Q opens the level; CAMS is a JSON list of
# [name, x, z, h, lx, lz, lh, fov]: the camera at (x, z), h metres above the ground under the point looked at (lx, lz), which is lh metres above
# its own ground. SKY=jour|nuit; a name ending in @nuit turns to night from there on. FPS=1 also measures the frame time at each view
# (real frames through requestAnimationFrame, 150 of them). Pictures: /home/claude/test/k51-<name><TAG>.jpg.
import json, os, base64
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
SKY = os.environ.get('SKY', 'jour'); TAG = os.environ.get('TAG', ''); cams = json.loads(os.environ['CAMS'])
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + (os.environ['Q'] if os.environ.get('Q') else 'lieu=' + os.environ.get('LIEU', 'vieux-port'))); await page.wait_for_timeout(4000)
for n in range(200):
    await page.wait_for_timeout(2500)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks ) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
print('level', await J("({ id: __game.world.cityId, district: __game.dist.list ? __game.dist.list[__game.dist.cur].name : '', waited: %d })" % n))
await page.evaluate("""(() => { const G = __game, V = G.drone.pos.constructor, S = G.city.col.S; G.setPlay('libre'); G.startGame(); G.QUALITY.medium.samples = 0; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance('%s'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  T.gy = (x, z) => { try { const y = G.citySurf(x, z); return Number.isFinite(y) ? y : 0; } catch { return 0; } };
  T.cam = (x, z, h, lx, lz, lh, fov) => { const d = G.drone, gy = T.gy(lx, lz), L = new V(lx, gy + lh / S, lz), P = new V(x, gy + h / S, z); G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 60; d.state = 'fly'; d.landed = false; d.group.visible = false; };
  T.shot = async (n = 6) => { for (let k = 0; k < 3; k++) { G.updateFacadeLod(1); for (let w = 0; w < 60 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); };
  T.fps = () => new Promise((res) => { const t = []; let last = 0; const f = (now) => { if (last) t.push(now - last); last = now; if (t.length < 150) { T.t += 16; G.frame(T.t); requestAnimationFrame(f); } else { t.sort((a, b) => a - b); res({ mean: +(t.reduce((s, v) => s + v, 0) / t.length).toFixed(2), med: +t[t.length >> 1].toFixed(2), p90: +t[Math.floor(t.length * 0.9)].toFixed(2) }); } }; requestAnimationFrame(f); }); })()""" % SKY)
if os.environ.get("JS"): print("JS", await page.evaluate("(async () => JSON.stringify(await (" + os.environ["JS"] + ")))()"))
for name, x, z, h, lx, lz, lh, fov in cams:
    if name.endswith('@nuit'): await page.evaluate("__game.setAmbiance('nuit')"); name = name[:-5] + '-nuit'
    await page.evaluate("T.cam(%f, %f, %f, %f, %f, %f, %f)" % (x, z, h, lx, lz, lh, fov)); d = await page.evaluate("T.shot(%d)" % int(os.environ.get("FRAMES", "6"))); d = await page.evaluate("T.shot()")
    open('/home/claude/test/k51-%s%s.jpg' % (name, TAG), 'wb').write(base64.b64decode(d.split(',')[1]))
    print('shot', name, await J("({ dist: __game.dist.list ? __game.dist.list[__game.dist.cur].id : '', calls: __game.renderer.info.render.calls, tris: __game.renderer.info.render.triangles })"))
    if os.environ.get('FPS'): print('  frame ms', name, await page.evaluate("T.fps()"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
