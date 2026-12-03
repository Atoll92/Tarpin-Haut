# A district without hand models of its own: buildings standing under a model of a neighbour are kept for collisions but not drawn.
# usage: landmarks_d.py <pack> <district dir> [osm way id ...]
import sys, os, json, gzip, struct, numpy as np, cv2
DD = sys.argv[2]; os.environ['GEO_CFG'] = DD + '/in/meta.json'; sys.path.insert(0, os.environ.get('PANO_TOOLS', '/home/claude/pano_tools'))
import geo, city
pack = sys.argv[1]; head, part, B, _ = city.load(pack); B0 = json.load(open(DD + '/out/buildings.json')); E = {(e['type'], e['id']): e for e in json.load(open(DD + '/osm/osm.json'))['elements']}; hide = []
for wid in sys.argv[3:]:
    e = E.get(('way', int(wid)))
    if not e: continue
    P = np.array([geo.l93(g['lon'], g['lat']) for g in e['geometry']], np.float32).reshape(-1, 1, 2)
    for i, b in enumerate(B0):
        r = np.array(b['rings'][0])[:, :2]
        if np.mean([cv2.pointPolygonTest(P, (float(x), float(y)), False) >= 0 for x, y in r]) >= 0.3: hide.append(i)
models = []; META = json.load(open(DD + '/in/meta.json')); DATA = META['data']; HF = float(head['half']); alt0 = head['alt0']
# the David of the Prado beaches (OSM node "Statue de David"): pedestal and figure heights from the LiDAR, facing the avenue du Prado (north-east); the trees the canopy search put on it go
for e in E.values():
    t = e.get('tags') or {}
    if e['type'] != 'node' or t.get('name') != 'Statue de David': continue
    x, y = geo.l93(e['lon'], e['lat'])
    if not (DATA[0] + 10 < x < DATA[2] - 10 and DATA[1] + 10 < y < DATA[3] - 10): continue
    mns = np.load(DD + '/in/mns50.npy', mmap_mode='r'); mnt = np.load(DD + '/in/mnt50.npy', mmap_mode='r'); r0, c0 = int((HF - y) / 0.5), int((x + HF) / 0.5); win = np.asarray(mns[r0 - 16:r0 + 17, c0 - 16:c0 + 17]); gw = np.asarray(mnt[r0 - 16:r0 + 17, c0 - 16:c0 + 17])
    i = np.unravel_index(np.argmax(win - gw), win.shape); px, py = x + (i[1] - 16) * 0.5, y - (i[0] - 16) * 0.5; g0 = float(np.median(gw)); tot = float(win[i]) - g0; print('david: osm', round(x, 1), round(y, 1), 'lidar peak', round(px, 1), round(py, 1), 'height', round(tot, 2), 'ground', round(g0, 2))
    if not 5 < tot < 16: px, py, tot = x, y, 10.2
    fig = 5.2 if tot > 8 else tot * 0.5; u = np.array([0.78, 0.63]); u /= np.hypot(*u)
    models.append(dict(type='david', x=round(px, 2), z=round(-py, 2), ax=[round(float(u[0]), 4), round(float(-u[1]), 4)], base=round(g0 - alt0, 2), top=round(g0 - alt0 + tot, 2), ped=round(tot - fig, 2), fig=round(fig, 2)))
    tr = np.frombuffer(part['trees'], '<f4').reshape(-1, 8); keep = np.hypot(tr[:, 0] - px, tr[:, 1] - py) > 6; print('trees removed at the statue', int((~keep).sum())); part['trees'] = tr[keep].astype('<f4').tobytes()
head['landmarks'] = dict(models=models, hide=sorted(set(hide)), open=[], water=round(0.0 - head['alt0'], 2)); print("hidden under the models of a neighbour", hide, 'models', models)
blobs = [(k_, part[k_]) for k_, _, _ in head['index']]; head['index'] = []; off = 0
for k_, v_ in blobs: head['index'].append([k_, off, len(v_)]); off += len(v_)
hj = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); open(pack, 'wb').write(gzip.compress(struct.pack('<I', len(hj)) + hj + b''.join(v_ for _, v_ in blobs), 9, mtime=0)); print('pack written')
