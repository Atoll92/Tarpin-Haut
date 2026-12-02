// Panoramax job of bb9, run in a tab of https://panoramax.ign.fr/api/ after the survey (survey9.js: window.PXS.items) with window.BOX9 = [x0, y0, x1, y1] and window.TAG9 = 'n' (the district's letter).
// The job of bb8, changed on 1 December 2026:
//  - the box is read from the page;
//  - the pictures are fetched, decoded (ImageDecoder: createImageBitmap took 15 to 45 s a picture in the owner's Chrome that day), cut and encoded in four workers:
//    on the page's own thread the job fell to 11 pictures a minute whenever nobody looked at the tab;
//  - batches of CAP = 150 MB (a file of 291 MB would not stage from the owner's computer that day), none of them downloaded by the job: each goes to the Cache API
//    ('bb9p', /<tag>-batch-N) and is downloaded from a new tab with dl9.js (panoramax-bb9<tag>-N.bin; one automatic download a tab);
//  - a run takes up where another stopped: the pictures of the batches already in the cache are skipped, and what failed (the owner's network dropped for a minute) is tried again at the end.
// window.SPACING9 (metres, default 10) and window.HAVE9 (ids already fetched in an earlier visit, to leave out) are read too: the quays of the Vieux-Port were done at 10 m, then at 5 m.
// Keeps the 360° pictures of the cameras named in window.PREF9, best first (default ['imajbox 360 HD', 'imajbox']: the professional panoramas of Arenc; Bonneveine and the
// Pointe Rouge only have amateur ones: ['Qoocam', 'X5', 'Max']), thinned to SPACING metres (at most MAXN), fetches /api/pictures/<id>/hd.jpg, keeps rows 114..1421 of the picture
// brought to 4096x2048 as JPEG, packs them: u32 header length, JSON {items:[{...meta, x, y, off, len}]}, JPEGs.
window.PX9 = { state: 'run', done: 0, total: 0, bytes: 0, fail: [], stored: [], batch: 0, skipped: 0 };
(async () => {
  const J = window.PX9, SPACING = window.SPACING9 || 10, CAP = 150e6, MAXN = 1300, NW = 4, CX = 893107.82, CY = 6247205.64, B = window.BOX9, TAG = window.TAG9;
  const l93 = (lon, lat) => { const n = 0.7256077650532670, C = 11754255.426096, xs = 700000, ys = 12655612.049876, e = 0.0818191910428158, la = lat * Math.PI / 180, L = Math.log(Math.tan(Math.PI / 4 + la / 2) * Math.pow((1 - e * Math.sin(la)) / (1 + e * Math.sin(la)), e / 2)), R = C * Math.exp(-n * L), g = n * (lon - 3) * Math.PI / 180; return [xs + R * Math.sin(g) - CX, ys - R * Math.cos(g) - CY]; };
  const inb = (x, y) => x >= B[0] - 10 && x <= B[2] + 10 && y >= B[1] - 10 && y <= B[3] + 10;
  const PREF = window.PREF9 || ['imajbox 360 HD', 'imajbox'], rank = (i) => { const k = PREF.findIndex((p) => (i.model || '').includes(p)); return k < 0 ? 99 : k; };
  const all = [...window.PXS.items.values()].filter((i) => rank(i) < 99 && i.fov === 360).map((i) => { const [x, y] = l93(i.lon, i.lat); return { ...i, x, y }; }).filter((i) => inb(i.x, i.y));
  all.sort((a, b) => (rank(a) - rank(b)) || (a.col < b.col ? -1 : a.col > b.col ? 1 : 0) || String(a.t).localeCompare(String(b.t)));
  let sp = SPACING, sel = [];
  for (;;) { sel = []; const grid = new Map(), key = (x, y) => Math.floor(x / sp) + ':' + Math.floor(y / sp);
    for (const i of all) { let ok = true; const cx = Math.floor(i.x / sp), cy = Math.floor(i.y / sp); for (let dx = -1; dx <= 1 && ok; dx++) for (let dy = -1; dy <= 1 && ok; dy++) for (const o of grid.get((cx + dx) + ':' + (cy + dy)) || []) if (Math.hypot(o.x - i.x, o.y - i.y) < sp) { ok = false; break; }
      if (ok) { sel.push(i); const k = key(i.x, i.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } }
    if (sel.length <= MAXN) break; sp += 1; }
  J.spacing = sp; J.total = sel.length; J.pro = all.length; J.sel = sel;
  if (window.DRY9) { J.state = 'dry'; return; }
  const cache = await caches.open('bb9p'), have = new Set(window.HAVE9 || []);
  for (;; J.batch++) { const r = await cache.match('/' + TAG + '-batch-' + J.batch); if (!r) break; const b = await r.blob(), hl = new DataView(await b.slice(0, 4).arrayBuffer()).getUint32(0, true); for (const it of JSON.parse(await b.slice(4, 4 + hl).text()).items) have.add(it.id); J.stored.push({ n: J.batch, size: b.size, count: -1 }); }
  J.skipped = have.size; J.first = J.batch;
  let cur = [], curBytes = 0, lock = Promise.resolve();
  const flush = async () => { if (!cur.length) return; const items = cur, n = J.batch++; cur = []; curBytes = 0; let off = 0;
    const meta = items.map((p) => { const { blob, ...m } = p; const e = { ...m, off, len: blob.size }; off += blob.size; return e; }), head = new TextEncoder().encode(JSON.stringify({ items: meta })), hl = new Uint8Array(4); new DataView(hl.buffer).setUint32(0, head.length, true);
    const file = new Blob([hl, head, ...items.map((p) => p.blob)], { type: 'application/octet-stream' }); await cache.put('/' + TAG + '-batch-' + n, new Response(file)); J.stored.push({ n, size: file.size, count: items.length }); };
  const src = `const c = new OffscreenCanvas(4096, 1308), g = c.getContext('2d'); onmessage = async (m) => { let blob = null, err = '';
    for (let t = 0; t < 3 && !blob; t++) { try { const r = await fetch(m.data.url); if (!r.ok) throw new Error(r.status); const fr = await new ImageDecoder({ data: await r.arrayBuffer(), type: 'image/jpeg' }).decode(), im = fr.image;
        g.drawImage(im, 0, 0, im.displayWidth, im.displayHeight, 0, -114, 4096, 2048); im.close(); blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 }); } catch (e) { err = String(e).slice(0, 120); await new Promise((q) => setTimeout(q, 1500)); } }
    postMessage({ blob, err }); };`;
  const wurl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const pass = async (list) => { const queue = list.slice(), failed = [];
    await Promise.all(Array.from({ length: NW }, async () => { const w = new Worker(wurl);
      while (queue.length) { const i = queue.shift(), res = await new Promise((ok) => { w.onmessage = (m) => ok(m.data); w.onerror = (e) => ok({ blob: null, err: 'worker ' + (e.message || '') }); w.postMessage({ url: location.origin + '/api/pictures/' + i.id + '/hd.jpg' }); }), blob = res.blob;
        if (!blob) { failed.push(i); J.lastErr = res.err; continue; }
        await (lock = lock.then(async () => { if (curBytes + blob.size > CAP) await flush(); cur.push({ id: i.id, lon: i.lon, lat: i.lat, az: i.az, t: i.t, col: i.col, fov: i.fov, model: i.model, lic: i.lic, prod: i.prod, x: i.x, y: i.y, rk: i.rk, blob }); curBytes += blob.size; J.bytes += blob.size; J.done++; })); }
      w.terminate(); })); return failed; };
  let left = await pass(sel.filter((i) => !have.has(i.id)));
  for (let t = 0; t < 2 && left.length; t++) { J.retry = left.length; await new Promise((q) => setTimeout(q, 15000)); left = await pass(left); }
  J.fail = left.map((i) => i.id); await (lock = lock.then(flush)); J.state = 'done';
})().catch((e) => { window.PX9.state = 'error'; window.PX9.err = String(e).slice(0, 300); });
'started';
