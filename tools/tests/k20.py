import base64, json, os
await page.set_viewport_size({'width': 1600, 'height': 900})
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1500)
await page.evaluate("""(amb) => { window.requestAnimationFrame = () => 0; const G = __game, THREE = G.THREE; G.QUALITY.medium.samples = 0; G.QUALITY.medium.shadow = 2048; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance(amb); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  const H = G.city.data.head, S = H.S, V = G.drone.pos.constructor; T.w = (x, y, h) => new V(x / S, (h - H.alt0) / S, -y / S);
  T.cam = (p, l, fov) => { const P = T.w(...p), L = T.w(...l), d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 40 / S; d.state = 'fly'; d.landed = false; d.group.visible = false; };
  T.shot = async (n = 8) => { for (let k = 0; k < 4; k++) { G.updateFacadeLod(1); for (let w = 0; w < 50 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); }; }""", os.environ.get('AMB', 'mistral'))
async def save(name, js):
    d = await page.evaluate(js); open(f'/home/claude/test/k20-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
# wait for the tram data, pump so that the districts' parts get built
for k in range(30):
    await page.evaluate("for (let i = 0; i < 4; i++) { T.t += 33; __game.frame(T.t); }"); await page.wait_for_timeout(300)
    if await page.evaluate("!!(__game.tram.root && __game.tram.parts[0])"): break
print('tram', await page.evaluate("""JSON.stringify((() => { const T = __game.tram; return { data: !!T.data, failed: T.failed, lines: T.lines.map((P) => [P.ref, Math.round(P.len), P.cars.length, P.stops.length, [...P.own].filter((v) => v >= 0).length + '/' + P.n]), ways: T.ways.length, parts: T.parts.map((p) => p ? p.children.length : 0), boxes: T.boxes.length }; })())"""))
print('port', await page.evaluate("JSON.stringify({ g: !!__game.port.g, pos: __game.port.g && __game.port.g.position.toArray().map((v) => +(v * 4).toFixed(1)), rot: __game.port.g && +__game.port.g.rotation.y.toFixed(3), boxes: __game.port.boxes.length, kids: __game.port.g && __game.port.g.children.length })"))
V = {'villa': [[-1378, -252, 17], [-1352, -120, 6], 62], 'villa2': [[-1500, -60, 30], [-1351, -120, 4], 55], 'ship': [[-1262, -190, 55], [-1440, 40, 12], 62], 'ship2': [[-1560, -40, 9], [-1420, 45, 16], 70], 'ship3': [[-1375, -250, 18], [-1440, 40, 20], 50]}
for name in [v for v in os.environ.get('VIEWS', 'villa,ship').split(',') if v in V]:
    p, l, fov = V[name]; await save(name, f"(async () => {{ T.cam({json.dumps(p)}, {json.dumps(l)}, {fov}); return T.shot(); }})()")
if os.environ.get('TRAM'):
    # put a tram of T2 just before a stop of the centre and look at it
    info = await page.evaluate("""JSON.stringify((() => { const G = __game, T = G.tram, S = 4, out = {};
      for (const [ref, stop, key, back] of [['T2', 'Canebière Capucins', 'caneb', 55], ['T3', 'Cours Saint-Louis', 'louis', 20], ['T2', 'Réformés Canebière', 'ref', 0], ['T3', 'Castellane', 'cast', 30], ['T2', 'République Dames', 'rep', 80]]) { const P = T.lines.find((q) => q.ref === ref && q.stops.some((s) => s.n === stop)); if (!P) { out[key] = 'no line'; continue; } const st = P.stops.find((s) => s.n === stop), c = P.cars[key === 'ref' ? 1 : 0]; c.s = st.s - back; c.v = back ? 4 : 0; c.wait = back ? 0 : 15; c.end = false; c.next = P.stops.indexOf(st) + (back ? 0 : 1);
        const k = Math.round(st.s / 2), k2 = Math.max(0, k - 12); out[key] = { x: +(P.X[k] * S).toFixed(1), z: +(P.Z[k] * S).toFixed(1), h: +(P.Ys[k] * S + G.city.data.head.alt0).toFixed(1), dx: +((P.X[k] - P.X[k2]) * S / 24).toFixed(2), dz: +((P.Z[k] - P.Z[k2]) * S / 24).toFixed(2), own: P.own[k] }; }
      return out; })())""")
    I = json.loads(info); print('stops', info)
    for key in [k for k in os.environ['TRAM'].split(',') if isinstance(I.get(k), dict)]:
        q = I[key]; x, y, h, dx, dz = q['x'], -q['z'], q['h'], q['dx'], q['dz']
        if h != h: continue
        pass
    for key, ref, ci in [('a', 'T2', 0), ('b', 'T3', 0), ('c', 'T2', 4)]:
        if key not in os.environ['TRAM'].split(','): continue
        q = json.loads(await page.evaluate(f"""JSON.stringify((() => {{ const G = __game, P = G.tram.lines.find((l) => l.ref === '{ref}'), c = P.cars[{ci}]; for (let i = 0; i < 3; i++) {{ T.t += 33; G.frame(T.t); }} const k = Math.min(P.n - 6, Math.round(c.s / 2)); return {{ s: Math.round(c.s), x: P.X[k] * 4, z: P.Z[k] * 4, h: P.Ys[k] * 4 + G.city.data.head.alt0, dx: (P.X[k + 5] - P.X[k]) * 4 / 10, dz: (P.Z[k + 5] - P.Z[k]) * 4 / 10, vis: c.vis }}; }})())"""))
        print('car', key, q); x, y, h, dx, dz = q['x'], -q['z'], q['h'], q['dx'], q['dz']
        if h != h: continue
        await save('tram-' + key + '-front', f"(async () => {{ T.cam({json.dumps([x + dx * 20 - dz * 6, y - dz * 20 - dx * 6, h + 3.4])}, {json.dumps([x + dx * 2, y - dz * 2, h + 1.8])}, 50); return T.shot(8); }})()")
        await save('tram-' + key + '-side', f"(async () => {{ T.cam({json.dumps([x - dz * 15 + dx * 8, y - dx * 15 - dz * 8, h + 2.6])}, {json.dumps([x + dx * 8, y - dz * 8, h + 1.8])}, 62); return T.shot(8); }})()")
        await page.evaluate("__game.setAmbiance('nuit')")
        await save('tram-' + key + '-night', f"(async () => {{ T.cam({json.dumps([x + dx * 26 - dz * 8, y - dz * 26 - dx * 8, h + 5])}, {json.dumps([x + dx * 2, y - dz * 2, h + 1.8])}, 55); return T.shot(8); }})()")
        await page.evaluate("__game.setAmbiance('mistral')")
    print('cars', await page.evaluate("JSON.stringify(__game.tram.lines.map((P) => [P.ref, P.cars.map((c) => [Math.round(c.s), +c.v.toFixed(1), c.vis ? 1 : 0])]))"))
    print('sim', await page.evaluate("""JSON.stringify((() => { const G = __game, P = G.tram.lines.find((q) => q.ref === 'T3'), c = P.cars[0], log = []; for (let i = 0; i < 2400; i++) { T.t += 100; G.updateTram(0.1); if (i % 200 === 0) log.push([Math.round(c.s), +c.v.toFixed(1), +c.wait.toFixed(0), c.next]); } return log; })())"""))
print('night', await page.evaluate("JSON.stringify({ n: __game.amb.uni.uNight.value, e: __game.tram.mats.map((m) => m.emissiveIntensity), amb: __game.amb.id })"))
print('info', await page.evaluate("JSON.stringify({ calls: __game.renderer.info.render.calls, tris: __game.renderer.info.render.triangles, colliders: __game.world.colliders.length })"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
