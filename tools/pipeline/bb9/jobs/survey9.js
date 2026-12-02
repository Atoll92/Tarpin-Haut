// The survey step of the façade photographs, written again on 1 December 2026 (the one of bb6…bb8 was not kept): which street pictures Panoramax has in a box.
// Run in a tab of https://panoramax.ign.fr/api/ after setting window.BOX9 = [x0, y0, x1, y1] (Lambert-93 metres from the centre of the first district, x east, y north;
// the boxes of bb9: n [-1650, 1650, 250, 2950], g [-1650, -1650, -1200, -800], p [-1650, -5300, 250, -4300], q [-1650, -6600, 250, -5300]).
// It asks /api/search for the box, cut in four again and again wherever an answer comes back full, and fills
// window.PXS.items: Map id -> {id, lon, lat, az, t, col, fov, model, lic, prod, rk}, which is what the download job (panoramax9.js) reads.
window.PXS = window.PXS || { items: new Map() }; window.SV9 = { state: 'run', calls: 0, full: 0, err: null };
(async () => {
  const J = window.SV9, LIMIT = 1000, CX = 893107.82, CY = 6247205.64, M = 15, B = window.BOX9;
  const inv = (x, y) => { const n = 0.7256077650532670, C = 11754255.426096, xs = 700000, ys = 12655612.049876, e = 0.0818191910428158, R = Math.hypot(x - xs, y - ys), g = Math.atan((x - xs) / (ys - y)), lon = 3 * Math.PI / 180 + g / n, L = -Math.log(R / C) / n; let la = 2 * Math.atan(Math.exp(L)) - Math.PI / 2; for (let i = 0; i < 8; i++) la = 2 * Math.atan(Math.pow((1 + e * Math.sin(la)) / (1 - e * Math.sin(la)), e / 2) * Math.exp(L)) - Math.PI / 2; return [lon * 180 / Math.PI, la * 180 / Math.PI]; };
  const cs = [[B[0] - M, B[1] - M], [B[0] - M, B[3] + M], [B[2] + M, B[1] - M], [B[2] + M, B[3] + M]].map(([x, y]) => inv(CX + x, CY + y));
  const todo = [[Math.min(...cs.map((c) => c[0])), Math.min(...cs.map((c) => c[1])), Math.max(...cs.map((c) => c[0])), Math.max(...cs.map((c) => c[1]))]];
  while (todo.length) { const b = todo.pop(); let j = null;
    for (let t = 0; t < 4 && !j; t++) { try { const r = await fetch('/api/search?limit=' + LIMIT + '&bbox=' + b.map((v) => v.toFixed(6)).join(',')); if (!r.ok) throw new Error(r.status); j = await r.json(); } catch (e) { J.last = String(e); await new Promise((q) => setTimeout(q, 2000)); } }
    if (!j) throw new Error('search failed ' + J.last); J.calls++;
    if (j.features.length >= LIMIT && b[2] - b[0] > 2e-5) { J.full++; const mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2; todo.push([b[0], b[1], mx, my], [mx, b[1], b[2], my], [b[0], my, mx, b[3]], [mx, my, b[2], b[3]]); continue; }
    for (const f of j.features) { const p = f.properties, io = p['pers:interior_orientation'] || {};
      window.PXS.items.set(f.id, { id: f.id, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], az: p['view:azimuth'], t: p.datetime, col: f.collection, fov: io.field_of_view, model: io.camera_model || '', lic: p.license, prod: p['geovisio:producer'], rk: p['geovisio:rank_in_collection'] }); } }
  J.state = 'done';
})().catch((e) => { window.SV9.state = 'error'; window.SV9.err = String(e).slice(0, 300); });
'started';
