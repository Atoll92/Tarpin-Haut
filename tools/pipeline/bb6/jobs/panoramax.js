// Panoramax job, run in a tab of https://panoramax.ign.fr/api/ after the survey (window.PXS.items: Map id -> {id, lon, lat, az, t, col, fov, model, lic, prod, rk}).
// Keeps the professional panoramas (imajbox), thinned to SPACING metres (the HD ones first), fetches /api/pictures/<id>/hd.jpg, keeps rows 114..1421 of the
// 4096x2048 picture as JPEG, packs them by batches of at most CAP bytes: u32 header length, JSON {items:[{...meta, x, y, off, len}]}, JPEGs.
// Each finished batch goes to the Cache API ('bb6p', /batch-N); batch 0 downloads itself from this tab, the others from a new tab each (one automatic download a tab).
window.PX6 = { state: 'run', done: 0, total: 0, bytes: 0, fail: [], stored: [], batch: 0 };
(async () => {
  const J = window.PX6, SPACING = 10, CAP = 330e6, MAXN = 1300, CX = 893107.82, CY = 6247205.64;
  const l93 = (lon, lat) => { const n = 0.7256077650532670, C = 11754255.426096, xs = 700000, ys = 12655612.049876, e = 0.0818191910428158, la = lat * Math.PI / 180, L = Math.log(Math.tan(Math.PI / 4 + la / 2) * Math.pow((1 - e * Math.sin(la)) / (1 + e * Math.sin(la)), e / 2)), R = C * Math.exp(-n * L), g = n * (lon - 3) * Math.PI / 180; return [xs + R * Math.sin(g) - CX, ys - R * Math.cos(g) - CY]; };
  const all = [...window.PXS.items.values()].filter((i) => /^imajbox/.test(i.model || '')).map((i) => { const [x, y] = l93(i.lon, i.lat); return { ...i, x, y }; });
  all.sort((a, b) => (/HD/.test(b.model) - /HD/.test(a.model)) || (a.col < b.col ? -1 : a.col > b.col ? 1 : 0) || String(a.t).localeCompare(String(b.t)));
  let sp = SPACING, sel = [];
  for (;;) { sel = []; const grid = new Map(), key = (x, y) => Math.floor(x / sp) + ':' + Math.floor(y / sp);
    for (const i of all) { let ok = true; const cx = Math.floor(i.x / sp), cy = Math.floor(i.y / sp); for (let dx = -1; dx <= 1 && ok; dx++) for (let dy = -1; dy <= 1 && ok; dy++) for (const o of grid.get((cx + dx) + ':' + (cy + dy)) || []) if (Math.hypot(o.x - i.x, o.y - i.y) < sp) { ok = false; break; }
      if (ok) { sel.push(i); const k = key(i.x, i.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } }
    if (sel.length <= MAXN) break; sp += 1; }
  J.spacing = sp; J.total = sel.length; J.pro = all.length; J.sel = sel;
  const cache = await caches.open('bb6p'), c = new OffscreenCanvas(4096, 1308), g = c.getContext('2d');
  let cur = [], curBytes = 0, lock = Promise.resolve();
  const flush = async () => { if (!cur.length) return; const items = cur, n = J.batch++; cur = []; curBytes = 0; let off = 0;
    const meta = items.map((p) => { const { blob, ...m } = p; const e = { ...m, off, len: blob.size }; off += blob.size; return e; }), head = new TextEncoder().encode(JSON.stringify({ items: meta })), hl = new Uint8Array(4); new DataView(hl.buffer).setUint32(0, head.length, true);
    const file = new Blob([hl, head, ...items.map((p) => p.blob)], { type: 'application/octet-stream' }); await cache.put('/batch-' + n, new Response(file)); J.stored.push({ n, size: file.size, count: items.length });
    if (n === 0) { const a = document.createElementNS('http://www.w3.org/1999/xhtml', 'a'); a.href = URL.createObjectURL(file); a.download = 'panoramax-bb6-0.bin'; (document.body || document.documentElement).appendChild(a); a.click(); J.clicked0 = true; } };
  const queue = sel.slice();
  const work = async () => { while (queue.length) { const i = queue.shift(); let blob = null;
      for (let t = 0; t < 3 && !blob; t++) { try { const r = await fetch('/api/pictures/' + i.id + '/hd.jpg'); if (!r.ok) throw new Error(r.status); const im = await createImageBitmap(await r.blob());
          await (lock = lock.then(async () => { g.drawImage(im, 0, 0, 4096, 2048, 0, -114, 4096, 2048); im.close(); blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 }); })); } catch (e) { await new Promise((q) => setTimeout(q, 1500)); } }
      if (!blob) { J.fail.push(i.id); J.done++; continue; }
      await (lock = lock.then(async () => { if (curBytes + blob.size > CAP) await flush(); cur.push({ id: i.id, lon: i.lon, lat: i.lat, az: i.az, t: i.t, col: i.col, fov: i.fov, model: i.model, lic: i.lic, prod: i.prod, x: i.x, y: i.y, rk: i.rk, blob }); curBytes += blob.size; J.bytes += blob.size; J.done++; })); } };
  await Promise.all([work(), work(), work(), work()]); await (lock = lock.then(flush)); J.state = 'done';
})().catch((e) => { window.PX6.state = 'error'; window.PX6.err = String(e).slice(0, 300); });
'started';
