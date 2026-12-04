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

## Un voisin construit et montré sans tâche longue (4 décembre 2026)

Objectif : aucune tâche de plus de 50 ms en vol quand un quartier voisin se construit et apparaît. Mesuré sur le Mac du propriétaire (M1 Pro, `GL=gpu`), avec les tests d'autres agents qui tournaient en même temps : la charge moyenne est notée pour chaque mesure.

**La traversée** (`cross.py`) : de la Pointe Rouge vers Montredon (global-cal0), puis retour. Tâches longues après 1,5 s de vol, référence `integration` 8374d4c contre cette branche :

| | référence (charge 5 → 14) | après (charge 16 → 4) |
|---|---|---|
| tâches longues | 40 (12 de plus de 100 ms), 3,95 s en tout | 11 (aucune de plus de 100 ms), 0,68 s |
| pire tâche | 229 ms | 89 ms |
| tranches de construction | 50 à 178 ms | 53 à 62 ms |
| envoi des textures | 69 à 229 ms d'un bloc | bandes de 50 à 81 ms |
| `districtFar` au changement de quartier | 52 à 86 ms | sorti du changement de quartier |

Après la dernière passe (segments de construction, 4 décembre, 1 h, charge 25 à 90) : le plus long segment entre deux `yield` est de 36 ms pour global-cal1 (c'était 86 ms), 25 ms pour cal0 et 22 ms pour s4. Une tranche dure au plus le budget (6 ms) plus un segment. Le plus long qui reste est `natureCliffs` (52-nature.js).

**Global-cal1.** Avant : des tranches de 174 ms et des pointes de 190 à 250 ms, même sans la nature. Ces pointes venaient :
- de `farSea` ;
- du front des bords de toits ;
- des centiles par bâtiment ;
- de la fin de `buildCityGen` (sol le plus bas, sol des falaises, collisions des monuments) ;
- des passes du relief lointain ;
- de la fin d'une construction (murs, relief lointain, compilation), d'un bloc.

Tout cela est maintenant découpé. Dans la traversée prolongée jusqu'à cal1 (machine chargée, 4 → 30), la pire tranche était de 84 ms, avant la dernière passe.

**Le vol de référence** (`bench.sh`), même soirée. Cette branche (charge 259 → 8) contre la référence 8374d4c (charge 8 → 11) :

| | référence | après |
|---|---|---|
| tâches longues | 64, 8,3 s | 10, 1,9 s |
| pire tâche | 837 ms | 385 ms |
| images de plus de 100 ms | 25 | 7 |
| `frame()` moyenne / 95e centile | 7,2 / 11,8 ms | 4,5 / 8,5 ms |
| textures sur la carte à la fin | 2,5 Go | 2,5 Go |

Hors démarrage, les tâches longues de la nouvelle mesure tombent toutes autour de la téléportation à Arenc, un saut fait sous un fondu au noir : un envoi de 300 ms pendant ce saut, des compilations. Il en reste une seule en vol : 60 ms, `districtFar` 35 ms et `updateBus` 21 ms.

**La mémoire JS** monte et descend de 700 Mo à 1,9 Go pendant le vol, dans les deux constructions (ramasse-miettes). Fin de vol : 742 Mo après, 702 Mo pour la référence. La hausse de 696 à 924 Mo vue une fois tenait au moment du ramassage, pas à une fuite.

**Ce qui a été fait :**
- Le gzip d'un pack est décompressé dans un worker (`cityGunzip`).
- Les grandes images partent par bandes de 128 lignes, deux bandes et 5 ms par image au plus (`texBands` : appels GL directs, mipmaps à la fin). Cela vaut pour les textures d'un voisin, ses masques de rues et de peinture, et les pages de façades chargées en vol (`texSendLater`).
- `buildCityGen` est découpé finement :
  - les passes sur toute la grille ;
  - le sol, les toits, les arbres, le mobilier, les monuments, les collisions ;
  - `addTiledGen`, `cityNormalsGen` (les mêmes normales que three.js, au bit près), `farSeaGen` ;
  - les normales du relief lointain, calculées une fois à la construction.
- La fin d'une construction est étalée sur les images suivantes (`districtJobEnd`).
- Le serveur de test sert les packs en binaire. Avant, l'inspecteur les décodait en texte, environ 180 ms par pack, un coût que le joueur n'a jamais.

**LITE et global-cal1** (51,6 Mo de grilles de collision, 14 s pour `districtGoto`). Proposition, pas encore faite : garder `gnd`, `roof` et `ids` au pas de 3 m sous LITE, environ 11 Mo. Pour cela, chaque lecteur de ces grilles doit prendre le pas plus grossier : `groundAt`, `natureGround`, `natureCliffs`, `cityCell`, `citySurf`, `cityCollide`, `10-monde`, l'IA. Il faudrait aussi construire par tranches derrière le fondu au noir.

## Les loisirs de Marseille global (60-loisirs.js, 4 décembre 2026)

Parapentes, chevaux, surf, Grande Roue, feux d'artifice, Canadairs, kitesurf, cerfs-volants, plongeurs, trains de Saint-Charles, BASE jumper, goélands et avirons. Ce qui a été fait après les deux revues de l'optimiseur et l'audit d'Arthur :
- Construction : un sujet n'est construit qu'à portée. Toutes les constructions passent par `loisRun`, 3 ms par image au total, un sujet à la fois. Rien ne se construit pendant qu'un quartier se construit (`dist.job`) ni pendant une course chronométrée. La roue, les chevaux, le surf, les Canadairs, les trains et les parapentes sont des générateurs.
- Compilation et dessin : chaque sujet est compilé hors scène (`fxCompile`) avant d'être montré, puis découpé par une sphère qui couvre sa zone. Un sujet très loin de sa portée est libéré.
- Feux d'artifice : seule la fenêtre des étoiles vivantes est calculée et envoyée (`addUpdateRange`).
- Canadairs : l'écume et les embruns ne sont envoyés que quand ils bougent.
- Allocations : aucune par image.
- Qualité : rien sous LITE ni en « basse » ; en « moyenne », 8 parapentes et 4000 étoiles.

Mesuré par `k80.py` (`PART=perf` et le reste) sur le M1 Pro, `GL=gpu`, branche `loisirs` fusionnée avec `integration` 627ec6a, machine chargée (charge 8 à 10, d'autres tests en cours) :
- Tranches de construction, maximum par sujet en ms (nombre de tranches, total) : surf 14,3 (13, 85) ; parapentes 7,0 (34, 132) ; base 7,2 (2, 13) ; roue 6,8 (40, 153) ; chevaux 6,1 (19, 73) ; trains 5,8 (11, 45) ; feux 4,8 (3, 12) ; Canadairs 4,5 (6, 18) ; avirons 4,5 ; cerfs-volants 1,4 ; goélands 1,2. Une passe plus tôt, sur la même logique avant l'audit : feux 25,9 une fois, le reste sous 9.
- `loisFrame` hors construction : 0,05 à 0,42 ms en moyenne par image (Escalette, hippodrome, roue de nuit avec un spectacle, plage de l'Huveaune). Son maximum, 7,5 ms, est une image qui contenait une tranche de construction.
- Temps d'image avec et sans les loisirs : trop bruités sur cette machine chargée pour conclure (écarts de 10 à 75 ms entre deux séries au même endroit). À refaire machine calme.
- Non vérifié : un téléphone (le module y est coupé), Windows, une machine lente (les tranches sont bornées en ms, donc elles s'allongent en nombre d'images, pas en durée).

## Ce qui reste

- Envois de textures pendant un saut (300 ms à l'arrivée à Arenc, sous le fondu) : le quartier montré d'un coup.
- Le premier dessin d'un voisin envoie ses géométries (`bufferData`, 20 à 40 ms trois fois de suite) : three.js n'offre pas de moyen public de les envoyer à l'avance.
- `natureCliffs` (36 ms d'un bloc dans cal1) ; `updateBus` / `tramDistrict` (20 à 80 ms quand un quartier change) ; des compilations de shaders tardives (`getProgramInfoLog`, 30 à 100 ms).
- Les tranches sont comptées en cellules et en objets, pas en millisecondes : sur une machine trois fois plus lente, elles durent trois fois plus longtemps.
- Le démarrage : le premier quartier est construit d'un bloc (5 à 7 s de tâche longue derrière l'écran de chargement) ; on pourrait le construire par tranches derrière la barre de progression.
- Les modules qui gardent un état global pendant la construction (vélodrome, MUCEM, fête…) le font comme avant : entre deux tranches, rien de ce qu'ils posent n'est encore relié à la ville affichée, mais ce n'est pas vérifié module par module.
- Non vérifié : un vrai joueur au clavier ou à la manette, un vrai écran Retina en « ultra », Windows, l'application de bureau.
