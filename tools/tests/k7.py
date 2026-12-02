import base64, json, os
await page.goto('http://game.test/index.html?lite=1'); await page.wait_for_timeout(2500)
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.evaluate("__game.startGame()"); await page.wait_for_timeout(800)
await page.evaluate("""(amb) => { window.requestAnimationFrame = () => 0; const G = __game; G.QUALITY.medium.samples = 0; G.QUALITY.medium.shadow = 1024; G.setQuality('medium', true); G.setAmbiance(amb); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  T.put = (x, z, h) => { G.drone.pos.set(x, G.world.groundAt(x, z) + h, z); G.drone.vel.set(0, 0, 0); }; T.w = (x, y, h) => [x / 4, (h - 14.504) / 4, -y / 4];
  T.cam = (p, l, fov) => { G.cine.on = true; G.cine.puppet = true; G.cine.pos.set(...T.w(...p)); G.cine.look.set(...T.w(...l)); G.cine.fov = fov || 60; G.drone.group.visible = false; };
  T.shot = async (n = 5) => { for (let k = 0; k < 4; k++) { G.updateFacadeLod(1); for (let w = 0; w < 50 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.88); };
  T.info = () => ({ cur: G.dist.cur, list: G.dist.list.map((d) => d.id.replace('global', 'g') + ':' + (d.state ? 'ghost' : d.data ? 'data' : d.failed ? 'FAILED' : '-')).join(' '), name: G.city.data.head.name, bounds: [G.world.bounds.min.x, G.world.bounds.max.x, G.world.bounds.min.z, G.world.bounds.max.z].map((v) => +v.toFixed(1)), built: G.dist.built, heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576) });
  T.here = (x, z) => { T.put(x, z, 20); G.districtUpdate(0.016); const o = T.info(); o.street = G.streetAt(G.drone.pos.x - G.city.off.x, G.drone.pos.z - G.city.off.z); o.g = +(G.world.groundAt(x, z) * 4 + 14.5).toFixed(1); return o; }; }""", os.environ.get('AMB', 'jour'))
async def go(x, z, idx):
    await page.evaluate(f"T.put({x}, {z}, 20)")
    for k in range(60):
        r = json.loads(await page.evaluate("(() => { __game.districtUpdate(0.5); return JSON.stringify({ i: T.info(), st: __game.dist.list.map((d) => !!d.state || d.failed) }); })()"))
        if r['st'][idx]: break
        await page.wait_for_timeout(2000)
    return r['i']
async def save(name, p, l, fov=62):
    d = await page.evaluate(f"(async () => {{ const p = {json.dumps(p)}, l = {json.dumps(l)}; if ({json.dumps(name.endswith('A'))}) {{ const G = __game, ag = (q) => G.world.groundAt(q[0] / 4, -q[1] / 4) * 4 + 14.504; p[2] += ag(p); l[2] += ag(l); }} T.cam(p, l, {fov}); return T.shot(); }})()"); open(f'/home/claude/test/k7-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
V = dict(prophete=([-1500, -2900, 60], [-1250, -2700, 5]), roucas=([-900, -3300, 140], [-700, -2700, 40]), endoume=([-600, -1900, 110], [-900, -2400, 40]), wideS1=([-1900, -3500, 420], [-600, -2500, 0]),
         plages=([-800, -3550, 60], [-450, -3900, 0]), david=([-275, -3950, 16], [-201, -4007, 7]), wideS2=([-1700, -4500, 420], [-400, -3700, 0]),
         prado2=([520, -3560, 45], [50, -3880, 5]), corbu=([1330, -3900, 75], [1550, -4040, 30]), borely=([300, -3900, 90], [620, -4220, 5]), wideS3=([200, -4600, 420], [1000, -3700, 0]), seamSud=([700, -3750, 160], [900, -3300, 0]), davidC=([-186, -3995, 10.5], [-201, -4007, 8.5]), davidS=([-212, -3986, 9], [-201, -4007, 8]), plageLow=([-560, -3780, 9], [-430, -3900, 2]), perier=([0, -1750, 30], [-60, -1900, 14]), michelet=([1240, -3450, 16], [1300, -3650, 8]), prado2s=([300, -3566, 14], [141, -3706, 6]), corbuC=([1440, -3960, 40], [1555, -4040, 28]), perierA=([0, -1750, 38], [-80, -1900, 6]), paradisA=([150, -2050, 45], [60, -2200, 6]), micheletA=([1180, -3440, 50], [1300, -3620, 5]), michelet2A=([1420, -3500, 40], [1280, -3640, 5]), prado2A=([330, -3540, 50], [141, -3706, 3]), prophA=([-1330, -2790, 14], [-1250, -2700, 3]))
want = os.environ.get('VIEWS', 'prophete,wideS1,plages,david,wideS2,prado2,corbu,wideS3').split(',')
S = dict(s1=['prophete', 'roucas', 'endoume', 'wideS1', 'perier', 'perierA', 'paradisA', 'prophA'], s2=['plages', 'david', 'wideS2', 'davidC', 'davidS', 'plageLow'], s3=['prado2', 'corbu', 'borely', 'wideS3', 'seamSud', 'michelet', 'prado2s', 'corbuC', 'micheletA', 'michelet2A', 'prado2A'])
print('near s1', await go(-100, 404, 4))
print('in s1', await page.evaluate("JSON.stringify(Object.assign(T.here(-100, 425), { seam: [__game.world.groundAt(-100, 412.2), __game.world.groundAt(-100, 412.8)].map((v) => +v.toFixed(2)) }))"))
for n in S['s1']:
    if n in want: await save(n, *V[n])
print('near s2', await go(-150, 842, 5))
print('in s2', await page.evaluate("JSON.stringify(Object.assign(T.here(-150, 862), { seam: [__game.world.groundAt(-150, 849.7), __game.world.groundAt(-150, 850.3)].map((v) => +v.toFixed(2)) }))"))
for n in S['s2']:
    if n in want: await save(n, *V[n])
print('near s3', await go(5, 950, 6))
print('in s3', await page.evaluate("JSON.stringify(Object.assign(T.here(22, 950), { seam: [__game.world.groundAt(12.2, 950), __game.world.groundAt(12.8, 950)].map((v) => +v.toFixed(2)) }))"))
for n in S['s3']:
    if n in want: await save(n, *V[n])
print('near sud from s3', await go(250, 858, 1))
print('in sud', await page.evaluate("JSON.stringify(Object.assign(T.here(250, 840), { seam: [__game.world.groundAt(250, 849.7), __game.world.groundAt(250, 850.3)].map((v) => +v.toFixed(2)) }))"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
