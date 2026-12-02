# Circuits without the limit of twelve gates and kept by name (Pilote Pro, src/32-circuit.js), in the level « marseille »;
# then, without Pilote Pro: the long circuit still opens from its link, but a thirteenth gate is refused.
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
async def city():
    for n in range(60):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): return
DROP = """(n) => { const G = __game, d = G.drone, s = G.world.spawn, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw); for (let i = 1; i <= n; i++) { d.state = 'fly'; d.landed = false; d.yaw = s.yaw; d.pos.set(s.pos.x + fx * 3 * i, s.pos.y + 6 + (i % 3), s.pos.z + fz * 3 * i); G.circDrop(); } return G.circ.mine.gates.length; }"""
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?pro=1'); await page.wait_for_timeout(2500); await page.evaluate("__game.setLevel('marseille')"); await city()
await page.evaluate("__game.setDelivery(false); __game.setPlay('libre'); __game.setCraft('quad'); __game.startGame(); window.requestAnimationFrame = () => 0")
print('pro: gates laid', await page.evaluate(DROP, 20))
print('kept', await J("""(() => { const G = __game; G.openMenu('pause'); document.getElementById('circ-name').value = 'Tour de la rue'; document.getElementById('circ-keep').click(); const first = G.circEnc(G.circ.mine);
  document.getElementById('circ-clear').click(); const cleared = G.circ.mine.gates.length; document.getElementById('circ-list').value = 'Tour de la rue'; document.getElementById('circ-load').click();
  return { lib: !document.getElementById('circ-lib').hidden, list: [...document.getElementById('circ-list').options].map((o) => o.textContent), cleared, loaded: G.circ.mine.gates.length, same: G.circEnc(G.circ.mine) === first, txt: document.getElementById('circ-txt').textContent.slice(0, 70) }; })()"""))
url = await page.evaluate("__game.circUrl(__game.circ.mine).url"); print('link length', len(url))
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html' + url[url.index('?'):]); await page.wait_for_timeout(2500); await city()
for n in range(30):
    await page.wait_for_timeout(500)
    if not await page.evaluate("__game.depart.busy"): break
print('without pro, the link', await J("({ pro: __game.pro.on, on: __game.circIsOn(), gates: __game.world.gates.length, lib: !document.getElementById('circ-lib').hidden })"))
await page.evaluate("__game.setPlay('libre'); __game.startGame(); window.requestAnimationFrame = () => 0")
print('without pro: gates laid', await page.evaluate(DROP, 20), '·', await page.evaluate("document.getElementById('toast').textContent"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
