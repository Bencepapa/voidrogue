"""Makes the picture sheets of the enemies out of art/gen/actors (or the folder given): <name>_move_color.png and <name>_act_color.png,
5 x 5 cells each, become public/actors/<name>1 with 10 rows. (The hero, once for each weapon, is in art/gen/hero.) Relief comes from the _depth sheets, or from the shapes while there are none.
Run in the project's folder: python3 tools/actors.py [folder]"""
import glob, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
# how much of the picture's cell one figure fills: small ones are cut out larger (move, act), and the game draws their cells smaller for it
# (the stalker is drawn a quarter smaller in its first sheet than in its second)
ZOOM = {"skitter": (1.9, 1.9), "stalker": (1.62, 1.3), "spitter": (1.25, 1.25), "queen": (1.2, 1.2), "mender": (1.5, 1.5), "cleaner": (1.5, 1.5), "crawler": (1.32, 1.32), "charge": (1.7, 1.7), "robot": (1.04, 1.04)}
# what the engine has a sheet of its own for under that name
CALLED = {"robot": "guard"}
# the dark ones are lifted: on a phone, on a dark floor, they were not to be seen
LIFT = {"skitter": .62, "stalker": .78, "trooper": .78, "overseer": .8, "overseer_husk": .8, "rewired": .9, "husk_suit": .88}
# what floats has air under it, in parts of a cell
FLOATS = {"controller": .07}
SRC, CELL = (sys.argv[1] if len(sys.argv) > 1 else "art/gen/actors"), 128
def sheet(name, part, kind):
    p = f"{SRC}/{name}_{part}_{kind}.png"; return np.asarray(Image.open(p).convert("RGB")).astype(float) if os.path.exists(p) else None
def small(a, w): return np.asarray(Image.fromarray(a.clip(0, 255).astype("uint8")).resize((w, w), Image.BOX)).astype(float)
for path in sorted(glob.glob(f"{SRC}/*_move_color.png")):
    name = os.path.basename(path)[:-15]; W, H = 5 * CELL, 10 * CELL; C, N, E = np.zeros((H, W, 4)), np.zeros((H, W, 4)), np.zeros((H, W, 3)); glow = False
    for half, part in enumerate(("move", "act")):
        im, depth, shine = [sheet(name, part, k) for k in ("color", "depth", "glow")]
        if im is None: sys.exit(f"{name}: no {part} sheet")
        # (what floats is cut out a little below its cell: room for that under the last row)
        pad = lambda q, v: None if q is None else np.vstack([q, np.tile(np.array(v, float), (64, q.shape[1], 1))])
        im, depth, shine = pad(im, [255, 0, 255]), pad(depth, [0, 0, 0]), pad(shine, [0, 0, 0]); k = im.shape[1] / 5; solid = np.abs(im - [255, 0, 255]).max(2) >= 30
        # what is left of another weapon beside him: specks that touch nothing (the drops of blood in HIT are meant)
        if name.startswith("hero_"):
            of, n = nd.label(solid, np.ones((3, 3))); size = nd.sum(solid, of, range(n + 1))
            speck = (size < 420)[of] & solid; speck[round((2 if half else 5) * k):round((3 if half else 5) * k)] &= not half; solid &= ~speck
            # (what shines: the lamp, the flash, and the small implant at his neck. Not every violet pixel of an outline or a cable)
            keep = np.zeros_like(solid)
            if shine is not None:
                of, n = nd.label(shine.max(2) > 40, np.ones((3, 3)))
                for i, s in enumerate(nd.find_objects(of), 1):
                    spot = of[s] == i; y = s[0].start % k
                    if spot.sum() >= 30 or (spot.sum() >= 8 and .16 * k < y < .34 * k and .3 * k < s[1].start % k < .7 * k): keep[s] |= spot
                shine = np.where(keep[..., None], shine, 0)
            # (a breath of the magenta round him in his outline)
            rim = solid & ~nd.binary_dilation(keep, iterations=3) & nd.binary_dilation(~solid, iterations=5); r_, g_, b_ = im[..., 0], im[..., 1], im[..., 2]; rim &= (r_ > g_ + 12) & (b_ > g_ + 12); im = im.copy(); im[rim] = (np.minimum(np.minimum(r_, g_), b_)[rim, None] + [6, 4, 4])
        m = round(k / ZOOM.get(name, (1, 1))[half])
        for r in range(5):
            y0 = round(r * k); rows = np.where(solid[y0:round((r + 1) * k)].any(1))[0]; foot = y0 + rows[-1] + 1 + round(k * FLOATS.get(name, 0) * (half * 5 + r < 9))
            for c in range(5):
                # (its feet on the lower edge of the cell: all of a row stand on one line)
                x0, top, n = round(c * k + (k - m) / 2), foot - m, m; part_, s = np.zeros((n, n, 3)), np.zeros((n, n), bool); a = max(0, top)
                part_[a - top:] = im[a:foot, x0:x0 + n]; s[a - top:] = solid[a:foot, x0:x0 + n]; s[:max(0, y0 - top)] = False; s[max(0, round(y0 + k) - top):] = False
                if not s.any(): continue
                near = nd.distance_transform_edt(~s, return_distances=False, return_indices=True); q, al = small(part_[near[0], near[1]], CELL), small(s * 255., CELL) > 120
                q = 255 * (q / 255) ** LIFT.get(name, 1); y, x = (half * 5 + r) * CELL, c * CELL; C[y:y + CELL, x:x + CELL] = np.dstack([q, al * 255.])
                round_ = np.sqrt(np.clip(nd.distance_transform_edt(np.pad(al, 1))[1:-1, 1:-1] / 9, 0, 1)); lum = nd.gaussian_filter(q.mean(2) / 255, .7)
                if depth is not None: d = np.zeros((n, n, 3)); d[a - top:] = depth[a:foot, x0:x0 + n]; z = nd.gaussian_filter(small(d, CELL)[..., 0] / 255, .6) * 1.6
                else: z = nd.gaussian_filter(round_, .8) * 1.1 + lum * .8
                z = np.where(al, z, 0); gx, gy = nd.sobel(z, 1) * .9, nd.sobel(z, 0) * .9; l = np.sqrt(gx ** 2 + gy ** 2 + 1)
                N[y:y + CELL, x:x + CELL] = np.dstack([(-gx / l + 1) * 127.5, (gy / l + 1) * 127.5, (1 / l + 1) * 127.5, al * 255.])
                if shine is not None: g = np.zeros((n, n, 3)); g[a - top:] = shine[a:foot, x0:x0 + n]; E[y:y + CELL, x:x + CELL] = small(nd.maximum_filter(g, (5, 5, 1)) if name == "trooper" or name.startswith("hero_") else g, CELL) * al[..., None]; glow = True
    out = f"public/actors/{CALLED.get(name, name)}1"; os.makedirs(out, exist_ok=True)
    Image.fromarray(C.astype("uint8"), "RGBA").quantize(256, method=Image.FASTOCTREE).save(f"{out}/diffuse.png"); Image.fromarray(N.astype("uint8"), "RGBA").save(f"{out}/normal.png")
    if glow: Image.fromarray(E.astype("uint8")).save(f"{out}/emissive.png")
    print(name, "depth" if depth is not None else "no depth yet", [os.path.getsize(f"{out}/{f}") // 1024 for f in os.listdir(out)], "KB")
