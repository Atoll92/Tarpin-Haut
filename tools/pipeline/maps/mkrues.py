"""Street index of a level made of districts: one point per named street, in the axes of the first district (game units).
   python3 mkrues.py <drone dir> -> levels/maps/global-rues.json   { n: [names], p: [x, z, x, z, ...] }"""
import gzip, json, struct, sys, math, re
root = sys.argv[1]
src = open(f'{root}/game-src/20-districts.js', encoding='utf8').read()
D = [('global', (0.0, 0.0), None)]
for m in re.finditer(r"\{ id: '(global-[a-z0-9]+)', off: \[([-\d.]+), ([-\d.]+)\], box: \[([-\d., ]+)\]", src):
    D.append((m.group(1), (float(m.group(2)), float(m.group(3))), [float(v) for v in m.group(4).split(',')]))
ABBR = {'ALL': 'Allée', 'AV': 'Avenue', 'BD': 'Boulevard', 'CHE': 'Chemin', 'CITE': 'Cité', 'COR': 'Corniche', 'DIG': 'Digue', 'DOM': 'Domaine', 'ESP': 'Esplanade', 'ESPA': 'Espace', 'GPE': 'Groupe',
        'IMM': 'Immeuble', 'IMP': 'Impasse', 'JARD': 'Jardin', 'MTE': 'Montée', 'PL': 'Place', 'QU': 'Quai', 'R': 'Rue', 'RES': 'Résidence', 'RPT': 'Rond-point', 'SQ': 'Square', 'VC': 'Voie'}
SMALL = {'de', 'du', 'des', 'la', 'le', 'les', 'et', 'a', 'au', 'aux', 'en', 'sur'}
def tidy(n):
    n = n.strip()
    if n != n.upper(): return n
    w = n.split(); w[0] = ABBR.get(w[0], w[0].capitalize())
    def cap(t): return "L'" [:0] + (t[:2].lower() + t[2:].capitalize() if t[:2] in ("L'", "D'") else '-'.join(q.capitalize() for q in t.split('-')))
    return ' '.join([w[0]] + [t.lower() if t.lower() in SMALL else cap(t) for t in w[1:]])
acc = {}
names_d = {}
for m in re.finditer(r"id: '(global[a-z0-9-]*)', off: [^}]*?name: '([^']+)'", src): names_d[m.group(1)] = m.group(2).split(' · ')[0]
for di, (lv, off, box) in enumerate(D):
    import os; L_ = f'{root}/levels/{lv}'      # a level cut in parts (levels/global) is joined
    raw = gzip.decompress(open(L_ + '/city.pack', 'rb').read() if os.path.exists(L_ + '/city.pack') else b''.join(open(L_ + '/' + p['file'], 'rb').read() for p in json.load(open(L_ + '/city.pack.parts.json'))['parts']))
    hl = struct.unpack('<I', raw[:4])[0]; H = json.loads(raw[4:4 + hl]); S = H['S']; g = H['half'] / S
    boxes = [box] if box else [H.get('box') or [-g, -g, g, g]] + (H.get('boxes') or ([H['box2']] if H.get('box2') else []))
    if not box: boxes = [[b[0], b[1], b[2], b[3]] for b in boxes]
    else: boxes = [box]
    names = H.get('streets') or []
    for r in H.get('roads', []):
        s = r.get('s', -1)
        if s < 0 or s >= len(names) or not names[s]: continue
        P = r['pts']
        for a, b in zip(P, P[1:]):
            x = (a[0] + b[0]) / 2 + off[0]; z = (a[1] + b[1]) / 2 + off[1]; l = math.hypot(b[0] - a[0], b[1] - a[1])
            if l < 1e-6 or not any(q[0] + 3 < x < q[2] - 3 and q[1] + 3 < z < q[3] - 3 for q in boxes): continue
            acc.setdefault(tidy(names[s]), []).append((x, z, l, di))
out_n, out_p, out_q = [], [], []
for name in sorted(acc, key=lambda s: s.lower()):
    seg = acc[name]; L = sum(s[2] for s in seg); cx = sum(s[0] * s[2] for s in seg) / L; cz = sum(s[1] * s[2] for s in seg) / L
    x, z, _, di = min(seg, key=lambda s: (s[0] - cx) ** 2 + (s[1] - cz) ** 2)
    out_n.append(name); out_p += [round(x, 1), round(z, 1)]; out_q.append(di)
json.dump({'n': out_n, 'p': out_p, 'q': out_q, 'd': [names_d.get(d[0], '') for d in D]}, open(f'{root}/levels/maps/global-rues.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(out_n), 'streets', [d[0] for d in D]); print(out_n[:8], out_n[len(out_n)//2:len(out_n)//2+8])
