# Café terraces and markets (game-src/59-terrasses-marches.js, levels/global/terrasses.json).  GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k79.py
# PART=data    every table and stall of the JSON against the packs (ground mask, buildings, districts), in Python; counts per district and tier
# PART=game    (default: data, then game) quality « haute »: at each view the tiles are made, every instance read back from the meshes and compared
#              with the world's ground under it (5 cm); stills from 40 m looking down at 50° and from 6 m, with and without, « jour » and
#              « doree », one at night (parasols folded). VIEWS=name,name limits them; STILLS=0 skips the pictures
# PART=marches the markets by weekday, hour and sky (forced through terr.force), VIE_HOT, the stalls' heights, stills
# PART=perf    programs compiled before the first tile, frame times and draw calls with and without (three passes, alternating) at the
#              Vieux-Port and the cours Julien, a real-time flight Vieux-Port -> cours Julien (terrFrame mean and maximum, slowest tile),
#              geometries after flying away
# PART=stills  fixed cameras (CAMS=, SKIES=, NIGHT=) from 30 m and 8 m, with and without, by « jour » and « doree », one place at night; the market views on a forced Tuesday 10 h
# PART=tuto    a still of the tutorial's landing circle (cours d'Estienne-d'Orves) with the tables round it
# Pictures: /home/claude/test/k79-*.jpg
import json, os, base64, io, gzip, struct, re, math, collections
PART = os.environ.get('PART', 'all'); STILLS = os.environ.get('STILLS', '1') != '0'
REPO = os.path.abspath(os.path.join(OUT, '..', '..')) if not os.environ.get('REPO') else os.environ['REPO']
TJ = json.load(open(os.path.join(REPO, 'levels/global/terrasses.json'), encoding='utf8'))
OKS = []
def check(name, cond, detail=''):
    OKS.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name, detail)
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))

