#!/usr/bin/env python3
"""The limit of the commune of Marseille over the calanques, for the cut of the districts (3 December 2026).
IGN BD TOPO V3 « commune » (the same outline as ADMINEXPRESS-COG), WFS of the Géoplateforme, Licence Ouverte 2.0: Marseille (13055)
and Cassis (13022) in one box (1.5 MB, not kept). Writes tools/pipeline/calanques/limite-communale.json:
  marseille: the rings of Marseille south of z = 6000 m (land, islands included), simplified to 2 m;
  frontiere: the line Marseille shares with Cassis, north to south;
in metres of the frame of Marseille global (x east, z south of the first district's centre).
  python3 commune.py [<repo>] [<cached wfs answer>]"""
import sys, os, json, subprocess
CX, CY, TOL = 893107.82, 6247205.64, 2.0
REPO = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
URL = ('https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:commune&SRSNAME=EPSG:2154'
       '&BBOX=899000,6233000,904000,6237000,EPSG:2154&OUTPUTFORMAT=application/json&COUNT=20')
if len(sys.argv) > 2: d = json.load(open(sys.argv[2]))
else:
    r = subprocess.run(['curl', '-sf', '--max-time', '120', '-A', 'tarpin-haut-pipeline', URL], capture_output=True, check=True); d = json.loads(r.stdout)
    print('fetched %.1f MB' % (len(r.stdout) / 1e6))
def dp(P, tol):
    """Douglas-Peucker, iterative."""
    keep = [False] * len(P); keep[0] = keep[-1] = True; st = [(0, len(P) - 1)]
    while st:
        i, j = st.pop(); a, b = P[i], P[j]; dx, dz = b[0] - a[0], b[1] - a[1]; L = (dx * dx + dz * dz) ** 0.5; best, k = -1, -1
        for m in range(i + 1, j):
            q = P[m]; dd = abs((q[0] - a[0]) * dz - (q[1] - a[1]) * dx) / L if L > 1e-9 else ((q[0] - a[0]) ** 2 + (q[1] - a[1]) ** 2) ** 0.5
            if dd > best: best, k = dd, m
        if best > tol: keep[k] = True; st += [(i, k), (k, j)]
    return [p for p, f in zip(P, keep) if f]
CLIP = (-4500, 6000, 12500, 15000)                  # the calanques' area: the main ring is clipped to it (Sutherland-Hodgman)
def clip(R):
    for axis, v, keep_lt in ((0, CLIP[0], False), (0, CLIP[2], True), (1, CLIP[1], False), (1, CLIP[3], True)):
        ins = (lambda q: q[axis] <= v) if keep_lt else (lambda q: q[axis] >= v); out_ = []
        for i, q in enumerate(R):
            p = R[i - 1]
            if ins(q):
                if not ins(p): t = (v - p[axis]) / (q[axis] - p[axis]); out_.append([round(p[0] + t * (q[0] - p[0]), 1), round(p[1] + t * (q[1] - p[1]), 1)])
                out_.append(q)
            elif ins(p): t = (v - p[axis]) / (q[axis] - p[axis]); out_.append([round(p[0] + t * (q[0] - p[0]), 1), round(p[1] + t * (q[1] - p[1]), 1)])
        R = out_
        if not R: break
    return R
rings = {}
for f in d['features']:
    p = f['properties']; code = p.get('code_insee') or p.get('insee_com')
    rings[code] = [[[round(x - CX, 1), round(CY - y, 1)] for x, y, *_ in poly[0]] for poly in f['geometry']['coordinates']]
M, C = rings['13055'], rings['13022']
out = []
for R in M:
    R = clip(R)
    if len(R) < 3: continue
    k = max(range(len(R)), key=lambda i: (R[i][0] - R[0][0]) ** 2 + (R[i][1] - R[0][1]) ** 2)
    S = dp(R[:k + 1], TOL)[:-1] + dp(R[k:] + [R[0]], TOL)[:-1]
    if len(S) >= 3: out.append(S)
cs = set((q[0], q[1]) for R in C for q in R); big = max(M, key=len)
idx = [i for i, q in enumerate(big) if (q[0], q[1]) in cs]
run, best = [], []                                   # the longest run of consecutive shared points of the main ring
for a, b in zip(idx, idx[1:] + [None]):
    run.append(a)
    if b is None or b != a + 1:
        if len(run) > len(best): best = run
        run = []
F = dp([big[i] for i in best], 1.0)
if F[0][1] > F[-1][1]: F = F[::-1]
json.dump({'src': 'IGN BD TOPO V3, commune (Marseille 13055, Cassis 13022), Licence Ouverte 2.0, 2026-12-03', 'repere': 'metres, x east, z south of the first district centre (Lambert-93 893107.82, 6247205.64)',
           'marseille': out, 'frontiere': F}, open(os.path.join(REPO, 'tools/pipeline/calanques/limite-communale.json'), 'w'), separators=(',', ':'))
print(len(out), 'rings,', sum(map(len, out)), 'points; boundary with Cassis', len(F), 'points from', F[0], 'to', F[-1])
