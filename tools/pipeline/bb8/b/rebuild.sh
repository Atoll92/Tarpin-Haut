#!/bin/sh
# rebuild the BB pack (3.3 km frame) from stage 1: pack, ground layers, photo atlas (if chunks exist), landmarks
set -e
P=/home/claude/drone/levels/global-s2/city.pack
python3 -I /home/claude/bb8/b/bb2.py /home/claude/bb8/b/in /home/claude/bb8/b/out $P /home/claude/bb8/b/osm/osm.json | grep -v "^[a-z]* [0-9]*$" | cut -c1-200 | grep -v "^air\|^car"
(cd /home/claude/pano_tools && WSIG=4 WSMOOTH=1 GEO_CFG=/home/claude/bb8/b/in/meta.json python3 -I ground.py $P /home/claude/bb8/b/osm/osm.json /home/claude/bb8/b/out/stage1.npz 4096 | tail -2)
[ -f /home/claude/bb8/b/out/chunks.pkl ] && python3 -I /home/claude/bb8/b/atlas_bb.py /home/claude/bb8/b/out/chunks.pkl /home/claude/drone/levels/global-s2 $P | tail -1
python3 -I /home/claude/bb8/landmarks_d.py $P /home/claude/bb8/b | tail -2
python3 -I /home/claude/bb8/walls_d.py $P /home/claude/bb8/b | head -1
rm -f /home/claude/drone/levels/global-s2/roadmask_view.jpg
python3 -I /home/claude/bb8/b/restos.py $P | tail -1
python3 -I /home/claude/bb8/b/lite.py $P | tail -1
