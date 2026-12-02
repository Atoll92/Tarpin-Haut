import json, os
LVL = os.environ.get('LVL', 'global')
await page.evaluate(f"__game.setLevel('{LVL}')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate(f"!!(__game.world.city && __game.city.col && __game.world.cityId === '{LVL}')"): break
await page.evaluate("__game.setPlay('libre'); __game.setAmbChoice('jour'); __game.startGame()"); await page.wait_for_timeout(1000)
print(await page.evaluate("""(() => { window.requestAnimationFrame = () => 0; const G = __game, THREE = G.THREE, R = G.renderer, I = R.info; G.setQuality('medium', true); let t = 1e7; for (let i = 0; i < 3; i++) { t += 33; G.frame(t); }
  const cam = G.camera, fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), vis = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const rows = []; let all = 0, inView = 0, shadow = 0;
  G.scene.traverse((o) => { if (!o.isMesh || !vis(o)) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3 * (o.isInstancedMesh ? o.count : (g.instanceCount && isFinite(g.instanceCount) ? g.instanceCount : 1));
    if (!g.boundingSphere) g.computeBoundingSphere(); let seen = true; if (o.frustumCulled) { const s = (o.isInstancedMesh && o.boundingSphere ? o.boundingSphere : g.boundingSphere).clone().applyMatrix4(o.matrixWorld); seen = fr.intersectsSphere(s); }
    all += n; if (seen) inView += n; if (o.castShadow) shadow += n;
    const m = Array.isArray(o.material) ? o.material[0] : o.material; rows.push([Math.round(n), o.isInstancedMesh ? 'inst x' + o.count : 'mesh', (m.name || m.type) + (m.map ? '+map' : '') + (m.alphaTest ? '+alpha' : '') + (m.transparent ? '+transp' : ''), o.castShadow ? 'shadow' : '-', o.frustumCulled ? 'cull' : 'NOCULL', seen ? 'seen' : 'out', Math.round((o.isInstancedMesh && o.boundingSphere ? o.boundingSphere.radius : g.boundingSphere.radius) * 4) + 'm', o.parent && o.parent.isLOD ? 'LOD' : '']); });
  const K = {}; for (const r of rows) { const k = r[1].split(' ')[0] + ' ' + r[2] + ' ' + r[3] + ' ' + r[4]; K[k] = K[k] || [0, 0, 0]; K[k][0] += r[0]; K[k][1]++; if (r[5] === 'seen') K[k][2] += r[0]; }
  I.autoReset = false; I.reset(); t += 33; G.frame(t); const out = { drawn: { calls: I.render.calls, trisM: +(I.render.triangles / 1e6).toFixed(2) }, sceneTrisM: +(all / 1e6).toFixed(2), inViewM: +(inView / 1e6).toFixed(2), shadowCastersM: +(shadow / 1e6).toFixed(2), byKind: Object.entries(K).sort((a, b) => b[1][0] - a[1][0]).slice(0, 14).map(([k, v]) => k + ': ' + (v[0] / 1e6).toFixed(2) + 'M in ' + v[1] + ' meshes, seen ' + (v[2] / 1e6).toFixed(2) + 'M'), biggest: rows.sort((a, b) => b[0] - a[0]).slice(0, 8).map((r) => r.join(' ')) }; I.autoReset = true; return JSON.stringify(out, null, 1); })()"""))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
