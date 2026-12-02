import base64, json, os
await page.goto('http://game.test/index.html?lite=1'); await page.wait_for_timeout(2500)
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.evaluate("__game.startGame()"); await page.wait_for_timeout(800)
print('setup', await page.evaluate("""(amb) => { window.requestAnimationFrame = () => 0; const G = __game; G.QUALITY.medium.samples = 0; G.QUALITY.medium.shadow = 1024; G.setQuality('medium', true); G.setAmbiance(amb); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  T.put = (x, z, h) => { G.drone.pos.set(x, G.world.groundAt(x, z) + h, z); G.drone.vel.set(0, 0, 0); };
  T.w = (x, y, h) => [x / 4, (h - 14.504) / 4, -y / 4];                       // metres in the axes of the first district, height above sea level
  T.cam = (p, l, fov) => { G.cine.on = true; G.cine.puppet = true; G.cine.pos.set(...T.w(...p)); G.cine.look.set(...T.w(...l)); G.cine.fov = fov || 60; G.drone.group.visible = false; };
  T.shot = async (n = 5) => { for (let k = 0; k < 4; k++) { G.updateFacadeLod(1); for (let w = 0; w < 50 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.88); };
  T.info = () => ({ cur: G.dist.cur, list: G.dist.list.map((d) => ({ id: d.id, data: !!d.data, state: !!d.state, loading: d.loading, failed: d.failed })), name: G.city.data.head.name, off: G.city.off.toArray(), bounds: [G.world.bounds.min.x, G.world.bounds.max.x, G.world.bounds.min.z, G.world.bounds.max.z].map((v) => +v.toFixed(1)), built: G.dist.built, heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576) });
  T.put(250, 395, 20); return JSON.stringify(T.info()); }""", os.environ.get('AMB', 'jour')))
for k in range(60):
    r = await page.evaluate("(() => { __game.districtUpdate(0.5); return JSON.stringify(T.info()); })()")
    if json.loads(r)['list'][1]['state'] or json.loads(r)['list'][1]['failed']: break
    await page.wait_for_timeout(2000)
print('near', r)
async def save(name, js):
    d = await page.evaluate(js); open(f'/home/claude/test/k5-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
ALL = {'border': [[1000, -1560, 110], [1050, -1900, 10], 62], 'prado': [[820, -2300, 60], [1120, -2760, 10], 62], 'velo': [[1250, -2880, 150], [1491, -3069, 20], 60], 'veloIn': [[1440, -3010, 40], [1500, -3085, 12], 70], 'veloSide': [[1700, -2900, 30], [1491, -3069, 30], 60], 'rondpoint': [[1050, -2700, 70], [1210, -2880, 8], 62], 'hockey': [[1318, -3196, 26], [1332, -3214, 10], 62], 'parvis': [[1230, -3140, 45], [1380, -3180, 12], 62]}
names = os.environ.get('VIEWS', 'border').split(',')
if 'border' in names: await save('border', f"(async () => {{ T.cam(...{json.dumps(ALL['border'])}); return T.shot(); }})()")
print('cross', await page.evaluate("""() => { const G = __game, out = {}; const hit = (x, y, z) => { let b = false; const p = new G.drone.pos.constructor(x, y, z); G.collide(p, 0.1, () => { b = true; }); return b || G.pointBlocked(x, y, z); };
  out.seamGround = [+G.world.groundAt(250, 412).toFixed(2)]; T.put(250, 430, 20); G.districtUpdate(0.016); out.seamGround.push(+G.world.groundAt(250, 413).toFixed(2)); out.after = T.info();
  const P = (x, y, h) => T.w(x, y, h); out.street = G.streetAt(G.drone.pos.x - G.city.off.x, G.drone.pos.z - G.city.off.z);
  out.inStand = hit(...P(1491 + 95 * 0.9131, -3069 + 95 * 0.4077, 30)); out.overPitch = !hit(...P(1491, -3069, 30)); out.roofOpening = !hit(...P(1491, -3069, 80)); out.underRoofStand = hit(...P(1491 + 0.4077 * 100, -3069 - 0.9131 * 100, 40));
  out.velo = { night: G.velo.state.night, players: G.velo.players ? G.velo.players.visible : null }; return JSON.stringify(out); }"""))
for nme in names:
    if nme != 'border': await save(nme, f"(async () => {{ T.cam(...{json.dumps(ALL[nme])}); return T.shot(8); }})()")
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
