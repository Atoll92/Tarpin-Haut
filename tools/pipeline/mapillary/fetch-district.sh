#!/bin/sh
# Fetch a district's Mapillary 360° panoramas (inside its own box, one per 10 m) as N containers side by side (fetch.py PART=k/N).
# usage: fetch-district.sh <repo> <survey.json> <out dir> [N = 6] [max MB a container = 120]   env SKIP=<file of ids already fetched>
# Then: tools/pipeline/bb9/district9.sh <repo> <work> <level id> new|add <out dir>/mly-*.bin   (PY=<repo>/.venv/bin/python on the Mac)
REPO=$1; S=$2; O=$3; N=${4:-6}; MB=${5:-120}; PY=${PY:-python3}; T=$(dirname "$0")
mkdir -p "$O"
for k in $(seq 0 $((N - 1))); do PART=$k/$N REPO=$REPO $PY "$T/fetch.py" "$S" "$O/mly-$k.bin" 10 $MB $SKIP > "$O/fetch-$k.log" 2>&1 & done; wait
tail -n 2 "$O"/fetch-*.log; du -sh "$O"
