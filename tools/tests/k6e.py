import base64, json, os
await page.goto('http://game.test/index.html?lite=1'); await page.wait_for_timeout(2500)
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.evaluate("__game.startGame()"); await page.wait_for_timeout(800)
await page.evaluate("""(amb) => { window.requestAnimationFrame = () => 0; const G = __game; G.QUALITY.medium.samples = 0; G.QUALITY.medium.shadow = 1024; G.setQuality('medium', true); G.setAmbiance(amb); window.T = { t: 1e7 }; G.settings.cam = 'chase';
  T.put = (x, z, h) => { G.drone.pos.set(x, G.world.groundAt(x, z) + h, z); G.drone.vel.set(0, 0, 0); }; T.w = (x, y, h) => [x / 4, (h - 14.504) / 4, -y / 4];
  T.cam = (p, l, fov) => { G.cine.on = true; G.cine.puppet = true; G.cine.pos.set(...T.w(...p)); G.cine.look.set(...T.w(...l)); G.cine.fov = fov || 60; G.drone.group.visible = false; };
  T.shot = async (n = 5) => { for (let k = 0; k < 4; k++) { G.updateFacadeLod(1); for (let w = 0; w < 50 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.88); };
  T.info = () => ({ cur: G.dist.cur, list: G.dist.list.map((d) => d.id.replace('global', 'g') + ':' + (d.state ? 'ghost' : d.data ? 'data' : d.failed ? 'FAILED' : '-')).join(' '), name: G.city.data.head.name, bounds: [G.world.bounds.min.x, G.world.bounds.max.x, G.world.bounds.min.z, G.world.bounds.max.z].map((v) => +v.toFixed(1)), built: G.dist.built, heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576) }); }""", os.environ.get('AMB', 'jour'))
async def go(x, z, idx):
    await page.evaluate(f"T.put({x}, {z}, 20)")
    for k in range(60):
        r = json.loads(await page.evaluate("(() => { __game.districtUpdate(0.5); return JSON.stringify({ i: T.info(), st: __game.dist.list.map((d) => !!d.state || d.failed) }); })()"))
        if r['st'][idx]: break
        await page.wait_for_timeout(2000)
    return r['i']
async def save(name, p, l, fov=62):
    d = await page.evaluate(f"(async () => {{ T.cam({json.dumps(p)}, {json.dumps(l)}, {fov}); return T.shot(); }})()"); open(f'/home/claude/test/k6-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
print('near c1', await go(-405, 100, 2))
print('in c1', await page.evaluate("""(() => { const G = __game; T.put(-425, 100, 20); G.districtUpdate(0.016); const o = T.info(); o.street = G.streetAt(G.drone.pos.x - G.city.off.x, G.drone.pos.z - G.city.off.z); o.seam = [G.world.groundAt(-413.2, 175), G.world.groundAt(-411.8, 175)].map((v) => +v.toFixed(2)); return JSON.stringify(o); })()"""))
await save('pharoW', [-1830, -330, 60], [-1655, -449, 36]); await save('catalans', [-2010, -740, 28], [-1830, -880, 4])
print('near c2', await go(-500, 280, 3))
print('in c2', await page.evaluate("""(() => { const G = __game; T.put(-500, 295, 20); G.districtUpdate(0.016); const o = T.info(); o.street = G.streetAt(G.drone.pos.x - G.city.off.x, G.drone.pos.z - G.city.off.z); o.bridge = +(G.world.groundAt(-2247 / 4, 1445 / 4) * 4 + 14.5).toFixed(1); o.walls = (G.city.data.head.walls || []).length; return JSON.stringify(o); })()"""))
print('probe', await page.evaluate("""(async () => { const G = __game, T3 = G.THREE, c2 = document.createElement('canvas'); c2.width = 32; c2.height = 18; const x = c2.getContext('2d'); T.cam([-2400, -1340, 70], [-2250, -1435, 5], 62);
  const col = () => { for (let i = 0; i < 3; i++) { T.t += 33; G.frame(T.t); } x.drawImage(G.canvas, 0, 0, 32, 18); const d = x.getImageData(0, 0, 32, 18).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } const n = d.length / 4; return [r / n, g / n, b / n].map(Math.round); };
  const F = G.city.far.mesh, out = { base: col() }, gl = G.renderer.getContext(), M = F.material; out.glerr = gl.getError(); out.mat = { tone: M.toneMapped, fog: M.fog, vc: M.vertexColors, flat: M.flatShading, mapVer: M.map.version, mapSrcVer: M.map.source.version, cs: M.map.colorSpace, fmt: M.map.format, type: M.map.type, mip: M.map.generateMipmaps, flipY: M.map.flipY, min: M.map.minFilter, hasOnUpdate: !!M.map.onUpdate, props: !!G.renderer.properties.get(M.map).__webglTexture };
  const m0 = M.map; M.map = null; M.needsUpdate = true; out.noMap = col(); M.map = G.city.data.ortho; M.needsUpdate = true; out.orthoMap = col(); M.map = m0; M.needsUpdate = true; out.back = col();
  const P = F.geometry.attributes, bad = {}; for (const k in P) { let n = 0; const a = P[k].array; for (let q = 0; q < a.length; q++) if (!(a[q] === a[q]) || Math.abs(a[q]) > 1e6) n++; bad[k] = n; } out.bad = bad;
  return JSON.stringify(out); })()"""))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