# ------------------------------------------------------------------ 1. the file against the packs
if PART in ('all', 'data'):
    import numpy as np
    from PIL import Image
    js = open(os.path.join(REPO, 'game-src/20-districts.js'), encoding='utf8').read(); DIST = []
    for m in re.finditer(r"\{ id: '([\w-]+)', off: \[([-\d.]+), ([-\d.]+)\], box: \[([^\]]+)\](?:, boxes: \[((?:\[[^\]]+\],? ?)+)\])?", js):
        boxes = [[float(v) * 4 for v in m.group(4).split(',')]]
        if m.group(5): boxes += [[float(v) * 4 for v in b.split(',')] for b in re.findall(r'\[([^\[\]]+)\]', m.group(5))]
        DIST.append(dict(id=m.group(1), boxes=boxes))
    def pack(d):
        p = os.path.join(REPO, 'levels', d, 'city.pack')
        if os.path.exists(p): raw = gzip.decompress(open(p, 'rb').read())
        else:
            mm = json.load(open(os.path.join(REPO, 'levels', d, 'city.pack.parts.json'))); raw = gzip.decompress(b''.join(open(os.path.join(REPO, 'levels', d, q['file']), 'rb').read() for q in mm['parts']))
        hl = struct.unpack('<I', raw[:4])[0]; h = json.loads(raw[4:4 + hl]); return h, {k: raw[4 + hl + o:4 + hl + o + l] for k, o, l in h['index']}
    pts = []                                                              # x, z (m), kind 0 table / 1 stall, tier
    for x, z, yaw, tier, seed, tabs in TJ['t']:
        for c in range(0, len(tabs), 2): pts.append((x / 10 + tabs[c] / 10, z / 10 + tabs[c + 1] / 10, 0, tier))
    for key, x, z, yaw, st in TJ.get('m', []):
        for c in range(0, len(st), 2): pts.append((x / 10 + st[c] / 10, z / 10 + st[c + 1] / 10, 1, 0))
    A = np.array(pts); xs, zs = A[:, 0], A[:, 1]; owner = np.full(len(A), -1); asph = np.zeros(len(A), bool); bld = np.zeros(len(A), bool); water = np.zeros(len(A), bool)
    for q, D in enumerate(DIST):
        inb = np.zeros(len(A), bool)
        for b in D['boxes']: inb |= (xs > b[0]) & (xs < b[2]) & (zs > b[1]) & (zs < b[3])
        inb &= owner < 0
        if not inb.any(): continue
        h, part = pack(D['id']); off = (h.get('district') or {}).get('off') or [0, 0]; img = np.array(Image.open(io.BytesIO(part['roadmask'])).convert('RGB')); Pm = img.shape[0]; n = h['n']; ids = np.frombuffer(part['ids'], '<u2').reshape(n, n)
        e = xs[inb] - off[0]; nn = -zs[inb] - off[1]; k = Pm / (2 * h['half']); c = np.clip(((e + h['half']) * k).astype(int), 0, Pm - 1); r = np.clip(((h['half'] - nn) * k).astype(int), 0, Pm - 1)
        asph[inb] = img[r, c, 0] >= 100; water[inb] = img[r, c, 1] >= 100
        c2 = np.clip(((e + h['half']) / h['cs']).astype(int), 0, n - 1); r2 = np.clip(((h['half'] - nn) / h['cs']).astype(int), 0, n - 1); bld[inb] = ids[r2, c2] > 0; owner[inb] = q; del img, part
    tab = A[:, 2] == 0
    print('terraces', len(TJ['t']), 'tier A', sum(1 for t in TJ['t'] if t[3] == 0), 'tier B', sum(1 for t in TJ['t'] if t[3] == 1), 'tables', int(tab.sum()), 'markets', len(TJ.get('m', [])), 'stalls', int((~tab).sum()), 'file', os.path.getsize(os.path.join(REPO, 'levels/global/terrasses.json')), 'bytes')
    print('district             tables A      B   stalls')
    for q, D in enumerate(DIST):
        m = owner == q
        if m.any(): print('%-20s %8d %6d %8d' % (D['id'], int((m & tab & (A[:, 3] == 0)).sum()), int((m & tab & (A[:, 3] == 1)).sum()), int((m & ~tab).sum())))
    check('data: every table and stall inside a district', int((owner < 0).sum()) == 0, int((owner < 0).sum()))
    check('data: none in a building cell', int(bld.sum()) == 0, int(bld.sum()))
    check('data: none on asphalt', int(asph.sum()) == 0, int(asph.sum()))
    check('data: none on water', int(water.sum()) == 0, int(water.sum()))
    check('data: file under 150 KB', os.path.getsize(os.path.join(REPO, 'levels/global/terrasses.json')) < 150000)

