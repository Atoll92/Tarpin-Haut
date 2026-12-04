# Trams, lamps, buses, boats, islands after the performance work of 4 December 2026 (27-tram.js, 28-bateaux.js, 29-lampes.js, 30-bus.js,
# 42-iles.js): the rectangle cache of tramDistrict, one rebuild a frame, bus heights a few lines a frame, transPrefetch / transPrebuild,
# the islands asked for together, lamp posts left out of a view that does not hold them, fixed matrices. Exact checks, no timing:
#   PART=ab      Vieux-Port, then jumps to Arenc, the Prado, the Pointe Rouge (districts built, swapped, dropped). After each, every height
#                of every tram track, tram line and bus route (P.Y, P.own, P.Ys) and every lamp post against what the code of before gives
#                for the districts built at that moment (the old tramDistrict over districtRects, written again here). Then everything is
#                torn down and built again by transPrebuild with requestAnimationFrame dead (a hidden tab): same arrays, bounded wait.
#   PART=iles    the office level: transPrefetch('marseille') asks for nothing; transPrefetch() asks for the four JSON files and the
#                islands at once; every island's pictures are asked for before the first one has come; each getImageData runs in a task of
#                its own; a second call asks for nothing.
#   PART=lampes  the Canebière and the Vieux-Port at night, eight headings: the same frame drawn with the posts culled by the view, not
#                culled, and not culled again: identical pictures (PNG compared in the page), draw calls and triangles of each; every
#                instance inside its mesh's sphere; every fixed object's world matrix is the one it would have with matrixAutoUpdate.
#   PART=pre     needs a page built with the two guarded calls of the « ville » package in 07-city.js, served as pre.html (see the end of
#                this file): the four JSON files are asked for while the pack comes, and trams, lamps, buses and boats are built when the
#                loading screen goes.
# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k75.py      (PART=ab,iles,lampes by default)
import json, os, time
async def J(js): return json.loads(await page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"))
PARTS = os.environ.get('PART', 'ab,iles,lampes').split(','); fails = []
def verdict(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name, info)
    if not ok: fails.append(name)
async def ready():
    for n in range(240):
        await page.wait_for_timeout(1500)
        if await page.evaluate("!!(__game.world.city && __game.city.col) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return n
async def open_(q, pg='index.html'):
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/' + pg + '?' + q); n = await ready()
    await page.evaluate("__game.setPlay('libre'); __game.startGame()"); await page.wait_for_timeout(1000); return n
HELP = r"""(() => { const G = __game, T = window.T = { t: 1e7 };
  T.col = (i) => { const L = G.dist.list; if (!L) return i === 0 && G.city.col ? [G.city.col, G.city.off] : null; return i === G.dist.cur ? (G.city.col ? [G.city.col, G.city.off] : null) : L[i] && L[i].state && L[i].state.col ? [L[i].state.col, L[i].state.off] : null; };
  T.inside = (i, x, z) => G.districtRects(G.dist.list[i], i).some((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
  T.old = (x, z) => { const L = G.dist.list; if (!L) return G.city.col ? 0 : -1;                                   // tramDistrict as it was before 4 December 2026
    for (let i = 0; i < L.length; i++) { if (i !== G.dist.cur && !L[i].state) continue; for (const r of G.districtRects(L[i], i)) if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) return i; } return -1; };
  T.settled = () => { const L = G.dist.list; return !G.bus.job && !G.dist.job && [G.tram, G.lampes, G.bus].every((M) => !!M.root && L.every((d, i) => (M.seen[i] || null) === ((T.col(i) || [null])[0]))); };
  T.check = () => { const f = new Float32Array(1), R = { built: G.dist.list.map((d, i) => (T.col(i) ? d.id.replace('global', 'g') : '')).filter(Boolean), cur: G.dist.list[G.dist.cur].id, pts: 0, owned: 0, overlap: 0, bad: 0, smooth: 0, why: {} }, bad = (w) => { R.bad++; R.why[w] = (R.why[w] || 0) + 1; };
    const path = (P, skip, sm, tag) => { for (let k = 0; k < P.n; k++) { const x = P.X[k], z = P.Z[k], i0 = T.old(x, z), c0 = i0 >= 0 ? T.col(i0) : null, o = P.own[k], sk = !!(skip && skip[k]); R.pts++;
        if (o >= 0) { R.owned++; const c = T.col(o); if (!c || sk) { bad(tag + ':owned-wrongly'); continue; } if (o !== i0) { if (T.inside(o, x, z)) R.overlap++; else { bad(tag + ':other-district'); continue; } }
          f[0] = c[0].groundAt(x - c[1].x, z - c[1].z) + c[1].y; if (!Object.is(f[0], P.Y[k])) bad(tag + ':height'); }
        else { if (!Number.isNaN(P.Y[k])) bad(tag + ':height-left'); if (c0 && !sk) bad(tag + ':not-owned'); } }
      if (sm) for (let k = 0; k < P.n; k++) { R.smooth++; if (P.Y[k] !== P.Y[k]) { if (!Number.isNaN(P.Ys[k])) bad(tag + ':smooth-nan'); continue; } let s = 0, c = 0; for (let j = Math.max(0, k - 4); j <= Math.min(P.n - 1, k + 4); j++) if (P.Y[j] === P.Y[j]) { s += P.Y[j]; c++; } f[0] = Math.max(s / c, P.Y[k] - 0.03); if (!Object.is(f[0], P.Ys[k])) bad(tag + ':smooth'); } };
    for (const P of G.tram.ways) path(P, null, false, 'way'); for (const P of G.tram.lines) path(P, P.tun, true, 'tram'); for (const P of G.bus.lines) path(P, null, true, 'bus');
    // the lamps: the posts a district must have, as lampesBuildDistrict reckoned them with the old tramDistrict
    const S = G.city.col.S, u = 1 / S, A = G.lampes.data.p, L = G.dist.list, want = L.map(() => null); R.posts = 0; R.glows = 0;
    L.forEach((d, i) => { const c = T.col(i); if (c) { const D = i === G.dist.cur ? G.city.data : d.state.data; want[i] = { keep: [], glow: 0, low: 0, n: [0, 0, 0], sea: (0.4 - D.head.alt0) / S + c[1].y, c }; } });
    for (let k = 0; k < A.length; k += 3) { const x = A[k] / 10 / S, z = A[k + 1] / 10 / S, kind = A[k + 2], i = T.old(x, z), W = i >= 0 ? want[i] : null; if (!W) continue; const y = W.c[0].groundAt(x - W.c[1].x, z - W.c[1].z) + W.c[1].y; if (y < W.sea + 0.3 * u) continue;
      if (kind === 9 || kind === 7) { W.low++; continue; } if (kind === 8 || (G.LITE && kind === 1)) { W.glow++; continue; } W.n[kind]++; W.glow++; if (kind !== 1) W.keep.push(x, y, z); }
    L.forEach((d, i) => { const W = want[i], Gp = G.lampes.parts[i]; if (!W) { if (Gp) bad('lamps:left-behind'); if (G.tram.parts[i]) bad('tram:part-left-behind'); return; } if (!Gp) { bad('lamps:missing'); return; } if (!G.tram.parts[i]) bad('tram:part-missing');
      const U = Gp.userData, K = Float32Array.from(W.keep); R.posts += U.n[0] + U.n[1] + U.n[2]; R.glows += U.glow + U.low; if (U.glow !== W.glow || U.low !== W.low || U.n.join() !== W.n.join()) bad('lamps:count'); if (U.posts.length !== K.length || U.posts.some((v, q) => !Object.is(v, K[q]))) bad('lamps:posts');
      let inst = 0; for (const m of Gp.children) if (m.isInstancedMesh) inst += m.count; if (inst !== W.n[0] + W.n[1] + W.n[2]) bad('lamps:instances'); });
    return R; };
  T.snap = () => { const h = (a) => { let x = 2166136261; const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i++) { x ^= b[i]; x = Math.imul(x, 16777619); } return (x >>> 0).toString(16) + ':' + a.length; };
    return { way: G.tram.ways.map((P) => h(P.Y) + h(P.own)), tram: G.tram.lines.map((P) => h(P.Y) + h(P.own) + h(P.Ys)), bus: G.bus.lines.map((P) => h(P.Y) + h(P.own) + h(P.Ys)), lamps: Array.from(G.lampes.parts, (p) => (p ? h(p.userData.posts) + ':' + p.userData.n + ':' + p.userData.glow + ':' + p.userData.low + ':' + p.children.length : '')), parts: Array.from(G.tram.parts, (p) => (p ? p.children.map((m) => (m.geometry ? h(m.geometry.attributes.position.array) : '') + (m.isInstancedMesh ? h(m.instanceMatrix.array) : '')).join() : '')), flat: [G.tram.flat.length, G.bus.flat.length, G.boats.list.length] }; };
})()"""
async def settle(tag):
    for n in range(200):
        await page.wait_for_timeout(500)
        if await page.evaluate("T.settled()"): break
    else: print('  not settled', tag)
    await page.wait_for_timeout(1200)
    if not await page.evaluate("T.settled()"): await page.wait_for_timeout(3000)
    r = await J("T.check()"); verdict('arrays ' + tag, r['bad'] == 0 and r['owned'] > 0, json.dumps(r)); return r
if 'ab' in PARTS:
    await open_('lieu=vieux-port'); await page.evaluate(HELP)
    ids = await J("__game.dist.list.map((d) => d.id)")
    await settle('vieux-port')
    for name, x, z in [['global-n1', -260, -480], ['global-sud', 120, 560], ['global', -100, 90], ['global-s5', -330, 1500], ['global-s4', -150, 1300]][:int(os.environ.get('JUMPS', 5))]:
        j = ids.index(name)
        await page.evaluate("(async () => { const G = __game; G.drone.pos.x = %f; G.drone.pos.z = %f; G.drone.vel.set(0, 0, 0); await Promise.race([G.districtGoto(%d), new Promise((r) => setTimeout(r, 240000))]); G.drone.pos.y = G.world.groundAt(G.drone.pos.x, G.drone.pos.z) + 15; })()" % (x, z, j))
        await settle('after the jump to ' + name)
    # the rectangle list is made again only when the districts change: none remade over 200 frames of flight, and no array made by tramDistrict / tramCol
    r = await J("""(async () => { const G = __game, a = G.tramRc.a; let same = true; for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 50)); for (let k = 0; k < 500; k++) G.tramDistrict(Math.random() * 800 - 400, Math.random() * 2000 - 400); if (G.tramRc.a !== a) same = false; }
      const p = G.tramCol(G.dist.cur), q = G.tramCol(G.dist.cur), nb = G.dist.list.findIndex((d, i) => i !== G.dist.cur && d.state), pn = nb >= 0 ? G.tramCol(nb) : null; return { same, rects: a.length / 5, kept: p === q, neighbour: nb >= 0 ? G.tramCol(nb) === pn && pn[0] === G.dist.list[nb].state.col && pn[1] === G.dist.list[nb].state.off : 'none', cur: p[0] === G.city.col && p[1] === G.city.off }; })()""")
    verdict('rectangle list and pairs kept', r['same'] and r['kept'] and r['cur'] and r['neighbour'] in (True, 'none'), json.dumps(r))
    # torn down, then built again by transPrebuild in a page that draws no frame (requestAnimationFrame dead): same arrays, a bounded wait
    before = await J("T.snap()")
    r = await J("""(async () => { const G = __game; window.requestAnimationFrame = () => 0; await new Promise((r) => setTimeout(r, 300)); G.transLeave();
      const gone = !G.tram.root && !G.lampes.root && !G.bus.root && !G.boats.root, t0 = performance.now(); await G.transPrebuild(); const ms = Math.round(performance.now() - t0);
      const cur = G.dist.cur, c = G.city.col; return { gone, ms, tram: !!G.tram.root && !!G.tram.parts[cur] && G.tram.seen[cur] === c, lamps: !!G.lampes.root && !!G.lampes.parts[cur] && G.lampes.seen[cur] === c, bus: !!G.bus.root && G.bus.seen[cur] === c && !G.bus.job, boats: !!G.boats.root, flat: [G.tram.flat.length, G.bus.flat.length] }; })()""")
    verdict('transPrebuild without frames', r['gone'] and r['tram'] and r['lamps'] and r['bus'] and r['boats'] and r['ms'] < 5000, json.dumps(r))
    # the neighbours' share is then built by the updates, one district a frame (frames stepped by hand, 33 ms)
    r = await J("""(() => { const G = __game, cnt = () => [G.tram, G.lampes, G.bus].map((M) => M.seen.filter((v) => v).length); let n = 0, steps = 0, two = 0, slices = 0;
      for (; n < 400 && !T.settled(); n++) { const a = cnt(), j = G.bus.job ? G.bus.job.k : -1; T.t += 33; G.frame(T.t); const b = cnt(), ch = b.filter((v, k) => v !== a[k]).length, sl = j >= 0 && (!G.bus.job || G.bus.job.k !== j) ? 1 : 0; if (ch) steps++; if (sl) slices++; if (ch + sl > 1) two++; }
      return { frames: n, steps, busSlices: slices, twoInAFrame: two, settled: T.settled() }; })()""")
    verdict('one rebuild a frame', r['settled'] and r['twoInAFrame'] == 0, json.dumps(r))
    after = await J("T.snap()"); same = {k: before[k] == after[k] for k in before}      # `parts` (the rails' own geometry) may differ: a stretch across a border is drawn only when the district beyond was built first, as before
    verdict('same arrays after transPrebuild', all(v for k, v in same.items() if k != 'parts'), json.dumps(same))
    r = await J("T.check()"); verdict('arrays after transPrebuild', r['bad'] == 0, json.dumps({k: r[k] for k in ('built', 'pts', 'owned', 'bad', 'why', 'posts')}))
if 'iles' in PARTS:
    reqs = []; t0 = time.time()
    page.on('request', lambda q: reqs.append(['start', round(time.time() - t0, 3), q.url.split('/')[-1]]) if '/levels/global/' in q.url else None)
    page.on('requestfinished', lambda q: reqs.append(['end', round(time.time() - t0, 3), q.url.split('/')[-1]]) if '/levels/global/' in q.url else None)
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html'); await page.wait_for_timeout(6000)
    lvl = await J("({ city: !!__game.world.city, id: __game.world.cityId || '' })"); n0 = len(reqs)
    await page.evaluate("""(() => { const P = CanvasRenderingContext2D.prototype, g = P.getImageData, ch = new MessageChannel(); let busy = false; window.GI = { n: 0, same: 0 }; ch.port1.onmessage = () => { busy = false; };
      P.getImageData = function (...a) { GI.n++; if (busy) GI.same++; busy = true; ch.port2.postMessage(0); return g.apply(this, a); }; })()""")
    await page.evaluate("__game.transPrefetch('marseille'); __game.transPrefetch('bb')"); await page.wait_for_timeout(800)
    verdict('nothing asked for outside Marseille global', len(reqs) == n0, 'level %s, %d requests' % (lvl, len(reqs) - n0))
    r = await J("""(async () => { const G = __game; G.transPrefetch('global-s1'); G.transPrefetch(); const I = await G.iles.load; for (let i = 0; i < 100 && !(G.tram.data && G.lampes.data && G.boats.data && (G.LITE || G.bus.data)); i++) await new Promise((r) => setTimeout(r, 100));
      return { grids: I ? Object.keys(I.grids).sort().join() : null, px: I ? Object.values(I.grids).every((g) => g.px && g.px.length === g.nx * g.nz * 4 && g.photo) : false, tram: !!G.tram.data, lampes: !!G.lampes.data, bus: !!G.bus.data, boats: !!G.boats.data, GI }; })()""")
    await page.wait_for_timeout(500); mine = reqs[n0:]; names = [q[2] for q in mine if q[0] == 'start']
    js = [q for q in mine if q[0] == 'start' and q[2] in ('tram.json', 'lampes.json', 'bus.json', 'bateaux.json', 'iles.json')]
    pics = [q for q in mine if q[2].startswith('iles-')]; first_end = min([q[1] for q in pics if q[0] == 'end'] or [0]); last_start = max([q[1] for q in pics if q[0] == 'start'] or [1e9])
    verdict('the five JSON files asked for at once, once each', len(js) == 5 and len(set(names)) == len(names) and max(q[1] for q in js) <= min([q[1] for q in mine if q[0] == 'end'] or [1e9]), json.dumps(js))      # all asked for before the first answer has come (the times are the harness's, late under load)
    verdict('the islands asked for together', len([q for q in pics if q[0] == 'start']) == 14 and last_start <= first_end, 'last asked at %.3f s, first come at %.3f s, %d pictures' % (last_start, first_end, len(pics) // 2))
    verdict('islands read, each getImageData in a task of its own', r['grids'] == 'frioul,if,jarre,maire,plane,riou,tiboulen' and r['px'] and r['GI']['n'] == 7 and r['GI']['same'] == 0 and r['tram'] and r['lampes'] and r['bus'] and r['boats'], json.dumps(r))
    n1 = len(reqs); await page.evaluate("__game.transPrefetch(); __game.transPrefetch('global')"); await page.wait_for_timeout(800)
    verdict('a second call asks for nothing', len(reqs) == n1)
if 'lampes' in PARTS:
    await open_('lieu=vieux-port'); await page.evaluate(HELP)
    for n in range(120):
        await page.wait_for_timeout(500)
        if await page.evaluate("T.settled()"): break
    await page.evaluate("__game.QUALITY.medium.samples = 0; __game.setQuality('medium', true); __game.setAmbiance('nuit'); __game.settings.cam = 'chase'"); await page.wait_for_timeout(5000)
    r = await J("""(async () => { const G = __game, V = G.drone.pos.constructor, S = G.city.col.S, I = G.renderer.info, posts = [], out = { views: [] }; window.requestAnimationFrame = () => 0; await new Promise((r) => setTimeout(r, 400));
      for (const p of G.lampes.parts) if (p) for (const m of p.children) if (m.isInstancedMesh) posts.push(m);
      // every instance inside its mesh's sphere; every fixed thing where matrixAutoUpdate would put it (nothing here is moved, turned or scaled)
      let outside = 0, inst = 0, unfrozen = 0, moved = 0, fixed = 0; const M = new G.scene.matrix.constructor(), c = new V();
      for (const m of posts) { const gs = m.geometry.boundingSphere, B = m.boundingSphere; if (!B || !m.frustumCulled) { outside += m.count; continue; } for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); c.copy(gs.center).applyMatrix4(M); inst++; if (c.distanceTo(B.center) + gs.radius * M.getMaxScaleOnAxis() > B.radius * (1 + 1e-6)) outside++; } }
      const idm = new G.scene.matrix.constructor().elements, chk = (o) => { fixed++; if (o.matrixAutoUpdate) unfrozen++; const e = o.matrixWorld.elements, f = o.matrix.elements; if (o.position.lengthSq() || o.scale.x !== 1 || o.scale.y !== 1 || o.scale.z !== 1 || o.quaternion.w !== 1 || e.some((v, k) => v !== idm[k]) || f.some((v, k) => v !== idm[k])) moved++; };
      G.lampes.root.traverse(chk); for (const p of G.tram.parts) if (p) p.traverse(chk);
      out.posts = { meshes: posts.length, instances: inst, outside, fixed, unfrozen, moved };
      const cam = (x, z, h, a) => { const gy = G.citySurf(x, z), P = new V(x, Math.max(0, gy) + h / S, z), L = new V(x + Math.sin(a) * 60, P.y - 3 / S, z + Math.cos(a) * 60); G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = 60; G.drone.pos.set(x, P.y + 40 / S, z); G.drone.vel.set(0, 0, 0); G.drone.state = 'fly'; G.drone.landed = false; G.drone.group.visible = false; };
      const draw = (on) => { for (const m of posts) m.frustumCulled = on; I.autoReset = false; I.reset(); G.frame(T.t); const r = { calls: I.render.calls, tris: I.render.triangles, png: G.canvas.toDataURL('image/png') }; I.autoReset = true; return r; };
      for (const [x, z, h] of [[-60, 60, 9], [-98, 92, 14]]) for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + 0.3; cam(x, z, h, a); for (let i = 0; i < 20; i++) { T.t += 33; G.frame(T.t); } G.updateFacadeLod(1); await new Promise((r) => setTimeout(r, 600)); for (let i = 0; i < 6; i++) { T.t += 33; G.frame(T.t); }
        draw(false); const A = draw(false), B = draw(true), A2 = draw(false), B2 = draw(true); let shown = 0, inView = 0; for (const m of posts) if (m.visible) shown++;
        out.views.push({ at: [x, z, h, +a.toFixed(2)], night: +G.amb.uni.uNight.value.toFixed(2), postMeshesShown: shown, calls: [A.calls, B.calls], tris: [A.tris, B.tris], same: A.png === B.png, steady: A.png === A2.png, again: B.png === B2.png, bytes: A.png.length }); }
      for (const m of posts) m.frustumCulled = true; return out; })()""")
    p = r['posts']; verdict('every post inside its sphere, every fixed thing in place', p['meshes'] > 0 and p['outside'] == 0 and p['unfrozen'] == 0 and p['moved'] == 0, json.dumps(p))
    for v in r['views']: print('  view', json.dumps(v))
    steady = [v for v in r['views'] if v['steady']]
    verdict('same picture with the posts culled by the view', len(steady) >= 4 and all(v['same'] and v['again'] for v in steady) and all(v['calls'][1] <= v['calls'][0] for v in r['views']), '%d of %d views steady from one draw to the next; draw calls saved: %s' % (len(steady), len(r['views']), [v['calls'][0] - v['calls'][1] for v in r['views']]))
if 'pre' in PARTS:
    # a page with the « ville » package's calls: beside traficLoad() in loadCityData, `if (typeof transPrefetch === 'function') transPrefetch();`,
    # and after districtsEnter() in enterCity, `if (typeof transPrebuild === 'function') await transPrebuild();` (build.py of a patched copy, as pre.html)
    reqs = []; t0 = time.time()
    page.on('request', lambda q: reqs.append(['start', round(time.time() - t0, 3), q.url.split('/')[-1]]) if '/levels/global/' in q.url else None)
    page.on('requestfinished', lambda q: reqs.append(['end', round(time.time() - t0, 3), q.url.split('/')[-1]]) if '/levels/global/' in q.url else None)
    await page.add_init_script("""window.SNAP = []; addEventListener('DOMContentLoaded', () => { const el = document.getElementById('loading'); new MutationObserver(() => { const G = window.__game; if (!el.hidden || !G || !G.world.city || G.world.cityId !== 'global') return; const c = G.dist.cur;
      SNAP.push({ t: Math.round(performance.now()), tram: !!G.tram.root && !!G.tram.parts[c], trams: G.tram.flat ? G.tram.flat.length : 0, lamps: !!G.lampes.root && !!G.lampes.parts[c], bus: !!G.bus.root && G.bus.seen[c] === G.city.col && !G.bus.job, busOwned: G.bus.lines.reduce((a, P) => a + P.own.filter((v) => v >= 0).length, 0), boats: !!G.boats.root }); window.KEEP = [G.tram.parts[c], G.lampes.parts[c], G.tram.root, G.bus.root]; }).observe(el, { attributes: true }); });""")
    await open_('lieu=vieux-port', 'pre.html'); await page.evaluate(HELP)
    s = await J("SNAP"); print('  loading screen gone:', json.dumps(s))
    verdict('built when the loading screen goes', len(s) > 0 and all(s[0][k] for k in ('tram', 'lamps', 'bus', 'boats')) and s[0]['busOwned'] > 0, json.dumps(s[:1]))
    st = lambda n, w='start': min([q[1] for q in reqs if q[0] == w and q[2].startswith(n)] or [1e9])
    packEnd = max([q[1] for q in reqs if q[0] == 'end' and q[2].startswith('city.pack')] or [0]); t = {n: st(n) for n in ('city.pack', 'trafic.json', 'tram.json', 'lampes.json', 'bus.json', 'bateaux.json', 'iles.json')}
    verdict('the JSON files asked for with the pack', all(t[n] < packEnd and t[n] - t['city.pack'] < 1.0 for n in t), json.dumps(t) + ' pack come at %.3f' % packEnd)
    await settle('pre.html, vieux-port')
    r = await J("({ kept: KEEP[0] === __game.tram.parts[__game.dist.cur] && KEEP[1] === __game.lampes.parts[__game.dist.cur] && KEEP[2] === __game.tram.root && KEEP[3] === __game.bus.root })")
    verdict('nothing built twice', r['kept'], json.dumps(r))
print('k75', 'PASS' if not fails else 'FAIL: ' + ', '.join(fails))
