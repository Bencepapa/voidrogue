"""Makes the picture sheets of the enemies out of art/gen/actors (or the folder given): <name>_move_color.png and <name>_act_color.png,
5 x 5 cells each, become public/actors/<name>1 with 10 rows. Relief comes from the _depth sheets, or from the shapes while there are none.
Run in the project's folder: python3 tools/actors.py [folder]"""
import glob, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC, CELL = (sys.argv[1] if len(sys.argv) > 1 else "art/gen/actors"), 128
def sheet(name, part, kind):
    p = f"{SRC}/{name}_{part}_{kind}.png"; return np.asarray(Image.open(p).convert("RGB")).astype(float) if os.path.exists(p) else None
def small(a, w): return np.asarray(Image.fromarray(a.clip(0, 255).astype("uint8")).resize((w, w), Image.BOX)).astype(float)
for path in sorted(glob.glob(f"{SRC}/*_move_color.png")):
    name = os.path.basename(path)[:-15]; W, H = 5 * CELL, 10 * CELL; C, N, E = np.zeros((H, W, 4)), np.zeros((H, W, 4)), np.zeros((H, W, 3)); glow = False
    for half, part in enumerate(("move", "act")):
        im, depth, shine = [sheet(name, part, k) for k in ("color", "depth", "glow")]
        if im is None: sys.exit(f"{name}: no {part} sheet")
        k = im.shape[0] / 5; solid = np.abs(im - [255, 0, 255]).max(2) >= 60
        solid &= ~((im[..., 0] - im[..., 1] > 35) & (im[..., 2] - im[..., 1] > 35) & (nd.distance_transform_edt(solid) <= 4))
        for r in range(5):
            y0 = round(r * k); rows = np.where(solid[y0:round((r + 1) * k)].any(1))[0]; foot = y0 + rows[-1] + 1
            for c in range(5):
                # (its feet on the lower edge of the cell: all of a row stand on one line)
                x0, top, n = round(c * k), foot - round(k), round(k); part_, s = np.zeros((n, n, 3)), np.zeros((n, n), bool); a = max(0, top)
                part_[a - top:] = im[a:foot, x0:x0 + n]; s[a - top:] = solid[a:foot, x0:x0 + n]; s[:max(0, y0 - top)] = False
                if not s.any(): continue
                near = nd.distance_transform_edt(~s, return_distances=False, return_indices=True); q, al = small(part_[near[0], near[1]], CELL), small(s * 255., CELL) > 120
                y, x = (half * 5 + r) * CELL, c * CELL; C[y:y + CELL, x:x + CELL] = np.dstack([q, al * 255.])
                round_ = np.sqrt(np.clip(nd.distance_transform_edt(np.pad(al, 1))[1:-1, 1:-1] / 9, 0, 1)); lum = nd.gaussian_filter(q.mean(2) / 255, .7)
                if depth is not None: d = np.zeros((n, n, 3)); d[a - top:] = depth[a:foot, x0:x0 + n]; z = nd.gaussian_filter(small(d, CELL)[..., 0] / 255, .6) * 1.6
                else: z = nd.gaussian_filter(round_, .8) * 1.1 + lum * .8
                z = np.where(al, z, 0); gx, gy = nd.sobel(z, 1) * .9, nd.sobel(z, 0) * .9; l = np.sqrt(gx ** 2 + gy ** 2 + 1)
                N[y:y + CELL, x:x + CELL] = np.dstack([(-gx / l + 1) * 127.5, (gy / l + 1) * 127.5, (1 / l + 1) * 127.5, al * 255.])
                if shine is not None: g = np.zeros((n, n, 3)); g[a - top:] = shine[a:foot, x0:x0 + n]; E[y:y + CELL, x:x + CELL] = small(g, CELL) * al[..., None]; glow = True
    out = f"public/actors/{name}1"; os.makedirs(out, exist_ok=True)
    Image.fromarray(C.astype("uint8"), "RGBA").quantize(256, method=Image.FASTOCTREE).save(f"{out}/diffuse.png"); Image.fromarray(N.astype("uint8"), "RGBA").save(f"{out}/normal.png")
    if glow: Image.fromarray(E.astype("uint8")).save(f"{out}/glow.png")
    print(name, "depth" if depth is not None else "no depth yet", [os.path.getsize(f"{out}/{f}") // 1024 for f in os.listdir(out)], "KB")
