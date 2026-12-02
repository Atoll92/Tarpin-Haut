import base64, json, os
MODE = os.environ.get('MODE', 'boats')
if MODE == 'home':
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    await page.goto('http://game.test/index.html?lite=1&niveau=marseille'); 
    for k in range(40):
        await page.wait_for_timeout(1500)
        if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col)"): break
    print('home', await page.evaluate("JSON.stringify({ lvl: __game.world.cityId, inline: !!document.getElementById('data-marseille'), n: __game.city.data && __game.city.data.head.n, loading: !document.getElementById('loading').hidden, credits: document.getElementById('credits').textContent.length })"), errs)
else:
    await page.set_viewport_size({'width': 1600, 'height': 900})
    await page.evaluate("__game.setLevel('global')")
    for k in range(80):
        await page.wait_for_timeout(3000)
        if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
    await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1500)
    await page.evaluate("""(amb) => { window.requestAnimationFrame = () => 0; const G = __game, THREE = G.THREE; G.QUALITY.medium.samples = 0; G.QUALITY.medium.shadow = 2048; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance(amb); window.T = { t: 1e7 }; G.settings.cam = 'chase';
      const H = G.city.data.head, S = H.S, V = G.drone.pos.constructor; T.w = (x, y, h) => new V(x / S, (h - H.alt0) / S, -y / S);
      T.cam = (p, l, fov) => { const P = T.w(...p), L = T.w(...l), d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 40 / S; d.state = 'fly'; d.landed = false; d.group.visible = false; };
      T.shot = async (n = 8) => { for (let k = 0; k < 3; k++) { G.updateFacadeLod(1); for (let w = 0; w < 50 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); }; }""", os.environ.get('AMB', 'mistral'))
    async def save(name, js):
        d = await page.evaluate(js); open(f'/home/claude/test/k21-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
    for k in range(20):
        await page.evaluate("for (let i = 0; i < 3; i++) { T.t += 33; __game.frame(T.t); }"); await page.wait_for_timeout(300)
        if await page.evaluate("!!__game.boats.root"): break
    print('boats', await page.evaluate("""JSON.stringify(__game.boats.list.map((b) => [b.F.route, b.F.kind, Math.round(b.P.len), b.P.home, Math.round(b.s), b.dir, Math.round(b.wait)]))"""))
    # ferry in mid-crossing, a Frioul boat leaving the quay, the other coming in past the forts
    pos = json.loads(await page.evaluate("""JSON.stringify((() => { const L = __game.boats.list, out = []; const put = (b, s, dir) => { b.s = s; b.dir = dir; b.wait = 0; b.v = b.F.vslow; b.yaw = null; };
      put(L[0], L[0].P.len * 0.45, 1); const F = L[1], home = F.P.home, away = home ? -1 : 1; put(F, home + away * 260, away); const G2 = L[2]; put(G2, home + away * 900, -away);
      for (let i = 0; i < 4; i++) { T.t += 33; __game.frame(T.t); }
      return L.slice(0, 3).map((b) => [b.g.position.x * 4, b.g.position.z * 4, b.g.visible, +b.yaw.toFixed(2)]); })())"""))
    print('pos', pos)
    (fx, fz, _, _), (ax, az, _, _), (bx, bz, _, _) = pos
    await save('ferry', f"(async () => {{ T.cam({json.dumps([fx + 45, -fz - 30, 14])}, {json.dumps([fx, -fz, 2])}, 50); return T.shot(4); }})()")
    await save('ferry-top', f"(async () => {{ T.cam({json.dumps([fx - 10, -fz + 150, 110])}, {json.dumps([fx, -fz, 0])}, 55); return T.shot(4); }})()")
    await save('frioul', f"(async () => {{ T.cam({json.dumps([ax + 50, -az + 40, 16])}, {json.dumps([ax, -az, 3])}, 50); return T.shot(4); }})()")
    await save('frioul2', f"(async () => {{ T.cam({json.dumps([bx - 60, -bz - 50, 22])}, {json.dumps([bx, -bz, 3])}, 50); return T.shot(4); }})()")
    print('sim', await page.evaluate("""JSON.stringify((() => { const G = __game, b = G.boats.list[0], log = []; for (let i = 0; i < 9000; i++) { G.updateBateaux(0.1); if (i % 900 === 0) log.push([Math.round(b.s), +b.v.toFixed(2), Math.round(b.wait), b.dir]); } return log; })())"""))
    print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
