#!/usr/bin/env python3
"""The cut of the calanques into districts of Marseille global (3 December 2026), written to tools/pipeline/calanques/districts.json,
the manifest build-district.sh reads. Run again after changing ZONES; it keeps the « estimate » and « sources » of each entry.
  python3 districts.py [<repo>]
Every box is in metres of the frame of Marseille global: x east, z south of the first district's centre (Lambert-93 893107.82,
6247205.64). For the IGN and OpenStreetMap scripts (ign9.py, osm9.py, make.sh) y is north: y = -z.
Rules checked here, and the script fails when one is broken:
  - no two districts overlap (positive area), built ones included (global-s5, global-cal0, global-cal1);
  - each district shares an edge with the neighbours named in « joins » (so the craft can fly across; elsewhere the district walls close
    the map), and the row cal1 .. cal7 has no hole along x;
  - the frame (bb9: a square of half `half` metres, a multiple of 3, 1.5 m cells) holds the data box;
  - the last district stops at the limit of the commune (limite-communale.json, from commune.py): the land of Marseille it leaves out,
    and what lies east of the line inside it (cut away by clipcommune.py when « clip » is « commune »)."""
import sys, os, json, math
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', '..')
OUT = os.path.join(HERE, 'districts.json')
ORTHO = 'ORTHOIMAGERY.ORTHOPHOTOS2023'           # June 2023 over the calanques (late spring, the owner's choice), as cal0 and cal1
# The districts already in the game or being built, for the checks only.
BUILT = [
    dict(id='global-s5', name='Pointe Rouge', box=[-1650, 5300, 250, 6600], status='built'),
    dict(id='global-cal0', name='Montredon · Mont Rose', box=[-2700, 6600, -800, 8100], status='built', half=954),
    dict(id='global-cal1', name='Les Goudes · Callelongue · Maïre', box=[-4100, 8100, -900, 10200], status='in progress (another agent)', half=1602),
]
# The cut. Districts about 2 km a side: the coast and the cliffs behind it, the capes with some sea, the summits where the box allows.
ZONES = [
    dict(key='cal2', name='Marseilleveyre', box=[-900, 8100, 1300, 10200], joins=['global-cal1', 'global-cal3', 'global-ile1'],
         why='x from the east edge of cal1 (-900) to the Calanque de l\'Escu; z 8100 like cal1 (north of it, x -900..-800 is cal0): the summit (433 m, z 8301) is in, its north slopes towards Pastré are not.'),
    dict(key='cal3', name='Cortiou', box=[1300, 7900, 3400, 10100], joins=['global-cal2', 'global-cal4'],
         why='Cortiou, the cirques of the Walkyries and of Coulon, the col de Sormiou (the road to Sormiou crosses into cal4 near z 9100).'),
    dict(key='cal4', name='Sormiou', box=[3400, 8200, 5300, 10500], joins=['global-cal3', 'global-cal5'],
         why='Sormiou, the Bec de Sormiou (z 10343) with 150 m of sea, Cap Redon, the anse de la Palée, the col de Morgiou road (z 8257).'),
    dict(key='cal5', name='Morgiou · Sugiton', box=[5300, 8100, 7200, 10700], joins=['global-cal4', 'global-cal6'],
         why='Morgiou and its port, Cap Morgiou (z 10544), Sugiton and the Torpilleur, Mont Puget (563 m, z 8202) and the Falaise des Toits. Taller than wide (2.6 km): the cape and the summit both.'),
    dict(key='cal6', name='Candelle · Devenson', box=[7200, 8100, 9200, 10400], joins=['global-cal5', 'global-cal7'],
         why='The Grande Candelle, Cap Gros, the Œil de Verre, the Devenson cliffs to the Aiguille de l\'Eissadon (x 9242 goes to cal7 with its calanque).'),
    dict(key='cal7', name='En-Vau', box=[9200, 8600, 11100, 10950], joins=['global-cal6'], clip='commune',
         why='L\'Eissadon, l\'Oule, En-Vau, Port-Pin, the Pointe de Castelvieil (z 10871) and Cacau, where the commune line meets the sea (11004, 10795). East edge 11100: see commune.'),
    dict(key='ile1', name='Jarre', box=[-1700, 10200, -100, 11700], joins=['global-cal1', 'global-cal2', 'global-ile2'],
         why='Jarre and Jarron, the Pierre de Briançon; its north edge is the south edge of cal1 and cal2 (z 10200), so the craft flies across the strait.'),
    dict(key='ile2', name='Plane · Riou', box=[-500, 11700, 2450, 14300], joins=['global-ile1'],
         why='Plane (Calseraigne), Riou, Moyade and Moyadon, the Congloué rocks and the Impérials (to z 14207); reached from Jarre across x -500..-100 at z 11700.'),
]
def half_of(b):                                  # a multiple of 3 (unpack_d.py: half * 4 cells of 0.5 m in cells of 1.5 m), at least 1 m round the box
    return 3 * math.ceil((max(b[2] - b[0], b[3] - b[1]) / 2 + 1) / 3)
