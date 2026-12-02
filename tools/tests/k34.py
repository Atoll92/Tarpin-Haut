# The viaduct of the Vallon des Auffes opened (src/36-arche.js), in « Marseille global », district global-c2: what is solid and what is
# open, a sphere flown through an arch, into a pier and dropped on the deck, the ground the scooter and the display read, then pictures.
# MODE=checks (default), shots (pictures only; VIEWS='["sea","port","under","above","deck"]', two or three per run) or both. About 5 minutes to load.
import base64, json, os
MODE = os.environ.get('MODE', 'checks')
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.set_viewport_size({'width': 1280, 'height': 720})
await page.evaluate("localStorage.clear()")
await page.goto('http://game.test/index.html?lieu=vallon-des-auffes&ciel=jour')
for k in range(110):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col && __game.world.cityId === 'global' && __game.city.col.arche) && !__game.depart.busy"): break
print('district', await J("(() => { const G = __game, A = G.city.col.arche; return A ? { id: G.city.data.head.id, R: +A.R.toFixed(2), arcs: A.arcs.map((q) => [+q.sc.toFixed(1), +q.spring.toFixed(2)]), deck0: +G.archDeckAt(A, 0).toFixed(2), floor0: +G.archFloor(A, 0, 0).toFixed(2), span: [A.SA0, A.SA1] } : null; })()"))
await page.evaluate("""(() => { window.requestAnimationFrame = () => 0; const G = __game, A = G.city.col.arche, o = G.city.off, V = G.drone.pos.constructor;
  window.B = { A, P: (s, w, alt) => { const p = G.archPt(A, s, w, alt); return new V(p[0] + o.x, p[1] + o.y, p[2] + o.z); }, alt: (p) => (p.y - o.y) * A.S + A.alt0,
    loc: (p) => { const dx = (p.x - o.x) * A.S - A.K.mu[0], dz = (p.z - o.z) * A.S - A.K.mu[1]; return [+(dx * A.ax[0] + dz * A.ax[1]).toFixed(2), +(dx * A.nr[0] + dz * A.nr[1]).toFixed(2), +B.alt(p).toFixed(2)]; },
    // a sphere of the drone's size carried in a straight line from a to b: where it ends, how many times it touched
    fly: (a, b, n = 400) => { const p = a.clone(), st = b.clone().sub(a).multiplyScalar(1 / n); let hits = 0; for (let i = 0; i < n; i++) { p.add(st); G.collideSphere(p, 0.13, () => { hits++; }); } return { end: B.loc(p), hits }; } }; })()""")
