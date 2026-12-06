"""Fits the opening's background (src/intro/intro.css, #boot) to the crash's
last frame: the plane's nose filling the screen, lit, with two glints.

    python3 scripts/intro/fit-background.py frame.png

frame.png is a capture of the 3D canvas once the crash has stopped
(?scene=crash, then let it play: src/ui/CloseUp.jsx copies the same frame),
cropped to 2:1. Prints the background-image to paste into intro.css.

The model, bottom to top, all things CSS can draw:
  - the nose's shading: a vertical gradient multiplied by a horizontal one
    (background-blend-mode: multiply), one fit per colour channel
  - the glint in the corner, then the one in the middle: radial gradients,
    each stop its own colour and alpha
The shading and the glints are fitted in turns, each with the other taken
out, until they settle. Needs numpy and Pillow.
"""

import sys

import numpy as np
from PIL import Image

ROUNDS = 6
im = np.asarray(Image.open(sys.argv[1]).convert('RGB').resize((720, 360), Image.LANCZOS)).astype(float)
H, W, _ = im.shape
ys = (np.arange(H) + 0.5) / H  # 0–1 down the picture
xs = (np.arange(W) + 0.5) / W  # 0–1 across
X, Y = np.meshgrid(xs, ys)

# The glints: the brightest pixel, and the brightest in the left 15%
lum = im.mean(2)
hy, hx = np.unravel_index(lum.argmax(), lum.shape)
HOT = (xs[hx], ys[hy])
cy, cx = np.unravel_index(lum[:, : W * 15 // 100].argmax(), (H, W * 15 // 100))
CORNER = (xs[cx], ys[cy])


def dist(c):
    """Distance from c in picture widths (the picture is 2:1)."""
    return np.hypot(X - c[0], (Y - c[1]) * 0.5)


def fit_shading(target, weight):
    """V(y) × H(x) / 255 per channel, weighted alternating least squares."""
    V = np.zeros((H, 3))
    Hx = np.zeros((W, 3))
    for c in range(3):
        A = target[:, :, c]
        v = np.full(H, (A * weight).sum() / weight.sum())
        for _ in range(40):
            h = (weight * A * v[:, None]).sum(0) / np.maximum((weight * v[:, None] ** 2).sum(0), 1e-9)
            v = (weight * A * h[None, :]).sum(1) / np.maximum((weight * h[None, :] ** 2).sum(1), 1e-9)
        # The horizontal one peaks at white, so the vertical one carries the colour
        Hx[:, c] = h / h.max() * 255
        V[:, c] = v * h.max()
    return V, Hx, V[:, None, :] * Hx[None, :, :] / 255


def fit_glint(c, reach, base, target, bins=40):
    """Per ring around c: alpha a and premultiplied colour P, from
    target = base (1 - a) + P, solved by least squares over the ring's pixels
    (lightly held toward white where the ring tells little)."""
    r = dist(c)
    edges = np.linspace(0, reach, bins + 1)
    rings = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        sel = (r >= lo) & (r < hi)
        if sel.sum() < 4:
            continue
        B, C = base[sel], target[sel]
        n = len(B)
        A = np.zeros((3 * n + 3, 4))
        b = np.zeros(3 * n + 3)
        for ch in range(3):
            A[ch * n : (ch + 1) * n, 0] = -B[:, ch]
            A[ch * n : (ch + 1) * n, 1 + ch] = 1
            b[ch * n : (ch + 1) * n] = C[:, ch] - B[:, ch]
            hold = np.sqrt(0.02 * n)
            A[3 * n + ch, 0] = -255 * hold
            A[3 * n + ch, 1 + ch] = hold
        sol = np.linalg.lstsq(A, b, rcond=None)[0]
        a = float(np.clip(sol[0], 0, 1))
        P = np.clip(sol[1:], 0, 255 * a)
        rings.append(((lo + hi) / 2, a, P))
    return rings


def coverage(c, rings):
    r = dist(c)
    at = np.array([g[0] for g in rings])
    a = np.interp(r, at, [g[1] for g in rings], right=0)
    P = np.stack([np.interp(r, at, [g[2][ch] for g in rings], right=0) for ch in range(3)], -1)
    return a, P


def over(base, c, rings):
    a, P = coverage(c, rings)
    return base * (1 - a[..., None]) + P


def glints(base):
    corner = fit_glint(CORNER, 0.5, base, np.where((dist(HOT) > 0.22)[..., None], im, base))
    hot = fit_glint(HOT, 0.32, over(base, CORNER, corner), im)
    return corner, hot


# First guess at the shading, away from the glints; then in turns
V, Hx, B = fit_shading(im, ((dist(HOT) > 0.2) & (dist(CORNER) > 0.26)).astype(float))
for _ in range(ROUNDS):
    corner, hot = glints(B)
    a2, P2 = coverage(HOT, hot)
    a1, P1 = coverage(CORNER, corner)
    under = ((im - P2) / np.maximum(1 - a2[..., None], 0.05) - P1) / np.maximum(1 - a1[..., None], 0.05)
    V, Hx, B = fit_shading(np.clip(under, 0, 255), ((1 - a1) * (1 - a2)) ** 2)
corner, hot = glints(B)
F = over(over(B, CORNER, corner), HOT, hot)
print(f'/* off by {np.abs(F - im).max(2).mean():.2f}/255 on average */', file=sys.stderr)


# ---------- To CSS ----------


def thin(rows, tol):
    """Ramer–Douglas–Peucker: drops stops that straight-line interpolation puts back within tol."""
    rows = np.asarray(rows, float)
    keep = np.zeros(len(rows), bool)
    keep[[0, -1]] = True
    stack = [(0, len(rows) - 1)]
    while stack:
        i, j = stack.pop()
        if j - i < 2:
            continue
        t = (rows[i + 1 : j, 0] - rows[i, 0]) / (rows[j, 0] - rows[i, 0])
        err = (np.abs(rows[i + 1 : j, 1:] - (rows[i, 1:] + (rows[j, 1:] - rows[i, 1:]) * t[:, None])) / tol).max(1)
        k = err.argmax()
        if err[k] > 1:
            keep[i + 1 + k] = True
            stack += [(i, i + 1 + k), (i + 1 + k, j)]
    return rows[keep]


def hexc(c):
    return '#%02x%02x%02x' % tuple(int(round(v)) for v in np.clip(c, 0, 255))


def linear(direction, at, colours):
    rows = thin(np.column_stack([at, colours]), np.array([1.2] * 3))
    return f'linear-gradient({direction}, ' + ', '.join(f'{hexc(r[1:])} {r[0] * 100:.1f}%' for r in rows) + ')'


def radial(c, rings):
    step = rings[-1][0] - rings[-2][0]
    reach = rings[-1][0] + step
    rows = [(0, rings[0][1], *rings[0][2] / 255)] + [(g[0], g[1], *g[2] / 255) for g in rings] + [(reach, 0, 0, 0, 0)]
    stops = []
    for r in thin(rows, np.array([0.005] * 4)):
        a = r[1]
        # Colour means nothing where it's all but clear
        K = np.clip(r[2:] / a * 255, 0, 255) if a >= 0.01 else np.array([255.0] * 3)
        stops.append(f'rgba({",".join(str(int(round(v))) for v in K)},{a:.3g}) {r[0] / reach * 100:.1f}%')
    # Circles in a 2:1 picture: as wide a share of its width as twice that of its height
    return f'radial-gradient(ellipse {reach * 100:.2f}% {reach * 200:.2f}% at {c[0] * 100:.2f}% {c[1] * 100:.2f}%, ' + ', '.join(stops) + ')'


layers = [radial(HOT, hot), radial(CORNER, corner), linear('to right', xs, Hx), linear('to bottom', ys, V)]
print('background-image:\n    ' + ',\n    '.join(layers) + ';')
