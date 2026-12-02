// Street name and house number under the craft: road centre lines carry the street (BD TOPO), the numbers come from the Base Adresse Nationale.
const streetView = { ix: null, cur: -1, text: '', t: 0 };
const REP_LABEL = ['', ' bis', ' ter', ' quater', 'A', 'C', 'D', 'E'];

function buildStreetIndex(D, H) {
  const S = H.S; streetView.ix = null; streetView.cur = -1; streetView.text = '';
  if (!H.streets || !H.streets.length) return;
  const half = H.half / S, cs = 24 / S, nc = Math.ceil(2 * half / cs), cellOf = (x, z) => { const c = Math.floor((x + half) / cs), r = Math.floor((z + half) / cs); return c < 0 || r < 0 || c >= nc || r >= nc ? -1 : r * nc + c; };
  const segs = [], roadCell = new Map(), addrCell = new Map(), put = (m, k, v) => { const a = m.get(k); if (a) { if (a[a.length - 1] !== v) a.push(v); } else m.set(k, [v]); };
  for (const r of H.roads || []) {
    if (!(r.s >= 0)) continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const ax = r.pts[i][0], az = r.pts[i][1], bx = r.pts[i + 1][0], bz = r.pts[i + 1][1], L = Math.hypot(bx - ax, bz - az), id = segs.length / 5; segs.push(ax, az, bx, bz, r.s);
      for (let t = 0, n = Math.max(1, Math.ceil(L / (cs * 0.5))); t <= n; t++) { const k = cellOf(ax + (bx - ax) * t / n, az + (bz - az) * t / n); if (k >= 0) put(roadCell, k, id); }
    }
  }
  const A = D.addr || new Int16Array(0), na = A.length / 4;
  for (let i = 0; i < na; i++) { const k = cellOf(A[i * 4] / 2 / S, A[i * 4 + 1] / 2 / S); if (k >= 0) put(addrCell, k, i); }
  streetView.ix = { S, cs, nc, half, cellOf, segs: new Float32Array(segs), roadCell, addrCell, A, names: H.streets };
}

// The street the point is on (nearest named centre line within 30 m, the current one favoured so the label does not flicker at crossings) and the nearest number on it.
function streetAt(x, z) {
  const X = streetView.ix; if (!X) return '';
  const S = X.S, c0 = Math.floor((x + X.half) / X.cs), r0 = Math.floor((z + X.half) / X.cs); let best = 30 / S, street = -1;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const c = c0 + dc, r = r0 + dr; if (c < 0 || r < 0 || c >= X.nc || r >= X.nc) continue; const list = X.roadCell.get(r * X.nc + c); if (!list) continue;
    for (const id of list) {
      const ax = X.segs[id * 5], az = X.segs[id * 5 + 1], bx = X.segs[id * 5 + 2], bz = X.segs[id * 5 + 3], s = X.segs[id * 5 + 4], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2)); let d = Math.hypot(x - ax - ex * t, z - az - ez * t); if (s === streetView.cur) d -= 5 / S;
      if (d < best) { best = d; street = s; }
    }
  }
  let num = -1, nd = (street >= 0 ? 45 : 28) / S, ns = street;
  for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
    const c = c0 + dc, r = r0 + dr; if (c < 0 || r < 0 || c >= X.nc || r >= X.nc) continue; const list = X.addrCell.get(r * X.nc + c); if (!list) continue;
    for (const i of list) { const s = X.A[i * 4 + 3] & 4095; if (street >= 0 && s !== street) continue; const d = Math.hypot(X.A[i * 4] / 2 / S - x, X.A[i * 4 + 1] / 2 / S - z); if (d < nd) { nd = d; num = i; ns = s; } }
  }
  streetView.cur = ns; if (ns < 0) return '';
  return num >= 0 ? `${X.A[num * 4 + 2]}${REP_LABEL[(X.A[num * 4 + 3] >> 12) & 7]} ${X.names[ns]}` : X.names[ns];
}

function updateStreetOsd(dt) {
  const el = $('osd-street'); if (!el) return;
  const on = settings.streetNames && world.city && !!streetView.ix; if (el.hidden === on) el.hidden = !on; if (!on) return;
  if ((streetView.t -= dt) > 0) return; streetView.t = 0.25;
  const inside = world.monde && drone.pos.y < city.off.y - 1;                   // still in the office: nothing to say
  const txt = inside ? '' : streetAt(drone.pos.x - city.off.x, drone.pos.z - city.off.z);
  if (txt !== streetView.text) { streetView.text = txt; el.textContent = txt; el.style.visibility = txt ? 'visible' : 'hidden'; }
}

function setStreetNames(on) {
  settings.streetNames = on; store.set('drone-bureau-rues', on ? 'oui' : 'non');
  const b = $('btn-street'); if (b) { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Adresse : rue et numéro affichés' : 'Adresse : masquée'; }
}
