#!/usr/bin/env python3
"""« Secours en calanques » (game-src/55-secours.js): where the hikers in trouble can be, from the packs themselves.

  python3 tools/pipeline/secours/mksecours.py <repo> [--png <folder>]

Reads the packs of the nature districts that have trails (levels/<id>/sentiers.json: OpenStreetMap paths, ODbL) and writes
levels/global/secours.json: spots on a trail, on open ground (no building, no pine over the winch), not themselves on a slope a
figure could not stand on, ranked by how hard they are to reach: relief within 40 m (cliffs), share of ground steeper than 50° within
30 m, distance to the nearest road, altitude. Nothing is fetched: the heights are the packs' own ground and surface grids (IGN LiDAR HD),
so a spot's height is the one the game gives the ground there.
Coordinates: metres in the frame of Marseille global (x east, z south), y = altitude over the game's zero (metres; game units × 4).
Needs numpy and scipy. --png writes a control picture a district (the pack's photograph with the spots numbered)."""
import sys, os, json, gzip, struct, io, math
import numpy as np
from scipy import ndimage as ndi

REPO = sys.argv[1]; PNG = sys.argv[sys.argv.index('--png') + 1] if '--png' in sys.argv else None
DISTS = ['global-cal1', 'global-cal2']; ROADS_FROM = ['global-cal0', 'global-cal1', 'global-cal2']
STEP, MARGIN, APART, PER = 20.0, 70.0, 230.0, 14

def load(lid):
    d = os.path.join(REPO, 'levels', lid); p = os.path.join(d, 'city.pack')
    if os.path.exists(p): gz = open(p, 'rb').read()
    else: gz = b''.join(open(os.path.join(d, q['file']), 'rb').read() for q in json.load(open(p + '.parts.json'))['parts'])
    raw = gzip.decompress(gz); hl = struct.unpack('<I', raw[:4])[0]; head = json.loads(raw[4:4 + hl])
    return head, {k: raw[4 + hl + off:4 + hl + off + ln] for k, off, ln in head['index']}

packs = {lid: load(lid) for lid in sorted(set(DISTS + ROADS_FROM))}
def origin(h): o = h['district']['off']; return o[0], -o[1]                 # the frame centre in world metres (x east, z south)
roads = []                                                                  # road points, world metres
for lid in ROADS_FROM:
    h, _ = packs[lid]; ox, oz = origin(h)
    for r in h.get('roads') or []:
        P = r['pts']
        for a, b in zip(P, P[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1]) * h['S']; k = max(1, int(L / 10))
            for s in range(k + 1): roads.append((ox + (a[0] + (b[0] - a[0]) * s / k) * h['S'], oz + (a[1] + (b[1] - a[1]) * s / k) * h['S']))
roads = np.array(roads); print('road points', len(roads))

out = {'src': 'Sites : sentiers © les contributeurs d\'OpenStreetMap (ODbL) ; relief : IGN LiDAR HD (Licence Ouverte 2.0), lus dans les packs du jeu. tools/pipeline/secours/mksecours.py',
       'sites': []}
