#!/bin/sh
# One district of Marseille global from an IGN download unpacked by split9.py (tools/pipeline/bb9).
# usage: make.sh <raw dir> <work dir> <level id> <ox> <oy> <half> <x0> <y0> <x1> <y1> <name>
#   ox, oy: the frame centre from the first district's centre (metres, x east, y north); half: half the square frame (a multiple of 3);
#   x0..y1: the box of real data in the axes of the first district. The pack goes to levels/<level id>/city.pack of the harness folder.
#   Paths (3 December 2026, so that it runs on the owner's Mac): REPO (the repository, default /home/claude/drone-au-bureau), PY (python3).
set -e
RAW=$1; W=$2; ID=$3; REPO=${REPO:-/home/claude/drone-au-bureau}; PY=${PY:-python3}; T=$REPO/tools/pipeline; P=$REPO/levels/$ID/city.pack
export LEVELS=$REPO/levels PANO_TOOLS=$T/pano_tools BB8_WORK=$W
mkdir -p $W $REPO/levels/$ID
[ -f $W/in/meta.json ] || $PY -I $T/bb8/unpack_d.py $RAW $W $4 $5 $6 $7 $8 $9 ${10} "${11}" | tail -3
[ -f $W/osm/osm.json ] || { echo "no $W/osm/osm.json: the ground stage needs the OpenStreetMap ways of the box (Overpass, out geom)"; exit 1; }
[ -f $W/out/stage1.npz ] || $PY -I $T/bb8/a/bb1.py $W/in $W/out | tail -2
$PY -I $T/bb8/a/bb2.py $W/in $W/out $P $W/osm/osm.json | grep -v "^[a-z]* [0-9]*$" | cut -c1-200 | grep -v "^air\|^car" | tail -6
(cd $T/pano_tools && WSIG=4 WSMOOTH=1 GEO_CFG=$W/in/meta.json PYTHONPATH=$T/pano_tools $PY ground.py $P $W/osm/osm.json $W/out/stage1.npz 4096 | tail -2)
$PY -I $T/bb8/landmarks_d.py $P $W | tail -2
$PY -I $T/bb8/walls_d.py $P $W | head -1
$PY -I $T/bb8/a/restos.py $P | tail -1
GEO_CFG=$W/in/meta.json $PY -I $T/bb8/a/lite.py $P | tail -1
ls -la $P
