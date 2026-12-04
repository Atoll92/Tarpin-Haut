# Exact checks of the city's performance work. Run through tools/tests/perf/ville.sh PART (it adds window.__ev and window.__pv to the page).
#   PART=probe   the reflection probe's faces drawn the old way (no environment, craft hidden) and the new way (environment at 0, glow at 0):
#                the same pixels, read back; the programs made after the loading screen went, and at a change of sky
#   PART=print   what a build makes, as hashes, into .test/perf/ville-print-TAG.json: for the centre and Les Goudes (built behind the loading screen)
#                and for a neighbour of each (built a slice a frame): collision grids and items, the ground function, the canopy's ceiling cell by
#                cell, what 30 000 spheres pushed into the city come back as, every geometry of the group; `dist.built` of the neighbours
#   PART=matrix  every object whose matrices are made once (matrixAutoUpdate off): its matrix is its position, rotation and scale composed, and
#                its world matrix is its parent's times its own, to the bit; at the menu, in flight, with a neighbour shown, after crossing into
#                it, after a jump to Les Goudes (the vegetation's tiles come), after the neighbour was dropped and built again. Then the time
#                of scene.updateMatrixWorld() with those objects still and with them updating themselves as before, turn about
#   PART=cmp     compares ville-print-$A.json and ville-print-$B.json (default base, new): everything must be equal
import json, os, subprocess, time
PART = os.environ.get('PART', 'probe'); TAG = os.environ.get('TAG', 'new'); LIEU = os.environ.get('LIEU', 'vieux-port')
def up(): return subprocess.run(['uptime'], capture_output=True, text=True).stdout.strip().split('load averages:')[1].strip()
async def J(js): return json.loads(await page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"))
async def ready(url):
    t0 = time.time(); await page.goto('http://game.test/index.html' + url)
    for n in range(2400):
        await page.wait_for_timeout(100)
        if await page.evaluate("!!(window.__ev && __ev('world.city && city.col && city.data && !city.building')) && document.getElementById('loading').hidden !== false"): break
    return round(time.time() - t0, 1)
async def frames(n): await page.evaluate("new Promise((ok) => { let k = %d; const f = () => (--k <= 0 ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); })" % n)
async def probe_done():
    for n in range(600):
        if not await page.evaluate("__ev('!!cityEnvJob')"): return
        await page.wait_for_timeout(50)
res = {'ok': True}
def check(name, cond, detail=''):
    res['ok'] = res['ok'] and bool(cond); print(('PASS ' if cond else 'FAIL ') + name, detail, flush=True)
await page.evaluate("localStorage.clear()")
print('part', PART, 'tag', TAG, 'load', up(), flush=True)

if PART == 'probe':
    s = await ready('?lieu=' + LIEU); hid = await page.evaluate("performance.now()")
    await page.wait_for_timeout(6000); await probe_done()
    st = await J("(() => { const P = __pv; P.scan(); const h = (P.ev.filter((e) => e[0] === 'loading.hidden=true').pop() || [0, 0])[1]; return { hidden: h, n: P.progs.length, after: P.progs.filter((p) => p[0] > h + 30).map((p) => [p[0] - h, p[1] || p[2].slice(0, 60)]), lt: P.lt.filter((l) => l[0] + l[1] > h).map((l) => [l[0] - h, l[1]]), env: __ev('cityEnvJob === null && scene.environment === city.env.texture') }; })()")
    print('level open in', s, 's; programs', st['n'], '; made after the loading screen went:', len(st['after']), st['after'][:12])
    print('long tasks in the 6 s after the loading screen went [ms after, ms]:', [l for l in st['lt'] if l[0] < 6000], 'sum', sum(l[1] for l in st['lt'] if l[0] < 6000), 'load', up())
    check('the probe is the environment', st['env'])
    if TAG != 'base':
        check('no program made after the loading screen went', len(st['after']) == 0, st['after'][:6])
        calm = float(up().split()[0]) < 12
        if calm: check('no long task over 50 ms in the 6 s after the loading screen went', all(l[1] <= 50 for l in st['lt'] if l[0] < 6000))
        else: print('NOT JUDGED at this load: long tasks after the loading screen (sum %d ms, worst %d ms)' % (sum(l[1] for l in st['lt'] if l[0] < 6000), max([l[1] for l in st['lt'] if l[0] < 6000] or [0])))
    # a change of sky: the programs made while the probe is drawn again
    for sky in ['nuit', 'doree', 'mistral', 'jour']:
        n0 = await page.evaluate("(__pv.scan(), __pv.progs.length)")
        await page.evaluate("__ev(`amb.id = '%s'; applyAmbiance();`)" % sky); await frames(3); await probe_done(); await frames(4)
        made = await J("(() => { __pv.scan(); return __pv.progs.slice(%d).map((p) => p[1] || p[2].slice(0, 60)); })()" % n0)
        print('sky', sky, ': programs made', len(made), made[:8])
        if TAG != 'base' and sky != 'nuit': check('sky ' + sky + ': no program made', len(made) == 0, made[:6])      # the first night brings what only the night draws
    if TAG != 'base':
        # the faces both ways, in one task (nothing moves between the two): old = no environment and the craft's group hidden, glow and all
        for mode in ['fits', 'studio']:
            for sky in ['doree', 'nuit']:
                await page.evaluate("__ev(`amb.id = '%s'; applyAmbiance();`)" % sky); await frames(3); await probe_done(); await frames(3)
                r = await J("""__ev(`(() => {
                  const size = cityEnvSize(), mk = () => new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType }), A = mk(), B = mk(), C = mk(), cam = new THREE.CubeCamera(0.1, 6000, A);
                  cam.position.copy(world.spawn.pos); cam.position.y += 3; cam.updateMatrixWorld();
                  const envKeep = scene.environment; if ('%s' === 'studio') scene.environment = studioEnv;
                  const old = (rt, face) => { if (cam.coordinateSystem !== renderer.coordinateSystem) { cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem(); }
                    const hide = [world.gateGroup, drone.group, dog.root, ...(scan.mesh ? [scan.mesh] : [])], was = hide.map((o) => o.visible), envWas = scene.environment; hide.forEach((o) => { o.visible = false; });
                    const cur = renderer.getRenderTarget(), cf = renderer.getActiveCubeFace(), cm = renderer.getActiveMipmapLevel(), gm = rt.texture.generateMipmaps; rt.texture.generateMipmaps = false; scene.environment = null;
                    renderer.setRenderTarget(rt, face, 0); renderer.render(scene, cam.children[face]);
                    rt.texture.generateMipmaps = gm; renderer.setRenderTarget(cur, cf, cm); scene.environment = envWas; hide.forEach((o, i) => { o.visible = was[i]; }); };
                  const read = (rt, face) => { const b = new Uint16Array(size * size * 4); renderer.readRenderTargetPixels(rt, 0, 0, size, size, b, face); return b; };
                  const h2f = (h) => { const sg = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, fr = h & 1023; return e === 0 ? sg * fr * 2 ** -24 : e === 31 ? (fr ? NaN : sg * Infinity) : sg * (1 + fr / 1024) * 2 ** (e - 15); };
                  const out = { size, faces: [], maxAbs: 0, maxRel: 0, worst: 0, ex: [] }, kids = drone.glow.parent.children.slice(), gi = drone.glow.intensity, ei = scene.environmentIntensity;
                  for (let f = 0; f < 6; f++) {
                    old(A, f); cityEnvFace(B, cam, f, size, false); old(C, f);
                    const a = read(A, f), b = read(B, f), c = read(C, f); let dn = 0, dd = 0, lit = 0, mx = 0;
                    for (let i = 0; i < a.length; i++) { if (a[i] !== b[i]) { dn++; const x = h2f(a[i]), y = h2f(b[i]), d = Math.abs(x - y); if (!(d <= out.maxAbs)) out.maxAbs = d; const rl = d / Math.max(Math.abs(x), Math.abs(y), 1e-9); if (!(rl <= out.maxRel)) out.maxRel = rl; if (!(Math.min(d, rl) <= out.worst)) out.worst = Math.min(d, rl); if (out.ex.length < 10) out.ex.push([f, i >> 2, i & 3, x, y]); }
                      if (a[i] !== c[i]) dd++; if (a[i] && (i & 3) !== 3) lit++; if (a[i] > mx && (i & 3) !== 3) mx = a[i]; }
                    out.faces.push([dn, dd, lit, mx]);
                  }
                  out.restored = drone.glow.parent.children.length === kids.length && drone.glow.parent.children.every((o, i) => o === kids[i]) && drone.glow.intensity === gi && scene.environmentIntensity === ei && scene.environment === ('%s' === 'studio' ? studioEnv : envKeep);
                  scene.environment = envKeep; A.dispose(); B.dispose(); C.dispose(); return out; })()`)""" % (mode, mode))
                dif = sum(f[0] for f in r['faces']); det = sum(f[1] for f in r['faces']); lit = sum(f[2] for f in r['faces'])
                print(mode, sky, 'faces [values differing new/old, old/old again, values lit, highest half]:', r['faces'])
                print('     values that differ [face, pixel, channel, old, new]:', r['ex'], '; largest difference', r['maxAbs'], 'absolute,', r['maxRel'], 'relative')
                # the same to under 1/255 (of the value, or absolute for the dark ones): a difference is the last bit of a half float
                check('probe ' + mode + ' ' + sky + ': %d px a face, old twice gives the same picture, new differs by less than 1/255 (%d of %d values differ, by at most %.5f)' % (r['size'], dif, lit, r['worst'] or 0), det == 0 and lit > 100000 and r['worst'] is not None and r['worst'] < 1 / 255)
                check('probe ' + mode + ' ' + sky + ': scene put back (glow, environment)', r['restored'])

PRINT_JS = r"""__ev(`(async () => {
  const sha = async (a) => { if (!a) return 'none'; const b = a.buffer ? new Uint8Array(a.buffer, a.byteOffset, a.byteLength) : new TextEncoder().encode(a); const d = new Uint8Array(await crypto.subtle.digest('SHA-1', b)); return [...d.slice(0, 8)].map((v) => v.toString(16).padStart(2, '0')).join(''); };
  const one = async (C, G, D, off) => {
    const o = { id: D.head.id, n: C.n, cg: C.cg, hg: C.hg, CELL: C.CELL, gw: C.gw, gmin: C.gmin, S: C.S, items: C.items.length, top: cityTop(D) };
    o.gnd = await sha(C.gnd); o.roof = await sha(C.roof); o.ids = await sha(C.ids); o.bOff = await sha(C.bOff); o.bIdx = await sha(C.bIdx); o.cliff = await sha(C.cliff);
    o.itemsJson = await sha(JSON.stringify(C.items));
    const N = C.n * C.n, ce = new Float32Array(N).fill(NaN), fl = new Float32Array(N).fill(NaN); let nc = 0;
    for (let i = 0; i < N; i++) { let v = NaN; if (C.ceil) v = C.ceil[i]; else if (C.ceilBox) { const B = C.ceilBox, r = Math.floor(i / C.n) - B.r0, c = i % C.n - B.c0; if (r >= 0 && c >= 0 && r < B.h && c < B.w) v = B.a[r * B.w + c]; } ce[i] = v; if (v === v) nc++; if (C.flr) fl[i] = C.flr[i]; }
    o.ceil = await sha(ce); o.ceilCells = nc; o.flr = await sha(fl);
    let sd = 7; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const H = D.head, bx = H.box || [-C.hg, -C.hg, C.hg, C.hg], g = new Float32Array(20000);
    for (let k = 0; k < g.length; k++) g[k] = C.groundAt(bx[0] + rn() * (bx[2] - bx[0]), bx[1] + rn() * (bx[3] - bx[1]));
    o.groundAt = await sha(g);
    // spheres through cityCollide, with this district as the city (as the rivals' collisions do it: col and off swapped for the call)
    const keepC = city.col, keepO = city.off.clone(); city.col = C; city.off.set(off[0], 0, off[1]);
    const out = new Float32Array(30000 * 7), sg = new Float32Array(16000), p = new THREE.Vector3(); let hits = 0, kk = 0; const om = H.landmarks && H.landmarks.ombriere;
    for (let k = 0; k < 30000; k++) {
      let x, z, y;
      if (om && om.y !== undefined && k < 8000) { const xs = om.ring.map((v) => v[0] / C.S), zs = om.ring.map((v) => v[1] / C.S); x = Math.min(...xs) - 1 + rn() * (Math.max(...xs) - Math.min(...xs) + 2); z = Math.min(...zs) - 1 + rn() * (Math.max(...zs) - Math.min(...zs) + 2); y = om.y - 1.2 + rn() * 2.4; o.omY = om.y; }
      else { x = bx[0] + rn() * (bx[2] - bx[0]); z = bx[1] + rn() * (bx[3] - bx[1]); y = citySurf(x + off[0], z + off[1]) - 0.5 + rn() * 4; }
      p.set(x + off[0], y, z + off[1]); let nx = 0, ny = 0, nz = 0, h = 0; cityCollide(p, 0.2, (nn) => { nx += nn.x; ny += nn.y; nz += nn.z; h++; });
      out[kk++] = p.x; out[kk++] = p.y; out[kk++] = p.z; out[kk++] = nx; out[kk++] = ny; out[kk++] = nz; out[kk++] = h; hits += h;
      if (k < 8000) { sg[k * 2] = citySurf(x + off[0], z + off[1]); sg[k * 2 + 1] = cityGround(x + off[0], z + off[1]); }
    }
    city.col = keepC; city.off.copy(keepO);
    o.spheres = await sha(out); o.sphereHits = hits; o.surf = await sha(sg);
    // every geometry of the group, in the order of the tree
    let meshes = 0, verts = 0, tris = 0; const parts = [];
    const list = []; G.traverse((m) => { if (m.geometry && m.geometry.attributes && m.geometry.attributes.position) list.push(m); });
    for (const m of list) { const ge = m.geometry, P = ge.attributes.position; meshes++; verts += P.count; tris += (ge.index ? ge.index.count : P.count) / 3;
      const hs = []; for (const nm of Object.keys(ge.attributes).sort()) hs.push(nm + ':' + await sha(ge.attributes[nm].array)); if (ge.index) hs.push('i:' + await sha(ge.index.array));
      if (m.isInstancedMesh) { hs.push('im:' + await sha(m.instanceMatrix.array) + ':' + m.count); if (m.instanceColor) hs.push('ic:' + await sha(m.instanceColor.array)); }
      parts.push(m.type + '/' + (m.material && [].concat(m.material).map((q) => q.type).join('+')) + '/' + m.castShadow + m.receiveShadow + '/' + hs.join(',')); }
    o.meshes = meshes; o.verts = verts; o.tris = tris; o.geo = await sha(parts.join('|')); o.geoSorted = await sha(parts.slice().sort().join('|'));
    o.pack = { dsm: !!D.dsm, dtm: !!D.dtm, ids: !!D.ids, top: D.top === undefined ? null : D.top };
    return o;
  };
  const W = @W@;
  if (W < 0) return await one(city.col, city.group, city.data, [city.off.x, city.off.z]);
  const d = dist.list[W], st = d.state; return Object.assign(await one(st.col, st.group, st.data, d.off), { built: dist.built, cliffs: nature.lastCliffs });
})()`)"""
if PART == 'print':
    out = {}
    for lieu, cid, hold, nb in [('vieux-port', 'global', (0, -405), 'global-n1'), ('goudes', 'global-cal1', (-400, 2030), 'global-cal0')]:
        s = await ready('?lieu=' + lieu)
        for n in range(1200):
            if await page.evaluate("__ev('city.data.head.id')") == cid and not await page.evaluate("__ev('!!depart.busy')"): break
            await page.wait_for_timeout(250)
        await probe_done(); await frames(5)
        o = await J(PRINT_JS.replace('@W@', '-1')); o['cliffs'] = await J("__ev('nature.lastCliffs || null')"); out[o['id']] = o
        print(o['id'], 'open in', s, 's:', {k: o[k] for k in ['n', 'items', 'top', 'ceilCells', 'sphereHits', 'meshes', 'tris', 'pack']}, 'cliffs', o['cliffs'], 'load', up(), flush=True)
        # a neighbour, built a slice a frame: the craft held 30 m from its border
        await page.evaluate("__ev(`(() => { const x = %f, z = %f, y = citySurf(x, z) + 6; window.__hold = () => { drone.pos.set(x, y, z); drone.vel.set(0, 0, 0); requestAnimationFrame(window.__hold); }; window.__hold(); })()`)" % hold)
        ix = -1
        for n in range(2400):
            ix = await page.evaluate("__ev(`dist.list.findIndex((d) => d.id === '%s' && d.state && d.state.shown)`)" % nb)
            if ix >= 0: break
            await page.wait_for_timeout(250)
        check(nb + ' built as a neighbour and shown', ix >= 0)
        if ix >= 0:
            o = await J(PRINT_JS.replace('@W@', str(ix))); out[o['id']] = o
            print(o['id'], 'neighbour:', {k: o[k] for k in ['n', 'items', 'top', 'ceilCells', 'sphereHits', 'meshes', 'tris', 'pack', 'built']}, 'cliffs', o['cliffs'], 'load', up(), flush=True)
    json.dump(out, open(OUT + '/ville-print-' + TAG + '.json', 'w'), indent=1)

if PART == 'cmp':
    A = json.load(open(OUT + '/ville-print-' + os.environ.get('A', 'base') + '.json')); B = json.load(open(OUT + '/ville-print-' + os.environ.get('B', 'new') + '.json'))
    for d in A:
        if d not in B: check(d + ' in both', False); continue
        dif = [k for k in A[d] if k not in ('built', 'pack') and A[d][k] != B[d].get(k)]
        check(d + ': same grids, items, ground, ceiling, sphere results and geometries (%d meshes, %d triangles, %d sphere hits)' % (A[d]['meshes'], A[d]['tris'], A[d]['sphereHits']), not dif, dif)
        print('     pack grids kept', A[d]['pack'], '->', B[d]['pack'], '; built', A[d].get('built'), '->', B[d].get('built'))

MATRIX_JS = r"""__ev(`(() => {
  const groups = [city.group]; if (dist.list) for (const d of dist.list) if (d.state && d.state.group.parent) groups.push(d.state.group);
  const inG = new Set(); for (const g of groups) g.traverse((o) => inG.add(o));
  const m = new THREE.Matrix4(), same = (a, b) => { for (let i = 0; i < 16; i++) if (a.elements[i] !== b.elements[i]) return false; return true; };
  const out = { groups: groups.length, objs: 0, still: 0, inGroups: inG.size, stillInGroups: 0, badLocal: [], badWorld: [] };
  const path = (o) => { const a = []; for (let p = o; p && p !== scene; p = p.parent) a.push(p.name || p.type); return a.reverse().join('/'); };
  scene.traverse((o) => { out.objs++; if (o.matrixAutoUpdate || o === scene) return; out.still++;
    if (inG.has(o)) { out.stillInGroups++; m.compose(o.position, o.quaternion, o.scale); if (!same(m, o.matrix)) out.badLocal.push(path(o)); }
    if (o.parent) m.multiplyMatrices(o.parent.matrixWorld, o.matrix); else m.copy(o.matrix);
    if (!same(m, o.matrixWorld)) out.badWorld.push(path(o)); });
  out.nBadLocal = out.badLocal.length; out.nBadWorld = out.badWorld.length; out.badLocal = out.badLocal.slice(0, 8); out.badWorld = out.badWorld.slice(0, 8);
  out.cur = dist.list ? dist.list[dist.cur].id : city.data.head.id; out.shown = dist.list ? dist.list.filter((d) => d.state && d.state.shown).map((d) => d.id) : [];
  out.nature = nature.sets.reduce((n, s) => n + s.live.size, 0);
  return out; })()`)"""
if PART == 'matrix':
    async def mcheck(tag, need=0):
        await frames(4); r = await J(MATRIX_JS)
        print(tag, {k: r[k] for k in ['cur', 'shown', 'groups', 'objs', 'still', 'inGroups', 'stillInGroups', 'nature']}, 'load', up(), flush=True)
        check(tag + ': %d still objects, each matrix is its position, rotation and scale; each world matrix its parent\'s times its own' % r['still'], r['nBadLocal'] == 0 and r['nBadWorld'] == 0, [r['nBadLocal'], r['badLocal'], r['nBadWorld'], r['badWorld']])
        if TAG != 'base' and need: check(tag + ': over %d objects of the districts are still' % need, r['stillInGroups'] > need, r['stillInGroups'])
        return r
    async def hold(x, z): await page.evaluate("__ev(`(() => { const x = %f, z = %f; window.__hp = [x, z]; if (!window.__hold) { window.__hold = () => { const [x, z] = window.__hp, y = (cityCell(x - city.off.x, z - city.off.z) >= 0 ? citySurf(x, z) : drone.pos.y - 8) + 8; drone.pos.set(x, y, z); drone.vel.set(0, 0, 0); requestAnimationFrame(window.__hold); }; window.__hold(); } })()`)" % (x, z))
    async def shown(did, want=True):
        for n in range(4800):
            v = await page.evaluate("__ev(`(() => { const d = dist.list.find((d) => d.id === '%s'), i = dist.list.indexOf(d); return i === dist.cur ? 'cur' : d.state ? (d.state.shown ? 'shown' : 'built') : 'none'; })()`)" % did)
            if (v in ('shown', 'cur')) == want and (want or v == 'none'): return v
            await page.wait_for_timeout(250)
        return 'timeout'
    await ready('?lieu=vieux-port'); await probe_done()
    await mcheck('menu, centre', 2000)
    await page.evaluate("__ev(`setPlay('libre'); startGame();`)"); await page.wait_for_timeout(3000)
    await mcheck('in flight', 2000)
    await hold(0, -405); v = await shown('global-n1'); check('Arenc built as a neighbour and shown', v == 'shown', v)
    await mcheck('neighbour shown', 2500)
    await hold(0, -430)
    for n in range(400):
        if await page.evaluate("__ev('dist.list[dist.cur].id')") == 'global-n1': break
        await page.wait_for_timeout(100)
    r = await mcheck('crossed into Arenc', 2500); check('Arenc is the city', r['cur'] == 'global-n1', r['cur'])
    await hold(-400, 2100); await page.evaluate("__ev(`districtGoto(dist.list.findIndex((d) => d.id === 'global-cal1'))`)")
    for n in range(4800):
        if await page.evaluate("__ev(`dist.list[dist.cur].id === 'global-cal1' && nature.sets.some((s) => s.live.size > 4)`)"): break
        await page.wait_for_timeout(250)
    r = await mcheck('jump to Les Goudes', 300); check('Les Goudes is the city, its vegetation tiles are there', r['cur'] == 'global-cal1' and r['nature'] > 4, [r['cur'], r['nature']])
    v = await shown('global-n1', False); check('Arenc let go (beyond 1 700 m)', v == 'none', v)
    await hold(0, -430); await page.evaluate("__ev(`districtGoto(dist.list.findIndex((d) => d.id === 'global-n1'))`)")
    for n in range(4800):
        if await page.evaluate("__ev('dist.list[dist.cur].id')") == 'global-n1': break
        await page.wait_for_timeout(250)
    r = await mcheck('back to Arenc, built again', 300); check('Arenc is the city again', r['cur'] == 'global-n1', r['cur'])
    await hold(0, -380)
    for n in range(400):
        if await page.evaluate("__ev('dist.list[dist.cur].id')") == 'global': break
        await page.wait_for_timeout(100)
    r = await mcheck('back in the centre', 2000); check('the centre is the city', r['cur'] == 'global', r['cur'])
    if TAG != 'base':
        # the time of scene.updateMatrixWorld(), the objects still, then updating themselves as before the change (groups, instanced tiles, far relief, sky, sea), turn about
        t = await J("""__ev(`(() => { const was = []; const sts = [{ group: city.group, far: city.far, sky: city.sky, sea: city.sea }]; for (const d of dist.list) if (d.state && d.state.group.parent) sts.push(d.state);
          for (const s of sts) { was.push(s.group); for (const o of s.group.children) if (o.isInstancedMesh && !o.matrixAutoUpdate) was.push(o); for (const o of [s.far && s.far.mesh, s.sky, s.sea]) if (o && !o.matrixAutoUpdate) was.push(o); }
          const run = () => { const t0 = performance.now(); for (let i = 0; i < 60; i++) scene.updateMatrixWorld(); return (performance.now() - t0) / 60; };
          const A = [], B = []; for (let k = 0; k < 7; k++) { A.push(run()); for (const o of was) o.matrixAutoUpdate = true; scene.updateMatrixWorld(); B.push(run()); for (const o of was) o.matrixAutoUpdate = false; scene.updateMatrixWorld(); }
          const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1]; return { n: was.length, still: +med(A).toFixed(3), before: +med(B).toFixed(3), A: A.map((v) => +v.toFixed(3)), B: B.map((v) => +v.toFixed(3)) }; })()`)""")
        print('scene.updateMatrixWorld(), ms a call, median of 7 turns of 60 calls: still', t['still'], '; as before', t['before'], '(%d objects put back to updating themselves)' % t['n'], t, 'load', up())
        check('updateMatrixWorld is not slower with the objects still', t['still'] <= t['before'])
        await mcheck('after the timing', 2000)

print('RESULT', 'PASS' if res['ok'] else 'FAIL', 'load', up())
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l][:8])