def overlap(a, b): return max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))
def shared(a, b):
    """The edge two boxes share: ('x', x, z0, z1) or ('z', z, x0, x1), or None."""
    for side in (0, 1):
        for va, vb in ((a[2], b[0]), (a[0], b[2])) if side == 0 else ((a[3], b[1]), (a[1], b[3])):
            if va == vb:
                lo, hi = (max(a[1], b[1]), min(a[3], b[3])) if side == 0 else (max(a[0], b[0]), min(a[2], b[2]))
                if hi > lo: return ('x' if side == 0 else 'z', va, lo, hi)
    return None
def pip(x, z, R):
    c = False
    for i in range(len(R)):
        x1, z1 = R[i]; x2, z2 = R[i - 1]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1: c = not c
    return c
LIM = json.load(open(os.path.join(HERE, 'limite-communale.json')))
def land_in(b, step=10.0):
    """Hectares of Marseille's land in a box (cell centres every `step` m), and of the box east of the line with Cassis."""
    rings = [R for R in LIM['marseille'] if max(q[0] for q in R) > b[0] and min(q[0] for q in R) < b[2] and max(q[1] for q in R) > b[1] and min(q[1] for q in R) < b[3]]
    F = LIM['frontiere']; n_in = n_east = 0
    def fx(z):                                   # x of the commune line at z (None outside its z range)
        for (x1, z1), (x2, z2) in zip(F, F[1:]):
            if min(z1, z2) <= z <= max(z1, z2) and z1 != z2: return x1 + (x2 - x1) * (z - z1) / (z2 - z1)
        return None
    z = b[1] + step / 2
    while z < b[3]:
        xl = fx(z); x = b[0] + step / 2
        while x < b[2]:
            if any(pip(x, z, R) for R in rings): n_in += 1
            elif xl is not None and x > xl: n_east += 1
            x += step
        z += step
    return round(n_in * step * step / 1e4, 1), round(n_east * step * step / 1e4, 1)
old = {d['id']: d for d in json.load(open(OUT))['districts']} if os.path.exists(OUT) else {}
ents, bad = [], []
allb = [(d['id'], d['box']) for d in BUILT] + [('global-' + z['key'], z['box']) for z in ZONES]
for i, (ia, a) in enumerate(allb):
    for ib, b in allb[i + 1:]:
        if overlap(a, b) > 0: bad.append('overlap %s %s: %d m2' % (ia, ib, overlap(a, b)))
