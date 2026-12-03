#!/usr/bin/env python3
"""The IGN job of jobs/ign9.js run from a shell (3 December 2026: data.geopf.fr now answers the Mac's shell), written straight into the
raw folder that split9.py would have made (mns_a, mnt_a, cls_a, ortho_a, ctx_*, bdtopo_*.json, ban_raw.json, box.json).
  python3 ign9.py <raw dir> <x0> <y0> <x1> <y1> [ortho layer]
box in Lambert-93 metres from the centre of the first district (x east, y north). The ortho layer is HR.ORTHOIMAGERY.ORTHOPHOTOS (the
latest) by default; the calanques take ORTHOIMAGERY.ORTHOPHOTOS2023 (June 2023). needs numpy, pillow."""
import sys, os, io, json, subprocess, time
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
RAW = sys.argv[1]; BOX = [float(v) for v in sys.argv[2:6]]; ORT = sys.argv[6] if len(sys.argv) > 6 else 'HR.ORTHOIMAGERY.ORTHOPHOTOS'
CX, CY = 893107.82, 6247205.64
WMS, WFS = 'https://data.geopf.fr/wms-r/wms', 'https://data.geopf.fr/wfs/ows'
MNS, MNT, CLS = 'IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93', 'IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93', 'IGNF_LIDAR-HD_CLASS'
total = 0
def get(url):
    global total
    for t in range(8):
        r = subprocess.run(['curl', '-sf', '--max-time', '180', '-A', 'tarpin-haut-pipeline', url], capture_output=True)
        if r.returncode == 0 and r.stdout and not r.stdout.startswith(b'<?xml'): total += len(r.stdout); return r.stdout
        time.sleep(2.5 * (t + 1))
    raise RuntimeError('failed ' + url[:160])
def mapurl(layer, bb, w, h, fmt):
    return '%s?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=%s&STYLES=&CRS=EPSG:2154&BBOX=%s&WIDTH=%d&HEIGHT=%d&FORMAT=%s' % (WMS, layer, ','.join('%.2f' % v for v in bb), w, h, fmt.replace('/', '%2F').replace(';', '%3B').replace('=', '%3D'))
def tiles(W, H, tw, th):
    for ty in range(0, H, th):
        for tx in range(0, W, tw): yield tx, ty, min(tw, W - tx), min(th, H - ty)
def bil(layer, x0, y0, x1, y1, res, tw, th):
    W, H = round((x1 - x0) / res), round((y1 - y0) / res); out = np.zeros((H, W), '<f4')
    for tx, ty, w, h in tiles(W, H, tw, th):
        a = np.frombuffer(get(mapurl(layer, [x0 + tx * res, y1 - (ty + h) * res, x0 + (tx + w) * res, y1 - ty * res], w, h, 'image/x-bil;bits=32')), '<f4')
        assert a.size == w * h, (a.size, w, h); out[ty:ty + h, tx:tx + w] = a.reshape(h, w)
    return out
def img(layer, x0, y0, x1, y1, res, tw, th, fmt):
    W, H = round((x1 - x0) / res), round((y1 - y0) / res); out = Image.new('RGB', (W, H))
    for tx, ty, w, h in tiles(W, H, tw, th):
        out.paste(Image.open(io.BytesIO(get(mapurl(layer, [x0 + tx * res, y1 - (ty + h) * res, x0 + (tx + w) * res, y1 - ty * res], w, h, fmt)))).convert('RGB'), (tx, ty))
    return out
def wfs(t, m):
    feats, start = [], 0
    while True:
        u = '%s?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=%s&SRSNAME=EPSG:2154&BBOX=%.2f,%.2f,%.2f,%.2f,EPSG:2154&OUTPUTFORMAT=application/json&COUNT=4000&STARTINDEX=%d' % (WFS, t, X0 - m, Y0 - m, X1 + m, Y1 + m, start)
        j = json.loads(get(u)); feats += j['features']
        if len(j['features']) < 4000: return {'type': 'FeatureCollection', 'features': feats}
        start += 4000
os.makedirs(RAW, exist_ok=True); json.dump(BOX, open(RAW + '/box.json', 'w'))
X0, Y0, X1, Y1 = CX + BOX[0], CY + BOX[1], CX + BOX[2], CY + BOX[3]; cx, cy = (X0 + X1) / 2, (Y0 + Y1) / 2
def have(n): return os.path.exists(RAW + '/' + n)
if not have('mns_a'): bil(MNS, X0, Y0, X1, Y1, 0.5, 1700, 1750).tofile(RAW + '/mns_a'); print('mns', total >> 20, 'MB')
if not have('mnt_a'): bil(MNT, X0, Y0, X1, Y1, 0.5, 1700, 1750).tofile(RAW + '/mnt_a'); print('mnt', total >> 20, 'MB')
if not have('cls_a'): img(CLS, X0, Y0, X1, Y1, 1, 1700, 1750, 'image/png').save(RAW + '/cls_a', 'PNG'); print('cls')
if not have('ortho_a'): img(ORT, X0, Y0, X1, Y1, 0.25, 1900, 1750, 'image/jpeg').save(RAW + '/ortho_a', 'JPEG', quality=92); print('ortho', total >> 20, 'MB')
if not have('ctx_mns'): bil(MNS, cx - 4000, cy - 4000, cx + 4000, cy + 4000, 10, 800, 800).tofile(RAW + '/ctx_mns')
if not have('ctx_mnt'): bil(MNT, cx - 4000, cy - 4000, cx + 4000, cy + 4000, 10, 800, 800).tofile(RAW + '/ctx_mnt')
if not have('ctx_ortho'): img(ORT, cx - 4000, cy - 4000, cx + 4000, cy + 4000, 8000 / 2048, 2048, 2048, 'image/jpeg').save(RAW + '/ctx_ortho', 'JPEG', quality=90); print('ctx', total >> 20, 'MB')
for t in ['batiment', 'construction_lineaire', 'construction_ponctuelle', 'construction_surfacique', 'equipement_de_transport', 'surface_hydrographique', 'terrain_de_sport', 'troncon_de_route', 'troncon_de_voie_ferree', 'zone_de_vegetation']:
    if not have('bdtopo_%s.json' % t): json.dump(wfs('BDTOPO_V3:' + t, 60), open(RAW + '/bdtopo_%s.json' % t, 'w'))
if not have('ban_raw.json'): json.dump(wfs('BAN.DATA.GOUV:ban', 20), open(RAW + '/ban_raw.json', 'w'))
print('fetched %.1f MB, ortho %s' % (total / 1e6, ORT))
