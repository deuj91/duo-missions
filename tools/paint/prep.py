"""Painted companion: cut-out painting + a small 'rig' texture (R wing, G tail, B head, A depth) + rig numbers.
Usage: python3 prep.py <id>   (needs <id>-cut.png, 768x768 RGBA, and the parts below)"""
import sys, json, numpy as np, cv2
from PIL import Image, ImageDraw
P = json.load(open('' + __import__('os').path.join(__import__('os').path.dirname(__file__), 'parts.json') + ''))
sid = sys.argv[1]; R = P[sid]
cut = np.array(Image.open(f'/home/claude/paint/{sid}-cut.png').convert('RGBA'))
H, W = cut.shape[:2]
a = cut[:, :, 3]
# clean the matte: drop faint specks, keep the main creature
_, m = cv2.threshold(a, 24, 255, cv2.THRESH_BINARY)
n, lab, st, _ = cv2.connectedComponentsWithStats(m)
keep = np.zeros_like(m)
big = st[1:, cv2.CC_STAT_AREA].max()
for i in range(1, n):
    if st[i, cv2.CC_STAT_AREA] > big * 0.02: keep[lab == i] = 255
a = np.where(keep > 0, a, 0).astype(np.uint8); cut[:, :, 3] = a
ys, xs = np.where(a > 24)
pad = 14
x0, x1, y0, y1 = max(xs.min() - pad, 0), min(xs.max() + pad, W), max(ys.min() - pad, 0), min(ys.max() + 2, H)
def poly_mask(pts, blur):
    im = Image.new('L', (W, H), 0)
    polys = pts if pts and isinstance(pts[0][0], list) else ([pts] if pts else [])  # one polygon, several, or none
    for pl in polys: ImageDraw.Draw(im).polygon([tuple(p) for p in pl], fill=255)
    mk = np.array(im).astype(np.float32) / 255
    if blur: mk = cv2.GaussianBlur(mk, (0, 0), blur)
    return mk
inside = (a > 8).astype(np.float32)
# part weights also cover the transparent margin around each part, so edge pixels move with their part (no tearing)
tail = poly_mask(R['tail'], 4)
wing = np.maximum(poly_mask(R['wingL'], 5), poly_mask(R['wingR'], 5)) * (1 - tail)  # where they touch, the tail wins
# the tail bends more towards its tip
th = np.array(R['tailHinge'], np.float32)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
dist = np.hypot(xx - th[0], yy - th[1]); tail *= np.clip(dist / R.get('tailLen', 90), 0, 1)
head = poly_mask(R['head'], 10) * (1 - wing)
# depth: an inflated body (distance to the edge), wings and tail pushed back
body = (inside * (1 - wing) * (1 - tail) > 0.5).astype(np.uint8)
dt = cv2.distanceTransform(body, cv2.DIST_L2, 5); dt = np.sqrt(dt / max(dt.max(), 1))
dt = cv2.GaussianBlur(dt, (0, 0), 14)
# the head is a smooth rounded dome (like a ball), so the face keeps its shape when it turns
hp = np.array(R['head'], np.float32); hx0, hy0 = hp.min(0); hx1, hy1 = hp.max(0)
hcx, hcy, hrx, hry = (hx0 + hx1) / 2, (hy0 + hy1) / 2 + (hy1 - hy0) * 0.08, (hx1 - hx0) / 2 * 1.05, (hy1 - hy0) / 2 * 1.1
dome = np.sqrt(np.clip(1 - ((xx - hcx) / hrx) ** 2 - ((yy - hcy) / hry) ** 2, 0, 1))
headDepth = 0.55 + 0.45 * dome
bodyDepth = 0.45 + 0.45 * dt
depth = np.clip(bodyDepth * (1 - head) + headDepth * head - 0.3 * wing - 0.15 * tail, 0, 1)
# outside the creature, carry the edge depth outwards: no cliff at the silhouette (it made saw-tooth edges when turning)
filled = np.where(inside > 0, depth, 0).astype(np.float32); have = (inside > 0).astype(np.float32)
for _ in range(40):
    grown = cv2.dilate(filled, np.ones((5, 5), np.uint8)); grown_have = cv2.dilate(have, np.ones((5, 5), np.uint8))
    filled = np.where(have > 0, filled, grown); have = grown_have
depth = cv2.GaussianBlur(filled, (0, 0), 3)
rig = np.stack([wing, tail, head, depth], -1)[y0:y1, x0:x1]
rig = (np.clip(rig, 0, 1) * 255).astype(np.uint8)
cw, ch = x1 - x0, y1 - y0
img = Image.fromarray(cut[y0:y1, x0:x1])
# premultiplied-friendly: bleed colour under transparent pixels so edges don't go white when filtered
rgb = np.array(img)[:, :, :3].astype(np.float32); al = np.array(img)[:, :, 3]
msk = (al > 8).astype(np.uint8)
bled = cv2.inpaint(rgb.astype(np.uint8), (1 - msk) * 255, 3, cv2.INPAINT_TELEA) if msk.mean() < 1 else rgb.astype(np.uint8)
out = np.dstack([bled, al])
scale = min(1, 1024 / max(cw, ch))
Image.fromarray(out).resize((round(cw * scale), round(ch * scale)), Image.LANCZOS).save(f'/home/claude/duo-missions/client/public/pets/{sid}-paint.webp', quality=92, method=6)
Image.fromarray(rig).resize((256, round(256 * ch / cw)), Image.LANCZOS).save(f'/home/claude/duo-missions/client/public/pets/{sid}-rig.webp', lossless=True)
def nu(p): return [round((p[0] - x0) / cw, 4), round((p[1] - y0) / ch, 4)]
# eyelid colour: the skin just around the eyes (median of a ring, ignoring dark lashes and bright highlights)
ring = []
for e in R['eyes']:
    cx, cy, rx, ry = e
    d = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2
    sel = (d > 1.25 ** 2) & (d < 1.6 ** 2) & (a > 200)
    px = cut[:, :, :3][sel].astype(np.float32); lum = px.mean(1)
    ring.append(px[(lum > np.percentile(lum, 35)) & (lum < np.percentile(lum, 90))])
lid = np.median(np.concatenate(ring), 0).astype(int).tolist()
out = {
    'aspect': round(cw / ch, 4),
    'hingeL': nu(R['hingeL']), 'hingeR': nu(R['hingeR']), 'tail': nu(R['tailHinge']), 'neck': nu(R['neck']), 'mouth': nu(R['mouth']),
    'eyes': [[*nu(e[:2]), round(e[2] / cw, 4), round(e[3] / ch, 4)] for e in R['eyes']],
    'lid': '#%02x%02x%02x' % tuple(lid), 'lash': R.get('lash', '#2a1a2a'),
}
print(json.dumps(out))
# overlay to check the parts
ov = cut[:, :, :3].astype(np.float32).copy()
ov = ov * 0.55 + np.stack([wing, tail, head], -1) * 255 * 0.45
Image.fromarray(ov[y0:y1, x0:x1].astype(np.uint8)).save(f'/home/claude/paint/{sid}-parts.jpg', quality=85)
