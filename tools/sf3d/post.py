"""Clean a generated model for the app: fill the black holes of its texture, keep only the colour texture, then compress."""
import sys, subprocess, numpy as np, cv2, trimesh
from PIL import Image
sid = sys.argv[1]
src = f'/home/claude/sf3d/out/{sid}.glb'; tmp = f'/home/claude/sf3d/out/{sid}-clean.glb'
dst = f'/home/claude/duo-missions/client/public/pets/{sid}-3d.glb'
scene = trimesh.load(src)
mesh = list(scene.geometry.values())[0] if isinstance(scene, trimesh.Scene) else scene
mat = mesh.visual.material
tex = np.array(mat.baseColorTexture.convert('RGB'))
# holes: pure-black texels left between the baked islands (they showed as black specks)
g = cv2.cvtColor(tex, cv2.COLOR_RGB2GRAY).astype(np.float32)
med = cv2.medianBlur(tex, 9); gm = cv2.cvtColor(med, cv2.COLOR_RGB2GRAY).astype(np.float32)
# holes: black texels between islands, and dark specks much darker than their surroundings
hole = ((tex.max(-1) < 6) | (g < gm * 0.55)).astype(np.uint8)
hole = cv2.dilate(hole, np.ones((3, 3), np.uint8)) * 255
fixed = cv2.inpaint(tex, hole, 3, cv2.INPAINT_TELEA)
mesh.visual.material = trimesh.visual.material.PBRMaterial(baseColorTexture=Image.fromarray(fixed), metallicFactor=0.0, roughnessFactor=0.65)
mesh.export(tmp)
G = ['npx', '-y', '@gltf-transform/cli@4']
subprocess.run(G + ['weld', tmp, tmp + '.w.glb'], check=True, capture_output=True)
subprocess.run(G + ['webp', tmp + '.w.glb', tmp + '.p.glb', '--quality', '90'], check=True, capture_output=True)
subprocess.run(G + ['meshopt', tmp + '.p.glb', dst], check=True, capture_output=True)
import os; print(sid, os.path.getsize(dst) // 1024, 'KB', 'holes', int((hole > 0).mean() * 1000) / 10, '%')
