#!/bin/sh
# Façade photographs of a district from Mapillary panoramas, the whole run (4 December 2026):
#   fetch-district.sh (containers of levelled panoramas) → bb9/district9.sh (frame, unpack, reg9 BUILT=1, regfinish9, project, cull, atlas)
#   → credits.py (levels/<id>/mapillary-credits.json) → check-packs.py --lock. The panoramas (containers and unpacked) are deleted at the end;
#   the work folder keeps the registration, the chunks' contact sheet and the logs.
# usage: PY=<repo>/.venv/bin/python district.sh <repo> <survey.json> <level id> new|add <work dir> [parts = 6] [MB a part = 90]
set -e
REPO=$1; S=$2; ID=$3; MODE=$4; W=$5; N=${6:-6}; MB=${7:-90}; T=$(cd "$(dirname "$0")" && pwd); PY=${PY:-python3}; export PY
P=$REPO/levels/$ID/city.pack; [ -f "$P" ] || { echo "$P is cut in parts: join it first (cat city.pack.0* > city.pack) and cut it again with tools/split-pack.py after"; exit 1; }
N0=$($PY -c "
import sys; sys.path.insert(0, '$T'); import mly; H = mly.pack_head('$P'); print(len((H.get('photo') or {}).get('pages') or []))")
[ -n "$SKIPFETCH" ] || sh "$T/fetch-district.sh" "$REPO" "$S" "$W/bins" "$N" "$MB"
DELBIN=1 DENSE=1 sh "$T/../bb9/district9.sh" "$REPO" "$W/run" "$ID" "$MODE" "$W"/bins/mly-*.bin
N1=$($PY -c "
import sys; sys.path.insert(0, '$T'); import mly; H = mly.pack_head('$P'); print(len((H.get('photo') or {}).get('pages') or []))")
$PY -I "$T/credits.py" "$W/run" "$REPO/levels/$ID" "$N0" $((N1 - N0))
$PY "$T/views.py" "$W/run/out/chunks_c.pkl" "$P" 4 "$ID-" > "$W/views.json"; cat "$W/views.json"
(cd "$REPO" && $PY tools/check-packs.py --lock | tail -2)
echo "pages $N0 -> $N1"; for k in $(seq $N0 $((N1 - 1))); do ls -l "$REPO/levels/$ID/f$k.webp" "$REPO/levels/$ID/l$k.webp" | awk '{print $5, $9}'; done
[ -n "$KEEP" ] || { rm -rf "$W/bins"; find "$W/run/pano" -name "*.jpg" -delete; }
echo DISTRICT-DONE
