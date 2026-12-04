# The craft's light and the welded airframe (4 December 2026, performance work « drone-hud »).
#   PART=lights  the number of point lights and of shader programs linked at a take-off in FPV and when the view changes (none may be
#                linked: before, hiding the craft's glow in FPV changed the count of lights and every program was compiled again in one
#                frame), and the FPV picture with the glow put out by its intensity against the glow hidden: the same pixels.
#   PART=quad    the quad welded (compactGroup) against the quad with every part a mesh of its own, drawn in the same frozen frame:
#                draw calls of each, the pictures from behind, from the front and from above (shadow on the ground) compared pixel by
#                pixel; the hubs still turn; an AI rival's clone finds its four hubs and wears its colour.
#   PART=hud     the flight screen is written only when it changes: no DOM mutation of the pointers, sticks and FPV marks while the
#                craft sits still, the gate's pointer and its distance right after the craft is moved, a pointer hidden by another hand
#                shown again the next frame.
#   PART=mini    the mini-map is not drawn again when nothing moved: no drawImage while landed, and after every change of what it shows
#                (place, heading, next gate, a gate moved, the start, the canvas hidden and shown) the canvas is, byte for byte, the
#                one a forced full drawing gives; a move under a tenth of a device pixel is the only thing left undrawn.
#   PART=amb     the ambiance's gains: ambGain gives a target only when it moved (first value, silence, more than 0.4 %), and in flight
#                under a steady sky the four gains get no automation event at all.
#   FIRST=chase (PART=lights): the take-off in chase, as a control of what a first flight links whatever the view. NOWARM=1: without lightsWarm.
#   Run with GL=gpu. LIEU (default vieux-port), TOL (pixels allowed to differ).
import os, json, hashlib
PART = os.environ.get('PART', 'lights').split(',')      # one part or several, e.g. PART=hud,mini,amb
LIEU = os.environ.get('LIEU', 'vieux-port'); TOL = int(os.environ.get('TOL', '0'))
J = lambda s: page.evaluate('JSON.stringify(' + s + ')')
JA = lambda s: page.evaluate('(' + s + ').then(JSON.stringify)')      # the same for an async function's answer
await page.evaluate("localStorage.clear()")
await page.goto('http://game.test/index.html?lieu=%s&ciel=jour' % LIEU)
for n in range(1200):
    await page.wait_for_timeout(250)
    if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col && __game.city.built && !__game.city.building) && document.getElementById('loading').hidden !== false"): break
await page.wait_for_timeout(9000)
await page.evaluate("""(() => { const G = __game, gl = G.renderer.getContext(), f = gl.linkProgram; window.__kp = { links: 0, lt: [] };
  gl.linkProgram = function (...a) { __kp.links++; return f.apply(gl, a); };
  for (const k of ['getProgramParameter', 'getProgramInfoLog', 'getShaderInfoLog']) { const q = gl[k]; gl[k] = function (...a) { const t = performance.now(); try { return q.apply(gl, a); } finally { __kp.wait += performance.now() - t; } }; }      // where a frame waits for a program still being compiled
  __kp.lost = 0; G.renderer.domElement.addEventListener('webglcontextlost', () => { __kp.lost++; }); if ('__NOWARM__' === '1') G.renderer.compileAsync = undefined;      // NOWARM=1: without the compile in the menus (lightsWarm), to compare
  __kp.wait = 0; __kp.names = () => G.renderer.info.programs.map((p) => p.name + '/' + p.id);
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) __kp.lt.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); } catch {}
  // one frozen frame drawn and read back: [hash-able bytes] kept on the page, compared there
  window.__shot = () => { const c = G.renderer.domElement, w = c.width, h = c.height, px = new Uint8Array(w * h * 4); G.renderFrame(0, __kp.T); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  window.__diff = (a, b) => { let mx = 0, px = 0, over1 = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d) { px++; if (d > 1) over1++; if (d > mx) mx = d; } } return { pixels: px, over1, max: mx, of: a.length / 4 }; };
  window.__stop = () => { window.__raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; };
  window.__go = () => { window.requestAnimationFrame = window.__raf; window.__raf(G.frame); }; })()""".replace('__NOWARM__', os.environ.get('NOWARM', '0')))
