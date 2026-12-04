#!/bin/sh
# One batch of a district's Mapillary panoramas (≤ 200 MB on disk at a time): district9.sh up to the culled wall textures (NOATLAS=1),
# each container deleted once unpacked, then the panoramas and the big intermediate rasters deleted. What stays in <batch>/run:
# reg/ (registration), out/chunks_c.pkl (the textures, for merge-chunks.py), out/cull.jpg, out/project.log, pano/meta.json.
# usage: PY=… batch.sh <repo> <level id> <batch dir holding bins/mly-*.bin>
set -e
REPO=$1; ID=$2; B=$3; T=$(cd "$(dirname "$0")" && pwd); export PY=${PY:-python3}
df -h / | tail -1
NOATLAS=1 DELBIN=1 sh "$T/../bb9/district9.sh" "$REPO" "$B/run" "$ID" add "$B"/bins/mly-*.bin
find "$B/run/pano" -name "*.jpg" -delete; rm -f "$B"/run/in15/*.f32 "$B"/run/in15v/*.f32 "$B/run/out/stage1.npz" "$B/run/out/chunks.pkl" "$B/run/in/cls.png"
$PY "$T/sheet.py" "$B/run/out/chunks_c.pkl" "$B/run/out/kept.jpg" 60 || true
du -sh "$B"; df -h / | tail -1; echo BATCH-DONE
