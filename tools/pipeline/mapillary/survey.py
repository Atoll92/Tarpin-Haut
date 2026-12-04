# Census of Mapillary images over districts of Marseille global (Graph API /images with bbox), 4 December 2026.
# usage: survey.py <repo> <out dir> <level id>...   writes <out>/<level>.json (every image's fields, no URL) and prints a table.
# Tiles of 0.004 degrees, cut in four where an answer is full (limit 2000). Only images whose position lies inside the district's square count.
import sys, os, json, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mly
FIELDS = 'id,computed_geometry,geometry,captured_at,camera_type,is_pano,compass_angle,computed_compass_angle,creator,make,model,sequence,width,height'
repo, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)


def tile(b, acc, depth=0):
    r = mly.graph('images', fields=FIELDS, bbox='%.6f,%.6f,%.6f,%.6f' % b, limit=2000)['data']
    if len(r) >= 2000 and depth < 6:
        x0, y0, x1, y1 = b; xm, ym = (x0 + x1) / 2, (y0 + y1) / 2
        for q in ((x0, y0, xm, ym), (xm, y0, x1, ym), (x0, ym, xm, y1), (xm, ym, x1, y1)): tile(q, acc, depth + 1)
        return
    for i in r: acc[i['id']] = i


for lid in sys.argv[3:]:
    cx, cy, half, H = mly.frame(os.path.join(repo, 'levels', lid))
    corners = [mly.l93_inv(cx + sx * half, cy + sy * half) for sx in (-1, 1) for sy in (-1, 1)]
    lo0, la0 = min(c[0] for c in corners), min(c[1] for c in corners); lo1, la1 = max(c[0] for c in corners), max(c[1] for c in corners)
    acc = {}; S = 0.004; lo = lo0
    while lo < lo1:
        la = la0
        while la < la1:
            tile((lo, la, min(lo + S, lo1), min(la + S, la1)), acc); la += S
        lo += S
    inside = {}
    for k, i in acc.items():
        g = (i.get('computed_geometry') or i.get('geometry'))['coordinates']; x, y = mly.l93(*g)
        if abs(x - cx) <= half and abs(y - cy) <= half: inside[k] = i
    json.dump({'level': lid, 'name': H.get('name'), 'centre': [cx, cy], 'half': half, 'bbox': [lo0, la0, lo1, la1], 'items': list(inside.values())}, open(os.path.join(out, lid + '.json'), 'w'))
    pano = [i for i in inside.values() if i.get('is_pano')]; flat = [i for i in inside.values() if not i.get('is_pano')]
    cams = collections.Counter('%s %s' % (i.get('make') or '?', i.get('model') or '?') for i in pano)
    users = collections.Counter((i.get('creator') or {}).get('username', '?') for i in pano)
    years = collections.Counter(str(__import__('datetime').datetime.utcfromtimestamp(i['captured_at'] / 1000).year) for i in pano)
    fu = collections.Counter((i.get('creator') or {}).get('username', '?') for i in flat)
    print('%s | %s | 360: %d | flat: %d | 360 cameras %s | 360 users %s | 360 years %s | flat users %s' % (lid, H.get('name'), len(pano), len(flat), dict(cams.most_common(5)), dict(users.most_common(5)), dict(sorted(years.items())), dict(fu.most_common(5))), flush=True)
