"""The name of the game, from a picture on magenta: `python3 tools/title.py in.png` writes public/space/name.png at the size of its own pixels, and prints where the letters are."""
import sys
import numpy as np
from PIL import Image

STEP = float(sys.argv[2]) if len(sys.argv) > 2 else 0
a = np.asarray(Image.open(sys.argv[1]).convert("RGB")).astype(int)
magenta = (a[..., 0] > 200) & (a[..., 1] < 90) & (a[..., 2] > 200)
rows = np.where(magenta.mean(1) > 0.2)[0]; a, magenta = a[rows[0] + 3:rows[-1] - 2], magenta[rows[0] + 3:rows[-1] - 2]
solid = ~magenta; ys, xs = np.where(solid.any(1))[0], np.where(solid.any(0))[0]
a, solid = a[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1], solid[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]
if not STEP:  # the distance at which the edges fall on one grid
    edge = np.abs(np.diff(a.sum(2), axis=1)).sum(0).astype(float); n = np.arange(len(edge))
    STEP = max(np.arange(6, 16, 0.02), key=lambda s: abs((edge * np.exp(2j * np.pi * n / s)).sum()))
h, w = round(a.shape[0] / STEP), round(a.shape[1] / STEP)
out = np.zeros((h, w, 4), np.uint8); PAL = np.array([[163, 178, 208], [0, 24, 66], [36, 240, 255], [24, 62, 112]])
for y in range(h):
    for x in range(w):
        box = (slice(int(y * a.shape[0] / h + STEP * .25), int((y + 1) * a.shape[0] / h - STEP * .25) + 1), slice(int(x * a.shape[1] / w + STEP * .25), int((x + 1) * a.shape[1] / w - STEP * .25) + 1))
        if solid[box].mean() < 0.5: continue
        c = np.median(a[box][solid[box]], axis=0); out[y, x] = (*PAL[np.abs(PAL - c).sum(1).argmin()], 255)
Image.fromarray(out).save("public/space/name.png")
full = out[..., 3].any(0); starts = [x for x in range(w) if full[x] and (x == 0 or not full[x - 1])]; ends = [x + 1 for x in range(w) if full[x] and (x == w - 1 or not full[x + 1])]
print("step", STEP, "size", w, h, list(zip(starts, ends)))
