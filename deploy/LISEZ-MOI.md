# Mettre Tarpin Haut en ligne sur le serveur « webradio »

Tout le jeu est servi par ton serveur Hetzner (46.62.226.166, Ubuntu 24.04, arm64) : la page d'accueil, le jeu (`play.html`), les niveaux, et l'API des scores, à une seule adresse : **https://46-62-226-166.sslip.io** en attendant ton nom de domaine. La copie GitHub Pages reste en secours.

```
Navigateur ── https ──> nginx (déjà sur le serveur, ports 80/443, certificat Let's Encrypt)
                          ├─ /            pages et scripts du jeu      /opt/tarpin-haut/app/dist
                          ├─ /levels/ /vendor/ /data/ /landing/        /opt/tarpin-haut/app/…
                          └─ /api/        ──> server.ts (Node 22, utilisateur « tarpin », 127.0.0.1:3100)
                                                 └─ base SQLite /opt/tarpin-haut/var/tarpin.sqlite
                                                    + une copie gzip chaque nuit (14 gardées)
```

Rien de ce qui existe sur le serveur n'est touché : ni turbogazette.fr, ni stats.turbogazette.fr (GoatCounter), ni la webradio, ni le Node du système. Le jeu a son utilisateur, son dossier (`/opt/tarpin-haut`), son Node, son service systemd, ses fichiers nginx à lui (`tarpin-haut-commun.conf` pour les réglages communs, `tarpin-haut--<domaine>.conf` par nom de domaine). Ils n'ajoutent ni `http2` ni écoute IPv6 qui changerait le comportement des autres sites : par défaut (`--ipv6 auto`), le jeu écoute en IPv6 sur un port seulement si un autre site du serveur le fait déjà. nginx n'est rechargé qu'après un `nginx -t` réussi ; sinon les anciens fichiers sont remis. root n'écrit jamais dans un dossier qui appartient à `tarpin` (le code est à root, seuls `var/` et `deps/` sont à `tarpin`).

## 1. La clé SSH (une fois, c'est toi qui le fais)

Le script de déploiement se connecte au serveur avec une clé, jamais avec un mot de passe.

1. Sur le Mac, regarde si tu as déjà une clé : `ls ~/.ssh/id_ed25519.pub`. Sinon : `ssh-keygen -t ed25519 -C "arthur-mac"` (Entrée trois fois, ou une phrase de passe que macOS retiendra).
2. Si tu te connectes déjà au serveur sans mot de passe (`ssh root@46.62.226.166` entre directement), c'est fait.
3. Sinon, ajoute la clé :
   - si la connexion par mot de passe marche encore : `ssh-copy-id root@46.62.226.166` ;
   - sinon, dans la console Hetzner (Cloud Console → le serveur → « Console », en haut à droite), connecte-toi et colle le contenu de `~/.ssh/id_ed25519.pub` (affiché par `cat ~/.ssh/id_ed25519.pub` sur le Mac) à la fin de `/root/.ssh/authorized_keys`.
4. Vérifie : `ssh -o BatchMode=yes root@46.62.226.166 'sudo -n true && echo ok'` doit écrire `ok`.

Le script peut aussi passer par un autre compte que root, s'il a `sudo` sans mot de passe.

## 2. Premier déploiement

Depuis le dossier du dépôt, sur le Mac :

```
deploy/deploy.sh root@46.62.226.166 --setup --certbot
```

- `--setup` (la première fois) : crée l'utilisateur `tarpin`, installe Node 22 dans `/opt/tarpin-haut/node` (téléchargé de nodejs.org, somme SHA-256 vérifiée). Aucun compilateur n'est installé sur le serveur : `better-sqlite3` arrive tout compilé pour Linux arm64 ; s'il ne se charge pas, le script s'arrête et écrit quoi faire.
- `--ipv6 auto|1|0` : `auto` (par défaut) suit les autres sites du serveur, port par port.
- `--certbot` : demande le certificat Let's Encrypt pour 46-62-226-166.sslip.io (méthode « webroot », sans toucher aux autres sites). Ajoute `--email toi@exemple.fr` pour recevoir les avertissements d'expiration.

