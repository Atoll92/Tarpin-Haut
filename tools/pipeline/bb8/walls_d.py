# Ramparts: where the ground of a fort drops by several metres within a few (the LiDAR ground model keeps the terraces and the foot, the game's 1.5 m grid turns
# the wall between them into a ramp of smeared aerial photo), the line of the wall is traced and stored with its foot and top levels; the game builds battered
# stone walls on it. head.walls = [[closed, [x, z, bottom, top], ...], ...] in metres (z south, heights above alt0).
import sys, os, json, gzip, struct, numpy as np, cv2
DD = sys.argv[2]; os.environ['GEO_CFG'] = DD + '/in/meta.json'; sys.path.insert(0, os.environ.get('PANO_TOOLS', '/home/claude/pano_tools'))
import geo, city
from scipy import ndimage as ndi
pack = sys.argv[1]; head, part, B, _ = city.load(pack); alt0 = head['alt0']; HF = float(head['half']); n5 = int(HF * 4); META = json.load(open(DD + '/in/meta.json')); DATA = META['data']
mnt = np.load(DD + '/in/mnt50.npy'); st = np.load(DD + '/out/stage1.npz'); ids = st['ids']
E = json.load(open(DD + '/osm/osm.json'))['elements']
def ring(e):
    if e['type'] == 'way': return [np.array([geo.l93(g['lon'], g['lat']) for g in e['geometry']])]
    return [np.array([geo.l93(g['lon'], g['lat']) for g in m['geometry']]) for m in e.get('members', []) if 'geometry' in m and m.get('role') == 'outer']
# region: within 16 m of a road (retaining walls, sea walls, filled bridges), inside the data rectangle; the wild rocks of the shore are left as they are
c0, c1, r0, r1 = int((DATA[0] + HF) / 0.5), int((DATA[2] + HF) / 0.5), int((HF - DATA[3]) / 0.5), int((HF - DATA[1]) / 0.5); Hh = mnt[r0:r1, c0:c1].astype(np.float32); h, w = Hh.shape; reg = np.zeros((h, w), np.uint8)
for e in E:
    t_ = e.get('tags') or {}
    if e['type'] != 'way' or 'highway' not in t_ or t_['highway'] in ('footway', 'steps', 'path', 'cycleway') or 'geometry' not in e: continue
    p = np.array([geo.l93(g['lon'], g['lat']) for g in e['geometry']]); cv2.polylines(reg, [np.round(np.stack([(p[:, 0] + HF) / 0.5 - c0, (HF - p[:, 1]) / 0.5 - r0], 1)).astype(np.int32)], False, 1, 64)
reg = reg > 0
bld = cv2.resize((ids > 0).astype(np.uint8), (n5, n5), interpolation=cv2.INTER_NEAREST)[r0:r1, c0:c1] > 0; bld = cv2.dilate(bld.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
hi5 = ndi.maximum_filter(Hh, 7); lo5 = ndi.minimum_filter(Hh, 7); cliff = ((hi5 - lo5) > 3.2) & reg                 # a drop of more than 3.2 m within 3.5 m
cliff = ndi.binary_opening(cliff, iterations=1); lab, nl = ndi.label(ndi.binary_dilation(cliff, iterations=3)); sz = ndi.sum(np.ones_like(lab), lab, np.arange(1, nl + 1)); cliff &= np.isin(lab, 1 + np.nonzero(sz > 400)[0])
band = ndi.binary_dilation(cliff, iterations=4); hi = ndi.maximum_filter(Hh, 13); lo = ndi.minimum_filter(Hh, 13); up = ((Hh - lo) > (hi - lo) * 0.5) & band        # the upper half of each drop
TOP = ndi.maximum_filter(Hh, 11); BOT = ndi.minimum_filter(Hh, 13)
cs, _ = cv2.findContours(up.astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE); walls = []; tot = 0.0
for c in cs:
    c = c[:, 0, :]; ok = cliff[c[:, 1], c[:, 0]] & ~bld[c[:, 1], c[:, 0]]
    if ok.sum() < 12: continue
    runs = []                                                                                   # stretches of the outline that run along a drop
    if ok.all(): runs.append((c, True))
    else:
        k0 = int(np.argmin(ok)); cc = np.roll(c, -k0, 0); oo = np.roll(ok, -k0); i = 0
        while i < len(cc):
            if not oo[i]: i += 1; continue
            j = i
            while j < len(cc) and oo[j]: j += 1
            if j - i >= 12: runs.append((cc[i:j], False))
            i = j
    for pts, closed in runs:
        s = cv2.approxPolyDP(pts.reshape(-1, 1, 2).astype(np.int32), 1.6, closed)[:, 0, :]
        if len(s) < 2 or (closed and len(s) < 3): continue
        L = float(np.hypot(*np.diff(s.astype(float), axis=0).T).sum()) * 0.5
        if L < 6: continue
        out = []
        for px, py in s:
            t_ = float(TOP[py, px]); b_ = float(BOT[py, px])
            out.append([round((px + c0 + 0.5) * 0.5 - HF, 2), round(-(HF - (py + r0 + 0.5) * 0.5), 2), round(b_ - alt0, 2), round(t_ - alt0, 2)])
        # which side is low: the wall faces it. Outline of the upper half, as OpenCV returns it for an outer contour: stored as is, the game looks at the ground on both sides
        if max(o[3] - o[2] for o in out) < 3.5: continue
        walls.append([1 if closed else 0] + out); tot += L
head['walls'] = walls; print('walls', len(walls), 'length m', round(tot), 'vertices', sum(len(w_) - 1 for w_ in walls), 'height median', round(float(np.median([o[3] - o[2] for w_ in walls for o in w_[1:]])), 1))
dbg = np.dstack([np.clip((Hh + 2) * 5, 0, 255).astype(np.uint8)] * 3); dbg[cliff] = (0, 160, 255)
for w_ in walls: cv2.polylines(dbg, [np.array([[(o[0] + HF) / 0.5 - c0, (HF + o[1]) / 0.5 - r0] for o in w_[1:]], np.int32)], bool(w_[0]), (0, 255, 0), 1)
cv2.imwrite(DD + '/out/walls_view.png', dbg)
blobs = [(k_, part[k_]) for k_, _, _ in head['index']]; head['index'] = []; off = 0
for k_, v in blobs: head['index'].append([k_, off, len(v)]); off += len(v)
hj = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); open(pack, 'wb').write(gzip.compress(struct.pack('<I', len(hj)) + hj + b''.join(v for _, v in blobs), 9, mtime=0)); print('pack written')
