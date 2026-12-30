"""The hangar's panels and the ships' sides: art/gen/bay/<name>.png becomes public/props/<name>.png and <name>_normal.png; magenta becomes see-through.
As in utility.py the relief is worked out from the colours. python3 tools/bay.py [folder]"""
import glob, os, sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
src = sys.argv[1] if len(sys.argv) > 1 else "art/gen/bay"
for path in sorted(glob.glob(f"{src}/*.png")):
    name = os.path.basename(path)[:-4]; c = np.array(Image.open(path).convert("RGB")).astype(float); h, w = c.shape[:2]
    out = (np.minimum(c[..., 0], c[..., 2]) - c[..., 1] > 110) & (np.abs(c[..., 0] - c[..., 2]) < 60) & (c[..., 0] > 150); cut = out.mean() > .02
    if cut:
        # (thin lines the generator left in the ground, and a breath of magenta at the edge)
        of, n = nd.label(~out); size = nd.sum(~out, of, range(n + 1)); keep = nd.binary_opening(~out, iterations=2); big = np.isin(of, [i for i in range(1, n + 1) if size[i] > h * w * .02]); solid = big & nd.binary_dilation(keep, iterations=3); solid = nd.binary_erosion(solid, iterations=1)
        near = nd.distance_transform_edt(~nd.binary_erosion(solid, iterations=1), return_distances=False, return_indices=True); c = c[near[0], near[1]]
    z = nd.gaussian_filter(np.clip(c.max(2) / 140, 0, 1), .9, mode="wrap" if name in ("bay_shutter", "bay_frame") else "nearest") * 2.6
    dx, dy = nd.sobel(z, 1) / 8, nd.sobel(z, 0) / 8; n_ = np.dstack([-dx, dy, np.ones_like(z)]); n_ /= np.linalg.norm(n_, axis=2, keepdims=True)
    im = Image.fromarray(c.astype("uint8"))
    if cut: im = Image.fromarray(np.dstack([c, solid * 255.]).astype("uint8"), "RGBA").quantize(200, method=Image.FASTOCTREE)
    else: im = im.quantize(160)
    im.save(f"public/props/{name}.png", optimize=True); Image.fromarray(((n_ + 1) * 127.5).round().astype("uint8")).quantize(128).save(f"public/props/{name}_normal.png", optimize=True)
    print(name, "cut out" if cut else "whole", os.path.getsize(f"public/props/{name}.png") // 1024, "KB")
