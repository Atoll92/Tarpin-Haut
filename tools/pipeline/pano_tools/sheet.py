import sys, pickle, numpy as np, cv2
D = pickle.load(open(sys.argv[1], 'rb')); ch = D['chunks']; cams = D['cams']; start = int(sys.argv[3]); n = int(sys.argv[4]); want = sys.argv[5] if len(sys.argv) > 5 else None
# consecutive chunks of the same building edge side by side
ch = sorted(ch, key=lambda c: (c['b'], c['r'], c['e'], c['t0']))
if want: ch = [c for c in ch if cams[c['cam']]['model'] == want]
H = 420; row = []; x = 0
for c in ch[start:start + n]:
    t = c['tex']; s = H / t.shape[0]; t = cv2.resize(t, (max(4, int(t.shape[1] * s)), H)); cv2.putText(t, '%d %s' % (c['b'], cams[c['cam']]['model'][-6:]), (2, 12), cv2.FONT_HERSHEY_SIMPLEX, 0.35, (0, 255, 255), 1)
    row.append(t); row.append(np.zeros((H, 3, 3), np.uint8))
img = np.concatenate(row, 1); W = 1900; rows = [img[:, i:i + W] for i in range(0, img.shape[1], W)]; rows = [np.pad(r, ((0, 0), (0, W - r.shape[1]), (0, 0))) for r in rows]
cv2.imwrite(sys.argv[2], np.concatenate(rows[:4], 0))
