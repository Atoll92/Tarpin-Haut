/* ------------------------------------------------------------------ what stands on the roofs: chimney stacks and housings (4 December 2026)
   The owner: « rendre la ville plus réaliste encore ». The roofs of Marseille global were smooth: the builder's median takes off what the
   surface model has above a roof (07-city.js, « chimneys and aerials come out as needles »). Here they come back, as objects:
   - a chimney stack (a rendered shaft with two terracotta pots) where the district's own photograph shows one: a pale spot on the tiles with
     its shadow beside it (« sure »), or a dark spot alone on the tiles (« probable »: a stack's shadow and sooty top, or a roof window);
   - a housing (a lift or stair head: a cream box, a darker door, a cap) on flat roofs where the surface model has a compact volume of
     3 to 40 cells standing 1.6 to 4.5 m over the roof.
   Found once, off line, by tools/pipeline/toits/mktoits.py (the reasons are at its top: at the pack's 1.5 m cells the surface model alone
   gives corners of set-back storeys, not chimneys), kept beside each pack in levels/<district>/toits.bin (8 bytes an item) and fetched with
   it (toitFetch, from loadCityData). toitGen, called from buildCityGen, only places them: no scan at build time, nothing per frame.
   One InstancedMesh per kind and per 420 m tile, one shared material, no texture, no shadow cast, in city.tiers (hidden beyond TOIT.range).
   No collisions: the roof under them collides, the objects do not (a craft passes through a stack).
   Nothing on LITE or in quality « low » (not fetched, not built; raising the quality later builds nothing until the district is built again),
   nothing outside Marseille global, nothing on the buildings a model replaces or 40-colin.js dresses. ?toits=0 turns it off. */
