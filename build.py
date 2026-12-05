import pathlib
src = pathlib.Path(__file__).parent / 'game-src'      # the game's own page, without the React shell: the test harness (tools/tests) and play.html
css = (src/'style.css').read_text()
body = (src/'body.html').read_text()
import base64
import sys
# --inline: one file that carries the home level (for a copy of the game with nothing beside it); otherwise the level is fetched from data/marseille.pack when it is asked for
inline = ('<script type="application/octet-stream" id="data-marseille">' + base64.b64encode((src.parent/'data'/'marseille.pack').read_bytes()).decode() + '</script>') if '--inline' in sys.argv else ''
# three.js r180 is served from the repository (vendor/three: the two build files and the add-ons the game imports, MIT licence beside them).
# --inline or --cdn: from jsDelivr instead, for a copy of the page that has no vendor/ folder beside it.
three = 'https://cdn.jsdelivr.net/npm/three@0.180.0/' if '--inline' in sys.argv or '--cdn' in sys.argv else './vendor/three/'
js = '\n'.join((src/f).read_text() for f in ['01-core.js','01b-art.js','01c-physics.js','01d-room.js','02-drone.js','03-dog.js','05-fx.js','06-replay.js','07-city.js','08-place.js','09-cannon.js','10-monde.js','11-landmarks.js','12-streets.js','13-monuments.js','14-trott.js','15-ambiance.js','16-fete.js','17-longchamp.js','18-livraison.js','19-mucem.js','20-districts.js','21-velodrome.js','22-sud.js','23-depart.js','24-concert.js','25-lien.js','26-port.js','27-tram.js','28-bateaux.js','29-lampes.js','30-bus.js','31-trafic.js','32-circuit.js','33-freestyle.js','34-vent.js','35-quartier.js','36-arche.js','37-voitures.js','38-pro.js','39-ecran.js','40-colin.js','41-ia.js','41-viral.js','42-communaute.js','42-iles.js','43-vie.js','44-meteo.js','45-acro.js','46-radio.js','47-accueil.js','48-tuto.js','49-editeur.js','50-chrono.js','51-succes.js','52-nature.js','53-son.js','54-replay-vehicules.js','55-secours.js','56-feu.js','57-teinte-photo-jour.js','58-toits-cheminees-lidar.js','59-terrasses-marches.js','60-loisirs.js','61-rival.js','62-manette.js','63-carnet.js','66-presence.js','67-relance.js','68-tarpin-fort.js','64-spots.js','65-canopee.js','69-i18n.js','70-clip.js','71-arcade.js','72-realisme.js','04-game.js'])
html = f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Tarpin Haut · Marseille à vol de drone</title>
<meta name="description" content="Pilotez un drone au-dessus de Marseille dans votre navigateur : 51 000 immeubles reconstruits d'après les données ouvertes, du Vieux-Port au Vélodrome. Cherchez votre rue et décollez. Gratuit, sans installation.">
<meta name="theme-color" content="#0b0e12">
<meta property="og:title" content="Tarpin Haut · Marseille à vol de drone">
<meta property="og:site_name" content="Tarpin Haut">
<meta property="og:description" content="Cherchez votre rue, décollez : tout Marseille en 3D dans le navigateur, du Vieux-Port au Vélodrome. Gratuit, sans installation.">
<meta property="og:type" content="website">
<meta property="og:locale" content="fr_FR">
<meta property="og:image" content="https://atoll92.github.io/drone-au-bureau/landing/partage.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%230b0e12'/%3E%3Cg fill='none' stroke='%23ff7a1a' stroke-width='4'%3E%3Cellipse cx='16' cy='25' rx='11' ry='4'/%3E%3Cellipse cx='48' cy='25' rx='11' ry='4'/%3E%3Cpath d='M16 29v7h32v-7M27 36l4 9h2l4-9'/%3E%3C/g%3E%3C/svg%3E">
<style>
@font-face{{font-family:"Big Shoulders Display";font-weight:800;font-style:normal;font-display:swap;src:url(landing/fonts/big-shoulders-display-latin-800-normal.woff2) format("woff2")}}
@font-face{{font-family:"Big Shoulders Display";font-weight:900;font-style:normal;font-display:swap;src:url(landing/fonts/big-shoulders-display-latin-900-normal.woff2) format("woff2")}}
@font-face{{font-family:"Barlow";font-weight:400;font-style:normal;font-display:swap;src:url(landing/fonts/barlow-latin-400-normal.woff2) format("woff2")}}
@font-face{{font-family:"Barlow";font-weight:500;font-style:normal;font-display:swap;src:url(landing/fonts/barlow-latin-500-normal.woff2) format("woff2")}}
@font-face{{font-family:"Barlow";font-weight:600;font-style:normal;font-display:swap;src:url(landing/fonts/barlow-latin-600-normal.woff2) format("woff2")}}
@font-face{{font-family:"Share Tech Mono";font-weight:400;font-style:normal;font-display:swap;src:url(landing/fonts/share-tech-mono-latin-400-normal.woff2) format("woff2")}}
</style>
<style>
{css}</style>
<script type="importmap">
{{"imports":{{"three":"{three}build/three.module.min.js","three/addons/":"{three}examples/jsm/"}}}}
</script>
</head>
<body>
{body}
{inline}
<script type="module">
{js}</script>
</body>
</html>
"""
import sys, re
if '--release' in sys.argv: html = re.sub(r'\nwindow\.__game = .*?;\n', '\n', html)
out = pathlib.Path(__file__).parent / (sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else 'jeu-seul.html')      # in the repository: --out play.html (index.html is the landing page there)
out.write_text(html)
print('built', out, len(html), 'bytes')
