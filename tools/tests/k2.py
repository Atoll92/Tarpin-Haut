import json, os
LVL = os.environ.get('LVL', 'global')
if os.environ.get('LITE'): await page.goto('http://game.test/index.html?lite=1'); await page.wait_for_timeout(2500)
await page.evaluate(f"__game.setLevel('{LVL}')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate(f"!!(__game.world.city && __game.city.col && __game.world.cityId === '{LVL}')"): break
print('level', await page.evaluate("JSON.stringify({ name: __game.world.name, lite: __game.LITE, bounds: [__game.world.bounds.min.x, __game.world.bounds.max.x, __game.world.bounds.min.z, __game.world.bounds.max.z], boxes: __game.city.data.head.boxes || __game.city.data.head.box2, models: (__game.city.data.head.landmarks.models || []).map((m) => m.type).join(',') })"))
print('checks', await page.evaluate("""() => { const G = __game, H = G.city.data.head, S = H.S, V = G.drone.pos.constructor, out = {};
  const P = (x, y, h) => new V(x / S, (h - H.alt0) / S, -y / S), hit = (x, y, h, r = 0.1) => { let b = false; G.collide(P(x, y, h), r, () => { b = true; }); return b || G.pointBlocked(x / S, (h - H.alt0) / S, -y / S); };
  out.openSeaInAnnex = !hit(-1560, -330, 30); out.overJ4 = !hit(-1520, -80, 30); out.westOfMainOutsideAnnex = hit(-1300, -1000, 60); out.westOfMainOutsideAnnexN = hit(-1300, 400, 60);
  out.beyondWestEdge = hit(-1660, -300, 30); out.eastAnnexStill = !hit(1400, 750, 110); out.eastOutside = hit(1400, 0, 110);
  out.insideMucem = hit(-1430, -167, 10); out.aboveMucem = !hit(-1430, -167, 30); out.bridgeJ4 = hit(-1390, -229, 18.6, 0.3); out.underBridgeJ4 = !hit(-1390, -229, 8); out.aboveBridgeJ4 = !hit(-1390, -229, 24);
  out.bridgeStLaurent = hit(-1288, -290.4, 16.5, 0.3); out.underBridgeStLaurent = !hit(-1288, -290.4, 8);
  out.villaBack = hit(-1361, -104, 8); out.villaCorner = hit(-1380.5, -104.5, 8); out.villaSlab = hit(-1338, -138, 17); out.underVilla = !hit(-1335, -140, 6); out.pharoWing = hit(-1622, -438, 36); out.fortTower = hit(-1276, -387, 30);
  out.ground = [G.world.groundAt(-1520 / S, 80 / S) * S + H.alt0, G.world.groundAt(-1560 / S, 330 / S) * S + H.alt0].map((v) => +v.toFixed(2));
  out.restosWest = G.city.data.head.restos.filter((r) => r[0] < -1200).length; out.roadsWest = H.roads.filter((r) => r.pts.every((p) => p[0] * S < -1200)).length;
  return JSON.stringify(out); }"""))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:6])
