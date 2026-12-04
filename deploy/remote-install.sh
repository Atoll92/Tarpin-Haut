#!/usr/bin/env bash
# Run as root ON THE SERVER by deploy.sh, after the files were copied to /opt/tarpin-haut/app. Idempotent: run it as often as you like.
#   DOMAIN   the site's name (default 46-62-226-166.sslip.io): change it here and run deploy.sh again, nothing else to edit
#   PORT     where server.ts listens on 127.0.0.1 (default 3100; the box's « webradio » app has 3000)
#   CERTBOT  1: ask Let's Encrypt for a certificate if there is none yet (webroot, touches no other site)
#   EMAIL    optional, for Let's Encrypt's expiry mails
# It only ever writes: /opt/tarpin-haut/* (as root only what is root's: the code, the settings, .lockhash; tarpin's var/ and deps/ are
# written by tarpin), /etc/systemd/system/tarpin-haut*, /etc/nginx/sites-available/tarpin-haut-commun.conf and tarpin-haut--<domain>.conf
# (+ their links in sites-enabled), /etc/nginx/tarpin-haut/, /etc/letsencrypt/renewal-hooks/deploy/tarpin-haut-nginx.sh. nginx is
# reloaded only after `nginx -t` passes; if it does not, the previous files are put back.
#   IPV6     auto (default): listen on [::] only if another enabled site already does (on [::]:80 and on [::]:443 each); 1: always; 0: never
#   PRECOMP  auto (default): write <file>.gz beside the game's big text files and nature.bin and let nginx send them (gzip_static), when
#            this nginx has that module; <file>.br as well when a brotli_static module is already loaded and the `brotli` tool is
#            installed (nothing is ever installed here). 0: none, and those left by an earlier deploy are removed.
#   BROTLI_Q brotli's quality for those files (default 11: the smallest, about a minute of one core for trafic.json on this box)
set -euo pipefail

DOMAIN=${DOMAIN:-46-62-226-166.sslip.io}
PORT=${PORT:-3100}
CERTBOT=${CERTBOT:-0}
EMAIL=${EMAIL:-}
IPV6=${IPV6:-auto}
PRECOMP=${PRECOMP:-auto}
BROTLI_Q=${BROTLI_Q:-11}
BASE=/opt/tarpin-haut
APP=$BASE/app
NODE=$BASE/node/bin
ENVF=$BASE/tarpin.env

[ "$(id -u)" = 0 ] || { echo "à lancer en root"; exit 1; }
[ -x "$NODE/node" ] && id tarpin >/dev/null 2>&1 || { echo "Lancez d'abord : sudo bash $APP/deploy/setup-server.sh"; exit 1; }
[[ "$DOMAIN" =~ ^[a-z0-9.-]+$ ]] || { echo "DOMAIN invalide : $DOMAIN"; exit 1; }
[[ "$PORT" =~ ^[0-9]+$ ]] || { echo "PORT invalide : $PORT"; exit 1; }
[[ "$PRECOMP" =~ ^(auto|0)$ ]] || { echo "PRECOMP auto | 0"; exit 1; }
[[ "$BROTLI_Q" =~ ^([0-9]|1[01])$ ]] || { echo "BROTLI_Q 0 à 11"; exit 1; }

