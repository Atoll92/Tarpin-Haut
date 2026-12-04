#!/bin/sh
# After a district's batches (batch.sh): their wall textures merged (merge-chunks.py), one atlas run (atlas_add9.py, DENSE=1),
# the credits (levels/<id>/mapillary-credits.json), views for k44.py, the packs locked again, the pages added and their sizes.
# usage: PY=… finish.sh <repo> <level id> <out dir> <batch dir>...
set -e
REPO=$1; ID=$2; O=$3; shift 3; T=$(cd "$(dirname "$0")" && pwd); PY=${PY:-python3}; P=$REPO/levels/$ID/city.pack
RUNS=""; for b in "$@"; do RUNS="$RUNS $b/run"; done
$PY -I "$T/merge-chunks.py" "$O" $RUNS
N0=$($PY -c "
import sys; sys.path.insert(0, '$T'); import mly; print(len((mly.pack_head('$P').get('photo') or {}).get('pages') or []))")
DENSE=1 $PY -I "$T/../bb9/atlas_add9.py" "$O/out/chunks_c.pkl" "$REPO/levels/$ID" "$P" | tail -3
N1=$($PY -c "
import sys; sys.path.insert(0, '$T'); import mly; print(len((mly.pack_head('$P').get('photo') or {}).get('pages') or []))")
$PY -I "$T/credits.py" "$O" "$REPO/levels/$ID" "$N0" $((N1 - N0))
$PY "$T/sheet.py" "$O/out/chunks_c.pkl" "$O/kept.jpg" 80
$PY "$T/views.py" "$O/out/chunks_c.pkl" "$P" 4 "$ID-" > "$O/views.json"; cat "$O/views.json"
(cd "$REPO" && $PY tools/check-packs.py --lock | tail -1)
echo "pages $N0 -> $N1"; for k in $(seq $N0 $((N1 - 1))); do ls -l "$REPO/levels/$ID/f$k.webp" "$REPO/levels/$ID/l$k.webp" | awk '{print $5, $9}'; done
echo FINISH-DONE
