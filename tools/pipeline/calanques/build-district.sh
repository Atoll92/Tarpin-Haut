#!/bin/bash
# One district of the calanques, from nothing to a locked pack, in one command (3 December 2026).
#   tools/pipeline/calanques/build-district.sh <id> [--dry-run] [--keep] [--force]
#   <id>: global-cal2 … global-cal7, global-ile1, global-ile2, or the short key (cal2, ile1…), as in districts.json.
#   --dry-run  checks everything (manifest, scripts, Python modules, disk, network, neighbours) and prints the commands, fetches nothing.
#   --keep     keeps the raw data and the work folder (deleted by default once the pack is made).
#   --force    builds again over an existing pack.
# Settings: KEEPPHOTO (default 1: the photograph as it is, see bb1.py), REPO (default: this repository), PY (a Python with numpy, scipy, pyproj, pillow, opencv-python-headless; default the
# repository's .venv), CAL_WORK (raw data and work folder; default /private/tmp/tarpin-cal/<id>), MIN_FREE_MB (free disk asked on top of the
# district's peak, default 800), LAMP_CSV (« Marseille - Eclairage 2023 » already fetched as CSV, else fetched: 6.4 MB), MAP_MAX, MAP_MPP
# (mkmap-cal.py).
# Steps: IGN (bb9/ign9.py: LiDAR HD, BD ORTHO June 2023, context, BD TOPO, BAN), OpenStreetMap (bb9/osm9.py, bb9/osmgeom.py; with IGN_BIN
# a container of jobs/ign9.js is unpacked by bb9/split9.py instead of ign9.py), the cut at the commune line (clipcommune.py, cal7 only),
# bb9/make.sh (the pack), cal/nature.py when it exists (vegetation and trails of 52-nature.js), sea/flatwater.py --dry (humps at sea),
# split-pack.py over 12 MiB, check-packs.py --lock, the overview map (mkmap-cal.py), the street index (maps/mkrues.py), the lamps
# (lampes/csv2carte.py + mklampes.py), then the raw data deleted.
# It never edits a module of the engine (game-src/): it prints at the end the lines to add to 20-districts.js, 23-depart.js and the others.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd); REPO=${REPO:-$(cd "$HERE/../../.." && pwd)}; T=$REPO/tools/pipeline
DRY=0; KEEP=0; FORCE=0; ARG=
for a in "$@"; do case $a in --dry-run) DRY=1;; --keep) KEEP=1;; --force) FORCE=1;; -*) echo "unknown option $a" >&2; exit 2;; *) ARG=$a;; esac; done
[ -n "$ARG" ] || { echo "usage: $0 <id> [--dry-run] [--keep] [--force]; ids: $(python3 -I "$HERE/manifest.py" "$REPO" --ids)" >&2; exit 2; }
if [ -z "${PY:-}" ]; then for c in "$REPO/.venv/bin/python" "$REPO/../../../.venv/bin/python" python3; do if command -v "$c" >/dev/null 2>&1; then PY=$c; break; fi; done; fi
case $PY in */*) PY=$(cd "$(dirname "$PY")" && pwd)/$(basename "$PY");; esac      # a worktree's .venv is the main checkout's (three levels up)
eval "$(python3 -I "$HERE/manifest.py" "$REPO" "$ARG")"
WORK=${CAL_WORK:-/private/tmp/tarpin-cal/$ID}; RAW=$WORK/raw; W=$WORK/w; P=$REPO/levels/$ID/city.pack
MIN_FREE_MB=${MIN_FREE_MB:-800}
say() { printf '\n== %s\n' "$*"; }
run() { echo "+ $*"; [ $DRY = 1 ] || "$@"; }
problems=0; warn() { echo "!! $*"; problems=$((problems + 1)); }

say "$ID « $NAME »: box x $X0..$X1, z $Z0..$Z1 m (Lambert from the first centre $LX0 $LY0 $LX1 $LY1), frame centre ($OX, $OY) half $HALF"
echo "work folder $WORK; Python $PY; peak disk about $PEAK_MB MB${PACK_EST_MB:+, pack about $PACK_EST_MB MB}${CLIP:+; cut at the $CLIP line}"

# ---- checks
for f in bb9/ign9.py bb9/osm9.py bb9/osmgeom.py bb9/split9.py bb9/make.sh bb8/unpack_d.py bb8/a/bb1.py bb8/a/bb2.py pano_tools/ground.py sea/flatwater.py maps/mkrues.py lampes/csv2carte.py lampes/mklampes.py; do
  [ -f "$T/$f" ] || warn "missing $T/$f"; done
for f in "$REPO/tools/split-pack.py" "$REPO/tools/check-packs.py" "$HERE/mkmap-cal.py" "$HERE/clipcommune.py" "$HERE/limite-communale.json"; do [ -f "$f" ] || warn "missing $f"; done
miss=$("$PY" -I -c "
import importlib.util
print(' '.join(m for m in ('numpy', 'scipy', 'pyproj', 'PIL', 'cv2') if importlib.util.find_spec(m) is None))" 2>/dev/null || echo "python?")
[ -z "$miss" ] || warn "$PY lacks: $miss (pip install numpy scipy pyproj pillow opencv-python-headless: about 150 MB)"
if [ -f "$P" ] || [ -f "$P.parts.json" ]; then [ $FORCE = 1 ] && echo "a pack exists: --force, it will be replaced" || warn "levels/$ID already has a pack (use --force)"; fi
d=$WORK; while [ ! -d "$d" ]; do d=$(dirname "$d"); done
free=$(df -m "$d" 2>/dev/null | awk 'NR==2 {print $4}'); free=${free:-0}
need=$((PEAK_MB + MIN_FREE_MB)); echo "disk: $free MB free, $need MB asked ($PEAK_MB at the peak + $MIN_FREE_MB kept free for the others)"
[ "$free" -ge "$need" ] || warn "not enough free disk: $free MB < $need MB"
for u in "https://data.geopf.fr/wms-r/wms?SERVICE=WMS&REQUEST=GetCapabilities&VERSION=1.3.0" "https://api.openstreetmap.org/api/capabilities"; do
  code=$(curl -s -o /dev/null -r 0-0 -m 20 -w '%{http_code}' -A tarpin-haut-pipeline "$u" || true); case $code in 2*) echo "reachable: ${u%%\?*} ($code)";; *) warn "not reachable from this shell: ${u%%\?*} ($code)";; esac; done
[ -z "$JOINS_MISSING" ] || echo "note: neighbours without a pack yet: $JOINS_MISSING (the district builds; the craft reaches it once they are in the game)"
[ -f "$REPO/tools/pipeline/cal/nature.py" ] && echo "cal/nature.py found: vegetation and trails will be made" || echo "note: tools/pipeline/cal/nature.py not in this tree (the nature work): no nature.bin / sentiers.json, run it afterwards"
if [ $DRY = 0 ] && [ $problems -gt 0 ]; then echo "stopped: $problems problem(s) above"; exit 1; fi

# ---- data
say "1. IGN Géoplateforme (Licence Ouverte 2.0)"
if [ -n "${IGN_BIN:-}" ]; then
  run mkdir -p "$WORK/split"; run python3 -I "$T/bb9/split9.py" "$IGN_BIN" "$WORK/split"; run mv "$WORK/split/raw_${IGN_KEY:-$KEY}" "$RAW"
else run mkdir -p "$RAW"; run "$PY" -I "$T/bb9/ign9.py" "$RAW" "$LX0" "$LY0" "$LX1" "$LY1" "$ORTHO"; fi
say "2. OpenStreetMap (ODbL)"
run "$PY" -I "$T/bb9/osm9.py" "$WORK/osm-src.json" w "$LX0" "$LY0" "$LX1" "$LY1"
run python3 -I "$T/bb9/osmgeom.py" "$WORK/osm-src.json" "$WORK"
[ $DRY = 1 ] || rm -f "$WORK/osm-src.json"
if [ "$CLIP" = commune ]; then say "2b. cut at the commune line"; run "$PY" -I "$HERE/clipcommune.py" "$RAW" "$W/osm/osm.json"; fi
say "2c. buildings OpenStreetMap has and the BD TOPO has not, when the LiDAR sees them (osmbati.py)"
run "$PY" -I "$HERE/osmbati.py" "$RAW" "$W/osm/osm.json"

# ---- the pack
say "3. the pack (bb9/make.sh)"
run env REPO="$REPO" PY="$PY" KEEPPHOTO="${KEEPPHOTO:-1}" sh "$T/bb9/make.sh" "$RAW" "$W" "$ID" "$OX" "$OY" "$HALF" "$LX0" "$LY0" "$LX1" "$LY1" "$NAME"
if [ -f "$T/cal/nature.py" ]; then say "3b. vegetation and trails (cal/nature.py)"; run "$PY" -I "$T/cal/nature.py" "$RAW" "$W/osm/osm.json" "$REPO/levels/$ID" "$OX" "$OY" "$HALF"; fi
say "3c. humps at sea (flatwater.py: the made-up heights of the ground model over the water go down to their basin; nothing when there are none)"
run "$PY" -I "$T/sea/flatwater.py" "$P"
run rm -f "$REPO/levels/$ID/roadmask_view.jpg"      # ground.py's picture for checking by eye, not served
say "4. size, parts, lock"
if [ $DRY = 0 ]; then
  sz=$(stat -f %z "$P" 2>/dev/null || stat -c %s "$P"); echo "city.pack: $((sz / 1048576)) MiB ($sz bytes)"
  if [ "$sz" -gt 12582912 ]; then run python3 -I "$REPO/tools/split-pack.py" "$P"; fi
else echo "+ python3 tools/split-pack.py $P   (only when over 12 MiB)"; fi
run python3 -I "$REPO/tools/check-packs.py" "$REPO" --lock
run python3 -I "$REPO/tools/check-packs.py" "$REPO"

# ---- around it
say "5. the overview map (levels/maps/global.webp)"
if [ $DRY = 1 ]; then "$PY" -I "$HERE/mkmap-cal.py" "$REPO" "$W" "$ID" --dry || true; else run "$PY" -I "$HERE/mkmap-cal.py" "$REPO" "$W" "$ID"; fi
say "6. the street index (levels/maps/global-rues.json): 20-districts.js as it is, plus this district's line"
RR=$WORK/rues-root
if [ $DRY = 0 ]; then
  mkdir -p "$RR/game-src"; ln -sfn "$REPO/levels" "$RR/levels"; cp "$REPO/game-src/20-districts.js" "$RR/game-src/"
  grep -q "id: '$ID'" "$RR/game-src/20-districts.js" || printf '\n// %s\n' "$DJS" >> "$RR/game-src/20-districts.js"
fi
run python3 -I "$T/maps/mkrues.py" "$RR"
say "7. the lamps (levels/global/lampes.json), box $LAMP_BOX"
CSV=${LAMP_CSV:-$WORK/eclairage.csv}
[ -f "$CSV" ] || run curl -sfL -m 300 -A tarpin-haut-pipeline -o "$CSV" "https://www.datasud.fr/fr/dataset/datasets/858/resource/1013/download/"
run env CALANQUES=1 python3 -I "$T/lampes/csv2carte.py" "$CSV" "$WORK/eclairage-carte.json"
run env LAMP_BOX="$LAMP_BOX" "$PY" -I "$T/lampes/mklampes.py" "$WORK/eclairage-carte.json" "$REPO/levels/global/lampes.json"

say "8. cleaning"
if [ $KEEP = 1 ]; then echo "kept: $WORK ($(du -sh "$WORK" 2>/dev/null | cut -f1))"; else run rm -rf "$WORK"; fi
[ $DRY = 1 ] || df -h / | tail -1

cat <<EOF

== to add by hand (engine modules: this script does not edit them)
- game-src/20-districts.js, in DISTRICTS.global (after the last entry):
    $DJS
- game-src/23-depart.js: the MAPS line printed by step 5.
- game-src/52-nature.js: '$ID' in NATURE.ids and NATURE.rock (vegetation, trails, limestone ground).
- game-src/42-iles.js: for ile1 / ile2, ILES_OWN entries (jarre: 'global-ile1'; plane, riou: 'global-ile2') so the far copy hides while the district is built.
- place links (?lieu=): see ~/Downloads/Tarpin-Haut-visuels/09-calanques/zones/$KEY.md.
- then: python3 tools/check-packs.py, npm run build, tools/tests/k66.py-style flight into the district, stills, CLAUDE.md notes.
EOF
[ $DRY = 1 ] && echo "dry run: $problems problem(s) found" || true
