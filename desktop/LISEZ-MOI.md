# Tarpin Haut — version desktop (Steam, macOS et Windows)

La version desktop est le même jeu que sur le site, emballé dans Electron (un Chromium fourni avec l'application). Tout est sur le disque, rien n'est téléchargé en jouant, et la qualité « Ultra » n'existe que là.

## Ce qui change par rapport au navigateur

| | Navigateur (haute) | Desktop (ultra) |
|---|---|---|
| Résolution | jusqu'à 1,5× | native, jusqu'à 2× (Retina) |
| Anticrénelage | MSAA 2× | MSAA 4× |
| Ombres du soleil sur la ville | 2048 px sur 120 m autour du drone | 4096 px sur 288 m |
| Occlusion ambiante (GTAO) | pièce seulement | pièce **et ville** (rues, cours, pieds d'immeubles) |
| Distance de détail (arbres, lampadaires, voitures, toits et sol fins) | ×1 | ×2 |
| Façades photographiées en pleine résolution | 3 pages à moins de 240 m | 6 pages à moins de 520 m |
| Reflets (sonde d'environnement) | 256 px | 512 px |
| Filtrage anisotrope | 8× | 16× (selon la carte) |
| Version allégée « téléphone » | possible | jamais |

Le menu propose « Qualité : auto / ultra / haute / moyenne / basse ». En auto, le jeu démarre en ultra et redescend tout seul (résolution dynamique, puis haute) si l'image passe sous ~28 i/s. Le menu a aussi « Plein écran » (ou F11, ou Alt+Entrée) et « Quitter le jeu ». Les photos (O) et les films vont dans Images/Tarpin Haut et Vidéos/Tarpin Haut.

## Les musiques commerciales : à régler avant la vente

Les quatre morceaux du dépôt (JuL, Fonky Family, Mad Rey, Casual Gabberz) sont **exclus par défaut** de la version desktop : les vendre sur Steam demande l'accord des ayants droit (labels, éditeurs, SACEM). Les lieux concernés (Friche, la Plaine, Vélodrome, concert) restent alors silencieux, sans erreur. Pour les inclure : `TARPIN_MUSIQUE=1` (ou la case « musique » de la CI), seulement avec les licences.

## Construire

Prérequis : Node 22, Python 3.

```sh
npm install --legacy-peer-deps          # à la racine du dépôt
cd desktop && npm install
npm run prepare-game                    # construit le jeu dans desktop/game (sans les musiques commerciales)
npm start                               # le lance dans sa fenêtre
npm run dist:mac                        # sur un Mac : release/mac-universal/Tarpin Haut.app + .dmg
npm run dist:win                        # sur Windows : release/win-unpacked/ + installateur
```

Le plus simple : la CI GitHub (`.github/workflows/desktop.yml`). Actions > « Desktop builds » > Run workflow, ou pousser un tag `v1.0.0`. Elle construit les deux versions sur des machines Mac et Windows de GitHub et les met en artefacts (`Tarpin-Haut-mac`, `Tarpin-Haut-windows`).

## Signer (indispensable pour vendre sur Mac)

Sans signature, macOS refuse d'ouvrir une application téléchargée. Il faut un compte Apple Developer (99 $/an), puis dans les secrets du dépôt GitHub :

- `CSC_LINK` : le certificat « Developer ID Application » exporté en .p12, encodé en base64 ; `CSC_KEY_PASSWORD` : son mot de passe
- `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` (créé sur appleid.apple.com), `APPLE_TEAM_ID` : pour la notarisation

Windows : Steam n'exige pas de signature. Un certificat de signature de code (`WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`) évite l'avertissement SmartScreen pour l'installateur hors Steam.

## Mettre sur Steam

1. Steamworks : payer le Steam Direct (100 $), créer l'app ; noter l'App ID et créer deux dépôts (Windows, macOS).
2. Écrire l'App ID dans `desktop/steam_appid.txt` (un seul nombre) : l'overlay Steam et, plus tard, les succès s'activent (`steamworks.js`). Sans ce fichier le jeu tourne hors Steam comme avant.
3. Décompresser les artefacts de la CI dans `desktop/release/` (`win-unpacked/` et `mac-universal/Tarpin Haut.app`).
4. Installer steamcmd, puis `APP_ID=… DEPOT_WIN=… DEPOT_MAC=… STEAM_USER=… desktop/steam/upload.sh "v1.0.0"`. steamcmd demande lui-même le mot de passe et le code Steam Guard.
5. Dans Steamworks, options de lancement : Windows `Tarpin Haut.exe`, macOS `Tarpin Haut.app`. Mettre la build sur une branche bêta, tester, puis la passer en « default ».

Pour la fiche Steam : jeu en français, configuration conseillée = un GPU dédié ou un Mac Apple silicon, 16 Go de mémoire, 1 Go de disque. Les crédits (IGN, OpenStreetMap, Panoramax, Sketchfab CC BY, Matthieu Colin…) sont dans le menu du jeu.

## Pour les développeurs

- `main.cjs` : la fenêtre, le schéma `app://tarpin/` qui sert `game/` (contexte sécurisé : WebCodecs, manettes, verrouillage du pointeur), Steam, la capture « Filmer » (la fenêtre du jeu ; avec le son sous Windows seulement).
- `preload.cjs` : `window.tarpinDesktop` (plein écran, quitter, Steam). Le moteur s'en sert pour `DESKTOP` (game-src/01-core.js).
- `?desktop=1` dans un navigateur imite la version desktop (qualité ultra) ; `?gl=force` dessine tout même sur le rendu logiciel des tests.
- `TARPIN_DEVTOOLS=1` ouvre les outils de développement (F12) dans une version empaquetée ; `TARPIN_QUERY="lieu=mucem"` ouvre le jeu sur un lieu.

## Scores en ligne et radios USB (ajouté à la fusion, nuit du 2 au 3 décembre 2026)

- **Scores, parcours publiés, classements** : l'appli transmet les appels `/api/…` du jeu au serveur des scores. Son adresse se donne au moment d'empaqueter, dans `desktop/api_base.txt` (une ligne, `https://…`, sans `/` final), ou par la variable `TARPIN_API`. Sans adresse ou sans réseau, le jeu marche hors ligne et garde les scores sur la machine.
- **Radios USB** : le lien DJI (port série) et le « Diagnostic USB » (HID) sont autorisés. Electron n'a pas de fenêtre de choix d'appareil : l'appli prend la radio DJI si elle est branchée, sinon un appareil d'un fabricant de radios connu. Pas encore essayé avec une vraie radio.
- **`deploy/installer.sh` n'a pas été gardé** : il installait Caddy, qui aurait pris les ports 80 et 443 au nginx de ton serveur (turbogazette). Le serveur s'installe avec `deploy/` (nginx, SQLite).


## Manette, Steam Cloud et présence enrichie (4 décembre 2026, en vue du « Steam Deck Verified »)

Le jeu se joue maintenant entièrement à la manette : la croix (ou le stick gauche) déplace un cadre jaune sur les boutons du menu, des fenêtres et des cartes, A valide, B revient en arrière, LB / RB changent d'onglet, Start met en pause, le stick droit fait défiler. En vol, Select (« View » sur le Steam Deck) donne la croix aux boutons de l'écran (tutoriel, éditeur, « Quitter la mission »…) pendant que les sticks continuent de piloter. Sur un champ de texte, A ouvre le clavier de Steam quand il est disponible (Big Picture, Steam Deck). Le menu a un bouton « Carnet de vol » : succès, médailles, brevet, quartiers survolés, kilomètres.

### Steam Cloud (à régler une fois dans Steamworks)

Le jeu écrit la progression de l'appareil (records, fantômes, succès, brevet, carnet, quartier, réglages de vol et de son, circuits, parcours de l'éditeur, scores locaux) dans un seul fichier, `cloud/progression.json`, dans le dossier de l'application : `%APPDATA%\Tarpin Haut\cloud\` sur Windows (et donc aussi sur le Steam Deck, qui fait tourner la version Windows), `~/Library/Application Support/Tarpin Haut/cloud/` sur Mac. Restent sur chaque machine : la qualité d'image, la clé d'appareil du serveur de scores, les caches.

Dans Steamworks, page de l'application :
1. **App Admin → Cloud → Steam Cloud Settings** : cocher « Enable Steam Cloud », mettre un quota de **10 Mo** par utilisateur et **10 fichiers**.
2. Dans la même page, **Root Paths** (Auto-Cloud) → « Add New Root » : Root `WinAppDataRoaming`, Subdirectory `Tarpin Haut/cloud`, Pattern `*.json`, OS `Windows`, Recursive non.
3. **Root Overrides** → ajouter : Original Root `WinAppDataRoaming`, OS `MacOS`, New Root `MacAppSupport`, Add/Replace Path `Tarpin Haut/cloud`.
4. **Save**, puis **Publish** (onglet Publish). Steam télécharge le fichier avant chaque lancement et l'envoie à la fermeture du jeu ; au démarrage le jeu reprend ce fichier s'il est plus récent que la dernière sauvegarde de la machine (une machine qui a déjà des records mais n'a jamais rien sauvegardé garde les siens et prend seulement ce qui lui manque).

### Présence enrichie (ce que vos amis Steam voient)

« Au menu », « Vol libre : Vieux-Port », « En course : La Corniche », « Défi du jour : … », « Livraisons : … », « Mission : Feu de garrigue », « Tutoriel : brevet de pilote », « Éditeur de parcours », « Revoit son vol ». Pour que Steam affiche ces phrases : **App Admin → Community → Rich Presence Localization**, envoyer `desktop/steam/rich_presence_french.vdf` et `desktop/steam/rich_presence_english.vdf`, puis **Publish**. Sans ces fichiers Steam n'affiche que « En train de jouer à Tarpin Haut ».

### Succès

Les 20 succès de `desktop/steam/achievements.json` doivent toujours être créés dans **App Admin → Stats & Achievements** avec exactement ces noms d'API (voir plus haut). Le carnet de vol les montre dans le jeu, débloqués ou non, même hors Steam.
