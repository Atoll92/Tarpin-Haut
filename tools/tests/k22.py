import base64, json, os
await page.set_viewport_size({'width': 1600, 'height': 900})
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1500)
await page.evaluate("""() => { window.requestAnimationFrame = () => 0; const G = __game, THREE = G.THREE; G.QUALITY.medium.samples = 0; G.QUALITY.medium.shadow = 2048; G.settings.weather = true; G.setQuality('medium', true); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  const H = G.city.data.head, S = H.S, V = G.drone.pos.constructor; T.w = (x, y, h) => new V(x / S, (h - H.alt0) / S, -y / S);
  T.cam = (p, l, fov) => { const P = T.w(...p), L = T.w(...l), d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 40 / S; d.state = 'fly'; d.landed = false; d.group.visible = false; };
  T.shot = async (n = 8) => { for (let k = 0; k < 3; k++) { G.updateFacadeLod(1); for (let w = 0; w < 50 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); }; }""")
async def save(name, js):
    d = await page.evaluate(js); open(f'/home/claude/test/k22-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
for k in range(30):
    await page.evaluate("for (let i = 0; i < 3; i++) { T.t += 33; __game.frame(T.t); }"); await page.wait_for_timeout(300)
    if await page.evaluate("!!(__game.lampes.root && __game.lampes.parts[0])"): break
print('lampes', await page.evaluate("JSON.stringify({ parts: __game.lampes.parts.map((p) => p && [p.userData.n, p.userData.glow]), furn: __game.city.furniture, failed: __game.lampes.failed })"))
V = {'canebiere': [[150, -40, 26], [-200, -170, 4], 60], 'panier': [[-905, 120, 52], [-940, 60, 46], 70], 'port': [[-640, -120, 70], [-500, -500, 0], 62], 'haut': [[-300, -900, 320], [-200, 200, 0], 60], 'rep': [[-700, 330, 14], [-800, 480, 6], 62]}
for amb in os.environ.get('AMBS', 'nuit,mistral').split(','):
    await page.evaluate(f"__game.setAmbiance('{amb}')")
    for name in [v for v in os.environ.get('VIEWS', 'canebiere,panier,port,haut').split(',') if v in V]:
        p, l, fov = V[name]; await save(name + '-' + amb, f"(async () => {{ T.cam({json.dumps(p)}, {json.dumps(l)}, {fov}); return T.shot(); }})()")
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
