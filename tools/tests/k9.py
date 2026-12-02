import json
await page.goto('http://game.test/index.html?lite=1'); await page.wait_for_timeout(2500)
J = lambda s: page.evaluate(f"JSON.stringify({s})")
await page.evaluate("__game.setLevel('marseille')")
for k in range(40):
    await page.wait_for_timeout(1500)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille')"): break
await page.evaluate("window.requestAnimationFrame = () => 0; window.TT = 1e7; window.pump = (n = 3) => { for (let i = 0; i < n; i++) { TT += 100; __game.frame(TT); } }"); await page.wait_for_timeout(300)
await page.evaluate("__game.startGame(); pump(10)")
P = "[+__game.drone.pos.x.toFixed(1), +__game.drone.pos.y.toFixed(1), +__game.drone.pos.z.toFixed(1)]"
print('start', await J(P), await J("[__game.game.hasSafe, __game.drone.state]"))
await page.evaluate("(() => { const G = __game, d = G.drone; d.pos.set(d.pos.x + 12, d.pos.y + 14, d.pos.z + 9); d.vel.set(0, 0, 0); d.landed = false; d.grounded = false; d.thrust = 9.81; pump(22); })()")
print('moved', await J(P), await J("[__game.game.hasSafe, [+__game.game.safe.x.toFixed(1), +__game.game.safe.y.toFixed(1), +__game.game.safe.z.toFixed(1)], __game.drone.state]"))
await page.evaluate("(() => { const d = __game.drone; d.state = 'crash'; d.t = 0; pump(24); })()")
print('after crash', await J(P), await J("__game.drone.state"))
await page.keyboard.press('KeyR'); await page.evaluate("pump(3)")
print('after R', await J(P), 'spawn', await J("[+__game.world.spawn.pos.x.toFixed(1), +__game.world.spawn.pos.z.toFixed(1)]"))
await page.evaluate("__game.setDelivery(true); pump(3)"); await page.keyboard.press('Escape'); await page.evaluate("pump(3)")
print('delivery in free roam', await J("({ state: __game.game.state, liv: __game.liv.state, order: !!__game.liv.order, gatesShown: __game.world.gateGroup.visible, osd: document.getElementById('osd-gates').textContent })"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
