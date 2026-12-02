#!/bin/sh
# rebuild the BB pack (3.3 km frame) from stage 1: pack, ground layers, photo atlas (if chunks exist), landmarks
set -e
P=/home/claude/drone/levels/global-sud/city.pack
python3 -I /home/claude/bb6/bb2.py /home/claude/bb6/in /home/claude/bb6/out $P /home/claude/bb6/osm/osm.json | grep -v "^[a-z]* [0-9]*$" | cut -c1-200 | grep -v "^air\|^car"
(cd /home/claude/pano_tools && GEO_CFG=/home/claude/bb6/in/meta.json python3 -I ground.py $P /home/claude/bb6/osm/osm.json /home/claude/bb6/out/stage1.npz 4096 | tail -2)
[ -f /home/claude/bb6/out/chunks.pkl ] && python3 -I /home/claude/bb6/atlas_bb.py /home/claude/bb6/out/chunks.pkl /home/claude/drone/levels/global-sud $P | tail -1
python3 -I /home/claude/bb6/landmarks6.py $P | tail -2
rm -f /home/claude/drone/levels/global-sud/roadmask_view.jpg
python3 -I /home/claude/bb6/restos.py $P | tail -1
python3 -I /home/claude/bb6/lite.py $P | tail -1