Ce que fait le script : vérifie les packs (`tools/check-packs.py`, il refuse de continuer s'ils sont abîmés), construit le jeu (`npm run build`), copie par rsync (seules les différences partent : la première fois ~450 Mo, ensuite quelques Mo), installe les dépendances, le service, le minuteur de sauvegarde, le site nginx, et termine par `https://…/api/health`.

La copie se fait en trois passes, pour que le site reste jouable pendant l'envoi : d'abord tout sauf `dist/` (les quartiers : la passe longue, le site n'est pas touché), puis `dist/` sans ses pages (le nouveau moteur arrive à côté de l'ancien), enfin les pages et `version.json`, après quoi les anciens fichiers sont retirés. Le serveur écrit ensuite une copie compressée (`.gz`, et `.br` seulement si nginx a déjà brotli) à côté des gros fichiers texte et de `nature.bin`, que nginx envoie telle quelle (`gzip_static`) ; `--precomp 0` s'en passe. Le script finit par afficher les en-têtes de quelques adresses (compression, cache) et l'état de turbogazette.fr, et sort en erreur si `/api/health` ne répond pas. **Ne copie jamais de fichiers vers la machine autrement que par `deploy.sh`** (scp, rsync à la main) : une copie compressée de l'ancien fichier resterait à côté du nouveau et c'est elle que les visiteurs recevraient ; et ne laisse aucun `.gz` ni `.br` dans `levels/`, `vendor/` ou `dist/` sur le Mac.

À la fin : **https://46-62-226-166.sslip.io/** (accueil) et **/play.html** (le jeu).

## 3. Les mises à jour

```
deploy/deploy.sh root@46.62.226.166
```

Toujours la même commande, autant de fois qu'on veut. Le jeu est coupé une seconde pendant le redémarrage du service.

## 4. Le nom de domaine, plus tard

1. Chez le registraire : un enregistrement `A` de `tarpin-haut.fr` (par exemple) vers `46.62.226.166` (et `AAAA` vers l'IPv6 du serveur si tu veux).
2. `deploy/deploy.sh root@46.62.226.166 --domain tarpin-haut.fr --certbot`

C'est la seule variable à changer : le fichier nginx du nouveau nom (`tarpin-haut--tarpin-haut.fr.conf`), le certificat et l'autorisation CORS suivent. L'ancien site sslip.io reste un fichier à part, qui continue de marcher ; pour le retirer : `rm /etc/nginx/sites-enabled/tarpin-haut--46-62-226-166.sslip.io.conf /etc/nginx/sites-available/tarpin-haut--46-62-226-166.sslip.io.conf && nginx -t && systemctl reload nginx`, puis `certbot delete --cert-name 46-62-226-166.sslip.io`.
3. Mettre à jour la variable `TARPIN_API_BASE` de GitHub (§ 6) avec la nouvelle adresse, et le `VITE_API_BASE` d'une construction locale s'il y en a une.

## 5. Remplacer la webradio

Quand tu le décides, et pas avant : `systemctl disable --now <service de la webradio>`, puis retire son site nginx (radio.kikinalab.com). Les scripts du jeu ne touchent jamais à la webradio ; le jeu utilise le port 3100 et non le 3000 justement pour pouvoir tourner à côté.

## 6. La copie GitHub Pages (secours)

Elle continue de se publier à chaque push sur `main`. Pour qu'elle envoie aussi ses scores au serveur : sur GitHub, Settings → Secrets and variables → Actions → onglet **Variables** → `TARPIN_API_BASE` = `https://46-62-226-166.sslip.io`. Sans cette variable, elle garde les scores sur l'appareil (comme aujourd'hui).

## 7. Les sauvegardes

- Chaque nuit vers 03:30, `tarpin-haut-backup.timer` fait une copie cohérente de la base (sauvegarde en ligne de SQLite, vérifiée par `integrity_check`), compressée, dans `/opt/tarpin-haut/var/backups/` ; les 14 dernières sont gardées. Voir : `systemctl list-timers tarpin-haut-backup.timer`, une copie à la main : `systemctl start tarpin-haut-backup`.
- Hors du serveur (conseillé) :
  - le plus simple, depuis le Mac de temps en temps : `rsync -a root@46.62.226.166:/opt/tarpin-haut/var/backups/ ~/Sauvegardes/tarpin-haut/` (sans `--delete` : le serveur n'en garde que 14 jours, le Mac garde tout ; pour les données effacées à la demande d'un joueur, voir § 9) ;
  - ou une Storage Box Hetzner (à partir de ~4 €/mois) : crée-la dans la console Hetzner, puis une clé pour l'utilisateur `tarpin`, rangée dans `var/ssh` (le seul dossier où le service peut écrire) :
    ```
    sudo -u tarpin mkdir -p -m 700 /opt/tarpin-haut/var/ssh
    sudo -u tarpin ssh-keygen -t ed25519 -f /opt/tarpin-haut/var/ssh/id_ed25519 -N ""
    sudo -u tarpin sh -c 'ssh-keyscan -p 23 u123456.your-storagebox.de >> /opt/tarpin-haut/var/ssh/known_hosts'
    ```
    ajoute la clé publique (`id_ed25519.pub`) dans la Storage Box, puis dans `/opt/tarpin-haut/tarpin.env` : `BACKUP_RSYNC=u123456@u123456.your-storagebox.de:tarpin/` (port 23 par défaut, `BACKUP_SSH_PORT` sinon) et `systemctl restart tarpin-haut`. Sans `ssh-keyscan`, la première connexion accepte la clé du serveur et la retient. Seules les copies `tarpin-*.sqlite.gz` partent ; les copies écartées comme abîmées (`.corrupt`, 3 gardées) restent sur le serveur.
- Restaurer (en tant que `tarpin`, jamais en root : root ne doit pas écrire dans `var/`, qui appartient au service) : `systemctl stop tarpin-haut`, puis `sudo -u tarpin sh -c 'gunzip -c /opt/tarpin-haut/var/backups/tarpin-….sqlite.gz > /opt/tarpin-haut/var/tarpin.sqlite && rm -f /opt/tarpin-haut/var/tarpin.sqlite-wal /opt/tarpin-haut/var/tarpin.sqlite-shm'`, puis `systemctl start tarpin-haut`.

## 8. Administrer (temps suspects, noms, suppressions)

Le jeton d'administration est créé sur le serveur au premier déploiement ; il ne quitte pas le serveur : `sudo grep ADMIN_TOKEN /opt/tarpin-haut/tarpin.env`. L'administration ne se fait **que depuis le serveur lui-même** (nginx répond 404 à `/api/admin/` depuis l'extérieur). Connecte-toi (`ssh root@46.62.226.166`), puis — l'en-tête est passé par l'entrée standard, pour que le jeton n'apparaisse pas dans la liste des processus :

```
A() { sudo sed -n 's/^ADMIN_TOKEN=/Authorization: Bearer /p' /opt/tarpin-haut/tarpin.env | curl -s -H @- -H 'Content-Type: application/json' "$@"; echo; }
U=http://127.0.0.1:3100/api/admin
A $U/runs?status=suspect                                   # temps en attente, avec leurs raisons
A -d '{"status":"ok"}' $U/runs/42                          # valider le 42 (ou "rejected")
A -d '{"banned":true}' $U/players/p-xxxx/ban
A -d '{"pilotName":"Minot"}' $U/players/p-xxxx/rename
A -X POST $U/players/p-xxxx/delete                         # effacement demandé par e-mail
A "$U/stats?days=30"                                       # compteurs du jour, circuits en attente et signalés (aucune donnée personnelle)
```

Les circuits de la communauté se modèrent de la même façon (§ 16).

## 9. Ce que le serveur garde (RGPD), à reprendre dans les mentions légales

- Un pilote = un identifiant tiré au hasard par l'appareil, le nom de pilote choisi, et ses « identités » : l'empreinte (SHA-256) de la clé aléatoire de chaque appareil lié (§ 17). Pas d'e-mail, pas de compte, pas de cookie.
- Ses chiffres (km, euros de livraison, sardines, style, vitesse et combo maxi), son quartier, ses temps de course, le « fantôme » (trajectoire échantillonnée) du meilleur temps du jour, le « fantôme du rival » (son meilleur vol sur chaque parcours, public avec son nom, § 18), ses circuits publiés, ses « j'aime » et ses signalements.
- Effacement automatique : pilote sans vol depuis **730 jours** (avec tout ce qui le concerne) ; classements quotidiens après **400 jours** ; fantômes du jour après 30 jours ; temps refusés après 30 jours ; compteurs agrégés après 3 ans.
- Effacement automatique aussi : codes « autre appareil » expirés ; traces des pilotes effacés (qui empêchent seulement de recréer le même identifiant) après 90 jours ; empreinte d'adresse des signalements après 90 jours ; circuits supprimés après 180 jours.
- Droits d'accès et d'effacement : dans le jeu, le panneau des pilotes a une barre « Mes données » (Télécharger mes données, Effacer mes données, Confidentialité, Jouer sur un autre appareil), qui appelle `POST /api/me/export` et `POST /api/me/delete`. L'export comprend les identités, les circuits, les « j'aime » et les signalements. Pour un joueur qui a perdu son appareil : une adresse e-mail de contact (`VITE_CONTACT_EMAIL` à la construction ; tant qu'elle manque, la notice affiche « [adresse de contact à renseigner] »), et la commande `…/delete` du § 8. La base efface pour de bon (`secure_delete`) ; les copies de sauvegarde gardent les données effacées jusqu'à 14 jours de plus sur le serveur (plus longtemps dans une copie faite sur le Mac : à dire dans la notice si tu en gardes).
- Les adresses IP ne servent qu'à limiter le débit, en mémoire (IPv6 comptée par /64). Seule exception : un signalement de circuit garde une empreinte salée (HMAC, sel tiré au hasard et gardé dans la base) de la partie réseau de l'adresse (/24 en IPv4, /64 en IPv6), pour compter des signalements venus de réseaux différents ; elle est effacée après 90 jours. Les journaux d'accès de nginx (`/var/log/nginx/tarpin-haut.access.log`) contiennent les adresses, comme pour tes autres sites ; Ubuntu les fait tourner chaque jour et en garde 14.
- Brouillons à faire relire : `deploy/CGU-brouillon.md` et `deploy/mentions-legales-brouillon.md`. La notice du jeu est dans `src/PiloteDonnees.tsx` (`TexteConfidentialite`).

## 10. L'anti-triche, en bref

Un temps de course est vérifié contre le parcours (portes et départ lus dans `game-src/32-circuit.js`) : le plus court chemin entre les portes divisé par la vitesse maximale du drone donne un plancher ; le jeu envoie avec un record un échantillon du vol (position à chaque porte, et toutes les demi-secondes) que le serveur contrôle : ordre des portes, passage dans chaque cerceau, vitesse entre deux points (sauf la remise à la dernière porte après un crash). Un temps impossible est **refusé** ; un temps possible seulement avec les réglages extrêmes de Pilote Pro, ou plus de deux fois plus rapide que l'IA forte, est **mis de côté** jusqu'à ce que tu le valides (§ 8). Le score du défi du jour est recalculé par le serveur. Les noms sont filtrés (insultes, injures racistes, faux « admin ») : un nom refusé devient « Pilote-XXXX ». Débit limité par adresse et par pilote. Détails et chiffres : `server/anticheat.ts`.

## 11. Sécuriser le serveur (liste à vérifier, à faire toi-même)

Le serveur porte aussi turbogazette.fr : chaque point se vérifie avant d'être changé. Lecture seule d'abord :

```
sshd -T | grep -E 'passwordauthentication|permitrootlogin|pubkeyauthentication'
ufw status verbose
systemctl is-active fail2ban unattended-upgrades
ss -tlnp            # ce qui écoute, et où
```

- **SSH par clé seulement** : quand la connexion par clé marche (§ 1), dans `/etc/ssh/sshd_config.d/01-cles.conf` (le nom commence par `01` : sshd garde la *première* valeur lue, et Ubuntu, ou cloud-init, pose parfois `50-cloud-init.conf` avec `PasswordAuthentication yes`) : `PasswordAuthentication no`, `KbdInteractiveAuthentication no` et `PermitRootLogin prohibit-password`, puis `sshd -t && systemctl reload ssh`. Vérifie ensuite que c'est bien pris : `sshd -T | grep -E 'passwordauthentication|kbdinteractive|permitrootlogin'` doit montrer `no`, `no`, `without-password`. Garde une session ouverte pendant le test d'une nouvelle connexion.
- **Pare-feu** : d'abord lire ce qui écoute (`ss -tlnp`) et sur quel port est SSH (`sshd -T | grep ^port`). Puis `ufw allow <port SSH>/tcp && ufw allow 80/tcp && ufw allow 443/tcp`, plus tout autre port qui écoute sur une adresse publique et doit le rester (la webradio, un flux Icecast…), *puis seulement* `ufw enable`, avec une seconde session SSH ouverte. Si l'accès est perdu : la console Hetzner (Cloud Console → le serveur → « Console ») marche sans SSH, `ufw disable` y suffit. Les services en `127.0.0.1` (jeu, GoatCounter) n'ont pas besoin d'être ouverts. Si `ufw status` montre déjà des règles, ne rien enlever.
- **fail2ban** : `apt install fail2ban` (la prison `sshd` est active par défaut sur Ubuntu).
- **Mises à jour de sécurité** : `apt install unattended-upgrades && dpkg-reconfigure -plow unattended-upgrades`.
- Le service du jeu est déjà bridé (utilisateur sans shell, système en lecture seule sauf `/opt/tarpin-haut/var`, 768 Mo de mémoire au plus, 1,5 cœur) : voir `deploy/systemd/tarpin-haut.service`.

## 12. Servir les niveaux d'ici, ou d'un CDN ?

Les niveaux (~440 Mo en tout ; un joueur charge le niveau global et les quartiers voisins, de l’ordre de 100 à 200 Mo à sa première visite (le centre seul : 129 Mo de fichiers, dont le pack de 46 Mo), puis presque rien : les parts de packs sont gardées un an par le navigateur, le reste revérifié par ETag) partent de nginx sur le serveur.

- **Ici (Hetzner)** : 20 To de trafic compris par mois (au-delà ~1 €/To), soit de l’ordre de 100 000 premières visites complètes par mois. Rien à ouvrir nulle part. Limite : un seul serveur en Allemagne et un débit partagé ; une vague (un passage télé, un tweet qui part) peut le saturer, et le jeu ralentirait aussi pour turbogazette.fr.
- **Cloudflare R2 (+ son CDN)** : sortie gratuite, stockage ~0,015 $/Go/mois (moins de 1 $ ici), copies proches de chaque joueur, le serveur ne sert plus que les pages et l'API. Le jeu est déjà prêt (`ASSETS_BASE` dans `game-src/01-core.js`, `vite.config.ts` et `deploy/sync-r2.sh`) — vide par défaut (tout reste sur Hetzner, et toujours vide sur le build Desktop hors-ligne). Pour basculer le jour d'un pic en 3 étapes :
  1. Créer un bucket R2 public relié au sous-domaine `cdn.<ton-domaine>` avec une règle CORS autorisant `GET`/`HEAD` (`AllowedOrigins: ["*"]` ou `["https://<ton-domaine>"]`).
  2. Envoyer `levels/` et `data/` (en-têtes `Cache-Control` identiques à nginx) : `deploy/sync-r2.sh r2:<nom-du-bucket>` (tester d'abord avec `--dry-run`).
  3. Redéployer le site avec la variable d'environnement : `VITE_ASSETS_BASE=https://cdn.<ton-domaine> deploy/deploy.sh <user>@<serveur> --domain <ton-domaine>`. Pour revenir instantanément sur Hetzner, relancer `deploy/deploy.sh` sans `VITE_ASSETS_BASE`.
- Conseil : commencer ici, surveiller `vnstat` ou la console Hetzner, passer à R2 si le trafic dépasse quelques To par mois ou à l'annonce d'une promotion.

## 13. Compter les visites avec le GoatCounter du serveur

GoatCounter tourne déjà (127.0.0.1:8082, base SQLite, pour turbogazette.fr) et sait compter plusieurs sites, chacun reconnu à son nom d'hôte. Le jeu a un emplacement prévu, `COMPTEUR = ''` dans `game-src/25-lien.js` et `public/index.html`, qui n'accepte pour l'instant qu'une adresse `https://<nom>.goatcounter.com/count` (le service hébergé). Pour l'instance du serveur :

1. Un nom pour les statistiques du jeu, par exemple `stats.tarpin-haut.fr` (quand tu auras le domaine), pointé sur le serveur.
2. Créer le site dans GoatCounter, avec le même binaire et la même base que l'existant (regarde la ligne `ExecStart` de son service : `-db sqlite3+…`) : `goatcounter db create site -vhost stats.tarpin-haut.fr -user.email toi@exemple.fr -db <la même base>`.
3. Un site nginx `stats.tarpin-haut.fr` qui renvoie vers `127.0.0.1:8082` (copie de celui de stats.turbogazette.fr), puis `certbot`.
4. Côté jeu (fichiers d'un autre chantier, pas faits ici) : `COMPTEUR = 'https://stats.tarpin-haut.fr/count'`, élargir l'expression qui le contrôle, et charger `https://stats.tarpin-haut.fr/count.js` au lieu de `https://gc.zgo.at/count.js` : aucun tiers, aucun cookie.

## 14. Dépannage

- État et journaux du jeu : `systemctl status tarpin-haut`, `journalctl -u tarpin-haut -n 100`.
- nginx : `nginx -t`, `tail /var/log/nginx/tarpin-haut.error.log`.
- Santé : `curl -s http://127.0.0.1:3100/api/health`.
- Tout recommencer proprement : `deploy/deploy.sh …` est fait pour être relancé.

## 15. Autre machine, avec Docker (option)

Pour un serveur neuf où rien n'occupe les ports 80/443 : `DOMAIN=… ADMIN_TOKEN=$(openssl rand -hex 24) docker compose up -d --build` (Caddy obtient le certificat tout seul ; `Dockerfile`, `docker-compose.yml`, `deploy/Caddyfile`). Pas pour le serveur « webradio », où nginx tient déjà ces ports.

## 16. Les circuits de la communauté

Un joueur pose un circuit dans le jeu (touche X en vol libre) et peut le publier : tout le monde le court ensuite avec son propre classement. Le contrat complet de l'API est en tête de `server/circuits.ts` ; le client du jeu est `game-src/42-communaute.js` (`window.__tarpin.comm`).

- **Prémodération** (par défaut) : un circuit publié attend (`en-attente`) ; il se joue déjà par son lien, mais n'entre dans les listes qu'une fois approuvé. Pour tout laisser passer : `CIRCUITS_PREMODERATION=0` dans `/opt/tarpin-haut/tarpin.env`, puis `systemctl restart tarpin-haut`.
- **Les listes** : `selection` (tes choix, l'onglet par défaut), `recent`, `populaires` (« j'aime », puis courses), `records` (dernier record battu d'abord).
- **Les records** ne viennent que des courses passées au contrôle anti-triche (§ 10), avec les portes du circuit pour référence : `POST /api/runs` avec `courseId` = `c:<id>`. Un temps mis de côté n'entre au classement qu'une fois validé (§ 8).
- **Ce que l'éditeur envoie** : les portes (position, orientation, nom), leur taille (rayon de 0,3 à 1,2, que l'anti-triche prend pour référence), le temps de l'IA, le circuit d'origine d'un « remix », et `remplace` pour la nouvelle version d'un circuit de l'auteur (même lien ; son classement repart de zéro ; il repasse en attente si la prémodération est active). Le lien d'un circuit : `play.html?niveau=…&parcours=<slug>`, qui ouvre le jeu dessus.
- **Limites** : 2 à 64 portes, dans le niveau, 8 m au moins entre deux portes, 40 km au plus ; nom (40 caractères) et noms de portes passés au filtre des noms ; 5 circuits par pilote et par jour, 50 gardés ; `CIRCUITS_PER_HOUR` (60) pour tout le serveur.
- **« J'aime »** : un par pilote, et seulement après avoir fini une course sur ce circuit. L'auteur ne peut ni aimer ni signaler le sien.
- **Signalements** : raisons `injurieux`, `vie-privee`, `lieu-sensible`, `autre`. Un signalement ne compte que d'un pilote créé depuis au moins 24 h et qui a déjà volé, et une fois par réseau (/24 en IPv4, /64 en IPv6, gardé sous forme d'empreinte salée 90 jours). Trois qui comptent masquent le circuit jusqu'à ta décision.
- **Modérer** (depuis le serveur, avec la fonction `A` du § 8) :
  ```
  A "$U/circuits?statut=en-attente"                       # aussi : signale, masque, visible, retire, supprime
  A -d '{"action":"approuver"}' $U/circuits/12
  A -d '{"action":"selection","label":"Circuit de la semaine"}' $U/circuits/12
  A -d '{"action":"retirer","motif":"Nom injurieux"}' $U/circuits/12      # caché ; l'auteur lit le motif
  A -d '{"action":"supprimer","motif":"Survole un site sensible"}' $U/circuits/12   # portes effacées ; motif gardé 180 jours
  A -d '{"action":"restaurer"}' $U/circuits/12
  ```
  `retirer` et `supprimer` demandent un motif : le jeu le montre à l'auteur quand il rouvre ce circuit (`comm.get`, `comm.mine` ; la page « Mes circuits » est à faire côté interface). `A $U/stats` compte les circuits en attente et signalés.
- **Conditions** : en publiant, le joueur permet au jeu d'utiliser son circuit (brouillon de CGU : `deploy/CGU-brouillon.md`, à faire relire par un juriste avant la sortie).

## 17. Un pilote, plusieurs appareils (« Jouer sur un autre appareil »)

Un pilote peut voler depuis plusieurs appareils. Chaque appareil lié est une « identité » (table `pilot_identities` : l'empreinte de sa clé ; voir l'en-tête de `server/identity.ts`).

- Dans le jeu : panneau des pilotes → « Mes données » → « Jouer sur un autre appareil » : un code de 8 caractères (« K7Q-M2X-9P », sans 0/O ni 1/I/L), valable **15 minutes**, une seule fois, avec son QR code (fait dans la page, sans service extérieur) qui ouvre `…/play.html?transfert=CODE`. Sur l'autre appareil, le jeu demande « Lier cet appareil au pilote « X » ? ».
- Si l'autre appareil avait déjà son propre pilote, ses chiffres, ses courses, ses circuits et ses appareils rejoignent le premier, et l'ancien pilote disparaît.
- Limites : 5 codes de suite par pilote, puis 5 par heure ; 5 codes faux par adresse, puis un par heure (même le bon est alors refusé), et 200 par heure pour tout le serveur.
- La liste « Appareils de ce pilote » permet d'en retirer un (jamais le dernier). L'export et l'effacement (§ 9) couvrent les identités.
- Édition de bureau (Electron / Steam, prévue pour 2027) : une identité `steam` est prévue, pas encore branchée (`verifySteamTicket` dans `server/identity.ts`). Il faudra alors, dans `tarpin.env` : `STEAM_WEB_API_KEY=` (une clé Web API d'éditeur, à créer sur le compte Steamworks, jamais dans le dépôt) et `STEAM_APP_ID=`.

## 18. Le fantôme du rival

Avant une course, le jeu demande au serveur le « fantôme » du pilote classé juste devant le joueur sur ce parcours (parcours officiels, sprints, défi du jour, circuits de la communauté) et le fait voler à côté de lui, en corail, avec son nom et son temps (voir l'en-tête de `server/fantomes.ts`).

- Stockage : table `run_ghosts` (migration 4, appliquée toute seule au démarrage du serveur) ; un fantôme par pilote et par parcours, celui de son meilleur vol ; 15 à 40 Ko compressé pour un tour de la Corniche, 160 Ko au plus.
- Un fantôme n'est gardé que si le vol a passé l'anti-triche avec son échantillon (statut `ok`) et s'il suit ce vol : portes dans l'ordre, accord avec l'échantillon de contrôle, pas de vitesse impossible. Sinon le temps compte quand même, sans fantôme (la raison est dans la réponse, champ `fantome`).
- Un temps que tu refuses ou bannis (§ 8) ne sert plus de fantôme ; un pilote effacé emporte les siens ; à la liaison de deux appareils, le plus rapide des deux est gardé.
- `GET /api/ghost/next?course=…&pilotId=…` : 20 demandes de suite par adresse, puis une toutes les 3 secondes.