if MODE in ('checks', 'both'):
    print('solid?', await J("""(() => { const G = __game, A = B.A, q = A.arcs, blk = (s, w, alt) => { const p = B.P(s, w, alt); return G.pointBlocked(p.x, p.y, p.z); }, d = G.archDeckAt(A, 0);
      return { underEachArch: q.map((a) => blk(a.sc, 0, a.spring)), nearCrown: blk(q[1].sc, 0, q[1].spring + A.R - 0.5), inPiers: [blk(q[0].sc + A.R + 1.3, 0, 5), blk(q[1].sc + A.R + 1.3, 0, 5)], inAbutment: blk(A.SA0 + 2, 0, 5), inDeck: blk(q[1].sc, 0, d - 0.5), aboveDeck: blk(q[1].sc, 0, d + 2), underWater: blk(q[1].sc, 0, -0.5), besideOpen: blk(q[1].sc, 6.5, 6), parapet: blk(q[1].sc, 5.0, d + 0.5) }; })()"""))
    print('through the middle arch, 6 m up', await J("(() => { const q = B.A.arcs[1]; return B.fly(B.P(q.sc, 14, 6), B.P(q.sc, -14, 6)); })()"))
    print('through the first arch, low over the quay road', await J("(() => { const q = B.A.arcs[0]; return B.fly(B.P(q.sc, 14, 4.5), B.P(q.sc, -14, 4.5)); })()"))
    print('into a pier from the sea side', await J("(() => { const q = B.A.arcs[1], s = q.sc + B.A.R + 1.3; return B.fly(B.P(s, 14, 6), B.P(s, -14, 6)); })()"))
    print('along the bridge under it, into the pier face', await J("(() => { const q = B.A.arcs[1]; return B.fly(B.P(q.sc, 0, 4), B.P(q.sc + 14, 0, 4)); })()"))
    print('up into the vault', await J("(() => { const q = B.A.arcs[1]; const r = B.fly(B.P(q.sc, 0, 4), B.P(q.sc, 0, 20)); r.crown = +(q.spring + B.A.R).toFixed(2); return r; })()"))
    print('dropped on the deck', await J("(() => { const q = B.A.arcs[1], d = __game.archDeckAt(B.A, q.sc); const r = B.fly(B.P(q.sc, 1, d + 6), B.P(q.sc, 1, d - 3)); r.deck = +d.toFixed(2); return r; })()"))
    print('on the deck, into the parapet', await J("(() => { const q = B.A.arcs[1], d = __game.archDeckAt(B.A, q.sc); return B.fly(B.P(q.sc, 0, d + 0.6), B.P(q.sc, 9, d + 0.6)); })()"))
    print('ground read', await J("""(() => { const G = __game, A = B.A, q = A.arcs[1], d = G.archDeckAt(A, q.sc), top = B.P(q.sc, 0, d + 1), low = B.P(q.sc, 0, 5), side = B.P(q.sc, 6.6, 5), y = (v) => +((v - G.city.off.y) * A.S + A.alt0).toFixed(2);
      return { onDeck: y(G.world.groundAt(top.x, top.z)), deck: +d.toFixed(2), besideBridge: y(G.world.groundAt(side.x, side.z)), underArch: y(G.groundUnder(low)), aboveDeck: y(G.groundUnder(top)), wallsInZone: 'see pictures' }; })()"""))
    print('freestyle under the arch', await J("""(() => { const G = __game, d = G.drone, q = B.A.arcs[1]; G.settings.craft = 'quad'; G.game.state = 'play'; d.state = 'fly'; d.landed = false; d.quat.set(0, 0, 0, 1); G.trott.style = 0; G.trott.combo = 0;
      d.pos.copy(B.P(q.sc, 0, 6)); d.vel.set(-B.A.nr[0] * 3, 0, -B.A.nr[1] * 3); for (let i = 0; i < 3; i++) G.updateFreestyle(0.1); return [G.trott.style, document.getElementById('style-what').textContent]; })()"""))
if MODE in ('shots', 'both'):
    await page.evaluate("""(() => { const G = __game; G.setPlay('libre'); G.startGame(); G.QUALITY.medium.samples = 0; G.settings.weather = true; G.setQuality('medium', true); G.setAmbiance('jour'); window.T = { t: 1e7 }; G.settings.cam = 'chase';
      T.cam = (P, L, fov) => { const d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 60; d.state = 'fly'; d.landed = false; d.group.visible = false; };
      T.shot = async (n = 5) => { for (let k = 0; k < 2; k++) { G.updateFacadeLod(1); for (let w = 0; w < 40 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.88); }; })()""")
    views = json.loads(os.environ.get('VIEWS', '["sea"]'))
    cams = { 'sea': "T.cam(B.P(4, 46, 9), B.P(4, 0, 7), 62)", 'port': "T.cam(B.P(6, -42, 7), B.P(4, 0, 7), 62)", 'under': "T.cam(B.P(B.A.arcs[1].sc, 9, 3.2), B.P(B.A.arcs[1].sc, -30, 4), 75)", 'above': "T.cam(B.P(-30, 30, 55), B.P(4, 0, 10), 55)", 'deck': "T.cam(B.P(-34, 0.5, 18.5), B.P(20, 0, 15), 60)" }
    for v in views:
        await page.evaluate(cams[v]); d = await page.evaluate("T.shot()"); open(f'/home/claude/test/k34-{v}.jpg', 'wb').write(base64.b64decode(d.split(',')[1])); print('shot', v)
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
