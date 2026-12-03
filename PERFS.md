# Performances : budget, mesure de référence, chiffres

## Le budget

- Une image : 16,7 ms (60 i/s) sur le M1 Pro en qualité « haute » ; le travail du moteur (`frame()`, CPU) sous 8 ms au 95e centile.
- Aucune tâche longue de plus de 100 ms pendant un vol, hors démarrage et hors saut (carte des départs, circuit dans un autre quartier : ceux-là passent par un fondu au noir).
- Mémoire des textures sur la carte graphique : moins de 2,5 Go après le vol de référence (on n'y garde que les quartiers à moins de `dist.far`, 1 700 m).
- « Ultra » : jamais choisi d'office ; seulement à la demande ou après l'essai de cadence (`watchFrameRate`).

## Le vol de référence

`tools/tests/perf/bench.sh TAG` (voir l'en-tête du script) : construit le jeu seul, y injecte l'instrumentation (`inject.final.js` : durée des fonctions du moteur, appels WebGL bloquants, octets de textures alloués sur la carte, tâches longues, une ligne par image), puis `flight.py` vole en temps réel sur le GPU du Mac (`GL=gpu`), qualité « haute », 1280 × 720 : Vieux-Port → Catalans → Corniche → Endoume → Prado (12 à 35 m/s, 12 m au-dessus du sol), téléportation à Arenc, 12 s de vol stationnaire, puis la Joliette. Environ 4 minutes. `sum.py` résume, `analyze.py` détaille les 25 pires tâches longues et le coût par image de chaque module.
`tools/tests/perf/bench.sh TAG back.py` : un quartier quitté (au-delà de `dist.far`) est libéré, puis reconstruit et redessiné au retour, sans erreur (Catalans → Arenc → centre → Catalans).
`RAW=<page construite> bench.sh …` mesure une autre construction (la référence : `git archive <commit> build.py game-src`, puis `build.py --out`).

Les chiffres bougent beaucoup avec la charge de la machine (d'autres agents lançaient des tests en même temps : charge moyenne de 5 à 25). Comparer deux mesures prises dans les mêmes conditions.

## Les chiffres

| | audit (3 déc., charge faible) | référence du jour (`base0`) | A, E, F, G, H, I (`a1`) | + B, C, D (`b2`) |
|---|---|---|---|---|
| tâches longues pendant le vol | 31, 11,5 s en tout | 50, 28,4 s | 49, 27,0 s | 78, 9,7 s |
| pire tâche longue | 1,8 s (3,4 s profilé) | 6,9 s | 4,6 s | 0,38 s |
| pire image | 1,8 s | 6,9 s | 4,6 s | 0,63 s |
| images de plus de 100 ms | 24 | 34 | 38 | 34 |
| `frame()` moyenne / 95e centile | 5,1 / 7,8 ms | 8,7 / 12,2 ms | 8,6 / 13,4 ms | 7,0 / 12,6 ms |
| textures sur la carte, fin du vol | 3,6 Go (2,9 à 3,6) | 5,5 Go | 2,5 Go | 2,5 Go |
| packs gardés en mémoire à la fin | 7 | 7 | 2 | 2 |

Démarrage (`?lieu=vieux-port`, chargement compris) : 16 tâches longues, 10,3 s, la pire 7,0 s (référence) ; 17, 11,5 s, la pire 5,2 s (après) : le premier quartier se construit toujours d'un bloc.

## Ce qui a été fait (3 décembre 2026)

- **A, mémoire.** Les textures d'un pack (photo aérienne, photo du contexte, masques de rues et de peinture, pages de façades) sont marquées `userData.own` (`cityTexOwn`), leur ImageBitmap fermé dès l'envoi à la carte (comme LITE le faisait déjà), et le pack est alors « dépensé ». `districtDrop` et `disposeCity` libèrent géométries, matériaux et textures que plus rien d'autre dans la scène n'utilise (`cityGroupFree`), puis le pack (`cityPackFree`) : un quartier au-delà de `dist.far` est rechargé (cache HTTP) et reconstruit au retour. `loadCityData` ne rend jamais un pack dépensé, sauf celui de la ville affichée.
- **E.** `districtFar` : normales calculées une fois sur toute la grille, un seul tampon d'index `Uint32Array` réécrit en place (`addUpdateRange`, `setDrawRange`) au lieu d'un nouvel index et d'un `computeVertexNormals` à chaque changement.
- **F.** `captureCityEnv` dessine une face du cube par image (six images, puis le PMREM), 128 px hors « ultra » (512 en « ultra ») ; la sonde précédente reste en place jusque-là.
- **G.** `initAudioSoon` : le contexte audio est ouvert au repos après la première touche ou le premier clic, ou au repos après le décollage, jamais dans la tâche du décollage.
  Le son du 4 décembre 2026 (`53-son.js`, mesuré par `tools/tests/son.py`, M1 Pro) : fil principal 0,0044 ms par image, sans allocation ; graphe construit une fois (1,1 ms ; `initAudio` en tout 8 à 18 ms au repos) ; fil audio, rendu hors ligne de 10 s du bus entier : 190–200 ms avant, 260–300 ms après sans rivaux (+0,9 % d'un cœur), 364 ms avec trois rivaux (leurs voix ne sont construites qu'au premier rival entendu) ; sous LITE, un seul passe-bas et pas de compresseur moteur (270 ms avec rivaux).
- **H.** `qualityAuto()` rend « haute » sur le bureau ; « ultra » vient après un essai : à pleine cadence en « haute », 45 images en « ultra », gardé seulement à 55 i/s ou plus (`tarpin-ultra-essai` = `oui` / `non`). « Ultra » : dpr 1,5 au plus, GTAO à demi-taille au-dessus d'une ville, liste de ce qui ne fait pas d'occlusion recueillie une fois par seconde au lieu d'un parcours de la scène à chaque image.
- **I.** Les tuiles de la ville (`addTiled`) et leurs LOD ont `matrixAutoUpdate = false`, leur matrice faite une fois.
- **D, C.** Un quartier voisin construit n'entre pas tout de suite dans la scène : `compileAsync` en arrière-plan, puis une texture par image (`renderer.initTexture`), puis le groupe est ajouté (`districtStage`). Un passage de frontière vers un voisin pas encore prêt le montre aussitôt ; un saut (`districtGoto`) l'attend, puis repart d'un fondu au noir (`fx.fade = 0`).
- **B.** `buildCity` est devenu le générateur `buildCityGen` (des `yield` entre les grandes boucles : hauteurs des toits, sol, murs par paquets de 128 bâtiments, pages de façades, toits, arbres, mobilier, relief lointain, collisions). Un voisin se construit par tranches de 6 ms par image (`districtJobStart` / `districtJobStep`, `DIST_BUDGET`), la ville du moment mise de côté autour de chaque tranche (`cityState` / `citySet`). `buildCity` (la ville qu'on ouvre, `districtBuild` lors d'un saut) le fait tourner d'un trait.

## Ce qui reste

- Envois de textures encore de 150 à 250 ms d'un bloc (`texSubImage2D`) : les pages de façades en pleine résolution chargées en vol (`updateFacadeLod`) et un voisin montré avant d'être prêt. Pistes : `createImageBitmap` avec `premultiplyAlpha: 'none'` et `colorSpaceConversion: 'none'` pour éviter une conversion au moment de l'envoi, pages plus petites, textures compressées (KTX2 / Basis).
- Les morceaux de `buildCityGen` qui restent d'un bloc : un grand `computeVertexNormals` (toits, sol) et les `addTiled` qui le suivent ; les aides appelées d'un trait (monuments, `colinExtras`, `farSea`). Les couper demande de passer un générateur dans ces fonctions.
- Le démarrage : le premier quartier est construit d'un bloc (5 à 7 s de tâche longue derrière l'écran de chargement) ; on pourrait le construire par tranches derrière la barre de progression.
- Les modules qui gardent un état global pendant la construction (vélodrome, MUCEM, fête…) le font comme avant : entre deux tranches, rien de ce qu'ils posent n'est encore relié à la ville affichée, mais ce n'est pas vérifié module par module.
- Non vérifié : un vrai joueur au clavier ou à la manette, un vrai écran Retina en « ultra », Windows, l'application de bureau.
