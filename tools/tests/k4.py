import base64, json, os
await page.goto('http://game.test/index.html?lite=1'); await page.wait_for_timeout(2500)
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.evaluate("__game.startGame()"); await page.wait_for_timeout(800)
NB = os.environ.get('NB', "{ id: 'bb', off: [0, 825], box: [-300, 412.5, 300, 1237.5], name: 'TEST' }")
print('nb', await page.evaluate("(async () => { const D = await __game.loadCityData('marseille', false), g = D.head.half / D.head.S; window.NBO = { id: 'marseille', off: [0, 412.5 + g], box: [-g, 412.5, g, 412.5 + 2 * g], name: 'TEST' }; return JSON.stringify({ half: D.head.half, S: D.head.S, box: D.head.box || null, alt0: D.head.alt0, g }); })()"))
print('setup', await page.evaluate("""(nb) => { window.requestAnimationFrame = () => 0; const G = __game; G.QUALITY.medium.samples = 0; G.QUALITY.medium.shadow = 1024; G.setQuality('medium', true); G.setAmbiance('jour'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  const nbo = window.NBO; if (!G.dist.list) { G.dist.list = [{ id: 'global', off: [0, 0], name: 'Centre', data: G.city.data, state: null }]; G.dist.cur = 0; } G.dist.list[1] = { ...nbo, data: null, state: null, loading: false, failed: false, told: false };
  const V = G.drone.pos.constructor; T.put = (x, z, h) => { G.drone.pos.set(x, G.world.groundAt(x, z) + h, z); G.drone.vel.set(0, 0, 0); };
  T.cam = (p, l, fov) => { G.cine.on = true; G.cine.puppet = true; G.cine.pos.set(...p); G.cine.look.set(...l); G.cine.fov = fov || 60; G.drone.group.visible = false; };
  T.shot = async (n = 4) => { for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.88); };
  T.info = () => ({ cur: G.dist.cur, list: G.dist.list.map((d) => ({ id: d.id, data: !!d.data, state: !!d.state, loading: d.loading, failed: d.failed })), name: G.city.data.head.name, off: G.city.off.toArray(), bounds: [G.world.bounds.min.x, G.world.bounds.max.x, G.world.bounds.min.z, G.world.bounds.max.z].map((v) => +v.toFixed(1)), colliders: G.world.colliders.length, built: G.dist.built, heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576) });
  T.put(0, 395, 20); return JSON.stringify(T.info()); }""", NB))
for k in range(60):
    r = await page.evaluate("(() => { __game.districtUpdate(0.5); return JSON.stringify(T.info()); })()")
    if json.loads(r)['list'][1]['state'] or json.loads(r)['list'][1]['failed']: break
    await page.wait_for_timeout(2000)
print('near', r)
print('mem', await page.evaluate("(() => { const G = __game, I = G.renderer.info; return JSON.stringify({ geo: I.memory.geometries, tex: I.memory.textures, heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576), kids: G.scene.children.length }); })()"))
print('frame1', await page.evaluate("(() => { const G = __game; T.t += 33; G.frame(T.t); const I = G.renderer.info; return JSON.stringify({ tris: I.render.triangles, calls: I.render.calls, geo: I.memory.geometries, tex: I.memory.textures }); })()"))
async def save(name, js):
    d = await page.evaluate(js); open(f'/home/claude/test/k4-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
await save('a', "(async () => { T.cam([0, 28, 380], [0, 6, 470], 62); return T.shot(); })()")
print('cross', await page.evaluate("""() => { const G = __game, out = {}; const hit = (x, y, z) => { let b = false; const p = new G.drone.pos.constructor(x, y, z); G.collide(p, 0.1, () => { b = true; }); return b || G.pointBlocked(x, y, z); };
  out.before = { ground: +G.world.groundAt(0, 430).toFixed(2), freeAcross: !hit(0, 30, 430), wallEastOfNeighbour: hit(350, 30, 500) };
  T.put(0, 430, 20); G.districtUpdate(0.016); out.after = T.info(); out.groundAfter = +G.world.groundAt(0, 430).toFixed(2); 
  out.freeBack = !hit(0, 30, 395); out.groundFar = +G.world.groundAt(0, 500).toFixed(2); out.street = G.streetAt(G.drone.pos.x - G.city.off.x, G.drone.pos.z - G.city.off.z);
  let nb = 0, n = 0; const C = G.city.col; for (let k = 0; k < 3000 && n < 100; k++) { const r = (Math.random() * C.n) | 0, c = (Math.random() * C.n) | 0; if (!C.ids[r * C.n + c]) continue; const x = -C.hg + (c + 0.5) * C.cg + G.city.off.x, z = -C.hg + (r + 0.5) * C.cg + G.city.off.z; n++; if (G.pointBlocked(x, C.gnd[r * C.n + c] + 0.5, z)) nb++; } out.insideBuildingsBlocked = nb + '/' + n;
  return JSON.stringify(out); }"""))
await save('b', "(async () => { T.cam([0, 28, 445], [0, 6, 350], 62); return T.shot(); })()")
print('back', await page.evaluate("(() => { T.put(0, 395, 20); __game.districtUpdate(0.016); return JSON.stringify(T.info()); })()"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
