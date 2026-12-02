import json
await page.goto('http://game.test/index.html?lite=1'); await page.wait_for_timeout(2500)
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.evaluate("__game.startGame()"); await page.wait_for_timeout(800)
await page.evaluate("(() => { window.requestAnimationFrame = () => 0; const G = __game; G.dist.near = 3000; G.drone.pos.set(-405, G.world.groundAt(-405, 100) + 20, 100); })()")
for k in range(80):
    if await page.evaluate("(() => { __game.districtUpdate(0.5); return !!__game.dist.list[3].state; })()"): break
    await page.wait_for_timeout(2000)
print(await page.evaluate("""(() => { const G = __game, T3 = G.THREE, out = [], g = G.dist.list[3].state.group, box = new T3.Box3();
  g.updateMatrixWorld(true); g.traverse((o) => { if (!o.isMesh || !o.geometry) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); const s = box.getSize(new T3.Vector3());
    if (!isFinite(s.y) || s.y > 45 || box.max.y > 60 || box.min.y < -12) out.push({ vis: o.visible, mat: (o.material && (o.material.type || 'arr')), inst: !!o.isInstancedMesh, min: box.min.toArray().map((v) => Math.round(v)), max: box.max.toArray().map((v) => Math.round(v)), tris: Math.round((o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3) }); });
  const H = G.dist.list[3].state.data.head, bl = H.buildings.map((b) => [b[0], b[1]]); const tall = bl.map((b, i) => [b[0] - b[1], i]).sort((a, b) => b[0] - a[0]).slice(0, 4);
  return JSON.stringify({ odd: out.slice(0, 10), tall, eaveMax: Math.max(...bl.map((b) => b[0])), baseMin: Math.min(...bl.map((b) => b[1])) }); })()"""))
