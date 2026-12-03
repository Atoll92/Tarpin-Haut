#!/usr/bin/env python3
"""The islands off Marseille as far scenery of « Marseille global »: the Frioul (Ratonneau, Pomègues, Tiboulen, the port and the
Digue de Berry) and the island of If, from the Géoplateforme of the IGN (Licence Ouverte 2.0), fetched by WMS:
  - IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93: the LiDAR HD surface model (ground, rocks, walls, roofs), float32 BIL;
  - IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93: the ground model, under the château d'If only (the château is built by hand
    in game-src/42-iles.js and stands on it);
  - ORTHOIMAGERY.ORTHOPHOTOS.BDORTHO: the aerial photograph.
Two grids in metres of the frame of Marseille global (x east, z south, from the centre of the first district, lon/lat 5.378697, 43.297838
through Lambert-93): the Frioul at 6 m, the island of If at 2 m (the Frioul grid has the sea there). Heights are written as 8-bit grey PNG
(h = h0 + q * value; sea and no data at h0 = -4 m, under the disc of the sea), the photographs as WebP, the frames in iles.json.
  .venv/bin/python tools/pipeline/iles/mkiles.py <repo>            (needs numpy, pillow, pyproj; ~45 MB fetched, 2 December 2026)
The islands of the calanques (3 December 2026): Tiboulen de Maïre, Maïre, Jarre and Jarron, Plane (Calseraigne), Riou and the
Congloué rocks, as more grids of the same kind, added to iles.json (`mkiles.py <repo> tiboulen maire jarre plane riou` builds only
those and keeps the others). Their surface model carries made-up heights at sea (flat triangles strung between rocks, up to 360 m
south of Sormiou): the land is only what lies inside the BD TOPO's line between land and sea (BDTOPO_V3:limite_terre_mer, WFS),
and under 0.6 m, and the strait between Jarron and Jarre (one outline in the BD TOPO, welded in the ground model, low rock in the surface
model) is cut open by hand (`cut`).
Their photograph is the BD ORTHO of June 2023 (ORTHOIMAGERY.ORTHOPHOTOS2023: late spring, the owner's choice for the calanques),
its sea painted one flat colour (the mesh never shows it) so that the WebP stays small. needs opencv-python-headless too.
"""
import sys, os, json, io, pathlib, subprocess, hashlib
from collections import deque
import numpy as np
from PIL import Image
from pyproj import Transformer

REPO = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.').resolve()
OUT = REPO / 'levels' / 'global'
CX, CY = Transformer.from_crs(4326, 2154, always_xy=True).transform(5.378697, 43.297838)      # the centre of the frame, Lambert-93
WMS = 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=&CRS=EPSG:2154'
MNS, MNT, ORTHO = 'IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93', 'IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93', 'ORTHOIMAGERY.ORTHOPHOTOS.BDORTHO'
H0 = -4.0
# the château d'If (built by hand): measured on the surface model at 50 cm, frame metres; the ground model replaces the surface there
IF_CASTLE = {'keep': [-4300.6, 2117.4, -4271.6, 2147.4], 'towers': [[-4306.4, 2117.5, 8.5], [-4273.0, 2113.4, 6.0], [-4263.6, 2144.4, 6.5]]}

def get(layer, box, w, h, fmt):
    x0, z0, x1, z1 = box                                    # frame metres: x east, z south
    bb = '%.2f,%.2f,%.2f,%.2f' % (CX + x0, CY - z1, CX + x1, CY - z0)
    url = '%s&LAYERS=%s&BBOX=%s&WIDTH=%d&HEIGHT=%d&FORMAT=%s' % (WMS, layer, bb, w, h, fmt)
    cache = pathlib.Path(os.environ['CACHE']) / hashlib.md5(url.encode()).hexdigest() if os.environ.get('CACHE') else None      # CACHE=<dir>: keep what was fetched, for a second run
    if cache and cache.exists(): data = cache.read_bytes()
    else:
      data = subprocess.run(['curl', '-sf', '--max-time', '600', '-A', 'tarpin-haut-pipeline', url], check=True, capture_output=True).stdout      # curl: the system's certificates
      if cache: cache.parent.mkdir(parents=True, exist_ok=True); cache.write_bytes(data)
    print('  %s %dx%d %d bytes' % (layer.split('.')[0][:22], w, h, len(data))); get.total += len(data)
    if fmt.startswith('image/x-bil'):
        a = np.frombuffer(data, '<f4').reshape(h, w).astype(np.float32); a[a < -1000] = np.nan; return a
    return Image.open(io.BytesIO(data)).convert('RGB')
