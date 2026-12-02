import sys; sys.path.insert(0, '/home/claude/pano_tools')
import json, cv2, numpy as np, reg, geo, sky, time
m = json.load(open('/home/claude/pano_in/meta.json'))['items']; m.sort(key=lambda a: a['x']**2 + a['y']**2)
pick = [m[0], m[3], [a for a in m if a['model'] == 'imajbox 360 HD'][10], [a for a in m if a['model'] == 'Max'][10]]
rows = []
for a in pick:
    img = cv2.imread('/home/claude/pano_in/%s.jpg' % a['id']); x0, y0 = geo.l93(a['lon'], a['lat']); t = time.time()
    pro = a['model'].startswith('imajbox'); r, o, mod = reg.register(img, x0, y0, a['az'] - geo.CONV, span=4.0 if pro else 6.0, hspan=8.0 if pro else 180.0); print(a['id'][:8], a['model'], {k: (round(v, 2) if isinstance(v, float) else [round(q, 2) for q in v]) for k, v in r.items()}, 'd', round(r['x'] - x0, 2), round(r['y'] - y0, 2), round(r['head'] - a['az'] + geo.CONV, 2), round(time.time() - t, 1), 's')
    W, H = 1440, 720; vis = cv2.resize(img, (W, H))
    for b in range(360):
        for arr, col in ((mod, (0, 255, 0)), (o, (0, 0, 255))):
            if np.isnan(arr[b]): continue
            u = int(((b - r['head'] + 180) % 360) / 360 * W); v = int((90 - arr[b]) / 180 * H); cv2.circle(vis, (u, v), 2, col, -1)
    rows.append(vis[:500])
cv2.imwrite('/home/claude/pano_out/reg_test.jpg', np.concatenate(rows, 0))
