# Cuts Babo out of the full-resolution photo (assets-src/images/babo-photo.webp,
# 2000 × 1500, on a cluttered desk) into assets-src/images/babo.png, which
# scripts/cut-babo.mjs then splits into a body and wheels.
#
#   python3 scripts/cut-out-babo.py      (needs opencv-python and numpy)
#
# The guide is an earlier cutout of the same photo at 577 × 433
# (babo-cutout-small.png): it decided what counts as Babo (the cable loop in,
# the white cable and the desk out), but its edges are low resolution. Scaled
# up, it's trusted well inside and well outside; only a thin band along its
# edge is redrawn against the sharp photo with GrabCut. (Apple's built-in
# "lift subject" model was tried first: it took in the desk under the wheels
# and the cable behind the scoop.)

import cv2
import numpy as np

PHOTO = 'assets-src/images/babo-photo.webp'
GUIDE = 'assets-src/images/babo-cutout-small.png'
OUT = 'assets-src/images/babo.png'
INSIDE = 6  # px (full res) inside the guide's edge that are surely Babo
OUTSIDE = 8  # ... and outside it that are surely not
PAD = 12  # px of empty border kept round him

img = cv2.imread(PHOTO, cv2.IMREAD_COLOR)
H, W = img.shape[:2]
guide = cv2.imread(GUIDE, cv2.IMREAD_UNCHANGED)[:, :, 3]
guide = cv2.resize(guide, (W, H), interpolation=cv2.INTER_LINEAR) > 127

disc = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
sure_in = cv2.erode(guide.astype(np.uint8), disc(INSIDE)) > 0
maybe = cv2.dilate(guide.astype(np.uint8), disc(OUTSIDE)) > 0

mask = np.full((H, W), cv2.GC_BGD, np.uint8)
mask[maybe & ~guide] = cv2.GC_PR_BGD
mask[maybe & guide] = cv2.GC_PR_FGD
mask[sure_in] = cv2.GC_FGD

# Just the robot and a margin, for speed
ys, xs = np.nonzero(maybe)
x0, y0 = max(0, xs.min() - 40), max(0, ys.min() - 40)
x1, y1 = min(W, xs.max() + 41), min(H, ys.max() + 41)
crop = mask[y0:y1, x0:x1].copy()
bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
cv2.grabCut(img[y0:y1, x0:x1], crop, None, bgd, fgd, 6, cv2.GC_INIT_WITH_MASK)
cut = np.zeros((H, W), bool)
cut[y0:y1, x0:x1] = (crop == cv2.GC_FGD) | (crop == cv2.GC_PR_FGD)

# Tidy: keep the part joined to Babo (drop specks GrabCut found in the band)
n, labels, stats, _ = cv2.connectedComponentsWithStats(cut.astype(np.uint8), connectivity=8)
keep = np.zeros(n, bool)
for i in range(1, n):
    keep[i] = (labels == i)[sure_in].any() if stats[i, cv2.CC_STAT_AREA] > 50 else False
cut = keep[labels]
# ...and fill pinholes inside him
holes = ~cut
n, labels, stats, _ = cv2.connectedComponentsWithStats(holes.astype(np.uint8), connectivity=4)
for i in range(1, n):
    if stats[i, cv2.CC_STAT_AREA] < 60:
        cut[labels == i] = True

# A soft edge, about a pixel wide
alpha = cv2.GaussianBlur(cut.astype(np.float32), (0, 0), 0.7)
alpha = np.clip((alpha - 0.5) * 1.6 + 0.5, 0, 1)

guide_px, cut_px = guide.sum(), cut.sum()
print(f'guide {guide_px} px, cut {cut_px} px, IoU {(guide & cut).sum() / (guide | cut).sum():.4f}')

ys, xs = np.nonzero(alpha > 0.02)
bx0, by0 = max(0, xs.min() - PAD), max(0, ys.min() - PAD)
bx1, by1 = min(W, xs.max() + PAD + 1), min(H, ys.max() + PAD + 1)
rgba = np.dstack([img, (alpha * 255).round().astype(np.uint8)])[by0:by1, bx0:bx1]
cv2.imwrite(OUT, rgba)
print(f'{OUT}: {bx1 - bx0} x {by1 - by0} (from {bx0}, {by0})')
