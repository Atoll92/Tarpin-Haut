#!/bin/sh
# rebuild the BB pack (3.3 km frame) from stage 1: pack, ground layers, photo atlas (if chunks exist), landmarks
set -e
P=/home/claude/drone/levels/global-c1/city.pack
python3 -I /home/claude/bb7/a/bb2.py /home/claude/bb7/a/in /home/claude/bb7/a/out $P /home/claude/bb7/a/osm/osm.json | grep -v "^[a-z]* [0-9]*$" | cut -c1-200 | grep -v "^air\|^car"
(cd /home/claude/pano_tools && WSIG=4 WSMOOTH=1 GEO_CFG=/home/claude/bb7/a/in/meta.json python3 -I ground.py $P /home/claude/bb7/a/osm/osm.json /home/claude/bb7/a/out/stage1.npz 4096 | tail -2)
[ -f /home/claude/bb7/a/out/chunks.pkl ] && python3 -I /home/claude/bb7/a/atlas_bb.py /home/claude/bb7/a/out/chunks.pkl /home/claude/drone/levels/global-c1 $P | tail -1
python3 -I /home/claude/bb7/landmarks_d.py $P /home/claude/bb7/a 265247086 | tail -2
python3 -I /home/claude/bb7/walls_d.py $P /home/claude/bb7/a | head -1
rm -f /home/claude/drone/levels/global-c1/roadmask_view.jpg
python3 -I /home/claude/bb7/a/restos.py $P | tail -1
python3 -I /home/claude/bb7/a/lite.py $P | tail -1