# ------------------------------------------------------------------ the game
SETUP = """(() => { const G = __game, V = G.drone.pos.constructor, S = G.city.col.S; G.setPlay('libre'); G.startGame(); G.settings.weather = true; G.setQuality('high', true); G.setAmbiance('%s'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  T.gy = (x, z) => G.world.groundAt(x, z);
  T.cam = (x, z, h, lx, lz, lh, fov) => { const d = G.drone, gy = T.gy(lx, lz), L = new V(lx, gy + lh / S, lz), P = new V(x, gy + h / S, z); G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 60; d.state = 'fly'; d.landed = false; d.group.visible = false; };
  T.step = (n = 6) => { for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } };
  T.shot = async (n = 5) => { for (let k = 0; k < 1; k++) { G.updateFacadeLod(1); for (let w = 0; w < 40 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } T.step(n); return G.canvas.toDataURL('image/jpeg', 0.9); };
  T.settle = async () => { let last = -1, same = 0; for (let k = 0; k < 300 && same < 4; k++) { T.step(1); await new Promise((r) => setTimeout(r, 25)); const m = G.terr.made + G.terr.freed * 1000 + (G.terr.tiles ? 1e6 : 0) + G.terr.stalls * 1e7; same = m === last && (G.terr.tiles || G.TERR.off) ? same + 1 : 0; last = m; } return G.terr.live; };
  T.read = () => { const R = G.terr, out = { tables: 0, inst: 0, bad: 0, worst: 0, par: 0, tiles: 0, open: R.open }; if (!R.tiles) return out;
    for (const tl of R.tiles) { if (!tl.g) continue; out.tiles++; out.tables += tl.n; for (const m of tl.g.children) { const a = m.instanceMatrix.array; if (m.userData.par) out.par += m.count; for (let i = 0; i < m.count; i++) { const x = m.position.x + a[i * 16 + 12], y = m.position.y + a[i * 16 + 13], z = m.position.z + a[i * 16 + 14], e = Math.abs(y - G.world.groundAt(x, z)) * S; out.inst++; if (e > 0.05) out.bad++; if (e > out.worst) out.worst = e; } } }
    out.worst = +out.worst.toFixed(3); return out; };
  T.info = () => { const I = G.renderer.info; I.autoReset = false; I.reset(); T.t += 33; G.frame(T.t); const r = { calls: I.render.calls, tris: I.render.triangles, geos: I.memory.geometries, tex: I.memory.textures, programs: I.programs.length }; I.autoReset = true; return r; };
  T.busy = () => { const gl = G.renderer.getContext(), t = []; for (let i = 0; i < 120; i++) { const a = performance.now(); T.t += 16; G.frame(T.t); gl.finish(); t.push(performance.now() - a); } t.sort((a, b) => a - b); return { mean: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2), p50: +t[60].toFixed(2), p95: +t[114].toFixed(2) }; };
})()"""
async def open_level(q, sky='jour'):
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + q); await page.wait_for_timeout(4000)
    for n in range(200):
        await page.wait_for_timeout(2500)
        if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks ) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
    await page.evaluate(SETUP % sky)
    print('level', await J("({ id: __game.world.cityId, district: __game.dist.list ? __game.dist.list[__game.dist.cur].id : '', quality: __game.fx.quality })"))
async def save(name):
    d = await page.evaluate("T.shot()"); open('/home/claude/test/k79-%s.jpg' % name, 'wb').write(base64.b64decode(d.split(',')[1]))
async def cam(x, z, h, north=True):                                       # looking down at 50° from h metres; the target on the ground
    back = h / math.tan(math.radians(50)) / 4
    await page.evaluate("T.cam(%f, %f, %f, %f, %f, 0.6, 62)" % (x, z + back, h, x, z))
async def toggle(on):
    await page.evaluate("__game.TERR.off = %s" % ('false' if on else 'true')); return await page.evaluate("T.settle()")
# game units (level axes of Marseille global)
VIEWS = { 'quai-du-port': (-140, 50), 'rive-neuve': (-104, 128), 'estienne-d-orves': (-80, 140), 'cours-julien': (97, 123), 'la-plaine': (151, 91), 'panier': (-231, -49), 'castellane': (111, 326) }
SIX = ('quai-du-port', 'cours-julien', 'la-plaine', 'estienne-d-orves')
if os.environ.get('VIEWS'): VIEWS = {k: v for k, v in VIEWS.items() if k in os.environ['VIEWS'].split(',')}
def nearest_terrace(x, z, tier=None):                                     # the terrace nearest a point (game units): its first table, the wall's outward normal
    best = None
    for t in TJ['t']:
        if len(t[5]) < 8 or (tier is not None and t[3] != tier): continue
        tx, tz = (t[0] + t[5][0]) / 40, (t[1] + t[5][1]) / 40; d = math.hypot(tx - x, tz - z)
        if best is None or d < best[0]: best = (d, tx, tz, math.sin(math.radians(t[2])), math.cos(math.radians(t[2])))
    return best[1:]
