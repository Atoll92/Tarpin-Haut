#!/usr/bin/env bash
# Prepares the server for Tarpin Haut, once (running it again changes nothing that is already right). Run as root ON THE SERVER:
#     sudo bash /opt/tarpin-haut/app/deploy/setup-server.sh        (deploy.sh copies it there and offers to run it)
# What it does, and nothing else:
#   - a system user « tarpin » (no shell, no password) that runs the game;
#   - /opt/tarpin-haut owned by root (the code, Node, the settings: tarpin reads them, never writes them), and the two folders that are
#     tarpin's own: var/ (the database, its backups) and deps/ (node_modules, installed by tarpin with npm, scripts off);
#   - Node.js 22 for arm64/x64 in /opt/tarpin-haut/node, from nodejs.org, checked against its SHA-256, unpacked as root's (the system's own
#     node, used by other apps, is not touched);
#   - rsync, curl, xz-utils if missing (with needrestart told to restart nothing: the box runs other sites). No compilers: better-sqlite3
#     comes as a prebuilt binary for linux-arm64 and Node 22; if it ever does not, remote-install.sh says what to install;
#   - /var/www/letsencrypt for certbot's webroot checks.
# It does not touch nginx, other sites, other services, the firewall or SSH (see deploy/LISEZ-MOI.md, « Sécuriser le serveur »).
set -euo pipefail

BASE=/opt/tarpin-haut
NODE_MAJOR=22
NODE_MIN=22.18.0

[ "$(id -u)" = 0 ] || { echo "à lancer en root (sudo)"; exit 1; }

echo "== utilisateur tarpin"
if ! id tarpin >/dev/null 2>&1; then
  useradd --system --home-dir "$BASE" --no-create-home --shell /usr/sbin/nologin tarpin
fi
# root's: nothing tarpin could turn into a path root writes through
for d in "$BASE" "$BASE/app"; do
  [ -L "$d" ] && { echo "$d est un lien symbolique : arrêt"; exit 1; }
  install -d -o root -g root -m 755 "$d"
done
# tarpin's own (created once; never written by root afterwards)
[ -L "$BASE/var" ] || [ -d "$BASE/var" ] || install -d -o tarpin -g tarpin -m 700 "$BASE/var"
[ -L "$BASE/deps" ] || [ -d "$BASE/deps" ] || install -d -o tarpin -g tarpin -m 755 "$BASE/deps"
install -d -m 755 /var/www/letsencrypt

echo "== paquets"
need=()
for p in rsync curl ca-certificates xz-utils; do
  dpkg -s "$p" >/dev/null 2>&1 || need+=("$p")
done
if [ ${#need[@]} -gt 0 ]; then
  apt-get update -q
  NEEDRESTART_MODE=l NEEDRESTART_SUSPEND=1 DEBIAN_FRONTEND=noninteractive apt-get install -y -q --no-install-recommends "${need[@]}"
fi

echo "== Node.js $NODE_MAJOR"
for d in "$BASE"/node-v*; do [ -d "$d" ] && [ ! -L "$d" ] && chown -R root:root "$d"; done     # an older unpacking kept the tarball's owner
ver_ge() { [ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -1)" = "$2" ]; }
have=""
[ -x "$BASE/node/bin/node" ] && have=$("$BASE/node/bin/node" -v | sed 's/^v//')
if [ -n "$have" ] && ver_ge "$have" "$NODE_MIN"; then
  echo "Node $have déjà là"
else
  case "$(uname -m)" in aarch64|arm64) arch=arm64;; x86_64) arch=x64;; *) echo "architecture inconnue $(uname -m)"; exit 1;; esac
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  base_url="https://nodejs.org/dist/latest-v${NODE_MAJOR}.x"
  curl -fsSL "$base_url/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
  file=$(grep -o "node-v[0-9.]*-linux-${arch}\.tar\.xz" "$tmp/SHASUMS256.txt" | head -1)
  [ -n "$file" ] || { echo "pas de Node $NODE_MAJOR pour linux-$arch"; exit 1; }
  curl -fsSL "$base_url/$file" -o "$tmp/$file"
  (cd "$tmp" && grep " $file\$" SHASUMS256.txt | sha256sum -c -)
  tar --no-same-owner -xJf "$tmp/$file" -C "$BASE"
  chown -R root:root "$BASE/${file%.tar.xz}"
  ln -sfn "$BASE/${file%.tar.xz}" "$BASE/node"
  echo "Node $("$BASE/node/bin/node" -v) installé dans $BASE/node"
fi

echo "== prêt. Ensuite, depuis le Mac : deploy/deploy.sh <utilisateur>@<serveur>"
