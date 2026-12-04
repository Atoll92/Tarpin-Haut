# Cars and walkers of Marseille global (3 December 2026): where they go, measured against the ground the player sees.
# For each view (a place of the level, opened by its link), the camera hangs 70 m over it; the game runs WARM frames, then SAMPLE frames
# of 33 ms are watched: every car and walker drawn (read back from their instanced meshes) within 250 m of the spot.
# Counted, in the page, frame by frame: cars overlapping (two boxes of 4.1 x 1.75 m that intersect), cars that jump (more than 3 m in a
# frame, within 350 m of the camera), cars that appear or vanish within 220 m of the camera and in its view, U-turns (heading reversed
# within 3 s). Counted in Python, every 5th frame, against the packs' ground layers (R: the asphalt drawn from OpenStreetMap, B: the paved
# public space), their buildings, and levels/global/trafic.json (one-way streets, pedestrian areas, crossings): cars off the asphalt on a
# pedestrian surface, cars inside a building, cars against a one-way street or on the left half of a two-way one; walkers on the asphalt
# away from any crossing or junction, walkers inside a building. Then a still from 40 m, looking down at 50 degrees (TAG names it).
# FPS=1: frame time over 100 frames drawn and waited for, and the time of updateTrafic alone (cars and walkers), at each view.
# ASSERT=1: fails unless no car is on a pedestrian surface, no walker on the asphalt outside crossings, no car overlaps another,
# no car runs against a one-way street.
import json, os, base64, math, gzip, struct, io, re, collections
import numpy as np
from PIL import Image
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
REPO = os.path.abspath(os.path.join(os.environ.get('ROOT', ''), 'levels', '..')) if os.environ.get('ROOT') else None
TAG = os.environ.get('TAG', ''); WARM = int(os.environ.get('WARM', '240')); SAMPLE = int(os.environ.get('SAMPLE', '450'))
VIEWS = json.loads(os.environ['VIEWS']) if os.environ.get('VIEWS') else [
    ['vieux-port', 'vieux-port', -83, 75.8], ['canebiere', 'vieux-port', 6.8, 23.1], ['cours-julien', 'vieux-port', 97.2, 123.2], ['castellane', 'vieux-port', 111.4, 325.8],
    ['reformes', 'vieux-port', 138.9, -42.1], ['prado', 'velodrome', 262, 590], ['rond-point-prado', 'velodrome', 322, 725]]
LV = None
for cand in [os.environ.get('LEVELS'), os.path.join(os.environ.get('ROOT', ''), 'levels'), os.path.join(os.environ.get('TARPIN_TEST', ''), 'drone', 'levels')]:
    if cand and os.path.exists(os.path.join(cand, 'global', 'trafic.json')): LV = cand; break
assert LV, 'levels/global/trafic.json not found (LEVELS=<repo>/levels)'
TR = json.load(open(os.path.join(LV, 'global', 'trafic.json')))
# ---- the truth: rasters of the packs, one-way streets, pedestrian areas, crossings
js = open(os.path.join(LV, '..', 'game-src', '20-districts.js')).read() if os.path.exists(os.path.join(LV, '..', 'game-src', '20-districts.js')) else None
DIST = []
if js:
    for m in re.finditer(r"\{ id: '([\w-]+)', off: \[([-\d.]+), ([-\d.]+)\], box: \[([^\]]+)\](?:, boxes: \[((?:\[[^\]]+\],? ?)+)\])?", js):
        boxes = [[float(v) * 4 for v in m.group(4).split(',')]]
        if m.group(5): boxes += [[float(v) * 4 for v in b.split(',')] for b in re.findall(r'\[([^\[\]]+)\]', m.group(5))]
        DIST.append(dict(id=m.group(1), boxes=boxes, R=None))