echo "== fichiers et dépendances"
for d in "$BASE" "$APP"; do [ -L "$d" ] && { echo "$d est un lien symbolique : arrêt"; exit 1; }; done
chown root:root "$BASE" "$APP"; chmod 755 "$BASE" "$APP"
# the code is root's (deploy.sh copies without owners); a deploy of before 2 December 2026 had given it to tarpin
find "$APP" -path "$APP/node_modules" -prune -o \( ! -user root -o ! -group root \) -exec chown -h root:root {} +
[ -L "$BASE/deps" ] && { echo "$BASE/deps est un lien symbolique : arrêt"; exit 1; }
[ -d "$BASE/deps" ] || install -d -o tarpin -g tarpin -m 755 "$BASE/deps"
[ -d "$BASE/var" ] || install -d -o tarpin -g tarpin -m 700 "$BASE/var"
# node_modules: installed by tarpin in its own deps/ with every package's scripts off (better-sqlite3 13 ships its linux-arm64 binary);
# the lock's hash is kept in a file of root's, in a folder of root's
LOCKF=$BASE/.lockhash
lockhash=$(sha256sum "$APP/package-lock.json" | cut -c1-16)
if [ ! -e "$BASE/deps/node_modules/better-sqlite3/package.json" ] || [ "$(cat "$LOCKF" 2>/dev/null)" != "$lockhash" ]; then
  sudo -u tarpin env PATH="$NODE:/usr/bin:/bin" HOME="$BASE/deps" npm_config_cache="$BASE/deps/.npm" sh -c \
    "cd '$BASE/deps' && cp '$APP/package.json' '$APP/package-lock.json' . && npm ci --omit=dev --legacy-peer-deps --no-audit --no-fund --ignore-scripts"
  echo "$lockhash" > "$LOCKF"
fi
if [ ! -L "$APP/node_modules" ] || [ "$(readlink "$APP/node_modules")" != "$BASE/deps/node_modules" ]; then
  rm -rf "$APP/node_modules"
  ln -s "$BASE/deps/node_modules" "$APP/node_modules"
fi
(cd "$APP" && sudo -u tarpin env PATH="$NODE:/usr/bin:/bin" node -e "require('better-sqlite3')(':memory:').prepare('select 1').get()") || {
  echo "better-sqlite3 ne se charge pas sur cette machine (pas de binaire tout fait pour elle)."
  echo "À faire soi-même, en connaissance de cause (compilateurs ; needrestart peut redémarrer des services) :"
  echo "  sudo NEEDRESTART_MODE=l apt-get install --no-install-recommends build-essential python3"
  echo "  sudo -u tarpin env PATH=$NODE:/usr/bin:/bin HOME=$BASE/deps sh -c 'cd $BASE/deps && npm rebuild better-sqlite3 --build-from-source'"
  exit 1
}

echo "== réglages ($ENVF)"
if [ ! -f "$ENVF" ]; then
  umask 077
  cat > "$ENVF" <<EOF
# Tarpin Haut. Created by deploy/remote-install.sh; kept across deploys (only DOMAIN and PORT are rewritten).
DOMAIN=$DOMAIN
PORT=$PORT
HOST=127.0.0.1
DB_PATH=$BASE/var/tarpin.sqlite
BACKUP_DIR=$BASE/var/backups
BACKUP_KEEP=14
# the GitHub Pages copy of the game may call the API; DOMAIN is added by itself
CORS_ORIGINS=https://atoll92.github.io
# nginx serves levels/, vendor/, data/, landing/ itself
SERVE_ASSETS=0
SERVE_APP=1
# for the owner's admin calls (Authorization: Bearer ...): read it with  sudo cat $ENVF
ADMIN_TOKEN=$(openssl rand -hex 24)
# a won race sent without a replay sample: suspect (held for review) or reject
PROOF_MISSING=suspect
# BACKUP_RSYNC=u123456@u123456.your-storagebox.de:tarpin/
# community circuits: 1 = a new circuit is playable by its link at once but enters the public lists only once approved (LISEZ-MOI § 16)
CIRCUITS_PREMODERATION=1
CIRCUITS_PER_HOUR=60
NEW_PILOTS_PER_HOUR=600
# the desktop edition (2027): STEAM_WEB_API_KEY= and STEAM_APP_ID= (server/identity.ts; not used yet)
EOF
fi
sed -i "s/^DOMAIN=.*/DOMAIN=$DOMAIN/; s/^PORT=.*/PORT=$PORT/" "$ENVF"
chown root:tarpin "$ENVF"; chmod 640 "$ENVF"

echo "== services systemd"
changed=0
for u in tarpin-haut.service tarpin-haut-backup.service tarpin-haut-backup.timer; do
  if ! cmp -s "$APP/deploy/systemd/$u" "/etc/systemd/system/$u"; then
    install -m 644 "$APP/deploy/systemd/$u" "/etc/systemd/system/$u"; changed=1
  fi
