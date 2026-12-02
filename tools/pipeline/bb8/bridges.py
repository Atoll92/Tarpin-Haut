# Road bridges: the LiDAR ground model leaves them out (the ground is what lies under the deck), so the road would dive into the gap.
# Under each bridge of OpenStreetMap the ground is raised to the deck (a filled viaduct: one can drive over it, not fly under it). usage: bridges.py <district dir> <osm.json>
import sys, os, json, numpy as np, cv2
ddir, osm = sys.argv[1], sys.argv[2]; os.environ['GEO_CFG'] = ddir + '/in/meta.json'; sys.path.insert(0, '/home/claude/pano_tools')
import geo
from scipy import ndimage as ndi
M = json.load(open(ddir + '/in/meta.json')); HF = float(M['half']); N5 = int(HF * 4); AG = 3; N = N5 // AG
mnt = np.load(ddir + '/in/mnt50.npy'); mns = np.load(ddir + '/in/mns50.npy'); mask = np.zeros((N5, N5), np.uint8); n = 0
for e in json.load(open(osm))['elements']:
    t = e.get('tags') or {}
    if e['type'] != 'way' or t.get('bridge') in (None, 'no') or 'highway' not in t or t.get('highway') in ('footway', 'steps', 'path', 'cycleway', 'pedestrian') or 'geometry' not in e: continue
    P = np.array([geo.l93(g['lon'], g['lat']) for g in e['geometry']])
    if P[:, 0].max() < -HF or P[:, 0].min() > HF or P[:, 1].max() < -HF or P[:, 1].min() > HF: continue
    w = float(t.get('width') or (3.2 * float(t.get('lanes') or 2) + 3.0)); px = np.round(np.stack([(P[:, 0] + HF) / 0.5, (HF - P[:, 1]) / 0.5], 1)).astype(np.int32)
    cv2.polylines(mask, [px], False, 1, max(3, int(round(w / 0.5)))); n += 1; print('bridge', e['id'], t.get('name'), t.get('highway'), 'width', w, 'len', round(float(np.hypot(*np.diff(P, axis=0).T).sum())), 'at', P.mean(0).round(0))
m = mask > 0
if m.any():
    deck = ndi.median_filter(mns, 9); lift = m & (deck - mnt > 1.5) & (deck - mnt < 40); mnt2 = mnt.copy(); mnt2[lift] = deck[lift]; mns2 = np.maximum(mns, mnt2); print('cells raised', int(lift.sum()), 'max lift', float((mnt2 - mnt).max()))
    np.save(ddir + '/in/mnt50.npy', mnt2); mnt2.astype('<f4').tofile(ddir + '/in50/mnt.f32'); mnt2.reshape(N, AG, N, AG).mean((1, 3)).astype('<f4').tofile(ddir + '/in/mnt.f32')
    np.save(ddir + '/in/mns50.npy', mns2); mns2.astype('<f4').tofile(ddir + '/in50/mns.f32'); mns2.reshape(N, AG, N, AG).max((1, 3)).astype('<f4').tofile(ddir + '/in/mns.f32')
print('bridges', n)
