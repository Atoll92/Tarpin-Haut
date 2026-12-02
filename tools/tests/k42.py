# Monuments reworked after the photographs of Matthieu Colin: pictures of the MUCEM (src/19-mucem.js: the fishnet by day and by night,
# the glazed side by night) and of the Major (TYPE=major, views major, dome, towers, majorfar), taken in Marseille global opened on the J4
# by the link ?lieu=mucem (several minutes to load). VIEWS='["net","glass"]', SKY=jour|nuit, two or three views per run; the pictures
# go to /home/claude/test/k42-<view>-<sky><TAG>.jpg.
import json, os, base64
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
SKY = os.environ.get('SKY', 'jour'); TAG = os.environ.get('TAG', ''); views = json.loads(os.environ.get('VIEWS', '["net","glass"]'))
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + (os.environ['Q'] if os.environ.get('Q') else 'lieu=' + os.environ.get('LIEU', 'mucem'))); await page.wait_for_timeout(4000)
for n in range(200):
    await page.wait_for_timeout(2500)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks ) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
print('level', await J("({ id: __game.world.cityId, district: __game.dist.list ? __game.dist.list[__game.dist.cur].name : '', waited: %d })" % n))
await page.evaluate("""(() => { const G = __game, V = G.drone.pos.constructor, C = G.city, S = C.col.S, M = C.data.head.landmarks.models.find((m) => m.type === 'mucem') || { side: 60, top: 20, base: 0, ax: [1, 0], x: 0, z: 0 }; G.setPlay('libre'); G.startGame(); G.QUALITY.medium.samples = 0; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance('%s'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  window.B = { M, s: M.side / 2, H: M.top - M.base, P: (lx, lz, y) => { const c = M.ax[0], s = M.ax[1]; return new V((M.x + lx * c - lz * s) / S + C.off.x, (M.base + y) / S + C.off.y, (M.z + lx * s + lz * c) / S + C.off.z); } };
  T.cam = (P, L, fov) => { const d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 60; d.state = 'fly'; d.landed = false; d.group.visible = false; };
  T.shot = async (n = 6) => { for (let k = 0; k < 2; k++) { G.updateFacadeLod(1); for (let w = 0; w < 40 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); }; })()""" % SKY)
print('mucem', await J("({ side: B.M.side, height: B.H, ax: B.M.ax, hole: B.M.hole || null })"))
cams = { 'net': "T.cam(B.P(B.s + 62, B.s + 40, 16), B.P(B.s, B.s * 0.2, B.H * 0.5), 55)",                 # the two net sides from the corner, a little above the quay
         'close': "T.cam(B.P(B.s + 9, 4, 6), B.P(B.s, -6, B.H * 0.55), 60)",                           # a few metres from the net
         'roof': "T.cam(B.P(B.s + 34, B.s + 30, B.H + 26), B.P(0, 0, B.H), 55)",                       # the roof and its terrace from above
         'glass': "T.cam(B.P(B.s * 0.55, -B.s - 27, 3.5), B.P(B.s * 0.3, -B.s, B.H * 0.55), 78)",      # the glazed side of the entrance from the esplanade, the net side at its left end, the name high on the glass
         'sign': "T.cam(B.P(B.s * 0.8, -B.s - 14, 6), B.P(B.s * 0.72, -B.s, B.H * 0.8), 60)",
         'far': "T.cam(B.P(B.s + 260, B.s + 150, 40), B.P(0, 0, B.H * 0.5), 40)",
         # the Major (TYPE=major): its model has the front at +X; the great dome stands over the crossing, a little behind the middle
         'major': "T.cam(B.O(B.M.len * 0.5 + 70, 95, 42), B.O(0, 0, 30), 55)", 'dome': "T.cam(B.O(-B.M.len * 0.05 + 30, 46, 62), B.O(-B.M.len * 0.05 - 4, 0, 50), 50)", 'majorfar': "T.cam(B.O(120, -260, 30), B.O(0, 0, 35), 40)", 'towers': "T.cam(B.O(B.M.len * 0.5 + 45, -30, 30), B.O(B.M.len * 0.5 - 6, 0, 36), 60)",
         # the CMA CGM tower beyond the level (level metres: x east, z south), from the north end of the playable part and from nearer
         # the FRAC tower (centre district, level metres) and the roof of the Cité radieuse (LIEU=cite-radieuse: metres of its own district)
         'frac': "T.cam(B.W(-968, -905, 12), B.W(-924, -846, 17), 62)", 'fracup': "T.cam(B.W(-935, -900, 44), B.W(-924, -846, 22), 55)", 'fraccorps': "T.cam(B.W(-850, -850, 40), B.W(-908, -805, 8), 60)", 'toit': "T.cam(B.W(672, 232, 78), B.W(645, 165, 50), 70)", 'toitpres': "T.cam(B.W(648, 175, 55), B.W(644, 150, 52), 75)",
         # the district of Arenc (LIEU=arenc: metres of its own frame): the real tower dressed in its glass, from the quays and from above
         'arenc': "T.cam(B.W(-560, 610, 28), B.W(-400, 422, 70), 62)", 'arenchaut': "T.cam(B.W(-250, 700, 230), B.W(-400, 380, 40), 60)",
         # the Pointe Rouge (LIEU=pointe-rouge) and the gap district east of the Catalans (LIEU given as niveau=global&d=...), metres of their own frames
         'pr': "T.cam(B.W(-260, 330, 150), B.W(0, 40, 0), 62)", 'gap': "T.cam(B.W(-120, 260, 120), B.W(0, 0, 20), 62)",
         # the Vélodrome (LIEU=velodrome, metres of the frame of global-sud): from the hills at night, from the pitch looking up at the roof
         'velo': "T.cam(B.W(161, 312, 110), B.W(491, 542, 25), 45)", 'velotoit': "T.cam(B.W(471, 542, 3), B.W(561, 567, 44), 75)",
         'cma': "T.cam(B.W(-1050, -1560, 40), B.W(-1100, -1878, 75), 50)", 'cmafar': "T.cam(B.W(-1330, 100, 60), B.W(-1100, -1878, 70), 22)" }
await page.evaluate("(() => { const G = __game, V = G.drone.pos.constructor, C = G.city, S = C.col.S, M = C.data.head.landmarks.models.find((m) => m.type === '%s') || B.M; B.M = M; B.W = (x, z, y) => new V(x / S + C.off.x, y / S + C.off.y, z / S + C.off.z); B.O = (lx, lz, y) => { const c = M.ax[0], s = M.ax[1]; return new V((M.x + lx * c - lz * s) / S + C.off.x, (M.base + y) / S + C.off.y, (M.z + lx * s + lz * c) / S + C.off.z); }; })()" % os.environ.get('TYPE', 'mucem'))
print('model', await J("({ type: B.M.type, len: B.M.len, wid: B.M.wid, top: B.M.top, base: B.M.base })"))
for v in views:
    if v.endswith('@nuit'): await page.evaluate("__game.setAmbiance('nuit')"); v = v[:-5]; SKY = 'nuit'
    await page.evaluate(cams[v]); d = await page.evaluate("T.shot()"); open('/home/claude/test/k42-%s-%s%s.jpg' % (v, SKY, TAG), 'wb').write(base64.b64decode(d.split(',')[1])); print('shot', v)
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
