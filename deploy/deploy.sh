#!/usr/bin/env bash
# Puts Tarpin Haut on the server, from the Mac, in one command. Idempotent: run it again for every update.
#   deploy/deploy.sh <user>@<server> [--domain D] [--port P] [--certbot] [--email E] [--setup] [--no-build]
#     <user>     an account of the server that may use sudo (or root)
#     --domain   the site's name (default 46-62-226-166.sslip.io); a new domain later: the same command with --domain
#     --port     where server.ts listens on 127.0.0.1 (default 3100: the « webradio » app has 3000)
#     --certbot  ask Let's Encrypt for the certificate (the first time, once the name points at the server)
#     --setup    run deploy/setup-server.sh first (the first time: user « tarpin », Node 22 in /opt/tarpin-haut/node)
#     --no-build reuse dist/ as it is
#     --ipv6     auto (default: as the box's other sites), 1 or 0
# Copies only to /opt/tarpin-haut/app; on the server, deploy/remote-install.sh does the rest (see its head for what it may write).
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="" DOMAIN=46-62-226-166.sslip.io PORT=3100 CERTBOT=0 EMAIL="" SETUP=0 BUILD=1 IPV6=auto
while [ $# -gt 0 ]; do
  case "$1" in
    --domain) DOMAIN=$2; shift 2;;
    --port) PORT=$2; shift 2;;
    --certbot) CERTBOT=1; shift;;
    --email) EMAIL=$2; shift 2;;
    --setup) SETUP=1; shift;;
    --no-build) BUILD=0; shift;;
    --ipv6) IPV6=$2; shift 2;;
    -h|--help) sed -n '2,12p' "$0"; exit 0;;
    -*) echo "option inconnue : $1"; exit 1;;
    *) HOST=$1; shift;;
  esac
done
[ -n "$HOST" ] || { sed -n '2,12p' "$0"; exit 1; }
[[ "$IPV6" =~ ^(auto|0|1)$ ]] || { echo "--ipv6 auto | 0 | 1"; exit 1; }

echo "== vérifications locales"
python3 tools/check-packs.py
if [ $BUILD = 1 ]; then
  # served by the server itself: the API is beside the page, no VITE_API_BASE
  VITE_API_BASE= npm run build
fi
[ -f dist/play.html ] || { echo "dist/ manque : npm run build"; exit 1; }

echo "== connexion à $HOST"
ssh -o BatchMode=yes "$HOST" 'sudo -n true' || { echo "connexion SSH par clé ou sudo sans mot de passe impossible (voir deploy/LISEZ-MOI.md)"; exit 1; }
ssh "$HOST" 'sudo install -d -m 755 /opt/tarpin-haut /opt/tarpin-haut/app'

if [ $SETUP = 1 ]; then
  echo "== préparation du serveur (setup-server.sh)"
  scp -q deploy/setup-server.sh "$HOST:/tmp/tarpin-haut-setup.sh"
  ssh -t "$HOST" 'sudo bash /tmp/tarpin-haut-setup.sh && rm -f /tmp/tarpin-haut-setup.sh'
fi

echo "== copie vers /opt/tarpin-haut/app"
# only these paths; --delete removes, inside them, what the repository no longer has (node_modules and the database are elsewhere).
# No owners or groups (-a would keep the Mac's uid): on the server the code is root's, read by the service.
rsync -rlptDzR --delete --stats --rsync-path="sudo rsync" \
  --exclude 'data/viral-store.json*' --exclude '.DS_Store' \
  dist server server.ts src/daily.ts scripts game-src package.json package-lock.json levels vendor data landing deploy \
  "$HOST:/opt/tarpin-haut/app/"

echo "== installation sur le serveur"
ssh "$HOST" "sudo DOMAIN='$DOMAIN' PORT='$PORT' CERTBOT='$CERTBOT' EMAIL='$EMAIL' IPV6='$IPV6' bash /opt/tarpin-haut/app/deploy/remote-install.sh"

echo "== contrôle depuis l'extérieur"
if curl -fsS --max-time 10 "https://$DOMAIN/api/health"; then echo; echo "En ligne : https://$DOMAIN/play.html"
else curl -fsS --max-time 10 "http://$DOMAIN/api/health" && echo && echo "En ligne en http seulement : relancez avec --certbot"; fi
