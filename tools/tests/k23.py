import base64, json, os
await page.set_viewport_size({'width': 1600, 'height': 900})
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1500)
await page.evaluate("""() => { window.requestAnimationFrame = () => 0; const G = __game; G.QUALITY.medium.samples = 0; G.QUALITY.medium.shadow = 2048; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance('mistral'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  const H = G.city.data.head, S = H.S, V = G.drone.pos.constructor; T.w = (x, y, h) => new V(x / S, (h - H.alt0) / S, -y / S);
  T.cam = (p, l, fov) => { const P = T.w(...p), L = T.w(...l), d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 40 / S; d.state = 'fly'; d.landed = false; d.group.visible = false; };
  T.shot = async (n = 8) => { for (let k = 0; k < 3; k++) { G.updateFacadeLod(1); for (let w = 0; w < 50 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.9); }; }""")
async def save(name, js):
    d = await page.evaluate(js); open(f'/home/claude/test/k23-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
for k in range(40):
    await page.evaluate("for (let i = 0; i < 3; i++) { T.t += 33; __game.frame(T.t); }"); await page.wait_for_timeout(300)
    if await page.evaluate("!!(__game.bus.root && __game.bus.lines.some((P) => P.own.some((v) => v >= 0)))"): break
print('bus', await page.evaluate("JSON.stringify({ lines: __game.bus.lines.length, n: __game.bus.n, known: __game.bus.lines.filter((P) => P.own.some((v) => v >= 0)).length, failed: __game.bus.failed })"))
# buses on show in the first district: the two widest-apart ones
L = json.loads(await page.evaluate("""JSON.stringify((() => { const G = __game, out = []; for (const P of G.bus.lines) for (const c of P.cars) { const k = Math.min(P.n - 8, Math.round(c.s / 2)); if (c.away || P.Ys[k] !== P.Ys[k] || P.Ys[k + 6] !== P.Ys[k + 6]) continue; out.push({ ref: P.ref, s: Math.round(c.s), x: P.X[k] * 4, z: P.Z[k] * 4, h: P.Ys[k] * 4 + G.city.data.head.alt0, dx: (P.X[k + 5] - P.X[k]) * 4 / 10, dz: (P.Z[k + 5] - P.Z[k]) * 4 / 10 }); } return out; })())"""))
print('on show', len(L), [(b['ref'], round(b['x']), round(b['z'])) for b in L[:14]])
pick = sorted(L, key=lambda b: abs(b['x'] + 300) + abs(b['z'] - 300))[:int(os.environ.get('N', '3'))]
for i, q in enumerate(pick):
    x, y, h, dx, dz = q['x'], -q['z'], q['h'], q['dx'], q['dz']
    await save(f'{i}-front', f"(async () => {{ T.cam({json.dumps([x + dx * 20 + dz * 7, y - dz * 20 + dx * 7, h + 4])}, {json.dumps([x + dx * 2, y - dz * 2, h + 1.6])}, 50); return T.shot(6); }})()")
    await save(f'{i}-top', f"(async () => {{ T.cam({json.dumps([x - dx * 25, y + dz * 25, h + 45])}, {json.dumps([x + dx * 6, y - dz * 6, h])}, 55); return T.shot(4); }})()")
print('sim', await page.evaluate("""JSON.stringify((() => { const G = __game, P = G.bus.lines[2], c = P.cars[0], log = []; for (let i = 0; i < 6000; i++) { G.updateBus(0.1); if (i % 600 === 0) log.push([Math.round(c.s), +c.v.toFixed(1), Math.round(c.wait), c.next, c.away ? 1 : 0]); } return [P.ref, Math.round(P.len), P.stops.length, Math.round(P.gap), log]; })())"""))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
