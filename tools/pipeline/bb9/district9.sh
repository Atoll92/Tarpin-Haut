#!/bin/sh
# Façade photographs for a district of Marseille global from its published pack alone (no IGN data): the run of 2 December 2026 for the
# Corniche, the Catalans, Endoume and the Prado beaches, from Panoramax containers fetched with jobs/survey9.js + panoramax9.js + dl9.js.
# usage: district9.sh <repo> <work dir> <level id> new|add <container.bin>...
#   new: the district had no photographs (atlas9.py); add: it had some, the new ones go on walls that had none (atlas_add9.py).
# Steps: frame9.py (frame of registration from the pack), unpack, reg9.py (BUILT=1: amateur cameras fitted on the built side of their skyline),
# regfinish9.py (and a professional camera that fits at cost 5 or more is left out), project.py on the eroded surface model (in15v),
# cull9.py (foliage, sea, black), then the atlas.
set -e
REPO=$1; W=$2; ID=$3; MODE=$4; shift 4; T=$REPO/tools/pipeline; P=$REPO/levels/$ID/city.pack; NP=${NP:-$(nproc 2>/dev/null || sysctl -n hw.ncpu)}; PY=${PY:-python3}      # PY: a Python with numpy, scipy, opencv (the repository's .venv on the Mac)
$PY -I $T/bb9/frame9.py $P $W
for f in "$@"; do $PY -I $T/bb6/unpack_pano.py "$f" $W/pano | tail -1; [ -z "$DELBIN" ] || rm -f "$f"; done      # DELBIN=1: each container deleted once unpacked (disk)
for p in $(seq 0 $((NP - 1))); do BUILT=1 GEO_CFG=$W/in15/meta.json PANO_IN=$W/pano $PY -I -u $T/bb9/reg9.py $W/reg $p $NP $W/in/cls.png > $W/reg/log_$p.txt 2>&1 & done; wait
GEO_CFG=$W/in15/meta.json PANO_IN=$W/pano $PY -I $T/bb9/regfinish9.py $W/reg | tail -1
$PY -c "
import json; p='$W/reg/reg_final.json'; R=json.load(open(p)); n=0
for r in R.values():
    if r['model'].startswith('imajbox') and r['cost'] >= 5: r['ok'] = False; n += 1
json.dump(R, open(p, 'w')); print('professional cameras left out for a poor fit', n, 'kept in all', sum(1 for r in R.values() if r['ok']))"
PPM=24; if [ "$MODE" = add ]; then PPM=$($PY -c "
import gzip, json, struct; r = gzip.decompress(open('$P', 'rb').read()); h = json.loads(r[4:4 + struct.unpack_from('<I', r, 0)[0]]); print(h['photo']['ppm'])"); fi      # added pages keep the district's own pixels a metre
GEO_CFG=$W/in15v/meta.json PACK=$P STAGE=$W/out/stage1.npz PANO_IN=$W/pano $PY -I -u $T/pano_tools/project.py $W/reg/reg_final.json $W/out/chunks.pkl $PPM > $W/out/project.log 2>&1; grep -E "^chunks|dropped" $W/out/project.log
$PY -I $T/bb9/cull9.py $W/out/chunks.pkl $W/out/chunks_c.pkl $W/out/cull.jpg
if [ -n "$NOATLAS" ]; then echo "NOATLAS: chunks left in $W/out/chunks_c.pkl"      # batches of a district merged later (mapillary/merge-chunks.py), one atlas for all
elif [ "$MODE" = new ]; then $PY -I $T/bb9/atlas9.py $W/out/chunks_c.pkl $REPO/levels/$ID $P | tail -2; else $PY -I $T/bb9/atlas_add9.py $W/out/chunks_c.pkl $REPO/levels/$ID $P | tail -2; fi
echo FINISHED