get.total = 0

def heights(a, k):                                          # k x k blocks averaged; sea (water surface under 0.6 m) and no data go under the disc
    h, w = a.shape[0] // k * k, a.shape[1] // k * k; a = a[:h, :w]
    land = np.nan_to_num(a, nan=-9) > 0.6
    v = np.where(land, a, 0).reshape(h // k, k, w // k, k).sum(axis=(1, 3)); n = land.reshape(h // k, k, w // k, k).sum(axis=(1, 3))
    out = np.full(n.shape, H0, np.float32); m = n * 2 >= k * k; out[m] = v[m] / n[m]; return out

def drop_boats(H, cs, area=800, low=5.0):                  # boats at their moorings and at sea are in the surface model: small, low patches go back to the sea
    land = H > H0 + 0.01; seen = np.zeros_like(land); nz, nx = H.shape; gone = 0
    for r0, c0 in zip(*np.nonzero(land)):
        if seen[r0, c0]: continue
        q, cells = deque([(r0, c0)]), []; seen[r0, c0] = True
        while q:
            r, c = q.popleft(); cells.append((r, c))
            for rr, cc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= rr < nz and 0 <= cc < nx and land[rr, cc] and not seen[rr, cc]: seen[rr, cc] = True; q.append((rr, cc))
        if len(cells) * cs * cs < area and max(H[r, c] for r, c in cells) < low:
            for r, c in cells: H[r, c] = H0
            gone += 1
    print('  %d small low patches (boats) dropped' % gone); return H

ORTHO23 = 'ORTHOIMAGERY.ORTHOPHOTOS2023'
def coastmask(box, w, h):                                  # True on land: inside the BD TOPO's land-sea lines, flooded from the box's edge
    import cv2
    x0, z0, x1, z1 = box; url = ('https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:limite_terre_mer'
        '&SRSNAME=EPSG:2154&BBOX=%.1f,%.1f,%.1f,%.1f,EPSG:2154&OUTPUTFORMAT=application/json&COUNT=5000') % (CX + x0 - 50, CY - z1 - 50, CX + x1 + 50, CY - z0 + 50)
    data = subprocess.run(['curl', '-sf', '--max-time', '300', '-A', 'tarpin-haut-pipeline', url], check=True, capture_output=True).stdout; get.total += len(data)
    bar = np.zeros((h + 2, w + 2), np.uint8); fx, fz = w / (x1 - x0), h / (z1 - z0)
    for f in json.loads(data)['features']:
        G = f['geometry']
        for L in ([G['coordinates']] if G['type'] == 'LineString' else G['coordinates']):
            pt = np.array([[(x - CX - x0) * fx + 1, (CY - y - z0) * fz + 1] for x, y, *_ in L]); cv2.polylines(bar, [np.round(pt * 4).astype(np.int32)], False, 255, 1, cv2.LINE_8, 2)
    n, lab = cv2.connectedComponents((bar == 0).astype(np.uint8), connectivity=4)
    return (lab != lab[0, 0])[1:-1, 1:-1]

def grid(name, box, cs, fine, q, ppm, hole=None, castle=None, coast=False, ortho=ORTHO, cut=None):
    print(name, box, cs)
    k = int(round(cs / fine)); w, h = int(round((box[2] - box[0]) / fine)), int(round((box[3] - box[1]) / fine))
    a = get(MNS, box, w, h, 'image/x-bil;bits=32')
    if coast: a[~coastmask(box, w, h)] = np.nan
    if castle:                                              # under the château: the ground model
        t = get(MNT, box, w, h, 'image/x-bil;bits=32'); X = box[0] + (np.arange(w) + 0.5) * fine; Z = box[1] + (np.arange(h) + 0.5) * fine; XX, ZZ = np.meshgrid(X, Z)
        x0, z0, x1, z1 = castle['keep']; m = (XX > x0 - 2) & (XX < x1 + 2) & (ZZ > z0 - 2) & (ZZ < z1 + 2)
        for tx, tz, r in castle['towers']: m |= np.hypot(XX - tx, ZZ - tz) < r + 2
        a[m] = t[m]
    H = heights(a, k)
    if hole:                                                # the island of If has its own finer grid
        X = box[0] + (np.arange(H.shape[1]) + 0.5) * cs; Z = box[1] + (np.arange(H.shape[0]) + 0.5) * cs; XX, ZZ = np.meshgrid(X, Z)
        H[(XX > hole[0]) & (XX < hole[2]) & (ZZ > hole[1]) & (ZZ < hole[3])] = H0
    H = drop_boats(H, cs)
    if cut:                                                 # a strait the surface model fills with low rock: [x0, z0, x1, z1, top], cells under top go to the sea
        X = box[0] + (np.arange(H.shape[1]) + 0.5) * cs; Z = box[1] + (np.arange(H.shape[0]) + 0.5) * cs; XX, ZZ = np.meshgrid(X, Z); x0, z0, x1, z1, top = cut
        H[(XX > x0) & (XX < x1) & (ZZ > z0) & (ZZ < z1) & (H < top)] = H0
    land = H > H0 + 0.01; rows, cols = np.nonzero(land)     # the grid cut to its land and a margin of 4 cells
    r0, r1, c0, c1 = max(0, rows.min() - 4), min(H.shape[0], rows.max() + 5), max(0, cols.min() - 4), min(H.shape[1], cols.max() + 5)
    H = H[r0:r1, c0:c1]; nb = [float(box[0] + c0 * cs), float(box[1] + r0 * cs), float(box[0] + c1 * cs), float(box[1] + r1 * cs)]
    v = np.clip(np.round((H - H0) / q), 0, 255).astype(np.uint8); Image.fromarray(v, 'L').save(OUT / ('iles-h-%s.png' % name), optimize=True)
    pw, ph = int(round((nb[2] - nb[0]) * ppm)), int(round((nb[3] - nb[1]) * ppm)); s = min(1.0, 2048 / max(pw, ph))
    img = get(ortho, nb, pw, ph, 'image/jpeg').resize((int(pw * s), int(ph * s)), Image.LANCZOS)
    if coast:                                               # the sea one colour: land cells grown by two (cliffs take the rock above them)
        from scipy import ndimage as ndi; L = ndi.binary_dilation(H > H0 + 0.01, iterations=2)
        M = Image.fromarray((L * 255).astype(np.uint8)).resize(img.size, Image.BILINEAR); img = Image.composite(img, Image.new('RGB', img.size, (24, 44, 58)), M)
    img.save(OUT / ('iles-%s.webp' % name), quality=80, method=6)
    print('  %s: %dx%d cells, %d land, top %.1f m, photo %dx%d' % (name, H.shape[1], H.shape[0], int((H > H0 + 0.01).sum()), float(H.max()), img.size[0], img.size[1]))
    return {'box': [round(x, 1) for x in nb], 'cs': cs, 'nx': int(H.shape[1]), 'nz': int(H.shape[0]), 'h0': H0, 'q': q}

IF_BOX = [-4350, 2050, -4070, 2230]
GRIDS = {'frioul': lambda: grid('frioul', [-8300, 400, -3900, 5050], 6, 2, 0.4, 0.5, hole=IF_BOX),
         'if': lambda: grid('if', IF_BOX, 2, 0.5, 0.25, 2.5, castle=IF_CASTLE),
         # the calanques' islands (frame metres, boxes round their BD TOPO outlines and a margin)
         'tiboulen': lambda: grid('tiboulen', [-4140, 9280, -3770, 9570], 2, 1, 0.2, 1.5, coast=True, ortho=ORTHO23),
         'maire': lambda: grid('maire', [-3850, 9400, -2780, 10230], 4, 1, 0.6, 1.0, coast=True, ortho=ORTHO23),
         'jarre': lambda: grid('jarre', [-1650, 10700, -160, 11640], 4, 1, 0.25, 1.0, coast=True, ortho=ORTHO23, cut=[-1385, 10860, -1325, 10935, 4.0]),
         'plane': lambda: grid('plane', [520, 11850, 1480, 12600], 4, 1, 0.2, 0.8, coast=True, ortho=ORTHO23),
         'riou': lambda: grid('riou', [-360, 12940, 2420, 14260], 4, 1, 0.8, 0.7, coast=True, ortho=ORTHO23)}
want = sys.argv[2:] or list(GRIDS)
meta = json.loads((OUT / 'iles.json').read_text()) if (OUT / 'iles.json').exists() and sys.argv[2:] else {}
meta.update({'src': 'IGN Géoplateforme (LiDAR HD MNS/MNT, BD ORTHO, BD TOPO), Licence Ouverte 2.0', 'castle': IF_CASTLE})
for k in want: meta[k] = GRIDS[k]()
(OUT / 'iles.json').write_text(json.dumps(meta, ensure_ascii=False))
print('fetched %.1f MB' % (get.total / 1e6))
