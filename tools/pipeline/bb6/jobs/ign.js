// IGN job for a district, run in a tab of data.geopf.fr (javascript_tool). Builds a container: u32 header length, JSON {index:[{name,off,len}],center,box,fetched}, blobs.
// Rasters: mns_a, mnt_a (float32 LE, rows north to south, 0.5 m), ortho_a (JPEG, 0.25 m), cls_a (PNG, 1 m), ctx_mns, ctx_mnt (float32 800x800, 10 m), ctx_ortho (JPEG 2048, +-4000 m round the district centre).
// Vectors: bdtopo_<type>.json (BD TOPO), ban_raw.json. Progress in window.IGN6 ; the file downloads itself at the end (IGN6.clicked).
window.IGN6 = { state: 'run', done: 0, log: [], parts: [], step: '' };
(async () => {
  const J = window.IGN6, CX = 893107.82, CY = 6247205.64, box = BOX, X0 = CX + box[0], Y0 = CY + box[1], X1 = CX + box[2], Y1 = CY + box[3], cen = [(X0 + X1) / 2, (Y0 + Y1) / 2];
  const WMS = 'https://data.geopf.fr/wms-r/wms', WFS = 'https://data.geopf.fr/wfs/ows', wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const get = async (url, kind) => { for (let t = 0; t < 5; t++) { try { const r = await fetch(url); if (r.ok) return kind === 'json' ? await r.json() : kind === 'buf' ? await r.arrayBuffer() : await r.blob(); J.log.push(r.status + ' ' + url.slice(40, 130)); } catch (e) { J.log.push(String(e).slice(0, 80)); } await wait(2500 * (t + 1)); } throw new Error('failed ' + url.slice(0, 140)); };
  const map = (layer, bb, w, h, fmt) => WMS + '?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=' + layer + '&STYLES=&CRS=EPSG:2154&BBOX=' + bb.join(',') + '&WIDTH=' + w + '&HEIGHT=' + h + '&FORMAT=' + encodeURIComponent(fmt);
  const tiles = function* (W, H, tw, th) { for (let ty = 0; ty < H; ty += th) for (let tx = 0; tx < W; tx += tw) yield [tx, ty, Math.min(tw, W - tx), Math.min(th, H - ty)]; };
  const bil = async (layer, x0, y0, x1, y1, res, tw, th) => { const W = Math.round((x1 - x0) / res), H = Math.round((y1 - y0) / res), out = new Float32Array(W * H);
    for (const [tx, ty, w, h] of tiles(W, H, tw, th)) { const a = new Float32Array(await get(map(layer, [x0 + tx * res, y1 - (ty + h) * res, x0 + (tx + w) * res, y1 - ty * res], w, h, 'image/x-bil;bits=32'), 'buf'));
      if (a.length !== w * h) throw new Error('bil size ' + a.length + ' for ' + w + 'x' + h); for (let r = 0; r < h; r++) out.set(a.subarray(r * w, (r + 1) * w), (ty + r) * W + tx); J.done++; }
    return new Blob([out.buffer]); };
  const img = async (layer, x0, y0, x1, y1, res, tw, th, fmt, type, q) => { const W = Math.round((x1 - x0) / res), H = Math.round((y1 - y0) / res), c = new OffscreenCanvas(W, H), g = c.getContext('2d');
    for (const [tx, ty, w, h] of tiles(W, H, tw, th)) { const im = await createImageBitmap(await get(map(layer, [x0 + tx * res, y1 - (ty + h) * res, x0 + (tx + w) * res, y1 - ty * res], w, h, fmt), 'blob')); g.drawImage(im, tx, ty); im.close(); J.done++; }
    return await c.convertToBlob({ type, quality: q }); };
  const wfs = async (type, m) => { const feats = []; for (let start = 0; ; start += 4000) { const j = await get(WFS + '?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=' + type + '&SRSNAME=EPSG:2154&BBOX=' + [X0 - m, Y0 - m, X1 + m, Y1 + m].join(',') + ',EPSG:2154&OUTPUTFORMAT=application/json&COUNT=4000&STARTINDEX=' + start, 'json'); feats.push(...j.features); J.done++; if (j.features.length < 4000) break; }
    return new Blob([JSON.stringify({ type: 'FeatureCollection', features: feats })]); };
  const add = (name, blob) => { J.parts.push({ name, blob }); J.bytes = J.parts.reduce((s, p) => s + p.blob.size, 0); };
  try {
    const MNS = 'IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93', MNT = 'IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93', ORT = 'HR.ORTHOIMAGERY.ORTHOPHOTOS', CLS = CLSNAME;
    J.step = 'mns'; add('mns_a', await bil(MNS, X0, Y0, X1, Y1, 0.5, 1500, 1750));
    J.step = 'mnt'; add('mnt_a', await bil(MNT, X0, Y0, X1, Y1, 0.5, 1500, 1750));
    J.step = 'cls'; add('cls_a', await img(CLS, X0, Y0, X1, Y1, 1, 1500, 1750, 'image/png', 'image/png'));
    J.step = 'ortho'; add('ortho_a', await img(ORT, X0, Y0, X1, Y1, 0.25, 2000, 1750, 'image/jpeg', 'image/jpeg', 0.92));
    J.step = 'ctx'; add('ctx_mns', await bil(MNS, cen[0] - 4000, cen[1] - 4000, cen[0] + 4000, cen[1] + 4000, 10, 800, 800)); add('ctx_mnt', await bil(MNT, cen[0] - 4000, cen[1] - 4000, cen[0] + 4000, cen[1] + 4000, 10, 800, 800));
    add('ctx_ortho', await img(ORT, cen[0] - 4000, cen[1] - 4000, cen[0] + 4000, cen[1] + 4000, 8000 / 2048, 2048, 2048, 'image/jpeg', 'image/jpeg', 0.9));
    for (const t of ['batiment', 'construction_lineaire', 'construction_ponctuelle', 'construction_surfacique', 'equipement_de_transport', 'surface_hydrographique', 'terrain_de_sport', 'troncon_de_route', 'troncon_de_voie_ferree', 'zone_de_vegetation']) { J.step = t; add('bdtopo_' + t + '.json', await wfs('BDTOPO_V3:' + t, 60)); }
    J.step = 'ban'; add('ban_raw.json', await wfs('BAN.DATA.GOUV:ban', 20));
    let off = 0; const index = J.parts.map((p) => { const e = { name: p.name, off, len: p.blob.size }; off += p.blob.size; return e; });
    const head = new TextEncoder().encode(JSON.stringify({ index, center: [CX, CY], box, fetched: new Date().toISOString() })), hl = new Uint8Array(4); new DataView(hl.buffer).setUint32(0, head.length, true);
    J.file = new Blob([hl, head, ...J.parts.map((p) => p.blob)], { type: 'application/octet-stream' }); J.size = J.file.size;
    const a = document.createElementNS('http://www.w3.org/1999/xhtml', 'a'); a.href = URL.createObjectURL(J.file); a.download = FILENAME; (document.body || document.documentElement).appendChild(a); a.click(); J.clicked = true; J.state = 'done'; J.step = 'done';
  } catch (e) { J.state = 'error'; J.err = String(e).slice(0, 300); }
})();
'started';
