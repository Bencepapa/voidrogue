"""The broken sentry. VoidCrew's turret hangs from a ceiling and this game stands it on its head, so its dead barrels pointed up.
Here the foot stands and the head hangs from its neck, as weight wants it. Written upside down, as the other rows are.
Run in the project's folder: python3 tools/turret_wreck.py"""
import os
from PIL import Image, ImageOps, ImageChops
SRC, OUT, W, H = "engine/public/actors/turret1/", "public/actors/turret_wreck/", 96, 112
NECK, CUT, TALL, TOP = 30, 21, 47, 65          # where the idle one's neck ends; where the dead one's head begins; how high it is made; where it hangs from
SHIFT = [-12, -13, -14, -13, 12]               # it hangs to one side of its foot
def tile(im, c, r): return im.crop((c * W, r * H, (c + 1) * W, (r + 1) * H))
def turned(n):                                 # a normal map that is turned upside down
    r, g, b = n.convert("RGB").split(); return ImageOps.flip(Image.merge("RGB", (r, ImageChops.invert(g), b)))
d, n = Image.open(SRC + "diffuse.png").convert("RGBA"), Image.open(SRC + "normal.png").convert("RGB")
D, N = Image.new("RGBA", (W * 5, H)), Image.new("RGB", (W * 5, H), (128, 128, 255))
for c in range(5):
    up, un = Image.new("RGBA", (W, H)), Image.new("RGB", (W, H), (128, 128, 255))
    foot, fn = tile(d, c, 0).crop((0, 0, W, NECK)), tile(n, c, 0).crop((0, 0, W, NECK))
    f = ImageOps.flip(foot); up.paste(f, (0, H - NECK), f); un.paste(turned(fn), (0, H - NECK), f)
    dead, dn = tile(d, c, 4), tile(n, c, 4); box = dead.crop((0, CUT, W, H)).getbbox(); box = (box[0], CUT, box[2], CUT + box[3])
    head, hn = dead.crop(box), dn.crop(box); k = TALL / head.height; size = (round(head.width * (k + 1) / 2), TALL)
    head, hn = head.resize(size, Image.NEAREST), hn.resize(size, Image.NEAREST); at = ((W - size[0]) // 2 + SHIFT[c], TOP)
    up.paste(head, at, head); un.paste(hn, at, head)
    D.paste(ImageOps.flip(up), (c * W, 0)); N.paste(turned(un), (c * W, 0))
os.makedirs(OUT, exist_ok=True); D.save(OUT + "diffuse.png"); N.save(OUT + "normal.png")
