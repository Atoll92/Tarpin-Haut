# Gather the registration parts for BB; a car panorama with a poor fit takes the shift of its neighbours in the sequence.
import sys, json, glob, numpy as np
d = sys.argv[1]; R = json.load(open(d + '/done.json')) if glob.glob(d + '/done.json') else {}
for f in glob.glob(d + '/reg_*.json'): R.update(json.load(open(f)))
json.dump(R, open(d + '/done.json', 'w')); seqs = {}; med = {}
for k, r in R.items(): seqs.setdefault(r['col'], []).append(k); med.setdefault(r['col'], []).append(r['tilt'][0] if r['cost'] < 4 else np.nan)
import warnings; warnings.simplefilter('ignore'); med = {c: (float(np.nanmedian(v)) if np.isfinite(np.nanmedian(v)) else 0.0) for c, v in med.items()}; n = 0
for col, ids in seqs.items():
    ids.sort(key=lambda k: R[k].get('t', '')); sx = np.array([R[k]['x'] - R[k]['x0'] for k in ids]); sy = np.array([R[k]['y'] - R[k]['y0'] for k in ids]); dh = np.array([(R[k]['head'] - R[k]['az0'] + 180) % 360 - 180 for k in ids]); good = np.array([R[k]['cost'] < 3.6 for k in ids])
    for i, k in enumerate(ids):
        r = R[k]; r['ok'] = True; r['pro'] = True; r['tilt_use'] = [med[col], 0.0]
        if r['cost'] < 4.0: continue
        sel = [j for j in range(max(0, i - 6), min(len(ids), i + 7)) if good[j]]; mx, my, mh = (np.median(sx[sel]), np.median(sy[sel]), np.median(dh[sel])) if len(sel) >= 2 else (0, 0, 0)
        r.update(x=r['x0'] + float(mx), y=r['y0'] + float(my), head=r['az0'] + float(mh), smoothed=True); n += 1
c = np.array([r['cost'] for r in R.values()]); print(len(R), 'panoramas; cost median', round(float(np.median(c)), 2), 'smoothed', n, 'sequences', len(seqs))
json.dump(R, open(d + '/reg_final.json', 'w'))
