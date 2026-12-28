"""Before and after the engine's converter (see walls.sh): puts right what does not join."""
import os, sys
import numpy as np
from PIL import Image
MAPS = ("color", "depth", "gloss", "metal", "glow")
if sys.argv[1] != "--join":
    src, out = sys.argv[1:3]
    for n in ("hydrowall1", "hydrofloor1", "labwall1", "labfloor1"):
        m = {k: np.asarray(Image.open(f"{src}/{n}_{k}.png").convert("RGB")).copy() for k in MAPS if os.path.exists(f"{src}/{n}_{k}.png")}
        if n == "labfloor1":
            # the upright joints on the tile's own edge are pale in the picture and missing in the relief: they are taken from the next ones in the row
            c = m["color"].mean(2); near, edge, W = np.arange(205 - 12, 205 + 12), np.arange(-12, 12) % 1024, 5
            rows = [y for y in range(1024) if c[y, near[W:-W]].min() < 105 and c[y, near[:3]].min() > 115 and c[y, near[-3:]].min() > 115]
            # (only where the joint runs straight up, not where it forks; a run of them)
            runs = np.split(np.array(rows), np.where(np.diff(rows) > 1)[0] + 1)
            for r in runs:
                if len(r) > 60:
                    for k in m: m[k][np.ix_(r, edge)] = m[k][np.ix_(r, near)]
                    print(n, "joint on the edge, rows", r[0], "to", r[-1])
        if n == "hydrofloor1":
            # hundreds of small holes: as deep as drawn they make the floor restless and black, and as bare metal it is too dark
            d = m["depth"].astype(float); mid = np.median(d); near = np.minimum(np.arange(1024) % 512, 512 - np.arange(1024) % 512); joint = np.minimum.outer(near, near) < 14
            m["depth"] = np.where((d < mid) & ~joint[..., None], mid - (mid - d) * .06, d).astype("uint8"); m["metal"] = (m["metal"] * .45).astype("uint8"); m["color"] = (255 * (m["color"] / 255.) ** .86).astype("uint8")
        for k, a in m.items(): Image.fromarray(a).save(f"{out}/{n}_{k}.png")
else:
    for n in ("hydrowall1", "hydrofloor1", "labwall1", "labfloor1"):
        for f in sorted(os.listdir(f"{sys.argv[2]}/{n}")):
            a = np.asarray(Image.open(f"{sys.argv[2]}/{n}/{f}").convert("RGB")).astype(float)
            inside = np.abs(np.diff(a, axis=1)).mean((0, 2)); print(n, f, a.shape[1], "seam", round(np.abs(a[:, 0] - a[:, -1]).mean(), 1), round(np.abs(a[0] - a[-1]).mean(), 1), "inside", round(inside.mean(), 1), round(inside.max(), 1))
