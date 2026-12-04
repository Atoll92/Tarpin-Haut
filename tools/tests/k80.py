# The leisure module, 60-loisirs.js (4 December 2026): stills of the paragliders, the horses, the surfers, the Grande Roue and the fireworks,
# checks of their state, and the frame time with and without them.
# PART = roue | chevaux | surf | para | feu | canadair | kite | cerf | plonge | train | base | port | perf (default: all but perf), comma-separated; SKY overrides the sky of the day shots; TAG is added to file names.
import json, os, base64
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
PARTS = os.environ.get('PART', 'roue,chevaux,surf,para,feu,canadair,kite,cerf,plonge').split(','); TAG = os.environ.get('TAG', ''); DAY = os.environ.get('SKY', 'jour'); res = {'ok': True}
def check(name, cond, info=''):
    res['ok'] = res['ok'] and bool(cond); print(('PASS ' if cond else 'FAIL ') + name, info, flush=True)
async def open_(lieu, sky):
    try: print('BUILDS', await J("(window.__game && __game.lois && __game.lois.blog) || []"), flush=True)
    except Exception: pass
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?lite=0&lieu=' + lieu); await page.wait_for_timeout(3000)
    for n in range(200):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
    await page.evaluate("""(() => { const G = __game, V = G.drone.pos.constructor; G.setPlay('libre'); G.startGame(); G.settings.weather = true; G.setQuality('high', true); G.setAmbiance('%s'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
      T.cam = (P, L, fov) => { const d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.set(P[0], P[1], P[2]); G.cine.look.set(L[0], L[1], L[2]); G.cine.fov = fov || 50; d.pos.set(L[0], L[1] + 40, L[2]); d.state = 'fly'; d.landed = false; d.group.visible = false; };
      T.run = (n, ms) => { for (let i = 0; i < n; i++) { T.t += ms || 33; G.frame(T.t); } };
      T.w = (x, z, alt) => [x / 4, G.loisY(alt), z / 4];                           // metres of the level and an altitude -> the scene
      T.snap = (f) => { const [P, L, fov] = f(); T.cam(T.w(...P), T.w(...L), fov); G.frame(T.t += 2); G.frame(T.t += 2); return G.canvas.toDataURL('image/jpeg', 0.92); };
      T.shot = () => { G.frame(T.t += 33); G.frame(T.t += 33); return G.canvas.toDataURL('image/jpeg', 0.92); };
      T.fps = () => { const gl = G.renderer.getContext(), px = new Uint8Array(4), t = []; for (let i = 0; i < 140; i++) { const t0 = performance.now(); T.t += 16; G.frame(T.t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i >= 20) t.push(performance.now() - t0); }
        t.sort((a, b) => a - b); return { mean: +(t.reduce((s, v) => s + v, 0) / t.length).toFixed(2), med: +t[t.length >> 1].toFixed(2), p90: +t[Math.floor(t.length * 0.9)].toFixed(2) }; };
      T.time = (n) => { const f = G.loisFrame; let s = 0, mx = 0; for (let i = 0; i < n; i++) { T.t += 16; G.frame(T.t); const t0 = performance.now(); f(0.016); const d = performance.now() - t0; s += d; mx = Math.max(mx, d); } return { mean: +(s / n).toFixed(3), max: +mx.toFixed(2) }; }; })()""" % sky)
    for n in range(40):
        await page.evaluate("T.run(10)"); await page.wait_for_timeout(300)
        if await page.evaluate("!!__game.lois.data"): break
async def snap(name, js):
    img = await page.evaluate("T.snap(() => { %s })" % js); open('/home/claude/test/k80-%s%s.jpg' % (name, TAG), 'wb').write(base64.b64decode(img.split(',')[1])); print('  still', name, flush=True)
async def shot(name, P, L, fov=50, warm=4):
    await page.evaluate("T.cam(%s, %s, %f); T.run(%d)" % (json.dumps(P), json.dumps(L), fov, warm)); img = await page.evaluate("T.shot()")
    open('/home/claude/test/k80-%s%s.jpg' % (name, TAG), 'wb').write(base64.b64decode(img.split(',')[1])); print('  still', name, flush=True)
