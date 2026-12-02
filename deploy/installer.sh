#!/usr/bin/env bash
# Installs Tarpin Haut (server.ts: the game, /api/players, /api/daily) on a fresh Hetzner server, Ubuntu 24.04 or Debian 12.
# From the Mac:   ssh root@IP_DU_SERVEUR 'DOMAINE=jeu.exemple.fr bash -s' < deploy/installer.sh
#   DOMAINE  optional: a domain whose DNS A record already points at the server -> HTTPS by Caddy (Let's Encrypt).
#            Without it the game answers on http://IP_DU_SERVEUR.
#   BRANCHE  optional, default main.
# Run it again to update (git pull, build, restart). The scores (data/viral-store.json) are kept.
set -euo pipefail
DOMAINE="${DOMAINE:-}"; BRANCHE="${BRANCHE:-main}"
REPO=https://github.com/atoll92/Tarpin-Haut.git; DIR=/srv/tarpin-haut; USR=tarpin
export DEBIAN_FRONTEND=noninteractive

echo "== paquets"
apt-get update -qq
apt-get install -y -qq git curl ca-certificates gnupg python3 debian-keyring debian-archive-keyring apt-transport-https ufw >/dev/null
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq && apt-get install -y -qq caddy >/dev/null
fi

echo "== code"
id "$USR" >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin "$USR"
if [ -d "$DIR/.git" ]; then
  sudo -u "$USR" git -C "$DIR" fetch --depth 1 origin "$BRANCHE" && sudo -u "$USR" git -C "$DIR" reset --hard "origin/$BRANCHE"
else
  mkdir -p "$DIR" && chown "$USR:$USR" "$DIR"
  sudo -u "$USR" git clone --depth 1 --branch "$BRANCHE" "$REPO" "$DIR"
fi
cd "$DIR"
sudo -u "$USR" python3 tools/check-packs.py >/dev/null
sudo -u "$USR" npm install --no-audit --no-fund --legacy-peer-deps >/dev/null
sudo -u "$USR" npm run build >/dev/null

echo "== service"
cat > /etc/systemd/system/tarpin-haut.service <<EOF
[Unit]
Description=Tarpin Haut (server.ts)
After=network.target
[Service]
User=$USR
WorkingDirectory=$DIR
Environment=NODE_ENV=production
ExecStart=$DIR/node_modules/.bin/tsx server.ts
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload && systemctl enable --now tarpin-haut >/dev/null 2>&1 && systemctl restart tarpin-haut

echo "== web (Caddy devant le port 3000)"
SITE="${DOMAINE:-:80}"
cat > /etc/caddy/Caddyfile <<EOF
$SITE {
	encode zstd gzip
	reverse_proxy 127.0.0.1:3000
}
EOF
systemctl reload caddy || systemctl restart caddy

ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw --force enable >/dev/null

sleep 3
curl -fsS -o /dev/null http://127.0.0.1:3000/play.html && echo "OK : le jeu répond. Adresse : ${DOMAINE:+https://$DOMAINE}${DOMAINE:-http://$(curl -fsS -4 ifconfig.me 2>/dev/null || hostname -I | cut -d' ' -f1)}" || { echo "Le jeu ne répond pas : journalctl -u tarpin-haut -n 50"; exit 1; }