const TOIT = {
  levels: /^global/, on: !/[?&]toits=0/.test(location.search), probable: true, cap: 12000,
  range: { ultra: 150, high: 220, medium: 150, low: -100 },             // metres from a tile's edge; « ultra » counts every distance for half (updateTiers): 300 m; « low » hides what an earlier quality built (under updateTiers' 30 m of slack)
  tint: [0xe6d6b8, 0xdcc49a, 0xe2c2aa, 0xd6cdbd, 0xead9c0, 0xcfb89a], gain: 1,      // the render of the stacks, by building; to be tuned with the roof photo's tint (57-teinte.js)
  pot: [0.74, 0.43, 0.31], box: 0xd9d0bf, plate: 0.78, door: [0.3, 0.29, 0.28],
  hmax: 1.9, lmax: 1.8, inset: 0.45,                                    // a stack is at most this tall and long (metres), and its middle at least this far inside its building's outline (none hangs off a wall)
  depth: 2.8,                                                            // metres of shaft under a stack's top: its foot is inside the building, whatever the slope
  skip: { global: [28477, 24746, 0, 7766, 4816, 4815, 21337, 347, 21817, 1693, 1782, 28673, 24714, 24689], 'global-s3': [1558], 'global-n1': [32, 115, 140, 136], 'global-c2': [1716, 1717], 'global-s6': [478, 55, 56], 'global-cal1': [916] },      // dressed by hand in 40-colin.js
  live: 0,                                                               // instanced meshes alive (the tests check that a dropped district gives its own back)
  geo: null, mat: null,
};
function toitWanted(which) { return TOIT.on && !LITE && TOIT.levels.test(which) && fx.quality !== 'low'; }
async function toitFetch(which) {
  if (!toitWanted(which)) return null;
  try { const r = await fetch(`levels/${which}/toits.bin`); if (!r.ok) return null; const b = await r.arrayBuffer(); return b.byteLength >= 12 && new DataView(b).getUint32(0, true) === 0x54494f54 ? b : null; } catch { return null; }
}
/* the two shapes, in metres, flat-shaded, coloured by vertex (the instance's colour multiplies it): 26 and 12 triangles */
function toitShapes() {
  if (TOIT.geo) return TOIT.geo;
  const make = (fill) => { const P = [], N = [], C = [];
    const quad = (a, b, c, d, col) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (const p of [a, b, c, a, c, d]) { P.push(p[0], p[1], p[2]); N.push(nx, ny, nz); const k = Array.isArray(col) ? col : [col, col, col], sh = p[3] === undefined ? 1 : p[3]; C.push(k[0] * sh, k[1] * sh, k[2] * sh); } };
    // a frustum's four sides, counter-clockwise seen from outside: bottom rectangle (x0..x1, z0..z1) at y0, top rectangle at y1
    const sides = (b, y0, t, y1, col, sh0 = 1) => { const B = [[b[0], y0, b[3], sh0], [b[1], y0, b[3], sh0], [b[1], y0, b[2], sh0], [b[0], y0, b[2], sh0]], T = [[t[0], y1, t[3]], [t[1], y1, t[3]], [t[1], y1, t[2]], [t[0], y1, t[2]]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(B[i], B[j], T[j], T[i], col); } };
    fill(quad, sides);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.userData.shared = true; return g; };
  const stack = make((quad, sides) => {                                    // 1 m long (scaled to the stack's length), 0.55 m wide, its top at y = 0
    const hx = 0.5, hz = 0.275, D = TOIT.depth; sides([-hx, hx, -hz, hz], -D, [-hx, hx, -hz, hz], 0, 1, 0.82);
    quad([-hx, 0, hz], [hx, 0, hz], [hx, 0, -hz], [-hx, 0, -hz], 0.9);
    for (const cx of [-0.25, 0.25]) sides([cx - 0.17, cx + 0.17, -0.19, 0.19], 0, [cx - 0.12, cx + 0.12, -0.13, 0.13], 0.34, TOIT.pot);      // two hollow pots (the material draws both sides)
  });
  const box = make((quad, sides) => {                                      // a unit box on its base: scaled to the housing's length, height and width
    sides([-0.5, 0.5, -0.5, 0.5], 0, [-0.5, 0.5, -0.5, 0.5], 1, 1, 0.86);
    quad([-0.54, 1, 0.54], [0.54, 1, 0.54], [0.54, 1, -0.54], [-0.54, 1, -0.54], TOIT.plate);
    quad([-0.42, 0.04, 0.505], [-0.2, 0.04, 0.505], [-0.2, 0.8, 0.505], [-0.42, 0.8, 0.505], TOIT.door);
  });
  return (TOIT.geo = { stack, box });
}
function toitMaterial() {
  if (!TOIT.mat) { TOIT.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, side: THREE.DoubleSide }); TOIT.mat.userData.shared = true; }
  return TOIT.mat;
}
/* Places a district's items on its drawn roofs. A generator, run a slice a frame for a neighbour (buildCityGen): it keeps nothing outside
   its own locals, the group it is given and the record. */
