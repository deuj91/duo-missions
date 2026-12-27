#!/bin/bash
# one companion per run (the script frees its big parts after each image)
cd /home/claude/sf3d
for id in braise givre phenix kitsune axolotl meca licorne hibou golem chatneon; do
  [ -f out/$id.glb ] && [ out/$id.glb -nt /home/claude/paint/$id-cut.png ] || timeout 900 python3 gen.py /home/claude/paint/$id-cut.png:/home/claude/sf3d/out/$id.glb > log-$id.txt 2>&1
  echo "$id $(ls -la out/$id.glb 2>/dev/null | awk '{print $5}')"
done
echo ALL_DONE
