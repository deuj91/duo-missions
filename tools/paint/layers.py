"""Cut a companion's painting into separate pieces (body, head, wings, tail), like the rigs of mobile games:
each piece is its own picture, and the body is repainted where the pieces covered it, so pieces can move
rigidly without ever stretching the drawing.  Usage: python3 layers.py <id>"""
import sys, os, json, numpy as np, cv2
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
P = json.load(open(os.path.join(HERE, 'parts.json')))
sid = sys.argv[1]; R = P[sid]
OUT = '/home/claude/duo-missions/client/public/pets'
cut = np.array(Image.open(f'/home/claude/paint/{sid}-cut.png').convert('RGBA'))
H, W = cut.shape[:2]
a = cut[:, :, 3]
_, m = cv2.threshold(a, 24, 255, cv2.THRESH_BINARY)
n, lab, st, _ = cv2.connectedComponentsWithStats(m)
keep = np.zeros_like(m); big = st[1:, cv2.CC_STAT_AREA].max()
for i in range(1, n):
    if st[i, cv2.CC_STAT_AREA] > big * 0.02: keep[lab == i] = 255
a = np.where(keep > 0, a, 0).astype(np.uint8); cut[:, :, 3] = a
def poly(pts, blur=1.2):
    im = Image.new('L', (W, H), 0)
    polys = pts if pts and isinstance(pts[0][0], list) else ([pts] if pts else [])
    for pl in polys: ImageDraw.Draw(im).polygon([tuple(p) for p in pl], fill=255)
    mk = np.array(im).astype(np.float32) / 255
    return cv2.GaussianBlur(mk, (0, 0), blur) if blur else mk
# every visible pixel belongs to exactly one piece: the polygons say roughly where each piece is, and the
# pixels they miss (thin edges) go to the nearest piece, so nothing is left behind on the body
seeds = np.zeros((H, W), np.int32)            # 0 = unassigned, 1 body, 2 wingL, 3 wingR, 4 tail, 5 head
names = {2: 'wingL', 3: 'wingR', 4: 'tail', 5: 'head'}
pm = {k: poly(R[k], 0) > 0.5 for k in ['wingL', 'wingR', 'tail', 'head']}
inside = a > 24
seeds[inside] = 1
seeds[inside & pm['head']] = 5
seeds[inside & pm['wingL']] = 2; seeds[inside & pm['wingR']] = 3
seeds[inside & pm['tail']] = 4
# body pixels close to a polygon edge but outside the body's own core are ambiguous: re-assign by nearest seed
anyp = np.zeros((H, W), np.uint8)
for v in pm.values(): anyp |= v.astype(np.uint8)
near = cv2.dilate(anyp, np.ones((3, 3), np.uint8), iterations=16).astype(bool) & ~anyp.astype(bool) & inside
core_body = (seeds == 1) & ~near
lab_src = np.where(core_body | (seeds > 1), 0, 255).astype(np.uint8)
_, idx = cv2.distanceTransformWithLabels(lab_src, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
zy, zx = np.where(lab_src == 0)
label_of = np.zeros(idx.max() + 1, np.int32); label_of[idx[zy, zx]] = seeds[zy, zx]
fill = label_of[idx]
seeds = np.where(near, fill, seeds)
# the body keeps small leftovers that are really body (big connected areas); tiny islands go to the nearest piece
parts = {}
for k, nm in names.items():
    parts[nm] = cv2.GaussianBlur((seeds == k).astype(np.float32), (0, 0), 0.8)
tail = parts['tail']
ys, xs = np.where(a > 24); pad = 14
X0, X1, Y0, Y1 = max(xs.min() - pad, 0), min(xs.max() + pad, W), max(ys.min() - pad, 0), min(ys.max() + 2, H)
CW, CH = X1 - X0, Y1 - Y0
rgb = cut[:, :, :3].copy()
def bleed(rgb, alpha):
    # colour under transparent pixels = nearest visible colour (no dark fringes when the texture is filtered)
    msk = (alpha > 8).astype(np.uint8)
    return cv2.inpaint(rgb, (1 - msk) * 255, 3, cv2.INPAINT_TELEA) if 0 < msk.mean() < 1 else rgb
# the body: everything, minus the pieces; under the pieces it is repainted only in a band along the joints
# (the only place a moving piece can uncover it), from the body's own colours
taken = np.clip(sum(parts.values()), 0, 1)
body_a = (a.astype(np.float32) * (taken < 0.05)).astype(np.uint8)
core = (body_a > 128).astype(np.uint8)
body_rgb = cv2.inpaint(rgb, (1 - core) * 255, 7, cv2.INPAINT_TELEA)   # body colours carried outwards
band = cv2.dilate(core, np.ones((5, 5), np.uint8), iterations=6) & ((taken > 0.3) & (a > 24)).astype(np.uint8)
band_a = cv2.GaussianBlur((band * 255).astype(np.float32), (0, 0), 3)
body_a = np.maximum(body_a, (band_a * (a > 24)).astype(np.uint8))
def save(name, rgb_, alpha):
    ys2, xs2 = np.where(alpha > 6)
    if len(xs2) == 0: return None
    x0, x1, y0, y1 = max(xs2.min() - 4, X0), min(xs2.max() + 5, X1), max(ys2.min() - 4, Y0), min(ys2.max() + 5, Y1)
    img = np.dstack([bleed(rgb_, alpha), alpha])[y0:y1, x0:x1]
    s = min(1, 1024 / max(CW, CH))
    Image.fromarray(img).resize((max(2, round((x1 - x0) * s)), max(2, round((y1 - y0) * s))), Image.LANCZOS).save(f'{OUT}/{sid}-{name}.webp', quality=92, method=6)
    return [round((x0 - X0) / CW, 4), round((y0 - Y0) / CH, 4), round((x1 - X0) / CW, 4), round((y1 - Y0) / CH, 4)]
rects = {'body': save('body', body_rgb, body_a)}
for k, mk in parts.items():
    r = save(k, rgb, (a.astype(np.float32) * mk).astype(np.uint8))
    if r: rects[k] = r
print(json.dumps(rects))
# preview: pieces pulled apart a little
