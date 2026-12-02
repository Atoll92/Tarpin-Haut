#!/bin/sh
# rebuild the BB pack (3.3 km frame) from stage 1: pack, ground layers, photo atlas (if chunks exist), landmarks
set -e
P=/home/claude/drone/levels/global/city.pack
python3 -I /home/claude/bb5/bb2.py /home/claude/bb5/in /home/claude/bb5/out $P /home/claude/bb5/osm/osm.json | grep -v "^[a-z]* [0-9]*$" | cut -c1-200 | grep -v "^air\|^car"
(cd /home/claude/pano_tools && WSIG=4 WSMOOTH=1 GEO_CFG=/home/claude/bb5/in/meta.json python3 -I ground.py $P /home/claude/bb5/osm/osm.json /home/claude/bb5/out/stage1.npz 8192 | tail -2)
[ -f /home/claude/bb5/out/chunks.pkl ] && python3 -I /home/claude/bb5/atlas_bb.py /home/claude/bb5/out/chunks.pkl /home/claude/drone/levels/global $P | tail -1
python3 -I /home/claude/bb5/landmarks.py $P | tail -1
rm -f /home/claude/drone/levels/global/roadmask_view.jpg
python3 -I /home/claude/bb5/walls.py $P | head -1
python3 -I /home/claude/bb5/restos.py $P | tail -1
python3 -I /home/claude/bb5/lite.py $P | tail -1