if 'roue' in PARTS:
    for sky in [DAY, 'nuit']:
        await open_('grande-roue', sky); await page.evaluate("T.cam([-30, 8, 1215], [-44.4, 8, 1199.4]); T.run(60)")
        R = await J("(() => { const L = __game.lois, D = L.data.roue, r = L.roue; return { built: !!r, x: D.x, z: D.z, alt: D.alt, dir: D.dir, lights: r && r.lights.visible, night: r && r.uni.uNight.value, a: r && r.a }; })()")
        check('roue built ' + sky, R['built'], R); x, z, alt = R['x'], R['z'], R['alt']; dx, dz = R['dir']; nx, nz = -dz, dx
        if sky == 'nuit': check('roue lit at night', R['lights'] and R['night'] > 0.9)
        else: check('roue dark by day', not R['lights'])
        hub = await J("T.w(%f, %f, %f)" % (x, z, alt + 28)); 
        for nm, off, h, fov in [('face', 78, 22, 55), ('loin', 260, 60, 45), ('pres', 30, 34, 60), ('biais', 60, 6, 62)]:
            k = 0.35 if nm in ('biais', 'pres') else 0.05
            P = await J("T.w(%f, %f, %f)" % (x + nx * off + dx * off * k, z + nz * off + dz * off * k, alt + h)); await shot('roue-%s-%s' % (nm, sky), P, hub, fov, 30 if sky == 'nuit' else 6)
        a0 = R['a']; await page.evaluate("T.run(60)"); a1 = (await J("__game.lois.roue.a")); check('roue turns', a1 > a0, round(a1 - a0, 4))
if 'chevaux' in PARTS:
    await open_('hippodrome', DAY); await page.evaluate("T.cam([20, 12, 1150], [30, 2, 1140]); T.run(30)")
    C = await J("(() => { const C = __game.lois.chev; return C ? { n: C.n, len: C.T.len, phase: C.phase, D: C.D } : null; })()"); check('chevaux built', C, C)
    pos = "(() => { const C = __game.lois.chev, h = C.hs[%d], o = C.T.at(C.sS + h.q, h.lat - 1.5, {}); return { x: o.x, z: o.z, y: o.y, tx: o.tx, tz: o.tz, v: h.v, q: h.q, phase: C.phase }; })()"
    await page.evaluate("__game.lois.chev.wait = 30"); await snap('chevaux-depart', "const C = __game.lois.chev, h = C.hs[4], o = C.T.at(C.sS + h.q, h.lat - 1.5, {}); return [[o.x + o.tx * 13 + o.tz * 7, o.z + o.tz * 13 - o.tx * 7, o.y + 2.2], [o.x, o.z, o.y + 1.4], 42];"); await snap('chevaux-stalles', "const C = __game.lois.chev, h = C.hs[2], o = C.T.at(C.sS + h.q, h.lat - 1.5, {}); return [[o.x - o.tx * 9 + o.tz * 8, o.z - o.tz * 9 - o.tx * 8, o.y + 3.5], [o.x, o.z, o.y + 1.4], 50];"); await page.evaluate("__game.lois.chev.wait = 0.5")
    for n in range(60):
        await page.evaluate("T.run(20)"); h = await J(pos % 4)
        if h['phase'] == 'course' and h['q'] > 320: break
    check('race under way', h['phase'] == 'course' and h['v'] > 12, h)
    HJ = "const C = __game.lois.chev, h = C.hs[4], o = C.T.at(C.sS + h.q, h.lat * 0.62 - 1.5, {}); "
    for nm, a, b, up, fov in [('galop-cote', 0, 8, 1.5, 34), ('galop-avant', 15, 5, 1.3, 40), ('galop-arriere', -12, -4, 2.2, 40), ('galop-haut', -10, 14, 12, 45), ('galop-pres', 1, 4.2, 1.6, 40)]:
        await page.evaluate("T.run(14)"); await snap('chevaux-' + nm, HJ + "return [[o.x + o.tx * %f - o.tz * %f, o.z + o.tz * %f + o.tx * %f, o.y + %f], [o.x, o.z, o.y + 1.4], %f];" % (a, b, a, b, up, fov))
    q0 = [x['q'] for x in await J("__game.lois.chev.hs")]; await page.evaluate("T.run(1500)"); st = await J("(() => { const C = __game.lois.chev; return { phase: C.phase, q: C.hs.map((h) => Math.round(h.q)), v: C.hs.map((h) => +h.v.toFixed(1)) }; })()"); print('  after 50 s more', st)
    for n in range(60):
        await page.evaluate("T.run(100, 60)"); st = await J("__game.lois.chev.phase")
        if st == 'attente': break
    check('field back in the stalls', st == 'attente')
