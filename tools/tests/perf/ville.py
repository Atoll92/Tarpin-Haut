# Exact checks of the city's performance work. Run through tools/tests/perf/ville.sh PART (it adds window.__ev and window.__pv to the page).
#   PART=probe   the reflection probe's faces drawn the old way (no environment, craft hidden) and the new way (environment at 0, glow at 0):
#                the same pixels, read back; the programs made after the loading screen went, and at a change of sky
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
    print('long tasks in the 6 s after the loading screen went [ms after, ms]:', [l for l in st['lt'] if l[0] < 6000], 'load', up())
    check('the probe is the environment', st['env'])
    if TAG != 'base':
        check('no program made after the loading screen went', len(st['after']) == 0, st['after'][:6])
        check('no long task over 50 ms in the 6 s after the loading screen went', all(l[1] <= 50 for l in st['lt'] if l[0] < 6000))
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
                  const out = { size, glowParent: drone.glow.parent === drone.group || !!drone.glow.parent, faces: [] }, kids = drone.glow.parent.children.slice(), gi = drone.glow.intensity, ei = scene.environmentIntensity;
                  for (let f = 0; f < 6; f++) {
                    old(A, f); cityEnvFace(B, cam, f, size, false); old(C, f);
                    const a = read(A, f), b = read(B, f), c = read(C, f); let dn = 0, dd = 0, lit = 0, mx = 0;
                    for (let i = 0; i < a.length; i++) { if (a[i] !== b[i]) dn++; if (a[i] !== c[i]) dd++; if (a[i] && (i & 3) !== 3) lit++; if (a[i] > mx && (i & 3) !== 3) mx = a[i]; }
                    out.faces.push([dn, dd, lit, mx]);
                  }
                  out.restored = drone.glow.parent.children.length === kids.length && drone.glow.parent.children.every((o, i) => o === kids[i]) && drone.glow.intensity === gi && scene.environmentIntensity === ei && scene.environment === ('%s' === 'studio' ? studioEnv : envKeep);
                  scene.environment = envKeep; A.dispose(); B.dispose(); C.dispose(); return out; })()`)""" % (mode, mode))
                dif = sum(f[0] for f in r['faces']); det = sum(f[1] for f in r['faces']); lit = sum(f[2] for f in r['faces'])
                print(mode, sky, 'faces [values differing new/old, old/old again, values lit, highest half]:', r['faces'])
                check('probe ' + mode + ' ' + sky + ': %d px a face, the same pixels both ways' % r['size'], dif == 0 and det == 0 and lit > 100000, 'differing %d, lit %d' % (dif, lit))
                check('probe ' + mode + ' ' + sky + ': scene put back (glow, environment)', r['restored'])

print('RESULT', 'PASS' if res['ok'] else 'FAIL', 'load', up())
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l][:8])
