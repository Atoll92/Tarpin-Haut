# A district without hand models of its own: buildings standing under a model of a neighbour are kept for collisions but not drawn.
# usage: landmarks_d.py <pack> <district dir> [osm way id ...]
import sys, os, json, gzip, struct, numpy as np, cv2
DD = sys.argv[2]; os.environ['GEO_CFG'] = DD + '/in/meta.json'; sys.path.insert(0, '/home/claude/pano_tools')
import geo, city
pack = sys.argv[1]; head, part, B, _ = city.load(pack); B0 = json.load(open(DD + '/out/buildings.json')); E = {(e['type'], e['id']): e for e in json.load(open(DD + '/osm/osm.json'))['elements']}; hide = []
for wid in sys.argv[3:]:
    e = E.get(('way', int(wid)))
    if not e: continue
    P = np.array([geo.l93(g['lon'], g['lat']) for g in e['geometry']], np.float32).reshape(-1, 1, 2)
    for i, b in enumerate(B0):
        r = np.array(b['rings'][0])[:, :2]
        if np.mean([cv2.pointPolygonTest(P, (float(x), float(y)), False) >= 0 for x, y in r]) >= 0.3: hide.append(i)
head['landmarks'] = dict(models=[], hide=sorted(set(hide)), open=[], water=round(0.0 - head['alt0'], 2)); print("hidden under the models of a neighbour", hide)
blobs = [(k_, part[k_]) for k_, _, _ in head['index']]; head['index'] = []; off = 0
for k_, v_ in blobs: head['index'].append([k_, off, len(v_)]); off += len(v_)
hj = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); open(pack, 'wb').write(gzip.compress(struct.pack('<I', len(hj)) + hj + b''.join(v_ for _, v_ in blobs), 9, mtime=0)); print('pack written')
