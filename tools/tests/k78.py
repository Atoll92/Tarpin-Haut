# What stands on the roofs (4 December 2026, game-src/58-toits-cheminees-lidar.js, data by tools/pipeline/toits/mktoits.py): chimney stacks and
# roof housings of Marseille global.
#   PART=check (default)  opens ?lieu=panier (the centre: Panier, Vieux-Port, Castellane, Cours Julien are all in it), ?lieu=pointe-rouge and
#                         ?lieu=goudes; reads city.toits; reads every instance back from the meshes of the active district and checks: inside
#                         a footprint, a stack's top 0.05 to 3.2 m over the roof under it (citySurf: neither buried nor afloat), a housing's
#                         base on its roof (0.35 m) and its top above it, none on a building a model replaces or 40-colin.js dresses
#                         (landmarks.hide / open / ndg.hide, TOIT.skip: the Bourse, the Opéra, the Vieille Charité, the Cité radieuse…);
#                         TOIT.live equals the instanced meshes in the scene. Les Goudes has none (its photograph is 0.78 m a pixel): said, not failed.
#                         Then a contact sheet k78-planche.jpg: 40 random stacks of the centre on the pack's own photograph.
#   PART=shots            stills without (the objects hidden on the same page) and with them, same cameras: k78-<view>-<sky>-{sans,avec}.jpg
#                         (30 m and 8 m over the roofs; jour, doree, the Panier by nuit) and the draw calls and triangles of each.
#                         VIEWS=panier,prado and SKY=jour,doree choose.
#   PART=prog             the objects hidden since the load, then shown over the Panier: no shader program may appear (compiled with the district).
#   PART=perf             (SKIP=frames: only the second half) three roof views of the centre, the objects shown and hidden in turn on the same page (three rounds): a frame drawn
#                         and waited for (gl.finish, 120 frames), draw calls, triangles; then a neighbour's build in slices (FROM=lieu=cite-radieuse,
#                         TO=global-sud: dist.built and city.toits[id]: ms, slices, worst) with the objects and with ?toits=0, twice; then the
#                         districts dropped (a jump to FAR=global-n1): TOIT.live against the meshes left in the scene, renderer.info.memory.
# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k78.py
import json, os, base64, math, random, pathlib, gzip, struct, io
PART = os.environ.get('PART', 'check')
import functools, builtins
print = functools.partial(builtins.print, flush=True)                              # a run that is killed still leaves what it had found
async def J(js, sec=120):                                                  # never waits for ever on a promise of the page that does not settle
    try: v = await asyncio.wait_for(page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"), sec)
    except asyncio.TimeoutError: print('TIMEOUT after %d s in' % sec, js[:140]); raise
    return json.loads(v) if v else None
async def ready():
    for n in range(200):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col && __game.city.data) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return n
