# Calanques step 1, part A: the cost of ilesSinkFar (the far relief lowered under the calanques' islands, 42-iles.js). Each call is timed
# by the engine (__game.iles.ms); the old whole-grid version (every vertex visited per island, a new index, computeVertexNormals of the
# whole grid) is timed on a copy of the same far relief; the normals the local recompute left are compared with a whole-grid recompute.
# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k70.py
import json
async def J(js): return json.loads(await page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"))
await page.goto('http://game.test/index.html?lieu=pointe-rouge')
for n in range(150):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
await page.evaluate("__game.setPlay('libre'); __game.startGame()")
for k in range(40):
    await page.evaluate("(() => { const d = __game.drone; d.pos.x = -330; d.pos.z = 1600; d.pos.y = __game.world.groundAt(-330, 1600) + 15; d.vel.set(0, 0, 0); })()"); await page.wait_for_timeout(500)
print("engine calls (ms)", await J("({ ms: __game.iles.ms || null, grids: __game.iles.grids && __game.iles.grids.children.map((m) => m.name), n: __game.city.far && __game.city.far.mesh.geometry.attributes.position.count, has: !!__game.ilesSinkFar, lite: __game.LITE, load: __game.iles.load ? await __game.iles.load.then((I) => I ? Object.keys(I.grids) : 'null') : 'none' })"))
print([l for l in logs if 'les' in str(l) or 'rror' in str(l)][:6])
print(await J("""(() => { const G = __game, F = G.city.far.mesh, S = G.city.col.S, Hd = G.city.data.head, out = {};
  const g1 = F.geometry.clone();
  const old = (geo) => { const t0 = performance.now(), pos = geo.attributes.position, a = pos.array, o = Hd.district ? Hd.district.off : [0, 0], ox = o[0], oz = -o[1], low = -1e9; let n = 0;
    for (const m of G.iles.grids.children) { const k = m.userData.ile, at = m.userData.at; if (!at || k === 'frioul' || k === 'if') continue; const B = m.geometry.boundingBox; const x0 = B.min.x * S - 30, x1 = B.max.x * S + 30, z0 = B.min.z * S - 30, z1 = B.max.z * S + 30;
      for (let i = 0; i < a.length; i += 3) { const x = a[i] * S + ox, z = a[i + 2] * S + oz; if (x < x0 || x > x1 || z < z0 || z > z1 || a[i + 1] <= low) continue; if (Math.max(at(x, z), at(x + 12, z), at(x - 12, z), at(x, z + 12), at(x, z - 12)) > -3.9) { n++; } } }
    const m = Math.round(Math.sqrt(a.length / 3)), all = new Uint32Array((m - 1) * (m - 1) * 6); let k = 0;
    for (let r = 0; r < m - 1; r++) for (let c = 0; c < m - 1; c++) { const q = r * m + c; all[k++] = q; all[k++] = q + m; all[k++] = q + 1; all[k++] = q + 1; all[k++] = q + m; all[k++] = q + m + 1; }
    const oi = geo.index; geo.setIndex(new G.THREE.BufferAttribute(all, 1)); geo.computeVertexNormals(); geo.setIndex(oi); geo.computeBoundingSphere(); return [+(performance.now() - t0).toFixed(2), n, m]; };
  out.old = [old(g1), old(g1), old(g1)];
  const g2 = F.geometry.clone(), m = Math.round(Math.sqrt(g2.attributes.position.count)), all = new Uint32Array((m - 1) * (m - 1) * 6); let k = 0;
  for (let r = 0; r < m - 1; r++) for (let c = 0; c < m - 1; c++) { const q = r * m + c; all[k++] = q; all[k++] = q + m; all[k++] = q + 1; all[k++] = q + 1; all[k++] = q + m; all[k++] = q + m + 1; }
  g2.setIndex(new G.THREE.BufferAttribute(all, 1)); g2.computeVertexNormals(); const A = F.geometry.attributes.normal.array, B = g2.attributes.normal.array; let worst = 0; for (let i = 0; i < A.length; i++) worst = Math.max(worst, Math.abs(A[i] - B[i]));
  out.normalDiff = worst; out.city = G.dist.list[G.dist.cur].id; out.built = G.dist.list.filter((d) => d.state).map((d) => d.id); return out; })()"""))
