# Registration of the flat Mapillary photographs made level by flat.py: the fit of reg9.py's built() (only the bearings where the surface
# model shows a building more than 4 degrees up, each capped at 5 degrees), on the bearings the photograph sees (its skyline <id>.el.npy,
# NaN elsewhere), held to SPAN metres and HSPAN degrees round Mapillary's own reconstruction. A photograph sees 60-80 degrees: the fit is
# kept (ok) only if at least MINB bearings of it were compared and its cost is under MAXC.
# Writes <reg dir>/reg_flat.json in the format of reg_final.json (x, y, h, head, cost, ok, tilt_use, model, col, t, levelled, flat).
# usage: GEO_CFG=<work>/in15/meta.json PANO_IN=<work>/pano regflat.py <reg dir> [part parts]
import sys, os, json, warnings, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pano_tools'))
import reg, geo
warnings.simplefilter('ignore', RuntimeWarning)
PIN = os.environ['PANO_IN']; out = sys.argv[1]; part, parts = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, 1)
SPAN = float(os.environ.get('SPAN', 5)); HSPAN = float(os.environ.get('HSPAN', 6)); MINB = int(os.environ.get('MINB', 25)); MAXC = float(os.environ.get('MAXC', 2.6)); HC = float(os.environ.get('HCAM', 1.6))
meta = [m for m in json.load(open(PIN + '/meta.json'))['items'] if m.get('flat')]; B = np.arange(360.0); res = {}


def fit(obs, x0, y0, az0, h):
    best = [99, x0, y0, az0, 0]

    def scan(xs, ys, heads):
        O = np.stack([np.interp((B - hd + 180) % 360, B + 0.5, np.nan_to_num(obs, nan=-99), period=360) for hd in heads])
        V = np.stack([np.interp((B - hd + 180) % 360, B + 0.5, np.isfinite(obs).astype(float), period=360) > 0.99 for hd in heads])
        hp = 0.02 * np.minimum(np.abs(heads - az0), 15)
        for x in xs:
            for y in ys:
                mod = reg.model(x, y, h); okm = ~np.isnan(mod) & (mod > 4.0)
                ok = V & okm[None]; n = ok.sum(1)
                d = np.where(ok, np.minimum(np.abs(O - np.nan_to_num(mod)[None]), 5.0), 0).sum(1) / np.maximum(n, 1)
                c = np.where(n >= MINB, d, 99) + 0.05 * np.hypot(x - x0, y - y0) + hp; k = int(np.argmin(c))
                if c[k] < best[0]: best[:] = [float(c[k]), x, y, float(heads[k]), int(n[k])]
    scan(np.arange(x0 - SPAN, x0 + SPAN + 0.01, 1.0), np.arange(y0 - SPAN, y0 + SPAN + 0.01, 1.0), az0 + np.arange(-HSPAN, HSPAN + 0.01, 1.0))
    scan(np.arange(best[1] - 0.75, best[1] + 0.76, 0.25), np.arange(best[2] - 0.75, best[2] + 0.76, 0.25), best[3] + np.arange(-1.0, 1.01, 0.25))
    return best


for i, a in enumerate(meta):
    if i % parts != part: continue
    el = np.load(PIN + '/%s.el.npy' % a['id']); obs = np.nanmean(el[: len(el) // 360 * 360].reshape(360, -1), 1)
    x0, y0 = geo.l93(a['lon'], a['lat']); az0 = (a['az'] or 0) - geo.CONV
    c, x, y, hd, n = fit(obs, x0, y0, az0, HC)
    res[a['id']] = dict(x=float(x), y=float(y), h=HC, head=float(hd), cost=float(c), cost0=float(c), tilt=[0.0, 0.0, 0.0], inl=1.0, built=n, x0=x0, y0=y0, az0=az0, col=a['col'], model=a['model'],
                        t=a.get('t', ''), deck=0.0, levelled=True, flat=True, ok=bool(c < MAXC and n >= MINB), tilt_use=[0.0, 0.0], pro=False)
    if len(res) % 20 == 0: print(part, len(res), flush=True)
json.dump(res, open('%s/reg_flat_%d.json' % (out, part), 'w'))
c = np.array([r['cost'] for r in res.values()]) if res else np.zeros(1)
print('flat photographs', len(res), 'kept', sum(r['ok'] for r in res.values()), 'cost quartiles', np.round(np.percentile(c, [25, 50, 75]), 2), 'bearings median', np.median([r['built'] for r in res.values()]) if res else 0)
