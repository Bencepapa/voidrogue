"""The sheets were drawn on magenta, and a breath of it is left round many of them. This takes it out of the outermost pixels of public/actors/*/diffuse.png:
what is mixed into them is worked out and taken away again; blue and violet skin stays. Run it after tools/actors.py. python3 tools/fringe.py [names]"""
import glob, os, sys, numpy as np
# (pink skin with a wine-red outline: there a redder tinge counts as well)
WIDE = {"crawler1": .5}
from PIL import Image
from scipy import ndimage as nd
for f in sorted(glob.glob("public/actors/*/diffuse.png")):
    name = os.path.basename(os.path.dirname(f))
    if sys.argv[1:] and name not in sys.argv[1:]: continue
    im = np.array(Image.open(f).convert("RGBA")).astype(float); a = im[..., 3] > 20; c = im[..., :3]; r, g, b = c[..., 0], c[..., 1], c[..., 2]
    rim = a & (nd.distance_transform_cdt(np.pad(a, 1), "chessboard")[1:-1, 1:-1] <= 3)
    # (what shines is meant to be violet)
    e = f[:-11] + "emissive.png"
    if os.path.exists(e): rim &= ~nd.binary_dilation(np.array(Image.open(e).convert("RGB")).max(2) > 40, iterations=2)
    t = np.clip((np.minimum(r, b) - g) / 255, 0, .92); big = np.maximum(r, b)
    bad = rim & (t > .035) & (np.abs(r - b) < WIDE.get(name, .3) * big + 6)
    clean = (c - t[..., None] * [255, 0, 255]) / (1 - t[..., None])
    c[bad] = np.clip(clean, 0, 255)[bad]
    # (what was nearly nothing else takes the colour of the outline beside it)
    lost = bad & (t > .45)
    if lost.any(): near = nd.distance_transform_edt(lost | ~a, return_distances=False, return_indices=True); c[lost] = c[near[0], near[1]][lost]
    if not bad.any(): continue
    # (only these pixels get new colours, or the few of a lamp would lose theirs to a new palette)
    old = np.array(Image.open(f).convert("RGBA")).astype(float); have = len(np.unique(old.reshape(-1, 4), axis=0))
    strip = Image.fromarray(np.clip(c[bad], 0, 255).round().astype("uint8")[None], "RGB").quantize(max(8, min(48, 256 - have)), method=Image.MEDIANCUT, dither=0); old[bad, :3] = np.array(strip.convert("RGB"))[0]
    out = Image.fromarray(old.astype("uint8"), "RGBA"); n = len(np.unique(old.reshape(-1, 4), axis=0))
    if n <= 256:
        # (exactly these colours: a palette of our own)
        cols, at = np.unique(old.reshape(-1, 4).astype("uint8"), axis=0, return_inverse=True); q = Image.fromarray(at.reshape(old.shape[:2]).astype("uint8"), "P"); q.putpalette(cols[:, :3].ravel().tolist()); q.save(f, optimize=True, transparency=bytes(cols[:, 3].tolist()))
    else: out.save(f, optimize=True)
    print(name, int(bad.sum()), n)
