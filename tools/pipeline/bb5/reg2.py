# Second pass for the bike panoramas of the Longchamp annex: the first pass shows their nominal heading is right (offset 0 +- 1 deg where the fit is good),
# so the heading is held within 3 degrees and only the position is searched: fewer false fits under the plane trees.
import sys, os, json, numpy as np, cv2
sys.path.insert(0, '/home/claude/pano_tools')
import geo, reg
PIN = os.environ['PANO_IN']; meta = json.load(open(PIN + '/meta.json'))['items']; out = sys.argv[1]; res = {}
for i, a in enumerate(meta):
    img = cv2.imread(PIN + '/%s.jpg' % a['id']); x0, y0 = geo.l93(a['lon'], a['lat']); az0 = a['az'] - geo.CONV
    r, o, mod = reg.register(img, x0, y0, az0, hs=(1.8,), span=9.0, hspan=3.0, hfine=0, pen=0.05)
    r.update(x0=x0, y0=y0, az0=az0, col=a['col'], model=a['model'], t=a.get('t', '')); res[a['id']] = r
    if len(res) % 50 == 0: print(len(res), flush=True)
json.dump(res, open(out, 'w'))
