import json, os, time, subprocess
Q = os.environ.get('QUAL', 'high'); TAG = os.environ.get('TAG', Q)
def up(): return subprocess.run(['uptime'], capture_output=True, text=True).stdout.strip()
print('uptime start', up(), flush=True)
await page.evaluate("localStorage.clear()")
t0 = time.time()
cdp = await page.context.new_cdp_session(page)
PROF = os.environ.get('PROFILE')
await page.goto('http://game.test/index.html?lieu=vieux-port')
if PROF:
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', {'interval': 1000}); await cdp.send('Profiler.start')
for n in range(300):
    await page.wait_for_timeout(500)
    ok = await page.evaluate("!!(window.__x && __x.world.city && __x.city.col && __x.city.data) && document.getElementById('loading').hidden !== false")
    if ok: break
tload = time.time() - t0
print('load s', round(tload, 1), flush=True)
await page.wait_for_timeout(3000)
start = await page.evaluate("""(() => { const X = __x, PF = __pf; const r = { lt: PF.lt.slice(), calls: PF.calls.slice(), gl: { ...PF.gl }, glCalls: PF.glCalls.slice(), mem: performance.memory.usedJSHeapSize / 1048576, info: { ...X.renderer.info.memory }, progs: X.renderer.info.programs.length, tNow: performance.now() }; return r; })()""")
json.dump(start, open('%s/startup-%s.json' % (OUT, TAG), 'w'))
print('startup longtasks >50ms', len([l for l in start['lt'] if l[1] > 50]), 'sum', round(sum(l[1] for l in start['lt'])), 'max', max([l[1] for l in start['lt']] or [0]), flush=True)
await page.evaluate("""(() => { const X = __x, PF = __pf; X.noWatch(); X.setPlay('libre'); X.startGame(); X.setQuality('%s', true); X.settings.weather = false; 
  PF.lt.length = 0; PF.calls.length = 0; PF.glCalls.length = 0; PF.frames.length = 0; PF.mark.length = 0;
  const S = X.city.col.S, V = X.THREE.Vector3;
  // segments: [x, z, speed m/s] ; 'T' = teleport, 'H' = hover seconds
  const R = [['P', -83, 76], ['M', -180, 60, 12], ['M', -420, 40, 35], ['M', -520, 120, 35], ['M', -580, 450, 35], ['M', -250, 900, 35], ['H', 5], ['T', -262, -462], ['H', 12], ['M', -120, -560, 25], ['H', 4]];
  let i = 0, x = R[0][1], z = R[0][2], y = 0, hold = 0, tl = 0; const d = X.drone;
  const gy = (x, z) => { try { const v = X.citySurf(x, z); return Number.isFinite(v) ? v : null; } catch { return null; } };
  y = (gy(x, z) || 0) + 12;
  X.cine.on = true; X.cine.puppet = true; X.cine.fov = 70; d.state = 'fly'; d.landed = false;
  const dir = new V(1, 0, 0); window.__fl = { done: false };
  const step = (t) => { const dt = tl ? Math.min(0.1, (t - tl) / 1000) : 0; tl = t;
    if (i === 0) { i = 1; PF.mark.push(['start', t]); }
    const s = R[i];
    if (!s) { window.__fl.done = true; return; }
    if (s[0] === 'M') { const dx = s[1] - x, dz = s[2] - z, L = Math.hypot(dx, dz), v = s[3] / S * dt; if (L <= v) { x = s[1]; z = s[2]; i++; PF.mark.push(['wp' + i, t]); } else { x += dx / L * v; z += dz / L * v; dir.set(dx / L, 0, dz / L); d.vel.set(dx / L * s[3] / S, 0, dz / L * s[3] / S); } }
    else if (s[0] === 'H') { d.vel.set(0, 0, 0); if ((hold += dt) >= s[1]) { hold = 0; i++; PF.mark.push(['hover-end', t]); } }
    else if (s[0] === 'T') { x = s[1]; z = s[2]; i++; PF.mark.push(['teleport', t]); y = (gy(x, z) || 0) + 12; }
    const g = gy(x + dir.x * 8, z + dir.z * 8), g0 = gy(x, z); const want = Math.max(g || 0, g0 || 0) + 12; y += (want - y) * Math.min(1, dt * 2);
    d.pos.set(x, y, z); X.cine.pos.set(x - dir.x * 3, y + 1.2, z - dir.z * 3); X.cine.look.set(x + dir.x * 6, y - 0.6, z + dir.z * 6);
    requestAnimationFrame(step); };
  requestAnimationFrame(step); })()""" % Q)
print('uptime flight', up(), flush=True)
for n in range(400):
    await page.wait_for_timeout(1000)
    if await page.evaluate("__fl.done"): break
if PROF:
    prof = await cdp.send('Profiler.stop'); json.dump(prof['profile'], open('%s/prof-%s.cpuprofile' % (OUT, TAG), 'w'))
MEMJS = '''(() => { const seen = new Set(); const sz = (o, d) => { if (!o || typeof o !== 'object' || seen.has(o) || d > 6) return 0; seen.add(o); if (ArrayBuffer.isView(o)) return o.byteLength; if (o instanceof ArrayBuffer) return o.byteLength; if (o.isObject3D || o.isTexture || o.isMaterial) return 0; let s = 0; try { for (const k of Object.keys(o)) s += sz(o[k], d + 1); } catch {} return s; };
  const r = {}; for (const k in __x.city.packs) r['pack:' + k] = (sz(__x.city.packs[k], 0) / 1048576) | 0; r.col = (sz(__x.city.col, 0) / 1048576) | 0;
  let g = 0; __x.scene.traverse((o) => { if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); for (const a of Object.values(o.geometry.attributes)) g += a.array.byteLength; if (o.geometry.index) g += o.geometry.index.array.byteLength; } }); r.sceneGeomCPU = (g / 1048576) | 0;
  r.heap = (performance.memory.usedJSHeapSize / 1048576) | 0; r.texGPU = (__pf.texBytes / 1048576) | 0; return r; })()'''
memb = json.loads(await page.evaluate('JSON.stringify(' + MEMJS + ')'))
print('MEM breakdown MB', memb, flush=True)
res = await page.evaluate("""(() => { const X = __x, PF = __pf; return { frames: PF.frames, lt: PF.lt, calls: PF.calls, glCalls: PF.glCalls, mark: PF.mark, acc: PF.acc, gl: PF.gl, drs: X.fx.drs, q: X.fx.quality, info: { ...X.renderer.info.memory }, progs: X.renderer.info.programs.length, mem: performance.memory.usedJSHeapSize / 1048576, ca: PF.ca || null, built: X.dist.list.map((d) => [d.id, !!d.state]) }; })()""")
json.dump(res, open('%s/flight-%s.json' % (OUT, TAG), 'w'))
print('uptime end', up(), 'frames', len(res['frames']), 'q', res['q'], 'drs', res['drs'], flush=True)
