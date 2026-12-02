/* ------------------------------------------------------------------ collision: sphere against boxes and voxels */
const _n = new V3();
function setObb(c, cx, cz, y0, y1, hx, hz, ux, uz) {
  c.obb = true; c.cx = cx; c.cz = cz; c.hx = hx; c.hz = hz; c.ca = ux; c.sa = uz;
  const ax = Math.abs(ux) * hx + Math.abs(uz) * hz, az = Math.abs(uz) * hx + Math.abs(ux) * hz;
  c.min[0] = cx - ax; c.max[0] = cx + ax; c.min[1] = y0; c.max[1] = y1; c.min[2] = cz - az; c.max[2] = cz + az;
  return c;
}
function inObbXZ(x, z, c, pad = 0) {
  if (x < c.min[0] - pad || x > c.max[0] + pad || z < c.min[2] - pad || z > c.max[2] + pad) return false;
  if (!c.obb) return true;
  const dx = x - c.cx, dz = z - c.cz, lx = dx * c.ca + dz * c.sa, lz = -dx * c.sa + dz * c.ca;
  return Math.abs(lx) <= c.hx + pad && Math.abs(lz) <= c.hz + pad;
}
function sphereBox(p, r, x0, y0, z0, x1, y1, z1, onHit) {
  if (p.x + r <= x0 || p.x - r >= x1 || p.y + r <= y0 || p.y - r >= y1 || p.z + r <= z0 || p.z - r >= z1) return;
  const qx = clamp(p.x, x0, x1), qy = clamp(p.y, y0, y1), qz = clamp(p.z, z0, z1);
  let dx = p.x - qx, dy = p.y - qy, dz = p.z - qz;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r) return;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2); _n.set(dx / d, dy / d, dz / d); p.addScaledVector(_n, r - d);
  } else {                                     // centre inside the box: leave by the nearest face
    let best = p.x - x0, k = 0;
    const p1 = x1 - p.x, p2 = p.y - y0, p3 = y1 - p.y, p4 = p.z - z0, p5 = z1 - p.z;
    if (p1 < best) { best = p1; k = 1; } if (p2 < best) { best = p2; k = 2; }
    if (p3 < best) { best = p3; k = 3; } if (p4 < best) { best = p4; k = 4; } if (p5 < best) { best = p5; k = 5; }
    _n.set(k === 0 ? -1 : k === 1 ? 1 : 0, k === 2 ? -1 : k === 3 ? 1 : 0, k === 4 ? -1 : k === 5 ? 1 : 0);
    p.addScaledVector(_n, best + r);
  }
  onHit(_n);
}
function sphereObb(p, r, c, onHit) {
  if (p.x + r <= c.min[0] || p.x - r >= c.max[0] || p.y + r <= c.min[1] || p.y - r >= c.max[1] || p.z + r <= c.min[2] || p.z - r >= c.max[2]) return;
  const dx = p.x - c.cx, dz = p.z - c.cz, ca = c.ca, sa = c.sa;
  const lx = dx * ca + dz * sa, lz = -dx * sa + dz * ca;
  const qx = clamp(lx, -c.hx, c.hx), qy = clamp(p.y, c.min[1], c.max[1]), qz = clamp(lz, -c.hz, c.hz);
  const ex = lx - qx, ey = p.y - qy, ez = lz - qz, d2 = ex * ex + ey * ey + ez * ez;
  if (d2 >= r * r) return;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2);
    _n.set((ex * ca - ez * sa) / d, ey / d, (ex * sa + ez * ca) / d);
    p.addScaledVector(_n, r - d);
  } else {
    let best = lx + c.hx, k = 0;
    const p1 = c.hx - lx, p2 = p.y - c.min[1], p3 = c.max[1] - p.y, p4 = lz + c.hz, p5 = c.hz - lz;
    if (p1 < best) { best = p1; k = 1; } if (p2 < best) { best = p2; k = 2; }
    if (p3 < best) { best = p3; k = 3; } if (p4 < best) { best = p4; k = 4; } if (p5 < best) { best = p5; k = 5; }
    if (k === 0) _n.set(-ca, 0, -sa); else if (k === 1) _n.set(ca, 0, sa);
    else if (k === 2) _n.set(0, -1, 0); else if (k === 3) _n.set(0, 1, 0);
    else if (k === 4) _n.set(sa, 0, -ca); else _n.set(-sa, 0, ca);
    p.addScaledVector(_n, best + r);
  }
  onHit(_n);
}
function collideSphere(p, r, onHit) {
  const cs = world.colliders;
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    if (c.obb) sphereObb(p, r, c, onHit);
    else { const a = c.min, b = c.max; sphereBox(p, r, a[0], a[1], a[2], b[0], b[1], b[2], onHit); }
  }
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
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i], a = c.min, b = c.max;
    if (x > a[0] && x < b[0] && y > a[1] && y < b[1] && z > a[2] && z < b[2]) {
      if (!c.obb || inObbXZ(x, z, c)) return true;
    }
  }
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
