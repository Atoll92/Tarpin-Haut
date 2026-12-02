import base64, json, os
LVL = os.environ.get('LVL', 'global')
await page.evaluate(f"__game.setLevel('{LVL}')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate(f"!!(__game.world.city && __game.city.col && __game.world.cityId === '{LVL}')"): break
await page.evaluate("__game.startGame()"); await page.wait_for_timeout(1000)
await page.evaluate("""(amb) => { window.requestAnimationFrame = () => 0; const G = __game; G.QUALITY.medium.samples = 0; G.QUALITY.medium.shadow = 1024; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance(amb); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  const H = G.city.data.head, S = H.S, V = G.drone.pos.constructor; T.w = (x, y, h) => new V(x / S, (h - H.alt0) / S, -y / S);
  T.cam = (p, l, fov) => { G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(T.w(...p)); G.cine.look.copy(T.w(...l)); G.cine.fov = fov || 60; G.drone.pos.copy(T.w(...l)); G.drone.pos.y += 0.5; G.drone.group.visible = false; };
  T.shot = async (n = 5) => { for (let k = 0; k < 5; k++) { G.updateFacadeLod(1); for (let w = 0; w < 60 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.88); }; }""", os.environ.get('AMB', 'doree'))
print('level', await page.evaluate("JSON.stringify({ name: __game.world.name, bounds: [__game.world.bounds.min.x, __game.world.bounds.max.x, __game.world.bounds.min.z, __game.world.bounds.max.z], boxes: __game.city.data.head.boxes })"))
async def save(name, js):
    d = await page.evaluate(js); open(f'/home/claude/test/k1-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
ALL = {'j4air': [[-1560, -300, 90], [-1420, -170, 10], 60], 'mucemSE': [[-1375, -240, 14], [-1430, -167, 10], 70], 'mucemSW': [[-1500, -235, 8], [-1430, -167, 10], 70], 'mucemNW': [[-1500, -90, 12], [-1430, -167, 10], 70],
       'roof': [[-1445, -200, 70], [-1428, -168, 19], 60], 'villa': [[-1322, -205, 9], [-1350, -122, 12], 70], 'bridge2': [[-1285, -345, 26], [-1290, -290, 16], 65], 'fort': [[-1470, -430, 70], [-1340, -300, 15], 60],
       'pharo': [[-1585, -520, 48], [-1650, -449, 36], 60], 'pharoN': [[-1590, -370, 44], [-1650, -449, 36], 60], 'wide': [[-1230, -520, 170], [-1450, -250, 0], 62], 'seam': [[-1120, -260, 70], [-1300, -230, 5], 60]}
names = os.environ.get('VIEWS', '').split(',') if os.environ.get('VIEWS') else list(ALL)
V = json.loads(os.environ['CAMS']) if os.environ.get('CAMS') else {n: ALL[n] for n in names}
for name, (p, l, fov) in V.items():
    await save(name, f"(async () => {{ T.cam({json.dumps(p)}, {json.dumps(l)}, {fov}); return T.shot(); }})()")
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