done
[ $changed = 1 ] && systemctl daemon-reload
systemctl enable --quiet tarpin-haut.service tarpin-haut-backup.timer
systemctl start tarpin-haut-backup.timer
systemctl restart tarpin-haut.service
ok=0
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then ok=1; break; fi
  sleep 1
done
if [ $ok != 1 ]; then journalctl -u tarpin-haut -n 40 --no-pager; echo "le service ne répond pas sur 127.0.0.1:$PORT"; exit 1; fi
echo "service : $(curl -fsS "http://127.0.0.1:$PORT/api/health")"

echo "== nginx ($DOMAIN)"
command -v nginx >/dev/null || { echo "nginx absent : rien d'autre à faire ici"; exit 1; }

# Files compressed once here instead of by nginx at every request (the #GZS and #BRS lines of tarpin-haut.locations.inc).
# Only with what this box already has: gzip_static compiled into nginx; for brotli, a brotli_static module compiled in or loaded
# (load_module) and the `brotli` command. deploy.sh's rsync removes every .gz and .br (they are not in the repository), so each
# deploy writes them again from the files just copied: none can be older than its file. Each is written under a hidden name
# (never served: « /\. » answers 404) and moved into place, with its file's date; one that is not smaller is not kept.
gzs=0; brs=0
if [ "$PRECOMP" = auto ]; then
  nginx_v=$(nginx -V 2>&1 || true); nginx_t=$(nginx -T 2>/dev/null || true)
  grep -q -- '--with-http_gzip_static_module' <<<"$nginx_v" && gzs=1
  if command -v brotli >/dev/null 2>&1 && { grep -Eq -- '--add-module=[^ ]*brotli' <<<"$nginx_v" \
       || grep -Eq '^[[:space:]]*load_module[^;]*ngx_http_brotli_static_module' <<<"$nginx_t"; }; then brs=1; fi
fi
echo "== fichiers précompressés : gzip_static $([ $gzs = 1 ] && echo oui || echo "non (module absent ou PRECOMP=0)"), brotli_static $([ $brs = 1 ] && echo oui || echo non)"
precomp_list() {   # what nginx would otherwise compress on the fly (gzip_min_length 1024), and nature.bin
  find "$APP/dist" "$APP/levels" "$APP/vendor" -type f -size +1023c \
    \( -name '*.js' -o -name '*.mjs' -o -name '*.css' -o -name '*.html' -o -name '*.json' -o -name '*.svg' -o -name 'nature.bin' \) -print0
}
precomp_one() {   # $1 the file, $2 gz | br
  local f=$1 ext=$2 tmp
  tmp="$(dirname "$f")/.tarpin-precomp.$$"
  if [ "$ext" = gz ]; then nice -n 10 gzip -9 -n -c "$f" > "$tmp"; else nice -n 10 brotli -q "$BROTLI_Q" -c "$f" > "$tmp"; fi || { rm -f "$tmp"; return 1; }
  if [ "$(wc -c < "$tmp")" -lt "$(wc -c < "$f")" ]; then
    chmod 644 "$tmp"; touch -r "$f" "$tmp"; mv -f "$tmp" "$f.$ext"
  else rm -f "$tmp" "$f.$ext"; fi
}
# first what an earlier deploy left that no longer applies: a module gone, PRECOMP=0, a file that is no longer there
find "$APP/dist" "$APP/levels" "$APP/vendor" -type f -name '.tarpin-precomp.*' -delete
while IFS= read -r -d '' z; do
  case "$z" in *.gz) on=$gzs;; *) on=$brs;; esac
  if [ $on != 1 ] || [ ! -f "${z%.*}" ]; then rm -f "$z"; fi
