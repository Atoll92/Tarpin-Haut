# The restaurants, snack bars, cafes and bakeries of the level (OpenStreetMap), for the delivery mode: head.restos = [x, z, kind, name] in metres (z south).
import sys, os, json, gzip, struct
os.environ['GEO_CFG'] = os.environ.get('BB8_WORK', '/home/claude/bb8/a') + '/in/meta.json'; sys.path.insert(0, os.environ.get('PANO_TOOLS', '/home/claude/pano_tools'))
import geo, city
pack = sys.argv[1]; head, part, B, _ = city.load(pack); meta = json.load(open(os.environ.get('BB8_WORK', '/home/claude/bb8/a') + '/in/meta.json')); D = meta['data']; AXS = meta.get('annex') or []
KIND = {'restaurant': 0, 'fast_food': 1, 'cafe': 2, 'bar': 3, 'pub': 4, 'ice_cream': 5, 'bakery': 6, 'pastry': 7}
def ind(x, y, m=6): return (D[0] + m < x < D[2] - m and D[1] + m < y < D[3] - m) or any((AX[0] - 1 < x < AX[2] - m if AX[0] > 0 else AX[0] + m < x < AX[2] + 1) and AX[1] + m < y < AX[3] - m for AX in AXS)
out = []; seen = set()
for e in json.load(open(os.environ.get('BB8_WORK', '/home/claude/bb8/a') + '/osm/osm.json'))['elements']:      # the second file: everything OpenStreetMap has in the west annex
    t = e.get('tags') or {}; nm = ' '.join((t.get('name') or '').split())
    if not nm or len(nm) > 38 or e.get('lat') is None: continue
    x, y = geo.l93(e['lon'], e['lat']); k = KIND.get(t.get('amenity') or t.get('shop'))
    if k is None or not ind(x, y) or (nm.lower(), round(x / 15), round(y / 15)) in seen: continue
    seen.add((nm.lower(), round(x / 15), round(y / 15))); out.append([round(x, 1), round(-y, 1), k, nm])
head['restos'] = out; print('restos', len(out), 'by kind', {k: sum(1 for o in out if o[2] == v) for k, v in KIND.items()})
blobs = [(k_, part[k_]) for k_, _, _ in head['index']]; head['index'] = []; off = 0
for k_, v in blobs: head['index'].append([k_, off, len(v)]); off += len(v)
hj = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); open(pack, 'wb').write(gzip.compress(struct.pack('<I', len(hj)) + hj + b''.join(v for _, v in blobs), 9, mtime=0)); print('pack written')
