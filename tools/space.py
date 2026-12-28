"""Makes the pictures of the title, the ending (art/gen/space) and a few things (art/gen/more) small enough for the web: public/space, public/props.
Run in the project's folder: python3 tools/space.py [art/gen]"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC = sys.argv[1] if len(sys.argv) > 1 else "art/gen"
def load(p): return Image.open(f"{SRC}/{p}.png").convert("RGB")
def save(im, p, colours=96):
    os.makedirs(os.path.dirname("public/" + p), exist_ok=True)
    (im.quantize(colours, method=Image.FASTOCTREE if im.mode == "RGBA" else Image.MEDIANCUT, dither=0) if colours else im).save(f"public/{p}.png")
def cut(im, size):
    """off the magenta, with an outline that has none of it left"""
    a = np.asarray(im).astype(int); solid = np.abs(a - [255, 0, 255]).max(2) >= 30; rim = solid & nd.binary_dilation(~solid, iterations=4) & (a[..., 0] > a[..., 1] + 14) & (a[..., 2] > a[..., 1] + 14)
    a[rim] = a[rim].min(1)[:, None] + [4, 4, 8]; near = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    c, m = Image.fromarray(a[near[0], near[1]].astype("uint8")).resize(size, Image.BOX), Image.fromarray((solid * 255).astype("uint8")).resize(size, Image.BOX).point(lambda v: 255 if v > 120 else 0)
    c.putalpha(m); return c
def normal(im, size, strength, wrap=True):
    z = np.asarray(im.convert("L").resize(size, Image.BOX)).astype(float) / 255 * strength; mode = "wrap" if wrap else "nearest"
    gx, gy = nd.sobel(z, 1, mode=mode), nd.sobel(z, 0, mode=mode); l = np.sqrt(gx ** 2 + gy ** 2 + 1); return Image.fromarray(np.dstack([(-gx / l + 1) * 127.5, (gy / l + 1) * 127.5, (1 / l + 1) * 127.5]).astype("uint8"))

save(load("space/title_back").resize((1024, 768), Image.NEAREST), "space/back"); save(cut(load("space/title_station_color"), (768, 512)), "space/station")
g = np.asarray(load("space/title_station_glow")); of, n = nd.label(g.max(2) > 40, np.ones((3, 3)))
print("windows:", [[s[1].start // 2, s[0].start // 2, max(2, (s[1].stop - s[1].start) // 2), max(2, (s[0].stop - s[0].start) // 2), "#%02x%02x%02x" % tuple(np.median(g[of == i], 0).astype(int))] for i, s in enumerate(nd.find_objects(of), 1) if (of == i).sum() > 12])
save(load("space/planet_color").resize((1024, 512), Image.NEAREST), "space/planet"); save(load("space/sky_color").resize((1024, 512), Image.NEAREST), "space/sky", 64)
for a, s, k in (("deck", (512, 256), 2.2), ("deck2", (512, 256), 2.2), ("hull", (512, 512), 2.2), ("boat", (512, 512), 1.6)):
    save(load(f"space/{a}_color").resize(s, Image.NEAREST), f"space/{a}"); save(normal(load(f"space/{a}_depth"), s, k), f"space/{a}_normal", 128)
save(load("space/fin_color").resize((128, 128), Image.BOX), "space/fin", 32)
# the windows that are lit, white, over four stretches of the wall: in each another few are dark
for i, a in enumerate(("deck", "deck2")):
    g = np.asarray(load(f"space/{a}_glow").resize((512, 256), Image.NEAREST)).max(2) > 40; of, n = nd.label(g); rng = np.random.default_rng(5 + i); out = np.zeros((256, 2048), "uint8")
    for t in range(4):
        for w in range(1, n + 1):
            if rng.random() < .52: out[:, t * 512:t * 512 + 512][of == w] = 255
    Image.fromarray(out).convert("1").save(f"public/space/{a}_glow.png")
save(cut(load("more/puffball_color"), (640, 384)), "props/puffball1/diffuse")
# (relief from the depth sheet, as far as the picture is there)
a = np.asarray(Image.open("public/props/puffball1/diffuse.png").convert("RGBA")).astype(float); al = a[..., 3] > 120; z = nd.gaussian_filter(np.asarray(load("more/puffball_depth").convert("L").resize((640, 384), Image.BOX)).astype(float), .7)
save(normal(Image.fromarray(np.where(al, z, 0).astype("uint8")), (640, 384), 2.4, False), "props/puffball1/normal", 0)
g = np.asarray(load("more/puffball_glow").resize((640, 384), Image.BOX)); save(Image.fromarray(np.where(al[..., None], g, 0).astype("uint8")), "props/puffball1/glow", 16)
for a in ("container_side", "container_door", "container_top", "crane_panel"): save(load(f"more/{a}_color").resize((256, 256), Image.BOX), f"props/{a}", 64); save(normal(load(f"more/{a}_depth"), (256, 256), 1.6, False), f"props/{a}_normal", 128)
print({f: os.path.getsize(os.path.join(d, f)) // 1024 for d in ("public/space", "public/props", "public/props/puffball1") for f in sorted(os.listdir(d)) if f.endswith("png")})
