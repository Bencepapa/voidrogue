"""Makes this game's own signs: stencils and scrawls. 256 pixels are one cell. Run in the project's folder: python3 tools/decals.py"""
import glob, math, os, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
ofl = "/usr/share/fonts/truetype/google-fonts/ofl/"
STENCIL, HAND = glob.glob(ofl + "anton/*.ttf")[0], glob.glob(ofl + "comicrelief/*Bold.ttf")[0]
sizes = {}
def save(name, im):
    b = im.getbbox(); sizes[name] = (b[2] - b[0], b[3] - b[1])
    os.makedirs(f"public/decals/{name}", exist_ok=True); im.crop(im.getbbox()).save(f"public/decals/{name}/diffuse.png")
def worn(im, seed, much):
    # paint that has come off: spots at two sizes
    random.seed(seed); w, h = im.size; hold = Image.new("L", (w, h), 255)
    for size, cut in ((5, 150), (17, 150 - 25 * much)):
        n = Image.new("L", (w // size + 2, h // size + 2)); n.putdata([random.randrange(256) for _ in range(n.width * n.height)])
        n = n.resize((w, h), Image.BICUBIC).point(lambda v: 255 if v > 255 - cut - 60 or v > 70 + 14 * much else 60)
        hold = ImageChops.darker(hold, n)
    im.putalpha(ImageChops.multiply(im.getchannel("A"), hold)); return im
def stencil(name, text, size, color, seed=1, frame=False):
    f = ImageFont.truetype(STENCIL, size); w = round(f.getlength(text)) + 60; h = round(size * 1.5)
    im = Image.new("RGBA", (w, h), color + (0,)); d = ImageDraw.Draw(im); d.text((30, h // 2), text, font=f, fill=color + (235,), anchor="lm")
    if frame: d.rectangle((4, 4, w - 5, h - 5), outline=color + (235,), width=max(5, size // 12))
    # (the bridges of a stencil)
    x = 30
    for ch in text:
        cw = f.getlength(ch)
        if ch in "ABDOPQR04689": d.rectangle((x + cw / 2 - size * .025, 0 if not frame else size // 6, x + cw / 2 + size * .025, h if not frame else h - size // 6), fill=color + (0,))
        x += cw
    save(name, worn(im, seed, 0))
def scrawl(name, lines, size, color, seed):
    random.seed(seed); f = ImageFont.truetype(HAND, size); w = round(max(f.getlength(t) for t in lines) * 1.25) + 80; h = round(size * 1.35 * len(lines)) + 90
    im = Image.new("RGBA", (w, h), color + (0,)); d = ImageDraw.Draw(im)
    for k, t in enumerate(lines):
        x = 30 + random.random() * 20; y = 20 + k * size * 1.25
        for ch in t:
            one = Image.new("RGBA", (size * 2, size * 2), color + (0,)); ImageDraw.Draw(one).text((size // 2, size // 4), ch, font=f, fill=color + (230,), stroke_width=max(1, size // 24), stroke_fill=color + (230,))
            one = one.rotate(random.uniform(-9, 9), Image.BICUBIC); im.alpha_composite(one, (max(0, round(x - size / 2)), max(0, round(y - size / 4 + random.uniform(-4, 4))))); x += f.getlength(ch) * 1.1
            # (it runs down here and there)
            if random.random() < .22 and ch != " ": d.line((x - size * .3, y + size * .8, x - size * .3, y + size * random.uniform(1, 1.7)), fill=color + (200,), width=max(3, size // 18))
    save(name, worn(im, seed, 0))
PALE, YELLOW, RED, DRY = (226, 232, 236), (240, 190, 60), (214, 52, 42), (120, 14, 14)
for i in range(8): stencil(f"vr_deck{i}", str(i + 1), 230, PALE, i)
for name, text, color in (("quarantine", "QUARANTINE", YELLOW), ("arrivals", "ARRIVALS", PALE), ("hydro", "HYDROPONICS", (150, 214, 150)), ("cargo", "CARGO HOLD", YELLOW), ("ships", "SHIP BAY", YELLOW), ("labs", "LAB AREA", (150, 206, 226)), ("reactor", "REACTOR", RED), ("signal", "SIGNAL", (196, 176, 240))): stencil("vr_" + name, text, 104, color, len(text))
stencil("vr_keepout", "KEEP OUT", 96, RED, 3, True); stencil("vr_authorized", "CREW ONLY", 84, PALE, 5, True); stencil("vr_hot", "HOT SURFACE", 74, YELLOW, 6, True); stencil("vr_noopen", "DO NOT OPEN", 84, RED, 8, True); stencil("vr_loaders", "LOADERS TURNING", 74, YELLOW, 9)
for name, lines, color in (("listen", ["DO NOT", "LISTEN"], RED), ("hums", ["it hums"], DRY), ("nine", ["9  9  9"], DRY), ("smile", ["they all", "smile"], PALE), ("wake", ["WAKE UP"], RED), ("nobody", ["nobody", "is alone"], (196, 176, 240)), ("back", ["they get", "back up"], DRY), ("home", ["17 days", "to home"], PALE)): scrawl("vr_" + name, lines, 64, color, len(name) * 7)
im = Image.new("RGBA", (330, 120), PALE + (0,)); d = ImageDraw.Draw(im); random.seed(4)
for g in range(4):
    for k in range(4): d.line((20 + g * 78 + k * 13 + random.uniform(-2, 2), 14, 20 + g * 78 + k * 13 + random.uniform(-4, 4), 100), fill=PALE + (220,), width=5)
    d.line((12 + g * 78, 88, 66 + g * 78, 26), fill=PALE + (220,), width=5)
save("vr_days", worn(im, 4, 0))
# where the fuel is kept: a hatched square, 128 pixels to a cell
for w, h in ((3, 3), (4, 3), (4, 4)):
    W, H = w * 128 - 24, h * 128 - 24; im = Image.new("RGBA", (W, H), YELLOW + (0,)); d = ImageDraw.Draw(im)
    for k in range(-H, W, 58): d.line((k, H, k + H, 0), fill=YELLOW + (225,), width=17)
    d.rectangle((0, 0, W - 1, H - 1), outline=YELLOW + (240,), width=13)
    save(f"vr_pad{w}{h}", worn(im, w * 7 + h, 1))
# the burner: a black grating of three by three cells in its frame, and a band of black and yellow round it
W = 5 * 128 - 150; im = Image.new("RGBA", (W, W), (24, 24, 26, 255)); d = ImageDraw.Draw(im); e = (W - 384) // 2
for k in range(-W, W, 52): d.polygon([(k, W), (k + 26, W), (k + 26 + W, 0), (k + W, 0)], fill=YELLOW + (255,))
worn(im, 11, 1); d = ImageDraw.Draw(im); d.rectangle((e - 9, e - 9, W - e + 8, W - e + 8), fill=(70, 74, 82, 255)); d.rectangle((e, e, W - e - 1, W - e - 1), fill=(8, 7, 7, 255))
for i in range(0, 384, 16): d.rectangle((e + i, e, e + i + 6, W - e - 1), fill=(96, 98, 104, 255)); d.line((e + i, e, e + i, W - e - 1), fill=(150, 150, 152, 255), width=2)
for i in range(4): y = e + i * 126; d.rectangle((e, y, W - e - 1, y + 8), fill=(62, 64, 70, 255)); d.rectangle((e + i * 126, e, e + i * 126 + 8, W - e - 1), fill=(62, 64, 70, 255))
random.seed(5)
for _ in range(60): x, y, r = e + random.randrange(384), e + random.randrange(384), random.randrange(6, 26); s = Image.new("RGBA", im.size, (0, 0, 0, 0)); ImageDraw.Draw(s).ellipse((x - r, y - r, x + r, y + r), fill=(20, 9, 4, 90)); im.alpha_composite(s)
save("vr_burner", im)
open("src/view3d/signs.ts", "w").write("/** Made by tools/decals.py: how big each sign is, in pixels. */\nexport const SIGN_SIZE: Record<string, readonly [number, number]> = {\n" + "".join(f"\t{k}: [{w}, {h}],\n" for k, (w, h) in sizes.items()) + "};\n")
