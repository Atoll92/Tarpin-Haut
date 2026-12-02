import base64, json, os
LVL = os.environ.get('LVL', 'global'); Q = os.environ.get('Q', 'high')
await page.set_viewport_size({'width': 1280, 'height': 720})
await page.evaluate(f"__game.setLevel('{LVL}')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate(f"!!(__game.world.city && __game.city.col && __game.world.cityId === '{LVL}')"): break
await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1000)
await page.evaluate("""([amb, q, samples]) => { window.requestAnimationFrame = () => 0; const G = __game; if (samples >= 0) G.QUALITY[q].samples = samples; G.setAmbChoice(amb); G.setQuality(q, true); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  const H = G.city.data.head, S = H.S, V = G.drone.pos.constructor; T.w = (x, y, h) => new V(x / S, (h - H.alt0) / S, -y / S);
  T.chase = (p, to, back, up, side, fov) => { const P = T.w(...p), L = T.w(...to), dir = L.clone().sub(P).normalize(), flat = new V(dir.x, 0, dir.z).normalize(), right = new V(-flat.z, 0, flat.x), d = G.drone; G.cine.on = true; G.cine.puppet = true;
    G.cine.pos.copy(P).addScaledVector(flat, -back / S).addScaledVector(right, side / S); G.cine.pos.y += up / S; G.cine.look.copy(P).addScaledVector(flat, 40 / S).addScaledVector(right, side * 3 / S); G.cine.look.y -= 6 / S; G.cine.fov = fov;
    d.pos.copy(P); d.yaw = Math.atan2(-flat.x, -flat.z); d.quat.setFromEuler(new G.THREE.Euler(-0.2, d.yaw, -0.1, 'YXZ')); d.thrust = 14; d.state = 'fly'; d.landed = false; d.grounded = false; d.group.visible = true; };
  T.shot = async (n = 5) => { for (let k = 0; k < 4; k++) { G.updateFacadeLod(1); for (let w = 0; w < 60 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.92); }; }""", [os.environ.get('AMB', 'jour'), Q, int(os.environ.get('SAMPLES', '-1'))])
if os.environ.get('NOAO'): await page.evaluate("__game.fx.gtao.enabled = false")
if os.environ.get('JS'): await page.evaluate(os.environ['JS'])
print('state', await page.evaluate("JSON.stringify({ q: __game.fx ? __game.fx.quality : '?', amb: __game.amb.id, dpr: __game.renderer ? __game.renderer.getPixelRatio() : '?' })"))
D = {'port': [[-640, -120, 42], [-760, -1450, 150], 5.2, 2.3, -1.6, 62], 'rue': [[76 * 4 - 40, -217 * 4 + 30, 0], [76 * 4 - 400, -217 * 4 + 200, 0], 5.0, 1.6, 0, 70], 'garde': [[-700, -1150, 150], [-760, -1450, 160], 5.2, 2.0, -1.6, 60]}
for name in os.environ.get('VIEWS', 'port,rue').split(','):
    p = D[name]
    if name == 'rue': await page.evaluate("(() => { const G = __game, s = G.world.spawn.pos, H = G.city.data.head; window.SP = [s.x * 4, -s.z * 4, s.y * 4 + H.alt0 + 6]; })()"); sp = await page.evaluate("SP"); p = [sp, [sp[0] - 300, sp[1] + 170, sp[2]], 5.0, 1.4, 0, 70]
    d = await page.evaluate(f"(async () => {{ T.chase(...{json.dumps(p)}); return T.shot(); }})()"); open(f"/home/claude/test/k14-{LVL}-{Q}-{name}{os.environ.get('TAG', '')}.jpg", 'wb').write(base64.b64decode(d.split(',')[1]))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
