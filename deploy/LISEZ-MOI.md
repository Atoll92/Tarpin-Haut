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

Rien de ce qui existe sur le serveur n'est touché : ni turbogazette.fr, ni stats.turbogazette.fr (GoatCounter), ni la webradio, ni le Node du système. Le jeu a son utilisateur, son dossier (`/opt/tarpin-haut`), son Node, son service systemd, son fichier nginx à lui. nginx n'est rechargé qu'après un `nginx -t` réussi ; sinon l'ancien fichier est remis.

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

- `--setup` (la première fois) : crée l'utilisateur `tarpin`, installe Node 22 dans `/opt/tarpin-haut/node` (téléchargé de nodejs.org, somme SHA-256 vérifiée), et les paquets pour compiler `better-sqlite3` si besoin.
- `--certbot` : demande le certificat Let's Encrypt pour 46-62-226-166.sslip.io (méthode « webroot », sans toucher aux autres sites). Ajoute `--email toi@exemple.fr` pour recevoir les avertissements d'expiration.

Ce que fait le script : vérifie les packs (`tools/check-packs.py`, il refuse de continuer s'ils sont abîmés), construit le jeu (`npm run build`), copie par rsync (seules les différences partent : la première fois ~450 Mo, ensuite quelques Mo), installe les dépendances, le service, le minuteur de sauvegarde, le site nginx, et termine par `https://…/api/health`.

À la fin : **https://46-62-226-166.sslip.io/** (accueil) et **/play.html** (le jeu).

## 3. Les mises à jour

```
deploy/deploy.sh root@46.62.226.166
```

Toujours la même commande, autant de fois qu'on veut. Le jeu est coupé une seconde pendant le redémarrage du service.

## 4. Le nom de domaine, plus tard

1. Chez le registraire : un enregistrement `A` de `tarpin-haut.fr` (par exemple) vers `46.62.226.166` (et `AAAA` vers l'IPv6 du serveur si tu veux).
2. `deploy/deploy.sh root@46.62.226.166 --domain tarpin-haut.fr --certbot`

C'est la seule variable à changer : le fichier nginx, le certificat et l'autorisation CORS suivent. L'ancien site sslip.io reste un fichier nginx à part que tu peux retirer (`/etc/nginx/sites-enabled/tarpin-haut.conf` est réécrit pour le nouveau nom).

## 5. Remplacer la webradio

Quand tu le décides, et pas avant : `systemctl disable --now <service de la webradio>`, puis retire son site nginx (radio.kikinalab.com). Les scripts du jeu ne touchent jamais à la webradio ; le jeu utilise le port 3100 et non le 3000 justement pour pouvoir tourner à côté.

## 6. La copie GitHub Pages (secours)

Elle continue de se publier à chaque push sur `main`. Pour qu'elle envoie aussi ses scores au serveur : sur GitHub, Settings → Secrets and variables → Actions → onglet **Variables** → `TARPIN_API_BASE` = `https://46-62-226-166.sslip.io`. Sans cette variable, elle garde les scores sur l'appareil (comme aujourd'hui).

## 7. Les sauvegardes

- Chaque nuit vers 03:30, `tarpin-haut-backup.timer` fait une copie cohérente de la base (sauvegarde en ligne de SQLite, vérifiée par `integrity_check`), compressée, dans `/opt/tarpin-haut/var/backups/` ; les 14 dernières sont gardées. Voir : `systemctl list-timers tarpin-haut-backup.timer`, une copie à la main : `systemctl start tarpin-haut-backup`.
- Hors du serveur (conseillé) :
  - le plus simple, depuis le Mac de temps en temps : `rsync -a root@46.62.226.166:/opt/tarpin-haut/var/backups/ ~/Sauvegardes/tarpin-haut/` ;
  - ou une Storage Box Hetzner (à partir de ~4 €/mois) : crée-la dans la console Hetzner, ajoute-lui une clé SSH faite pour l'utilisateur `tarpin` (`sudo -u tarpin ssh-keygen -t ed25519 -f /opt/tarpin-haut/.ssh/id_ed25519 -N ""`, puis la clé publique dans la Storage Box), puis dans `/opt/tarpin-haut/tarpin.env` : `BACKUP_RSYNC=u123456@u123456.your-storagebox.de:tarpin/`. Chaque copie de la nuit partira aussi là-bas.
- Restaurer : `systemctl stop tarpin-haut`, `gunzip -c /opt/tarpin-haut/var/backups/tarpin-….sqlite.gz > /opt/tarpin-haut/var/tarpin.sqlite`, `rm -f /opt/tarpin-haut/var/tarpin.sqlite-wal /opt/tarpin-haut/var/tarpin.sqlite-shm`, `chown tarpin:tarpin /opt/tarpin-haut/var/tarpin.sqlite`, `systemctl start tarpin-haut`.

## 8. Administrer (temps suspects, noms, suppressions)

Le jeton d'administration est créé sur le serveur au premier déploiement ; il ne quitte pas le serveur : `sudo grep ADMIN_TOKEN /opt/tarpin-haut/tarpin.env`. Depuis le serveur (ou ailleurs, en https) :

```
T=$(sudo grep ^ADMIN_TOKEN /opt/tarpin-haut/tarpin.env | cut -d= -f2)
curl -s -H "Authorization: Bearer $T" http://127.0.0.1:3100/api/admin/runs?status=suspect      # temps en attente, avec leurs raisons
curl -s -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d '{"status":"ok"}' http://127.0.0.1:3100/api/admin/runs/42   # valider le 42 (ou "rejected")
curl -s -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d '{"banned":true}' http://127.0.0.1:3100/api/admin/players/p-xxxx/ban
curl -s -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d '{"pilotName":"Minot"}' http://127.0.0.1:3100/api/admin/players/p-xxxx/rename
curl -s -H "Authorization: Bearer $T" -X POST http://127.0.0.1:3100/api/admin/players/p-xxxx/delete   # effacement demandé par e-mail
curl -s -H "Authorization: Bearer $T" http://127.0.0.1:3100/api/admin/stats?days=30              # compteurs du jour (aucune donnée personnelle)
```

## 9. Ce que le serveur garde (RGPD), à reprendre dans les mentions légales

- Un pilote = un identifiant tiré au hasard par l'appareil, le nom de pilote choisi, et l'empreinte (SHA-256) d'une seconde clé aléatoire de l'appareil. Pas d'e-mail, pas de compte, pas de cookie, pas d'adresse IP en base.
- Ses chiffres (km, euros de livraison, sardines, style, vitesse et combo maxi), son quartier, ses temps de course, le « fantôme » (trajectoire échantillonnée) du meilleur temps du jour.
- Effacement automatique : pilote sans vol depuis **730 jours** (avec tout ce qui le concerne) ; classements quotidiens après **400 jours** ; fantômes du jour après 30 jours ; temps refusés après 30 jours ; compteurs agrégés après 3 ans.
- Droits d'accès et d'effacement : l'appareil lui-même peut demander `POST /api/me/export` et `POST /api/me/delete` (avec son identifiant et sa clé ; un bouton dans le menu reste à faire côté interface). Pour un joueur qui a perdu son appareil : une adresse e-mail de contact dans les mentions légales, et la commande `…/delete` ci-dessus.
- Les adresses IP ne servent qu'à limiter le débit, en mémoire. Les journaux d'accès de nginx (`/var/log/nginx/tarpin-haut.access.log`) en contiennent, comme pour tes autres sites ; Ubuntu les fait tourner chaque jour et en garde 14.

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

- **SSH par clé seulement** : quand la connexion par clé marche (§ 1), dans `/etc/ssh/sshd_config.d/90-cles.conf` : `PasswordAuthentication no` et `PermitRootLogin prohibit-password`, puis `sshd -t && systemctl reload ssh`. Garde une session ouverte pendant le test d'une nouvelle connexion.
- **Pare-feu** : `ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp`, *puis seulement* `ufw enable`. Les services en `127.0.0.1` (jeu, GoatCounter, webradio) n'ont pas besoin d'être ouverts. Si `ufw status` montre déjà des règles, ne rien enlever.
- **fail2ban** : `apt install fail2ban` (la prison `sshd` est active par défaut sur Ubuntu).
- **Mises à jour de sécurité** : `apt install unattended-upgrades && dpkg-reconfigure -plow unattended-upgrades`.
- Le service du jeu est déjà bridé (utilisateur sans shell, système en lecture seule sauf `/opt/tarpin-haut/var`, 768 Mo de mémoire au plus, 1,5 cœur) : voir `deploy/systemd/tarpin-haut.service`.

## 12. Servir les niveaux d'ici, ou d'un CDN ?

Les niveaux (~440 Mo en tout ; un joueur charge le niveau global et les quartiers voisins, de l’ordre de 100 à 200 Mo à sa première visite (le centre seul : 129 Mo de fichiers, dont le pack de 46 Mo), puis presque rien : les parts de packs sont gardées un an par le navigateur, le reste revérifié par ETag) partent de nginx sur le serveur.

- **Ici (Hetzner)** : 20 To de trafic compris par mois (au-delà ~1 €/To), soit de l’ordre de 100 000 premières visites complètes par mois. Rien à ouvrir nulle part. Limite : un seul serveur en Allemagne et un débit partagé ; une vague (un passage télé, un tweet qui part) peut le saturer, et le jeu ralentirait aussi pour turbogazette.fr.
- **Cloudflare R2 (+ son CDN)** : sortie gratuite, stockage ~0,015 $/Go/mois (moins de 1 $ ici), copies proches de chaque joueur, le serveur ne sert plus que les pages et l'API. Il faut un compte Cloudflare à ton nom, un sous-domaine (`cdn.tarpin-haut.fr`), envoyer les packs avec `rclone`, et une petite modification du jeu pour aller chercher `levels/` à cette adresse (pas faite).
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
