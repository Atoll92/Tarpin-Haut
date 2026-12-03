#!/usr/bin/env python3
"""What the open sources hold in each box of districts.json, counted, never kept whole (3 December 2026).
  python3 survey.py <out dir> [id …]      -> <out dir>/<key>.json (a few KB each)
Per district:
  - OpenStreetMap (Overpass, ODbL): trails (path, footway, track, steps, bridleway: count, km, sac_scale), roads with their names and
    access tags, barriers, bus stops, named places (bays, beaches, capes, peaks, cols, localities, islets), buildings, cliffs (km), climbing
    sites, caves, maritime features (seamark areas, protected areas, harbours, piers). Geometry is read for lengths and dropped.
  - IGN BD TOPO (WFS, Licence Ouverte 2.0): buildings by nature and usage, small ones (cabanons) and heights.
  - Panoramax (api.panoramax.xyz, the federated catalogue): pictures in the box, cut in four wherever an answer is full; counted by camera,
    360° or not, licence and year. Nothing is downloaded but the search answers.
  - LiDAR HD ground model (WMS-R, Licence Ouverte 2.0) at RES m (default 2): share of the land steeper than 60° and 45°, highest point,
    cells at sea standing over 5 m (made-up heights), cells without data. Land is the commune's polygon (limite-communale.json).
    The grid is deleted after use."""
import sys, os, json, math, subprocess, time, collections, tempfile
import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
HERE = os.path.dirname(os.path.abspath(__file__)); CX, CY = 893107.82, 6247205.64
OUT = sys.argv[1]; ONLY = sys.argv[2:]; RES = float(os.environ.get('RES', '2'))
M = json.load(open(os.path.join(HERE, 'districts.json'))); LIM = json.load(open(os.path.join(HERE, 'limite-communale.json')))
TL = Transformer.from_crs(2154, 4326, always_xy=True); TW = Transformer.from_crs(4326, 2154, always_xy=True)
UA = 'tarpin-haut-pipeline'; FETCHED = collections.Counter()
def curl(args, what):
    for t in range(6):
        r = subprocess.run(['curl', '-sf', '--max-time', '240', '-A', UA] + args, capture_output=True)
        if r.returncode == 0 and r.stdout: FETCHED[what] += len(r.stdout); return r.stdout
        time.sleep(4 * (t + 1))
    raise RuntimeError('failed %s %s' % (what, args[-1][:120]))
def lonlat_box(b, m=0):
    a = TL.transform(CX + b[0] - m, CY - b[3] - m); c = TL.transform(CX + b[2] + m, CY - b[1] + m)
    return a[0], a[1], c[0], c[1]
def game(lon, lat): X, Y = TW.transform(lon, lat); return X - CX, CY - Y
def inbox(x, z, b): return b[0] <= x < b[2] and b[1] <= z < b[3]
OVERPASS = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
def overpass(q):
    for t in range(9):
        u = OVERPASS[t % len(OVERPASS)]
        r = subprocess.run(['curl', '-s', '--max-time', '200', '-A', UA, '--data-urlencode', 'data=' + q, u], capture_output=True)
        if r.returncode == 0 and r.stdout.lstrip().startswith(b'{'):
            try: j = json.loads(r.stdout); FETCHED['osm'] += len(r.stdout); return j
            except ValueError: pass
        time.sleep(5 * (t + 1))
    raise RuntimeError('overpass failed')
def seglen(g):
    pts = [game(p['lon'], p['lat']) for p in g]; return pts, sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:]))