if 'surf' in PARTS:
    await open_('plage-huveaune', DAY); await page.evaluate("T.cam([-56, 10, 1098], [-80, 0, 1100]); T.run(900)")
    Sf = await J("(() => { const S = __game.lois.surf; return S ? { n: S.n, waves: S.waves.map((w) => [Math.round(w.d), +(w.amp || 0).toFixed(2)]), st: S.ss.map((s) => s.st), D: S.D } : null; })()"); check('surf built', Sf, Sf)
    sp = "(() => { const S = __game.lois.surf; let s = S.ss.find((q) => q.st === '%s') || S.ss[0]; return { x: S.ax + S.ex * s.d + S.lx * s.l, z: S.az + S.ez * s.d + S.lz * s.l, st: s.st, ex: S.ex, ez: S.ez }; })()"
    for n in range(80):
        s = await J(sp % 'surf')
        if s['st'] == 'surf': break
        await page.evaluate("T.run(15)")
    check('someone rides a wave', s['st'] == 'surf', s)
    SJ = "const S = __game.lois.surf, s = S.ss.find((q) => q.st === '%s') || S.ss[0], x = S.ax + S.ex * s.d + S.lx * s.l, z = S.az + S.ez * s.d + S.lz * s.l; "
    await snap('surf-ride', SJ % 'surf' + "return [[x + S.ex * 12 + S.ez * 5, z + S.ez * 12 - S.ex * 5, 2.2], [x, z, 0.9], 36];")
    await snap('surf-ride-pres', SJ % 'surf' + "return [[x + S.ex * 5 - S.ez * 3, z + S.ez * 5 + S.ex * 3, 1.6], [x, z, 0.9], 40];")
    await snap('surf-large', SJ % 'surf' + "return [[x + S.ex * 50, z + S.ez * 50, 14], [x - S.ex * 10, z - S.ez * 10, 0.5], 55];")
    await snap('surf-haut', "const S = __game.lois.surf; return [[S.ax + S.ex * 60, S.az + S.ez * 60, 90], [S.ax + S.ex * 40, S.az + S.ez * 40, 0], 70];")
    await snap('surf-assis', SJ % 'assis' + "return [[x + S.ex * 6 + 3, z + S.ez * 6, 1.7], [x, z, 0.5], 40];")
    await snap('surf-rame', SJ % 'retour' + "return [[x + 5, z + 4, 1.7], [x, z, 0.3], 40];")
    seen = set()
    for n in range(60): await page.evaluate("T.run(30)"); seen |= set(await J("__game.lois.surf.ss.map((s) => s.st)"))
    check('surfers sit, paddle, ride and come back', seen >= {'assis', 'rame', 'surf', 'retour'}, seen)
