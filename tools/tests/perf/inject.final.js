/* ---- PERF INSTRUMENTATION (scratch only) ---- */
{
  const PF = window.__pf = { calls: [], frames: [], acc: {}, lt: [], gl: {}, glCalls: [], t0: performance.now(), mark: [] };
  const now = () => performance.now();
  let depth = 0;
  const wrapNames = ["loadCityData","buildCity","districtBuild","districtSwap","districtDrop","districtUpdate","captureCityEnv","updateFacadeLod","loadFacadePhotos","groundLayers","groundTextures","buildFacadeLibrary","farSea","seaLand","seaMaterial","buildMonuments","colinExtras","ilesAttach","buildLandmarks","buildNav","buildStreetIndex","buildKiosque","buildVelodrome","buildMucem","buildVillaMed","buildPharo","buildTour","buildDavid","farTower","archOpen","voituresLoad","enterCity","disposeCity","updateTiers","cityRangeApply","applyAmbiance","ambWindows","updateAmbiance","updateStreetOsd","updateFete","updateFeu","updateLongchamp","updateVelodrome","updateConcert","updatePort","updateTram","updateBateaux","updateLampes","updateBus","updateTrafic","vieUpdate","voilesUpdate","vieBuild","voilesBuild","traficBuild","busBuild","lampesBuildDistrict","tramDistrictBuild","tramBuild","boatsBuild","updateDeliveryHud","updateCamera","iaFrame","updateHud","ventFrame","ecranFrame","bienvTick","tutoTick","viralFrame","renderFrame","citySun","syncDroneMesh","animateGates","recTick","updateFreestyle","quartierTick","districtWalls","districtFar","cityShadowBox","setShadowBox","updateViralTrails","miniFrame","fosdFrame","atterrDraw","frame"];
  const W = (name, f) => function (...a) {
    const t = now(); depth++;
    let r; try { r = f.apply(this, a); } finally { depth--; const d = now() - t; PF.acc[name] = (PF.acc[name] || 0) + d; if (d > 4) PF.calls.push([name, +t.toFixed(1), +d.toFixed(1), depth]); }
    if (r && typeof r.then === 'function') { const t1 = t; r.then(() => PF.calls.push([name + ':async', +t1.toFixed(1), +(now() - t1).toFixed(1), -1]), () => {}); }
    return r;
  };
  for (const n of wrapNames) { try { const f = eval(n); if (typeof f === 'function') eval(n + ' = W(n, f)'); else console.warn('nowrap', n); } catch (e) { console.warn('nowrap', n, e.message); } }
  // WebGL calls that block the main thread: uploads, mipmaps, shader compile/link status
  const gl = renderer.getContext();
  for (const k of ['texImage2D', 'texSubImage2D', 'texStorage2D', 'texImage3D', 'texSubImage3D', 'generateMipmap', 'compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'bufferData', 'bufferSubData', 'readPixels', 'clientWaitSync', 'getError']) {
    const f = gl[k]; if (!f) continue;
    gl[k] = function (...a) { const t = now(); const r = f.apply(gl, a); const d = now() - t; PF.gl[k] = (PF.gl[k] || 0) + d; if (d > 2) PF.glCalls.push([k, +t.toFixed(1), +d.toFixed(1), (a[6] && a[6].width) || a[3] || 0]); return r; };
  }

  // GPU texture bytes: texStorage2D (levels, fmt, w, h) and texImage2D allocations, minus deleteTexture
  { const bound = new Map(); let cur = null; const BPP = { 0x8058: 4, 0x8C43: 4, 0x8229: 1, 0x822B: 2, 0x8051: 3, 0x881A: 8, 0x8814: 16, 0x8D62: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8C3A: 4, 0x822D: 2, 0x822E: 4, 0x8230: 8, 0x881B: 6 };
    PF.texBytes = 0; PF.texBig = [];
    const bt = gl.bindTexture; gl.bindTexture = function (tg, tx) { cur = tx; return bt.call(gl, tg, tx); };
    const ts = gl.texStorage2D; gl.texStorage2D = function (tg, lv, fmt, w, h) { let b = 0, ww = w, hh = h; for (let i = 0; i < lv; i++) { b += ww * hh * (BPP[fmt] || 4); ww = Math.max(1, ww >> 1); hh = Math.max(1, hh >> 1); } if (tg === gl.TEXTURE_CUBE_MAP) b *= 6; const old = bound.get(cur) || 0; bound.set(cur, b); PF.texBytes += b - old; if (w >= 2048) PF.texBig.push([+now().toFixed(0), w, h, fmt, lv]); return ts.call(gl, tg, lv, fmt, w, h); };
    const ti = gl.texImage2D; gl.texImage2D = function (...a) { if (a.length >= 8 && a[1] === 0) { const b = a[3] * a[4] * (BPP[a[2]] || 4) * (a[0] === gl.TEXTURE_2D ? 1 : 1); const k = a[0] === gl.TEXTURE_2D ? cur : null; if (k) { const old = bound.get(k) || 0; bound.set(k, b); PF.texBytes += b - old; } } return ti.apply(gl, a); };
    const dt = gl.deleteTexture; gl.deleteTexture = function (tx) { PF.texBytes -= bound.get(tx) || 0; bound.delete(tx); return dt.call(gl, tx); };
  }
  { const rf = renderFrame; renderFrame = function (...a) { const I = renderer.info; I.autoReset = false; I.reset(); const r = rf.apply(this, a); PF.rinfo = [I.render.calls, I.render.triangles]; I.autoReset = true; return r; }; }
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) PF.lt.push([+e.startTime.toFixed(1), +e.duration.toFixed(1)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) { console.warn('no longtask', e.message); }
  // frame log: real rAF timestamps + per-frame accumulators snapshot
  let last = 0; const F = (t) => { if (last) { const info = renderer.info; PF.frames.push([+t.toFixed(1), +(t - last).toFixed(1), (PF.rinfo || [0])[0], (PF.rinfo || [0, 0])[1],  info.memory.textures, info.memory.geometries,  info.programs ? info.programs.length : 0, (performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0) | 0, dist.cur, PF.snap ? PF.snap() : null, (PF.texBytes / 1048576) | 0]); }
    PF.facc = null; last = t; requestAnimationFrame(F); };
  requestAnimationFrame(F);
  // per-frame module costs: snapshot of acc deltas every frame
  let prev = {}; PF.snap = () => { const o = {}; for (const k in PF.acc) { const d = PF.acc[k] - (prev[k] || 0); if (d > 0.05) o[k] = +d.toFixed(2); } prev = { ...PF.acc }; return o; };
  window.__x = { renderer, scene, city, dist, drone, cine, fx, world, game, settings, camera, setQuality, THREE, setPlay: typeof setPlay === 'function' ? setPlay : null, startGame: typeof startGame === 'function' ? startGame : null, citySurf, QUALITY, amb };
  window.__x.noWatch = () => { watchFrameRate = () => {}; };
}