for lid in DISTS:
    h, p = packs[lid]; n, cs, half, S = h['n'], h['cs'], h['half'], h['S']; ox, oz = origin(h)
    dtm = np.frombuffer(p['dtm'], '<u2').reshape(n, n).astype(np.float32) / 100 + h['zmin']; dsm = np.frombuffer(p['dsm'], '<u2').reshape(n, n).astype(np.float32) / 100 + h['zmin']
    ids = np.frombuffer(p['ids'], '<u2').reshape(n, n)
    gy, gx = np.gradient(dtm, cs); slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    k40 = int(40 / cs); relief = ndi.maximum_filter(dtm, 2 * k40 + 1) - ndi.minimum_filter(dtm, 2 * k40 + 1)
    steep = ndi.uniform_filter((slope > 50).astype(np.float32), 2 * int(30 / cs) + 1)
    built = ndi.maximum_filter((ids > 0).astype(np.uint8), 2 * int(8 / cs) + 1)
    canopy = ndi.maximum_filter(dsm - dtm, 2 * int(7 / cs) + 1)             # nothing over the winch within 7 m
    over = ndi.maximum_filter(dsm, 2 * int(15 / cs) + 1) - dtm              # the highest thing within 15 m, over the spot's ground
    flat = ndi.maximum_filter(slope, 5)                                     # the spot itself: 3 m round it
    b = [v * S for v in h['box']]                                           # data box, local metres
    sent = json.load(open(os.path.join(REPO, 'levels', lid, 'sentiers.json')))
    cand = []
    for w in sent['w']:
        pts = list(zip(w[1::2], w[2::2])); carry = 0.0
        for a, c in zip(pts, pts[1:]):
            L = math.hypot(c[0] - a[0], c[1] - a[1]); t = STEP - carry
            while t < L:
                x = a[0] + (c[0] - a[0]) * t / L; z = a[1] + (c[1] - a[1]) * t / L; t += STEP
                if not (b[0] + MARGIN < x < b[2] - MARGIN and b[1] + MARGIN < z < b[3] - MARGIN): continue
                ci, ri = int((x + half) / cs), int((z + half) / cs); alt = float(dtm[ri, ci])
                if alt < 8 or built[ri, ci] or canopy[ri, ci] > 1.5 or over[ri, ci] > 9 or flat[ri, ci] > 30: continue
                wx, wz = ox + x, oz + z; rd = float(np.sqrt(((roads - (wx, wz)) ** 2).sum(1).min())) if len(roads) else 2000.0
                if rd < 120: continue
                sc = float(relief[ri, ci]) + 100 * float(steep[ri, ci]) + min(rd, 900) / 9 + alt / 5 + (0 if w[0] == 0 else -25)
                cand.append((sc, wx, wz, alt, float(relief[ri, ci]), float(steep[ri, ci]), rd, w[0]))
            carry = (carry + L) % STEP
    cand.sort(reverse=True); keep = []
    # the hardest spots first, well apart; then a few easier ones (lower third) so that a first victim is not a cliff
    def take(pool, nmax):
        for c in pool:
            if len([1 for q in keep if q[0] == lid]) >= nmax: break
            if all(math.hypot(c[1] - q[1][1], c[2] - q[1][2]) > APART for q in keep): keep.append((lid, c))
    take(cand, PER - 4); take(cand[len(cand) * 2 // 3:], PER)
    print(lid, 'candidates', len(cand), 'kept', len([1 for q in keep if q[0] == lid]))
    for _, c in keep:
        out['sites'].append({'x': round(c[1], 1), 'z': round(c[2], 1), 'y': round(c[3] - h['alt0'], 2), 'd': lid, 'relief': round(c[4]), 'raide': round(c[5] * 100), 'route': round(c[6]), 's': round(c[0])})
    if PNG:
        from PIL import Image, ImageDraw
        im = Image.open(io.BytesIO(p['ortho'])).convert('RGB').resize((2048, 2048)); dr = ImageDraw.Draw(im); f = 2048 / (2 * half)
        for w in sent['w']: dr.line([((x + half) * f, (z + half) * f) for x, z in zip(w[1::2], w[2::2])], fill=(255, 240, 200), width=1)
        for i, (_, c) in enumerate(keep):
            x, y = (c[1] - ox + half) * f, (c[2] - oz + half) * f; dr.ellipse([x - 6, y - 6, x + 6, y + 6], outline=(255, 60, 30), width=3); dr.text((x + 8, y - 6), '%d s%d' % (i, c[0]), fill=(255, 255, 0))
        im.save(os.path.join(PNG, 'secours-%s.jpg' % lid), quality=85)
S_ = sorted(s['s'] for s in out['sites'])
for s in out['sites']: s['n'] = 1 + (s['s'] > S_[len(S_) // 3]) + (s['s'] > S_[len(S_) * 2 // 3]); del s['s']       # 1 easy, 2, 3 hard
json.dump(out, open(os.path.join(REPO, 'levels', 'global', 'secours.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('sites', len(out['sites']), 'bytes', os.path.getsize(os.path.join(REPO, 'levels', 'global', 'secours.json')))
for s in out['sites']: print(s)
