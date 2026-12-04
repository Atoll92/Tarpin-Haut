/* ------------------------------------------------------------------ districts: one continuous map made of several packs
   A large level is cut into districts, each a pack in its own square frame; their rectangles of real data touch without overlapping.
   One district is the active city (ground, collisions, streets, traffic: everything the game asks `city` for). When the craft comes near
   a border, the neighbour is fetched, then built in one go and kept as a picture only (its group in the scene, moved by its offset);
   crossing the border swaps the two roles at once: nothing is built at that moment, nothing moves. The world's axes are those of the
   first district; the others are placed with `city.off`, as the scanned office places Marseille under its window. */
// off: where the district's own origin stands in the axes of the first one (game units); box: its rectangle there, known before its pack is fetched.
// South district: frame centre 1000 m east and 2526 m south of the first one, half 876 m.
const DISTRICTS = { global: [{ id: 'global', off: [0, 0], box: [-300, -412.5, 300, 412.5], boxes: [[300, -262.5, 412.5, -112.5], [-412.5, -412.5, -300, 200]], name: 'Centre' },      // the first one's rectangles too: the level can open on another district, before this pack is fetched
  { id: 'global-sud', off: [250, 631.5], box: [62.5, 412.5, 437.5, 850], name: 'Prado · Vélodrome' },
  { id: 'global-c1', off: [-531.25, 125], box: [-650, -37.5, -412.5, 287.5], name: 'Catalans · Pharo' }, { id: 'global-c2', off: [-531.25, 450], box: [-650, 287.5, -412.5, 612.5], name: 'Corniche · Vallon des Auffes' },
  { id: 'global-s1', off: [-175, 631.25], box: [-412.5, 412.5, 62.5, 850], name: 'Endoume · Roucas-Blanc · Prophète' }, { id: 'global-s2', off: [-200, 962.5], box: [-412.5, 850, 12.5, 1075], name: 'Plages du Prado · David' }, { id: 'global-s3', off: [225, 962.5], box: [12.5, 850, 437.5, 1075], name: 'Prado 2 · Borély · Cité radieuse' },
  { id: 'global-n1', off: [-175, -575], box: [-412.5, -737.5, 62.5, -412.5], name: 'Arenc · Joliette · tour CMA CGM' }, { id: 'global-c3', off: [-356.25, 306.25], box: [-412.5, 200, -300, 412.5], name: 'Saint-Lambert · Saint-Victor' },
  { id: 'global-s4', off: [-175, 1200], box: [-412.5, 1075, 62.5, 1325], name: 'Bonneveine · Vieille-Chapelle' }, { id: 'global-s5', off: [-175, 1487.5], box: [-412.5, 1325, 62.5, 1650], name: 'Pointe Rouge' },
  { id: 'global-s6', off: [250, 1150], box: [62.5, 1075, 437.5, 1225], name: 'Borély · Sainte-Anne' },
  { id: 'global-cal0', off: [-437.5, 1837.5], box: [-675, 1650, -200, 2025], name: 'Montredon · Mont Rose' },
  { id: 'global-cal1', off: [-625, 2287.5], box: [-1025, 2025, -225, 2550], name: 'Les Goudes · Callelongue · Maïre' },
  { id: 'global-cal2', off: [50, 2287.5], box: [-225, 2025, 325, 2550], name: 'Marseilleveyre' },
  { id: 'global-ile1', off: [-225, 2737.5], box: [-425, 2550, -25, 2925], name: 'Jarre' }] };      // 3 December 2026: x −4100..−900, z 8100..10200 m; frame centre (−2500, 9150) m, half 1602 (52-nature.js draws its garrigue, pines, trails and cliffs)      // 3 December 2026: south of the Pointe Rouge to z = 8100 m, where Les Goudes (global-cal1) will begin