done < <(find "$APP/dist" "$APP/levels" "$APP/vendor" -type f \( -name '*.gz' -o -name '*.br' \) -print0)
if [ $gzs = 1 ] || [ $brs = 1 ]; then
  n=0; before=0; after=0
  while IFS= read -r -d '' f; do
    if [ $gzs = 1 ]; then precomp_one "$f" gz || { echo "gzip a échoué sur $f : envoyé sans fichier précompressé"; rm -f "$f.gz"; }; fi
    if [ $brs = 1 ]; then precomp_one "$f" br || { echo "brotli a échoué sur $f : envoyé sans fichier .br"; rm -f "$f.br"; }; fi
    n=$((n + 1)); before=$((before + $(wc -c < "$f")))
    if [ -f "$f.gz" ]; then after=$((after + $(wc -c < "$f.gz"))); else after=$((after + $(wc -c < "$f"))); fi
  done < <(precomp_list)
  echo "$n fichiers : $((before / 1024)) Ko -> $((after / 1024)) Ko en gzip"
fi
if grep -RlE "server_name[^;]*[[:space:]]$DOMAIN[[:space:];]" /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null | grep -v tarpin-haut; then
  echo "un autre site nginx sert déjà $DOMAIN : arrêt"; exit 1
fi
if grep -q 'sites-enabled' /etc/nginx/nginx.conf; then AVAIL=/etc/nginx/sites-available; ENAB=/etc/nginx/sites-enabled; else AVAIL=/etc/nginx/conf.d; ENAB=""; fi
COMMON=$AVAIL/tarpin-haut-commun.conf
CONF=$AVAIL/tarpin-haut--$DOMAIN.conf
OLD=$AVAIL/tarpin-haut.conf                     # one file for everything, before 2 December 2026
install -d -m 755 /etc/nginx/tarpin-haut /var/www/letsencrypt

# IPv6: as the box's other sites do (nginx -T without Tarpin Haut's own files)
v6_80=0; v6_443=0
others=$(nginx -T 2>/dev/null | awk '/^# configuration file /{skip = ($4 ~ /tarpin-haut/)} !skip' || true)
echo "$others" | grep -Eq '^[[:space:]]*listen[[:space:]]+\[::\]:80([[:space:];]|$)' && v6_80=1
echo "$others" | grep -Eq '^[[:space:]]*listen[[:space:]]+\[::\]:443([[:space:];]|$)' && v6_443=1
case "$IPV6" in 1) v6_80=1; v6_443=1;; 0) v6_80=0; v6_443=0;; esac
echo "IPv6 : port 80 $([ $v6_80 = 1 ] && echo oui || echo non), port 443 $([ $v6_443 = 1 ] && echo oui || echo non) (IPV6=$IPV6)"