async def open_(q, sky='jour', quality='high', force=True):      # force=False: the quality and the sky the page chose (setQuality makes every program compile again)
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + q, timeout=180000); await ready()
    await page.evaluate("""(() => { const G = __game, V = G.drone.pos.constructor; G.setPlay('libre'); G.startGame(); G.QUALITY.high.samples = 0; G.settings.weather = true; %s window.T = { t: 1e7 }; G.settings.cam = 'chase';
      const S = () => G.city.col.S;
      T.gy = (x, z) => { try { const y = G.citySurf(x, z); return Number.isFinite(y) ? y : 0; } catch { return 0; } };
      T.over = (x, z) => { let m = -1e9; for (const [dx, dz] of [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) m = Math.max(m, T.gy(x + dx, z + dz)); return m; };
      T.cam = (x, z, h, lx, lz, lh, fov, top) => { const d = G.drone, L = new V(lx, T.gy(lx, lz) + lh / S(), lz), P = new V(x, (top ? Math.max(T.over(x, z), T.gy(lx, lz)) : T.over(x, z)) + h / S(), z); /* top: over the roof looked at when that is the higher one (a tower block seen from beside it) */ G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 60; d.state = 'fly'; d.landed = false; d.group.visible = false; };
      T.frames = (n) => { for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } };
      T.shot = async (n = 8) => { for (let k = 0; k < 3; k++) { G.updateFacadeLod(1); for (let w = 0; w < 60 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } T.frames(n); const I = G.renderer.info; I.autoReset = false; I.reset(); T.frames(1); const r = { calls: I.render.calls, tris: I.render.triangles }; I.autoReset = true; return { r, img: G.canvas.toDataURL('image/jpeg', 0.9) }; };
      T.groups = () => { const a = []; G.scene.traverse((o) => { if (o.name === 'toits') a.push(o); }); return a; };
      T.show = (v) => { for (const g of T.groups()) g.visible = v; };
      T.meshes = () => T.groups().reduce((s, g) => s + g.children.length, 0);
      T.time = (n = 120) => { const gl = G.renderer.getContext(), t = []; for (let i = 0; i < n; i++) { T.t += 16; const a = performance.now(); G.frame(T.t); gl.finish(); t.push(performance.now() - a); } t.sort((a, b) => a - b); const I = G.renderer.info; I.autoReset = false; I.reset(); T.frames(1); const r = { mean: +(t.reduce((s, v) => s + v, 0) / n).toFixed(2), p50: +t[n >> 1].toFixed(2), p95: +t[Math.floor(n * 0.95)].toFixed(2), calls: I.render.calls, tris: I.render.triangles }; I.autoReset = true; return r; };
      /* every instance of the active district, read back from its meshes and checked against the roof */
      T.read = () => { const C = G.city.col, Sc = C.S, o = G.city.off, D = G.city.data, LM = D.head.landmarks || {}, id = D.head.id, bad = new Set([...(LM.hide || []), ...(LM.open || []), ...((LM.ndg && LM.ndg.hide) || []), ...(G.TOIT.skip[id] || [])]);
        const out = { id, stacks: 0, boxes: 0, off: 0, buried: 0, afloat: 0, boxBad: 0, onSkip: 0, ex: [], pts: [], ws: [], wb: [] }, M = new G.THREE.Matrix4(), W = new G.THREE.Matrix4();
        for (const g of T.groups()) { let p = g; while (p && p !== G.city.group) p = p.parent; if (!p) continue; g.updateWorldMatrix(true, true);
          for (const m of g.children) { const isS = m.geometry === G.TOIT.geo.stack;
            for (let j = 0; j < m.count; j++) { m.getMatrixAt(j, M); W.multiplyMatrices(m.matrixWorld, M); const e = W.elements, x = e[12], y = e[13], z = e[14], lx = x - o.x, lz = z - o.z, c = Math.floor((lx + C.hg) / C.cg), r = Math.floor((lz + C.hg) / C.cg), cell = c < 0 || r < 0 || c >= C.n || r >= C.n ? -1 : r * C.n + c, b = cell < 0 ? 0 : C.ids[cell];
              if (isS) out.stacks++; else out.boxes++;
              if (!b) { out.off++; if (out.ex.length < 6) out.ex.push(['off', +lx.toFixed(1), +lz.toFixed(1)]); continue; }
              if (bad.has(b - 1)) out.onSkip++;
              const surf = G.citySurf(x, z);
              if (isS) { const d = (y - surf) * Sc; if (d < 0.05) { out.buried++; if (out.ex.length < 6) out.ex.push(['buried', +lx.toFixed(1), +lz.toFixed(1), +d.toFixed(2)]); } else if (d > 3.2) { out.afloat++; if (out.ex.length < 6) out.ex.push(['afloat', +lx.toFixed(1), +lz.toFixed(1), +d.toFixed(2)]); } out.pts.push([+(lx * Sc).toFixed(1), +(lz * Sc).toFixed(1)]); out.ws.push(x, z); }
              else { const base = (y - surf) * Sc + 0.3, top = base + e[5] * Sc - 0.3; out.wb.push(x, z); if (Math.abs(base) > 0.35 || top < 1) { out.boxBad++; if (out.ex.length < 6) out.ex.push(['box', +lx.toFixed(1), +lz.toFixed(1), +base.toFixed(2), +top.toFixed(2)]); } } } } }
        return out; };
      /* where to look near a place: the 40 m cell with the most objects of a kind within R metres (the same place whenever the data is the same) */
      T.best = (x, z, R, kind) => { const r = T.rd || (T.rd = T.read()), P = kind === 'box' ? r.wb : r.ws, Sc = S(), cell = 40 / Sc, m = new Map(); let bk = null, bn = 0;
        for (let i = 0; i < P.length; i += 2) { if (Math.hypot(P[i] - x, P[i + 1] - z) * Sc > R) continue; const k = Math.floor(P[i] / cell) + ',' + Math.floor(P[i + 1] / cell), e = m.get(k) || [0, 0, 0]; e[0]++; e[1] += P[i]; e[2] += P[i + 1]; m.set(k, e); if (e[0] > bn) { bn = e[0]; bk = e; } }
        return bk ? [bk[1] / bk[0], bk[2] / bk[0], bn] : [x, z, 0]; }; })()""" % ("G.setQuality('%s', true); G.setAmbiance('%s');" % (quality, sky) if force else ''))
    await page.wait_for_timeout(1500)