function* toitGen(D, Hd, G, Bs, ids, roof, ghost, S, n, cg, hg) {
  const buf = D && D.toits; if (!buf || !toitWanted(Hd.id) || !city.tiers) return;
  let t0 = performance.now(), ms = 0, slices = 1, worst = 0; const cut = () => { const d = performance.now() - t0; ms += d; if (d > worst) worst = d; }, back = () => { t0 = performance.now(); slices++; };
  const dv = new DataView(buf), count = Math.min(dv.getUint32(8, true), (buf.byteLength - 12) >> 3), rec = { cells: count, stacks: 0, sure: 0, boxes: 0, skipped: 0, moved: 0, ms: 0, slices: 0, worst: 0 };
  const skip = new Set(TOIT.skip[Hd.id] || []), BT = Math.max(3, Math.round(2 * Hd.half / 420)), bw = 2 * hg / BT;
  // more than the cap: the tallest stay (a histogram of the height byte gives the bar)
  let bar = 0; if (count > TOIT.cap) { const hst = new Uint32Array(128); for (let i = 0; i < count; i++) hst[dv.getUint8(12 + i * 8 + 7) & 127]++; let left = TOIT.cap; bar = 127; while (bar > 0 && left - hst[bar] >= 0) left -= hst[bar--]; bar++; }
  // pass 1: which items stand, on which tile, at what height
  const keep = new Uint8Array(count), tile = new Uint16Array(count), ys = new Float32Array(count), xs = new Float32Array(count), zs = new Float32Array(count), inset = TOIT.inset / S, nS = new Uint32Array(BT * BT), nB = new Uint32Array(BT * BT);
  const at = (x, z, id) => {                                               // the drawn roof under a point: its vertices are the cell centres of this building
    const fc = clamp((x + hg) / cg - 0.5, 0, n - 1.001), fr = clamp((z + hg) / cg - 0.5, 0, n - 1.001), c = fc | 0, r = fr | 0, a = fc - c, b = fr - r, i = r * n + c, own = roof[clamp(Math.round(fr), 0, n - 1) * n + clamp(Math.round(fc), 0, n - 1)];
    const v = (j) => (ids[j] === id ? roof[j] : own);
    return (v(i) * (1 - a) + v(i + 1) * a) * (1 - b) + (v(i + n) * (1 - a) + v(i + n + 1) * a) * b; };
  for (let i = 0; i < count; i++) {
    if ((i & 1023) === 1023) { cut(); yield; back(); }
    const o = 12 + i * 8; let x = dv.getInt16(o, true) / 10 / S, z = dv.getInt16(o + 2, true) / 10 / S; const yb = dv.getUint8(o + 4), hb = dv.getUint8(o + 7), isBox = hb > 127;
    const c = Math.floor((x + hg) / cg), r = Math.floor((z + hg) / cg), id = c >= 0 && r >= 0 && c < n && r < n ? ids[r * n + c] : 0, b = id ? Bs[id - 1] : null;
    if (!b || ghost.has(id - 1) || skip.has(id - 1) || (hb & 127) < bar || (!isBox && yb > 127 && !TOIT.probable) || (isBox && b.ridge) || roof[r * n + c] < -1e8) { rec.skipped++; continue; }
    if (!isBox) {                                                            // a stack too near its building's outline is moved in, square to the nearest edge (kept where it was when that would take it out of the building)
      let bd = inset * inset, qx = 0, qz = 0;
      for (const ring of b.rings) for (let j = 0, a = ring[ring.length - 1]; j < ring.length; a = ring[j++]) { const e2 = ring[j], ex = e2[0] - a[0], ez = e2[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1), px = a[0] + ex * t, pz = a[1] + ez * t, d = (x - px) * (x - px) + (z - pz) * (z - pz); if (d < bd) { bd = d; qx = px; qz = pz; } }
      if (bd < inset * inset && bd > 1e-10) { const k = inset / Math.sqrt(bd), nx = qx + (x - qx) * k, nz = qz + (z - qz) * k, c2 = Math.floor((nx + hg) / cg), r2 = Math.floor((nz + hg) / cg); if (c2 >= 0 && r2 >= 0 && c2 < n && r2 < n && ids[r2 * n + c2] === id) { x = nx; z = nz; rec.moved++; } }
    }
    const k = clamp(Math.floor((z + hg) / bw), 0, BT - 1) * BT + clamp(Math.floor((x + hg) / bw), 0, BT - 1);
    keep[i] = isBox ? 2 : 1; tile[i] = k; xs[i] = x; zs[i] = z; ys[i] = at(x, z, id); if (isBox) { nB[k]++; rec.boxes++; } else { nS[k]++; rec.stacks++; if (yb < 128) rec.sure++; }
  }
  // the items in the order of their tiles (a counting sort), so that pass 2 reads each once
  const first = new Uint32Array(BT * BT + 1); for (let k = 0; k < BT * BT; k++) first[k + 1] = first[k] + nS[k] + nB[k];
  const fill = first.slice(0, BT * BT), order = new Uint32Array(first[BT * BT]); for (let i = 0; i < count; i++) if (keep[i]) order[fill[tile[i]]++] = i;
  cut(); yield; back();
  // pass 2: a tile a slice
  const out = new THREE.Group(); out.name = 'toits'; out.matrixAutoUpdate = false; const meshes = [];
  out.geometry = new THREE.BufferGeometry(); out.geometry.addEventListener('dispose', () => { for (const m of meshes) { m.dispose(); TOIT.live--; } meshes.length = 0; });      // cityGroupFree disposes a group's own geometries: the instance buffers go with this one
  if (rec.stacks + rec.boxes) {
    const geo = toitShapes(), mat = toitMaterial(), M = new THREE.Matrix4(), col = new THREE.Color(), tints = TOIT.tint.map((h) => new THREE.Color(h)), boxCol = new THREE.Color(TOIT.box), e = M.elements;
    const put = (m, j, x, y, z, yaw, sx, sy, sz) => { const ca = Math.cos(yaw), sa = Math.sin(yaw);      // local x along the item's long side (cos, 0, sin), y up, z across
      e[0] = ca * sx; e[1] = 0; e[2] = sa * sx; e[3] = 0; e[4] = 0; e[5] = sy; e[6] = 0; e[7] = 0; e[8] = -sa * sz; e[9] = 0; e[10] = ca * sz; e[11] = 0; e[12] = x; e[13] = y; e[14] = z; e[15] = 1; m.setMatrixAt(j, M); };
    for (let k = 0; k < BT * BT; k++) {
      if (!nS[k] && !nB[k]) continue;
      const ms_ = nS[k] ? new THREE.InstancedMesh(geo.stack, mat, nS[k]) : null, mb = nB[k] ? new THREE.InstancedMesh(geo.box, mat, nB[k]) : null; let js = 0, jb = 0;
      for (let q = first[k]; q < first[k + 1]; q++) { const i = order[q];
        const o = 12 + i * 8, x = xs[i], z = zs[i], yaw = (dv.getUint8(o + 4) & 127) * Math.PI / 128, len = dv.getUint8(o + 5) / 10, wid = dv.getUint8(o + 6) / 10, h = (dv.getUint8(o + 7) & 127) / 20;
        const bi = ids[Math.floor((z + hg) / cg) * n + Math.floor((x + hg) / cg)] - 1, hsh = ((bi * 2654435761) >>> 0) / 4294967296, tone = (0.9 + 0.16 * (((i * 40503) & 255) / 255)) * TOIT.gain;
        if (keep[i] === 1) { put(ms_, js, x, ys[i] + Math.min(h, TOIT.hmax) / S, z, yaw, Math.min(len, TOIT.lmax) / S, 1 / S, wid / 0.55 / S); ms_.setColorAt(js++, col.copy(tints[(hsh * tints.length) | 0]).multiplyScalar(tone)); }
        else { put(mb, jb, x, ys[i] - 0.3 / S, z, yaw, len / S, (h + 0.3) / S, wid / S); mb.setColorAt(jb++, col.copy(boxCol).multiplyScalar(tone)); }
      }
      for (const m of [ms_, mb]) { if (!m) continue; m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); out.add(m); meshes.push(m); TOIT.live++;
        city.tiers.push({ o: m, x: -hg + (k % BT + 0.5) * bw, z: -hg + (((k / BT) | 0) + 0.5) * bw, r: bw * 0.71, min: 0, get max() { return TOIT.range[fx.quality] ?? 220; } }); }
      cut(); yield; back();
    }
  }
  G.add(out); cut(); rec.ms = +ms.toFixed(2); rec.slices = slices; rec.worst = +worst.toFixed(2);
  (city.toits ||= {})[Hd.id] = rec; G.userData.toits = rec;
}
queueMicrotask(() => { if (window.__game) Object.assign(window.__game, { TOIT, toitGen, toitFetch }); });
