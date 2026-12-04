# The welded monuments against their parts drawn one by one, in the same page and the same frame (4 December 2026).
# compactGroup (13-monuments.js) welds the still parts of a hand-built monument that share a material into one mesh; colinWeld (40-colin.js)
# does it for what each builder of 40-colin.js hangs on the city. When window.__weldLog is an array before the level loads, every weld is
# written there with its parts. 
# This test opens a district, and for every welded monument of the city on show, from two sides, by day and by night, draws the frozen
# frame in three states of that monument: W welded; A the parts as their builder made them, each with its own transform; B the parts one
# by one but with the vertices the weld worked out (the welded mesh cut back into its parts).
#   W against B, with the renderer's sort by distance off (so that the parts are drawn in the order of the welded mesh's triangles), must
#   be the same picture to the bit: the weld loses nothing and changes nothing by itself.
#   W against A cannot be the same to the bit, for two reasons, both one pixel wide. The weld works out each part's transform beforehand
#   in 32-bit numbers where the card did it: a thousandth of a pixel, so a pixel on the edge of a part or of its shadow may fall on the
#   other side. And three draws separate parts nearest first, a welded mesh in its own order: where two parts cross or touch at the very
#   same depth, the pixel on that line may be the one or the other (apart, it changes with the camera). The test fails on an area: a pixel
#   that differs by more than 6/255 and whose eight neighbours all do. It prints how many pixels differ at all, how many by more than 6,
#   and how many have a colour that is not, within 6, a neighbour's in the other picture (thin parts far away).
# W drawn twice gives the renderer's own noise (must be 0). By day the triangle counts of the three states are compared with frustum
# culling off (with it on, welded draws more: a part out of view is skipped only when drawn alone). It also counts the draw calls (all
# passes: shadows, depth, the frame), adds up the time the welds took while the district was built, and prints one figure for the city's
# collisions. A monument welded by colinWeld is marked « colin » (the others are those of buildMonuments).
# On a page built without the welds (the commit before) nothing is compared: REF gives its draw calls and the collisions' figure.
#   Q      the query (default lieu=vieux-port: the centre). niveau=global&d=x,z (game units) opens the district that holds the point.
#   REF    reference views "name:x,z,dx,dz;…" in game units (the craft 12 units over the surface, the camera 3 behind): draw calls there.
#   SKIES  default jour,nuit.   ONLY  a substring of a monument's key, to look at one.   SHOTS=1  keeps, for the views that fail (SHOTS=2: for all), the two pictures (-W welded, -A apart) and a mask (-M) with the differing pixels in magenta (-P: welded against its own parts).   X  a line of JavaScript run before the views.
#   QUAL   default high.
# The last line says PASS or the views that fail and why. A view where nothing was drawn (a lost GL context on a starved machine) fails too.
import json, os, base64
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
Q = os.environ.get('Q', 'lieu=vieux-port'); SKIES = os.environ.get('SKIES', 'jour,nuit').split(','); ONLY = os.environ.get('ONLY', ''); QUAL = os.environ.get('QUAL', 'high')
REF = [(a.split(':')[0], [float(v) for v in a.split(':')[1].split(',')]) for a in os.environ.get('REF', '').split(';') if a]
await page.add_init_script("window.__weldLog = [];")
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + Q); await page.wait_for_timeout(4000)
for n in range(400):
    await page.wait_for_timeout(2500)
    if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
