import json, os, time
# A district left far behind is dropped (its pack freed), then built and drawn again on the way back.
errs = []
page.on('console', lambda m: errs.append(m.text) if m.type in ('error',) or 'detached' in m.text or 'InvalidState' in m.text else None)
page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
await page.evaluate("localStorage.clear()")
await page.goto('http://game.test/index.html?lieu=vieux-port')
for n in range(300):
    await page.wait_for_timeout(500)
    if await page.evaluate("!!(window.__x && __x.world.city && __x.city.col && __x.city.data) && document.getElementById('loading').hidden !== false"): break
await page.evaluate("""(() => { const X = __x; X.noWatch(); X.setPlay('libre'); X.startGame(); X.setQuality('high', true); X.cine.on = true; X.cine.puppet = true; X.drone.state = 'fly';
  window.__go = (x, z) => { const y = (X.citySurf(x, z) || 0) + 12; X.drone.pos.set(x, y, z); X.drone.vel.set(0, 0, 0); X.cine.pos.set(x - 3, y + 1.2, z); X.cine.look.set(x + 6, y - 0.6, z); };
  window.__st = () => X.dist.list.map((d, i) => d.id + ':' + (i === X.dist.cur ? 'CUR' : d.state ? (d.state.shown === false ? 'staged' : 'built') : d.data ? 'data' : '-')).join(' ') + ' packs=' + Object.keys(X.city.packs).join(',') + ' tex=' + X.renderer.info.memory.textures + ' texMB=' + ((__pf.texBytes / 1048576) | 0); })()""")
async def go(x, z, t, tag):
    await page.evaluate("__go(%f, %f)" % (x, z))
    for k in range(t):
        await page.wait_for_timeout(1000)
        await page.evaluate("__go(%f, %f)" % (x, z))
    print(tag, await page.evaluate("__st()"), flush=True)
    await page.screenshot(path='%s/back-%s.png' % (OUT, tag))
await go(-500, 120, 14, '1-catalans')
await go(-175, -600, 16, '2-arenc')
await go(-60, 200, 8, '3-centre')
await go(-500, 120, 16, '4-catalans-again')
print('errors', len(errs), errs[:8], flush=True)
