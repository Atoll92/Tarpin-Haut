# The buildings of a district's pack near points: which number a model replaces, how tall the pack has it, its outline (metres of the district).
# LIEU / Q open the level as in k60; PTS is a JSON list of [name, x, z, r] in the active district's axes (game units, as LIEUX), r in metres.
# RING=1 also prints each outline. Nothing is drawn.
import json, os
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + (os.environ['Q'] if os.environ.get('Q') else 'lieu=' + os.environ.get('LIEU', 'vieux-port'))); await page.wait_for_timeout(4000)
for n in range(200):
    await page.wait_for_timeout(2500)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks ) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
for name, x, z, r in json.loads(os.environ['PTS']):
    out = await J("""(() => { const D = __game.city.data, H = D.head, S = H.S, CU = H.cu || 100, o = __game.city.off, X = %f - o.x, Z = %f - o.z, R = %f; let ci = 0; const res = [];
      H.buildings.forEach(([eave, base, floors, usage, lens], id) => { const rings = lens.map((len) => { const q = []; for (let k = 0; k < len; k++, ci += 2) q.push([D.coords[ci] / CU, -D.coords[ci + 1] / CU]); return q; });
        const P = rings[0]; let cx = 0, cz = 0; for (const p of P) { cx += p[0]; cz += p[1]; } cx /= P.length; cz /= P.length; const d = Math.hypot(cx - X * S, cz - Z * S); if (d > R) return;
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
        res.push({ id, h: +(eave - base).toFixed(1), base: +base.toFixed(1), c: [+cx.toFixed(1), +cz.toFixed(1)], size: [+(x1 - x0).toFixed(0), +(z1 - z0).toFixed(0)], nv: P.length, d: +d.toFixed(0), usage, ring: %s ? P.map((p) => [+p[0].toFixed(1), +p[1].toFixed(1)]) : undefined }); });
      res.sort((a, b) => b.size[0] * b.size[1] - a.size[0] * a.size[1]); return { district: H.id, open: (H.landmarks.open || []).length, hide: (H.landmarks.hide || []).length, res: res.slice(0, 14) }; })()""" % (x, z, r, 'true' if os.environ.get('RING') else 'false'))
    print('==', name, out['district'], 'open', out['open'], 'hide', out['hide'])
    for b in out['res']: print('  ', json.dumps(b))
if os.environ.get('BOX'):                                   # BOX=x0,z0,x1,z1 (metres of the district): every outline in it, written to /home/claude/test/k61-box.json
    x0, z0, x1, z1 = map(float, os.environ['BOX'].split(','))
    out = await J("""(() => { const D = __game.city.data, H = D.head, CU = H.cu || 100; let ci = 0; const res = []; const hide = new Set(H.landmarks.hide || []), open = new Set(H.landmarks.open || []);
      H.buildings.forEach(([eave, base, floors, usage, lens], id) => { const rings = lens.map((len) => { const q = []; for (let k = 0; k < len; k++, ci += 2) q.push([+(D.coords[ci] / CU).toFixed(1), +(-D.coords[ci + 1] / CU).toFixed(1)]); return q; });
        const P = rings[0]; if (!P.some((p) => p[0] > %f && p[0] < %f && p[1] > %f && p[1] < %f)) return; res.push({ id, h: +(eave - base).toFixed(1), base: +base.toFixed(1), ring: P, hide: hide.has(id), open: open.has(id) }); }); return res; })()""" % (x0, x1, z0, z1))
    open('/home/claude/test/k61-box.json', 'w').write(json.dumps(out)); print('box', len(out), 'outlines')