await page.wait_for_timeout(3000)
print('level', await J("({ id: __game.world.cityId, district: __game.dist.list ? __game.dist.list[__game.dist.cur].id : '', welds: __weldLog.filter((e) => e.m).length, waited: %d })" % n), flush=True)
await page.evaluate("""(() => { const G = __game, T3 = G.THREE, R = G.renderer; G.setPlay('libre'); G.startGame(); G.settings.weather = false; G.setQuality('%s', true); G.settings.cam = 'chase';
  const T = window.T = { t: 1e7 }; window.requestAnimationFrame = () => 0;                                   // the page's own loop stops: the test steps the frames
  T.cam = (P, L, fov) => { const d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 40; d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; d.group.visible = false; };
  T.step = (n) => { for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } };
  // the welds of the city on show, by monument (the child of the city's group they hang under)
  const root = G.city.group, tops = new Map(); T.root = root;
  for (const e of __weldLog) { if (!e.m) continue; let o = e.g, in_ = false; for (let q = e.g; q; q = q.parent) if (q === root) in_ = true; if (!in_) continue; while (o.parent !== root) o = o.parent; const L = tops.get(o) || []; L.push(e); tops.set(o, L); }
  T.tops = [...tops].map(([top, L]) => { const b = new T3.Box3(); for (const e of L) { e.m.updateWorldMatrix(true, false); if (!e.m.geometry.boundingBox) e.m.geometry.computeBoundingBox(); b.union(e.m.geometry.boundingBox.clone().applyMatrix4(e.m.matrixWorld)); }
    const c = b.getCenter(new T3.Vector3()), r = b.getSize(new T3.Vector3()).length() / 2, S = G.city.col.S;
    return { top, L, c, r, neu: top.name === 'colinWeld' || L.some((e) => e.g.name === 'colinWeld'), key: Math.round((c.x - G.city.off.x) * S) + ',' + Math.round((c.z - G.city.off.z) * S), parts: L.reduce((s, e) => s + e.parts.length, 0), meshes: L.length }; });
  T.all = __weldLog.filter((e) => e.m);
  // three states of the same frame. W: the welded meshes. A: the parts as the builders made them, each with its own transform. B: the parts
  // each as its own mesh, but with the vertices the weld computed (in the welded mesh's frame): B against W is the welding alone
  // (batching, draw order: must be the same picture to the bit), A against B is the transforms worked out beforehand in 32-bit numbers
  // instead of by the card (a rounding a thousandth of a pixel wide: a pixel on an edge may fall on the other side, nothing more).
  for (const e of T.all) e.baked = e.geos.map((q, i) => { const o = e.parts[i][0], b = new T3.Mesh(q, o.material); b.castShadow = o.castShadow; b.receiveShadow = o.receiveShadow; b.renderOrder = o.renderOrder; if (o.userData.noAO) b.userData.noAO = true; return b; });
  T.state = (k, L = T.all) => { for (const e of L) { e.g.remove(e.m); for (const [o, p] of e.parts) p.remove(o); for (const b of e.baked) e.g.remove(b);
      if (k === 'W') e.g.add(e.m); else if (k === 'A') for (const [o, p] of e.parts) p.add(o); else for (const b of e.baked) e.g.add(b); } };
  T.cull = (on) => { for (const e of T.all) { e.m.frustumCulled = on; for (const [o] of e.parts) o.frustumCulled = on; for (const b of e.baked) b.frustumCulled = on; } };
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  T.draw = () => { R.shadowMap.needsUpdate = true; const ar = R.info.autoReset; R.info.autoReset = false; R.info.reset(); if (G.fx.composer) G.fx.composer.render(0); else R.render(G.scene, G.camera); const calls = R.info.render.calls, tris = R.info.render.triangles; R.info.autoReset = ar;
    cv.width = G.canvas.width; cv.height = G.canvas.height; cx.drawImage(G.canvas, 0, 0); return { calls, tris, px: cx.getImageData(0, 0, cv.width, cv.height).data, w: cv.width, h: cv.height }; };
  const dp = (a, i, b, j) => Math.max(Math.abs(a[i] - b[j]), Math.abs(a[i + 1] - b[j + 1]), Math.abs(a[i + 2] - b[j + 2]));
  // n pixels that differ, mx the largest difference of a channel; sig those that differ by more than TOL; blob those among them whose eight
  // neighbours all do too (an area, not a line one pixel wide); far those whose colour is not, within TOL, the colour the other picture has
  // at that pixel or at one of its eight neighbours (so: not an edge moved by less than a pixel)
  T.diff = (a, b, w, h) => { const TOL = 6, M = new Uint8Array(w * h); let n = 0, mx = 0, sig = 0, blob = 0, far = 0;
    for (let p = 0, i = 0; p < w * h; p++, i += 4) { const d = dp(a, i, b, i); if (d) { n++; if (d > mx) mx = d; if (d > TOL) { M[p] = 1; sig++; } } }
    if (sig) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const p = y * w + x; if (!M[p]) continue; let all = true, near = false;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const q = p + v * w + u; if (!M[q]) all = false; if (dp(a, p * 4, b, q * 4) <= TOL || dp(b, p * 4, a, q * 4) <= TOL) near = true; }
      if (all) blob++; if (!near) far++; }
    return { n, mx, sig, blob, far }; };
  T.view = (keep, tri, L) => { const r = { lost: false }, st = (k) => T.state(k, L);
    if (tri) { T.cull(false); st('W'); const w = T.draw(); st('A'); const a = T.draw(); st('B'); const b = T.draw(); T.cull(true); r.tris = [w.tris, a.tris, b.tris]; }
    R.sortObjects = false; st('W'); const wn = T.draw(); st('B'); const bn = T.draw(); R.sortObjects = true;                       // without the sort by distance the parts are drawn in the order of the welded mesh's triangles
    st('W'); const w1 = T.draw(); st('A'); const a1 = T.draw(); st('W'); const w2 = T.draw(), W = w1.w, H = w1.h, b1 = bn;
    r.welded = w1.calls; r.apart = a1.calls; r.noise = T.diff(w1.px, w2.px, W, H).n; r.wb = T.diff(wn.px, bn.px, W, H); r.wa = T.diff(w1.px, a1.px, W, H); r.lost = R.getContext().isContextLost();
    if (keep && (r.wb.n || r.wa.blob || keep === 2)) { const im = cx.createImageData(W, H), o = im.data, a = w1.px, b = a1.px;       // the mask: the welded picture dimmed, every pixel that differs from the parts apart in magenta
      for (let i = 0; i < a.length; i += 4) { const d = dp(a, i, b, i) > 0; o[i] = d ? 255 : a[i] * 0.45; o[i + 1] = d ? 0 : a[i + 1] * 0.45; o[i + 2] = d ? 255 : a[i + 2] * 0.45; o[i + 3] = 255; }
      cx.putImageData(im, 0, 0); r.shotM = cv.toDataURL('image/png');
      T.draw(); r.shotW = G.canvas.toDataURL('image/png'); st('A'); T.draw(); r.shotA = G.canvas.toDataURL('image/png'); st('W'); }
    if (keep && r.wb.n) { const im = cx.createImageData(W, H), o = im.data, a = wn.px, b = b1.px;                                   // welded against its own parts: the same mask
      for (let i = 0; i < a.length; i += 4) { const d = dp(a, i, b, i) > 0; o[i] = d ? 255 : a[i] * 0.45; o[i + 1] = d ? 0 : a[i + 1] * 0.45; o[i + 2] = d ? 255 : a[i + 2] * 0.45; o[i + 3] = 255; }
      cx.putImageData(im, 0, 0); r.shotP = cv.toDataURL('image/png'); }
    T.draw(); return r; }; })()""" % QUAL)
