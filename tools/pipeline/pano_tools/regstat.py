import sys, json, numpy as np, glob
d = sys.argv[1]; R = {}
for f in glob.glob(d + '/reg_*.json'): R.update(json.load(open(f)))
cols = {}
for k, r in R.items(): cols.setdefault((r['model'], r['col'][:8]), []).append(r)
for (m, c), L in sorted(cols.items()):
    g = [r for r in L if r['cost'] < 4.0] or L
    dh = np.array([(r['head'] - r['az0'] + 180) % 360 - 180 for r in g]); sh = np.array([np.hypot(r['x'] - r['x0'], r['y'] - r['y0']) for r in g])
    print(m, c, 'n', len(L), 'good', len(g), 'cost med', round(float(np.median([r['cost'] for r in L])), 2), 'h', np.round(np.percentile([r['h'] for r in g], [25, 50, 75]), 2), 'dhead', np.round(np.percentile(dh, [10, 50, 90]), 1), 'shift', np.round(np.percentile(sh, [50, 90]), 1),
          'tilt a', np.round(np.percentile([r['tilt'][0] for r in g], [25, 50, 75]), 1), 'b', np.round(np.percentile([r['tilt'][1] for r in g], [25, 50, 75]), 1), 'c', np.round(np.median([r['tilt'][2] for r in g]), 2))
json.dump(R, open(d + '/reg.json', 'w')); print(len(R))
