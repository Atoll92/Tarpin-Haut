# « Vue pilote » and « Filmer » in the replay (src: game-src/06-replay.js), in the office: a short flight is staged with a camera moved by hand
# (the recorder keeps the camera of each frame), the replay is switched to the pilot's view: the camera must be the recorded one, the screen
# of the flight shown with the recorded race time, its buttons hidden; a chosen camera (chase) is kept the whole flight. Then « Filmer » in
# « Montage auto » (the view is not forced) with Chrome told to share this tab by itself: the replay plays once, a video file comes out
# with a sound track. Run with CHROME_ARGS="--auto-accept-this-tab-capture".
import json, base64
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html'); await page.wait_for_timeout(3000)
await page.evaluate("""(() => { const G = __game, d = G.drone, c = G.camera; G.setCraft('quad'); G.setMode('assist'); G.startGame(); d.state = 'fly'; d.landed = false; G.game.running = true;
  for (let i = 0; i < 150; i++) { d.pos.x += 0.006; d.pos.y = 1.2 + 0.2 * Math.sin(i / 40); c.position.set(d.pos.x - 0.6, d.pos.y + 0.2, d.pos.z + 0.3); c.lookAt(d.pos); c.fov = 70 + i * 0.1; G.game.time += 1 / 30; G.recTick(1 / 30); if (i === 75) G.showBanner('Porte 3/7', 'essai', 1.5); }
  G.openMenu('finished'); G.startReplay(); })()""")
await page.wait_for_timeout(500)
print('buttons', await J("({ cams: [...document.getElementById('rp-camsel').options].map((o) => o.value).join(' '), film: !document.getElementById('rp-film').hidden, osdHiddenInDirector: document.getElementById('osd').hidden })"))
await page.evaluate("__game.rpSetPilot(true); __game.rp.paused = true; __game.seekReplay(2)")
await page.wait_for_timeout(2500)
await page.evaluate("__game.rp.paused = false; __game.seekReplay(2.4)"); await page.wait_for_timeout(1500)
print('banner replayed', await J("({ text: document.getElementById('banner').textContent, on: document.getElementById('banner').classList.contains('on') })"))
await page.evaluate("__game.rp.paused = true; __game.seekReplay(2)"); await page.wait_for_timeout(2000)
print('pilot', await J("""(() => { const G = __game, a = G.rec.data, RS = 26, i = 60, o = i * RS, c = G.camera;
  return { camVsRecorded: +Math.hypot(c.position.x - a[o + 16], c.position.y - a[o + 17], c.position.z - a[o + 18]).toFixed(4), fov: [+c.fov.toFixed(1), +a[o + 23].toFixed(1)],
    osdShown: !document.getElementById('osd').hidden, time: document.getElementById('osd-time').textContent, recordedTime: +a[o + 24].toFixed(2),
    btnsHidden: getComputedStyle(document.querySelector('#osd .osd-btns')).visibility, tag: document.getElementById('rp-cam').textContent, sel: document.getElementById('rp-camsel').value }; })()"""))
await page.evaluate("__game.rpSetPilot(false)"); await page.wait_for_timeout(1500)
print('director again', await J("({ pilot: __game.rp.pilot, osdHidden: document.getElementById('osd').hidden })"))
await page.evaluate("__game.rpSetCam('chase'); __game.rp.paused = false; __game.seekReplay(0)"); await page.wait_for_timeout(6000)
print('chase kept', await J("({ view: __game.rp.view, kind: __game.rp.shot && __game.rp.shot.kind, cuts: __game.rp.cuts, t: +__game.rp.t.toFixed(2), sel: document.getElementById('rp-camsel').value })"))
await page.evaluate("__game.rpSetCam('auto')")
try:
    async with page.expect_download(timeout=90000) as dl:
        await page.evaluate("__game.rpFilm()")
        await page.wait_for_timeout(1500)
        print('filming', await J("({ on: !!__game.rp.film, sound: __game.rp.film && __game.rp.film.sound, type: __game.rp.film && __game.rp.film.type, surf: __game.rp.film && __game.rp.film.surf, barHidden: getComputedStyle(document.getElementById('replay')).display, view: __game.rp.view, osdHidden: document.getElementById('osd').hidden })"))
    d = await dl.value
    path = await d.path(); b = open(path, 'rb').read()
    print('file', d.suggested_filename, len(b), b[4:12])
    open('/home/claude/test/k48-film.' + d.suggested_filename.split('.')[-1], 'wb').write(b)
except Exception as e:
    print('film failed', str(e)[:300])
print('after', await J("({ film: !!__game.rp.film, state: __game.game.state, filmingClass: document.body.classList.contains('rp-filming') })"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
