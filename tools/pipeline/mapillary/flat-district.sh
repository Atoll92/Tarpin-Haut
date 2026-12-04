#!/bin/sh
# Flat Mapillary photographs of a district into a work folder (flat.py, N side by side), then their records merged.
# usage: PY=… flat-district.sh <repo> <survey.json> <work dir with frame9.py done> [N = 3] [MB a part = 130] [spacing m = 6]
# env WIDE (default 6144 here: 17 px a degree), USERS, SINCE, MINQ as flat.py.
REPO=$1; S=$2; W=$3; N=${4:-3}; MB=${5:-130}; SP=${6:-6}; PY=${PY:-python3}; T=$(dirname "$0"); export WIDE=${WIDE:-6144}
for k in $(seq 0 $((N - 1))); do PART=$k/$N WORK=$W $PY "$T/flat.py" "$REPO" "$S" "$W/pano" $SP $MB > "$W/flat-$k.log" 2>&1 & done; wait
tail -qn 1 "$W"/flat-*.log; $PY "$T/merge-meta.py" "$W/pano"; du -sh "$W/pano"
