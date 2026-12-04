# Gather the registration parts of a district of bb9 (reg9.py) into reg_final.json. Car sequences (imajbox) as in bb8/a/regfinish.py: a panorama
# with a poor fit takes the shift of its neighbours in the sequence. The other cameras (Qoocam 3 Ultra, Insta360 X5, GoPro Max: bikes and amateurs,
# all that Panoramax has in Bonneveine and at the Pointe Rouge) as in pano_tools/regfix.py: their GPS drifts slowly, so a panorama whose fitted
# shift jumps away from its neighbours' is fitted again near theirs, and one that still fits poorly is left out (ok = False).
# usage: GEO_CFG=<work>/in50/meta.json PANO_IN=<work>/pano python3 regfinish9.py <work>/reg
import sys, os, json, glob, warnings, numpy as np, cv2
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pano_tools'))
d = sys.argv[1]; R = json.load(open(d + '/done.json')) if os.path.exists(d + '/done.json') else {}
for f in sorted(glob.glob(d + '/reg_[0-9]*.json')): R.update(json.load(open(f)))
json.dump(R, open(d + '/done.json', 'w')); warnings.simplefilter('ignore'); seqs = {}; med = {}
for k, r in R.items(): r['pro'] = r['model'].startswith('imajbox'); seqs.setdefault(r['col'], []).append(k); med.setdefault(r['col'], []).append(r['tilt'][0] if r['cost'] < 4 else np.nan)
med = {c: (float(np.nanmedian(v)) if np.isfinite(np.nanmedian(v)) else 0.0) for c, v in med.items()}; nsm = nfix = 0; PIN = os.environ.get('PANO_IN'); reg = None
for col, ids in seqs.items():
    ids.sort(key=lambda k: R[k].get('t', '')); pro = R[ids[0]]['pro']
    sx = np.array([R[k]['x'] - R[k]['x0'] for k in ids]); sy = np.array([R[k]['y'] - R[k]['y0'] for k in ids]); dh = np.array([(R[k]['head'] - R[k]['az0'] + 180) % 360 - 180 for k in ids])
    if pro:
        good = np.array([R[k]['cost'] < 3.6 for k in ids])
        for i, k in enumerate(ids):
            r = R[k]; r['ok'] = True; r['tilt_use'] = [med[col], 0.0]
            if r['cost'] < 4.0: continue
            sel = [j for j in range(max(0, i - 6), min(len(ids), i + 7)) if good[j]]; mx, my, mh = (np.median(sx[sel]), np.median(sy[sel]), np.median(dh[sel])) if len(sel) >= 2 else (0, 0, 0)
            r.update(x=r['x0'] + float(mx), y=r['y0'] + float(my), head=r['az0'] + float(mh), smoothed=True); nsm += 1
        continue
    if 'built' in R[ids[0]]:                                                 # fitted on the built side of the skyline only (reg9.py, BUILT=1): that cost has its own scale, 1.4 to 3 for the fits that looked right
        for k in ids:                                                        # Mapillary's levelled panoramas (search held to 5 m and 8 degrees round their own reconstruction): the
            lev = R[k].get('levelled')                                       # cost is inflated by clouds taken for skyline, not by a wrong pose (looked at on overlays): up to 4.2, no tilt
            R[k]['ok'] = bool(R[k]['cost'] < (4.2 if lev else 3.3)); R[k]['tilt_use'] = [0.0, 0.0] if lev else [med[col], 0.0]
        continue
    w = np.array([1.0 if R[k]['cost'] < 3.5 else 0.0 for k in ids])
    for i, k in enumerate(ids):
        r = R[k]; r['tilt_use'] = [med[col], 0.0]; j0, j1 = max(0, i - 4), min(len(ids), i + 5); sel = [j for j in range(j0, j1) if j != i and w[j] > 0]
        if len(sel) < 3: sel = [j for j in range(j0, j1) if j != i]
        if sel and not r.get('refit'):
            mx, my, mh = np.median(sx[sel]), np.median(sy[sel]), np.median(dh[sel])
            if np.hypot(sx[i] - mx, sy[i] - my) > 3.0 or abs(dh[i] - mh) > 8 or r['cost'] > 3.5:
                if reg is None: import reg
                q, o, mod = reg.register(cv2.imread(PIN + '/%s.jpg' % k), r['x0'] + mx, r['y0'] + my, r['az0'] + mh, hs=(r['h'],), span=3.0, hspan=6.0, hfine=0, pen=0.1)
                r.update(x=q['x'], y=q['y'], head=q['head'], cost=q['cost'], tilt=q['tilt'], inl=q['inl'], refit=True); nfix += 1
        r['ok'] = bool(r['cost'] < 4.0)
c = np.array([r['cost'] for r in R.values()]); print(len(R), 'panoramas; cost median', round(float(np.median(c)), 2), 'smoothed', nsm, 'fitted again', nfix, 'kept', sum(1 for r in R.values() if r['ok']), 'sequences', len(seqs))
json.dump(R, open(d + '/reg_final.json', 'w'))
