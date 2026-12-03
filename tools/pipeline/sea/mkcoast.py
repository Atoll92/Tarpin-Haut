#!/usr/bin/env python3
"""SEA_COAST of game-src/07-city.js: the mainland round Marseille as one outline, in hectometres of the frame of « Marseille global »
(x east, z south, from the centre of the first district, lon/lat 5.378697, 43.297838 through Lambert-93), for the disc of the sea
beyond the far relief of the districts (seaLand) and for the boats of 43-vie.js. Until 3 December 2026 its ends were drawn by hand from
memory (the Côte Bleue, L'Estaque, the calanques to Cassis); now the whole of it comes from the BD TOPO of the IGN (Licence Ouverte 2.0):
the class `limite_terre_mer` (both its lines, highest and lowest waters, drawn as walls), fetched by WFS from data.geopf.fr over
x -16..+20 km, z -8..+14.5 km (some 4 MB). The sea is flooded from the south-west corner on a grid of 10 m; land narrower than
50 m is opened away (the Digue du Large, jetties), the islands are left out (the component of land that touches the north edge is the
mainland), its outline is simplified (Douglas-Peucker, EPS metres) and every point on the edge of the grid is pushed out to 60 km.
  .venv/bin/python tools/pipeline/sea/mkcoast.py <repo>  [EPS=120]      (numpy, opencv-python-headless, pillow; CACHE=<dir> keeps the download)
It prints the array for SEA_COAST and checks it, and the outline it replaces, against the districts' own far reliefs: a cell of their
context grid (20 m) is sea where it lies under -0.5 m, or under 0.25 m and blue in its photograph and from those any blue cell under 8 m that touches one (the rule of farSea)."""
import sys, os, json, gzip, struct, io, re, pathlib, subprocess, hashlib
import numpy as np, cv2
from PIL import Image

REPO = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.').resolve()
EPS = float(os.environ.get('EPS', 120))
CX, CY = 893107.82, 6247205.64                                       # the frame's centre, Lambert-93 (as the bb9 jobs)
X0, Z0, X1, Z1, R = -16000, -8000, 20000, 14500, 10.0
WFS = 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:limite_terre_mer&SRSNAME=EPSG:2154&BBOX=%.1f,%.1f,%.1f,%.1f,EPSG:2154&OUTPUTFORMAT=application/json&COUNT=5000&STARTINDEX=%d'

def fetch():
    feats, start, total = [], 0, 0
    while True:
        url = WFS % (CX + X0, CY - Z1, CX + X1, CY - Z0, start)
        cache = pathlib.Path(os.environ['CACHE']) / hashlib.md5(url.encode()).hexdigest() if os.environ.get('CACHE') else None
        if cache and cache.exists(): data = cache.read_bytes()
        else:
            data = subprocess.run(['curl', '-sf', '--max-time', '300', '-A', 'tarpin-haut-pipeline', url], check=True, capture_output=True).stdout
            if cache: cache.parent.mkdir(parents=True, exist_ok=True); cache.write_bytes(data)
        total += len(data); j = json.loads(data); feats += j['features']
        if len(j['features']) < 5000: break
        start += 5000
    print('limite_terre_mer: %d lines, %.1f MB' % (len(feats), total / 1e6), file=sys.stderr); return feats

def mainland(feats):
    W, H = int((X1 - X0) / R), int((Z1 - Z0) / R); bar = np.zeros((H, W), np.uint8)
    for f in feats:
        G = f['geometry']
        for L in ([G['coordinates']] if G['type'] == 'LineString' else G['coordinates']):
            p = np.array([[(x - CX - X0) / R, (CY - y - Z0) / R] for x, y, *_ in L], np.float32)
            cv2.polylines(bar, [np.round(p * 4).astype(np.int32)], False, 255, 1, cv2.LINE_8, 2)
    bar = cv2.dilate(bar, np.ones((2, 2), np.uint8))
    n, lab = cv2.connectedComponents((bar == 0).astype(np.uint8), connectivity=4)
    land = (lab != lab[H - 1, 0]).astype(np.uint8)
    land = cv2.morphologyEx(land, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    n, lab = cv2.connectedComponents(land, connectivity=4); top = np.bincount(lab[0][land[0] > 0]).argmax()
    return (lab == top).astype(np.uint8)

def outline(m):
    H, W = m.shape; cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); c = max(cs, key=cv2.contourArea)
    a = cv2.approxPolyDP(c, EPS / R, True)[:, 0, :].astype(float); out = []
    for cx, cy in a:
        x, z = X0 + (cx + 0.5) * R, Z0 + (cy + 0.5) * R
        if cx <= 0: x = -60000
        if cx >= W - 1: x = 60000
        if cy <= 0: z = -60000
        if cy >= H - 1: z = 60000
        out.append((round(x / 100), round(z / 100)))
    q = [p for i, p in enumerate(out) if p != out[i - 1]]
    if q[0] == q[-1]: q.pop()
    return q