if os.environ.get('X'): await page.evaluate(os.environ['X'])                    # a line of JavaScript before the views, to look into a difference
ms = await J("({ all: __weldLog.filter((e) => e.ms !== undefined).reduce((s, e) => s + e.ms, 0), n: __weldLog.filter((e) => e.ms !== undefined).length, colin: __weldLog.filter((e) => e.colin !== undefined && e.g === T.root).reduce((s, e) => s + e.colin, 0), colinAll: __weldLog.filter((e) => e.colin !== undefined).map((e) => +e.colin.toFixed(2)) })")
print('weld time: every compactGroup of the page %.1f ms in %d calls; colinWeld for the city on show %.1f ms' % (ms['all'], ms['n'], ms['colin']), 'each colinWeld', ms['colinAll'], flush=True)
# the collisions of the city on show as one figure, to compare a page with the welds and a page without (BASE): they must be the same
col = await J("""(() => { const C = __game.city.col; let n = 0, s = 0; const add = (v, d = 0) => { if (typeof v === 'number') { if (Number.isFinite(v)) { n++; s = (s * 1.0000001 + v * (1 + (n % 97) / 97)) % 1e9; } } else if (v && typeof v === 'object' && !ArrayBuffer.isView(v) && d < 4 && !v.isObject3D) { for (const k of Object.keys(v).sort()) add(v[k], d + 1); } };
  for (const it of C.items) add(it); let g = 0; for (let i = 0; i < C.bIdx.length; i += 7) g = (g * 31 + C.bIdx[i]) % 1e9; return { items: C.items.length, numbers: n, digest: s, buckets: C.bIdx.length, bucketDigest: g }; })()""")