ok = [True]
def check(name, cond, what=''):
    ok[0] = ok[0] and bool(cond); print(('PASS ' if cond else 'FAIL ') + name, what, flush=True)
async def step(tag, act, wait=3500):
    await page.evaluate("(() => { __kp.links = 0; __kp.wait = 0; __kp.lt.length = 0; __kp.was = new Set(__kp.names()); })()")
    p0 = await page.evaluate("__game.renderer.info.programs.length")
    await page.evaluate(act); await page.wait_for_timeout(wait)
    r = json.loads(await J("({ p: __game.renderer.info.programs.length, links: __kp.links, wait: Math.round(__kp.wait), fresh: __kp.names().filter((n) => !__kp.was.has(n)), lt: __kp.lt.filter((d) => d > 50), n: __game.lightsCount(), view: __game.viewOf(), state: __game.game.state, glow: [__game.drone.glow.visible, __game.drone.glow.intensity], lost: __kp.lost })"))
    print('%-34s programs %d -> %d, linked %d (%d ms waiting for them)%s, lights %d, long tasks %s, %s %s glow %s' % (tag, p0, r['p'], r['links'], r['wait'], (' ' + str(r['fresh'][:8])) if r['fresh'] else '', r['n'], r['lt'], r['view'], r['state'], r['glow']) + (' CONTEXT LOST %d' % r['lost'] if r['lost'] else ''), flush=True)
    return r

if 'lights' in PART:
    await step('menu, settled', "0")
    await step("setPlay('libre') in the menu", "__game.setPlay('libre')", 6000)          # the gate's light goes: compiled here, in the menu
    a = await step('menu again', "0")
    if os.environ.get('FIRST') == 'chase':          # the control: a take-off in chase, where the glow never changed: what it links is what any first flight draws for the first time
        await page.evaluate("__game.settings.cam = 'chase'")
        b0 = await step('take-off in chase (control)', "__game.startGame()")
        b = await step('view -> FPV, in flight', "__game.settings.cam = 'fpv'")
        check('nothing linked when the view first goes to FPV in flight', b['links'] == 0, [b['links'], b['fresh']])
    else:
        await page.evaluate("__game.settings.cam = 'fpv'")
        b = await step('take-off in FPV', "__game.startGame()")
    c = await step('view -> chase', "__game.settings.cam = 'chase'")
    d = await step('view -> FPV', "__game.settings.cam = 'fpv'")
    check('the count of lights is the same in the menu, in FPV and in chase', a['n'] == b['n'] == c['n'] == d['n'], [a['n'], b['n'], c['n'], d['n']])
    check('the take-off in FPV compiles no more than the few things first drawn in flight (31 programs before: every lit material again)', b['links'] <= 4, [b['links'], b['fresh']])
    check('no program linked when the view changes', c['links'] == 0 and d['links'] == 0, [c['links'], d['links']])
    check('the glow is out in FPV and lit in chase', d['glow'] == [True, 0] and c['glow'][1] > 0, [c['glow'], d['glow']])
    # the same frozen frame, FPV, on the ground at the start (the glow's 1.3 units reach the quay): put out against hidden
    r = json.loads(await J("""(() => { const G = __game; __stop(); __kp.T = performance.now(); const g = G.drone.glow;
      const a1 = __shot(), a2 = __shot(); g.visible = false; __shot(); const b1 = __shot(); g.visible = true; __shot(); const a3 = __shot();
      g.intensity = 0.3; __shot(); const lit = __shot(); g.intensity = 0; __shot();
      const out = { self: __diff(a1, a2), hidden: __diff(a1, b1), back: __diff(a1, a3), lit: __diff(a1, lit) }; __go(); return out; })()"""))
    print('FPV frozen frame:', r, flush=True)
    check('the frozen frame is drawn twice the same', r['self']['pixels'] == 0, r['self'])
    check('FPV with the glow put out = FPV with the glow hidden, pixel for pixel', r['hidden']['pixels'] <= TOL and r['back']['pixels'] <= TOL, r['hidden'])
    print('   (for scale: the glow lit in that FPV frame changes %d pixels)' % r['lit']['pixels'])
    await page.screenshot(path='/home/claude/test/kp-drone-fpv.jpg', type='jpeg', quality=80)
    # in a menu a change of the count compiles the whole scene there: nothing is left for the flight
    await page.evaluate("__game.openMenu('pause')"); await page.wait_for_timeout(600)
    e = await step("combat on, in the pause", "__game.setCombat(true)", 9000)
    f = await step('resume and look around', "(() => { __game.resumeGame(); __game.settings.cam = 'chase'; })()")
    print('   (combat: %d programs linked in the menu, %d after)' % (e['links'], f['links']))
    await page.evaluate("__game.setCombat(false)")