const dist = { list: null, cur: 0, t: 0, near: 600, far: 1700, pending: false, going: -1 };             // far: beyond it a neighbour that is not the first district is let go (built again on the way back)                        // near: metres from a border at which the neighbour is fetched and built
const CITY_KEYS = ['data', 'built', 'key', 'group', 'col', 'sky', 'photoMesh', 'photoQuads', 'stats', 'cars', 'carGrid', 'furniture', 'kiosque', 'mirror', 'far', 'sea', 'tiers'];
function cityState() { const s = { toSun: city.toSun.clone(), off: city.off.clone(), night: amb.night.slice(), gulls: amb.gulls, skyMat: amb.sky, street: streetView.ix }; for (const k of CITY_KEYS) s[k] = city[k]; return s; }
function citySet(s) { for (const k of CITY_KEYS) city[k] = s[k]; city.toSun.copy(s.toSun); city.off.copy(s.off); amb.night.length = 0; amb.night.push(...s.night); amb.gulls = s.gulls; amb.sky = s.skyMat; streetView.ix = s.street; streetView.cur = -1; }
function districtGhost(s, on) { for (const o of [s.sky, s.far && s.far.mesh, s.sea]) if (o) o.visible = !on; }          // a neighbour shows neither its own sky, nor its sea, nor its far relief
function districtRects(d, i) {
  const D = i === dist.cur ? city.data : d.state ? d.state.data : d.data, o = d.off; if (!D) return d.box ? [d.box, ...(d.boxes || [])] : [];
  const H = D.head, g = H.half / H.S;
  const raw = [H.box || [-g, -g, g, g], ...(H.boxes || (H.box2 ? [H.box2] : []))].filter(Boolean);
  return raw.map((b) => {
    const z0 = (H.id === 'global' && b[0] <= -400 && b[2] <= -299 && b[1] > -100) ? -g : b[1];          // open the harbour & esplanade between the J4 liner and La Major (real terrain/ortho already fills this strip)
    return [b[0] + o[0], z0 + o[1], b[2] + o[0], b[3] + o[1]];
  });
}
/* the play area: the rectangles of every district that is built; walls close whatever lies between them inside their bounding box */
function districtWalls() {
  const L = dist.list, R = []; L.forEach((d, i) => { if (i === dist.cur || d.state) R.push(...districtRects(d, i)); });
  const m = 1.5, top = world.bounds.max.y, uniq = (a) => [...new Set(a)].sort((p, q) => p - q), xs = uniq(R.flatMap((r) => [r[0], r[2]])), zs = uniq(R.flatMap((r) => [r[1], r[3]]));
  const X0 = xs[0], X1 = xs[xs.length - 1], Z0 = zs[0], Z1 = zs[zs.length - 1], free = (x, z) => R.some((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
  world.colliders.length = 0; world.bounds.min.x = X0 + m; world.bounds.max.x = X1 - m; world.bounds.min.z = Z0 + m; world.bounds.max.z = Z1 - m;
  addCollider(X0 - 4, -50, Z0 - 4, X1 + 4, top + 50, Z0 + m, true); addCollider(X0 - 4, -50, Z1 - m, X1 + 4, top + 50, Z1 + 4, true);
  addCollider(X0 - 4, -50, Z0, X0 + m, top + 50, Z1, true); addCollider(X1 - m, -50, Z0, X1 + 4, top + 50, Z1, true); addCollider(X0 - 4, top, Z0 - 4, X1 + 4, top + 4, Z1 + 4, true);
  for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k + 1 < zs.length; k++) if (!free((xs[i] + xs[i + 1]) / 2, (zs[k] + zs[k + 1]) / 2)) addCollider(xs[i] - m, -50, zs[k] - m, xs[i + 1] + m, top + 50, zs[k + 1] + m, true);
  for (const c of world.colliders) c.edge = true;                        // the edge of what is built: the AI rivals fly on past it (41-ia.js)
}
/* the far relief of the active district is left out over its own square and over the square of every neighbour on show */
function districtFar() {
  const F = city.far; if (!F) return; const { mesh, m, cc, hg } = F, geo = mesh.geometry, pos = geo.attributes.position.array, o = city.off, B = F.box || [0, 0, m, m];
  if (!F.ix) {                                     // once: normals over every cell (cells left out when the relief was built have none: unlit, they would poison the bloom), then one index buffer kept and rewritten
    const all = new Uint32Array((m - 1) * (m - 1) * 6); let k = 0;
    for (let r = 0; r < m - 1; r++) for (let c = 0; c < m - 1; c++) { const a = r * m + c; all[k++] = a; all[k++] = a + m; all[k++] = a + 1; all[k++] = a + 1; all[k++] = a + m; all[k++] = a + m + 1; }
    const old = geo.index; geo.setIndex(new THREE.BufferAttribute(all, 1)); geo.computeVertexNormals(); geo.setIndex(old); F.ix = new THREE.BufferAttribute(new Uint32Array(all.length), 1); F.ix.setUsage(THREE.DynamicDrawUsage);
  }
  const idx = F.ix.array; let n = 0;
  // what a district draws itself: its whole square for a level's first district (its margins carry the context photo), its rectangles of real data for the others
  const drawn = (H, ox, oz) => { const g = H.half / H.S; return (H.district ? [H.box, ...(H.boxes || [])].filter(Boolean) : [[-g, -g, g, g]]).map((b) => [b[0] + ox, b[1] + oz, b[2] + ox, b[3] + oz]); };
  const holes = dist.list ? dist.list.flatMap((d, i) => i !== dist.cur && d.state ? drawn(d.state.data.head, d.off[0] - o.x, d.off[1] - o.z) : []) : [], own = city.data.head.district ? drawn(city.data.head, 0, 0) : null;
  const rects = own ? own.concat(holes) : holes, act = [];                // row by row: the rectangles a row crosses, then the cells (a closure a cell cost 13-16 ms a call)
  for (let r = Math.max(0, B[1]); r < Math.min(m - 1, B[3] - 1); r++) {
    const z0 = pos[r * m * 3 + 2], zm = z0 + cc / 2; act.length = 0; for (const h of rects) if (zm > h[1] && zm < h[3]) act.push(h);
    for (let c = Math.max(0, B[0]); c < Math.min(m - 1, B[2] - 1); c++) {
      const a = r * m + c, x0 = pos[a * 3], xm = x0 + cc / 2;
      if (!own && Math.max(Math.abs(x0), Math.abs(x0 + cc), Math.abs(z0), Math.abs(z0 + cc)) <= hg) continue;
      let cut = false; for (let q = 0; q < act.length; q++) { const h = act[q]; if (xm > h[0] && xm < h[2]) { cut = true; break; } } if (cut) continue;      // nor where it has no photograph (farSea)
      idx[n++] = a; idx[n++] = a + m; idx[n++] = a + 1; idx[n++] = a + 1; idx[n++] = a + m; idx[n++] = a + m + 1;
    }
  }
  F.ix.clearUpdateRanges(); F.ix.addUpdateRange(0, n); F.ix.needsUpdate = true; if (geo.index !== F.ix) geo.setIndex(F.ix); geo.setDrawRange(0, n);
  ilesOwnUpdate();                                 // an island a built district draws itself is hidden from the far scenery (42-iles.js)
}
function districtAmb(P) { if (dist.list) for (const d of dist.list) if (d.state) for (const n of d.state.night) n.mat[n.key] = lerp(n.day, n.night, P.night); }
function districtsEnter(which, first = 0) {
  dist.list = DISTRICTS[which] ? DISTRICTS[which].map((d) => ({ ...d, data: null, state: null, loading: false, failed: false, told: false })) : null; dist.cur = 0; dist.t = 0; dist.pending = false;
  if (dist.list && dist.list.length < 2) dist.list = null;                  // a level of one district is a plain level
  if (dist.list) { dist.cur = first > 0 && dist.list[first] ? first : 0; dist.pending = dist.cur !== 0; dist.list[dist.cur].data = city.data; districtWalls(); if (dist.cur) districtFar(); }
}
/* Which district a level should open on: the one that holds the start that will be asked for (the saved start of free roam, or the
   circuit that came by a link), when it is not the first one and its rectangle is known before any pack is fetched. 0: the first, as ever. */
function districtFirst(id) {
  const L = DISTRICTS[id]; if (!L || L.length < 2) return 0; let p = null;
  try { if (store.get('drone-bureau-circuit-ouvrir') === id) { const r = JSON.parse(store.get('drone-bureau-circuit-recu-' + id) || 'null'), c = r && circDec(r.c); if (c) { const g = c.gates[0]; p = { x: g[0] + Math.sin(g[3]) * CIRC.BACK, z: g[2] + Math.cos(g[3]) * CIRC.BACK }; } }
    else if (freeRoam()) p = JSON.parse(store.get('drone-bureau-depart-' + id) || 'null'); } catch { p = null; }
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return 0;
  return Math.max(0, L.findIndex((d, i) => i > 0 && d.box && p.x > d.box[0] + 3 && p.x < d.box[2] - 3 && p.z > d.box[1] + 3 && p.z < d.box[3] - 3));
}
/* A level opened on another district than its first does not know its own start nor its course: both are in the first district's pack,
   and are taken from it the day that one is built. */
function districtAdopt(d) {
  if (!dist.pending || !d.state) return; dist.pending = false;
  if (typeof officialCourse !== 'undefined' && officialCourse.cur !== GRAND_TOUR.id) return;
  const H = d.state.data.head, C = d.state.col, o = d.off;
  const builtC = cityCoursesFor(world.cityId, H, C, o[0], o[1], true), courses = builtC.courses, list = isCar() ? courses.ground : courses.air, sp0 = isCar() ? builtC.spawns.ground : builtC.spawns.air;
  world.courseSpawns = builtC.spawns;
  if (circIsOn()) circ.keep = courses; else { world.courses = courses; setGates(list); }
  depart.home.copy(sp0.pos); depart.homeYaw = sp0.yaw; world.bed.copy(depart.home);
}
function districtsLeave() {
  const L = dist.list; if (!L) return;
  if (dist.cur !== 0 && L[0].state) districtSwap(0, true);                 // the level is left from its first district, the one a later visit starts in
  districtJobCancel();
  for (const d of L) districtDrop(d);
  dist.list = null;
}
function districtDrop(d) {
  if (!d.state) return; const st = d.state, g = st.group, D = st.data, comp = st.compiling;
  natureDrop(g); scene.remove(g);
  d.state = null; d.told = false;
  if (D && D !== city.data) { cityPackFree(D); d.data = null; }           // its pictures left main memory with the upload: the pack is fetched again on the way back
  // If compileAsync is still in flight on g, disposing its materials now removes their renderer.properties entry and throws
  // « Cannot read properties of undefined (reading 'isReady') » when compileAsync polls them: defer until compileAsync settles.
  // a compileAsync that never settles (a material of its list freed by another path) must not keep the district forever: 12 s at most
  let freed = false;
  const free = () => { if (freed) return; freed = true; try { cityGroupFree(g, [...Object.values(city.mat || {}), st.skyMat]); } catch (e) { console.warn('districtDrop', e); } };
  if (comp) Promise.race([comp, new Promise(r => setTimeout(r, 12000))]).then(free, free); else free();
}
/* the neighbour is built as if it were the city, then set aside: the city of the moment is put back as it was. It is built a slice a frame
   (buildCityGen, DIST_BUDGET ms), the city of the moment put aside around each slice: building a neighbour in one go froze the game
   0.3 to 2.2 s, six times a flight. districtBuild does it at once (a jump, districtGoto). */
const DIST_BUDGET = 6;
function districtJobStart(i) {
  const d = dist.list[i], keep = cityState();
  city.group = new THREE.Group(); city.built = false; for (const k of ['col', 'kiosque', 'mirror', 'cars', 'carGrid', 'photoMesh', 'far', 'sea', 'sky']) city[k] = null; city.data = d.data; city.off.set(d.off[0], 0, d.off[1]);
  const J = { i, d, t0: performance.now(), ms: 0, gen: buildCityGen(d.data), st: cityState() }; citySet(keep);
  return (dist.job = J);
}
function districtJobCancel() {
  const J = dist.job; if (!J) return; dist.job = null; if (J.fin) return;      // built already: d.state holds it (districtDrop frees it)
  try { J.gen.return(); } catch { /* already over */ }
  if (J.st.group) natureDrop(J.st.group);
  if (J.st.group) cityGroupFree(J.st.group, [...Object.values(city.mat || {}), J.st.skyMat]);
}
function districtJobStep(budget) {
  const J = dist.job; if (!J) return; const d = J.d;
  if (J.fin) { districtJobEnd(J, budget); return; }
  const keep = cityState(), t = performance.now(); let done = false;
  citySet(J.st);
  try { do { if (J.gen.next().done) { done = true; break; } } while (performance.now() - t < budget); }
  catch (e) { console.error(e); d.failed = true; J.st = cityState(); citySet(keep); districtJobCancel(); return; }
  const sl = performance.now() - t; J.ms += sl; J.mx = Math.max(J.mx || 0, sl); J.n = (J.n || 0) + 1;
  if (!done) { J.st = cityState(); citySet(keep); return; }
  city.group.position.copy(city.off); applyAmbiance(false);
  d.state = cityState(); districtGhost(d.state, true); world.bounds.max.y = Math.max(world.bounds.max.y, cityTop(d.data)); world.bounds.min.y = Math.min(world.bounds.min.y, d.state.col.gmin - 0.5);      // a neighbour with a higher hill raises the ceiling
  citySet(keep); applyAmbiance(false); J.fin = 1; if (budget === Infinity) districtJobEnd(J, budget);      // the ambiance of the city of the moment back in the same frame
}
/* the end of a neighbour's build, a step a frame (each 10 to 40 ms on a large district): the walls and the far relief, then the stage.
   A swap to it meanwhile (districtSwap) or a jump runs them at once. */
function districtJobEnd(J, budget) {
  const d = J.d;
  do {
    if (J.fin === 1) { districtWalls(); districtFar(); J.fin = 2; }
    else { dist.job = null; if (J.i === 0) districtAdopt(d); districtStage(d);
      dist.built = { id: d.id, ms: Math.round(J.ms), wall: Math.round(performance.now() - J.t0), slices: J.n, worst: Math.round(J.mx) }; return; }
  } while (budget === Infinity);
}
function districtBuild(i) {
  if (dist.job) { if (dist.job.i === i) { districtJobStep(Infinity); return; } if (dist.job.fin) districtJobStep(Infinity); else districtJobCancel(); }
  districtJobStart(i); districtJobStep(Infinity);
}
/* A pack's gzip is undone in a worker: DecompressionStream on the page's own thread held one task 130-170 ms when a neighbour's pack came.
   Without workers (or if the worker fails) it is done here, as before. */
let _gzW = null, _gzN = 0; const _gzWait = new Map();
function cityGunzipHere(gz) { return new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
function cityGunzip(gz) {
  if (_gzW === false || typeof Worker === 'undefined') return cityGunzipHere(gz);
  if (!_gzW) {
    try {
      const src = "onmessage = async (e) => { const [id, b] = e.data; try { const r = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); postMessage([id, r], [r]); } catch (err) { postMessage([id, null, String(err)]); } };";
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); _gzW = new Worker(url); URL.revokeObjectURL(url);
      _gzW.onmessage = (e) => { const [id, r, err] = e.data, w = _gzWait.get(id); if (!w) return; _gzWait.delete(id); if (r) w.ok(r); else w.no(new Error(err)); };
      _gzW.onerror = (e) => { e.preventDefault?.(); _gzW.terminate(); _gzW = false; for (const w of _gzWait.values()) cityGunzipHere(w.gz).then(w.ok, w.no); _gzWait.clear(); };
    } catch { _gzW = false; return cityGunzipHere(gz); }
  }
  const id = ++_gzN, whole = gz.byteOffset === 0 && gz.byteLength === gz.buffer.byteLength, b = whole ? gz.buffer : gz.slice().buffer, keep = whole ? gz.slice() : gz;      // a copy stays here in case the worker fails
  return new Promise((ok, no) => { _gzWait.set(id, { ok, no, gz: keep }); _gzW.postMessage([id, b], [b]); });
}
/* A large picture (2048 px and more) is sent to the card in bands of rows, a few a frame (texBands): sent whole, a 4096 × 4096 picture
   held its frame 130-185 ms in texSubImage2D. The texture's storage is made first (initTexture with source.dataReady false: every mipmap
   level, no pixels), the rows are copied into it from the ImageBitmap (texSubImage2D with UNPACK_ROW_LENGTH / SKIP_ROWS), and the mipmaps
   are made after the last band. Pictures and pixels are the same as a whole upload (read back, levels 0 and 3). Plain GL calls, not three's
   copyTextureToTexture: it asks getParameter five times a call, and each waits for the GPU (up to 220 ms a frame). */
const TEX_BAND = 128, TEX_BUDGET = 5, TEX_FRAME = 2;      // rows a band (2 MB at 4096 px), ms and bands a frame: more bands a frame filled the GPU's transfer buffer, and a band then waited 30-80 ms for it
function texBandable(t) { const b = t && t.image; return !IS_SOFTWARE_GL && typeof ImageBitmap !== 'undefined' && b instanceof ImageBitmap && b.width * b.height >= 2048 * 2048 && !t.flipY && t.userData.own && !t.isDataTexture && !t.isCompressedTexture && (t.format === THREE.RGBAFormat || t.format === THREE.RedFormat) && t.type === THREE.UnsignedByteType && !renderer.properties.get(t.source).__version; }
function texBands(t) {
  const bmp = t.image, W = bmp.width, H = bmp.height, mip = t.generateMipmaps, gl = renderer.getContext(), fmt = t.format === THREE.RedFormat ? gl.RED : gl.RGBA;
  t.image = { width: W, height: H }; t.source.dataReady = false; renderer.initTexture(t);         // storage only: no pixels sent
  const tex = renderer.properties.get(t).__webglTexture; if (!tex) throw new Error('texBands: no texture');
  let y = 0;
  const job = {
    done: false,
    step() { if (job.done) return true; const h = Math.min(TEX_BAND, H - y), last = y + h >= H;
      renderer.state.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, t.unpackAlignment);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, W); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
      try { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, W, h, fmt, gl.UNSIGNED_BYTE, bmp); }
      finally { gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); }
      if (last && mip) gl.generateMipmap(gl.TEXTURE_2D);
      renderer.state.unbindTexture();
      y += h; if (last) job.end(); return job.done; },
    end() { job.done = true; t.source.dataReady = true; try { bmp.close(); } catch { /* gone */ } },
    finish() { while (!job.done) job.step(); },
    abort() { if (!job.done) { job.done = true; try { bmp.close(); } catch { /* gone */ } } },      // the district was let go meanwhile
  };
  return job;
}
/* the same for a picture on its own (a full façade page fetched in flight, updateFacadeLod): done() once the card has it all */
function texSendLater(t, done) {
  let j = null; if (texBandable(t)) { try { j = texBands(t); } catch { j = null; } }
  if (!j) { done(); return; }
  const step = () => { const t0 = performance.now(); let k = 0; while (!j.done && k++ < TEX_FRAME && performance.now() - t0 < TEX_BUDGET) j.step(); if (j.done) done(); else requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
/* A neighbour just built is not put in the scene at once: its shaders are compiled in the background (compileAsync), then its textures are
   sent to the card (initTexture, or in bands for the large ones: TEX_BUDGET ms a frame), and only then is its group added. Each of those took
   0.1 to 0.5 s in the frame that first saw it. A swap to a neighbour not yet shown shows it at once, the rest of its pictures sent then
   (the old way); a jump (districtGoto) waits for it. The pack's road and paint masks live in uniforms the traversal does not see: added by hand. */
function districtStage(d) {
  const st = d.state; if (!st) return; const g = st.group; st.shown = false;
  const tex = new Set(), list = [], jobs = [];
  st.show = () => { if (d.state !== st || st.shown) return; st.shown = true; for (const j of jobs) j.finish(); scene.add(g); };
  if (IS_SOFTWARE_GL) { st.show(); st.ready = Promise.resolve(); return; }
  g.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) for (const k in m) { const v = m[k]; if (v && v.isTexture && v.image) tex.add(v); } });
  const D = st.data; for (const t of [D && D.road, D && D.paint]) if (t && t.image) tex.add(t);
  list.push(...tex);
  let comp;
  try { comp = renderer.compileAsync ? fxCompile(g, scene, true) : null; } catch { comp = null; }
  comp = (comp && comp.then ? comp : Promise.resolve()).catch(() => { /* compiled on first sight then */ });
  st.compiling = comp;
  comp.finally(() => { if (st.compiling === comp) st.compiling = null; });
  st.ready = comp.then(() => new Promise((res) => {
    let cur = null;
    const step = () => {
      if (d.state !== st || st.shown) { if (!st.shown) for (const j of jobs) j.abort(); return res(); }
      const t0 = performance.now(); let k = 0;
      do {
        if (cur) { if (k++ >= TEX_FRAME) break; if (cur.step()) cur = null; continue; }
        const t = list.shift(); if (!t) { st.show(); return res(); }
        if (texBandable(t)) { try { cur = texBands(t); jobs.push(cur); } catch { cur = null; } }
        else { try { renderer.initTexture(t); } catch { /* sent on first sight */ } break; }      // a small picture: one a frame, as before
      } while (performance.now() - t0 < TEX_BUDGET);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }));
}
function districtSwap(j, quiet) {
  if (dist.job && dist.job.fin && dist.job.i === j) districtJobStep(Infinity);      // built, not yet staged: staged now (show() below adds it)
  const L = dist.list, A = L[dist.cur], B = L[j]; if (B.state && B.state.show) B.state.show();
  facadeHiDrop(city.data, city.photoMesh);                                   // the district left gives its full façade pages back (07-city.js): they stayed on the card until districtDrop
  A.state = cityState(); A.data = A.state.data; districtGhost(A.state, true);
  citySet(B.state); districtGhost(B.state, false); B.data = B.state.data; B.state = null; dist.cur = j; applyAmbiance(false); districtFar();
  if (!quiet) toast(B.name);
}
/* straight to a district, wherever the craft is (a start picked on the map): fetched and built if need be, then made the active one */
async function districtGoto(j) {
  const L = dist.list; if (!L || j === dist.cur || !L[j]) return;
  dist.going = j;                                                          // districtUpdate must not let it go while it is staged: the craft is still where the jump starts, maybe 1 700 m away
  try { await districtGotoRun(L, j); } finally { if (dist.going === j) dist.going = -1; }
}
async function districtGotoRun(L, j) {
  const d = L[j];
  if (dist.job && dist.job.fin) districtJobStep(Infinity);                 // a neighbour built, not yet staged
  if (!d.state) {
    while (d.loading) await new Promise((r) => setTimeout(r, 120));
    if (d.data && (d.data.spent || !d.data.dsm)) d.data = null;                              // a pack freed after an earlier build (its grids gone): fetched again
    if (!d.data) { d.loading = true; d.failed = false; try { d.data = await loadCityData(d.id, false); } finally { d.loading = false; } }
    if (dist.list !== L) return;                                           // the level was left meanwhile
    if (!d.state && j !== dist.cur) { d.failed = false; d.told = true; districtBuild(j); }
    else if (dist.job && dist.job.i === j) districtJobStep(Infinity);
    if (!d.state) { if (j === dist.cur) return; throw new Error('quartier ' + d.name + ' indisponible'); }
    if (d.state.ready) { await d.state.ready; if (dist.list !== L || j === dist.cur) return; if (!d.state) throw new Error('quartier ' + d.name + ' relâché pendant le saut (actif : ' + L[dist.cur].id + ', visé : ' + dist.going + ')'); }      // the craft crossed into it meanwhile (districtUpdate swapped to it): the jump is done
    fx.fade = 0;                                                           // a jump: the picture comes back from black
  }
  if (j !== dist.cur) districtSwap(j, true);
}
function raceContainedInCurrentDistrict() {
  const L = dist.list;
  if (!L || game.state !== 'play' || freeRoam() || !world.gates.length) return false;
  const rects = districtRects(L[dist.cur], dist.cur);
  if (!rects.length) return false;
  for (let i = 0; i < world.gates.length; i++) {
    const gp = world.gates[i].pos;
    let ok = false;
    for (let r = 0; r < rects.length; r++) {
      const b = rects[r];
      if (gp.x > b[0] && gp.x < b[2] && gp.z > b[1] && gp.z < b[3]) { ok = true; break; }
    }
    if (!ok) return false;
  }
  return true;
}
function districtUpdate(dt) {
  const L = dist.list; if (!L || !world.city || world.monde || !city.col) return;
  const p = drone.pos, S = city.col.S, inside = (i, pad) => (i === dist.cur || L[i].state) && districtRects(L[i], i).some((r) => p.x > r[0] + pad && p.x < r[2] - pad && p.z > r[1] + pad && p.z < r[3] - pad);
  if (!inside(dist.cur, -0.25)) { const j = L.findIndex((d, i) => i !== dist.cur && inside(i, 0)); if (j >= 0) districtSwap(j); }
  if ((dist.wallT = (dist.wallT || 0) - dt) <= 0 && game.state === 'play' && drone.state === 'fly') {            // pressed against a neighbour currently loading/building: say so (the wall that closes the built area is otherwise invisible)
    const v = drone.vel, sp = Math.hypot(v.x, v.z);
    if (sp > 0.2) {
      const ax = p.x + v.x / sp * 3, az = p.z + v.z / sp * 3;
      const k = L.findIndex((d, i) => i !== dist.cur && !d.state && !d.failed && (d.loading || d.data || (dist.job && dist.job.i === i)) && districtRects(d, i).some((r) => ax > r[0] && ax < r[2] && az > r[1] && az < r[3]));
      if (k >= 0) { dist.wallT = 4; toast('Chargement de « ' + L[k].name + ' »… un instant'); }
    }
  }
  if (dist.job) { districtJobStep(DIST_BUDGET); return; }                // a neighbour being built: its next slice
  if ((dist.t -= dt) > 0) return; dist.t = 0.35;
  // Never freeze mid-race by downloading/building neighbouring districts when the entire course lies inside the active district
  if (raceContainedInCurrentDistrict()) return;
  const nearM = !freeRoam() && game.state === 'play' ? 920 : dist.near;
  let builtOne = false;
  for (let i = 0; i < L.length; i++) {
    const d = L[i];
    if (i === dist.cur || d.failed) continue;
    const rects = districtRects(d, i);
    let gap = 1e9;
    for (let r = 0; r < rects.length; r++) {
      const b = rects[r];
      const gd = Math.hypot(Math.max(b[0] - p.x, 0, p.x - b[2]), Math.max(b[1] - p.z, 0, p.z - b[3])) * S;
      if (gd < gap) gap = gd;
    }
    if (d.state) { if (i !== 0 && i !== dist.going && gap > dist.far) { districtDrop(d); districtWalls(); districtFar(); } continue; }      // not the district a jump is going to: it is far from the craft until the jump puts the craft there
    if (gap > nearM) continue;
    if (d.data && (d.data.spent || !d.data.dsm)) d.data = null;                              // the same guard: a spent pack is never built again
    if (!d.data) { if (!d.loading) { d.loading = true; loadCityData(d.id, false).then((D) => { d.data = D; d.loading = false; }).catch((e) => { console.error(e); d.failed = true; d.loading = false; }); } continue; }
    if (!d.told) { d.told = true; toast('Quartier ' + d.name + '…'); dist.t = 0.08; break; }
    if (!builtOne) { districtJobStart(i); builtOne = true; dist.t = 0.5; break; }
  }
}