def load(D):
    p = os.path.join(LV, D['id'], 'city.pack')
    if os.path.exists(p): raw = gzip.decompress(open(p, 'rb').read())
    else:
        m = json.load(open(os.path.join(LV, D['id'], 'city.pack.parts.json'))); raw = gzip.decompress(b''.join(open(os.path.join(LV, D['id'], q['file']), 'rb').read() for q in m['parts']))
    hl = struct.unpack('<I', raw[:4])[0]; h = json.loads(raw[4:4 + hl]); part = {k: raw[4 + hl + o:4 + hl + o + l] for k, o, l in h['index']}
    img = np.array(Image.open(io.BytesIO(part['roadmask'])).convert('RGB')); D['R'] = img[..., 0].copy(); D['B'] = img[..., 2].copy()
    n = h['n']; D['bld'] = np.frombuffer(part['ids'], '<u2').reshape(n, n) > 0; off = (h.get('district') or {}).get('off') or [0, 0]
    D.update(offE=off[0], offN=off[1], half=h['half'], n=n, cs=h['cs'], P=D['R'].shape[0])
def sample(x, z):
    for D in DIST:
        if any(b[0] < x < b[2] and b[1] < z < b[3] for b in D['boxes']):
            if D['R'] is None: load(D)
            e = x - D['offE']; nn = -z - D['offN']; k = D['P'] / (2 * D['half'])
            c = min(D['P'] - 1, max(0, int((e + D['half']) * k))); r = min(D['P'] - 1, max(0, int((D['half'] - nn) * k)))
            c2 = min(D['n'] - 1, max(0, int((e + D['half']) / D['cs']))); r2 = min(D['n'] - 1, max(0, int((D['half'] - nn) / D['cs'])))
            return int(D['R'][r, c]), int(D['B'][r, c]), bool(D['bld'][r2, c2])
    return None
