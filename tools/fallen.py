"""The hero and the dead of the crew as they lie, without a drop of blood, for those who switch it off: public/actors/hero_fallen1 and crew_fallen1, one row each.
Run in the project's folder: python3 tools/fallen.py"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
for src, row, rows, out, low, share in (("public/actors/hero_pistol1", 9, 10, "hero_fallen1", .8, .5), ("engine/public/actors/survivor1", 5, 6, "crew_fallen1", 0, .42)):
    im, relief = [np.asarray(Image.open(f"{src}/{k}.png").convert("RGBA")).astype(int) for k in ("diffuse", "normal")]
    h = im.shape[0] // rows; im, relief = im[row * h:(row + 1) * h].copy(), relief[row * h:(row + 1) * h].copy()
    r, g, b, a = np.moveaxis(im, 2, 0); red = (a > 0) & (r > 70) & (g < share * r) & (b < .5 * r) & (np.arange(h)[:, None] >= low * h)
    gone = red | (nd.binary_dilation(red, iterations=1) & (a > 0) & (r < 130) & (r > 1.6 * g) & (np.arange(h)[:, None] >= low * h)); solid = (a > 0) & ~gone
    # what hung on it only, and holes it leaves in the figure
    of, n = nd.label(solid, np.ones((3, 3))); size = nd.sum(solid, of, range(n + 1)); solid &= ~(size < 30)[of]
    shut = nd.binary_fill_holes(solid); near = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); im, relief = im[near[0], near[1]], relief[near[0], near[1]]
    im[..., 3] = relief[..., 3] = shut * 255; os.makedirs(f"public/actors/{out}", exist_ok=True)
    Image.fromarray(im.astype("uint8")).quantize(256, method=Image.FASTOCTREE).save(f"public/actors/{out}/diffuse.png"); Image.fromarray(relief.astype("uint8")).save(f"public/actors/{out}/normal.png")
