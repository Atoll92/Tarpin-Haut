# Contact sheet of the wall textures a run kept (chunks_c.pkl of cull9.py): each stretch at 160 px high, in rows of 1 600 px.
# usage: sheet.py <chunks_c.pkl> <out.jpg> [max = 80]
import sys, pickle, numpy as np, cv2
D = pickle.load(open(sys.argv[1], 'rb')); M = int(sys.argv[3]) if len(sys.argv) > 3 else 80
tiles = [cv2.resize(c['tex'], (max(1, int(c['tex'].shape[1] * 160 / c['tex'].shape[0])), 160)) for c in sorted(D['chunks'], key=lambda c: -c['L'])[:M]]; rows, row, W = [], [], 0
for t in tiles:
    t = t[:, :1600]
    if W + t.shape[1] > 1600 and row: rows.append(row); row, W = [], 0
    row.append(t); W += t.shape[1] + 4
rows.append(row); img = np.full((len(rows) * 164, 1600, 3), 30, np.uint8)
for i, rw in enumerate(rows):
    x = 0
    for t in rw: img[i * 164:i * 164 + 160, x:x + t.shape[1]] = t; x += t.shape[1] + 4
cv2.imwrite(sys.argv[2], img); print(len(tiles), 'stretches,', len(rows), 'rows')
