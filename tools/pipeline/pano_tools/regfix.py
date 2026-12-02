# Bike sequences: GPS drifts slowly, so a panorama whose fitted shift jumps away from its neighbours' is refitted near theirs.
import sys; sys.path.insert(0, '/home/claude/pano_tools')
import json, cv2, numpy as np, reg, geo
R = json.load(open('/home/claude/pano_out/c/reg.json')); meta = {m['id']: m for m in json.load(open('/home/claude/pano_in/meta.json'))['items']}
med = {}
for k, r in R.items(): med.setdefault(r['col'], []).append(r['tilt'][0] if r['cost'] < 4 else np.nan)
med = {c: float(np.nanmedian(v)) for c, v in med.items()}
seqs = {}
for k, r in R.items():
    r['pro'] = r['model'].startswith('imajbox'); r['t'] = meta[k]['t']; seqs.setdefault(r['col'], []).append(k)
nfix = 0
for col, ids in seqs.items():
    ids.sort(key=lambda k: R[k]['t'])
    if R[ids[0]]['pro']: continue
    sx = np.array([R[k]['x'] - R[k]['x0'] for k in ids]); sy = np.array([R[k]['y'] - R[k]['y0'] for k in ids]); dh = np.array([(R[k]['head'] - R[k]['az0'] + 180) % 360 - 180 for k in ids]); w = np.array([1.0 if R[k]['cost'] < 3.5 else 0.0 for k in ids])
    for i, k in enumerate(ids):
        j0, j1 = max(0, i - 4), min(len(ids), i + 5); sel = [j for j in range(j0, j1) if j != i and w[j] > 0]
        if len(sel) < 3: sel = [j for j in range(j0, j1) if j != i]
        mx, my, mh = np.median(sx[sel]), np.median(sy[sel]), np.median(dh[sel]); R[k]['nb'] = [float(mx), float(my), float(mh)]
        if np.hypot(sx[i] - mx, sy[i] - my) > 3.0 or abs(dh[i] - mh) > 8 or R[k]['cost'] > 3.5:
            r = R[k]; img = cv2.imread('/home/claude/pano_in/%s.jpg' % k)
            q, o, mod = reg.register(img, r['x0'] + mx, r['y0'] + my, r['az0'] + mh, hs=(reg.HCAM[r['model']],), span=3.0, hspan=6.0, hfine=0, pen=0.1)
            r.update(x=q['x'], y=q['y'], head=q['head'], cost=q['cost'], tilt=q['tilt'], inl=q['inl'], refit=True); nfix += 1
for k, r in R.items():
    r['ok'] = bool(r['cost'] < (4.6 if r['pro'] else 4.0)); r['tilt_use'] = [med[r['col']], 0.0]
for col, ids in seqs.items():
    if not R[ids[0]]['pro']: continue
    sx = np.array([R[k]['x'] - R[k]['x0'] for k in ids]); sy = np.array([R[k]['y'] - R[k]['y0'] for k in ids]); dh = np.array([(R[k]['head'] - R[k]['az0'] + 180) % 360 - 180 for k in ids]); good = np.array([R[k]['cost'] < 3.6 for k in ids])
    for i, k in enumerate(ids):                                          # car sequences: a poor fit (trees all round) takes the shift of its neighbours
        if R[k]['cost'] < 4.0: continue
        sel = [j for j in range(max(0, i - 6), min(len(ids), i + 7)) if good[j]]
        mx, my, mh = (np.median(sx[sel]), np.median(sy[sel]), np.median(dh[sel])) if len(sel) >= 2 else (0, 0, 0)
        r = R[k]; r.update(x=r['x0'] + float(mx), y=r['y0'] + float(my), head=r['az0'] + float(mh), ok=True, smoothed=True)
print('refitted', nfix, 'ok', sum(r['ok'] for r in R.values()), 'of', len(R), {m: (sum(1 for r in R.values() if r['model'] == m and r['ok']), sum(1 for r in R.values() if r['model'] == m)) for m in reg.HCAM}, 'tilt', {c[:6]: round(v, 2) for c, v in med.items()})
json.dump(R, open('/home/claude/pano_out/reg_final.json', 'w'))