if 'quad' in PART:
    await page.evaluate("(() => { __game.setPlay('libre'); __game.settings.cam = 'chase'; __game.startGame(); })()"); await page.wait_for_timeout(4000)
    r = json.loads(await J("""(() => { const G = __game, T3 = G.THREE, d = G.drone, R = G.renderer; __stop(); __kp.T = performance.now();
      const welded = d.quadG, props = d.props.slice(), glow = d.glow, disc = d.discMat, blade = d.bladeMat;
      d.quadG = new T3.Group(); d.props.length = 0; G.buildQuad(true); const raw = d.quadG, rawGlow = d.glow;
      raw.traverse((o) => { if (o.isMesh && o.material.transparent) o.userData.noAO = true; });
      d.discMat.opacity = disc.opacity; d.bladeMat.opacity = blade.opacity; d.bladeMat.depthWrite = blade.depthWrite; d.props.forEach((p, i) => { p.blade.rotation.y = props[i].blade.rotation.y; });
      const count = (g) => { let n = 0, tris = 0; g.traverse((o) => { if (o.isMesh) { n++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } }); return [n, tris]; };
      const calls = () => { const f = R.renderBufferDirect, t = [0, 0]; R.renderBufferDirect = function (cam, sc, geo, mat, obj) { for (let p = obj; p; p = p.parent) if (p === d.group) { t[mat.isMeshDepthMaterial || mat.isMeshDistanceMaterial ? 1 : 0]++; break; } return f.apply(this, arguments); }; try { G.renderFrame(0, __kp.T); } finally { R.renderBufferDirect = f; } return t; };
      const use = (w) => { welded.visible = w; raw.visible = !w; __shot(); __shot(); };
      const out = { meshes: { welded: count(welded), raw: count(raw) }, views: {} };
      use(true); out.calls = { welded: calls() }; use(false); out.calls.raw = calls();
      const cam = G.camera, p0 = cam.position.clone(), q0 = cam.quaternion.clone(), fwd = new T3.Vector3(-Math.sin(d.yaw), 0, -Math.cos(d.yaw));
      const views = { chase: null, front: [0.42, 0.1, 0], above: [-0.05, 0.75, 0], side: [0.02, 0.06, 0.4], under: [0.25, -0.09, 0.1] };
      for (const k in views) { const v = views[k]; if (v) { cam.position.copy(d.pos).addScaledVector(fwd, v[0]); cam.position.y += v[1]; cam.position.x += -fwd.z * v[2]; cam.position.z += fwd.x * v[2]; cam.lookAt(d.pos); } cam.updateMatrixWorld(true);
        use(true); const a1 = __shot(), a2 = __shot(); use(false); const b = __shot(); welded.visible = false; raw.visible = false; __shot(); const none = __shot();
        cam.position.x += 1e-5; cam.updateMatrixWorld(true); use(true); const j = __shot(); cam.position.x -= 1e-5; cam.updateMatrixWorld(true);      // for scale: the welded quad again, the camera 40 microns aside
        out.views[k] = { self: __diff(a1, a2).pixels, weldedVsRaw: __diff(a1, b), craftPixels: __diff(a1, none).pixels, jitter: __diff(a1, j) }; }
      cam.position.copy(p0); cam.quaternion.copy(q0); cam.updateMatrixWorld(true);
      d.group.remove(raw); raw.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); d.quadG = welded; d.props.length = 0; d.props.push(...props); d.glow = glow; d.discMat = disc; d.bladeMat = blade; welded.visible = true; __shot();
      return out; })()"""))
    print('meshes [count, triangles]:', r['meshes'], '| draw calls of the craft [frame, shadow]:', r['calls'], flush=True)
    for k, v in r['views'].items(): print('   view %-6s self %d | welded vs raw %s | pixels the craft and its shadow change %d | the camera 40 microns aside %s' % (k, v['self'], v['weldedVsRaw'], v['craftPixels'], v['jitter']), flush=True)
    check('same triangles welded and raw', r['meshes']['welded'][1] == r['meshes']['raw'][1], r['meshes'])
    check('fewer draw calls', r['calls']['welded'][0] < r['calls']['raw'][0] and r['calls']['welded'][1] < r['calls']['raw'][1], r['calls'])
    check('each view is drawn twice the same', all(v['self'] == 0 for v in r['views'].values()))
    check('the craft is in each view', all(v['craftPixels'] > 500 for v in r['views'].values()), [v['craftPixels'] for v in r['views'].values()])
    # Not bit for bit: the welded parts carry their place in their vertices (rounded to 32 bits on the page) where the raw ones are placed by a
    # matrix on the card, so a pixel on an edge or where two parts cross can fall the other way, and a flat face near a 0.5/255 lighting
    # boundary can round by 1/255 (max <= 1). Allowed here: at most 0.05 % of the craft's pixels with > 1/255 difference (TOL=n: total pixels).
    check('welded = raw but for 1-LSB rounding and edges (at most 0.05 % of the craft\u2019s pixels > 1/255)', all((v['weldedVsRaw']['pixels'] <= TOL if TOL else (v['weldedVsRaw']['over1'] <= v['craftPixels'] * 0.0005 and v['weldedVsRaw']['pixels'] <= v['craftPixels'] * 0.002)) for v in r['views'].values()), [(v['weldedVsRaw']['pixels'], v['weldedVsRaw']['over1'], v['weldedVsRaw']['max']) for v in r['views'].values()])
    await page.screenshot(path='/home/claude/test/kp-drone-quad.jpg', type='jpeg', quality=80)
    # the hubs turn, in flight
    await page.evaluate("__go()")
    h0 = json.loads(await J("__game.drone.props.map((p) => p.blade.rotation.y)")); await page.wait_for_timeout(700); h1 = json.loads(await J("__game.drone.props.map((p) => p.blade.rotation.y)"))
    check('the four hubs turn, two each way', all(a != b for a, b in zip(h0, h1)) and sorted((b - a > 0) for a, b in zip(h0, h1)) == [False, False, True, True], [round(b - a, 2) for a, b in zip(h0, h1)])
    m = json.loads(await J("""(() => { const G = __game, g = G.iaMesh(1), P = g.userData.props; let lights = 0, col = 0, meshes = 0; g.traverse((o) => { if (o.isPointLight && o.visible) lights++; if (o.isMesh) { meshes++; if (o.material.color && o.material.color.getHex() === G.IA.COL[1] && o.material.emissive) col++; } });
      return { hubs: P.map((p) => !!(p.blade && p.blade.isGroup && p.blade.children.length === 3 && p.blade !== G.drone.props[0].blade)), lights, coloured: col, meshes }; })()"""))
    check('the clone of a rival has its four hubs with three blades, no counted light, its colour', all(m['hubs']) and len(m['hubs']) == 4 and m['lights'] == 0 and m['coloured'] >= 13, m)
