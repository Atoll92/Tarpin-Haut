# A circuit of one's own (src/32-circuit.js) in the level « marseille »: gates dropped in free roam, raced with a record of their own,
# written into a link, and the link opened in a fresh page with the time to beat. Gate crossings are played by hand (the city draws too slowly here).
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
async def city():
    for n in range(60):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): return
await page.evaluate("localStorage.clear(); __game.setLevel('marseille')"); await city()
await page.evaluate("__game.setDelivery(false); __game.setPlay('libre'); __game.setCraft('quad'); __game.startGame()"); await page.wait_for_timeout(500)
print('button Porte shown in free roam', await page.evaluate("!document.getElementById('btn-gate').hidden"))
# three gates along the street of the start, 12 units apart, 3 units up
await page.evaluate("""(() => { const G = __game, d = G.drone, s = G.world.spawn, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw); window.P = [];
  for (let i = 1; i <= 3; i++) { d.pos.set(s.pos.x + fx * 12 * i, s.pos.y + 3, s.pos.z + fz * 12 * i); d.yaw = s.yaw; d.landed = false; P.push(d.pos.clone()); G.circDrop(); }
  d.pos.set(s.pos.x + fx * 36.5, s.pos.y + 3, s.pos.z + fz * 36.5); G.circDrop(); })()""")
print('dropped', await J("{ n: __game.circ.mine.gates.length, kept: localStorage.getItem('drone-bureau-circuit-marseille'), hoops: __game.circ.group.children.length, shown: __game.circ.group.visible, toast: document.getElementById('toast').textContent }"))
await page.evaluate("__game.openMenu('pause')"); await page.wait_for_timeout(200)
print('menu', await J("{ box: !document.getElementById('circ').hidden, txt: document.getElementById('circ-txt').textContent, run: !document.getElementById('circ-run').hidden }"))
await page.evaluate("document.getElementById('circ-run').click()")
for n in range(40):
    await page.wait_for_timeout(500)
    if not await page.evaluate("__game.depart.busy"): break
print('racing', await J("""(() => { const G = __game, s = G.world.spawn, g = G.circ.mine.gates[0], f = [-Math.sin(s.yaw), -Math.cos(s.yaw)], to = [g[0] - s.pos.x, g[2] - s.pos.z], L = Math.hypot(...to);
  return { on: G.circIsOn(), play: G.settings.play, gates: G.world.gates.length, startToGate1: +L.toFixed(1), facing: +((f[0] * to[0] + f[1] * to[1]) / L).toFixed(3), state: G.game.state, hoops: G.circ.group.visible, status: document.getElementById('scan-status').textContent }; })()"""))
await page.evaluate("__game.startGame()"); await page.wait_for_timeout(300)
print('finish', await J("""(() => { const G = __game, d = G.drone, n = G.world.gates.map((g) => g.n.clone()); G.game.running = true;
  P.forEach((p, i) => { G.game.prev.copy(p).addScaledVector(n[i], 0.4); d.pos.copy(p).addScaledVector(n[i], -0.4); G.game.time = 10 * (i + 1) + 0.25; G.checkGate(); });
  return { state: G.game.state, kind: G.game.menuKind, record: G.game.record, best: G.circBest(G.circ.mine), res: document.getElementById('res-time').textContent, txt: document.getElementById('circ-txt').textContent, levelRecord: localStorage.getItem('drone-bureau-record-marseille-italie-quad') }; })()"""))
url = await page.evaluate("__game.circUrl(__game.circ.mine).url"); print('link', url)
# free roam gives the level its own course back
print('back to free roam', await J("(() => { const G = __game; G.setPlay('libre'); const a = { on: G.circIsOn(), hoops: G.circ.group.visible }; G.setPlay('course'); a.levelGates = G.world.gates.length; a.on2 = G.circIsOn(); return a; })()"))
# the link, in a fresh page: no circuit of one's own there, the received one is raced at once
await page.evaluate("localStorage.clear()")
await page.goto('http://game.test/index.html' + url[url.index('?'):]); await page.wait_for_timeout(2500); await city()
for n in range(40):
    await page.wait_for_timeout(500)
    if not await page.evaluate("__game.depart.busy"): break
print('link opened', await J("""(() => { const G = __game, r = G.circ.recu; return { on: G.circIsOn(), play: G.settings.play, gates: G.world.gates.length, toBeat: r && r.t, mine: G.circ.mine.gates.length, address: location.search,
  txt: document.getElementById('circ-recu-txt').textContent, sameGates: r && G.circEnc(r) === new URLSearchParams(%s).get('circuit') }; })()""" % json.dumps(url[url.index('?'):])))
await page.evaluate("__game.startGame()"); await page.wait_for_timeout(300)
print('beaten', await J("""(() => { const G = __game, d = G.drone; G.game.running = true;
  G.world.gates.forEach((g, i) => { G.game.prev.copy(g.pos).addScaledVector(g.n, 0.4); d.pos.copy(g.pos).addScaledVector(g.n, -0.4); G.game.time = 9 * (i + 1); G.checkGate(); });
  return { kind: G.game.menuKind, txt: document.getElementById('circ-recu-txt').textContent, resend: !document.getElementById('circ-recu-share').hidden, res: document.getElementById('res-medal').textContent + ' | ' + document.getElementById('res-detail').textContent, url: G.circUrl(G.circ.recu).url.split('&t=')[1] }; })()"""))
await page.set_viewport_size({'width': 1280, 'height': 720}); await page.screenshot(path='/home/claude/test/k28-menu.png')
# bad links are ignored
print('bad links', await J("['a1.2.3', 'x1.2.3.4_5.6.7.8', 'a1.2.3.4', 'a1.2.3.4_5.6.7.x', 'a1.2.3.4_999999999.6.7.8', 'a' + Array(13).fill('1.2.3.4').join('_'), 'a1.2.3.4_5.6.7.8'].map((s) => !!__game.circDec(s))"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
