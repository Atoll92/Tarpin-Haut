# The real weather of 44-meteo.js (2 December 2026). Opens the level (LIEU, default vieux-port), chooses « Météo réelle » in the menu's select,
# and for each case of CASES answers Open-Meteo's request with that weather (or, for the case 'live', lets it go to api.open-meteo.com),
# then prints the sky chosen, the wind and sun set, the menu's line, and takes a still from the Pharo towards the port (k63-<case>.jpg).
# A case is [name, weather_code, cloud_cover, precipitation, wind km/h, wind from (deg), gusts, is_day, minutes from now to sunset].
# Last, the choice « Plein jour » is made again and the presets are checked to be back as they were.
import json, os, base64, datetime
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
CASES = json.loads(os.environ.get('CASES', '[["live"], ["mistral", 0, 5, 0, 48, 320, 80, 1, 300], ["pluie", 63, 100, 3.2, 20, 120, 35, 1, 300], ["doree", 1, 20, 0, 10, 200, 15, 1, 40], ["nuit", 2, 40, 0, 8, 80, 12, 0, -200], ["couvert", 3, 95, 0, 12, 160, 20, 1, 300]]'))
state = {'case': None}
async def meteo_route(route):
    c = state['case']
    if c is None or c[0] == 'live': return await route.continue_()
    now = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=1)          # Marseille in winter: UTC+1
    fmt = lambda t: t.strftime('%Y-%m-%dT%H:%M')
    body = {'utc_offset_seconds': 3600, 'current': {'temperature_2m': 12.5, 'weather_code': c[1], 'cloud_cover': c[2], 'precipitation': c[3], 'wind_speed_10m': c[4], 'wind_direction_10m': c[5], 'wind_gusts_10m': c[6], 'is_day': c[7]},
            'daily': {'sunrise': [fmt(now - datetime.timedelta(hours=5))], 'sunset': [fmt(now + datetime.timedelta(minutes=c[8]))]}}
    await route.fulfill(status=200, content_type='application/json', body=json.dumps(body), headers={'access-control-allow-origin': '*'})
await page.route('https://api.open-meteo.com/**', meteo_route)
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?lieu=' + os.environ.get('LIEU', 'vieux-port')); await page.wait_for_timeout(4000)
for n in range(200):
    await page.wait_for_timeout(2500)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks ) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
await page.evaluate("""(() => { const G = __game, V = G.drone.pos.constructor; G.setPlay('libre'); G.startGame(); G.QUALITY.medium.samples = 0; G.setQuality('medium', true); window.T = { t: 1e7 };
  T.base = JSON.stringify({ dir: G.amb.uni.uWindDir.value.toArray(), mw: G.AMBIANCES.mistral.wind, sun: G.AMBIANCES.jour.sun, cl: ['aube', 'jour', 'doree'].map((k) => G.AMBIANCES[k].cloud[0]) });
  T.pick = (v) => { const s = document.getElementById('amb-select'); s.value = v; s.dispatchEvent(new Event('change')); };
  T.info = () => { const G = __game, s = document.getElementById('amb-select'); return { id: G.amb.id, label: s.options[1].textContent, selected: s.value, dir: G.amb.uni.uWindDir.value.toArray().map((v) => +v.toFixed(2)), mistralWind: +G.AMBIANCES.mistral.wind.toFixed(2), jourSun: G.AMBIANCES.jour.sun && G.AMBIANCES.jour.sun.map((v) => +v.toFixed(1)), jourCloud: +G.AMBIANCES.jour.cloud[0].toFixed(2) }; };
  T.shot = () => { const G = __game, S = G.city.col.S, gy = G.citySurf(-80, 40) || 0, d = G.drone; G.cine.on = true; G.cine.puppet = true; G.cine.pos.set(-330, gy + 70 / S, 120); G.cine.look.set(-80, gy + 20 / S, 40); G.cine.fov = 60; d.pos.set(-80, gy + 60, 40); d.state = 'fly'; d.landed = false; d.group.visible = false;
    for (let i = 0; i < 40; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.88); }; })()""")
for c in CASES:
    state['case'] = c
    await page.evaluate("localStorage.removeItem('drone-bureau-meteo-reelle'); T.pick('jour'); T.pick('reel')")
    await page.wait_for_timeout(4000)
    print(c[0], await J("T.info()"))
    open('/home/claude/test/k63-%s.jpg' % c[0], 'wb').write(base64.b64decode((await page.evaluate("T.shot()")).split(',')[1]))
await page.evaluate("T.pick('jour')")
back = await J("JSON.stringify({ dir: __game.amb.uni.uWindDir.value.toArray(), mw: __game.AMBIANCES.mistral.wind, sun: __game.AMBIANCES.jour.sun, cl: ['aube', 'jour', 'doree'].map((k) => __game.AMBIANCES[k].cloud[0]) }) === T.base")
print('presets restored after « Plein jour »:', back, await J("T.info()"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