def inside(P, x, z):                                                  # even-odd, vectorised over x, z (metres)
    r = np.zeros(x.shape, bool); n = len(P)
    for i in range(n):
        xi, zi = P[i][0] * 100, P[i][1] * 100; xj, zj = P[i - 1][0] * 100, P[i - 1][1] * 100
        c = ((zi > z) != (zj > z)) & (x < (xj - xi) * (z - zi) / ((zj - zi) or 1e-9) + xi); r ^= c
    return r

def packs():
    for d in sorted((REPO / 'levels').glob('global*')):
        f = d / 'city.pack'
        if f.exists(): gz = f.read_bytes()
        elif (d / 'city.pack.parts.json').exists(): gz = b''.join((d / p['file']).read_bytes() for p in json.loads((d / 'city.pack.parts.json').read_text())['parts'])
        else: continue
        raw = gzip.decompress(gz); hl = struct.unpack('<I', raw[:4])[0]; h = json.loads(raw[4:4 + hl]); base = 4 + hl; ix = {e[0]: (e[1], e[2]) for e in h['index']}
        part = lambda k: raw[base + ix[k][0]: base + ix[k][0] + ix[k][1]]
        C = h['ctx']; n = C['n']; el = C['zmin'] + np.frombuffer(part('ctx'), '<u2').reshape(n, n) / 10
        ph = np.asarray(Image.open(io.BytesIO(part('ctxortho'))).convert('RGB').resize((n, n), Image.BILINEAR)).astype(int)
        r, g, b = ph[..., 0], ph[..., 1], ph[..., 2]; blue = (b > r + 10) & (g > r) & (r + g + b < 300)
        sea = (el <= -0.5) | ((el <= 0.25) & blue)
        n_, lab = cv2.connectedComponents((sea | (blue & (el <= 8))).astype(np.uint8), connectivity=4); sea = np.isin(lab, np.unique(lab[sea]))      # and the blue cells under 8 m that touch it (farSea's flood)
        o = h.get('district', {}).get('off', [0, 0]); ox, oz = o[0], -o[1]
        cc = (np.arange(n) + 0.5) * C['cs'] - C['half']; XX, ZZ = np.meshgrid(ox + cc, oz + cc)
        ok = np.abs(ph - np.array([30, 52, 68])).max(2) > 4               # cells without a photograph (the flat fill of unpack_d.py) are not counted
        yield d.name, XX, ZZ, sea, ok

def agree(P, Q):
    tot = {'old': [0, 0, 0, 0], 'new': [0, 0, 0, 0]}
    for name, XX, ZZ, sea, ok in packs():
        nearC = np.zeros(sea.shape, bool)                              # cells within 500 m of a change between sea and land in the district's own data
        e = sea.astype(np.uint8); d = cv2.dilate(e, np.ones((51, 51), np.uint8)) != cv2.erode(e, np.ones((51, 51), np.uint8)); nearC |= d
        line = []
        for k, poly in (('old', P), ('new', Q)):
            land = inside(poly, XX, ZZ); good = (land != sea)[ok]; nc = nearC[ok]
            tot[k][0] += good.sum(); tot[k][1] += good.size; tot[k][2] += good[nc].sum(); tot[k][3] += nc.sum()
            line.append('%s %.1f %% (near the shore %.1f %%)' % (k, 100 * good.mean(), 100 * good[nc].mean() if nc.any() else 100))
        print('  %-11s %s' % (name, ' / '.join(line)), file=sys.stderr)
    for k in tot: print('%s outline: %.1f %% of the far reliefs\' cells agree, %.1f %% of those within 500 m of their shore' % (k, 100 * tot[k][0] / tot[k][1], 100 * tot[k][2] / tot[k][3]), file=sys.stderr)

if __name__ == '__main__':
    src = (REPO / 'game-src' / '07-city.js').read_text(); m = re.search(r'const SEA_COAST = \[([^\]]*)\]', src); v = [int(t) for t in m.group(1).split(',')]
    old = list(zip(v[0::2], v[1::2]))
    new = outline(mainland(fetch()))
    print('%d points (the old outline: %d)' % (len(new), len(old)), file=sys.stderr)
    agree(old, new)
    print('const SEA_COAST = [' + ','.join('%d,%d' % p for p in new) + '];')