render() {   # $1: tls | http
  local mode=$1 tmp keep_conf="" keep_inc="" keep_common="" keep_old=""
  tmp=$(mktemp -d)
  if [ "$mode" = tls ]; then
    sed -e 's/^#TLS //; s/^#TLS$//' -e '/^#HTTP_ONLY/d' "$APP/deploy/nginx/tarpin-haut-site.conf.tpl"
  else
    sed -e 's/^#HTTP_ONLY//' -e '/^#TLS/d' -e '/^#V6_443/d' "$APP/deploy/nginx/tarpin-haut-site.conf.tpl"
  fi | sed -e "s|__DOMAIN__|$DOMAIN|g" \
       -e "$([ $v6_80 = 1 ] && echo 's/^#V6_80//' || echo '/^#V6_80/d')" \
       -e "$([ $v6_443 = 1 ] && echo 's/^#V6_443//' || echo '/^#V6_443/d')" > "$tmp/site"
  cp "$APP/deploy/nginx/tarpin-haut-commun.conf.tpl" "$tmp/common"
  sed -e "s|__APP__|$APP|g; s|__PORT__|$PORT|g" \
      -e "$([ $gzs = 1 ] && echo 's/^#GZS//' || echo '/^#GZS/d')" \
      -e "$([ $brs = 1 ] && echo 's/^#BRS//' || echo '/^#BRS/d')" "$APP/deploy/nginx/tarpin-haut.locations.inc" > "$tmp/inc"
  [ -f "$CONF" ] && { keep_conf=$tmp/keep_conf; cp -p "$CONF" "$keep_conf"; }
  [ -f "$COMMON" ] && { keep_common=$tmp/keep_common; cp -p "$COMMON" "$keep_common"; }
  [ -f /etc/nginx/tarpin-haut/locations.inc ] && { keep_inc=$tmp/keep_inc; cp -p /etc/nginx/tarpin-haut/locations.inc "$keep_inc"; }
  [ -f "$OLD" ] && { keep_old=$tmp/keep_old; cp -p "$OLD" "$keep_old"; }
  install -m 644 "$tmp/inc" /etc/nginx/tarpin-haut/locations.inc
  install -m 644 "$tmp/common" "$COMMON"
  install -m 644 "$tmp/site" "$CONF"
  rm -f "$OLD"; [ -n "$ENAB" ] && rm -f "$ENAB/tarpin-haut.conf"
  if [ -n "$ENAB" ]; then ln -sfn "$COMMON" "$ENAB/tarpin-haut-commun.conf"; ln -sfn "$CONF" "$ENAB/tarpin-haut--$DOMAIN.conf"; fi
  if nginx -t 2>&1; then
    systemctl reload nginx
    echo "nginx : site tarpin-haut ($mode, $DOMAIN) en place"
    rm -rf "$tmp"
  else
    echo "nginx -t a échoué : la configuration précédente est remise"
    if [ -n "$keep_conf" ]; then cp -p "$keep_conf" "$CONF"; else rm -f "$CONF"; [ -n "$ENAB" ] && rm -f "$ENAB/tarpin-haut--$DOMAIN.conf"; fi
    if [ -n "$keep_common" ]; then cp -p "$keep_common" "$COMMON"; else rm -f "$COMMON"; [ -n "$ENAB" ] && rm -f "$ENAB/tarpin-haut-commun.conf"; fi
    if [ -n "$keep_inc" ]; then cp -p "$keep_inc" /etc/nginx/tarpin-haut/locations.inc; fi
    if [ -n "$keep_old" ]; then
      cp -p "$keep_old" "$OLD"; [ -n "$ENAB" ] && ln -sfn "$OLD" "$ENAB/tarpin-haut.conf"
      rm -f "$COMMON"; [ -n "$ENAB" ] && rm -f "$ENAB/tarpin-haut-commun.conf"
    fi
    rm -rf "$tmp"
    nginx -t >/dev/null 2>&1 || echo "ATTENTION : nginx -t échoue encore, sans rapport avec Tarpin Haut ?"
    exit 1
  fi
}

CERT=/etc/letsencrypt/live/$DOMAIN/fullchain.pem
if [ -f "$CERT" ]; then
  render tls
else
  render http
  if [ "$CERTBOT" = 1 ]; then
    command -v certbot >/dev/null || { echo "certbot absent (apt install certbot)"; exit 1; }
    if [ -n "$EMAIL" ]; then mail=(-m "$EMAIL"); else mail=(--register-unsafely-without-email); fi
    certbot certonly --webroot -w /var/www/letsencrypt -d "$DOMAIN" --non-interactive --agree-tos "${mail[@]}" --keep-until-expiring
    render tls
  else
    echo "pas encore de certificat pour $DOMAIN : relancez deploy.sh avec --certbot (le site répond en http en attendant)"
  fi
fi
# renewals (certbot's own timer or cron) reload nginx when this site's certificate changes
HOOK=/etc/letsencrypt/renewal-hooks/deploy/tarpin-haut-nginx.sh
if [ -d /etc/letsencrypt/renewal-hooks/deploy ]; then
  printf '#!/bin/sh\n# Tarpin Haut: reload nginx after a renewal (webroot certificates do not do it themselves; harmless for the other sites)\nnginx -t && systemctl reload nginx\n' > "$HOOK"
  chmod 755 "$HOOK"
fi

others_t=$(ls "$AVAIL"/tarpin-haut--*.conf 2>/dev/null | grep -v -- "--$DOMAIN.conf" || true)
[ -n "$others_t" ] && echo "Autres domaines du jeu encore servis (à retirer quand ils ne servent plus, voir LISEZ-MOI § 4) : $others_t"
echo "== fait. Santé publique : curl -fsS https://$DOMAIN/api/health"
