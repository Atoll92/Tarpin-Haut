# « Clip 15 s » (game-src/70-clip.js, 4 December 2026). Marseille global at the Vieux-Port: a free flight of FLY seconds (default 30) flown on
# the page's own loop with the keyboard (take-off, forward, turns), then J. Checks: an MP4 is downloaded (ffprobe: H.264 video at 1080 × 1920,
# duration ≈ 15 s or a little more with the director's slow motion, an audio track), the first and last frames are the recorded times
# (flight end − 15 s and the flight's end), the flight is given back as it was (same place, speed, clock, recorder; the pause menu), and it
# flies on after « Reprendre ». Then from the pause menu a landscape clip with the director (kept in memory: 1920 × 1080), and from the replay
# a clip in the pilot's view that gives the replay back where it stood. Render times are printed. Files and stills in OUT/k89-*.
# FLY (seconds), KEEP=1 copies the clip and stills to ~/Downloads/Tarpin-Haut-visuels/13-steam-chantiers/clip15/.
import json, os, subprocess, shutil, pathlib, base64
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
FLY = float(os.environ.get('FLY', '30')); OUTD = pathlib.Path('/home/claude/test'); fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name, info, flush=True)
    if not ok: fails.append(name)
def probe(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,nb_frames,duration,sample_rate,channels:format=duration,size', '-of', 'json', str(path)], capture_output=True, text=True)
    return json.loads(r.stdout or '{}')
def still(path, t, out):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(t), '-i', str(path), '-frames:v', '1', '-q:v', '3', str(out)])
async def ready():
    for n in range(200):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?lieu=vieux-port'); await page.wait_for_timeout(3000); await ready()
print('can', await J("({ can: __game.clip15Can(), fmt: __game.clip15.fmt, cam: __game.clip15.cam, keys: document.getElementById('btn-clip-fmt').textContent })"), flush=True)
await page.evaluate("(() => { const G = __game; G.setPlay('libre'); G.setMode('assist'); G.settings.cam = 'chase'; G.setAmbiance('doree'); G.startGame(); })()")
await page.wait_for_timeout(1500)
# the flight: up, then forward with turns, on the page's own loop
await page.keyboard.down('KeyW'); await page.wait_for_timeout(1800); await page.keyboard.up('KeyW')
t = 0.0; seq = [('ArrowUp', 4.0), ('KeyD', 1.2), ('ArrowUp', 4.0), ('KeyA', 1.6), ('ArrowUp', 3.0), ('KeyW', 0.8)]
while t < FLY - 2:
    for k, d in seq:
        if t >= FLY - 2: break
        await page.keyboard.down('ArrowUp' if k != 'ArrowUp' else k); await page.keyboard.down(k); await page.wait_for_timeout(int(d * 1000)); await page.keyboard.up(k); await page.keyboard.up('ArrowUp'); t += d
before = await J("(() => { const G = __game, d = G.drone; return { state: G.game.state, pos: [d.pos.x, d.pos.y, d.pos.z], vel: [d.vel.x, d.vel.y, d.vel.z], time: G.game.time, recN: G.rec.n, recT: G.rec.t, dur: (G.rec.n - 1) / 30, fpvEnd: G.rec.data[(G.rec.n - 1) * 30 + 25] }; })()")
print('flight', {k: (round(v, 3) if isinstance(v, float) else v) for k, v in before.items() if k not in ('pos', 'vel')}, 'speed', round(sum(x * x for x in before['vel']) ** 0.5, 3), flush=True)
# J: the clip of the last 15 s
async with page.expect_download(timeout=600000) as dl:
    await page.keyboard.press('KeyJ')
    await page.wait_for_timeout(800)
    mid = await J("({ card: !document.getElementById('clip15').hidden, txt: document.getElementById('clip15-txt').textContent, state: __game.game.state, exp: !!__game.pro.exp })")
    print('during', mid, flush=True)