def save(name, d): open('/home/claude/test/%s.jpg' % name, 'wb').write(base64.b64decode(d.split(',')[1]))
ok = True
# the views: [name, x, z, h over the roofs under the camera, lx, lz, lh, fov] in game units of Marseille global
PLACES = {'panier': (-230.9, -49), 'canebiere': (6.8, 23.1), 'vieux-port': (-98, 60), 'castellane': (111.4, 325.8), 'cours-julien': (97.2, 123.2)}
def views(x, z): return [['30', x - 6, z + 8, 30, x, z, 1, 62], ['8', x - 3, z + 4, 8, x, z, 1, 62]]      # 40 m and 20 m from the spot looked at, 30 m and 8 m over the roofs under the camera

if PART == 'check':
    for q in ('lieu=panier', 'lieu=pointe-rouge', 'lieu=goudes'):
        await open_(q)
        rec = await J("__game.city.toits || {}"); r = await J("(() => { const r = T.read(); r.n = r.pts.length; return r; })()"); live = await J("({ live: __game.TOIT.live, meshes: T.meshes(), groups: T.groups().length })")
        mine = rec.get(r['id']); pts = r.pop('pts')
        print(q, r['id'], 'record', mine); print('   read back', r, live)
        if q == 'lieu=goudes':
            if r['stacks'] or r['boxes']: print('   (unexpected objects at Les Goudes)')
            else: print('   Les Goudes: none (photograph too coarse for the tool), as expected')
        else:
            if not mine or mine['stacks'] <= 0 or r['stacks'] != mine['stacks'] or r['boxes'] != mine['boxes']: ok = False; print('   FAIL counts')
        if r['off'] or r['buried'] or r['afloat'] or r['boxBad'] or r['onSkip']: ok = False; print('   FAIL placement')
        if live['live'] != live['meshes']: ok = False; print('   FAIL live')
        if q == 'lieu=panier':
            # the contact sheet: 40 random stacks on the pack's own photograph
            from PIL import Image, ImageDraw
            Image.MAX_IMAGE_PIXELS = None
            lv = pathlib.Path('/home/claude/test').parent / 'drone' / 'levels' / 'global'; m = json.load(open(lv / 'city.pack.parts.json'))
            raw = gzip.decompress(b''.join(open(lv / p['file'], 'rb').read() for p in m['parts'])); hl = struct.unpack('<I', raw[:4])[0]; h = json.loads(raw[4:4 + hl]); part = {k: (o, l) for k, o, l in h['index']}
            o, l = part['ortho']; im = Image.open(io.BytesIO(raw[4 + hl + o:4 + hl + o + l])); half = h['half']; mpp = 2 * half / im.size[0]
            random.seed(78); sel = random.sample(pts, 40); sh = Image.new('RGB', (8 * 244, 5 * 244), 'white'); R = 7 / mpp
            for i, (x, z) in enumerate(sel):
                cx, cy = (x + half) / mpp, (z + half) / mpp; cr = im.crop((int(cx - R), int(cy - R), int(cx + R), int(cy + R))).resize((240, 240), Image.BICUBIC); ImageDraw.Draw(cr).ellipse((120 - 16, 120 - 16, 120 + 16, 120 + 16), outline=(255, 0, 0))
                sh.paste(cr, ((i % 8) * 244, (i // 8) * 244))
            sh.save('/home/claude/test/k78-planche.jpg', quality=88); print('   contact sheet: k78-planche.jpg (40 of %d stacks, 14 m crops)' % len(pts))

if PART == 'shots':
    only = os.environ.get('VIEWS'); skies = os.environ.get('SKY')
    for q, places in (('lieu=panier', PLACES), ('lieu=pointe-rouge', {'pointe-rouge': (-175, 1490)}), ('niveau=global&d=420,640', {'prado': (420, 640)})):
        if only and not any(pl in only.split(',') for pl in places): continue
        await open_(q)
        for sky in (skies.split(',') if skies else ('jour', 'doree', 'nuit') if q == 'lieu=panier' else ('jour',)):
            await page.evaluate("__game.setAmbiance('%s')" % sky)
            for pl, (x, z) in places.items():
                if only and pl not in only.split(','): continue
                if sky == 'nuit' and pl != 'panier': continue
                bx, bz, bn = await J("T.best(%f, %f, %d, '%s')" % (x, z, 400 if pl == 'pointe-rouge' else 160, 'box' if pl == 'prado' else 'stack')); print('view', pl, 'looks at', round(bx, 1), round(bz, 1), 'where', bn, 'objects stand within 40 m')
                for v in views(bx, bz):
                    await page.evaluate("T.cam(%f, %f, %f, %f, %f, %f, %f, %d)" % (*v[1:], pl == 'prado')); await page.evaluate("T.shot(6)")
                    for tag, on in (('sans', 'false'), ('avec', 'true')):      # the same page, the same camera: the objects hidden, then shown
                        await page.evaluate("T.show(%s)" % on); d = await J("T.shot()")
                        save('k78-%s-%s-%s-%s' % (pl, v[0], sky, tag), d['img']); print('shot', pl, v[0], sky, tag, d['r'])

if PART == 'perf':
    if os.environ.get('SKIP') != 'frames': await open_('lieu=panier')
    for rnd in range(0 if os.environ.get('SKIP') == 'frames' else 3):
        for pl in ('panier', 'vieux-port', 'castellane'):
            v = views(*PLACES[pl])[0]; await page.evaluate("T.cam(%f, %f, %f, %f, %f, %f, %f)" % tuple(v[1:])); await page.evaluate("T.frames(30)")
            a = await J("(T.show(true), T.frames(10), T.time())"); b = await J("(T.show(false), T.frames(10), T.time())"); await page.evaluate("T.show(true)")
            print('frame', rnd, pl, 'with', a, 'without', b, '| calls +%d, tris +%d, mean %+.2f ms, p50 %+.2f ms' % (a['calls'] - b['calls'], a['tris'] - b['tris'], a['mean'] - b['mean'], a['p50'] - b['p50']))
    if os.environ.get('SKIP') != 'frames': print('centre record', await J("__game.city.toits"))
    # a neighbour built in slices, with the objects and with ?toits=0, in turn: from the Cité radieuse (global-s3) the craft is held just short of
    # Prado · Vélodrome (global-sud, the outer district with the most objects) until the game has built it; then a jump to Arenc: both are dropped
    FROM, TO, FAR = os.environ.get('FROM', 'lieu=cite-radieuse'), os.environ.get('TO', 'global-sud'), os.environ.get('FAR', 'global-n1')
    for extra in ('', '&toits=0', '', '&toits=0'):
        await open_(FROM + extra); built = None
        hold = """(() => { const G = __game, L = G.dist.list, t = L.find((d) => d.id === '%s'), d = G.drone, b = t.box; if (!window.HOLD) { const x = Math.min(Math.max(d.pos.x, b[0]), b[2]), z = Math.min(Math.max(d.pos.z, b[1]), b[3]), l = Math.hypot(d.pos.x - x, d.pos.z - z) || 1; window.HOLD = [x + (d.pos.x - x) / l * 8, z + (d.pos.z - z) / l * 8]; }
          d.pos.x = HOLD[0]; d.pos.z = HOLD[1]; d.pos.y = Math.max(G.world.groundAt(d.pos.x, d.pos.z), 0) + 40 / G.city.col.S; d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; return G.dist.built; })()""" % TO
        for k in range(240):
            b = await J(hold, 30); await page.wait_for_timeout(500)
            if k % 40 == 39: print('   holding', k, await J("({ pos: [+__game.drone.pos.x.toFixed(1), +__game.drone.pos.z.toFixed(1)], state: __game.game.state, here: __game.dist.list.filter((d) => d.state || d.loading).map((d) => d.id), job: !!__game.dist.job })", 30))
            if b and b.get('id') == TO: built = b; break
        print('neighbour', TO, 'without the objects' if extra else 'with the objects', built, '| toitGen', (await J("__game.city.toits || {}")).get(TO))
        if not extra:
            far = FAR
            if not built: ok = False; print('   FAIL: the neighbour was not built')
            await page.wait_for_timeout(3000)
            m0 = await J("({ live: __game.TOIT.live, meshes: T.meshes(), groups: T.groups().length, mem: __game.renderer.info.memory, here: __game.dist.list.filter((d) => d.state).map((d) => d.id) })")
            await J("(window.__gj = 'pending', __game.districtGoto(__game.dist.list.findIndex((d) => d.id === '%s')).then(() => { __gj = 'done'; const G = __game, b = G.dist.list[G.dist.cur].box, x = (b[0] + b[2]) / 2, z = (b[1] + b[3]) / 2; G.drone.pos.set(x, Math.max(G.world.groundAt(x, z), 0) + 10, z); }, (e) => { __gj = 'error: ' + e.message; }), 1)" % far, 30)      # not awaited: its promise waits for the district to be staged
            jumped = False
            for k in range(80):
                await page.wait_for_timeout(1500)
                if await page.evaluate("__game.dist.list[__game.dist.cur].id === '%s' && !__game.depart.busy" % far): jumped = True; break
            if not jumped:      # the jump did not come (seen twice on 4 December 2026): the neighbour is dropped directly, as districtUpdate does beyond dist.far
                print('   the jump to', far, 'did not happen (districtGoto:', await J("window.__gj"), '· active', await J("__game.dist.list[__game.dist.cur].id"), '· job', await J("!!__game.dist.job"), '): dropping', TO, 'with districtDrop')
                await J("(() => { const G = __game, d = G.dist.list.find((q) => q.id === '%s'); G.districtDrop(d); d.failed = true; G.districtWalls(); G.districtFar(); return 1; })()" % TO, 30); far = None
            for k in range(20):
                await page.evaluate("(() => { const d = __game.drone; d.state = 'fly'; d.landed = false; d.vel.set(0, 0, 0); d.pos.y = Math.max(__game.world.groundAt(d.pos.x, d.pos.z), 0) + 10; })()"); await page.wait_for_timeout(500)
            m1 = await J("({ live: __game.TOIT.live, meshes: T.meshes(), groups: T.groups().length, mem: __game.renderer.info.memory, here: __game.dist.list.filter((d) => d.state).map((d) => d.id), cur: __game.dist.list[__game.dist.cur].id })")
            print('   before the jump', m0); print('   after the jump to' if far else '   after the drop', far or TO, m1)
            if m1['live'] != m1['meshes'] or TO in m1['here'] or (far and m1['cur'] != far): ok = False; print('   FAIL: instanced meshes alive that are no longer in the scene, or the district was not dropped')
if PART == 'prog':
    # do the objects bring a shader compile the first time they are seen? The page as it loads (no forced quality: that alone makes every program
    # compile again), the craft itself carried over the Panier's roofs in chase view (hidden, its lamp is one light less, another program for
    # every material), the objects hidden until the view has been drawn, then shown: the programs of their material before and after
    await open_('lieu=panier', force=False)
    r = await J("""(() => { const G = __game, R = G.renderer, keys = () => [...(R.properties.get(G.TOIT.mat).programs || new Map()).keys()], k0 = keys();
      T.show(false); const d = G.drone, put = () => { d.pos.set(-244.6, G.citySurf(-244.6, -26.1) + 5, -26.1); d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; };
      for (let i = 0; i < 60; i++) { put(); T.frames(1); } const k1 = keys(), n1 = R.info.programs.length;
      T.show(true); const a = performance.now(); put(); T.frames(1); const first = performance.now() - a; for (let i = 0; i < 20; i++) { put(); T.frames(1); } const k2 = keys();
      const diff = (x, y) => { const A = x.split(','), B = y.split(','), o = []; for (let i = 0; i < Math.max(A.length, B.length); i++) if (A[i] !== B[i]) o.push([i, (A[i] || '').slice(0, 24), (B[i] || '').slice(0, 24)]); return o.slice(0, 8); };
      return { quality: G.fx.quality, stacks: (G.city.toits.global || {}).stacks, shown: T.groups().reduce((s, g) => s + g.children.filter((m) => m.visible).length, 0), droneSeen: d.group.visible,
        atLoad: k0.length, hidden: k1.length, shownAfter: k2.length, all: [n1, R.info.programs.length], first: +first.toFixed(1), newKeys: k2.filter((k) => !k1.includes(k)).map((k) => k1.map((o) => diff(o, k))) }; })()""")
    print('programs', r)
    if r['shownAfter'] != r['hidden'] or not r['shown']: ok = False; print('   FAIL: the objects\' material got a program at first sight (or nothing was shown)')
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
print('PASS' if ok else 'FAIL')