async def cam_at(tx, tz, nx, nz, h):                                      # from the open side of a terrace, h metres up, looking down at 50° at it
    back = h / math.tan(math.radians(50)) / 4
    await page.evaluate("T.cam(%f, %f, %f, %f, %f, 0.6, 62)" % (tx + nx * back, tz + nz * back, h, tx, tz))
async def cam6(tx, tz, nx, nz):                                           # 6 m up, 12 m out and 6 m along the wall
    await page.evaluate("T.cam(%f, %f, 6, %f, %f, 1, 62)" % (tx + nx * 3 - nz * 1.5, tz + nz * 3 + nx * 1.5, tx, tz))

if PART in ('all', 'game'):
    await open_level('lieu=vieux-port')
    n0 = await J("({ n: __game.terr.n, ms: __game.terr.ms })"); print('engine', n0)
    for name, (vx, vz) in VIEWS.items():
        await cam(vx, vz, 40); live = await page.evaluate("T.settle()"); r = await J("T.read()"); print('view', name, 'tiles', live, r)
        check('game %s: tables drawn' % name, r['tables'] > 0 and r['inst'] >= r['tables'], r['tables'])
        check('game %s: every instance on the ground (5 cm)' % name, r['bad'] == 0, 'worst %.3f m' % r['worst'])
        if STILLS:
            cx, cz, nx, nz = nearest_terrace(vx, vz, 0)
            for sky in (['jour', 'doree'] if name in ('quai-du-port', 'cours-julien') else ['jour']):
                await page.evaluate("__game.setAmbiance('%s')" % sky)
                for on in (False, True):
                    await toggle(on); await cam_at(cx, cz, nx, nz, 40); await page.evaluate("T.settle()"); await save('%s-40m-%s-%s' % (name, sky, 'avec' if on else 'sans'))
                    if sky == 'jour' and name in SIX: await cam6(cx, cz, nx, nz); await page.evaluate("T.settle()"); await save('%s-6m-%s-%s' % (name, sky, 'avec' if on else 'sans'))
            if name == 'quai-du-port':
                await page.evaluate("__game.setAmbiance('nuit')"); await cam_at(cx, cz, nx, nz, 40); await page.evaluate("T.step(40)"); await page.evaluate("T.settle()"); r = await J("T.read()"); check('game: parasols folded at night', r['open'] is False, r)
                await save('%s-40m-nuit-avec' % name); await cam6(cx, cz, nx, nz); await save('%s-6m-nuit-avec' % name)
                await page.evaluate("__game.setAmbiance('mistral')"); await page.evaluate("T.step(20)"); await page.evaluate("T.settle()"); check('game: parasols folded in the mistral', (await J("T.read()"))['open'] is False)
                await page.evaluate("__game.setAmbiance('jour')"); await page.evaluate("T.step(20)"); await page.evaluate("T.settle()"); check('game: parasols open by day', (await J("T.read()"))['open'] is True)
            await page.evaluate("__game.setAmbiance('jour')")
    # tier B hidden
    await cam(-104, 128, 40); await page.evaluate("T.settle()"); a = (await J("T.read()"))['tables']; await page.evaluate("__game.TERR.guess = false; __game.terrLeave(); __game.terr.key = ''"); await page.evaluate("T.settle()"); b = (await J("T.read()"))['tables']
    check('game: TERR.guess = false hides tier B', 0 < b < a, '%d -> %d tables' % (a, b)); await page.evaluate("__game.TERR.guess = true; __game.terrLeave(); __game.terr.key = ''")
    # low quality and from high up: nothing
    await page.evaluate("__game.setQuality('low', true)"); await page.evaluate("T.step(12)"); check('game: nothing in « low »', await page.evaluate("__game.terr.live") == 0); await page.evaluate("__game.setQuality('high', true)")
    await page.evaluate("T.cam(-104, 130, 320, -104, 128, 0.6, 62)"); await page.evaluate("T.settle()"); check('game: hidden from 320 m up', await page.evaluate("__game.terr.root && __game.terr.root.visible") is False)
    # an outer district: the place with most tables outside the centre
    cells = collections.Counter()
    for t in TJ['t']:
        x, z = t[0] / 40, t[1] / 40
        if not ((-300 < x < 300 and -412.5 < z < 412.5) or (300 <= x < 412.5 and -262.5 < z < -112.5) or (-412.5 < x <= -300 and -412.5 < z < 200)): cells[(round(x / 30), round(z / 30))] += len(t[5]) // 2
    (gx, gz), nb = cells.most_common(1)[0]; ox, oz, onx, onz = nearest_terrace(gx * 30, gz * 30)
    await open_level('niveau=global&d=%.1f,%.1f' % (ox, oz)); await cam(ox, oz, 40); await page.evaluate("T.settle()"); r = await J("T.read()"); print('view outer', (ox, oz), nb, 'tables in its cell', r, await J("__game.dist.list[__game.dist.cur].id"))
    check('game outer district: tables drawn on the ground', r['tables'] > 0 and r['bad'] == 0, r)
    if STILLS:
        for on in (False, True):
            await toggle(on); await cam_at(ox, oz, onx, onz, 40); await page.evaluate("T.settle()"); await save('exterieur-40m-jour-%s' % ('avec' if on else 'sans'))
            await cam6(ox, oz, onx, onz); await page.evaluate("T.settle()"); await save('exterieur-6m-jour-%s' % ('avec' if on else 'sans'))

