import base64, json, os, math
await page.set_viewport_size({'width': 1600, 'height': 900})
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1500)
await page.evaluate("""() => { window.requestAnimationFrame = () => 0; const G = __game; G.QUALITY.medium.samples = 0; G.QUALITY.medium.shadow = 2048; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance('mistral'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  const H = G.city.data.head, S = H.S, V = G.drone.pos.constructor; T.w = (x, y, h) => new V(x / S, (h - H.alt0) / S, -y / S);
  T.cam = (p, l, fov) => { const P = T.w(...p), L = T.w(...l), d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 40 / S; d.state = 'fly'; d.landed = false; d.group.visible = false; };
  T.shot = async (n = 8) => { for (let k = 0; k < 3; k++) { G.updateFacadeLod(1); for (let w = 0; w < 50 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); }; }""")
async def save(name, js):
    d = await page.evaluate(js); open(f'/home/claude/test/k24-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
await page.evaluate("for (let i = 0; i < 12; i++) { T.t += 33; __game.frame(T.t); }")
print('trafic', await page.evaluate("JSON.stringify({ roads: __game.trafic.roads.length, on: __game.trafic.cars.filter((c) => c.on).length, parked: __game.city.furniture })"))
for n in range(3):
    q = json.loads(await page.evaluate("""JSON.stringify((() => { const G = __game, T2 = G.trafic, R = T2.roads, o = G.city.off, m = new G.THREE.Matrix4(), list = []; T2.cars.forEach((c, i) => { if (!c.on || R[c.r].w < 9 || c.yaw === null) return; T2.body.getMatrixAt(i, m); const e = m.elements; if (!e[0] && !e[5]) return; list.push({ x: e[12] * 4, z: e[14] * 4, h: e[13] * 4 + G.city.data.head.alt0, yaw: c.yaw, v: c.v }); }); list.sort((a, b) => Math.hypot(a.x + 150, a.z - 150) - Math.hypot(b.x + 150, b.z - 150)); return list[%d] || null; })())""" % (n * 3)))
    if not q: continue
    fx, fz = math.cos(q['yaw']), -math.sin(q['yaw'])
    await save(f'car{n}', f"(async () => {{ T.cam({json.dumps([q['x'] - fx * 13 - fz * 1.5, -(q['z'] - fz * 13 + fx * 1.5), q['h'] + 4.5])}, {json.dumps([q['x'] + fx * 6, -(q['z'] + fz * 6), q['h'] + 1])}, 60); return T.shot(1); }})()")
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
