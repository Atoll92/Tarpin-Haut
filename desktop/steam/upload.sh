#!/usr/bin/env bash
# Uploads the two builds to Steam with steamcmd (SteamPipe). Run it on the Mac after the CI artefacts are unpacked into desktop/release/:
#   desktop/release/win-unpacked/   (from the artefact « Tarpin-Haut-windows »)
#   desktop/release/mac-universal/Tarpin Haut.app   (from « Tarpin-Haut-mac », signed and notarised)
# usage: APP_ID=123 DEPOT_WIN=124 DEPOT_MAC=125 STEAM_USER=login ./upload.sh "description"
# steamcmd asks for the password and the Steam Guard code itself: they are never written here.
set -euo pipefail
cd "$(dirname "$0")"
: "${APP_ID:?APP_ID manquant}" "${DEPOT_WIN:?DEPOT_WIN manquant}" "${DEPOT_MAC:?DEPOT_MAC manquant}" "${STEAM_USER:?STEAM_USER manquant}"
test -f "../release/win-unpacked/Tarpin Haut.exe" || { echo "build Windows absent de desktop/release/win-unpacked"; exit 1; }
test -d "../release/mac-universal/Tarpin Haut.app" || { echo "build Mac absent de desktop/release/mac-universal"; exit 1; }
mkdir -p gen output
for f in app_build.vdf depot_windows.vdf depot_mac.vdf; do
  sed -e "s/APP_ID/$APP_ID/g" -e "s/DEPOT_WIN/$DEPOT_WIN/g" -e "s/DEPOT_MAC/$DEPOT_MAC/g" -e "s/BUILD_DESC/${1:-$(date +%F)}/g" -e 's#"\.\./release/#"../../release/#' "$f" > "gen/$f"
done
sed -i.bak -e 's#"BuildOutput"	"./output/"#"BuildOutput"	"../output/"#' gen/app_build.vdf && rm -f gen/*.bak
steamcmd +login "$STEAM_USER" +run_app_build "$(pwd)/gen/app_build.vdf" +quit
echo "Envoyé. Mettre la build en ligne depuis Steamworks (SteamPipe > Builds) sur une branche bêta d'abord."