# ------------------------------------------------------------------ the stills asked for the review: fixed cameras, the same with and without
if PART == 'stills':
    # name: target x, z (game units), the way the camera looks (degrees, 0 = towards +z south, 90 = towards +x east), market day forced or not
    CAMS = { 'rive-neuve': (-163, 141.5, 6, 0), 'estienne-d-orves': (-125, 131, 109, 0), 'place-aux-huiles': (-137, 152, 289, 0), 'cours-julien': (104, 115, 106, 0),
             'la-plaine-marche': (158, 88, 60, 1), 'noailles-capucins': (27.6, 36.9, 0, 1), 'place-de-lenche': (-263, 9.5, 180, 0), 'prado-castellane': (131.5, 360, 70, 1), 'quai-des-belges': (-95.8, 77.5, 270, 1) }
    if os.environ.get('CAMS'): CAMS = {k: v for k, v in CAMS.items() if k in os.environ['CAMS'].split(',')}
    SKIES = os.environ.get('SKIES', 'jour,doree').split(',')
    await open_level('lieu=vieux-port')
    async def look(c, h):                                                  # the bearing asked for, or the nearest one from which nothing stands between the camera and the place
        x, z, deg, mk = c; back = (h / math.tan(math.radians(50)) if h > 12 else 17) / 4
        return await page.evaluate("""(() => { const G = __game, S = G.city.col.S, x = %f, z = %f, h = %f, back = %f, lh = %f; let pick = %f;
          for (const d of [0, 20, -20, 40, -40, 60, -60, 90, -90, 120, -120, 150, -150, 180]) { const a = (%f + d) * Math.PI / 180, cx = x - Math.sin(a) * back, cz = z - Math.cos(a) * back, g = T.gy(x, z); let ok = true;
            for (const k of [0, 0.2, 0.4, 0.6, 0.8]) { const px = cx + (x - cx) * k, pz = cz + (z - cz) * k, y = g + (h + (lh - h) * k) / S; if (G.citySurf(px, pz) > y - 1.5 / S) ok = false; }
            if (ok) { pick = %f + d; break; } }
          const a = pick * Math.PI / 180; T.cam(x - Math.sin(a) * back, z - Math.cos(a) * back, h, x, z, lh, 62); return pick; })()""" % (x, z, h, back, 0.6 if h > 12 else 1.0, deg, deg, deg))
    for name, c in CAMS.items():
        await page.evaluate("__game.terr.force = %s" % ('{ day: 2, hour: 10, reel: false }' if c[3] else 'null'))
        await look(c, 30); await toggle(True); await page.evaluate("T.step(20)"); await page.evaluate("T.settle()")
        for sky in SKIES:
            await page.evaluate("__game.setAmbiance('%s')" % sky); await page.evaluate("T.step(30)")
            for h in ((30, 8) if sky == 'jour' else (30,)):
                for on in (False, True):
                    await toggle(on); await look(c, h); await page.evaluate("T.step(8)"); await page.evaluate("T.settle()"); await save('%s-%dm-%s-%s' % (name, h, sky, 'avec' if on else 'sans'))
        print('stills', name, await J("({ live: __game.terr.live, drawn: __game.terr.drawn, stalls: __game.terr.stalls, district: __game.dist.list[__game.dist.cur].id })"), flush=True)
        if name == os.environ.get('NIGHT', 'estienne-d-orves'):
            await page.evaluate("__game.setAmbiance('nuit')"); await page.evaluate("T.step(40)")
            for h in (30, 8): await look(c, h); await page.evaluate("T.step(8)"); await page.evaluate("T.settle()"); await save('%s-%dm-nuit-avec' % (name, h))
        await page.evaluate("__game.setAmbiance('jour')")
    await page.evaluate("__game.terr.force = null")


