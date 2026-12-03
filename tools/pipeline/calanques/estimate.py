#!/usr/bin/env python3
"""Estimates for each district of districts.json, from survey.py's counts and the packs already made (3 December 2026); written into
districts.json (« estimate » of each entry, and « order »).
  python3 estimate.py <survey dir> [<cal1 pack dir>]
The pack model, fitted on global-cal0 (11.0 MB, 2 836 buildings, frame 1 908 m), global-cal1 (15.1 MB, 1 279 buildings, frame 3 204 m)
and global-s4 (6.1 MB, 595 buildings, 1 908 m):
  gzip size = 1.56 bytes a 1.5 m cell of the frame (surface, ground, ids, road masks)
            + 1.37 KB a building
            + the two 4096 px photographs (ortho, ortho_m): 1.5 MB for open sea up to 5.8 MB at global-cal1's share of land, linear
            + 0.45 MB (context, trees, addresses, header).
On the survey it gives cal1 15.1 MB (real 15.1) and cal0 13.4 MB (real 11.0: its town of small buildings is counted twice): read it as an upper bound.
The buildings of a pack follow the BD TOPO's count in its box (ratio taken on cal0 and cal1).
Peak disk while building: 39 MB a km² of raw IGN data (cal0: 111 MB for 2.85 km²) + 20.6 bytes a 0.5 m cell of the frame's work grids
(cal0: 420 MB in all with N5 = 3 816) + 15 MB of OpenStreetMap.
Cliffs: share of the land steeper than 60° on the LiDAR HD ground model at 2 m (survey.py); the plan's samples at 0.5 m gave more
(Sormiou 9.8 %, Candelle 16.9 %): 2 m smooths the walls."""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); SD = sys.argv[1]
MF = os.path.join(HERE, 'districts.json'); M = json.load(open(MF))
S = {f[:-5]: json.load(open(os.path.join(SD, f))) for f in os.listdir(SD) if f.endswith('.json') and not f.startswith('_')}
PACK = {'cal0': (2836, 954), 'cal1': (1279, 1602)}      # buildings in the pack, frame half
ratio = [PACK[k][0] / S[k]['bdtopo']['count'] for k in PACK if k in S and S[k]['bdtopo']['count']]
R = sum(ratio) / len(ratio) if ratio else 1.0
c1 = S.get('cal1'); lf1 = c1['relief']['land_km2'] / (2 * 1.602) ** 2 if c1 else 0.5
def model(h, bld, land_km2):
    n = h * 4 // 3; lf = land_km2 / (2 * h / 1000) ** 2
    ortho = min(6.5, 1.5 + (5.78 - 1.5) * lf / lf1)
    return round(n * n * 1.56e-6 + bld * 1.37e-3 + ortho + 0.45, 1), round(lf, 3)
check = {}
for k, (b, h) in PACK.items():
    if k in S: check[k] = model(h, b, S[k]['relief']['land_km2'])[0]
out = []
for D in M['districts']:
    s = S.get(D['key'])
    if not s: continue
    h = D['frame']['half']; b = D['box']; area = (b[2] - b[0]) * (b[3] - b[1]) / 1e6; n5 = h * 4
    bld = round(s['bdtopo']['count'] * R); mb, lf = model(h, bld, s['relief']['land_km2'])
    D['estimate'] = dict(pack_mb=mb, parts=int(mb * 1e6 // (12 * 1048576)) + 1, buildings=bld, bdtopo_buildings=s['bdtopo']['count'],
                         land_km2=s['relief']['land_km2'], land_share_of_frame=lf, cliffs_over_60deg=s['relief']['steeper_60'], slopes_over_45deg=s['relief']['steeper_45'],
                         top_m=s['relief']['top_m'], sea_made_up_heights_ha=s['relief']['sea_over_5m_ha'], sea_made_up_max_m=s['relief']['sea_over_5m_max'],
                         trails_km=s['osm']['trails']['km_total'], panoramax=s['panoramax']['pictures'], panoramax_360=s['panoramax']['panoramas_360'],
                         raw_ign_mb=round(39 * area), peak_disk_mb=round(39 * area + 20.6 * n5 * n5 / 1e6 + 15), make_minutes=round(3 * (n5 / 3816) ** 2, 1))
    out.append(D)
# Recommended order: along the coast from cal1, so that each new district joins one already in the game; Jarre early (small, joins cal1
# and cal2, finishes the view from the Goudes); Plane · Riou last (largest frame, mostly sea, the most disk).
M['order'] = ['global-cal2', 'global-ile1', 'global-cal3', 'global-cal4', 'global-cal5', 'global-cal6', 'global-cal7', 'global-ile2']
M['estimate_model'] = dict(about=__doc__.split('\n', 3)[3].strip(), building_ratio_pack_to_bdtopo=round(R, 2), fit=dict(cal0=(check.get('cal0'), 11.0), cal1=(check.get('cal1'), 15.1)))
json.dump(M, open(MF, 'w'), indent=1, ensure_ascii=False)
print('building ratio pack/BD TOPO %.2f; model on cal0 %s MB (11.0), cal1 %s MB (15.1)' % (R, check.get('cal0'), check.get('cal1')))
for D in sorted(out, key=lambda d: M['order'].index(d['id'])):
    e = D['estimate']
    print('%-12s %-20s pack %5.1f MB (%d part%s) bld %4d  land %.2f km2  cliffs>60 %4.1f%%  top %5.0f m  trails %5.1f km  pano %4d  peak %4d MB  %4.1f min' % (
        D['id'], D['name'], e['pack_mb'], e['parts'], 's' if e['parts'] > 1 else '', e['buildings'], e['land_km2'], 100 * e['cliffs_over_60deg'], e['top_m'] or 0, e['trails_km'], e['panoramax'], e['peak_disk_mb'], e['make_minutes']))
