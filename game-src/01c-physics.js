/* ------------------------------------------------------------------ collision: sphere against boxes and voxels */
const _n = new V3();
function sphereBox(p, r, x0, y0, z0, x1, y1, z1, onHit) {
  const qx = clamp(p.x, x0, x1), qy = clamp(p.y, y0, y1), qz = clamp(p.z, z0, z1);
  let dx = p.x - qx, dy = p.y - qy, dz = p.z - qz;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r) return;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2); _n.set(dx / d, dy / d, dz / d); p.addScaledVector(_n, r - d);
  } else {                                     // centre inside the box: leave by the nearest face
    const pen = [p.x - x0, x1 - p.x, p.y - y0, y1 - p.y, p.z - z0, z1 - p.z];
    let k = 0; for (let i = 1; i < 6; i++) if (pen[i] < pen[k]) k = i;
    _n.set(k === 0 ? -1 : k === 1 ? 1 : 0, k === 2 ? -1 : k === 3 ? 1 : 0, k === 4 ? -1 : k === 5 ? 1 : 0);
    p.addScaledVector(_n, pen[k] + r);
  }
  onHit(_n);
}
function collideSphere(p, r, onHit) {
  const cs = world.colliders;
  for (let i = 0; i < cs.length; i++) { const a = cs[i].min, b = cs[i].max; sphereBox(p, r, a[0], a[1], a[2], b[0], b[1], b[2], onHit); }
  const v = world.vox;
  if (v) {
    // the car rides below the lowest layer of scan obstacles: test it against the layer just above, as if lowered to the floor
    const s = v.cs, lift = isCar() ? (v.jMin || 0) * s + 0.02 : 0, y0 = p.y; p.y += lift;
    const i0 = Math.max(0, Math.floor((p.x - r - v.ox) / s)), i1 = Math.min(v.nx - 1, Math.floor((p.x + r - v.ox) / s));
    const j0 = Math.max(0, Math.floor((p.y - r - v.oy) / s)), j1 = Math.min(v.ny - 1, Math.floor((p.y + r - v.oy) / s));
    const k0 = Math.max(0, Math.floor((p.z - r - v.oz) / s)), k1 = Math.min(v.nz - 1, Math.floor((p.z + r - v.oz) / s));
    for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      if (v.solid[(j * v.nz + k) * v.nx + i]) sphereBox(p, r, v.ox + i * s, v.oy + j * s, v.oz + k * s, v.ox + (i + 1) * s, v.oy + (j + 1) * s, v.oz + (k + 1) * s, onHit);
    }
    if (lift) p.y = y0;
  }
  if (world.city) cityCollide(p, r, onHit);
}
function pointBlocked(x, y, z) {
  if (world.city && cityBlocked(x, y, z)) return true;
  const cs = world.colliders;
  for (let i = 0; i < cs.length; i++) { const a = cs[i].min, b = cs[i].max; if (x > a[0] && x < b[0] && y > a[1] && y < b[1] && z > a[2] && z < b[2]) return true; }
  return voxAt(x, y, z);
}
function voxAt(x, y, z) {
  const v = world.vox; if (!v) return false;
  const i = Math.floor((x - v.ox) / v.cs), j = Math.floor((y - v.oy) / v.cs), k = Math.floor((z - v.oz) / v.cs);
  if (i < 0 || j < 0 || k < 0 || i >= v.nx || j >= v.ny || k >= v.nz) return false;
  return v.solid[(j * v.nz + k) * v.nx + i] === 1;
}

