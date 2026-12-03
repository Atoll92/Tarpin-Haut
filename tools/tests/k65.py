# AI rivals on the official courses of Marseille global, raced as the game races them: the course started by the home screen's launcher
# (window.__tarpin.startDefaultRace), three rivals at one level with their base settings (no self-play), districts fetched, built, swapped
# and dropped by the game's own districtUpdate round the pilot. The page's own loop is stopped and frames are stepped here, 1/60 s each:
# two physics steps of the rivals (iaTick), the pilot moved, districtUpdate, then iaFrame (the re-planning job, trails, training if any).
# While a district is being fetched the frames are paced at real time, so a load takes the game time it would take on this machine.
#   COURSE=corniche (default) | grand        FOLLOW=1 (default): the pilot keeps with the leading rival; FOLLOW=0: the pilot stays at the start
#   LEVELS=facile,moyen,fort (default)       LIMIT=1500 (seconds of race before giving up)
# Per level: each rival's time, gates, crashes (hit) and timeout respawns (slow, stuck, lost) with where they happened; the job's numbers
# (legs planned, splices, routes published, ms) and the frame cost of iaFrame and of the rivals' physics.
# Checks (FOLLOW=1): every rival done, no crash, no timeout respawn, the strong lead rival on the Corniche within 400 s. About 2 minutes a level.
import json, os
_C = os.environ.get('COURSE', 'corniche'); COURSE = {'corniche': 'corniche-velodrome-cma', 'grand': 'grand-tour-marseille'}.get(_C, _C)      # or any id of OFFICIAL_COURSES (the sprints)
FOLLOW = os.environ.get('FOLLOW', '1') == '1'
LEVELS = os.environ.get('LEVELS', 'facile,moyen,fort').split(',')
LIMIT = float(os.environ.get('LIMIT', '1500'))
async def J(js, arg=None): return json.loads(await page.evaluate("async (a) => JSON.stringify(await (" + js + "))", arg))
fails, out = [], []
for lv in LEVELS:
    await page.goto('http://game.test/index.html'); await page.wait_for_timeout(2500)
    await page.evaluate("localStorage.clear()")
    await page.evaluate("(lv) => { localStorage.setItem('drone-bureau-ia-niveau', lv); localStorage.setItem('drone-bureau-ia-n', '3'); }", lv)
    await page.evaluate("(lv) => __game.iaSetLvl(lv)", lv)
    await page.evaluate("(c) => { window.__k65 = __tarpin.startDefaultRace({ courseId: c, withRivals: 3, startNow: true }).then(() => 'ok', (e) => String(e)); }", COURSE)
    for n in range(120):
        await page.wait_for_timeout(1000)
        if await page.evaluate("!!(__game.world.cityId === 'global' && __game.world.city && __game.ia.route && __game.ia.bots.length === 3) && !__game.depart.busy && __game.game.state === 'play'"): break
    print(lv, 'start', await J("""(() => { const G = __game; return { course: G.world.gates.length, spawn: [+G.world.spawn.pos.x.toFixed(1), +G.world.spawn.pos.z.toFixed(1)], lvl: G.ia.lvl,
      cur: G.dist.list[G.dist.cur].id, built: G.dist.list.filter((d, i) => i === G.dist.cur || d.state).map((d) => d.id), todo: !!G.ia.route.todo, blind: !!G.ia.route.blind, pts: G.ia.route.n }; })()"""))
    # stop the page's own loop, base settings for the rivals, and race
    await page.evaluate("window.requestAnimationFrame = () => 0"); await page.wait_for_timeout(400)
    r = await J("""(async (a) => {
      const G = __game, ia = G.ia, D = G.dist, STEP = G.STEP, FR = 1 / 60, follow = a.follow, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      localStorage.setItem(`drone-bureau-ia-global-${ia.key}-${ia.lvl}`, JSON.stringify({ p: G.IA.DEF, c: 1e9, t: 0 })); ia.train = null; for (const b of ia.bots) b.p = G.IA.DEF;
      G.game.running = true; const ev = [], seen = ia.bots.map((b) => b.crashes), cost = { n: 0, sum: 0, max: 0, over4: 0, over8: 0, tick: 0, tickMax: 0, plan4: 0 }, builds = [];
      let f = 0, t = 0, lastBuilt = '';
      const prog = (b) => b.next * 1e4 - (G.world.gates[b.next] ? b.pos.distanceTo(G.world.gates[b.next].pos) : 0);
      while (t < a.limit && !ia.bots.every((b) => b.state === 'done')) {
        const t0 = performance.now();
        for (let k = 0; k < 2; k++) { G.iaTick(STEP);
          ia.bots.forEach((b, i) => { if (b.crashes !== seen[i]) { seen[i] = b.crashes; if (ev.length < 40) ev.push({ bot: i, why: b.why, gate: b.next, t: +b.t.toFixed(1), at: [+b.pos.x.toFixed(1), +b.pos.y.toFixed(1), +b.pos.z.toFixed(1)], cur: D.list[D.cur].id }); } }); }
        const tk = performance.now() - t0; cost.tick += tk; cost.tickMax = Math.max(cost.tickMax, tk);
        t += FR; G.game.time = t;
        if (follow) { let L = null; for (const b of ia.bots) if (b.state !== 'done' && (!L || prog(b) > prog(L))) L = b; if (L) G.drone.pos.copy(L.pos); }
        G.districtUpdate(FR);
        const built = D.list.map((d, i) => (i === D.cur ? 'A' : d.state ? '1' : '0')).join(''); if (built !== lastBuilt) { builds.push([+t.toFixed(1), built]); lastBuilt = built; }
        const t1 = performance.now(); G.iaFrame(FR); const c = performance.now() - t1;
        cost.n++; cost.sum += c; cost.max = Math.max(cost.max, c); if (c > 4) cost.over4++; if (c > 8) cost.over8++; if (ia.stats && ia.stats.last > 4) cost.plan4++;
        if (D.list.some((d) => d.loading)) await sleep(16); else if (++f % 30 === 0) await sleep(0);
      }
      const why = {}; for (const e of ev) why[e.why] = (why[e.why] || 0) + 1;
      return { t: +t.toFixed(1), bots: ia.bots.map((b) => ({ done: b.state === 'done', time: +b.time.toFixed(1), gates: b.next, crashes: b.crashes, ghost: b.ghost === undefined ? null : b.ghost })),
        why, ev, stats: ia.stats || null, route: { n: ia.route.n, km: +(ia.route.total * 4 / 1000).toFixed(2), blind: ia.route.blind === undefined ? null : ia.route.blind, todo: ia.route.todo === undefined ? null : ia.route.todo },
        frame: { mean: +(cost.sum / cost.n).toFixed(3), max: +cost.max.toFixed(2), over4: cost.over4, over8: cost.over8, plan4: cost.plan4, frames: cost.n, tickMean: +(cost.tick / cost.n).toFixed(3), tickMax: +cost.tickMax.toFixed(2) }, builds: builds.length, lastBuilt };
    })(a)""", {'follow': FOLLOW, 'limit': LIMIT})
    out.append((lv, r))
    print(lv, 'bots', r['bots']); print(lv, 'why', r['why'], 'route', r['route'], 'builds', r['builds'], r['lastBuilt'])
    print(lv, 'frame ms', r['frame']); print(lv, 'job', r['stats'])
    for e in r['ev'][:20]: print('   ', e)
    if FOLLOW:
        if not all(b['done'] for b in r['bots']): fails.append(f'{lv}: not every rival finished')
        n = sum(r['why'].values())
        if n: fails.append(f'{lv}: {n} crashes or respawns {r["why"]}')
        if lv == 'fort' and COURSE == 'corniche-velodrome-cma' and r['bots'][0]['time'] > 400: fails.append(f'fort: lead rival {r["bots"][0]["time"]} s > 400')
print('summary', [(lv, [b['time'] for b in r['bots']], sum(r['why'].values()), r['frame']['max']) for lv, r in out])
print('FAIL' if fails else 'PASS', fails)
