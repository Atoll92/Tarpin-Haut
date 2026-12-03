#!/usr/bin/env python3
"""The core of the Parc national des Calanques for the game's banner (52-nature.js): BD TOPO « parc_ou_reserve » (IGN, Licence Ouverte 2.0),
the features whose nature is « Parc national » and detail « Zone cœur », rings simplified (Douglas-Peucker, TOL metres), in metres of the
frame of Marseille global (x east, z south of the first district's centre); rings with fewer than 4 points or under 2 000 m² dropped.
  curl -o parc.json 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:parc_ou_reserve&SRSNAME=EPSG:2154&BBOX=888900,6236900,892300,6239200,EPSG:2154&OUTPUTFORMAT=application/json&COUNT=200'
  python3 parc.py parc.json <repo>/levels/global/parc-coeur.json"""
import sys, json
CX, CY, TOL = 893107.82, 6247205.64, 12.0
def dp(P, tol):
    if len(P) < 3: return P
    a, b = P[0], P[-1]; dx, dy = b[0] - a[0], b[1] - a[1]; L = (dx * dx + dy * dy) ** 0.5 or 1e-9; best, k = -1, 0
    for i in range(1, len(P) - 1):
        d = abs((P[i][0] - a[0]) * dy - (P[i][1] - a[1]) * dx) / L
        if d > best: best, k = d, i
    return dp(P[:k + 1], tol)[:-1] + dp(P[k:], tol) if best > tol else [a, b]
def area(R): return abs(sum(R[i][0] * R[i - 1][1] - R[i - 1][0] * R[i][1] for i in range(len(R)))) / 2
sys.setrecursionlimit(100000)
d = json.load(open(sys.argv[1])); out = []
for f in d['features']:
    p = f['properties']
    if p.get('nature') != 'Parc national' or not (p.get('nature_detaillee') or '').lower().startswith('zone c'): continue
    for poly in f['geometry']['coordinates']:
        for j, ring in enumerate(poly):
            R = [[round(x - CX, 1), round(CY - y, 1)] for x, y, *_ in ring]
            R = R[:-1]; k = max(range(len(R)), key=lambda i: (R[i][0] - R[0][0]) ** 2 + (R[i][1] - R[0][1]) ** 2)      # a closed ring: cut in two at its farthest point
            R = dp(R[:k + 1], TOL)[:-1] + dp(R[k:] + [R[0]], TOL)[:-1]
            if len(R) >= 4 and area(R) > 2000: out.append({'hole': j > 0, 'p': R})
json.dump({'src': 'IGN BD TOPO, parc_ou_reserve, Zone cœur du Parc national des Calanques (Licence Ouverte 2.0), 2026-12-03', 'rings': out}, open(sys.argv[2], 'w'), separators=(',', ':'))
print(len(out), 'rings', sum(len(r['p']) for r in out), 'points', sum(r['hole'] for r in out), 'holes')