CN = [(n[0] / 10, n[1] / 10, n[2] / 10) for n in TR['car']['n']]; DEG = collections.Counter()
SEG = collections.defaultdict(list)                                                    # 10 m cells: car edge segments
for k, e in enumerate(TR['car']['e']):
    DEG[e[0]] += 1; DEG[e[1]] += 1; p = e[8]
    for i in range(0, len(p) - 2, 2):
        ax, az, bx, bz = p[i] / 10, p[i + 1] / 10, p[i + 2] / 10, p[i + 3] / 10
        for cx in range(int(min(ax, bx) // 10) - 1, int(max(ax, bx) // 10) + 2):
            for cz in range(int(min(az, bz) // 10) - 1, int(max(az, bz) // 10) + 2): SEG[(cx, cz)].append((ax, az, bx, bz, e[2], e[5] / 10))
JUNC = collections.defaultdict(list)
for i, (x, z, r) in enumerate(CN):
    if DEG[i] >= 3: JUNC[(int(x // 20), int(z // 20))].append((x, z, r))
CROSS = collections.defaultdict(list)
for i in range(0, len(TR['cross']), 2): x, z = TR['cross'][i] / 10, TR['cross'][i + 1] / 10; CROSS[(int(x // 20), int(z // 20))].append((x, z))
def dense(p, step):
    out = []
    for i in range(0, len(p) - 2, 2):
        ax, az, bx, bz = p[i] / 10, p[i + 1] / 10, p[i + 2] / 10, p[i + 3] / 10; n = max(1, int(math.hypot(bx - ax, bz - az) / step))
        for k in range(n + 1): out.append((ax + (bx - ax) * k / n, az + (bz - az) * k / n))
    return out
for e in TR['walk']['e']:
    if e[2] == 1:
        for x, z in dense(e[6], 2.0): CROSS[(int(x // 20), int(z // 20))].append((x, z))
TRAMG = collections.defaultdict(list)                                                   # the tram's tracks: a car on them shares the tram's paved bed (legal where OSM lets cars in)
try:
    for w in json.load(open(os.path.join(LV, 'global', 'tram.json')))['ways']:
        for x, z in dense([v * 10 for v in w['p']], 1.0): TRAMG[(int(x // 20), int(z // 20))].append((x, z))
except Exception as ex: print('no tram.json', ex)
PED = []
for poly in TR['ped']:
    a = np.array(poly, float).reshape(-1, 2) / 10; PED.append((a[:, 0].min(), a[:, 1].min(), a[:, 0].max(), a[:, 1].max(), a))
def inped(x, z):
    for x0, z0, x1, z1, a in PED:
        if x0 < x < x1 and z0 < z < z1:
            ins = False
            for i in range(len(a) - 1):
                (ax, az), (bx, bz) = a[i], a[i + 1]
                if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / ((bz - az) or 1e-9) + ax: ins = not ins
            if ins: return True
    return False
def near(grid, cell, x, z, d, extra=False):
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            for q in grid.get((int(x // cell) + dx, int(z // cell) + dz), []):
                if math.hypot(q[0] - x, q[1] - z) < d + (q[2] + 2 if extra else 0): return True
    return False
def nearest_edge(x, z):
    best = None
    for s in SEG.get((int(x // 10), int(z // 10)), []):
        ax, az, bx, bz, d, hw = s; ex, ez = bx - ax, bz - az; L2 = ex * ex + ez * ez or 1e-9; t = max(0, min(1, ((x - ax) * ex + (z - az) * ez) / L2)); px, pz = ax + ex * t, az + ez * t; dd = math.hypot(x - px, z - pz)
        if best is None or dd < best[0]: L = math.sqrt(L2); best = (dd, ex / L, ez / L, d, hw, -(x - ax) * ez / L + (z - az) * ex / L)      # lat: metres to the right of the way's drawing (x east, z south)
    return best
# ---- the page
SETUP = """(() => { const G = __game, V = G.drone.pos.constructor, S = G.city.col.S; G.setPlay('libre'); G.startGame(); G.QUALITY.medium.samples = 0; G.setQuality('medium', true); G.setAmbiance('jour'); G.settings.cam = 'chase';
  window.T = window.T || { t: 1e7 }; T.S = S;
  T.gy = (x, z) => { try { const y = G.citySurf(x, z); return Number.isFinite(y) ? y : 0; } catch { return 0; } };
  T.cam = (P, L, fov) => { const d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 50; d.pos.copy(L); d.pos.y += 40 / S; d.state = 'fly'; d.landed = false; d.group.visible = false; d.vel.set(0, 0, 0); };
  T.run = (n) => { for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } };
  T.carMeshes = () => { const t = G.trafic; return t.mod || (t.body ? [t.body] : []); };
  T.walkMesh = () => { let m = null; G.scene.traverse((o) => { if (o.isInstancedMesh && o.geometry.type === 'SphereGeometry' && o.count >= 100) m = o; }); return m; };
  T.reset = () => { T.prev = null; T.hist = []; T.k = { frames: 0, overlapPairFrames: 0, overlapPairs: new Set(), jumps: 0, popIn: 0, popOut: 0, uturns: 0, carsSeen: 0, walkersSeen: 0, ovEx: [] }; T.samples = []; T.lastU = {}; };
  T.cars = () => { const out = [], ms = T.carMeshes(), K = ms.length, pk = G.trafic.mod && ms[0].count < G.trafic.cars.length;      /* pk: each model's mesh holds its own cars only: instance i of model k is car i * K + k */
    ms.forEach((m, k) => { const a = m.instanceMatrix.array; for (let i = 0; i < m.count; i++) { const o = i * 16, sx = Math.hypot(a[o], a[o + 1], a[o + 2]); if (sx < 1e-6) continue;
      const hx = a[o] / sx, hz = a[o + 2] / sx; out.push([pk ? i * K + k : i, a[o + 12], a[o + 14], hx, hz]); } }); return out; };
  T.frust = new G.THREE.Frustum(); T.m4 = new G.THREE.Matrix4(); T.v = new V();
  T.inView = (x, y, z) => { G.camera.updateMatrixWorld(); T.m4.multiplyMatrices(G.camera.projectionMatrix, G.camera.matrixWorldInverse); T.frust.setFromProjectionMatrix(T.m4); return T.frust.containsPoint(T.v.set(x, y, z)); };
  T.step = (spot, dump) => { T.t += 33; G.frame(T.t); const k = T.k, cam = G.camera.position, cars = T.cars(), cur = new Map(); k.frames++;
    for (const c of cars) cur.set(c[0], c);
    const near = cars.filter((c) => Math.hypot(c[1] - spot[0], c[2] - spot[1]) < 250 / S); k.carsSeen += near.length;
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) { const a = near[i], b = near[j], dx = (b[1] - a[1]) * S, dz = (b[2] - a[2]) * S; if (dx * dx + dz * dz > 25) continue;
      let sep = false; for (const [ax, az] of [[a[3], a[4]], [-a[4], a[3]], [b[3], b[4]], [-b[4], b[3]]]) { const ra = 2.05 * Math.abs(a[3] * ax + a[4] * az) + 0.875 * Math.abs(-a[4] * ax + a[3] * az), rb = 2.05 * Math.abs(b[3] * ax + b[4] * az) + 0.875 * Math.abs(-b[4] * ax + b[3] * az); if (Math.abs(dx * ax + dz * az) > ra + rb) { sep = true; break; } }
      if (!sep) { k.overlapPairFrames++; k.overlapPairs.add(Math.min(a[0], b[0]) + ':' + Math.max(a[0], b[0])); if (k.ovEx.length < 4) k.ovEx.push([+a[1].toFixed(1), +a[2].toFixed(1), a[0], b[0]]); } }
    if (T.prev) { for (const [i, c] of cur) { const p = T.prev.get(i), d = Math.hypot(c[1] - cam.x, c[2] - cam.z) * S;
        if (p) { if (d < 350 && Math.hypot(c[1] - p[1], c[2] - p[2]) * S > 3) k.jumps++; }
        else if (d < 220 && T.inView(c[1], T.gy(c[1], c[2]) + 0.3, c[2])) k.popIn++; }
      for (const [i, p] of T.prev) if (!cur.has(i) && Math.hypot(p[1] - cam.x, p[2] - cam.z) * S < 220 && T.inView(p[1], T.gy(p[1], p[2]) + 0.3, p[2])) k.popOut++; }
    T.hist.push(cur); if (T.hist.length > 91) T.hist.shift();
    if (T.hist.length > 90) { const old = T.hist[0]; for (const [i, c] of cur) { const o = old.get(i); if (!o) continue; let all = true; for (const h of T.hist) if (!h.has(i)) { all = false; break; } if (!all) continue;
      if (c[3] * o[3] + c[4] * o[4] < -0.8 && Math.hypot(c[1] - o[1], c[2] - o[2]) * S < 40 && (!T.lastU[i] || k.frames - T.lastU[i] > 90) && Math.hypot(c[1] - cam.x, c[2] - cam.z) * S < 350) { k.uturns++; T.lastU[i] = k.frames; } } }
    T.prev = cur;
    if (dump) { const w = T.walkMesh(), ws = []; if (w) { const a = w.instanceMatrix.array; for (let i = 0; i < w.count; i++) { const o = i * 16; if (a[o] === 0 && a[o + 1] === 0 && a[o + 2] === 0) continue; const x = a[o + 12], z = a[o + 14]; if (Math.hypot(x - spot[0], z - spot[1]) < 250 / S) ws.push([+(x * S).toFixed(2), +(z * S).toFixed(2)]); } }
      k.walkersSeen += ws.length; T.samples.push({ c: near.map((c) => [c[0], +(c[1] * S).toFixed(2), +(c[2] * S).toFixed(2), +c[3].toFixed(3), +c[4].toFixed(3)]), w: ws }); } };
  T.shot = () => { G.frame(T.t += 33); G.frame(T.t += 33); return G.canvas.toDataURL('image/jpeg', 0.9); };
  T.fps = () => { const gl = G.renderer.getContext(), px = new Uint8Array(4), t = [];
    for (let i = 0; i < 120; i++) { const t0 = performance.now(); T.t += 16; G.frame(T.t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i >= 20) t.push(performance.now() - t0); }
    t.sort((a, b) => a - b); return { mean: +(t.reduce((s, v) => s + v, 0) / t.length).toFixed(2), med: +t[t.length >> 1].toFixed(2), p90: +t[Math.floor(t.length * 0.9)].toFixed(2) }; };
  T.upd = () => { const t = []; for (let i = 0; i < 200; i++) { const t0 = performance.now(); G.updateTrafic(0.033); t.push(performance.now() - t0); } t.sort((a, b) => a - b); return { mean: +(t.reduce((s, v) => s + v, 0) / t.length).toFixed(3), med: +t[100].toFixed(3), p90: +t[180].toFixed(3) }; };
})()"""
def score(k, smp, pk):
    c = collections.Counter(); EX = collections.defaultdict(list)
    def bad(k, x_, z_):
        c[k] += 1
        if len(EX[k]) < 4: EX[k].append((round(x_ / 4, 1), round(z_ / 4, 1)))
    for s in smp:
        for i, cx, cz, hx, hz in s['c']:
            t = sample(cx, cz)
            if t is None: continue
            R, B, bl = t; c['car samples'] += 1
            if bl: bad('cars in buildings', cx, cz)
            if R < 100: c['cars off asphalt'] += 1
            if R < 100 and (B >= 128 or inped(cx, cz)):
                if near(TRAMG, 20, cx, cz, 2.6): c['cars on a tram bed'] += 1
                else: bad('cars on pedestrian', cx, cz)
            if near(JUNC, 20, cx, cz, 2, True): continue
            ne = nearest_edge(cx, cz)
            if not ne or ne[0] > 3.5: continue
            dd, ex, ez, d, hw, lat = ne
            if d in (1, 2):
                if (hx * ex + hz * ez) * (1 if d == 1 else -1) < -0.3: bad('cars wrong way (one-way)', cx, cz)
            elif hw >= 2.5 and abs(hx * ex + hz * ez) > 0.7:
                side = lat * (1 if hx * ex + hz * ez > 0 else -1)                         # > 0: right of the centre line, travelling that way
                if side < -0.6: bad('cars on the left half', cx, cz)
        for wx, wz in s['w']:
            t = sample(wx, wz)
            if t is None: continue
            R, B, bl = t; c['walker samples'] += 1
            if bl: bad('walkers in buildings', wx, wz)
            if R >= 160 and not near(CROSS, 20, wx, wz, 6) and not near(JUNC, 20, wx, wz, 2, True): bad('walkers on asphalt', wx, wz)
    for px_, pz_ in pk:
        t = sample(px_, pz_)
        if t is None: continue
        c['parked samples'] += 1
        if t[0] < 100 and (t[1] >= 128 or inped(px_, pz_)): bad('parked on pedestrian', px_, pz_)
    for key in ('overlapPairFrames', 'overlapPairs', 'jumps', 'popIn', 'popOut', 'uturns', 'frames'): c[key] = k[key]
    return c, EX
async def ready():
    for n in range(200):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return
TOT = collections.Counter(); REPORT = {}; RAW = {}
opened = None
if os.environ.get('RESCORE'):                                                            # the samples of an earlier run, scored again (no browser work)
    RAWIN = json.load(open(os.environ['RESCORE'])); OLD = json.load(open(os.environ['RESCORE'].replace('-samples', '')))['views']
    for name, r in RAWIN.items():
        c, EX = score(r['k'], r['smp'], r['pk'])
        for kk in ('frame ms', 'updateTrafic ms'):
            if kk in OLD.get(name, {}): c[kk] = OLD[name][kk]
        REPORT[name] = dict(c); print(name, json.dumps(dict(c), ensure_ascii=False), flush=True)
        if os.environ.get('EX'): print('  examples (game units)', dict(EX), flush=True)
        for kk, v in c.items():
            if isinstance(v, (int, float)): TOT[kk] += v
    VIEWS = []
for name, lieu, x, z in VIEWS:
    if lieu != opened:
        await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?lieu=' + lieu); await page.wait_for_timeout(3000); await ready(); opened = lieu
        await page.evaluate(SETUP)
    S = await J("T.S")
    await page.evaluate("(() => { const G = __game, V = G.drone.pos.constructor, S = T.S, y = T.gy(%f, %f); T.cam(new V(%f, y + 70 / S, %f + 30 / S), new V(%f, y, %f)); })()" % (x, z, x, z, x, z))
    for k in range(40):                                                                   # the district under the spot active, its neighbours built
        await page.evaluate("T.run(10)"); await page.wait_for_timeout(300)
        if await page.evaluate("(() => { const G = __game; return !G.dist.list || (G.dist.list[G.dist.cur].box ? true : true) && !G.dist.pending; })()") and k > 4: break
    await page.evaluate("(() => { const y = T.gy(%f, %f); T.cam(new (__game.drone.pos.constructor)(%f, y + 70 / T.S, %f + 30 / T.S), new (__game.drone.pos.constructor)(%f, y, %f)); T.run(%d); T.reset(); })()" % (x, z, x, z, x, z, WARM))
    if os.environ.get('SHOTONLY'):
        await page.evaluate('T.run(150)'); shot = await page.evaluate("(() => { const G = __game, V = G.drone.pos.constructor, S = T.S, y = T.gy(%f, %f); T.cam(new V(%f, y + 62 / S, %f + 22 / S), new V(%f, y, %f), 50); return T.shot(); })()" % (x, z, x, z, x, z))
        open('/home/claude/test/k64-%s%s.jpg' % (name, ('-' + TAG) if TAG else ''), 'wb').write(base64.b64decode(shot.split(',')[1])); print('still', name, flush=True); continue
    for f0 in range(0, SAMPLE, 50): await page.evaluate("(() => { for (let f = %d; f < %d; f++) T.step([%f, %f], f %% 5 === 0); })()" % (f0, min(SAMPLE, f0 + 50), x, z))
    k = await J("Object.assign({}, T.k, { overlapPairs: T.k.overlapPairs.size })"); smp = await J("T.samples")
    pk = await J("(() => { const G = __game, o = G.city.off, S = T.S; return (G.city.cars || []).map((c) => [+((c[0] + o.x) * S).toFixed(2), +((c[1] + o.z) * S).toFixed(2)]).filter((c) => Math.hypot(c[0] / S - %f, c[1] / S - %f) < 250 / S); })()" % (x, z))
    RAW[name] = dict(k=k, smp=smp, pk=pk); c, EX = score(k, smp, pk)
    shot = await page.evaluate("(() => { const G = __game, V = G.drone.pos.constructor, S = T.S, y = T.gy(%f, %f); T.cam(new V(%f, y + 62 / S, %f + 22 / S), new V(%f, y, %f), 50); return T.shot(); })()" % (x, z, x, z, x, z))
    open('/home/claude/test/k64-%s%s.jpg' % (name, ('-' + TAG) if TAG else ''), 'wb').write(base64.b64decode(shot.split(',')[1]))
    if os.environ.get('FPS'):
        await page.evaluate("(() => { const G = __game, V = G.drone.pos.constructor, S = T.S, y = T.gy(%f, %f); T.cam(new V(%f, y + 70 / S, %f + 30 / S), new V(%f, y, %f)); })()" % (x, z, x, z, x, z))
        c['frame ms'] = await J("T.fps()"); c['updateTrafic ms'] = await J("T.upd()")
    REPORT[name] = dict(c); print(name, json.dumps(dict(c), ensure_ascii=False), flush=True)
    if os.environ.get('EX'): print('  examples (game units)', dict(EX), 'overlaps', k.get('ovEx'), flush=True)
    for kk, v in c.items():
        if isinstance(v, (int, float)): TOT[kk] += v
print('TOTAL', json.dumps(dict(TOT), ensure_ascii=False))
OUTN = '/home/claude/test/k64%s%s.json' % (('-' + TAG) if TAG else '', '-rescored' if os.environ.get('RESCORE') else '')
open(OUTN, 'w').write(json.dumps(dict(views=REPORT, total=dict(TOT)), indent=1, ensure_ascii=False))
if RAW: open(OUTN.replace('.json', '-samples.json'), 'w').write(json.dumps(RAW))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
if os.environ.get('ASSERT'):
    bad = {k: TOT[k] for k in ('cars on pedestrian', 'parked on pedestrian', 'walkers on asphalt', 'overlapPairFrames', 'cars wrong way (one-way)') if TOT[k]}
    assert not bad, 'k64: ' + json.dumps(bad, ensure_ascii=False)
    print('k64 ASSERT ok')
