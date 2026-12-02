// Arenc (n), Bonneveine · Vieille-Chapelle (p) and the Pointe Rouge (q): the job of bb8 with three new boxes (Lambert-93 metres from the centre, x east, y north).
// Run in a page of data.geopf.fr in the owner's Chrome; it downloads one file, marseille-bb9-ign.bin, into his Downloads folder.
window.IGN9 = { state: 'run', done: 0, log: [], parts: [], step: '' };
(async () => {
  const J = window.IGN9, CX = 893107.82, CY = 6247205.64, BOXES = { n: [-1650, 1650, 250, 2950], p: [-1650, -5300, 250, -4300], q: [-1650, -6600, 250, -5300] }; let X0, Y0, X1, Y1, cen;
  const WMS = 'https://data.geopf.fr/wms-r/wms', WFS = 'https://data.geopf.fr/wfs/ows', wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const get = async (url, kind) => { for (let t = 0; t < 8; t++) { try { const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 90000); let r; try { r = await fetch(url, { signal: ac.signal }); if (r.ok) { const v = kind === 'json' ? await r.json() : kind === 'buf' ? await r.arrayBuffer() : await r.blob(); return v; } } finally { clearTimeout(tm); } J.log.push(r.status + ' ' + url.slice(40, 130)); } catch (e) { J.log.push(String(e).slice(0, 80)); } await wait(2500 * (t + 1)); } throw new Error('failed ' + url.slice(0, 140)); };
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
    const MNS = 'IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93', MNT = 'IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93', ORT = 'HR.ORTHOIMAGERY.ORTHOPHOTOS', CLS = 'IGNF_LIDAR-HD_CLASS';
    for (const k of ['n', 'p', 'q']) { const box = BOXES[k]; X0 = CX + box[0]; Y0 = CY + box[1]; X1 = CX + box[2]; Y1 = CY + box[3]; cen = [(X0 + X1) / 2, (Y0 + Y1) / 2];
      J.step = k + '_mns'; add(k + '_mns_a', await bil(MNS, X0, Y0, X1, Y1, 0.5, 1700, 1750));
      J.step = k + '_mnt'; add(k + '_mnt_a', await bil(MNT, X0, Y0, X1, Y1, 0.5, 1700, 1750));
      J.step = k + '_cls'; add(k + '_cls_a', await img(CLS, X0, Y0, X1, Y1, 1, 1700, 1750, 'image/png', 'image/png'));
      J.step = k + '_ortho'; add(k + '_ortho_a', await img(ORT, X0, Y0, X1, Y1, 0.25, 1900, 1750, 'image/jpeg', 'image/jpeg', 0.92));
      J.step = k + '_ctx'; add(k + '_ctx_mns', await bil(MNS, cen[0] - 4000, cen[1] - 4000, cen[0] + 4000, cen[1] + 4000, 10, 800, 800)); add(k + '_ctx_mnt', await bil(MNT, cen[0] - 4000, cen[1] - 4000, cen[0] + 4000, cen[1] + 4000, 10, 800, 800));
      add(k + '_ctx_ortho', await img(ORT, cen[0] - 4000, cen[1] - 4000, cen[0] + 4000, cen[1] + 4000, 8000 / 2048, 2048, 2048, 'image/jpeg', 'image/jpeg', 0.9));
      for (const t of ['batiment', 'construction_lineaire', 'construction_ponctuelle', 'construction_surfacique', 'equipement_de_transport', 'surface_hydrographique', 'terrain_de_sport', 'troncon_de_route', 'troncon_de_voie_ferree', 'zone_de_vegetation']) { J.step = k + '_' + t; add(k + '_bdtopo_' + t + '.json', await wfs('BDTOPO_V3:' + t, 60)); }
      J.step = k + '_ban'; add(k + '_ban_raw.json', await wfs('BAN.DATA.GOUV:ban', 20)); }
    let off = 0; const index = J.parts.map((p) => { const e = { name: p.name, off, len: p.blob.size }; off += p.blob.size; return e; });
    const head = new TextEncoder().encode(JSON.stringify({ index, center: [CX, CY], boxes: BOXES, fetched: new Date().toISOString() })), hl = new Uint8Array(4); new DataView(hl.buffer).setUint32(0, head.length, true);
    J.file = new Blob([hl, head, ...J.parts.map((p) => p.blob)], { type: 'application/octet-stream' }); J.size = J.file.size;
    const a = document.createElementNS('http://www.w3.org/1999/xhtml', 'a'); a.href = URL.createObjectURL(J.file); a.download = 'marseille-bb9-ign.bin'; (document.body || document.documentElement).appendChild(a); a.click(); J.clicked = true; J.state = 'done'; J.step = 'done';
  } catch (e) { J.state = 'error'; J.err = String(e).slice(0, 300); }
})();
'started';