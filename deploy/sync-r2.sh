#!/usr/bin/env bash
# Syncs the heavy static game packs (levels/, data/) to a Cloudflare R2 bucket via rclone (deploy/LISEZ-MOI.md § 12).
# Keeps the same Cache-Control policy as nginx (immutable 1 year for versioned .pack.NN parts, no-cache for .parts.json,
# 1 hour + stale-while-revalidate for everything else). Never uploads secrets, databases, or precompressed .gz/.br files.
#
# Usage:
#   deploy/sync-r2.sh <rclone-remote:bucket> [--dry-run]
#
# Example:
#   deploy/sync-r2.sh r2:tarpin-haut-assets --dry-run
#   deploy/sync-r2.sh r2:tarpin-haut-assets
#   VITE_ASSETS_BASE=https://cdn.tarpin-haut.fr deploy/deploy.sh user@server --domain tarpin-haut.fr
set -euo pipefail
cd "$(dirname "$0")/.."

DEST="" DRY=()
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run|-n) DRY=(--dry-run); shift;;
    -h|--help) sed -n '2,12p' "$0"; exit 0;;
    -*) echo "option inconnue : $1"; exit 1;;
    *) DEST=$1; shift;;
  esac
done
[ -n "$DEST" ] || { sed -n '2,12p' "$0"; exit 1; }
command -v rclone >/dev/null 2>&1 || { echo "rclone manquant : brew install rclone (ou apt install rclone)"; exit 1; }

DEST="${DEST%/}"
COMMON=(--fast-list --transfers 16 --checkers 16 --exclude '.DS_Store' --exclude '*.gz' --exclude '*.br' --exclude '.*' --exclude 'viral-store.json*' --exclude '*.sqlite*')

echo "== vérifications locales des packs"
python3 tools/check-packs.py

echo "== 1/3 parts immuables (.pack.NN -> Cache-Control: 1 an, immutable)"
rclone copy levels "$DEST/levels" "${COMMON[@]}" "${DRY[@]}" \
  --include '*.pack.[0-9][0-9]' \
  --header-upload 'Cache-Control: public, max-age=31536000, immutable'

echo "== 2/3 manifestes (.parts.json -> Cache-Control: no-cache)"
rclone copy levels "$DEST/levels" "${COMMON[@]}" "${DRY[@]}" \
  --include '*.parts.json' \
  --header-upload 'Cache-Control: no-cache'

echo "== 3/3 reste de levels/ et data/ (Cache-Control: 1 h + swr 24 h)"
rclone sync levels "$DEST/levels" "${COMMON[@]}" "${DRY[@]}" \
  --exclude '*.pack.[0-9][0-9]' --exclude '*.parts.json' \
  --header-upload 'Cache-Control: public, max-age=3600, stale-while-revalidate=86400'
rclone sync data "$DEST/data" "${COMMON[@]}" "${DRY[@]}" \
  --header-upload 'Cache-Control: public, max-age=3600, stale-while-revalidate=86400'

echo
echo "OK. Pense à vérifier la règle CORS du bucket R2 (AllowedOrigins: [\"https://<ton-domaine>\"] ou [\"*\"], AllowedMethods: [\"GET\", \"HEAD\"], AllowedHeaders: [\"*\"], MaxAgeSeconds: 86400)."
echo "Pour activer côté site : VITE_ASSETS_BASE=https://cdn.<ton-domaine> deploy/deploy.sh ..."
echo "Pour revenir sur Hetzner : relancer deploy/deploy.sh sans VITE_ASSETS_BASE."