def inlen(pts, b):
    return sum(math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip(pts, pts[1:]) if inbox((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, b))
def osm(b):
    w, s, e, n = lonlat_box(b); bb = '%.6f,%.6f,%.6f,%.6f' % (s, w, n, e)
    q = ('[out:json][timeout:180];('
         'way["highway"](%s);way["natural"~"cliff|beach|bay|cape|coastline"](%s);way["building"](%s);way["climbing"](%s);'
         'way["seamark:type"](%s);relation["seamark:type"](%s);way["boundary"~"protected_area|national_park"](%s);'
         'relation["boundary"~"protected_area|national_park"](%s);way["man_made"~"pier|breakwater|groyne"](%s);way["leisure"~"marina|slipway"](%s);'
         'way["harbour"](%s);way["landuse"="harbour"](%s);way["military"](%s);way["historic"](%s);'
         'node["name"](%s);node["barrier"](%s);node["highway"="bus_stop"](%s);node["climbing"](%s);node["natural"="cave_entrance"](%s);'
         'node["seamark:type"](%s););out tags geom;') % ((bb,) * 20)
    j = overpass(q); R = collections.defaultdict(lambda: collections.Counter()); names = []; roads = collections.defaultdict(float)
    trails = collections.Counter(); tkm = collections.Counter(); sac = collections.Counter(); cliffkm = 0.0; bld = collections.Counter(); sea = []
    acc = collections.Counter(); seen_rel = set()
    for el in j['elements']:
        t = el.get('tags', {})
        if el['type'] == 'node':
            x, z = game(el['lon'], el['lat'])
            if not inbox(x, z, b): continue
            if 'barrier' in t: R['barrier'][t['barrier']] += 1
            if t.get('highway') == 'bus_stop': R['bus_stop'][t.get('name', '?')] += 1
            if 'climbing' in t or t.get('sport') == 'climbing': R['climbing']['nodes'] += 1
            if t.get('natural') == 'cave_entrance': R['caves']['n'] += 1
            if 'seamark:type' in t: R['seamark_nodes'][t['seamark:type']] += 1
            k = t.get('natural') or t.get('place') or t.get('tourism') or t.get('amenity') or t.get('historic') or t.get('man_made') or t.get('leisure') or t.get('highway') or t.get('sport') or ''
            if 'name' in t and k not in ('bus_stop', 'cave_entrance', 'climbing', '') and t.get('climbing') is None:
                names.append([round(x), round(z), k, t['name'], t.get('ele', '')])
            continue
        if el['type'] == 'relation':
            if el['id'] in seen_rel: continue
            seen_rel.add(el['id']); kind = t.get('seamark:type') or t.get('boundary')
            sea.append(dict(osm='relation/%d' % el['id'], kind=kind, name=t.get('name', ''), restriction=t.get('seamark:restricted_area:restriction', ''), category=t.get('seamark:restricted_area:category', '')))
            continue
        g = el.get('geometry') or []
        if len(g) < 2: continue
        pts, L = seglen(g); Lin = inlen(pts, b)
        if Lin <= 0 and not any(inbox(p[0], p[1], b) for p in pts): continue
        hw = t.get('highway')
        if hw in ('path', 'footway', 'track', 'steps', 'bridleway', 'cycleway'):
            trails[hw] += 1; tkm[hw] += Lin / 1000; sac[t.get('sac_scale', '-')] += Lin / 1000
        elif hw:
            roads[(t.get('name') or '(sans nom)', hw)] += Lin
            a = t.get('motor_vehicle') or t.get('access') or t.get('motorcar')
            if a: acc['%s %s=%s' % (t.get('name', '(sans nom)'), 'access', a)] += 1
        if t.get('natural') == 'cliff': cliffkm += Lin / 1000
        if 'building' in t: bld[t['building']] += 1
        if 'climbing' in t: R['climbing']['ways'] += 1
        if any(k in t for k in ('seamark:type',)) or t.get('boundary') in ('protected_area', 'national_park'):
            sea.append(dict(osm='way/%d' % el['id'], kind=t.get('seamark:type') or t.get('boundary'), name=t.get('name', ''), restriction=t.get('seamark:restricted_area:restriction', ''), category=t.get('seamark:restricted_area:category', '')))
        if t.get('man_made') in ('pier', 'breakwater', 'groyne') or t.get('leisure') in ('marina', 'slipway') or 'harbour' in t or t.get('landuse') == 'harbour':
            R['port'][t.get('man_made') or t.get('leisure') or 'harbour'] += 1
        if 'military' in t or 'historic' in t:
            R['vestiges'][(t.get('historic') or t.get('military')) + (' · ' + t['name'] if 'name' in t else '')] += 1
        if t.get('natural') in ('beach', 'bay', 'cape') and 'name' in t:
            c = pts[len(pts) // 2]; names.append([round(c[0]), round(c[1]), t['natural'], t['name'], ''])
    names = sorted({(n[3], n[2]): n for n in names}.values(), key=lambda n: (n[2], n[0]))
    return dict(trails=dict(count=dict(trails), km={k: round(v, 2) for k, v in tkm.items()}, km_total=round(sum(tkm.values()), 2), sac_scale_km={k: round(v, 2) for k, v in sac.most_common()}),
                roads=[dict(name=k[0], highway=k[1], m=round(v)) for k, v in sorted(roads.items(), key=lambda kv: -kv[1]) if v >= 30][:40], access=dict(acc),
                cliffs_km=round(cliffkm, 2), buildings_osm=dict(bld.most_common()), names=names, maritime=sea,
                **{k: dict(v) for k, v in R.items()})
def bdtopo(b):
    X0, Y0, X1, Y1 = CX + b[0], CY - b[3], CX + b[2], CY - b[1]; feats, start = [], 0
    while True:
        u = ('https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:batiment&SRSNAME=EPSG:2154'
             '&BBOX=%.1f,%.1f,%.1f,%.1f,EPSG:2154&OUTPUTFORMAT=application/json&COUNT=4000&STARTINDEX=%d&PROPERTYNAME=nature,usage_1,hauteur,geometrie') % (X0, Y0, X1, Y1, start)
        j = json.loads(curl([u], 'bdtopo')); feats += j['features']
        if len(j['features']) < 4000: break
        start += 4000
    nat, use, small, h, area = collections.Counter(), collections.Counter(), 0, [], []
    for f in feats:
        p = f['properties']; nat[p.get('nature') or '-'] += 1; use[p.get('usage_1') or '-'] += 1
        R = f['geometry']['coordinates'][0][0] if f['geometry']['type'] == 'MultiPolygon' else f['geometry']['coordinates'][0]
        a = abs(sum(R[i][0] * R[i - 1][1] - R[i - 1][0] * R[i][1] for i in range(len(R)))) / 2; area.append(a)
        if a < 60: small += 1
        if p.get('hauteur'): h.append(p['hauteur'])
    return dict(count=len(feats), nature=dict(nat.most_common()), usage=dict(use.most_common()), under_60m2=small,
                median_m2=round(float(np.median(area)), 1) if area else 0, height_median=round(float(np.median(h)), 1) if h else None, height_max=max(h) if h else None)
def panoramax(b):
    w, s, e, n = lonlat_box(b); todo = [(w, s, e, n)]; items = {}; calls = 0
    while todo:
        q = todo.pop(); calls += 1
        j = json.loads(curl(['https://api.panoramax.xyz/api/search?limit=1000&bbox=%.6f,%.6f,%.6f,%.6f' % q], 'panoramax'))
        if len(j.get('features', [])) >= 1000 and q[2] - q[0] > 2e-5:
            mx, my = (q[0] + q[2]) / 2, (q[1] + q[3]) / 2; todo += [(q[0], q[1], mx, my), (mx, q[1], q[2], my), (q[0], my, mx, q[3]), (mx, my, q[2], q[3])]; continue
        for f in j.get('features', []):
            x, z = game(*f['geometry']['coordinates'][:2])
            if inbox(x, z, b): items[f['id']] = f
    cam, pano, lic, year, prod = collections.Counter(), 0, collections.Counter(), collections.Counter(), collections.Counter()
    for f in items.values():
        p = f['properties']; io = p.get('pers:interior_orientation') or {}
        cam[(io.get('camera_manufacturer') or '') + ' ' + (io.get('camera_model') or '?')] += 1
        if io.get('field_of_view') == 360: pano += 1
        lic[p.get('license') or '?'] += 1; year[(p.get('datetime') or '????')[:4]] += 1; prod[p.get('geovisio:producer') or '?'] += 1
    return dict(pictures=len(items), panoramas_360=pano, cameras=dict(cam.most_common(8)), licences=dict(lic), years=dict(sorted(year.items())), producers=dict(prod.most_common(6)), search_calls=calls)
def relief(b):
    W, H = round((b[2] - b[0]) / RES), round((b[3] - b[1]) / RES); a = np.zeros((H, W), '<f4'); T = 1600
    for ty in range(0, H, T):
        for tx in range(0, W, T):
            w, h = min(T, W - tx), min(T, H - ty); X0 = CX + b[0] + tx * RES; Y1 = CY - (b[1] + ty * RES)
            u = ('https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93'
                 '&STYLES=&CRS=EPSG:2154&BBOX=%.2f,%.2f,%.2f,%.2f&WIDTH=%d&HEIGHT=%d&FORMAT=image%%2Fx-bil%%3Bbits%%3D32') % (X0, Y1 - h * RES, X0 + w * RES, Y1, w, h)
            raw = curl([u], 'lidar'); assert len(raw) == 4 * w * h, len(raw); a[ty:ty + h, tx:tx + w] = np.frombuffer(raw, '<f4').reshape(h, w)
    nod = (a < -1000) | ~np.isfinite(a); a[nod] = 0
    im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
    for Rg in LIM['marseille']: d.polygon([((x - b[0]) / RES, (z - b[1]) / RES) for x, z in Rg], fill=1)
    land = np.array(im).astype(bool)
    gy, gx = np.gradient(a.astype(np.float64), RES); sl = np.degrees(np.arctan(np.hypot(gx, gy)))
    L = land & ~nod; nl = max(1, int(L.sum()))
    seafake = (~land) & (a > 5) & ~nod
    r = dict(res_m=RES, land_km2=round(L.sum() * RES * RES / 1e6, 3), land_share=round(float(land.mean()), 3), steeper_60=round(float((sl[L] > 60).sum() / nl), 4), steeper_45=round(float((sl[L] > 45).sum() / nl), 4),
             top_m=round(float(a[L].max()), 1) if L.any() else None, mean_land_m=round(float(a[L].mean()), 1) if L.any() else None, nodata_share=round(float(nod.mean()), 4),
             sea_over_5m_ha=round(float(seafake.sum()) * RES * RES / 1e4, 1), sea_over_5m_max=round(float(a[seafake].max()), 1) if seafake.any() else 0)
    del a, sl, gx, gy; return r
os.makedirs(OUT, exist_ok=True)
for D in M['districts'] + [dict(id=x['id'], key=x['id'][7:], box=x['box'], name=x['name']) for x in M['built'] if x['id'] in ('global-cal0', 'global-cal1')]:
    if ONLY and D['id'] not in ONLY and D['key'] not in ONLY: continue
    f = os.path.join(OUT, D['key'] + '.json'); res = json.load(open(f)) if os.path.exists(f) else {}
    res.update(id=D['id'], name=D['name'], box=D['box'])
    for k, fn in (('osm', osm), ('bdtopo', bdtopo), ('panoramax', panoramax), ('relief', relief)):
        if k in res and not os.environ.get('AGAIN'): continue
        t0 = time.time(); res[k] = fn(D['box']); json.dump(res, open(f, 'w'), ensure_ascii=False, indent=1)
        print(D['key'], k, '%.0fs' % (time.time() - t0), {a: round(v / 1e6, 2) for a, v in FETCHED.items()}, flush=True)
json.dump({k: v for k, v in FETCHED.items()}, open(os.path.join(OUT, '_fetched_bytes_last_run.json'), 'w'))
print('fetched (MB):', {a: round(v / 1e6, 2) for a, v in FETCHED.items()})
