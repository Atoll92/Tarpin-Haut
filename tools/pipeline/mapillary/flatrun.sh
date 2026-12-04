#!/bin/sh
# The flat photographs of a work folder (flat-district.sh) registered (regflat.py), projected on the walls (project.py, which reads their
# coverage), culled (cull9.py); the textures stay in <work>/out/chunks_c.pkl for merge-chunks.py / an atlas run, the photographs are deleted.
# usage: PY=… flatrun.sh <repo> <level id> <work dir> <city.pack (whole)> [parts = 8]
set -e
REPO=$1; ID=$2; W=$3; P=$4; N=${5:-8}; T=$(cd "$(dirname "$0")" && pwd); PY=${PY:-python3}
mkdir -p "$W/reg" "$W/out"
for p in $(seq 0 $((N - 1))); do GEO_CFG=$W/in15/meta.json PANO_IN=$W/pano $PY -I -u "$T/regflat.py" "$W/reg" $p $N > "$W/reg/flat_$p.txt" 2>&1 & done; wait
$PY -c "
import json, glob; R = {}
for f in glob.glob('$W/reg/reg_flat_*.json'): R.update(json.load(open(f)))
json.dump(R, open('$W/reg/reg_final.json', 'w')); print('flat photographs', len(R), 'kept', sum(r['ok'] for r in R.values()))"
GEO_CFG=$W/in15v/meta.json PACK=$P STAGE=$W/out/stage1.npz PANO_IN=$W/pano $PY -I -u "$T/../pano_tools/project.py" "$W/reg/reg_final.json" "$W/out/chunks.pkl" 24 > "$W/out/project.log" 2>&1; grep -E "^cameras|^chunks|dropped" "$W/out/project.log"
$PY -I "$T/../bb9/cull9.py" "$W/out/chunks.pkl" "$W/out/chunks_c.pkl" "$W/out/cull.jpg"
$PY "$T/sheet.py" "$W/out/chunks_c.pkl" "$W/out/kept.jpg" 60 || true
[ -n "$KEEP" ] || { find "$W/pano" -name "*.jpg" -delete; rm -f "$W/out/chunks.pkl"; }
echo FLATRUN-DONE