print('collisions', col, flush=True)
print('parts left apart because mirrored by their scale, by call:', await J("__weldLog.filter((e) => e.mir).map((e) => e.mir)"), flush=True)
print('models of the pack:', await J("(__game.city.data.head.landmarks.models || []).map((m) => m.type)"), flush=True)
tops = await J("T.tops.map((t) => ({ key: t.key + (t.neu ? ' colin' : ''), parts: t.parts, meshes: t.meshes, r: Math.round(t.r * G_S()) }))".replace('G_S()', '__game.city.col.S'))
print('monuments welded in the city on show:', len(tops), tops, flush=True)
bad = []; tot = {}; rnd = [0, 0, 0]
def judge(name, r):
    k = []
    if r['lost'] or not r['welded']: k.append('nothing drawn or context lost')
    if r['noise']: k.append('the renderer itself is not repeatable here (%d px): view not judged' % r['noise'])
    if r['wb']['n']: k.append('welded differs from its own parts drawn one by one: %s' % r['wb'])
    if r['wa']['blob']: k.append('welded differs from the parts apart over an area: %s' % r['wa'])
    if r.get('tris') and len(set(r['tris'])) != 1: k.append('triangle counts differ without culling: %s' % r['tris'])
    if k: bad.append((name, k))
    rnd[0] += r['wa']['n']; rnd[1] = max(rnd[1], r['wa']['sig']); rnd[2] = max(rnd[2], r['wa']['mx'])
    return ('calls %5d welded %5d apart   welded/own parts %d px   welded/apart %4d px (over 6: %3d, max %3d, areas %d, not a neighbour colour %d)   noise %d%s' % (r['welded'], r['apart'], r['wb']['n'], r['wa']['n'], r['wa']['sig'], r['wa']['mx'], r['wa']['blob'], r['wa']['far'], r['noise'], ('   tris ' + str(r['tris'][0]) + (' =' if len(set(r['tris'])) == 1 else ' DIFFER ' + str(r['tris']))) if r.get('tris') else ''))
for si, sky in enumerate(SKIES):
    await page.evaluate("__game.setAmbiance('%s'); T.step(40)" % sky)
    for i, t in enumerate(tops):
        if ONLY and ONLY not in t['key']: continue
        for side, (dx, dy, dz) in enumerate([(0.70, 0.42, 0.58), (-0.62, 0.30, -0.72)]):
            r = await J("""(() => { const t = T.tops[%d], V = t.c.constructor, d = Math.max(t.r * 1.7, 6 / __game.city.col.S); T.cam(new V(t.c.x + %f * d, t.c.y + %f * d, t.c.z + %f * d), t.c, 60); T.step(8); return T.view(%s, %s, t.L); })()""" % (i, dx, dy, dz, os.environ.get('SHOTS', '0'), 'true' if si == 0 else 'false'))
            name = '%s %s side %d' % (sky, t['key'], side); k = tot.setdefault(sky, [0, 0, 0]); k[0] += r['welded']; k[1] += r['apart']; k[2] += 1
            print('%-30s %s' % (name, judge(name, r)), flush=True)
            for k2 in ('shotW', 'shotA', 'shotM', 'shotP'):
                if r.get(k2): open('/home/claude/test/kp-monuments-%s-%s.png' % (name.replace(' ', '-').replace(',', '_'), k2[-1]), 'wb').write(base64.b64decode(r[k2].split(',')[1]))
    for name, (x, z, dx, dz) in REF:
        r = await J("""(() => { const G = __game, V = G.drone.pos.constructor, x = %f, z = %f, dx = %f, dz = %f; let g = 0; try { g = G.citySurf(x, z); } catch {} if (!Number.isFinite(g)) g = 0; const y = g + 12;
          T.cam(new V(x - dx * 3, y + 1.2, z - dz * 3), new V(x + dx * 6, y - 0.6, z + dz * 6), 70); T.step(12); const r = T.view(0, false, T.all); r.district = G.dist.list ? G.dist.list[G.dist.cur].id : ''; return r; })()""" % (x, z, dx, dz))
        print('REF %-8s %-5s (%s) %s' % (name, sky, r['district'], judge('REF ' + name + ' ' + sky, r)), flush=True)
for sky, k in tot.items(): print('%s: %d views, draw calls %d welded against %d apart (mean %.0f against %.0f a view)' % (sky, k[2], k[0], k[1], k[0] / max(1, k[2]), k[1] / max(1, k[2])))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
print('welded against the parts apart, all views: %d pixels differ in all, at most %d a view by more than 6 of 255, largest difference %d' % tuple(rnd))
print('PASS: welded = its own parts to the bit in every view; against the parts apart no area differs (only pixels on edges and where two parts meet); triangle counts equal' if not bad else 'FAIL in %d views: %s' % (len(bad), bad))