if 'hud' in PART:
    await page.evaluate("(() => { __game.setPlay('course'); __game.iaSetN(0); __game.settings.cam = 'fpv'; __game.setMode('assist'); __game.startGame(); __game.cine.puppet = true; __game.drone.vel.set(0, 0, 0); })()"); await page.wait_for_timeout(1500)      # puppet: holds the craft completely still on a sloped street while updateHud still runs every frame
    await page.evaluate("""(() => { window.__mut = { n: 0, by: {} }; const ids = ['arrow', 'dogarrow', 'sticks', 'fpvmark', 'reticle'];
      for (const id of ids) new MutationObserver((L) => { __mut.n += L.length; __mut.by[id] = (__mut.by[id] || 0) + L.length; }).observe(document.getElementById(id), { attributes: true, childList: true, characterData: true, subtree: true });
      window.__fr = 0; const f = () => { __fr++; requestAnimationFrame(f); }; requestAnimationFrame(f); })()""")
    await page.wait_for_timeout(1500); await page.evaluate("(() => { __mut.n = 0; __mut.by = {}; __fr = 0; })()"); await page.wait_for_timeout(3000)
    r = json.loads(await J("({ n: __mut.n, by: __mut.by, frames: __fr, arrow: { hidden: arrow.hidden, on: arrow.classList.contains('on'), txt: arrow.lastElementChild.textContent, tf: arrow.style.transform }, sticks: document.getElementById('sticks').hidden, mark: document.getElementById('fpvmark').style.display, thr: document.getElementById('sb-thr').textContent, state: __game.game.state, landed: !!__game.drone.landed, speed: __game.drone.vel.length() })"))
    await page.evaluate("__game.cine.puppet = false")
    print('landed, still, %d frames: %d DOM mutations %s | %s' % (r['frames'], r['n'], r['by'], {k: r[k] for k in ('arrow', 'sticks', 'mark', 'thr', 'state', 'landed', 'speed')}), flush=True)
    check('frames were drawn', r['frames'] > 5, r['frames'])
    check('no DOM write on the flight screen while nothing changes', r['n'] == 0, r['by'])
    check('the sticks and the FPV mark are shown (the pointer hides by itself: the first gate is in view and near)', r['arrow']['txt'].endswith(' m') and r['mark'] == '' and r['state'] == 'play' and r['speed'] < 1e-3, r['arrow'])
    # moved: the label is the distance to the next gate, as the game computes it
    r = json.loads(await JA("""(async () => { const G = __game, d = G.drone, g = G.world.gates[G.game.next], S = G.city.col.S; const out = [];
      for (const k of [-0.6, -1.2, -2]) { const p = d.pos.clone().lerp(g.pos, k); p.y = d.pos.y; G.placeDrone(p, d.yaw + 0.4, false);      // away from the gate: nearer than 12 units and in view, the pointer hides
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
        const dist = g.pos.distanceTo(d.pos) * S, want = dist < 100 ? dist.toFixed(1) + ' m' : dist.toFixed(0) + ' m'; out.push({ want, got: arrow.lastElementChild.textContent, hidden: arrow.hidden, tf: arrow.style.transform }); }
      arrow.hidden = true; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); out.push({ shownAgain: !arrow.hidden });
      return out; })()"""))
    print('moved:', r, flush=True)
    def close(a, b):
        try: return abs(float(a.split()[0]) - float(b.split()[0])) <= 3.0          # the craft falls a little between the frame and the reading
        except Exception: return False
    check('the pointer follows: shown, its distance is the one to the gate after each move', all(close(q['want'], q['got']) and not q['hidden'] for q in r[:3]) and len({q['tf'] for q in r[:3]}) > 1, [(q['want'], q['got']) for q in r[:3]])
    check('a pointer hidden by another hand is shown again', r[3]['shownAgain'])

