import base64, json, os, time
# Flight film, frame by frame: the drone follows a spline (metres: x east, y north, h above sea level), the camera trails it on the same path.
LONG = [[-1520, -30, 37], [-1512, -120, 35], [-1495, -210, 33], [-1462, -300, 31], [-1400, -380, 29], [-1310, -432, 27], [-1210, -436, 25], [-1110, -420, 23], [-1010, -402, 22], [-910, -388, 22], [-810, -376, 23]]
SC = {
  'j4':    dict(pts=LONG, u0=0.02, u1=0.50, back=5.6, up=2.3, ahead=45, fov=62),
  'port':  dict(pts=LONG, u0=0.50, u1=0.97, back=5.6, up=2.3, ahead=45, fov=62),
  'garde': dict(pts=[[-270, -1080, 98], [-310, -1150, 108], [-370, -1250, 124], [-430, -1350, 142], [-480, -1430, 160], [-520, -1500, 178], [-550, -1550, 190]], u0=0.22, u1=0.86, back=6, up=2.6, ahead=60, fov=60),
}
names = os.environ.get('SCENE', 'port').split(','); N = int(os.environ.get('N', '180')); W, Hh = [int(v) for v in os.environ.get('SIZE', '1600x900').split('x')]
probe = os.environ.get('PROBE')
await page.set_viewport_size({'width': W, 'height': Hh})
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1000)
await page.evaluate("""([amb, N]) => { window.requestAnimationFrame = () => 0; const G = __game, THREE = G.THREE; G.QUALITY.medium.samples = 0; G.QUALITY.medium.shadow = 4096; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance(amb); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  const H = G.city.data.head, S = H.S, V = G.drone.pos.constructor, w = (p) => new V(p[0] / S, (p[2] - H.alt0) / S, -p[1] / S); let sc, curve, len, lead, span; const at = (u) => curve.getPointAt(Math.min(1, Math.max(0, u)));
  T.scene = (s) => { sc = s; curve = new THREE.CatmullRomCurve3(sc.pts.map(w), false, 'centripetal', 0.5); len = curve.getLength(); lead = sc.u0; span = sc.u1 - sc.u0; return Math.round(len * S * span); };
  T.pose = (i) => { const u = lead + span * i / (N - 1), d = G.drone, P = at(u), Q = at(u + 0.012), R = at(u - 0.012), dir = Q.clone().sub(P), flat = new V(dir.x, 0, dir.z).normalize(), d0 = P.clone().sub(R), turn = Math.atan2(d0.x * dir.z - d0.z * dir.x, d0.x * dir.x + d0.z * dir.z);
    const C = at(u - sc.back / S / len), L = at(u + sc.ahead / S / len); G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(C); G.cine.pos.y += sc.up / S; G.cine.look.copy(P).lerp(L, 0.55); G.cine.look.y -= 1.0 / S; G.cine.fov = sc.fov;
    const yaw = Math.atan2(-flat.x, -flat.z), roll = Math.max(-0.5, Math.min(0.5, turn * 9)), pitch = -0.24 + Math.max(-0.2, Math.min(0.2, dir.y / dir.length() * 0.6));
    d.pos.copy(P); d.vel.copy(dir).normalize().multiplyScalar(4); d.yaw = yaw; d.pitch = pitch; d.roll = roll; d.quat.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')); d.thrust = 14; d.state = 'fly'; d.landed = false; d.grounded = false; d.group.visible = true; };
  T.settle = async (n = 4) => { for (let k = 0; k < n; k++) { G.updateFacadeLod(1); for (let q = 0; q < 40 && G.city.data.photoBusy; q++) await new Promise((r) => setTimeout(r, 100)); } };
  T.frame = async (i, warm) => { T.pose(i); if (warm) { await T.settle(); for (let k = 0; k < 8; k++) { T.t += 33.333; G.frame(T.t); } } else { if (i % 30 === 0) await T.settle(1); T.t += 33.333; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.92); };
  }""", [os.environ.get('AMB', 'mistral'), N])
T0 = time.time()
for name in names:
    out = f'/tmp/vid/{name}'; os.makedirs(out, exist_ok=True); m = await page.evaluate('T.scene(' + json.dumps(SC[name]) + ')'); print(name, 'metres', m, 'frames', N, 'speed m/s', round(m / (N / 30)))
    async def grab(i, warm=False):
        d = await page.evaluate(f"T.frame({i}, {'true' if warm else 'false'})"); open(f'{out}/f{i:04d}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
    if probe:
        for i in [0, N // 2, N - 1]: await grab(i, True)
        t0 = time.time(); await grab(N - 1); print('one frame', round(time.time() - t0, 2), 's')
    else:
        a = int(os.environ.get('FROM', '0')); b = int(os.environ.get('TO', str(N))); await grab(a, True)
        for i in range(a + 1, b):
            await grab(i)
            if time.time() - T0 > 440: print('STOPPED AT', i + 1); break
        else: print('DONE', name, a, b, round(time.time() - T0), 's')
print('LOGS', [l[:200] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:5])
