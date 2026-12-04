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
#     --precomp  auto (default: .gz files written on the server at each deploy and sent by nginx's gzip_static when it has it, .br when
#                brotli is already there; nothing is installed) or 0 (none)
# Copies only to /opt/tarpin-haut/app; on the server, deploy/remote-install.sh does the rest (see its head for what it may write).
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="" DOMAIN=46-62-226-166.sslip.io PORT=3100 CERTBOT=0 EMAIL="" SETUP=0 BUILD=1 IPV6=auto PRECOMP=auto
while [ $# -gt 0 ]; do
  case "$1" in
    --domain) DOMAIN=$2; shift 2;;
    --port) PORT=$2; shift 2;;
    --certbot) CERTBOT=1; shift;;
    --email) EMAIL=$2; shift 2;;
    --setup) SETUP=1; shift;;
    --no-build) BUILD=0; shift;;
    --ipv6) IPV6=$2; shift 2;;
    --precomp) PRECOMP=$2; shift 2;;
    -h|--help) sed -n '2,14p' "$0"; exit 0;;
    -*) echo "option inconnue : $1"; exit 1;;
    *) HOST=$1; shift;;
  esac
done
[ -n "$HOST" ] || { sed -n '2,14p' "$0"; exit 1; }
[[ "$IPV6" =~ ^(auto|0|1)$ ]] || { echo "--ipv6 auto | 0 | 1"; exit 1; }
[[ "$PRECOMP" =~ ^(auto|0)$ ]] || { echo "--precomp auto | 0"; exit 1; }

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
# Three passes, because tarpin-engine.js?v=<build> is kept a year by browsers (tarpin-haut-commun.conf.tpl) and the React bundle
# (dist/assets/index-<hash>.js) changes its name at every build:
#   1. everything but dist/ (levels, vendor, the server's code), with --delete: the long one when packs change; the site is untouched;
#   2. dist/ without its pages and version.json, WITHOUT --delete: the new engine and the new bundle arrive beside the old bundle,
#      which the old play.html, still served, goes on asking for;
#   3. everything, with --delete-after: the pages and version.json arrive, then the old bundles go.
# So a visitor never gets a page whose bundle is missing (the game would not start), nor the new play.html while the old engine is
# still there (he would keep that old engine under the new address); the worst is an old page with the new engine, for the few
# seconds of passes 2 and 3.
# The .gz and .br files the server wrote at the last deploy are not in the repository: --delete removes those of levels/ and vendor/
# in pass 1, those of dist/ are removed before pass 2 (nginx's gzip_static never looks at dates: an old tarpin-engine.js.gz would be
# sent in place of the new engine); remote-install.sh writes them all again from the new files.
SRC=(dist server server.ts src/daily.ts scripts game-src package.json package-lock.json levels vendor data landing deploy)
REST=("${SRC[@]:1}")
EXC=(--exclude 'data/viral-store.json*' --exclude '.DS_Store')
DEST="$HOST:/opt/tarpin-haut/app/"
rsync -rlptDzR --delete --stats --rsync-path="sudo rsync" "${EXC[@]}" "${REST[@]}" "$DEST"
ssh "$HOST" "sudo sh -c 'if [ -d /opt/tarpin-haut/app/dist ]; then find /opt/tarpin-haut/app/dist -type f \\( -name \"*.gz\" -o -name \"*.br\" -o -name \".tarpin-precomp.*\" \\) -delete; fi'"
rsync -rlptDzR --stats --rsync-path="sudo rsync" "${EXC[@]}" --exclude '/dist/*.html' --exclude '/dist/version.json' dist "$DEST"
rsync -rlptDzR --delete-after --rsync-path="sudo rsync" "${EXC[@]}" "${SRC[@]}" "$DEST"

echo "== installation sur le serveur"
ssh "$HOST" "sudo DOMAIN='$DOMAIN' PORT='$PORT' CERTBOT='$CERTBOT' EMAIL='$EMAIL' IPV6='$IPV6' PRECOMP='$PRECOMP' bash /opt/tarpin-haut/app/deploy/remote-install.sh"

echo "== contrôle depuis l'extérieur"
SANTE=1
if curl -fsS --max-time 10 "https://$DOMAIN/api/health"; then echo; echo "En ligne : https://$DOMAIN/play.html"; SITE="https://$DOMAIN"
elif curl -fsS --max-time 10 "http://$DOMAIN/api/health"; then echo; echo "En ligne en http seulement : relancez avec --certbot"; SITE="http://$DOMAIN"
else echo "/api/health ne répond ni en https ni en http : voir « journalctl -u tarpin-haut » sur le serveur"; SITE="https://$DOMAIN"; SANTE=0; fi
# what the visitors' browsers will get (to read, nothing here stops the deploy): the big files compressed, the engine kept a year at
# its versioned address and checked every time without it, the page itself checked every time
head1() { { curl -sI --max-time 15 -H 'Accept-Encoding: br, gzip' "$1" | tr -d '\r' | grep -iE '^(HTTP/|content-encoding:|content-length:|cache-control:)' | tr '\n' ' '; } || true; echo; }
V=$(sed -n 's/.*"id":"\([^"]*\)".*/\1/p' dist/version.json 2>/dev/null || true)
echo "== en-têtes (compression et cache)"
for u in levels/global/trafic.json levels/global-cal2/nature.bin "tarpin-engine.js?v=$V" "tarpin-engine.css?v=$V" tarpin-engine.js play.html; do
  printf '%s : ' "$u"; head1 "$SITE/$u"
done
echo "   attendu : content-encoding gzip (ou br) sur les quatre premiers ; « immutable » seulement sur les deux adresses en ?v= ; no-cache sur tarpin-engine.js seul et play.html"
# the box's other site must answer as before (nginx was reloaded only after `nginx -t` passed)
echo "turbogazette.fr : $(curl -s -o /dev/null --max-time 15 -w '%{http_code}' https://turbogazette.fr/ || true) (attendu : 200, ou la redirection habituelle)"
[ $SANTE = 1 ] || exit 1
