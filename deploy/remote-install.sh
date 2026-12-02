#!/usr/bin/env bash
# Run as root ON THE SERVER by deploy.sh, after the files were copied to /opt/tarpin-haut/app. Idempotent: run it as often as you like.
#   DOMAIN   the site's name (default 46-62-226-166.sslip.io): change it here and run deploy.sh again, nothing else to edit
#   PORT     where server.ts listens on 127.0.0.1 (default 3100; the box's « webradio » app has 3000)
#   CERTBOT  1: ask Let's Encrypt for a certificate if there is none yet (webroot, touches no other site)
#   EMAIL    optional, for Let's Encrypt's expiry mails
# It only ever writes: /opt/tarpin-haut/*, /etc/systemd/system/tarpin-haut*, /etc/nginx/sites-available/tarpin-haut.conf (+ its link in
# sites-enabled), /etc/nginx/tarpin-haut/, /etc/letsencrypt/renewal-hooks/deploy/tarpin-haut-nginx.sh. nginx is reloaded only after
# `nginx -t` passes; if it does not, the previous file is put back.
set -euo pipefail

DOMAIN=${DOMAIN:-46-62-226-166.sslip.io}
PORT=${PORT:-3100}
CERTBOT=${CERTBOT:-0}
EMAIL=${EMAIL:-}
BASE=/opt/tarpin-haut
APP=$BASE/app
NODE=$BASE/node/bin
ENVF=$BASE/tarpin.env

[ "$(id -u)" = 0 ] || { echo "à lancer en root"; exit 1; }
[ -x "$NODE/node" ] && id tarpin >/dev/null 2>&1 || { echo "Lancez d'abord : sudo bash $APP/deploy/setup-server.sh"; exit 1; }
[[ "$DOMAIN" =~ ^[a-z0-9.-]+$ ]] || { echo "DOMAIN invalide : $DOMAIN"; exit 1; }
[[ "$PORT" =~ ^[0-9]+$ ]] || { echo "PORT invalide : $PORT"; exit 1; }

echo "== fichiers et dépendances"
chown -R tarpin:tarpin "$APP"
lockhash=$(sha256sum "$APP/package-lock.json" | cut -c1-16)
if [ ! -d "$APP/node_modules" ] || [ "$(cat "$BASE/var/.lockhash" 2>/dev/null)" != "$lockhash" ]; then
  (cd "$APP" && sudo -u tarpin env PATH="$NODE:/usr/bin:/bin" HOME="$BASE" npm ci --omit=dev --legacy-peer-deps --no-audit --no-fund)
  echo "$lockhash" > "$BASE/var/.lockhash"; chown tarpin:tarpin "$BASE/var/.lockhash"
fi
(cd "$APP" && sudo -u tarpin env PATH="$NODE:/usr/bin:/bin" node -e "require('better-sqlite3')(':memory:').prepare('select 1').get()") \
  || { echo "better-sqlite3 ne se charge pas sur cette machine"; exit 1; }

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
if grep -RlE "server_name[^;]*[[:space:]]$DOMAIN[[:space:];]" /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null | grep -v tarpin-haut; then
  echo "un autre site nginx sert déjà $DOMAIN : arrêt"; exit 1
fi
if grep -q 'sites-enabled' /etc/nginx/nginx.conf; then AVAIL=/etc/nginx/sites-available; ENAB=/etc/nginx/sites-enabled; else AVAIL=/etc/nginx/conf.d; ENAB=""; fi
CONF=$AVAIL/tarpin-haut.conf
install -d -m 755 /etc/nginx/tarpin-haut /var/www/letsencrypt

render() {   # $1: tls | http
  local mode=$1 tmp
  tmp=$(mktemp)
  if [ "$mode" = tls ]; then
    sed -e 's/^#TLS //; s/^#TLS$//' -e '/^#HTTP_ONLY/d' "$APP/deploy/nginx/tarpin-haut.conf.tpl"
  else
    sed -e 's/^#HTTP_ONLY//' -e '/^#TLS/d' "$APP/deploy/nginx/tarpin-haut.conf.tpl"
  fi | sed -e "s|__DOMAIN__|$DOMAIN|g" > "$tmp"
  sed -e "s|__APP__|$APP|g; s|__PORT__|$PORT|g" "$APP/deploy/nginx/tarpin-haut.locations.inc" > "$tmp.inc"
  local backup_conf="" backup_inc=""
  [ -f "$CONF" ] && { backup_conf=$(mktemp); cp -p "$CONF" "$backup_conf"; }
  [ -f /etc/nginx/tarpin-haut/locations.inc ] && { backup_inc=$(mktemp); cp -p /etc/nginx/tarpin-haut/locations.inc "$backup_inc"; }
  install -m 644 "$tmp.inc" /etc/nginx/tarpin-haut/locations.inc
  install -m 644 "$tmp" "$CONF"
  [ -n "$ENAB" ] && ln -sfn "$CONF" "$ENAB/tarpin-haut.conf"
  rm -f "$tmp" "$tmp.inc"
  if nginx -t 2>&1; then
    systemctl reload nginx
    rm -f "$backup_conf" "$backup_inc"
    echo "nginx : site tarpin-haut ($mode) en place"
  else
    echo "nginx -t a échoué : la configuration précédente est remise"
    if [ -n "$backup_conf" ]; then mv "$backup_conf" "$CONF"; else rm -f "$CONF"; [ -n "$ENAB" ] && rm -f "$ENAB/tarpin-haut.conf"; fi
    if [ -n "$backup_inc" ]; then mv "$backup_inc" /etc/nginx/tarpin-haut/locations.inc; fi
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

echo "== fait. Santé publique : curl -fsS https://$DOMAIN/api/health"
