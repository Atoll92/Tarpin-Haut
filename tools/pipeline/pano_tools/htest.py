import sys; sys.path.insert(0, '/home/claude/pano_tools')
import json, cv2, numpy as np, reg, geo, sky
from scipy import ndimage as ndi
R = json.load(open('/home/claude/pano_out/a/reg.json'))
raw = reg.MNS.copy()
for name, dsm in (('raw', raw), ('dil3', ndi.grey_dilation(raw, size=(3, 3)))):
    reg.MNS = dsm
    for model in ('imajbox 360', 'imajbox 360 HD', 'Qoocam 3 Ultra'):
        ids = [k for k, r in R.items() if r['model'] == model and r['cost'] < 2.6][:8]; hs = (1.2, 1.6, 2.0, 2.4, 2.8, 3.2); tot = np.zeros(len(hs)); cs = []
        for k in ids:
            r = R[k]; img = cv2.imread('/home/claude/pano_in/%s.jpg' % k); el, _, _ = sky.skyline(img)
            for i, h in enumerate(hs):
                q, o, mod = reg.register(None, r['x0'], r['y0'], r['az0'], hs=(h,), span=3.0, hspan=3.0 if model.startswith('ima') else 25.0, hfine=0, el=el); tot[i] += q['cost']
                if h == 2.4: cs.append(q['tilt'][2])
        print(name, model, len(ids), np.round(tot / max(1, len(ids)), 3), 'c@2.4', np.round(np.median(cs), 2))
