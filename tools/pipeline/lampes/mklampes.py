"""Street lighting of Marseille for the game, from the city's open dataset « Marseille - Eclairage 2023 » (Licence Ouverte 2.0),
   reduced in the browser to the map area: {cats, pts: [lon * 1e6, lat * 1e6, category index (+100 when not street lighting), ...]}.
   python3 -I mklampes.py <in.json> <out lampes.json>
   Output: p = [x * 10, z * 10, kind, ...] in decimetres in the axes of the first district; kind 0 mast, 1 on a façade, 2 wooden or concrete pole, and three with no post to draw: 9 set in the ground, 7 a floodlight of a monument fixed on a front,
   8 hung on a cable over the street. A record whose category is empty (121 on the map) is left out: nothing says where its light is."""
import json, sys, collections, os
from pyproj import Transformer
T = Transformer.from_crs(4326, 2154, always_xy=True); E0, N0 = 893107.82, 6247205.64
d = json.load(open(sys.argv[1], encoding='utf8')); cats = d['cats']; P = d['pts']
KIND = {'MAT': 0, 'MAT / MAT': 0, 'MEL SUR MAT': 0, 'MOBILIER URBAIN': 0, 'TREILLIS METALLIQUE': 0, 'FACADE': 1, 'MEL SUR FACADE': 1, 'MEL PROJECTEUR SUR FACADE': 7, 'AXIAL': 8, 'SOL': 9, 'MEL ENCASTRE SOL': 9, 'MEL ENCASTRE  SOL': 9, 'ENCASTRE': 9, 'ENCASTRABLE': 9, 'POTEAU BOIS': 2, 'MEL SUR POTEAU BOIS': 2, 'POTEAU BETON': 2, 'MEL SUR POTEAU BETON': 2}
BOX = tuple(float(v) for v in os.environ['LAMP_BOX'].split(',')) if os.environ.get('LAMP_BOX') else (-2650, -3000, 1800, 8150); out = []      # LAMP_BOX=x0,z0,x1,z1 (metres, z south): the calanques' districts (tools/pipeline/calanques/build-district.sh) grow it; n = collections.Counter(); seen = set()
for i in range(0, len(P), 3):
    c = cats[P[i + 2] % 100]; k = KIND.get(c)
    if k is None: n['left out'] += 1; continue
    if P[i + 2] >= 100 and k == 1 and c.startswith('MEL'): k = 7           # floodlights of the monuments: on the front, not on the ground
    e, nn = T.transform(P[i] / 1e6, P[i + 1] / 1e6); x, z = e - E0, -(nn - N0)
    if not (BOX[0] < x < BOX[2] and BOX[1] < z < BOX[3]): continue
    key = (round(x / 1.5), round(z / 1.5))                                 # two records on one support: one lamp
    if key in seen: continue
    seen.add(key); out += [round(x * 10), round(z * 10), k]; n[k] += 1
json.dump({'src': 'Ville de Marseille, « Marseille - Eclairage 2023 », Licence Ouverte 2.0', 'p': out}, open(sys.argv[2], 'w'), separators=(',', ':'))
print(dict(n), len(out) // 3)