if 'mini' in PART:
    await page.evaluate("(() => { __game.setPlay('course'); __game.iaSetN(0); __game.setMode('assist'); __game.settings.cam = 'chase'; __game.setMini(true); __game.startGame(); __game.cine.puppet = true; __game.drone.vel.set(0, 0, 0); })()")      # course with 0 AI rivals: gates on the map, craft held still while checking draw skip
    await page.wait_for_timeout(1500)
    r = json.loads(await JA("""(async () => { const G = __game, M = G.mini, d = G.drone, W = G.world, wait = (n) => new Promise((r) => { const f = () => (--n > 0 ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); });
      const g0 = () => M.cv && M.cv.getContext('2d'); let draws = 0, di = null, g = null;
      for (let i = 0; i < 300; i++) { await wait(2); g = g0(); if (!g || M.cv.hidden) continue; if (!di) { di = g.drawImage; g.drawImage = function () { draws++; return di.apply(g, arguments); }; M.dirty = true; } if (draws) break; }
      const out = { img: draws > 0, size: M.cv.width, steps: [] }; await wait(20); draws = 0; let fr = 0; const cnt = () => { fr++; requestAnimationFrame(cnt); }; requestAnimationFrame(cnt);
      await wait(90); out.still = { frames: fr, draws, state: G.game.state, speed: d.vel.length(), rivals: !!(G.ia && G.ia.group.visible && G.ia.bots.some((b) => b.mesh && b.mesh.visible)) };                                              // landed at the start: nothing moves
      __stop(); await new Promise((r) => setTimeout(r, 300));
      const px = () => g.getImageData(0, 0, M.cv.width, M.cv.height).data, diff = (a, b) => { let n = 0, mx = 0; for (let i = 0; i < a.length; i++) { const e = Math.abs(a[i] - b[i]); if (e) { n++; if (e > mx) mx = e; } } return [n, mx]; };
      // each change: the drawing of the frame (which may skip), then a forced full drawing of the same state
      const stepOf = (name, change, mustDraw) => { change(); const d0 = draws; G.miniFrame(0); const drew = draws - d0, a = px(); M.dirty = true; G.miniFrame(0); const b = px(), e = diff(a, b); out.steps.push({ name, drew, mustDraw, diff: e }); };
      const dpr = M.cv.width / M.cv.clientWidth, kk = () => (M.cv.clientWidth / 2 - 3) / (M.rad / G.city.col.S);
      stepOf('nothing', () => {}, 0);
      stepOf('moved 3 units', () => { d.pos.x += 3; }, 1);
      stepOf('nothing again', () => {}, 0);
      stepOf('turned 0.2 rad', () => { d.yaw += 0.2; }, 1);
      stepOf('next gate', () => { G.game.next++; }, 1);
      stepOf('next gate back', () => { G.game.next--; }, 1);
      stepOf('a gate moved', () => { W.gates[2].pos.x += 4; }, 1); stepOf('the gate put back', () => { W.gates[2].pos.x -= 4; }, 1);
      const swap = () => { const a = W.gates[1].pos.clone(); W.gates[1].pos.copy(W.gates[3].pos); W.gates[3].pos.copy(a); };
      stepOf('two gates swapped', swap, 1); stepOf('swapped back', swap, 1);
      stepOf('the start moved', () => { W.spawn.pos.z += 2; }, 1); stepOf('the start back', () => { W.spawn.pos.z -= 2; }, 1);
      stepOf('higher (wider disc)', () => { d.pos.y += 60; M.snap = true; }, 1);
      stepOf('hidden and shown', () => { G.setMini(false); G.miniFrame(0); G.setMini(true); }, 1);
      stepOf('a 20th of a device pixel', () => { d.pos.x += 0.05 / dpr / kk(); }, 0);
      stepOf('half a device pixel', () => { d.pos.x += 0.5 / dpr / kk(); }, 1);
      stepOf('yaw, a 20th of a pixel at the rim', () => { d.yaw += 0.05 / dpr / (M.cv.clientWidth / 2); }, 0);
      g.drawImage = di; __go(); return out; })()"""))
    print('photo drawn %s, canvas %d px | landed and still: %d frames, %d drawings of the photo' % (r['img'], r['size'], r['still']['frames'], r['still']['draws']), flush=True)
    for q in r['steps']: print('   %-34s drew %d (expected %d) | canvas against a forced full drawing: %d bytes differ, at most %d' % (q['name'], q['drew'], q['mustDraw'], q['diff'][0], q['diff'][1]), flush=True)
    check('the photograph is on the map', r['img'])
    check('landed and still: the map is not drawn again', r['still']['frames'] > 5 and r['still']['draws'] == 0, r['still'])
    check('every change of what the map shows draws it again, and only a change', all(q['drew'] == q['mustDraw'] for q in r['steps']), [(q['name'], q['drew']) for q in r['steps'] if q['drew'] != q['mustDraw']])
    check('after each change the canvas is the forced full drawing, byte for byte', all(q['diff'][0] == 0 for q in r['steps'] if q['mustDraw']), [(q['name'], q['diff']) for q in r['steps'] if q['mustDraw'] and q['diff'][0]])
    check('nothing changed: byte for byte the same', all(q['diff'][0] == 0 for q in r['steps'] if q['name'] == 'nothing again'))
    print('   the canvas as the flight left it against a full drawing (what the tenth of a pixel leaves):', r['steps'][0]['diff'])
    print('   under the tolerance (not drawn again):', [(q['name'], q['diff']) for q in r['steps'] if not q['mustDraw'] and not q['name'].startswith('nothing')])
    await page.screenshot(path='/home/claude/test/kp-drone-mini.jpg', type='jpeg', quality=80, clip={'x': 1000, 'y': 0, 'width': 280, 'height': 260})
    await page.evaluate("__game.cine.puppet = false")

