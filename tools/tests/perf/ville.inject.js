/* tools/tests/perf/ville.sh: eval in the engine's scope, long tasks, the loading screen's moments, each program the renderer makes */
{
  const PV = window.__pv = { lt: [], ev: [], progs: [], seen: new Set() };
  window.__ev = (s) => eval(s);
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) PV.lt.push([+e.startTime.toFixed(0), +e.duration.toFixed(0)]); }).observe({ entryTypes: ['longtask'] }); } catch { /* no long tasks here */ }
  const ld = document.getElementById('loading'); if (ld) new MutationObserver(() => PV.ev.push(['loading.hidden=' + ld.hidden, +performance.now().toFixed(0)])).observe(ld, { attributes: true, attributeFilter: ['hidden'] });
  PV.scan = () => { let n = 0; for (const p of renderer.info.programs || []) if (!PV.seen.has(p.id)) { PV.seen.add(p.id); PV.progs.push([+performance.now().toFixed(0), p.name, p.cacheKey]); n++; } return n; };
  const tick = () => { PV.scan(); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  /* a city is built with the same « random » numbers every time (trees, chips…), whatever runs between two slices of its build: its arrays can be compared from one build of the page to another */
  const gen0 = buildCityGen;
  buildCityGen = function* (D, opt) { const it = gen0(D, opt), real = Math.random; let sd = 20261204; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (;;) { Math.random = rnd; let r; try { r = it.next(); } finally { Math.random = real; } if (r.done) return r.value; yield r.value; } };
}
