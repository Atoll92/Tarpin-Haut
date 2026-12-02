# The walkers and the sails of 43-vie.js (2 December 2026): stills framed on them, and the frame time with and without them.
# LIEU (default vieux-port); SPOTS is a JSON list of [name, x, z] (level axes, game units): the camera is put 60 m up over each spot,
# the game runs WARM frames, then a walker near the spot is found in the instanced meshes and framed from DIST metres (default 14), 6 m up;
# a name ending in @voile frames the nearest sail from 120 m instead. FPS=1: frame times at each spot (100 frames each drawn and waited for), with the walkers and sails, then without (HIDE=<name>: without the objects of that name instead, e.g. HIDE=iles).
import json, os, base64
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
SKY = os.environ.get('SKY', 'jour'); TAG = os.environ.get('TAG', '')
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + (os.environ['Q'] if os.environ.get('Q') else 'lieu=' + os.environ.get('LIEU', 'vieux-port'))); await page.wait_for_timeout(4000)
for n in range(200):
    await page.wait_for_timeout(2500)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks ) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
await page.evaluate("""(() => { const G = __game, V = G.drone.pos.constructor, S = G.city.col.S; G.setPlay('libre'); G.startGame(); G.QUALITY.medium.samples = 0; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance('%s'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  T.gy = (x, z) => { try { const y = G.citySurf(x, z); return Number.isFinite(y) ? y : 0; } catch { return 0; } };
  T.cam = (P, L, fov) => { const d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 50; d.pos.copy(L); d.pos.y += 60; d.state = 'fly'; d.landed = false; d.group.visible = false; };
  T.run = (n) => { for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } };
  T.find = (x, z, sail) => { let best = null; const m4 = new G.THREE.Matrix4(), p = new V(), q = new G.THREE.Quaternion(), s = new V();
    G.scene.traverse((o) => { if (!o.isInstancedMesh || !o.parent || !o.parent.visible) return; const isSail = o.geometry.type === 'ExtrudeGeometry' && o.count <= 40, isHead = o.geometry.type === 'SphereGeometry' && o.count >= 100; if (sail ? !isSail : !isHead) return;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); m4.decompose(p, q, s); if (s.x === 0) continue; const d = Math.hypot(p.x - x, p.z - z); if (!best || d < best.d) best = { d, x: p.x, y: p.y, z: p.z }; } }); return best; };
  T.count = () => { let n = 0; const m4 = new G.THREE.Matrix4(); G.scene.traverse((o) => { if (o.isInstancedMesh && o.geometry.type === 'SphereGeometry' && o.count >= 100 && o.parent.visible) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); if (m4.elements[0] !== 0) n++; } }); return n; };
  T.hide = '%s'; T.vis = (on) => { if (T.hide) { G.scene.traverse((o) => { if (o.name === T.hide) o.visible = on; }); return; } G.scene.traverse((o) => { if (o.isInstancedMesh && ((o.geometry.type === 'SphereGeometry' && o.count >= 100) || o.count <= 40 && o.parent && o.parent.children.length === 3)) o.parent.userData.k53 = o.parent; }); G.scene.traverse((o) => { if (o.userData.k53) o.visible = on; }); };
  T.shot = () => { G.frame(T.t += 33); G.frame(T.t += 33); return G.canvas.toDataURL('image/jpeg', 0.9); };
  T.fps = () => { const gl = G.renderer.getContext(), px = new Uint8Array(4), t = [];          // each frame drawn and waited for (one pixel read back): CPU and GPU time, no vsync, no throttling of a hidden page
    for (let i = 0; i < 120; i++) { const t0 = performance.now(); T.t += 16; G.frame(T.t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i >= 20) t.push(performance.now() - t0); }
    t.sort((a, b) => a - b); return { mean: +(t.reduce((s, v) => s + v, 0) / t.length).toFixed(2), med: +t[t.length >> 1].toFixed(2), p90: +t[Math.floor(t.length * 0.9)].toFixed(2) }; }; })()""" % (SKY, os.environ.get('HIDE', '')))
DIST = float(os.environ.get('DIST', '14'))
for name, x, z in json.loads(os.environ['SPOTS']):
    sail = name.endswith('@voile'); name = name.replace('@voile', '-voile')
    await page.evaluate("(() => { const G = __game, V = G.drone.pos.constructor, S = G.city.col.S, y = T.gy(%f, %f); T.cam(new V(%f, y + 60 / S, %f + 1), new V(%f, y, %f)); T.run(%d); })()" % (x, z, x, z, x, z, int(os.environ.get('WARM', '150'))))
    f = await J("T.find(%f, %f, %s)" % (x, z, 'true' if sail else 'false'))
    print(name, 'nearest', f, 'walkers drawn', await J("T.count()"))
    if not f: continue
    d = (120 if sail else DIST)
    await page.evaluate("(() => { const G = __game, V = G.drone.pos.constructor, S = G.city.col.S; T.cam(new V(%f + %f / S, %f + %f / S, %f + %f / S), new V(%f, %f + 0.3 / S, %f), %f); })()" % (f['x'], d * 0.7, f['y'], d * 0.45 if not sail else 25, f['z'], d * 0.7, f['x'], f['y'], f['z'], 45 if not sail else 30))
    img = await page.evaluate("T.shot()"); open('/home/claude/test/k53-%s%s.jpg' % (name, TAG), 'wb').write(base64.b64decode(img.split(',')[1]))
    if os.environ.get('FPS'):
        on = await page.evaluate("T.fps()"); await page.evaluate("T.vis(false)"); off = await page.evaluate("T.fps()"); await page.evaluate("T.vis(true)")
        print('  frame ms with', on, 'without', off, flush=True)
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