if 'amb' in PART:
    r = json.loads(await J("""(() => { const G = __game, log = [], A = { x: { gain: { setTargetAtTime: (v, t, tau) => log.push([v, tau]) } } }, was = G.amb.aLast; G.amb.aLast = {};
      let v = 0.02, bad = 0, last = NaN, n = 0, zeros = 0, zeroSent = 0; const seq = [];
      for (let i = 0; i < 4000; i++) { if (i % 500 === 499) v = 0; else if (v === 0) v = 0.02; else v *= 1 + (Math.sin(i * 0.37) * 0.0015); seq.push(v); }
      for (const q of seq) { const m = log.length; G.ambGain(A, 'x', q, 0); n++; if (log.length > m) { if (q === 0) zeroSent++; last = q; } else if (q !== last && !(q !== 0 && last > 0 && Math.abs(q - last) <= 0.004 * last)) bad++; if (q === 0) zeros++; }
      G.amb.aLast = was; return { n, sent: log.length, bad, zeros, zeroSent, first: log[0], tau: [...new Set(log.map((l) => l[1]))] }; })()"""))
    print('ambGain over a drifting gain with silences:', r, flush=True)
    check('the first value is given, with the 0.4 s time constant', r['first'] == [0.02, 0.4] and r['tau'] == [0.4], r['first'])
    check('a target not given is within 0.4 % of the last one given, never across silence', r['bad'] == 0 and r['zeroSent'] == r['zeros'], r)
    check('far fewer automation events than frames', r['sent'] < r['n'] / 3, [r['sent'], r['n']])
    await page.evaluate("(() => { __game.setPlay('libre'); __game.setAmbChoice('jour'); __game.startGame(); __game.initAudio(); })()"); await page.wait_for_timeout(3000)
    r = json.loads(await JA("""(async () => { const G = __game, A = G.amb.audio; if (!A) return { audio: false, ctx: !!G.audio.ctx };
      const n = {}; for (const k of Object.keys(A)) { const p = A[k].gain, f = p.setTargetAtTime; n[k] = []; p.setTargetAtTime = function (v, t, tau) { n[k].push(v); return f.call(p, v, t, tau); }; }
      let fr = 0; const cnt = () => { fr++; requestAnimationFrame(cnt); }; requestAnimationFrame(cnt); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await wait(3000); const steady = { frames: fr, calls: Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v.length])) }; for (const k in n) n[k].length = 0;
      G.setAmbiance('orage'); await wait(2500); const storm = Object.fromEntries(Object.entries(n).map(([k, v]) => [k, [v.length, v[0]]])); for (const k in n) n[k].length = 0;
      G.openMenu('pause'); await wait(1500); const paused = Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v.slice(-1)[0]])); for (const k in n) n[k].length = 0;
      G.resumeGame(); await wait(1500); const resumed = Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v.slice(-1)[0]]));
      G.setAmbiance('jour'); return { audio: true, steady, storm, paused, resumed }; })()"""))
    print('in flight:', r, flush=True)
    check('the ambiance has its sounds', r.get('audio'), r)
    if r.get('audio'):
        check('under a steady sky: no automation event (before: four a frame)', r['steady']['frames'] > 5 and sum(r['steady']['calls'].values()) == 0, r['steady'])
        check('the storm: the rain is given its level, once', r['storm']['rain'][0] == 1 and abs(r['storm']['rain'][1] - 0.5 * 0.16) < 1e-9, r['storm'])
        check('pause silences the rain, the flight gives it back', r['paused'].get('rain') == 0 and abs((r['resumed'].get('rain') or 0) - 0.08) < 1e-9, [r['paused'], r['resumed']])
print('RESULT', 'PASS' if ok[0] else 'FAIL')