d = await dl.value; f = OUTD / 'k89-clip.mp4'; await d.save_as(str(f))
res = await J("(() => { const r = { ...__game.clip15.last }; delete r.blob; return r; })()")
print('result', res, flush=True)
P = probe(f); vs = [s for s in P.get('streams', []) if s['codec_type'] == 'video']; au = [s for s in P.get('streams', []) if s['codec_type'] == 'audio']
dur = float(P.get('format', {}).get('duration', 0)); print('ffprobe', P, flush=True)
check('file name', d.suggested_filename.startswith('tarpin-haut-clip-') and d.suggested_filename.endswith('.mp4'), d.suggested_filename)
check('video 1080x1920', bool(vs) and vs[0]['width'] == 1080 and vs[0]['height'] == 1920, vs and (vs[0]['codec_name'], vs[0]['width'], vs[0]['height']))
check('h264', bool(vs) and vs[0]['codec_name'] == 'h264')
check('duration ~15 s', 14.5 <= dur <= 15 * 2.2 + 1, dur)
check('audio track', bool(au), au and (au[0]['codec_name'], au[0].get('sample_rate'), au[0].get('channels')))
check('size', f.stat().st_size > 1e6, f.stat().st_size)
after = await J("(() => { const G = __game, d = G.drone, L = G.rp.live; return { live: { pos: [L.dv[0].x, L.dv[0].y, L.dv[0].z], vel: [L.dv[1].x, L.dv[1].y, L.dv[1].z], time: L.game.time }, recDur: (G.rec.n - 1) / 30, state: G.game.state, pos: [d.pos.x, d.pos.y, d.pos.z], vel: [d.vel.x, d.vel.y, d.vel.z], time: G.game.time, recN: G.rec.n, menu: !document.getElementById('menu').hidden, card: !document.getElementById('clip15').hidden, w: G.renderer.domElement.width, h: G.renderer.domElement.height, inner: [innerWidth, innerHeight], btn: !document.getElementById('btn-clip15').hidden }; })()")
dp = max(abs(a - b) for a, b in zip(after['live']['pos'], after['pos'])); dv = max(abs(a - b) for a, b in zip(after['live']['vel'], after['vel']))
check('first frame = flight end - 15 s', abs(res['t0'] - (after['recDur'] - 0.1 - 15)) <= 1.5 / 30, (round(res['t0'], 3), round(after['recDur'] - 15.1, 3)))
check('last frame = flight end', abs(res['t1'] - (after['recDur'] - 0.1)) <= 1.5 / 30, (round(res['t1'], 3), round(after['recDur'] - 0.1, 3)))
check('stopped on the key', after['recDur'] - before['dur'] < 1.0, round(after['recDur'] - before['dur'], 3))
check('moving at the key', sum(x * x for x in after['live']['vel']) ** 0.5 > 0.05)
check('given back paused', after['state'] == 'paused' and after['menu'] and not after['card'], after)
check('same place and speed', dp < 1e-6 and dv < 1e-6, (dp, dv))
check('same clock', abs(after['time'] - after['live']['time']) < 1e-6, (after['time'], after['live']['time']))
check('recorder kept', abs((after['recN'] - 1) / 30 - 0.1 - res['tEnd']) < 0.05, (after['recN'], res['tEnd']))
check('canvas back to the window', abs(after['w'] / after['h'] - after['inner'][0] / after['inner'][1]) < 0.02 and after['w'] != 1080, (after['w'], after['h']))
for k, tt in (('first', 0.05), ('last', max(0, dur - 0.1))): still(f, tt, OUTD / f'k89-{k}.jpg')
still(f, dur / 2, OUTD / 'k89-mid.jpg')
# flies on
await page.evaluate("__game.resumeGame()"); await page.keyboard.down('ArrowUp'); await page.wait_for_timeout(2500); await page.keyboard.up('ArrowUp')
on = await J("(() => { const G = __game, d = G.drone; return { state: G.game.state, pos: [d.pos.x, d.pos.y, d.pos.z], recN: G.rec.n }; })()")
moved = max(abs(a - b) for a, b in zip(on['pos'], after['pos']))
check('flies on after Reprendre', on['state'] == 'play' and moved > 0.05 and on['recN'] > after['recN'] + 30, (on['state'], round(moved, 3), on['recN']))
# from the pause menu: landscape, the director
await page.evaluate("__game.openMenu('pause')")
r2 = await page.evaluate("__game.clip15Make({ fmt: 'h', cam: 'auto', keep: true }).then((r) => r && JSON.parse(JSON.stringify({ ...r, blob: undefined, st: __game.game.state })))")
print('landscape', r2, flush=True)
check('landscape 1920x1080 director', bool(r2) and r2['w'] == 1920 and r2['h'] == 1080 and r2['view'] == 'auto' and r2['st'] == 'paused', r2 and (r2['w'], r2['h'], r2['view'], r2['st']))
# from the replay, pilot view, 6 s: the replay is given back where it stood
await page.evaluate("__game.startReplay(); __game.rp.paused = true; __game.seekReplay(12)"); await page.wait_for_timeout(500)
r3 = await page.evaluate("__game.clip15Make({ cam: 'pilot', sec: 6, keep: true }).then((r) => r && JSON.parse(JSON.stringify({ ...r, blob: undefined, st: __game.game.state, rt: __game.rp.t, paused: __game.rp.paused, rview: __game.rp.view })))")
print('from replay', r3, flush=True)
check('pilot view used', bool(r3) and r3['view'] == 'pilot', r3 and r3['view'])
check('from replay', bool(r3) and r3['st'] == 'replay' and abs(r3['rt'] - 12) < 0.05 and r3['paused'] and abs(r3['t1'] - 12) < 0.1 and abs(r3['t0'] - 6) < 0.1, r3 and (r3['st'], r3['rt'], r3['t0'], r3['t1']))
await page.evaluate("__game.stopReplay()")
logs2 = [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l and 'GPU stall' not in l]
print('LOGS', logs2[:10])
check('no page error', not any('pageerror' in l for l in logs2))
if os.environ.get('KEEP'):
    dst = pathlib.Path.home() / 'Downloads/Tarpin-Haut-visuels/13-steam-chantiers/clip15'; dst.mkdir(parents=True, exist_ok=True)
    for n in ('k89-clip.mp4', 'k89-first.jpg', 'k89-mid.jpg', 'k89-last.jpg'): shutil.copy(OUTD / n, dst / n)
    (dst / 'k89-result.json').write_text(json.dumps({'before': before, 'result': res, 'ffprobe': P, 'landscape': r2, 'replay': r3}, indent=1))
print('K89', 'PASS' if not fails else 'FAIL ' + ', '.join(fails))