for z in ZONES:
    b = z['box']; did = 'global-' + z['key']; h = half_of(b); cx, cz = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
    assert (b[2] - b[0]) / 2 <= h and (b[3] - b[1]) / 2 <= h
    joins = []
    for oid, ob in allb:
        if oid == did: continue
        s = shared(b, ob)
        if s: joins.append(dict(id=oid, edge='%s = %g' % (s[0], s[1]), span=[s[2], s[3]], length=s[3] - s[2]))
    for want in z['joins']:
        if not any(j['id'] == want for j in joins): bad.append('%s does not join %s' % (did, want))
    lin, least = land_in(b)
    e = dict(id=did, key=z['key'], name=z['name'], status='planned',
             box=b, size_m=[b[2] - b[0], b[3] - b[1]], area_km2=round((b[2] - b[0]) * (b[3] - b[1]) / 1e6, 2),
             lambert_box=[b[0], -b[3], b[2], -b[1]],
             frame=dict(centre=[cx, cz], ox=cx, oy=-cz, half=h, n=h * 4 // 3, cs=1.5),
             districts_js=dict(off=[cx / 4, cz / 4], box=[b[0] / 4, b[1] / 4, b[2] / 4, b[3] / 4]),
             ortho=ORTHO, clip=z.get('clip'), joins=joins, why=z['why'],
             commune=dict(marseille_land_ha=lin, east_of_line_ha=least))
    e['districts_js']['line'] = "{ id: '%s', off: [%g, %g], box: [%g, %g, %g, %g], name: '%s' }" % ((did,) + tuple(e['districts_js']['off']) + tuple(e['districts_js']['box']) + (z['name'].replace("'", "\\'"),))
    e['make_args'] = [did, cx, -cz, h, b[0], -b[3], b[2], -b[1], z['name']]
    for k in ('estimate', 'sources'):
        if k in old.get(did, {}): e[k] = old[did][k]
    ents.append(e)
# the row cal1 .. cal7 along x: no hole
row = [d['box'] for d in BUILT if d['id'] == 'global-cal1'] + [z['box'] for z in ZONES if z['key'].startswith('cal')]
for a, b in zip(row, row[1:]):
    if a[2] != b[0]: bad.append('hole or overlap along x between %s and %s' % (a, b))
# the commune: what the last district leaves out of Marseille east of it, in its z range
c7 = next(z for z in ZONES if z['key'] == 'cal7')['box']; F = LIM['frontiere']
out_x = max(q[0] for q in F if c7[1] <= q[1] <= c7[3]); left_out, _ = land_in([c7[2], c7[1], out_x + 10, c7[3]])
coast = F[-1]
com = dict(source=LIM['src'], line_meets_sea=coast, cal7_east_edge=c7[2],
           marseille_left_out_east_ha=left_out,
           note='The commune line meets the sea at the Pointe de Cacau (x %.0f, z %.0f). East edge 11100: the box keeps Port-Pin and Cacau and leaves out %.1f ha of Marseille\'s plateau east of it (towards the Mussuguières, z 8600..9750, inland, no coast); east of the line inside the box lie %.1f ha (the west shore of Port-Miou, Cassis), whose buildings, roads, addresses and OpenStreetMap ways are cut away by clipcommune.py (the ground and the photograph stay: they are in the box). Edges tried: 11000 (no Cassis, but cuts Port-Pin beach and Cacau, 60 ha of Marseille left out), 11200 (10.6 ha of Cassis), 11650 (42.6 ha of Cassis).' % (coast[0], coast[1], left_out, next(e for e in ents if e['key'] == 'cal7')['commune']['east_of_line_ha']))
doc = dict(about='The calanques districts of Marseille global after global-cal1 (tools/pipeline/calanques/districts.py, 3 December 2026). Metres: x east, z south of the first district\'s centre; lambert_box and make_args: y north (y = -z). districts_js: game units (metres / 4) for game-src/20-districts.js.',
           order=[], built=BUILT, commune=com, districts=ents)
order_old = json.load(open(OUT)).get('order') if os.path.exists(OUT) else None
doc['order'] = order_old or [e['id'] for e in ents]
if bad: print('\n'.join(bad)); sys.exit(1)
json.dump(doc, open(OUT, 'w'), indent=1, ensure_ascii=False)
for e in ents:
    print('%-12s %-22s box %-28s %4.0f x %4.0f m  half %4d  joins %s  land %5.1f ha  east of line %4.1f ha' % (e['id'], e['name'], e['box'], *e['size_m'], e['frame']['half'], ','.join(j['id'][7:] + '(%d)' % j['length'] for j in e['joins']), e['commune']['marseille_land_ha'], e['commune']['east_of_line_ha']))
print(com['note'])