/* ------------------------------------------------------------------ floor navigation grid for the dog */
const NAV_CS = 0.2, DOG_H = 0.55, DOG_PAD = 0.2;
function buildNav() {
  const b = world.bounds, nx = Math.ceil((b.max.x - b.min.x) / NAV_CS), nz = Math.ceil((b.max.z - b.min.z) / NAV_CS);
  const blocked = new Uint8Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = b.min.x + (i + 0.5) * NAV_CS, z = b.min.z + (k + 0.5) * NAV_CS;
    let hit = false;
    for (const c of world.colliders) {
      if (c.dogIgnore || c.min[1] > DOG_H || c.max[1] < 0.06) continue;
      if (x > c.min[0] - DOG_PAD && x < c.max[0] + DOG_PAD && z > c.min[2] - DOG_PAD && z < c.max[2] + DOG_PAD) { hit = true; break; }
    }
    if (!hit && world.vox) {                       // scan: an obstacle is something at least three voxel layers tall between ankle and hip height
      const v = world.vox, c = v.cs, pad = 0.14;
      const a0 = Math.max(0, Math.floor((x - pad - v.ox) / c)), a1 = Math.min(v.nx - 1, Math.floor((x + pad - v.ox) / c));
      const c0 = Math.max(0, Math.floor((z - pad - v.oz) / c)), c1 = Math.min(v.nz - 1, Math.floor((z + pad - v.oz) / c));
      const j0 = Math.max(v.jMin || 0, Math.floor(0.14 / c)), j1 = Math.min(v.ny - 1, Math.floor(0.95 / c)); let layers = 0;
      for (let j = j0; j <= j1 && layers < 3; j++) { let any = false; for (let cc = c0; cc <= c1 && !any; cc++) for (let a = a0; a <= a1; a++) if (v.solid[(j * v.nz + cc) * v.nx + a]) { any = true; break; } if (any) layers++; }
      hit = layers >= 3;
    }
    blocked[k * nx + i] = hit ? 1 : 0;
  }
  world.nav = { nx, nz, blocked, g: new Float32Array(nx * nz), from: new Int32Array(nx * nz), closed: new Uint8Array(nx * nz) };
}
const navI = (x) => clamp(Math.floor((x - world.bounds.min.x) / NAV_CS), 0, world.nav.nx - 1);
const navK = (z) => clamp(Math.floor((z - world.bounds.min.z) / NAV_CS), 0, world.nav.nz - 1);
const navX = (i) => world.bounds.min.x + (i + 0.5) * NAV_CS;
const navZ = (k) => world.bounds.min.z + (k + 0.5) * NAV_CS;
function navFree(x, z) {
  const b = world.bounds;
  if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z) return false;
  return !world.nav.blocked[navK(z) * world.nav.nx + navI(x)];
}
function nearestFree(i, k) {
  const { nx, nz, blocked } = world.nav;
  if (!blocked[k * nx + i]) return [i, k];
  for (let r = 1; r < 40; r++) {
    let best = null, bd = 1e9;
    for (let dk = -r; dk <= r; dk++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dk)) !== r) continue;
      const a = i + di, c = k + dk;
      if (a < 0 || c < 0 || a >= nx || c >= nz || blocked[c * nx + a]) continue;
      const d = di * di + dk * dk; if (d < bd) { bd = d; best = [a, c]; }
    }
    if (best) return best;
  }
  return [i, k];
}
function lineFree(x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.1));
  for (let s = 0; s <= n; s++) if (!navFree(lerp(x0, x1, s / n), lerp(z0, z1, s / n))) return false;
  return true;
}
/* A* on the grid, eight neighbours, no cutting through blocked corners. Returns world points. */
function findPath(x0, z0, x1, z1) {
  const nav = world.nav, { nx, nz, blocked, g, from, closed } = nav;
  const [si, sk] = nearestFree(navI(x0), navK(z0)), [ti, tk] = nearestFree(navI(x1), navK(z1));
  const start = sk * nx + si, goal = tk * nx + ti;
  g.fill(Infinity); closed.fill(0); from.fill(-1);
  const heap = [], hf = [];
  const push = (id, f) => { let i = heap.length; heap.push(id); hf.push(f); while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; heap[i] = heap[p]; hf[i] = hf[p]; i = p; } heap[i] = id; hf[i] = f; };
  const pop = () => {
    const top = heap[0], id = heap.pop(), f = hf.pop(), n = heap.length;
    if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hf[c + 1] < hf[c]) c++; if (hf[c] >= f) break; heap[i] = heap[c]; hf[i] = hf[c]; i = c; } heap[i] = id; hf[i] = f; }
    return top;
  };
  const h = (i, k) => { const dx = Math.abs(i - ti), dz = Math.abs(k - tk); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  g[start] = 0; push(start, h(si, sk));
  let found = false;
  while (heap.length) {
    const cur = pop(); if (closed[cur]) continue; closed[cur] = 1;
    if (cur === goal) { found = true; break; }
    const ci = cur % nx, ck = (cur / nx) | 0;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      if (!di && !dk) continue;
      const a = ci + di, c = ck + dk; if (a < 0 || c < 0 || a >= nx || c >= nz) continue;
      const id = c * nx + a; if (blocked[id] || closed[id]) continue;
      if (di && dk && (blocked[ck * nx + a] || blocked[c * nx + ci])) continue;
      const ng = g[cur] + (di && dk ? 1.414 : 1);
      if (ng < g[id]) { g[id] = ng; from[id] = cur; push(id, ng + h(a, c)); }
    }
  }
  if (!found) return null;
  const pts = [];
  for (let id = goal; id !== -1; id = from[id]) pts.push([navX(id % nx), navZ((id / nx) | 0)]);
  pts.reverse();
  return pts;
}
