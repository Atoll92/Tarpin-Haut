# Three small faults of the picture, seen by the owner on 2 December 2026.
# Default (level « marseille », a delivery shift in FPV view with combat on): the pointer of the pick-up is an arrow and a distance and
# nothing else. It wore the dark box and the pin of the menu's start button, whose class name (`pick`) its pick-up state had taken;
# nothing sits in the top left corner; the cannon's cross has two side ticks and no sliver across its middle.
# MODE=mer (Marseille global opened on the Catalans by its link, 2 minutes to load): the open sea has the colour of the water in the
# aerial photograph, the far relief's sea cells are under it, and pictures looking out to sea go to /home/claude/test/k46-<view>.jpg
# (VIEWS='["w115","high"]', SKY=mistral).
import json, os, base64
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
if os.environ.get('MODE') != 'mer':
    await page.evaluate("localStorage.clear(); __game.setLevel('marseille')")
    for n in range(60):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): break
    await page.evaluate("(() => { const G = __game; G.setAmbiance('jour'); G.setPlay('libre'); G.setCraft('quad'); G.setMode('manual'); G.setCombat(true); G.setDelivery(true); G.startGame(); if (G.settings.cam !== 'fpv') G.toggleCam(); })()")
    for n in range(30):
        await page.wait_for_timeout(1000)
        if await page.evaluate("!!(__game.liv.ready && __game.liv.order)"): break
    await page.evaluate("window.requestAnimationFrame = () => 0")
    probe = """(() => { const G = __game, d = G.drone, a = document.getElementById('arrow'), cs = () => getComputedStyle(a), out = {};
      const look = (turn) => { const z = G.liv.zoneAt; d.state = 'fly'; d.landed = false; d.pos.y = HY; d.yaw = Math.atan2(d.pos.x - z.x, d.pos.z - z.z) + turn; d.quat.setFromEuler(new G.THREE.Euler(0, d.yaw, 0, 'YXZ')); for (let i = 0; i < 3; i++) G.frame(T0 += 33); const r = a.getBoundingClientRect();
        return { cls: a.className, position: cs().position, display: cs().display, background: cs().backgroundColor, padding: cs().padding, pin: getComputedStyle(a, '::before').content, at: [Math.round(r.left), Math.round(r.top)], size: [Math.round(r.width), Math.round(r.height)], label: a.lastElementChild.textContent, arrowColour: getComputedStyle(a.firstElementChild).borderBottomColor }; };
      window.HY = window.HY || d.pos.y + 20; window.T0 = window.T0 || 1e7;
      out.state = G.liv.state; out.inView = look(0); out.away = look(Math.PI * 0.75);
      out.corner = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.width < 90 && r.height < 90 && Math.abs(r.left + r.width / 2) < 40 && Math.abs(r.top + r.height / 2) < 40; }).map((e) => e.id || e.tagName);
      out.reticles = document.querySelectorAll('#reticle').length; out.crossTicks = getComputedStyle(document.getElementById('reticle'), '::after').clipPath;
      return out; })()"""
    print('pick-up', await J(probe))
    await page.evaluate("(() => { const G = __game, o = G.liv.order; G.liv.state = 'drop'; })()")
    print('drop-off', await J(probe))
else:
    SKY = os.environ.get('SKY', 'mistral'); views = json.loads(os.environ.get('VIEWS', '["w115","high"]'))
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + os.environ.get('Q', 'lieu=catalans')); await page.wait_for_timeout(4000)
    for n in range(200):
        await page.wait_for_timeout(2500)
        if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks ) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
    print('level', await J("({ id: __game.world.cityId, district: __game.dist.list ? __game.dist.list[__game.dist.cur].name : '', waited: %d })" % n))
    print('sea', await J("""(() => { const G = __game, C = G.city, Hd = C.data.head, X = Hd.ctx, S = C.col.S, W = G.farSea(C.data, X), pos = C.far.mesh.geometry.attributes.position.array, seaY = C.sea.position.y; let n = 0, noData = 0, above = 0, raised = 0;
      for (let i = 0; i < X.n * X.n; i++) { const el = X.zmin + C.data.ctx[i] / 10; if (el <= -0.5) noData++; if (W.sea[i]) { n++; if (el > -0.5) raised++; if (pos[i * 3 + 1] + C.far.mesh.position.y > seaY) above++; } }
      const c = C.sea.material.color.clone().convertLinearToSRGB();
      return { cells: X.n * X.n, sea: n, withoutData: noData, flatShapesSunk: raised, seaCellsLeftAboveTheSea: above, waterInThePhoto: W.col.map(Math.round), seaColour: [c.r, c.g, c.b].map((v) => Math.round(v * 255)), radius: C.sea.geometry.parameters.radius, visible: C.sea.visible }; })()"""))
    await page.evaluate("""(() => { const G = __game, V = G.drone.pos.constructor, S = G.city.col.S; G.setPlay('libre'); G.startGame(); G.QUALITY.medium.samples = 0; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance('%s'); window.T = { t: 1e7, sp: G.drone.pos.clone() }; G.settings.cam = 'chase';
      T.at = (h, lx, lz, lh, fov) => { const d = G.drone, P = new V(T.sp.x, T.sp.y + h / S, T.sp.z), L = new V(T.sp.x + lx / S, T.sp.y + lh / S, T.sp.z + lz / S); G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 75; d.pos.copy(L); d.pos.y += 60; d.state = 'fly'; d.landed = false; d.group.visible = false; };
      T.shot = async (n = 6) => { for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); }; })()""" % SKY)
    # metres from the start: height of the camera, then the point looked at (east, south, height)
    cams = { 'w115': "T.at(115, -3000, 600, 0)", 'w179': "T.at(179, -3000, 600, 60)", 'sw': "T.at(150, -2000, 2600, 0)", 'nw': "T.at(150, -2500, -2500, 0)", 's': "T.at(220, 300, 4000, 0)", 'high': "T.at(700, -3000, 600, 0)" }
    for v in views:
        await page.evaluate(cams[v]); d = await page.evaluate("T.shot()"); open('/home/claude/test/k46-%s.jpg' % v, 'wb').write(base64.b64decode(d.split(',')[1])); print('shot', v)
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
