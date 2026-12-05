# Designing and checking official courses in Marseille global (3 December 2026, the sprints).
#   MODE=probe  PTS='[["name", x, z], …]' (game units, level axes): the ground and the highest surface (roofs, trees) within R units
#               (default 2) of each point, with the district it lies in. The level opens at the first point.
#   MODE=check  COURSES=sprint-bonne-mere,… (ids of OFFICIAL_COURSES): each course started as the home screen starts it, then every gate's
#               hoop (centre and rings of 0.2 and 0.4 units, craft radius 0.12) and every leg spawn → gate 1 → … flown straight
#               (iaFree, radius 0.2) with the lowest clearance under it, the district of each gate built first. Legs' lengths and the
#               course's length. PASS when every hoop and every leg is clear.
import json, os
MODE = os.environ.get('MODE', 'check')
R = float(os.environ.get('R', '2'))
async def J(js, arg=None): return json.loads(await page.evaluate("async (a) => JSON.stringify(await (" + js + "))", arg))
fails = []
await page.evaluate("localStorage.clear()")
BUILD = """(async (a) => { const G = __game; const q = G.iaHere(a.x, a.z); if (q && q.j >= 0 && !q.col) { await G.districtGoto(q.j); } G.iaZones(); const q2 = G.iaHere(a.x, a.z); return { d: q2 && q2.j >= 0 ? G.dist.list[q2.j].id : 'out', built: !!(q2 && q2.col) }; })(a)"""
if MODE == 'probe':
    pts = json.loads(os.environ['PTS'])
    await page.evaluate("(p) => { window.__k69 = __tarpin.launchSpot({ level: 'global', x: p[1], z: p[2], startNow: false }); }", pts[0])
    for n in range(120):
        await page.wait_for_timeout(1000)
        if await page.evaluate("__game.world.cityId === 'global' && !!__game.world.city && !__game.depart.busy"): break
    if os.environ.get('GRID'):                     # GRID='x0,z0,x1,z1,step': the highest surface of each cell (whole units), rows north to south
        x0, z0, x1, z1, st = [float(v) for v in os.environ['GRID'].split(',')]
        for n in range(30):                       # the district under the grid's centre built and settled first (launchSpot may swap again)
            b = await J(BUILD, {'x': (x0 + x1) / 2, 'z': (z0 + z1) / 2})
            if b['built'] and await page.evaluate("(a) => __game.iaSurf(a[0], a[1]) > -1e8", [(x0 + x1) / 2, (z0 + z1) / 2]): break
            await page.wait_for_timeout(1000)
        print('grid in', b)
        rows = await J("""((a) => { const G = __game, out = []; G.iaZones(); for (let z = a.z0; z <= a.z1; z += a.st) { const r = []; for (let x = a.x0; x <= a.x1; x += a.st) { let h = -1e9; for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) h = Math.max(h, G.iaSurf(x + (i - 1) * a.st / 3, z + (k - 1) * a.st / 3)); r.push(h < -1e8 ? -99 : Math.round(h)); } out.push(r); } return out; })(a)""", {'x0': x0, 'z0': z0, 'x1': x1, 'z1': z1, 'st': st})
        print('      ' + ''.join(f'{int(x0 + i * st):>4d}' for i in range(len(rows[0]))))
        for k, r in enumerate(rows): print(f'{int(z0 + k * st):>5d} ' + ''.join(f'{v:>4d}' for v in r))
        pts = []
    for p in pts:
        b = await J(BUILD, {'x': p[1], 'z': p[2]})
        r = await J("""((a) => { const G = __game; let hi = -1e9, lo = 1e9; for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) { const s = G.iaSurf ? 0 : 0; const h = G.iaSurf(a.x + i * a.r / 2, a.z + k * a.r / 2); hi = Math.max(hi, h); lo = Math.min(lo, h); }
          return { g: +G.world.groundAt(a.x, a.z).toFixed(2), s: +G.iaSurf(a.x, a.z).toFixed(2), hi: +hi.toFixed(2), lo: +lo.toFixed(2) }; })(a)""", {'x': p[1], 'z': p[2], 'r': R})
        print(f'{p[0]:28s} ({p[1]:7.1f}, {p[2]:7.1f}) {b["d"]:10s} ground {r["g"]:6.2f} surf {r["s"]:6.2f} max {r["hi"]:6.2f} min {r["lo"]:6.2f}')
