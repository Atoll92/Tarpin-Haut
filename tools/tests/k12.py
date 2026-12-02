import base64, json, os
await page.set_viewport_size({'width': 1600, 'height': 900})
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1000)
await page.evaluate("""(amb) => { window.requestAnimationFrame = () => 0; const G = __game, THREE = G.THREE; G.QUALITY.medium.samples = 0; G.QUALITY.medium.shadow = 2048; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance(amb); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  const H = G.city.data.head, S = H.S, V = G.drone.pos.constructor; T.w = (x, y, h) => new V(x / S, (h - H.alt0) / S, -y / S);
  T.cam = (p, l, fov, ahead, drop, side) => { const P = T.w(...p), L = T.w(...l), dir = L.clone().sub(P).normalize(), right = new V(-dir.z, 0, dir.x).normalize(), d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60;
    d.pos.copy(P).addScaledVector(dir, ahead / S).addScaledVector(right, (side || 0) / S); d.pos.y -= drop / S; d.yaw = Math.atan2(-dir.x, -dir.z); d.pitch = -0.22; d.roll = 0.12; d.quat.setFromEuler(new THREE.Euler(-0.22, d.yaw, 0.12, 'YXZ')); d.thrust = 14; d.state = 'fly'; d.landed = false; d.group.visible = ahead > 0; };
  T.shot = async (n = 8) => { for (let k = 0; k < 5; k++) { G.updateFacadeLod(1); for (let w = 0; w < 60 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.92); }; }""", os.environ.get('AMB', 'doree'))
async def save(name, js):
    d = await page.evaluate(js); open(f'/home/claude/test/k12-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
# chase views given by the drone: [x, y, h asl], heading point [x, y, h], camera back / up / side (m), fov
D = {'hero': [[-1570, -270, 40], [-1300, -250, 15], 5.4, 2.4, -0.6, 62, -15], 'hero2': [[-1585, -300, 46], [-1300, -235, 15], 5.6, 2.5, -0.4, 60, -19], 'port': [[-640, -120, 42], [-760, -1450, 150], 5.2, 2.3, -1.6, 62], 'mucem': [[-1570, -270, 40], [-1300, -250, 15], 5.2, 2.4, -1.6, 62], 'canebiere': [[120, -60, 30], [-330, -200, 10], 5.0, 2.2, -1.5, 62], 'garde': [[-700, -1150, 150], [-760, -1450, 160], 5.2, 2.0, -1.6, 60]}
await page.evaluate("""() => { const G = __game, THREE = G.THREE, S = G.city.data.head.S, V = G.drone.pos.constructor;
  T.chase = (p, to, back, up, side, fov, pan) => { const P = T.w(...p), L = T.w(...to), dir = L.clone().sub(P).normalize(), flat = new V(dir.x, 0, dir.z).normalize(), right = new V(-flat.z, 0, flat.x), d = G.drone; G.cine.on = true; G.cine.puppet = true;
    G.cine.pos.copy(P).addScaledVector(flat, -back / S).addScaledVector(right, side / S); G.cine.pos.y += up / S; G.cine.look.copy(P).addScaledVector(flat, 40 / S).addScaledVector(right, (side * 3 + (pan || 0)) / S); G.cine.look.y -= 6 / S; G.cine.fov = fov;
    d.pos.copy(P); d.yaw = Math.atan2(-flat.x, -flat.z); d.quat.setFromEuler(new THREE.Euler(-0.2, d.yaw, -0.1, 'YXZ')); d.pitch = -0.2; d.roll = -0.1; d.thrust = 14; d.state = 'fly'; d.landed = false; d.grounded = false; d.group.visible = true; }; }""")
for name in [v for v in os.environ.get('VIEWS', 'port,mucem').split(',') if v in D]:
    await save(name, f"(async () => {{ T.chase(...{json.dumps(D[name])}); return T.shot(); }})()")
if os.environ.get('GULLS'):
    print('flock', await page.evaluate("JSON.stringify({ flock: !!__game.amb.flock, n: __game.amb.flock && __game.amb.flock.geometry.instanceCount, vis: __game.amb.flock && __game.amb.flock.visible, harbour: __game.amb.gulls && __game.amb.gulls.geometry.instanceCount })"))
    await save('gulls', "(async () => { T.chase([-640, -150, 55], [-760, -1450, 150], 5.2, 1.2, -1.6, 62); __game.cine.look.y += 2.2; return T.shot(); })()")
    await save('gullsDown', "(async () => { T.chase([-700, -200, 70], [-760, -1450, 10], 5.2, 2.6, -1.6, 62); __game.cine.look.y -= 3; return T.shot(); })()")
    await save('gullsClose', "(async () => { const G = __game; G.FLOCK.n = 160; G.FLOCK.wrap = 60; G.FLOCK.low = 30; G.FLOCK.high = 75; G.amb.flock.userData.S = 0; T.chase([-640, -150, 52], [-760, -1450, 150], 5.2, 1.0, -1.6, 50); return T.shot(); })()")
    print('timing ms/frame', await page.evaluate("(() => { const G = __game; let t0 = performance.now(); for (let i = 0; i < 3; i++) { T.t += 33; G.frame(T.t); } const a = (performance.now() - t0) / 3; G.amb.flock.visible = false; const keep = G.FLOCK.n; return Math.round(a); })()"))
# views given above the ground: camera [x, y, h agl], look [x, y, h agl], fov (no drone)
A = {'feuN': [[676, -240, 7.5], [649, -264, 3.5], 62], 'feuTop': [[665, -292, 34], [649, -264, 1], 60], 'feuLow': [[660, -283, 2.2], [649, -264, 4.5], 68]}
for name in os.environ.get('AGL', '').split(','):
    if name in A:
        p, l, fov = A[name]; await save(name, f"(async () => {{ const G = __game, ag = (q) => G.world.groundAt(q[0] / 4, -q[1] / 4) * 4 + G.city.data.head.alt0, p = {json.dumps(p)}, l = {json.dumps(l)}; p[2] += ag(p); l[2] += ag(l); G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(T.w(...p)); G.cine.look.copy(T.w(...l)); G.cine.fov = {fov}; G.drone.pos.copy(T.w(...l)); G.drone.group.visible = false; return T.shot(8); }})()")
print('feu', await page.evaluate("JSON.stringify({ crowd: __game.feu.crowd, rings: __game.feu.rings ? __game.feu.rings.length : 0 })"))
if os.environ.get('HUD'):
    await page.evaluate("""() => { const G = __game, d = G.drone; G.cine.on = false; G.cine.puppet = false; document.getElementById('mode-manual').click(); G.settings.cam = 'chase'; const p = T.w(60, -45, 38); d.pos.copy(p); d.vel.set(-2.5, 0, 0.6); d.yaw = Math.atan2(2.5, -0.6); d.quat.setFromEuler(new G.THREE.Euler(-0.18, d.yaw, 0.06, 'YXZ')); d.thrust = 9.81; d.state = 'fly'; d.landed = false; d.grounded = false; d.group.visible = true; for (let i = 0; i < 3; i++) { T.t += 16; G.frame(T.t); } }""")
    await page.screenshot(path='/home/claude/test/k12-hud.png', timeout=120000)
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
