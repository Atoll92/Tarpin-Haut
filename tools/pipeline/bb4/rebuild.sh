#!/bin/sh
# rebuild the BB pack (3.3 km frame) from stage 1: pack, ground layers, photo atlas (if chunks exist), landmarks
set -e
P=/home/claude/drone/levels/bb/city.pack
python3 -I /home/claude/bb4/bb2.py /home/claude/bb4/in /home/claude/bb4/out $P /home/claude/bb4/osm/osm.json | grep -v "^[a-z]* [0-9]*$" | cut -c1-200 | grep -v "^air\|^car"
(cd /home/claude/pano_tools && GEO_CFG=/home/claude/bb4/in/meta.json python3 -I ground.py $P /home/claude/bb4/osm/osm.json /home/claude/bb4/out/stage1.npz 8192 | tail -2)
[ -f /home/claude/bb4/out/chunks.pkl ] && python3 -I /home/claude/bb4/atlas_bb.py /home/claude/bb4/out/chunks.pkl /home/claude/drone/levels/bb $P | tail -1
python3 -I /home/claude/bb4/landmarks.py $P | tail -1
rm -f /home/claude/drone/levels/bb/roadmask_view.jpg
python3 -I /home/claude/bb4/restos.py $P | tail -1
python3 -I /home/claude/bb4/lite.py $P | tail -1