else:
    for cid in os.environ.get('COURSES', '').split(','):
        await page.evaluate("(c) => { window.__k69 = __tarpin.startDefaultRace({ courseId: c, withRivals: 0, startNow: true }).then(() => 'ok', (e) => String(e)); }", cid)
        for n in range(120):
            await page.wait_for_timeout(1000)
            if await page.evaluate("(c) => __game.world.cityId === 'global' && !!__game.world.city && !__game.depart.busy && __game.game.state === 'play' && __game.world.gates.length > 2", cid): break
        await page.wait_for_timeout(1500)
        info = await J("(() => { const G = __game; return { n: G.world.gates.length, spawn: G.world.spawn.pos.toArray().map((v) => +v.toFixed(2)), cur: G.dist.list[G.dist.cur].id }; })()")
        print('==', cid, info)
        if os.environ.get('STILLS'):                # STILLS=2,5: k69-<id>-start.png at the start, then k69-<id>-g<k>.png 3 units before gate k (1-based), facing it
            await page.screenshot(path=f'/home/claude/test/k69-{cid}-start.png')
            for k in [int(v) for v in os.environ['STILLS'].split(',')]:
                await page.evaluate("""(k) => { const G = __game, g = G.world.gates[k - 1], p = k > 1 ? G.world.gates[k - 2].pos : G.world.spawn.pos, dir = g.pos.clone().sub(p).setY(0).normalize();
                  G.drone.pos.copy(g.pos).addScaledVector(dir, -3); G.drone.pos.y = g.pos.y + 0.2; G.drone.vel.set(0, 0, 0); G.drone.yaw = Math.atan2(-dir.x, -dir.z); G.game.prev.copy(G.drone.pos); G.game.next = k - 1; G.paintGates(k - 1); }""", k)
                await page.wait_for_timeout(1800)
                await page.screenshot(path=f'/home/claude/test/k69-{cid}-g{k}.png')
        gates =await J("(() => __game.world.gates.map((g) => [g.pos.x, g.pos.y, g.pos.z, g.name || '']))()")
        prev = info['spawn'][:]; prev[1] += 0.6; tot = 0
        for i, g in enumerate(gates):
            b = await J(BUILD, {'x': g[0], 'z': g[2]})
            if i == 0 or True:
                b0 = await J(BUILD, {'x': prev[0], 'z': prev[2]})
            r = await J("""((a) => { const G = __game, V = G.THREE.Vector3, g = G.world.gates[a.i], n = g.n, ux = n.z, uz = -n.x, l = Math.hypot(ux, uz) || 1;
              let hoop = [], ring = 0;
              for (const rr of [0, 0.2, 0.4]) for (let k = 0; k < (rr ? 8 : 1); k++) { const an = k * Math.PI / 4, x = g.pos.x + ux / l * Math.cos(an) * rr, y = g.pos.y + Math.sin(an) * rr, z = g.pos.z + uz / l * Math.cos(an) * rr; if (G.iaSolid(x, y, z, 0.12)) { hoop.push(rr); } }
              const A = new V(...a.prev), B = g.pos.clone(), free = G.iaFree(A, B, 0.2);
              let clear = 1e9, at = null; const N = Math.max(2, Math.ceil(A.distanceTo(B) / 0.5));
              for (let k = 0; k <= N; k++) { const p = A.clone().lerp(B, k / N); const s = G.iaSurf(p.x, p.z); if (p.y - s < clear) { clear = p.y - s; at = [+p.x.toFixed(1), +p.z.toFixed(1)]; } }
              let block = null; if (!free) for (let k = 0; k <= N * 4; k++) { const p = A.clone().lerp(B, k / (N * 4)); if (G.iaSolid(p.x, p.y, p.z, 0.2)) { block = [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), +(k / (N * 4)).toFixed(2)]; break; } }
              return { hoop, free, clear: +clear.toFixed(2), at, block, len: +A.distanceTo(B).toFixed(1), ground: +G.iaSurf(g.pos.x, g.pos.z).toFixed(2) }; })(a)""", {'i': i, 'prev': prev})
            tot += r['len']
            ok = not r['hoop'] and r['free']
            if not ok: fails.append(f'{cid} gate {i + 1} {g[3]}')
            print(f'{"ok  " if ok else "FAIL"} {i + 1:2d} {g[3]:30s} y {g[1]:5.1f} surf {r["ground"]:6.2f} | hoop {r["hoop"] or "clear"} | leg {r["len"]:5.1f} u {"free" if r["free"] else "BLOCKED " + str(r["block"])} min clearance {r["clear"]} at {r["at"]} [{b0["d"]}->{b["d"]}]')
            prev = [g[0], g[1], g[2]]
        print(f'   {cid}: {tot:.0f} units = {tot * 4 / 1000:.2f} km')
        await page.evaluate("__game.openMenu('menu')"); await page.wait_for_timeout(300)
    print('FAIL' if fails else 'PASS', fails)
