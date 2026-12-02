# Leave out the wall textures that show something else than a wall: foliage in front (gardens and pines of the Corniche, the Prado), the sea
# or the sky seen past the wall's end (a wall on the shore, a camera badly placed), all of which project.py takes for a front. Written for the
# districts textured from amateur panoramas on 2 December 2026 (Corniche, Catalans, Endoume, Prado beaches), where these were one stretch in three.
# usage: cull9.py <chunks.pkl> [<out.pkl>] [sheet.jpg]   (in place without <out.pkl>; a contact sheet of what was left out, to look at)
import sys, pickle, numpy as np, cv2
src = sys.argv[1]; dst = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2].endswith('.pkl') else src; sheet = next((a for a in sys.argv[2:] if a.endswith('.jpg')), None)
D = pickle.load(open(src, 'rb')); keep, drop = [], []
for c in D['chunks']:
    t = c['tex']; h = t.shape[0]; hsv = cv2.cvtColor(t, cv2.COLOR_BGR2HSV); H, S, V = [hsv[..., i].astype(np.float32) for i in range(3)]; b, g, r = [t[..., i].astype(np.float32) for i in range(3)]
    veg = ((g > r * 1.06) & (g > b * 1.12) & (S > 40)) | ((V < 70) & (g >= r) & (g >= b) & (S > 30))                  # leaves in sun and in shade
    blue = (H > 95) & (H < 125) & (S > 70) & (V > 70)                                                                   # sea and clear sky (walls here are not blue)
    lo = slice(h // 3, h)                                                                                               # the plain band put over the sky above a wall's top is not counted
    fv, fb = float(veg[lo].mean()), float(blue[lo].mean()); sharp = float(cv2.Laplacian(cv2.cvtColor(t[lo], cv2.COLOR_BGR2GRAY), cv2.CV_32F).var())
    c['cull'] = (round(fv, 2), round(fb, 2), round(sharp))
    dark = float(V[lo].mean()) < 30                                                                                     # nothing seen: a black texture
    (drop if fv > 0.3 or fb > 0.25 or dark or sharp < 4 else keep).append(c)                                           # blue up to a quarter: Marseille has blue fronts and murals
print('kept', len(keep), 'left out', len(drop), 'length kept m', round(sum(c['L'] for c in keep)))
if sheet and drop:
    tiles = [cv2.resize(c['tex'], (max(1, int(c['tex'].shape[1] * 160 / c['tex'].shape[0])), 160)) for c in drop[:40]]; rows, row, W = [], [], 0
    for t in tiles:
        if W + t.shape[1] > 1500 and row: rows.append(row); row, W = [], 0
        row.append(t); W += t.shape[1] + 4
    rows.append(row); img = np.full((len(rows) * 164, 1500, 3), 30, np.uint8)
    for i, rw in enumerate(rows):
        x = 0
        for t in rw: w = min(t.shape[1], 1500 - x); img[i * 164:i * 164 + 160, x:x + w] = t[:, :w]; x += w + 4
    cv2.imwrite(sheet, img)
D['chunks'] = keep; pickle.dump(D, open(dst, 'wb'), protocol=4)
