#!/usr/bin/env python3
"""The sources of each calanques district, in French for the owner: ~/Downloads/Tarpin-Haut-visuels/09-calanques/zones/<key>.md, from
survey.py's counts (zones/donnees/<key>.json), districts.json and the notes below (3 December 2026).
  python3 mkzones.py <zones dir>"""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); Z = sys.argv[1]
M = json.load(open(os.path.join(HERE, 'districts.json')))
# Place links proposed for ?lieu= (slug, name, x, z in metres of the frame; LIEUX in 25-lien.js takes game units = metres / 4), the access
# by road or sea, and the risks known for each box. Coordinates: OpenStreetMap's points (names.py of the survey).
NOTES = {
 'cal2': dict(
   lieux=[('marseilleveyre', 'Sommet de Marseilleveyre', -305, 8301), ('calanque-de-marseilleveyre', 'Calanque de Marseilleveyre', -251, 9897), ('podestat', 'Calanque de Podestat', 711, 9685), ('escu', "Calanque de l'Escu", 1182, 9526)],
   acces="Aucune route carrossable : la calanque de Marseilleveyre et ses cabanons se rejoignent à pied depuis Callelongue (cal1) par le col du Sémaphore, ou par la mer. Pistes DFCI sur le plateau.",
   risques=["Bord nord coupé à z = 8100 m (cal0 occupe x −900..−800 au nord) : le versant nord de Marseilleveyre vers Pastré et la Grotte Rolland reste hors carte (relief lointain).",
            "Falaises de la Mounine et du Béouveyre, aiguilles (Saint-Michel d'Eau Douce) : surplombs non mesurés par le LiDAR (1,6 à 2,4 points/m² sur une paroi).",
            "Jarre (ile1) commence à z = 10200 m, juste au sud : le détroit est la couture."]),
 'cal3': dict(
   lieux=[('cortiou', 'Calanque de Cortiou', 2233, 9406), ('walkyries', 'Cirque des Walkyries', 1462, 8926), ('col-de-sormiou', 'Col de Sormiou', 2708, 8964)],
   acces="La route de Sormiou passe le col de Sormiou (2708, 8964) et descend vers cal4 ; Cortiou n'a qu'une piste de service (la station d'épuration rejette en mer au fond de la calanque).",
   risques=["Le rejet de la station d'épuration à Cortiou : panache brun visible sur certaines orthophotos ; vérifier la photo de juin 2023 avant de la retenir.",
            "Le bord nord (z = 7900 m) passe au-dessus des Baumettes : les ruelles du quartier sont hors carte.",
            "Cirques de la Bougie, des Walkyries et de Coulon : parois raides et éboulis, ombres cuites dans la photo."]),
 'cal4': dict(
   lieux=[('sormiou', 'Calanque de Sormiou', 3972, 9771), ('bec-de-sormiou', 'Bec de Sormiou', 4259, 10343), ('anse-de-la-palee', 'Anse de la Palée', 4589, 9827)],
   acces="Route de Sormiou depuis les Baumettes par le col des Baumettes et le col de Sormiou, fermée aux voitures de 7 h à 19 h du 12 juin au 30 août 2026 ; parking, barrière. Port de Sormiou (cabanons, deux restaurants).",
   risques=["Hauteurs inventées en mer au sud de Sormiou (jusqu'à 358–362 m dans le plan) : la grande nappe x 2800..3700, z 10450..11150 est hors de la boîte, mais des restes y entrent (voir « mer » ci-dessous) ; masque terre/mer obligatoire.",
            "Bec de Sormiou et falaise Lui d'Ai : parois de plus de 100 m directement sur la mer.",
            "Les cabanons serrés du port : bâtiments de la BD TOPO sans hauteur, à prendre du LiDAR (recette bb9)."]),
 'cal5': dict(
   lieux=[('morgiou', 'Calanque de Morgiou', 5740, 9435), ('cap-morgiou', 'Cap Morgiou', 6228, 10544), ('sugiton', 'Calanque de Sugiton', 6499, 9456), ('mont-puget', 'Mont Puget', 6743, 8202)],
   acces="Route de Morgiou depuis les Baumettes par le col de Morgiou (fermée aux voitures de 7 h à 19 h du 12 juin au 30 août 2026) ; port de Morgiou et ses cabanons. Sugiton : sentier depuis Luminy, réservation obligatoire en 2026 (20-21 juin, 27 juin–30 août, 5-6 et 12-13 septembre). Bus 21 et B1 à Luminy (hors boîte).",
   risques=["Boîte haute (2,6 km) pour garder le cap Morgiou et le sommet du Puget : cadre de 2 604 m, photo du paquet à 0,64 m par pixel.",
            "Falaise ouest de Sugiton noire dans l'orthophoto d'avril 2026 ; celle de juin 2023 est à vérifier.",
            "Le Torpilleur et les Pierres Tombées : rochers détachés, éboulis, surplombs.",
            "Les falaises de Luminy (z 7976..8108) sont juste au nord du bord : coupées par le mur du district."]),
 'cal6': dict(
   lieux=[('candelle', 'La Grande Candelle', 7390, 9281), ('oeil-de-verre', "Calanque de l'Œil de Verre", 7571, 9734), ('devenson', 'Calanque du Devenson', 8763, 10088), ('cap-gros', 'Cap Gros', 7673, 8942)],
   acces="Aucune route : sentiers depuis Luminy et le col de la Gardiole (hors boîte), routes forestières fermées. Accès par la mer seulement pour les calanques.",
   risques=["La Candelle : 16,9 % de pentes > 60° à 0,5 m dans l'échantillon du plan, sauts de 21,8 m entre deux cellules, 34 % des points classés « végétation haute » sur la paroi (fausse canopée du MNH).",
            "Paroi nord de la Candelle noire dans l'ortho d'avril 2026 (ombre cuite).",
            "Falaises du Devenson : les plus hautes à pic sur la mer, surplombs probables ; candidates pour la « falaise vitrine » tirée du nuage de points (plan, option)."]),
 'cal7': dict(
   lieux=[('en-vau', "Calanque d'En-Vau", 10273, 10457), ('port-pin', 'Calanque de Port-Pin', 10956, 10312), ('eissadon', "Calanque de l'Eissadon", 9298, 10277), ('belvedere-en-vau', "Belvédère d'En-Vau", 9733, 10125)],
   acces="Aucune route : sentiers depuis le col de la Gardiole (hors boîte, au nord) et depuis Port-Miou (Cassis, hors carte). Les bateaux sont interdits dans En-Vau et Port-Pin (zones OSM ci-dessous).",
   risques=["La limite communale : la boîte s'arrête à x = 11100 m ; 3,5 ha à l'est de la ligne (rive ouest de Port-Miou, Cassis) gardent leur sol et leur photo mais perdent bâtiments et routes (clipcommune.py) ; 42 ha de plateau marseillais à l'est (vers les Mussuguières) restent hors carte.",
            "Le mur est du district coupe Port-Miou : on verra Cassis en relief lointain seulement.",
            "Parois d'En-Vau (le Doigt de Dieu, les Sirènes) : aiguilles fines, mal décrites à 1,5 m."]),
 'ile1': dict(
   lieux=[('jarre', 'Île de Jarre', -969, 11057), ('jarron', 'Jarron', -1414, 10891)],
   acces="Par la mer seulement. Calanque de la Cabre ; ancien lazaret.",
   risques=["Le MNT soude Jarre à Jarron : le détroit a été ouvert à la main pour le décor lointain (`cut` de mkiles.py) ; il faudra le même masque dans le paquet.",
            "Hauteurs inventées en mer : les triangles du MNT tendus entre les rochers (voir « mer »).",
            "Quand ile1 existera, `ILES_OWN` (42-iles.js) doit cacher la copie lointaine de Jarre : `jarre: 'global-ile1'`."]),
 'ile2': dict(
   lieux=[('riou', 'Île de Riou', 1308, 13540), ('plane', 'Île Plane (Calseraigne)', 1182, 12317), ('grand-congloue', 'Le Grand Congloué', 2254, 13477)],
   acces="Par la mer seulement. La vedette « Intégrale des Calanques » passe au large (tracé OSM).",
   risques=["Le plus grand cadre (2 952 m) pour 105 ha de terre : la photo du paquet est surtout de la mer ; pic de disque le plus haut de la série.",
            "Ne rejoint la carte que par Jarre (x −500..−100 à z = 11700) : à construire après ile1.",
            "Les Impérials et le Congloué : rochers isolés ; les îlots de moins de quelques m² de la limite communale peuvent manquer.",
            "`ILES_OWN` : `plane` et `riou` → 'global-ile2'."]),
}
def fr(v): return ('%.1f' % v).replace('.', ',')
for D in M['districts']:
    k = D['key']; f = os.path.join(Z, 'donnees', k + '.json')
    if not os.path.exists(f): continue
    s = json.load(open(f)); o = s['osm']; e = D.get('estimate', {}); n = NOTES.get(k, {}); b = D['box']
    L = ['# %s · `%s`' % (D['name'], D['id']), '',
         '*Préparé le 3 décembre 2026 (agent « préparation des calanques »). Comptes faits sur les sources ouvertes ; rien de gros téléchargé. Les données brutes du comptage : `donnees/%s.json`.*' % k, '',
         '## La boîte', '',
         '- Boîte (mètres du cadre de Marseille global, x vers l\'est, z vers le sud) : x %g..%g, z %g..%g, soit %g × %g m.' % (b[0], b[2], b[1], b[3], b[2] - b[0], b[3] - b[1]),
         '- Cadre bb9 : centre (%g, %g), demi-taille %d m (cellules de 1,5 m, n = %d).' % (D['frame']['centre'][0], D['frame']['centre'][1], D['frame']['half'], D['frame']['n']),
         '- Jointures : ' + ', '.join('%s (%s, %g..%g, %d m)' % (j['id'], j['edge'], j['span'][0], j['span'][1], j['length']) for j in D['joins']) + '.',
         '- Ligne pour `20-districts.js` : `%s`' % D['districts_js']['line'],
         '- Construction : `tools/pipeline/calanques/build-district.sh %s`.' % k, '- ' + D['why'], '']
    if e:
        L += ['## Estimations', '',
              '- Paquet : environ %s Mo (%d partie%s), %d bâtiments (BD TOPO : %d).' % (fr(e['pack_mb']), e['parts'], 's' if e['parts'] > 1 else '', e['buildings'], e['bdtopo_buildings']),
              '- Terre : %s km² (%d %% du cadre) ; point haut %s m.' % (fr(e['land_km2']).replace(',', ',', 1), round(100 * e['land_share_of_frame']), ('%.0f' % e['top_m']) if e['top_m'] is not None else '—'),
              '- Falaises : %s %% de la terre au-delà de 60° et %s %% au-delà de 45° (MNT LiDAR HD à 2 m ; à 0,5 m la part est plus forte).' % (fr(100 * e['cliffs_over_60deg']), fr(100 * e['slopes_over_45deg'])),
              '- Disque pendant la construction : environ %d Mo au plus fort (%d Mo de données IGN brutes), effacés à la fin ; make.sh environ %s min.' % (e['peak_disk_mb'], e['raw_ign_mb'], fr(e['make_minutes'])), '']
    t = o['trails']
    L += ['## Sentiers (OpenStreetMap, ODbL)', '',
          '- %d tronçons, %s km dans la boîte : ' % (sum(t['count'].values()), fr(t['km_total'])) + ', '.join('%s %d (%s km)' % (a, t['count'][a], fr(t['km'][a])) for a in sorted(t['count'])) + '.',
          '- Difficulté (`sac_scale`, km) : ' + ', '.join('%s %s' % (a if a != '-' else 'non renseignée', fr(v)) for a, v in t['sac_scale_km'].items()) + '.',
          '- Pour le jeu : tracés seulement, sans noms de GR ni balisage (décision d\'Arthur).', '',
          '## Routes et accès', '', '- ' + n.get('acces', ''),
          '- Voies OSM dans la boîte : ' + ('; '.join('%s (%s, %d m)' % (r['name'], r['highway'], r['m']) for r in o['roads'][:12]) or 'aucune') + '.']
    if o.get('access'): L.append('- Restrictions d\'accès notées : ' + '; '.join(o['access']) + '.')
    if o.get('barrier'): L.append('- Barrières : ' + ', '.join('%s %d' % kv for kv in o['barrier'].items()) + '.')
    if o.get('bus_stop'): L.append('- Arrêts de bus : ' + ', '.join(o['bus_stop']) + '.')
    bt = s['bdtopo']
    L += ['', '## Cabanons et bâtiments', '',
          '- BD TOPO : %d bâtiments (nature : %s ; usage : %s) ; %d de moins de 60 m² (cabanons), surface médiane %s m² ; hauteur médiane %s m, max %s m.' % (
              bt['count'], ', '.join('%s %d' % kv for kv in bt['nature'].items()) or '—', ', '.join('%s %d' % kv for kv in bt['usage'].items()) or '—', bt['under_60m2'], fr(bt['median_m2']),
              fr(bt['height_median']) if bt['height_median'] else '—', fr(bt['height_max']) if bt['height_max'] else '—'),
          '- OpenStreetMap : ' + (', '.join('%s %d' % kv for kv in o['buildings_osm'].items()) or 'aucun') + '.']
    if o.get('vestiges'): L.append('- Vestiges (OSM) : ' + '; '.join('%s ×%d' % kv for kv in o['vestiges'].items()) + '.')
    if o.get('port'): L.append('- Port : ' + ', '.join('%s %d' % kv for kv in o['port'].items()) + '.')
    nm = o['names']; cat = lambda ks: [x for x in nm if x[2] in ks]
    def lst(xs): return ', '.join('%s (%d, %d%s)' % (x[3], x[0], x[1], ', %s m' % x[4] if x[4] else '') for x in xs) or '—'
    L += ['', '## Lieux nommés (OSM ; x, z en mètres)', '',
          '- Calanques et anses : ' + lst(cat(('bay',))) + '.', '- Plages : ' + lst(cat(('beach',))) + '.', '- Caps et pointes : ' + lst(cat(('cape', 'peninsula'))) + '.',
          '- Sommets et cols : ' + lst(cat(('peak', 'saddle'))) + '.', '- Lieux-dits, îlots, belvédères : ' + lst(cat(('locality', 'islet', 'viewpoint', 'neighbourhood', 'quarter', 'coastline', 'rock', 'square'))) + '.',
          '- Falaises nommées (OSM) : %s km de `natural=cliff`, %d noms ; sites d\'escalade : %d points, %d voies tracées ; grottes : %d.' % (fr(o['cliffs_km']), len(cat(('cliff',))), o.get('climbing', {}).get('nodes', 0), o.get('climbing', {}).get('ways', 0), o.get('caves', {}).get('n', 0)),
          '', '### Liens `?lieu=` proposés', '', '(`LIEUX` de `25-lien.js` prend des unités de jeu : mètres / 4.)', '']
    for slug, name, x, z in n.get('lieux', []):
        L.append("- `['%s', '%s', %g, %g]`" % (slug, name.replace("'", "\\'"), x / 4, z / 4))
    p = s['panoramax']
    L += ['', '## Panoramax (comptage seul, rien téléchargé)', '',
          '- %d images dans la boîte, dont %d panoramas 360°.' % (p['pictures'], p['panoramas_360']) + (' Appareils : %s. Licences : %s. Années : %s. Producteurs : %s.' % (
              ', '.join('%s %d' % kv for kv in p['cameras'].items()), ', '.join('%s %d' % kv for kv in p['licences'].items()), ', '.join('%s %d' % kv for kv in p['years'].items()),
              ', '.join('%s %d' % kv for kv in p['producers'].items())) if p['pictures'] else ' Pas de façades photographiées possibles : bâtiments dessinés (recette bb9).'),
          '', '## Zones maritimes (OSM)', '']
    if o['maritime']:
        for m in o['maritime']: L.append('- %s : %s%s%s (`%s`).' % (m['kind'], m['name'] or 'sans nom', ', ' + m['restriction'] if m['restriction'] else '', ', ' + m['category'] if m['category'] else '', m['osm']))
    else: L.append('- Aucune dans la boîte.')
    r = s['relief']
    L += ['', '## Risques connus', '']
    L += ['- ' + x for x in n.get('risques', [])]
    L += ['- Mer : %s ha de cellules en mer à plus de 5 m dans le MNT (hauteurs inventées, jusqu\'à %s m) ; cellules sans donnée : %s %%.' % (fr(r['sea_over_5m_ha']), fr(r['sea_over_5m_max']), fr(100 * r['nodata_share'])),
          '- Commune (polygone BD TOPO) : %s ha de terre de Marseille dans la boîte ; %s ha à l\'est de la limite avec Cassis.' % (fr(D['commune']['marseille_land_ha']), fr(D['commune']['east_of_line_ha'])),
          '- Données : pas de panoramas de façades sauf mention ci-dessus ; bathymétrie absente (Litto3D en v2) ; ortho de juin 2023 (fin de printemps, décision d\'Arthur).',
          '', '## Sources', '', '- OpenStreetMap (Overpass, miroir maps.mail.ru), © contributeurs OpenStreetMap, ODbL 1.0, 3 décembre 2026.',
          '- IGN Géoplateforme (WFS BD TOPO V3 `batiment`, WMS-R LiDAR HD MNT à 2 m), Licence Ouverte 2.0, 3 décembre 2026.',
          '- Panoramax, catalogue fédéré api.panoramax.xyz (recherche seulement), 3 décembre 2026.', '']
    open(os.path.join(Z, k + '.md'), 'w').write('\n'.join(L)); print('wrote', k + '.md')
