"""The lighting dataset as mklampes.py reads it, from its CSV (3 December 2026: the shell reaches datasud.fr; before, the cut was made in
the owner's Chrome). « Marseille - Eclairage 2023 », Ville de Marseille, Licence Ouverte 2.0:
https://www.datasud.fr/fr/dataset/datasets/858/resource/1013/download/ (6.4 MB, COLLECTIVITE_NOM, ..., DOMAINE, CATEGORIE_OUVRAGE, LATITUDE, LONGITUDE).
   python3 csv2carte.py <in.csv> <out.json>        keeps the lon/lat box 5.25..5.45, 43.22..43.40 (the converters' box and more); with CALANQUES=1, 5.25..5.55, 43.15..43.40"""
import csv, json, sys, os
LAT0, LON1 = (43.15, 5.55) if os.environ.get('CALANQUES') else (43.22, 5.45)      # CALANQUES=1: down to the south of Riou and east to Cassis (3 December 2026)
cats, P = [], []
for r in csv.DictReader(open(sys.argv[1], encoding='utf-8-sig')):
    try: la, lo = float(r['LATITUDE']), float(r['LONGITUDE'])
    except ValueError: continue
    if not (5.25 < lo < LON1 and LAT0 < la < 43.40): continue
    c = r['CATEGORIE_OUVRAGE']
    if c not in cats: cats.append(c)
    P += [round(lo * 1e6), round(la * 1e6), cats.index(c) + (0 if r['DOMAINE'] == 'Eclairage public' else 100)]
json.dump({'src': 'Ville de Marseille, Eclairage 2023, Licence Ouverte 2.0', 'cats': cats, 'pts': P}, open(sys.argv[2], 'w'), separators=(',', ':'))
print(len(P) // 3, 'points')
