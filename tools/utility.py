"""The fuse box, the transformer and the band on the fuel pipes: art/gen/utility/<name>_color.png becomes public/props/<name>.png and <name>_normal.png.
They are flat panels, so the relief is worked out from the colours: what is dark lies deep, paint makes no difference. python3 tools/utility.py [folder]"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
src = sys.argv[1] if len(sys.argv) > 1 else "art/gen/utility"
# (name, how strong, where stripes of paint are: from there down it is flat)
for name, to, strong, flat in [("fuse_box_front", "fuse_box", 1.6, 1), ("transformer_front", "transformer_front", 1.3, .845), ("transformer_side", "transformer_side", 1.8, .845), ("transformer_top", "transformer_top", 1.3, 1), ("fuel_pipe", "pipe_band", .7, 1)]:
    c = np.array(Image.open(f"{src}/{name}_color.png").convert("RGB")).astype(float); h, w = c.shape[:2]
    z = np.clip(c.max(2) / 125, 0, 1)
    if flat < 1: k = int(h * flat); z[k + 2:h - 8, 8:w - 8] = 1
    z = nd.gaussian_filter(z, .9) * 2.2 * strong
    dx, dy = nd.sobel(z, 1) / 8, nd.sobel(z, 0) / 8; n = np.dstack([-dx, dy, np.ones_like(z)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(c.astype("uint8")).quantize(128).save(f"public/props/{to}.png", optimize=True)
    Image.fromarray(((n + 1) * 127.5).round().astype("uint8")).quantize(128).save(f"public/props/{to}_normal.png", optimize=True)
