# The census table: for each survey file of survey.py, the images inside the district's own box (20-districts.js), 360° and flat,
# by contributor, camera and year, and how many 360° cells of 10 m (what fetch.py would take). Markdown on stdout.
# usage: table.py <repo> <survey dir> <level id>...
import sys, os, json, collections, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mly
repo, d = sys.argv[1], sys.argv[2]
yr = lambda i: datetime.datetime.fromtimestamp(i['captured_at'] / 1000, datetime.timezone.utc).year
print('| district | 360° in the box | 360° cells of 10 m | 360° contributors (camera, years) | flat in the box | flat contributors | flat years | (in the frame: 360° / flat) |')
print('|---|---|---|---|---|---|---|---|')
for lid in sys.argv[3:]:
    S = json.load(open(os.path.join(d, lid + '.json'))); x0, y0, x1, y1 = mly.district_box(repo, lid); inb = []
    for i in S['items']:
        x, y = mly.l93(*(i.get('computed_geometry') or i['geometry'])['coordinates'])
        if x0 <= x <= x1 and y0 <= y <= y1: inb.append((i, x, y))
    P = [t for t in inb if t[0].get('is_pano')]; F = [t[0] for t in inb if not t[0].get('is_pano')]
    cells = {(int(x // 10), int(y // 10)) for _, x, y in P}
    pu = collections.Counter(((i.get('creator') or {}).get('username', '?'), i.get('model') or '?') for i, _, _ in P)
    py = sorted({yr(i) for i, _, _ in P}); fu = collections.Counter((i.get('creator') or {}).get('username', '?') for i in F); fy = sorted({yr(i) for i in F})
    nall = sum(1 for i in S['items'] if i.get('is_pano'))
    print('| %s %s | %d | %d | %s %s | %d | %s | %s | %d / %d |' % (lid, S.get('name') or '', len(P), len(cells), ', '.join('%s %d (%s)' % (u, n, m) for (u, m), n in pu.most_common(4)) or '-',
          '%s–%s' % (py[0], py[-1]) if py else '', len(F), ', '.join('%s %d' % kv for kv in fu.most_common(5)) or '-', '%s–%s' % (fy[0], fy[-1]) if fy else '-', nall, len(S['items']) - nall))
