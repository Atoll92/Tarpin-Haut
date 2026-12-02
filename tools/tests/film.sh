#!/bin/bash
# render every scene to the end, one browser run after another, each run going on from the frames already there
cd /home/claude/test
for spec in "j4 210" "port 210" "garde 150"; do set -- $spec; name=$1; n=$2
  for try in 1 2 3 4 5 6; do
    have=$(ls /tmp/vid/$name 2>/dev/null | wc -l); [ "$have" -ge "$n" ] && break
    echo "== $name from $have ($(date +%H:%M:%S))"; SCENE=$name N=$n FROM=$have TO=$n timeout 588 python3 run.py k19.py 2>&1 | grep -v "GL Driver\|^---\|^\[" | tail -3 | cut -c1-200
    pkill -f chrome 2>/dev/null; sleep 2
  done
done
echo ALL DONE $(date +%H:%M:%S)
