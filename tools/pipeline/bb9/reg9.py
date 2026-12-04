# The registration loop of pano_tools/reg.py for the districts of bb9, with one more thing: a car on a viaduct. Arenc has 7 ha of bridge decks
# (A55, A7 and their ramps) and reg.py sets every camera 1.75 m above the ground model, which runs under the bridges: on the first sequence
# of the district 31 of the 86 poor fits stood on a deck. Where the LiDAR classification (in/cls.png, 1 m, yellow = bridge) says bridge under
# the camera, both heights are tried, the road below and the deck (surface model minus ground model there), and the better fit is kept;
# the height found goes on in 'h', which project.py adds to the ground model, so nothing else changes.
# usage: GEO_CFG=<work>/in50/meta.json PANO_IN=<work>/pano python3 reg9.py <work>/reg <part> <parts> <work>/in/cls.png
# BUILT=1: the cameras that are not the professional ones are fitted on the built side of their skyline only (see built()).
import sys, os, json, numpy as np, cv2
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pano_tools'))
import reg, geo
from PIL import Image
PIN = os.environ['PANO_IN']; meta = json.load(open(PIN + '/meta.json'))['items']; out = sys.argv[1]; done = json.load(open(out + '/done.json')) if os.path.exists(out + '/done.json') else {}
every = meta; meta = [m for m in meta if m['id'] not in done]; part, parts = int(sys.argv[2]), int(sys.argv[3]); res = {}
CLS = np.array(Image.open(sys.argv[4]).convert('RGB')).astype(int); BR = np.abs(CLS - [240, 240, 0]).sum(-1) < 30; K = BR.shape[0] / (2.0 * geo.HALF)      # cells of the classification per metre
def deck(x, y, rad=4.0):
    """Height of a bridge deck above the ground model round (x, y), metres; 0 where the classification shows no bridge."""
    r0, c0 = int((geo.HALF - y) * K), int((x + geo.HALF) * K); n = int(np.ceil(rad * K)); hs = []
    for r in range(max(0, r0 - n), min(BR.shape[0], r0 + n + 1)):
        for c in range(max(0, c0 - n), min(BR.shape[1], c0 + n + 1)):
            if BR[r, c]: px, py = (c + 0.5) / K - geo.HALF, geo.HALF - (r + 0.5) / K; hs.append(float(geo.bil(reg.MNS, px, py) - geo.bil(reg.MNT, px, py)))
    return float(np.median(hs)) if len(hs) >= 3 else 0.0
for model in sorted({m['model'] for m in meta} - set(reg.HCAM)):                  # a camera whose height nobody checked (Insta360 X5): ten of its pictures choose it, the same ten in every part
    L = [m for m in every if m['model'] == model]; L = L[::max(1, len(L) // 10)][:10]; hb = []
    for a in L:
        x0, y0 = geo.l93(a['lon'], a['lat']); r, o, mod = reg.register(cv2.imread(PIN + '/%s.jpg' % a['id']), x0, y0, (a['az'] or 0) - geo.CONV, hs=(1.4, 1.8, 2.2, 2.6), span=12.0, hspan=30.0, hfine=0, pen=0.04)
        if r['cost'] < 4.0: hb.append(r['h'])
    reg.HCAM[model] = float(np.median(hb)) if hb else 2.0; print('height of', model, reg.HCAM[model], 'from', len(hb), 'of', len(L), flush=True)
def built(img, x0, y0, az0, h, span=8.0, hspan=30.0, pen=0.05):
    """A fit for the amateur cameras of the quays of the Vieux-Port (Qoocam 3 Ultra, October 2025, a grey day): the sky detection takes
    the clouds over the water for skyline, and the masts are not in the surface model, so only the bearings where the model shows a
    building close by (more than 4 degrees up) count, and no bearing counts for more than 5 degrees. Returns what reg.register returns."""
    import warnings; warnings.simplefilter('ignore', RuntimeWarning)
    el, _, _ = reg.sky.skyline(img); obs = np.nanmean(np.asarray(el, np.float32)[: len(el) // 360 * 360].reshape(360, -1), 1); B = np.arange(360.0); best = [99, x0, y0, az0, 0]
    def scan(xs, ys, heads):
        O = np.stack([np.interp((B - hd + 180) % 360, B + 0.5, obs, period=360) for hd in heads]); hp = 0.02 * np.minimum(np.abs(heads - az0), 15)
        for x in xs:
            for y in ys:
                mod = reg.model(x, y, h); ok = ~np.isnan(mod) & (mod > 4.0)
                if ok.sum() < 70: continue
                c = np.mean(np.minimum(np.abs(O[:, ok] - mod[ok]), 5.0), 1) + pen * np.hypot(x - x0, y - y0) + hp; k = int(np.argmin(c))
                if c[k] < best[0]: best[:] = [float(c[k]), x, y, float(heads[k]), int(ok.sum())]
    scan(np.arange(x0 - span, x0 + span + 0.01, 1.0), np.arange(y0 - span, y0 + span + 0.01, 1.0), az0 + np.arange(-hspan, hspan + 0.01, 1.0))
    scan(np.arange(best[1] - 0.75, best[1] + 0.76, 0.25), np.arange(best[2] - 0.75, best[2] + 0.76, 0.25), best[3] + np.arange(-1.0, 1.01, 0.25))
    c, x, y, hd, n = best; mod = reg.model(x, y, h); o = np.interp((B - hd + 180) % 360, B + 0.5, obs, period=360); res = o - mod; ok = ~np.isnan(res) & (mod > 4.0) & (np.abs(res) < 5)
    rel = reg.AZ - np.radians(hd); A = np.stack([np.cos(rel[ok]), np.sin(rel[ok]), np.ones(ok.sum())], 1); tilt = np.linalg.lstsq(A, res[ok], rcond=None)[0] if ok.sum() > 60 else np.zeros(3)
    return dict(x=float(x), y=float(y), h=float(h), head=float(hd), cost=float(c), cost0=float(c), tilt=[float(t) for t in tilt], inl=float(ok.mean()), built=n), o, mod
for i, a in enumerate(meta):
    if i % parts != part: continue
    img = cv2.imread(PIN + '/%s.jpg' % a['id']); x0, y0 = geo.l93(a['lon'], a['lat']); az0 = (a['az'] or 0) - geo.CONV; pro = a['model'].startswith('imajbox'); dk = deck(x0, y0)
    hs = (reg.HCAM[a['model']],)
    lev = bool(a.get('levelled'))      # Mapillary, levelled through its own reconstruction (mapillary/fetch.py): its heading is already right to a degree or two and its position to a few metres
    r, o, mod = (built(img, x0, y0, az0, hs[0], span=5.0, hspan=8.0) if lev else built(img, x0, y0, az0, hs[0], hspan=float(os.environ.get('HSPAN', 30)))) if os.environ.get('BUILT') and not pro else reg.register(img, x0, y0, az0, hs=hs + tuple(h + dk for h in hs) if dk > 1.5 else hs, span=4.0 if pro else 12.0, hspan=3.0 if pro else 30.0, hfine=0, pen=0.12 if pro else 0.04)
    r.update(x0=x0, y0=y0, az0=az0, col=a['col'], model=a['model'], t=a.get('t', ''), deck=dk, levelled=lev); res[a['id']] = r
    if len(res) % 10 == 0: print(part, len(res), flush=True)
json.dump(res, open('%s/reg_%d_%d.json' % (out, part, len(done)), 'w'))
