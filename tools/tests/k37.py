# Real cars (src/37-voitures.js) in the level « marseille »: the two files come, parked cars near the camera are models in the ten paints,
# far ones stay boxes; then pictures at kerb height. MODE=trafic: the cars of the traffic in Marseille global instead.
import base64, json, os
MODE = os.environ.get('MODE', 'parked')
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
lvl = 'global' if MODE == 'trafic' else 'marseille'
await page.evaluate("localStorage.clear(); __game.setLevel('%s')" % lvl)
for n in range(110):
    await page.wait_for_timeout(2500)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === '%s') && !__game.depart.busy" % lvl): break
print('files', await J("({ models: __game.voit.models && __game.voit.models.map((m) => m.name + ' · ' + m.geo.index.count / 3 + ' tris · ' + m.size.join('×')), atlas: __game.voit.tex && [__game.voit.tex.image.width, __game.voit.tex.image.height], paints: __game.voit.n })"))
await page.evaluate("""(() => { const G = __game; G.setPlay('libre'); G.setCraft('quad'); G.startGame(); window.requestAnimationFrame = () => 0; G.QUALITY.medium.samples = 0; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance('jour'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  T.cam = (P, L, fov) => { const d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 55; d.pos.copy(L); d.pos.y += 60; d.state = 'fly'; d.landed = false; d.group.visible = false; };
  T.shot = async (n = 5) => { for (let k = 0; k < 2; k++) { G.updateFacadeLod(1); for (let w = 0; w < 40 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); }; })()""")
async def save(name): d = await page.evaluate("T.shot()"); open(f'/home/claude/test/k37-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1])); print('shot', name)
if MODE == 'parked':
    print('parked', await J("""(() => { const G = __game, im = []; G.city.group.traverse((o) => { if (o.isInstancedMesh && o.material && o.material.map === G.voit.tex) im.push(o.count); });
      const paints = new Set(), ti = G.city.tiers.filter((t) => t.o.isInstancedMesh && t.o.material.map === G.voit.tex); G.city.group.traverse((o) => { if (o.isInstancedMesh && o.material.map === G.voit.tex) for (let i = 0; i < o.count; i++) paints.add(o.instanceColor.array[i * 3]); });
      return { cars: G.city.cars.length, asModels: im.reduce((a, b) => a + b, 0), meshes: im.length, paints: [...paints].sort((a, b) => a - b), tierOfModels: ti[0] && [ti[0].min, ti[0].max] }; })()"""))
    # a stretch of kerb with several cars: seen from the middle of the street, at eye height, then one car from close by on each side
    await page.evaluate("""(() => { const G = __game, C = G.city.cars, S = G.city.col.S, V = G.drone.pos.constructor; let best = 0, bi = 0; for (let i = 0; i < C.length; i += 3) { let n = 0; for (const c of C) if (Math.hypot(c[0] - C[i][0], c[1] - C[i][1]) < 14 / S) n++; if (n > best) { best = n; bi = i; } }
      const c = C[bi], fx = Math.sin(c[2]), fz = Math.cos(c[2]); T.c = c; T.f = [fx, fz]; T.S = S; T.V = V; T.n = best; })()""")
    print('cars within 14 m of the spot', await page.evaluate("T.n"))
    await page.evaluate("T.cam(new T.V(T.c[0] - T.f[0] * 13 / T.S + T.f[1] * 3.5 / T.S, T.c[3] + 1.7 / T.S, T.c[1] - T.f[1] * 13 / T.S - T.f[0] * 3.5 / T.S), new T.V(T.c[0] + T.f[0] * 4 / T.S, T.c[3] + 0.6 / T.S, T.c[1] + T.f[1] * 4 / T.S), 58)"); await save('kerb')
    await page.evaluate("T.cam(new T.V(T.c[0] + T.f[1] * 5.5 / T.S + T.f[0] * 3 / T.S, T.c[3] + 1.5 / T.S, T.c[1] - T.f[0] * 5.5 / T.S + T.f[1] * 3 / T.S), new T.V(T.c[0], T.c[3] + 0.7 / T.S, T.c[1]), 50)"); await save('close')
    await page.evaluate("T.cam(new T.V(T.c[0] + T.f[1] * 4 / T.S, T.c[3] + 22 / T.S, T.c[1] - T.f[0] * 4 / T.S), new T.V(T.c[0], T.c[3], T.c[1]), 60)"); await save('above')
else:
    for k in range(40):
        await page.evaluate("__game.updateTrafic(0.2)")
    print('trafic', await J("""(() => { const G = __game, T2 = G.trafic; return { models: T2.mod && T2.mod.length, cars: T2.cars.length, on: T2.cars.filter((c) => c.on).length, boxesHidden: !T2.body.visible }; })()"""))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
