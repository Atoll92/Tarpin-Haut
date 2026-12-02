#!/bin/sh
# The façade photographs of one district of bb9, once its working folder exists (make.sh, or unpack_d.py + bb1.py: in/, in50/, out/stage1.npz)
# and the Panoramax containers of the district (jobs/survey9.js, jobs/panoramax9.js, jobs/dl9.js, through the owner's Chrome) have been staged.
# usage: facades.sh <repo> <work dir> <level id> <container.bin>...
#   1. unpack the containers into <work dir>/pano (full 4096x2048 panoramas + meta.json);
#   2. register every panorama on the LiDAR surface model at 50 cm by its skyline, one process a processor (reg9.py: reg.py's loop, with cars on viaducts; it skips what done.json holds);
#   3. gather (regfinish9.py -> reg/reg_final.json: cars as in bb8, bikes and amateurs fitted again near their neighbours or left out), project on the walls of the published pack at 24 px a metre (project.py -> out/chunks.pkl);
#   4. atlas pages into <repo>/levels/<level id>/ and the 'photo' part into its city.pack (atlas9.py).
# The pack is not rebuilt: the walls photographed are those of the pack as published (building, ring and edge numbers).
set -e
REPO=$1; W=$2; ID=$3; shift 3; T=$REPO/tools/pipeline; P=$REPO/levels/$ID/city.pack; NP=$(nproc)
mkdir -p $W/pano $W/reg
for f in "$@"; do python3 -I $T/bb6/unpack_pano.py "$f" $W/pano | tail -1; done
GEO_CFG=$W/in50/meta.json PANO_IN=$W/pano python3 -I $T/bb9/regfinish9.py $W/reg > /dev/null 2>&1 || true
for p in $(seq 0 $((NP - 1))); do GEO_CFG=$W/in50/meta.json PANO_IN=$W/pano python3 -I -u $T/bb9/reg9.py $W/reg $p $NP $W/in/cls.png > $W/reg/log_$p.txt 2>&1 & done; wait
GEO_CFG=$W/in50/meta.json PANO_IN=$W/pano python3 -I $T/bb9/regfinish9.py $W/reg | tail -1
GEO_CFG=$W/in50/meta.json PACK=$P STAGE=$W/out/stage1.npz PANO_IN=$W/pano python3 -I -u $T/pano_tools/project.py $W/reg/reg_final.json $W/out/chunks.pkl 24 > $W/out/project.log 2>&1; tail -4 $W/out/project.log
python3 -I $T/bb9/atlas9.py $W/out/chunks.pkl $REPO/levels/$ID $P | tail -2
echo FINISHED
