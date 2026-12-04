# Look at a panorama's fit: the surface model's skyline (red) and the detected skyline (yellow) drawn over the picture, for several heading
# offsets (degrees, added to the recorded heading) or for the registration found.
# usage: GEO_CFG=<work>/in15/meta.json overlay.py <pano dir> <id> <out.jpg> <offsets, e.g. 0,-30> [reg_final.json]
#   with reg_final.json the fitted position, height and heading are used (offsets then added to the fitted heading).
import sys, os, json, numpy as np, cv2
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pano_tools'))
import reg, geo
pin, pid, out = sys.argv[1], sys.argv[2], sys.argv[3]; offs = [float(v) for v in sys.argv[4].split(',')]
m = {i['id']: i for i in json.load(open(pin + '/meta.json'))['items']}[pid]
img = cv2.imread(pin + '/%s.jpg' % pid); x, y = geo.l93(m['lon'], m['lat']); h = reg.HCAM.get(m['model'], 1.8); hd0 = (m['az'] or 0) - geo.CONV
if len(sys.argv) > 5:
    r = json.load(open(sys.argv[5]))[pid]; x, y, h, hd0 = r['x'], r['y'], r['h'], r['head']
el_obs = np.load(pin + '/%s.el.npy' % pid) if os.path.exists(pin + '/%s.el.npy' % pid) else reg.sky.skyline(img)[0]; mod = reg.model(x, y, h); rows = []
for o in offs:
    im = cv2.resize(img, (2048, 1024)); hd = hd0 + o
    for c in range(2048):
        b = int(round(hd + c / 2048 * 360 - 180)) % 360; e = mod[b]
        eo = el_obs[int(c / 2048 * len(el_obs))]
        if np.isfinite(eo): cv2.circle(im, (c, int((90 - eo) / 180 * 1024)), 1, (0, 255, 255), -1)
        if not np.isnan(e): cv2.circle(im, (c, int((90 - e) / 180 * 1024)), 1, (0, 0, 255), -1)
    cv2.putText(im, '%s offset %.1f' % (pid, o), (20, 60), 0, 1.4, (255, 255, 255), 3); rows.append(im[:620] if not m.get('flat') else im[150:700])
cv2.imwrite(out, np.concatenate(rows, 0))