if 'para' in PARTS:
    await open_('escalette', DAY); await page.evaluate("T.cam([-430, 70, 2162], [-440, 60, 2150]); T.run(60)")
    Pa = await J("(() => { const P = __game.lois.para; return P ? { n: P.ps.length, st: P.ps.map((p) => p.st), offs: P.A.offs.map((s) => [s.nom, Math.round(s.alt)]), lands: P.A.lands.length, T: P.A.T.length, wind: [P.A.wx, P.A.wz] } : null; })()"); check('para built', Pa, Pa)
    air = [i for i, s in enumerate(Pa['st']) if s != 'sol']; check('pilots in the air', len(air) >= Pa['n'] // 3, len(air))
    pp = "(() => { const P = __game.lois.para, p = P.ps[%d]; return { x: p.x, z: p.z, alt: p.alt, hd: p.hd, st: p.st, bank: p.bank, agl: p.alt - P.A.G.at(p.x, p.z) }; })()"
    PJ = "const P = __game.lois.para, p = P.ps.filter((q) => q.st !== 'sol')[%d], c = Math.cos(p.hd), s = Math.sin(p.hd); "
    for k in range(3): await snap('para-pres-%d' % k, PJ % k + "return [[p.x + c * 15 - s * 10, p.z + s * 15 + c * 10, p.alt + 2], [p.x, p.z, p.alt + 3.5], 44];")
    await snap('para-dessous', PJ % 0 + "return [[p.x - 5, p.z + 3, p.alt - 14], [p.x, p.z, p.alt + 5], 55];"); await snap('para-pilote', PJ % 1 + "return [[p.x + c * 4.5 - s * 1.5, p.z + s * 4.5 + c * 1.5, p.alt + 1.2], [p.x, p.z, p.alt + 1.5], 50];")
    await snap('para-dessus', PJ % 2 + "return [[p.x - c * 14, p.z - s * 14, p.alt + 22], [p.x, p.z, p.alt + 4], 50];")
    await snap('para-large', "const P = __game.lois.para; let x = 0, z = 0, a = 0, n = 0; for (const p of P.ps) if (p.st !== 'sol') { x += p.x; z += p.z; a += p.alt; n++; } x /= n; z /= n; a /= n; return [[x - 420, z - 260, a + 40], [x, z, a - 20], 50];")
    lo = 1e9
    for n in range(40):
        await page.evaluate("T.run(60, 50)"); a = await J("(() => { const P = __game.lois.para; return P.ps.filter((p) => p.st === 'vol' && P.t - p.since > 15).map((p) => p.alt - P.A.G.at(p.x, p.z)); })()"); lo = min([lo] + a)
    check('no pilot in the rock (2 minutes)', lo > 6, round(lo, 1))
    await page.evaluate("__game.setAmbiance('nuit'); T.run(30)"); check('nobody flies at night', not await J("__game.lois.para.g.visible"))
if 'feu' in PARTS:
    await open_('vieux-port', 'nuit'); await page.evaluate("T.cam([-83, 30, 110], [-83, 40, 60]); T.run(30)")
    await page.evaluate("(() => { const G = __game; T.F = G.loisFeuShow(-83 * 4, 30 * 4, true); T.F.next = 1e9; })()")
    alt = await J("__game.loisAlt(-332, 120)"); Lk = await J("T.w(-332, 120, %f)" % (alt + 170)); P = await J("T.w(-332, 720, %f)" % (alt + 50)); mx = 0
    for k in range(9):
        await page.evaluate("T.cam(%s, %s, 62); T.run(%d)" % (json.dumps(P), json.dumps(Lk), 75 if k == 0 else 28)); live = await J("T.F.live"); mx = max(mx, live)
        img = await page.evaluate("T.shot()"); open('/home/claude/test/k80-feu-%d%s.jpg' % (k, TAG), 'wb').write(base64.b64decode(img.split(',')[1]))
    check('shells burst', mx > 300, mx)
    await page.evaluate("T.F.next = 0.1; T.F.shows.length = 0; T.run(20)"); check('a show starts by itself at night', await J("T.F.shows.length + T.F.rockets.length") > 0)
    await page.evaluate("__game.setAmbiance('jour'); T.run(400); T.F.next = 0.1; T.run(30)"); check('none by day', await J("T.F.shows.length") == 0)
if 'canadair' in PARTS:
    await open_('plage-huveaune', DAY); await page.evaluate("T.cam([-56, 10, 1098], [-80, 0, 1100]); T.run(40)")
    Cn = await J("(() => { const G = __game, K = G.lois.can, o = {}; if (!K) return null; let land = 0, n = 0; const len = G.loisCanAt(0, o).len; for (let s = 0; s < len; s += 60) { G.loisCanAt(s, o); n++; if (!G.voilesSea(o.x, o.z)) land++; } return { planes: K.planes.length, len: Math.round(len), samples: n, notOpenSea: land }; })()")
    check('canadairs built', Cn, Cn); check('their circuit stays over open water', Cn and Cn['notOpenSea'] == 0)
    CJ = "const G = __game, K = G.lois.can; K.s = %d; G.frame(T.t += 16); const o = G.loisCanAt(K.s, {}), c = Math.cos(o.hd), s = Math.sin(o.hd), alt = o.scoop > 0 ? 1.5 : o.alt + 1; "
    await snap('canadair-ecope', CJ % 1350 + "return [[o.x + c * 38 - s * 30, o.z + s * 38 + c * 30, 7], [o.x - c * 8, o.z - s * 8, 2.5], 42];")
    await snap('canadair-ecope-arriere', CJ % 1500 + "return [[o.x - c * 70 + s * 14, o.z - s * 70 - c * 14, 9], [o.x, o.z, 3], 40];")
    await snap('canadair-montee', CJ % 2500 + "return [[o.x + c * 42 + s * 22, o.z + s * 42 - c * 22, alt - 6], [o.x, o.z, alt + 1], 40];")
    await page.evaluate("(() => { const K = __game.lois.can; K.s = 2600 + Math.PI * 550 + 880; T.run(70); })()")
    await snap('canadair-largage', "const G = __game, K = G.lois.can, o = G.loisCanAt(K.s, {}), c = Math.cos(o.hd), s = Math.sin(o.hd); return [[o.x + c * 20 - s * 75, o.z + s * 20 + c * 75, o.alt - 25], [o.x - c * 40, o.z - s * 40, o.alt - 20], 50];")
    await snap('canadair-plage', "const G = __game, K = G.lois.can; K.s = 1250; G.frame(T.t += 16); const o = G.loisCanAt(K.s, {}); return [[-240, 4400, 6], [o.x, o.z, 4], 12];")
if 'kite' in PARTS:
    await open_('plage-huveaune', 'mistral'); await page.evaluate("T.cam([-56, 10, 1098], [-80, 0, 1100]); T.run(240)")
    Kt = await J("(() => { const K = __game.lois.kite; return K ? { n: K.n, vis: K.g.visible, rs: K.rs.map((r) => [Math.round(r.x), Math.round(r.z), +__game.loisAlt(r.x, r.z).toFixed(1)]) } : null; })()"); check('kitesurfers out in the mistral', Kt and Kt['vis'], Kt)
    check('they keep to the water', Kt and all(r[2] < 1.2 for r in Kt['rs']))
    KJ = "const G = __game, K = G.lois.kite, r = K.rs[%d]; "
    await snap('kite-pres', KJ % 0 + "return [[r.x + 14, r.z + 9, 3], [r.x, r.z, 5], 60];"); await snap('kite-large', KJ % 1 + "return [[r.x + 60, r.z + 40, 12], [r.x, r.z, 12], 60];")
    await snap('kite-saut', KJ % 2 + "r.jump = 1.6; r.jT = 3; r.jh = 8; r.spin = 0; G.frame(T.t += 16); return [[r.x + 12, r.z - 8, 2.5], [r.x, r.z, 6], 62];")
    await snap('kite-plage', "return [[-215, 4400, 3], [-560, 4500, 22], 38];")
    await page.evaluate("__game.setAmbiance('jour'); T.run(30)"); check('no kitesurfer in light wind', not await J("__game.lois.kite.g.visible"))
if 'cerf' in PARTS:
    await open_('plages-du-prado', DAY); await page.evaluate("T.cam([-59, 10, 1060], [-59.3, 2, 1052]); T.run(60)")
    Cf = await J("(() => { const C = __game.lois.cerf; return C ? { n: C.n, alt: C.ks.map((k) => +(k.alt || 0).toFixed(1)) } : null; })()"); check('kites over the Prado lawns', Cf, Cf)
    await snap('cerfs-volants', "return [[-237 - 90, 4208 + 60, 6], [-237 + 20, 4208 - 10, 45], 60];"); await snap('cerfs-volants-haut', "return [[-237 - 40, 4208 + 150, 70], [-237, 4208, 40], 55];")
    await snap('cerf-pres', "const G = __game, C = G.lois.cerf, m = new G.THREE.Matrix4(); C.kites.getMatrixAt(0, m); const e = m.elements; return [[e[12] * 4 + 9, e[14] * 4 + 5, (e[13] - G.loisY(0)) * 4 - 2], [e[12] * 4, e[14] * 4, (e[13] - G.loisY(0)) * 4 - 2], 50];")
if 'plonge' in PARTS:
    await open_('vallon-des-auffes', DAY); await page.evaluate("T.cam([-560, 12, 365], [-560, 3, 357]); T.run(240)")
    Pl = await J("(() => { const P = __game.lois.plonge; return P ? { spot: P.spot, st: P.ds.map((d) => d.st) } : { none: __game.lois.plongeNo }; })()"); check('a diving rock was found', 'spot' in Pl, Pl)
    if 'spot' in Pl:
        sp = Pl['spot']; base = "const sp = __game.lois.plonge.spot; "
        await snap('plonge-file', base + "return [[sp.x + sp.dx * 9 + sp.dz * 7, sp.z + sp.dz * 9 - sp.dx * 7, sp.h + 2.5], [sp.x - sp.dx, sp.z - sp.dz, sp.h + 1], 50];")
        seen = set()
        for k in range(4):
            await page.evaluate("__game.lois.plonge.next = 0")
            for n in range(90):
                await page.evaluate("T.run(1, 16)"); d = await J("__game.lois.plonge.ds.filter((d) => d.st === 'saut' && d.t > %f).length" % (0.35 + 0.15 * k))
                if d: break
            await snap('plonge-saut-%d' % k, base + "return [[sp.x + sp.dx * 30 - sp.dz * 9, sp.z + sp.dz * 30 + sp.dx * 9, sp.w + 2.5], [sp.x + sp.dx * 3, sp.z + sp.dz * 3, sp.h * 0.55], 48];")
        for n in range(80): await page.evaluate("T.run(20)"); seen |= set(await J("__game.lois.plonge.ds.map((d) => d.st)"))
        check('they queue, run, jump, swim and climb back', seen >= {'file', 'saut', 'eau', 'nage', 'grimpe'}, seen)
        await snap('plonge-large', base + "return [[sp.x + sp.dx * 35 + sp.dz * 20, sp.z + sp.dz * 35 - sp.dx * 20, 10], [sp.x, sp.z, sp.h * 0.5], 50];")
if 'train' in PARTS:
    await open_('saint-charles', DAY); await page.evaluate("T.cam([40, 30, -110], [30, 13, -140]); T.run(60)")
    Tr = await J("(() => { const T2 = __game.lois.train; return T2 ? { n: T2.n, routes: T2.R.map((r) => [r.nom, r.quai, r.p.length / 3 * 8]), st: T2.ts.map((t) => [t.st, t.tgv, t.units]) } : null; })()"); check('trains at Saint-Charles', Tr and len(Tr['routes']) >= 4, Tr)
    tr = "const G = __game, T2 = G.lois.train, t = T2.ts[0], R = T2.R[t.r], o = G.loisTrainAt(R, t.s0 + t.units * 9.6, {}), h = G.loisTrainAt(R, t.s0 + t.units * 19.2, {}); "
    await snap('train-quai', tr + "return [[o.x + 70, o.z - 60, o.a + 45], [o.x, o.z, o.a + 2], 50];"); await snap('train-quai-pres', tr + "return [[h.x + 14, h.z + 22, h.a + 5], [h.x - 4, h.z - 6, h.a + 2], 55];")
    await page.evaluate("__game.lois.train.ts[0].t = 0; T.run(500, 50)"); st = await J("__game.lois.train.ts.map((t) => [t.st, Math.round(t.s0), +t.v.toFixed(1)])"); check('a train leaves', st[0][0] == 'part' and st[0][1] > 60, st)
    await snap('train-part', tr + "return [[h.x + 30, h.z + 45, h.a + 14], [o.x, o.z, o.a + 2], 55];"); await snap('train-part-haut', tr + "return [[o.x - 60, o.z + 120, o.a + 110], [o.x, o.z, o.a], 50];")
    seen = set()
    for k in range(40):
        await page.evaluate("T.run(200, 50)"); st = await J("__game.lois.train.ts.map((t) => t.st)"); seen.add(st[0])
        if st[0] == 'loin': await page.evaluate("__game.lois.train.ts[0].t = 0")
        if st[0] == 'arrive' and 'arr' not in res: res['arr'] = 1; await page.evaluate("T.run(600, 50)"); await snap('train-arrive', tr + "return [[h.x - 25, h.z + 40, h.a + 12], [o.x, o.z, o.a + 2], 55];")
        if 'arrive' in seen and st[0] == 'quai': break
    check('it runs out of the map, comes back and stops at its platform', {'part', 'loin', 'arrive', 'quai'} <= seen | {'part'}, seen)
    await page.evaluate("__game.setAmbiance('nuit'); T.run(40)"); await snap('train-nuit', tr + "return [[o.x + 70, o.z - 60, o.a + 45], [o.x, o.z, o.a + 2], 50];")
if 'base' in PARTS:
    await open_('arenc', DAY); await page.evaluate("T.cam([-262, 30, -440], [-275, 36, -470]); T.run(60)")
    Bs = await J("(() => { const B = __game.lois.base; return B ? { st: B.st } : null; })()"); check('a BASE jumper on the tour CMA CGM', Bs, Bs)
    bj = "const B = __game.lois.base, Q = __game.LOIS_BASE; "
    await page.evaluate("__game.lois.base.t = 2; T.run(20, 33)"); await snap('base-toit', bj + "return [[B.x + Math.sin(B.hd) * 14 + 5, B.z + Math.cos(B.hd) * 14, B.alt + 4], [B.x, B.z, B.alt + 1], 50];")
    await page.evaluate("T.run(75, 33)"); st1 = await J("[__game.lois.base.st, __game.lois.base.alt]"); await snap('base-chute', bj + "const sx = Math.sin(B.hd), sz = Math.cos(B.hd); return [[B.x + sx * 22 + sz * 12, B.z + sz * 22 - sx * 12, B.alt - 8], [B.x, B.z, B.alt + 0.5], 45];"); await snap('base-chute-dos', bj + "const sx = Math.sin(B.hd), sz = Math.cos(B.hd); return [[B.x + sz * 9 - sx * 4, B.z - sx * 9 - sz * 4, B.alt + 5], [B.x + sx * 30, B.z + sz * 30, B.alt - 40], 55];"); await snap('base-chute-large', bj + "return [[Q.x - 230, Q.z + 260, 60], [Q.x, Q.z, 105], 45];")
    await page.evaluate("T.run(110, 33)"); st2 = await J("[__game.lois.base.st, __game.lois.base.alt]"); await snap('base-voile', bj + "return [[B.x + 16, B.z + 20, B.alt + 2], [B.x, B.z, B.alt + 4], 55];"); await snap('base-voile-large', bj + "return [[Q.x - 230, Q.z + 260, 60], [B.x, B.z, B.alt], 40];")
    for k in range(40):
        await page.evaluate("T.run(30, 33)"); st3 = await J("(() => { const B = __game.lois.base; return [B.st, +B.alt.toFixed(1), Math.round(B.x), Math.round(B.z), +__game.loisAlt(B.x, B.z).toFixed(1)]; })()")
        if st3[0] == 'sol': break
    check('free fall, canopy, landing on the ground', st1[0] == 'chute' and st2[0] == 'voile' and st3[0] == 'sol' and st3[1] < 25, [st1, st2, st3]); await snap('base-sol', bj + "return [[B.x + 12, B.z + 14, B.alt + 4], [B.x, B.z, B.alt + 2], 55];")
if 'port' in PARTS:
    await open_('vieux-port', DAY); await page.evaluate("T.cam([-83, 12, 80], [-95, 6, 76]); T.run(240)")
    Po = await J("(() => { const L = __game.lois; return { gab: L.gab ? L.gab.n : 0, avi: L.avi ? { ax: L.avi.ax, bs: L.avi.bs.map((b) => [+b.s.toFixed(2), b.dir]) } : null, no: !!L.aviNo }; })()"); check('gulls and rowers at the Vieux-Port', Po['gab'] and Po['avi'], Po)
    await snap('port-gabians', "return [[-540, 292, 4], [-420, 300, 34], 60];"); await snap('port-gabians-haut', "return [[-640, 310, 75], [-420, 300, 22], 50];")
    av = "const G = __game, A = G.lois.avi, m = new G.THREE.Matrix4(); A.shell.getMatrixAt(0, m); const e = m.elements, x = e[12] * 4, z = e[14] * 4; "
    await page.evaluate("T.run(300, 33)"); wet = await J("(() => { " + av + "return [Math.round(x), Math.round(z), +G.loisGround(x, z).toFixed(2)]; })()"); check('the shell is on the water', wet[2] < 2, wet)
    await snap('port-aviron', av + "return [[x + 9, z + 11, 3.5], [x, z, 0.6], 50];"); await snap('port-aviron-b', av + "return [[x - 3, z + 9, 2.2], [x, z, 0.6], 50];"); await snap('port-aviron-large', av + "return [[x + 60, z + 90, 45], [x - 30, z, 0], 50];")
if 'perf' in PARTS:
    for lieu, sky, cam in [('grande-roue', 'nuit', "T.cam([-30, 14, 1215], [-44.4, 10, 1199.4])"), ('hippodrome', 'jour', "T.cam([20, 8, 1150], [30, 2, 1140])"), ('plage-huveaune', 'jour', "T.cam([-56, 10, 1098], [-80, 0, 1100])"), ('escalette', 'jour', "T.cam([-430, 70, 2162], [-440, 60, 2150])")]:
        await open_(lieu, sky); await page.evaluate(cam + "; T.run(200)")
        if sky == 'nuit': await page.evaluate("__game.loisFeuShow(-44 * 4, 1150 * 4, true); T.run(120)")
        on = await page.evaluate("T.fps()"); cpu = await page.evaluate("T.time(200)"); await page.evaluate("__game.lois.g.visible = false; window.__lf = __game.loisFrame"); 
        off = await page.evaluate("T.fps()"); await page.evaluate("__game.lois.g.visible = true"); on2 = await page.evaluate("T.fps()")
        info = await J("(() => { const r = __game.renderer.info; return { calls: r.render.calls, tris: r.render.triangles, geo: r.memory.geometries, tex: r.memory.textures }; })()")
        print('PERF', lieu, sky, 'frame ms with', on, on2, 'hidden', off, 'loisFrame ms', cpu, info, flush=True)
        print('BUILDS', lieu, await J('__game.lois.blog'), flush=True)
print('BUILDS', await J('__game.lois.blog'), flush=True); print('LITE', await page.evaluate('__game.LITE === undefined ? "?" : __game.LITE')); print('RESULT', 'PASS' if res['ok'] else 'FAIL'); print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:10])