if PART in ('all', 'marches'):
    await open_level('lieu=vieux-port'); await cam(-83, 76, 40); await page.evaluate("T.settle()")
    hot0 = await page.evaluate("__game.VIE_HOT ? __game.VIE_HOT.length - __game.terr.markets.filter((m) => m.on).length : -1")      # without the markets open as the page came up (today's)
    async def state(day, hour, sky, reel=False):
        await page.evaluate("__game.setAmbiance('%s'); __game.terr.force = { day: %d, hour: %f, reel: %s }" % (sky, day, hour, 'true' if reel else 'false')); await page.evaluate("T.step(30)"); await page.evaluate("T.settle()")
        return await J("({ on: __game.terr.markets.filter((m) => m.on).map((m) => m.key).sort(), stalls: __game.terr.stalls })")
    s = await state(2, 10, 'jour'); print('Tuesday 10 h, jour', s); check('markets: Tuesday morning', set(s['on']) >= {'poissons', 'plaine', 'castellane-impair', 'castellane-pair', 'capucins', 'stalingrad'} and 'fleurs' not in s['on'], s['on'])
    check('markets: the fish market is built near the camera', s['stalls'] > 0, s['stalls'])
    m = await J("(() => { const G = __game, S = G.city.col.S, o = { n: 0, bad: 0, worst: 0 }; for (const m of G.terr.markets) { if (!m.g) continue; const P = m.g.geometry.attributes.position.array, nv = G.terr.geo.stall.attributes.position.count; for (let s = 0; s < m.d.length / 2; s++) { let lo = 1e9; for (let v = 0; v < nv; v++) lo = Math.min(lo, P[(s * nv + v) * 3 + 1]); const e = Math.abs(lo + m.g.position.y - G.world.groundAt(m.d[s * 2], m.d[s * 2 + 1])) * S; o.n++; if (e > 0.05) o.bad++; o.worst = Math.max(o.worst, e); } } return o; })()")
    check('markets: stalls on the ground (5 cm)', m['n'] > 0 and m['bad'] == 0, m)
    if hot0 >= 0: check('markets: one VIE_HOT entry a market open', await page.evaluate("__game.VIE_HOT.length") == hot0 + len(s['on']), (hot0, len(s['on'])))
    if STILLS:
        fx, fz = [(mk[1] / 40, mk[2] / 40) for mk in TJ['m'] if mk[0] == 'poissons'][0]
        await cam(fx, fz, 40); await page.evaluate("T.settle()"); await save('marche-poissons-40m'); await page.evaluate("T.cam(%f, %f, 7, %f, %f, 1.2, 62)" % (fx + 3, fz + 5, fx, fz)); await save('marche-poissons-6m')
        for key in ('plaine', 'capucins', 'castellane-impair'):
            px, pz = [(mk[1] / 40, mk[2] / 40) for mk in TJ['m'] if mk[0] == key][0]; await cam(px, pz, 60); await page.evaluate("T.settle()"); await save('marche-%s-60m' % key)
            await page.evaluate("T.cam(%f, %f, 7, %f, %f, 1.2, 62)" % (px + 3, pz + 5, px, pz)); await page.evaluate("T.settle()"); await save('marche-%s-6m' % key)
        await cam(-83, 76, 40)
    s = await state(0, 10, 'jour'); print('Sunday 10 h', s); check('markets: Sunday, the fish market only', s['on'] == ['poissons'], s['on'])
    s = await state(3, 9, 'aube'); check('markets: Wednesday, the flower market', 'fleurs' in s['on'] and 'plaine' not in s['on'], s['on'])
    s = await state(2, 10, 'doree'); check('markets: golden hour, only the one open till the evening', s['on'] == ['capucins'], s['on'])
    s = await state(2, 15, 'jour', True); check('markets: real hour 15 h, only the Capucins', s['on'] == ['capucins'], s['on'])
    s = await state(2, 10, 'orage'); check('markets: none in the storm', s['on'] == [], s['on'])
    s = await state(2, 10, 'nuit'); check('markets: none at night', s['on'] == [] and s['stalls'] == 0, s)
    if hot0 >= 0: check('markets: VIE_HOT as before', await page.evaluate("__game.VIE_HOT.length") == hot0)
    await page.evaluate("__game.terr.force = null; __game.setAmbiance('jour')"); await page.evaluate("T.step(10)"); print('today in Marseille', await J("__game.terr.now"), await J("__game.terr.markets.filter((m) => m.on).map((m) => m.key)"))

if PART == 'tuto':
    await open_level('lieu=vieux-port'); await cam(-90, 141, 30); await page.evaluate("T.settle()"); await save('tuto-cercle-30m')
    print('tables within 12 m of the circle', await J("(() => { const R = __game.terr; let n = 0, near = 1e9; for (const tl of R.tiles) for (let q = 0; q < tl.n; q++) { const d = Math.hypot(tl.d[q * 6] + 90, tl.d[q * 6 + 1] - 141) * 4; if (d < 12) n++; near = Math.min(near, d); } return { n, nearest: +near.toFixed(1) }; })()"))

if PART == 'perf':
    print('load average', os.getloadavg())
    await open_level('lieu=vieux-port&terrasses=0'); await cam(-104, 128, 40); await page.evaluate("T.step(60)"); await page.wait_for_timeout(1500); await page.evaluate("T.step(30)")
    base = await J("T.info()"); print('without (never loaded)', base, 'fetched', await page.evaluate("!!__game.terr.data || __game.terr.loading"))
    await page.evaluate("__game.TERR.perFrame = 0; __game.TERR.off = false")
    for k in range(40):
        await page.evaluate("T.step(4)"); await page.wait_for_timeout(150)
        if await page.evaluate("!!__game.terr.tiles"): break
    await page.wait_for_timeout(1500); await page.evaluate("T.step(20)"); p1 = await J("T.info()"); print('file loaded, programs compiled, no tile yet', p1, await J("__game.terr.ms"), await J("__game.terr.n"))
    await page.evaluate("__game.TERR.perFrame = 2"); await page.evaluate("T.settle()"); await page.evaluate("T.step(30)"); p2 = await J("T.info()"); print('tiles made and drawn', p2, await J("({ live: __game.terr.live, drawn: __game.terr.drawn, ms: __game.terr.ms })"))
    check('perf: no program appears with the first tiles', p2['programs'] <= p1['programs'], '%d -> %d (%d before the file)' % (p1['programs'], p2['programs'], base['programs']))
    for name, (vx, vz) in (('rive-neuve', (-104, 128)), ('cours-julien', (97, 123)), ('quai-du-port', (-140, 50))):
        await cam(vx, vz, 40); await toggle(True); await page.evaluate("T.step(40)")
        for r in range(3):
            res = {}
            for on in (False, True):
                await toggle(on); await page.evaluate("T.step(20)"); res[on] = (await J("T.busy()"), await J("T.info()"))
            print('A/B %s pass %d load %.1f | without %s %s | with %s %s | +calls %d +tris %d +p50 %.2f ms' % (name, r, os.getloadavg()[0], res[False][0], {k: res[False][1][k] for k in ('calls', 'tris')}, res[True][0], {k: res[True][1][k] for k in ('calls', 'tris')}, res[True][1]['calls'] - res[False][1]['calls'], res[True][1]['tris'] - res[False][1]['tris'], res[True][0]['p50'] - res[False][0]['p50']))
        print('  live', await J("({ live: __game.terr.live, drawn: __game.terr.drawn })"))
    # a real-time flight Vieux-Port -> cours Julien, 30 m up, 45 s, the page's own loop
    await toggle(True); await page.evaluate("__game.terrLeave(); __game.terr.key = ''; __game.terr.ms.tile = 0; __game.terr.made = 0; __game.terr.freed = 0")
    fl = await J("""new Promise((res) => { const G = __game, R = G.terr, t0 = performance.now(), D = 45000, lt = []; let po = null; try { po = new PerformanceObserver((l) => { for (const e of l.getEntries()) lt.push(Math.round(e.duration)); }); po.observe({ entryTypes: ['longtask'] }); } catch {}
      G.TERR.prof = true; R.ms.n = 0; R.ms.sum = 0; R.ms.max = 0; let frames = 0;
      const f = () => { const k = Math.min(1, (performance.now() - t0) / D), x = -104 + (97 + 104) * k, z = 128 + (123 - 128) * k; T.cam(x, z + 6, 30, x + 4, z, 0.6, 62); frames++; if (k < 1) requestAnimationFrame(f); else { G.TERR.prof = false; if (po) po.disconnect(); res({ frames, calls: R.ms.n, mean: +(R.ms.sum / R.ms.n).toFixed(4), max: +R.ms.max.toFixed(2), tile: +R.ms.tile.toFixed(2), made: R.made, freed: R.freed, live: R.live, longtasks: lt.length, worstTask: Math.max(0, ...lt) }); } };
      requestAnimationFrame(f); })""")
    print('flight Vieux-Port -> cours Julien (45 s, 800 m, real time)', fl, 'load', os.getloadavg())
    check('perf: terrFrame mean under 0.05 ms', fl['mean'] < 0.05, fl['mean']); check('perf: terrFrame maximum under 4 ms', fl['max'] < 4, fl['max'])
    # flying away: nothing kept
    await cam(97, 123, 40); await page.evaluate("T.settle()"); g1 = await J("T.info()"); await page.evaluate("T.cam(-200, 300, 40, -200, 290, 0.6, 62)"); await page.evaluate("T.settle()"); await page.evaluate("T.step(10)"); g2 = await J("T.info()"); lv = await page.evaluate("__game.terr.live")
    await toggle(False); await page.evaluate("T.step(10)"); g3 = await J("T.info()"); print('geometries: at the cours Julien', g1['geos'], '600 m away', g2['geos'], 'live', lv, 'turned off', g3['geos'], '| before the file', base['geos'])
    check('perf: tiles freed after flying away', lv == 0 or g2['geos'] <= g1['geos'], lv)

print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
print('K79', 'PASS' if all(OKS) else 'FAIL', '%d checks' % len(OKS))
