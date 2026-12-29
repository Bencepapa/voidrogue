"""Puts the drawn sheets of art/gen (<sheet>_color.png, and _depth, _gloss, _metal, _glow where there are any) into one picture
for the 3D view, and writes where each piece is and which boxes and drums a piece of furniture is made of.
Run in the project's folder: python3 tools/atlas.py [folder with the sheets]"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC, OUT, TILE, PAD, WIDTH = sys.argv[1] if len(sys.argv) > 1 else "art/gen", "public/art", 128, 4, 2048
T = 514 / 1280                                   # the numbers below were read off sheets shown 514 pixels wide
# name: tiles wide, then parts: shape, front (x0 x1 y0 y1), side (x0 x1), top (y0 y1); the front of a side view is its left, of a top view its lower edge
F = {
 "desk": (.96, [["box", 22, 236, 117, 126, 317, 454, 317, 454], ["frame", 26, 232, 125, 209, 322, 449, 322, 449], ["box", 79, 155, 47, 98, 365, 379, 346, 363], ["box", 108, 124, 97, 117, 366, 378, 349, 361], ["can", 200, 221, 95, 117, 411, 432, 341, 372]]),
 "bench": (1, [["box", 22, 235, 112, 120, 327, 451, 320, 441], ["frame", 22, 235, 119, 208, 327, 451, 322, 440], ["card", 40, 95, 49, 112, 343, 385, 345, 405], ["cardf", 114, 182, 78, 112, 366, 389, 372, 398], ["cardf", 190, 227, 76, 112, 387, 436, 370, 405]]),
 "locker": (.9, [["box", 21, 235, 24, 232, 343, 434, 336, 428]]),
 "cabinet": (.9, [["box", 21, 235, 45, 211, 366, 435, 336, 400], ["box", 32, 126, 78, 114, 337, 367, 399, 434]]),
 "rack": (.8, [["box", 36, 221, 40, 236, 316, 455, 316, 446]]),
 "counter": (1, [["box", 21, 236, 76, 181, 330, 441, 330, 441]]),
 "seat": (.98, [["box", 22, 236, 125, 142, 344, 412, 366, 422], ["box", 25, 232, 69, 122, 402, 426, 349, 366], ["frame", 22, 236, 141, 188, 347, 424, 349, 422]]),
 "pallet": (.94, [["frame", 21, 235, 163, 203, 283, 487, 283, 487], ["lid", 21, 235, 163, 170, 283, 487, 283, 487], ["box", 21, 235, 53, 165, 297, 473, 306, 464]]),
 "generator": (.92, [["can", 48, 209, 50, 206, 298, 461, 312, 476]]),
 "tank": (.66, [["can", 53, 205, 21, 236, 310, 462, 310, 462]]),
 "fueltank": (.95, [["drum", 21, 236, 83, 180, 334, 437, 332, 434]]),
 "planter": (1, [["box", 21, 235, 125, 213, 321, 449, 322, 449], ["cardz", 27, 230, 42, 127, 437, 441, 328, 332]]),
 "barrier": (.96, [["box", 21, 236, 67, 162, 358, 408, 352, 389], ["frame", 34, 222, 156, 190, 352, 418, 352, 418]]),
 "console": (.7, [["sides", 21, 236, 50, 207, 324, 446, 324, 446], ["front", 21, 236, 168, 207, 324, 446, 324, 446], ["slope", 21, 236, 50, 170, 325, 421, 349, 446], ["lid", 21, 236, 50, 57, 421, 446, 324, 349]]),
 "fountain": (1, [["can", 21, 235, 126, 198, 278, 492, 278, 492], ["can", 110, 146, 97, 128, 367, 403, 367, 403], ["can", 67, 189, 59, 98, 324, 446, 324, 446]]),
}
ORIGIN = {"bench": (520, 0), "cabinet": (1040, 0), "console": (520, 520), "counter": (1040, 520)}
GRIDS = {  # sheet: columns, rows, names, height of a cell in the atlas
 "floor_litter": (4, 4, "bones_pile bones_human bones_alien glass_shards glass_tank debris_metal debris_robot papers clipboard casings bottle rifle blood_a blood_b trash implant".split(), 112),
 "pickups": (4, 4, "pistol shotgun laser frag emp smoke napalm med shells cell plate aegis surge override log card".split(), 88),
 "small_standing": (4, 1, "lantern barrel seedlings egg".split(), 104),
 "chairs": (5, 3, [f"{n}{c}" for n in ("swivel", "stool", "-") for c in range(5)], 100),
 # (drawn again, more from above; it looks left there, and the chairs look right: so each cell is turned over)
 "more/wheelchair": (5, 1, [f"wheelchair{c}" for c in range(5)], 100),
 "turret": (5, 4, [f"turret{r}{c}" for r in range(4) for c in range(5)], 132),
}
GLOW = {"desk": [(195, 225)], "rack": [(20, 50), (100, 175)], "counter": [(165, 200)], "tank": [(95, 160)], "console": [(95, 160)], "planter": [(340, 360), (0, 12)], "generator": [(18, 40)], "bench": [(110, 160)], "lantern": [], "implant": [], "turret": [(345, 360), (0, 14), (190, 225)]}
def load(sheet, kind):
    p = f"{SRC}/{sheet}_{kind}.png"; im = Image.open(p).convert("RGB") if os.path.exists(p) else None
    if im and sheet == "more/wheelchair": a = np.asarray(im); w = a.shape[1] // 5; im = Image.fromarray(np.hstack([a[:, i * w:i * w + w][:, ::-1] for i in range(5)]))
    return im
def shrink(a, w, h): return np.asarray(Image.fromarray(a.astype("uint8")).resize((w, h), Image.BOX)).astype(float)
# (these bodies are really round in the game: the bands that paint the bulge into their depth go, and only what sits on them stays)
ROUND = {"fountain_f": "x", "fountain_s": "x", "tank_f": "x", "tank_s": "x", "fueltank_f": "y", "fueltank_t": "y", "fueltank_s": "x"}
def cut(sheet, box, w, h, red=False, bulge=""):
    """one piece: colour with holes, normal, glow"""
    x0, y0, x1, y1 = [round(v) for v in box]; im = np.asarray(load(sheet, "color")).astype(int)[y0:y1, x0:x1]
    solid = np.abs(im - [255, 0, 255]).max(2) >= 60
    # (a pixel at the edge that has mixed with the magenta is none of the thing)
    if not red: solid &= ~((im[..., 0] - im[..., 1] > 35) & (im[..., 2] - im[..., 1] > 35) & (nd.distance_transform_edt(solid) <= 4))
    # (what is not there takes the colour of what is next to it, so that no magenta gets into the edge)
    near = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); im = im[near[0], near[1]] if solid.any() else im
    c, a = shrink(im, w, h), shrink(solid * 255, w, h) > (60 if red else 120)
    if red: c[..., 2] = np.minimum(c[..., 2], c[..., 0] * .22); c[..., 1] = np.minimum(c[..., 1], c[..., 0] * .15)
    n = np.dstack([np.full((h, w), 128.), np.full((h, w), 128.), np.full((h, w), 255.)]); d = load(sheet, "depth")
    if d:
        z = nd.gaussian_filter(shrink(np.asarray(d.convert("L").resize(load(sheet, "color").size))[y0:y1, x0:x1], w, h) / 255, .6); z = np.where(a, z, z[a].mean() if a.any() else 0)
        # (their depth is a few flat bands: what stands alone bulges from its outline as well)
        if sheet in ("turret", "pickups"): z = z + nd.gaussian_filter(.9 * np.sqrt(np.clip(nd.distance_transform_edt(np.pad(a, 1))[1:-1, 1:-1] / 7, 0, 1)), .7)
        gx, gy = nd.sobel(z, 1) * 1.1, nd.sobel(z, 0) * 1.1; gx, gy = gx * (bulge != "x"), gy * (bulge != "y"); l = np.sqrt(gx ** 2 + gy ** 2 + 1); n = np.dstack([(-gx / l + 1) * 127.5, (gy / l + 1) * 127.5, (1 / l + 1) * 127.5])
    e = np.zeros((h, w, 3)); g = load(sheet, "glow")
    if g: e = shrink(np.asarray(g.resize(load(sheet, "color").size))[y0:y1, x0:x1], w, h)
    # (the liquid of the tank shines as well, though its own sheet has only the lamps)
    if sheet in GLOW and (not g or sheet == "tank"):
        hi, lo = c.max(2), c.min(2); s = (hi - lo) / np.maximum(1, hi); r, gg, b = c[..., 0], c[..., 1], c[..., 2]; k = np.maximum(1, hi - lo)
        hue = np.where(hi == r, ((gg - b) / k) % 6, np.where(hi == gg, (b - r) / k + 2, (r - gg) / k + 4)) * 60
        e = np.maximum(e, (.55 if g else 1) * c * ((s > .28) & (hi > 90) & np.any([(hue >= p) & (hue <= q) for p, q in GLOW[sheet]], 0))[..., None])
    m = [np.full((h, w), v) for v in (.72, .2)]; gl, mt = load(sheet, "gloss"), load(sheet, "metal")
    size = load(sheet, "color").size
    if gl: m[0] = 1 - shrink(np.asarray(gl.convert("L").resize(size))[y0:y1, x0:x1], w, h) / 255 * .85
    if mt: m[1] = shrink(np.asarray(mt.convert("L").resize(size))[y0:y1, x0:x1], w, h) / 255 * .75 + .12
    return np.dstack([c, a * 255]), n, e, np.dstack([np.zeros((h, w)), m[0] * 255, m[1] * 255])
pieces, models = {}, {}
for name, (wide, parts) in F.items():
    im = np.asarray(load(name, "color")).astype(int); mask = np.abs(im - [255, 0, 255]).max(2) >= 60; H, W = mask.shape; boxes = []
    for ax, bx, ay, by in ((0, W // 2, 0, H // 2), (W // 2, W, 0, H // 2), (0, W // 2, H // 2, H)):
        q = mask[ay:by, ax:bx]; xs, ys = np.where(q.any(0))[0], np.where(q.any(1))[0]; boxes.append((ax + xs[0], ay + ys[0], ax + xs[-1] + 1, ay + ys[-1] + 1))
    k = wide / (boxes[0][2] - boxes[0][0])         # tiles in a pixel of the sheet
    for v, b in zip("fst", boxes): pieces[f"{name}_{v}"] = (name, b, max(2, round((b[2] - b[0]) * k * TILE)), max(2, round((b[3] - b[1]) * k * TILE)))
    f, s, t = boxes; mx, floor = (f[0] + f[2]) / 2, f[3]
    # the body of the thing stands on the middle of its cell, not what sticks out of it
    main = max(parts, key=lambda p: (p[2] - p[1]) * (p[8] - p[7])); mz = (main[7] + main[8]) / 2 / T
    out = []
    for shape, x0, x1, y0, y1, s0, s1, t0, t1 in parts:
        x0, x1, y0, y1, s0, s1, t0, t1 = [v / T for v in (x0, x1, y0, y1, s0, s1, t0, t1)]
        r = lambda b, a, c, e, g: [round(v, 4) for v in ((a - b[0]) / (b[2] - b[0]), (c - b[0]) / (b[2] - b[0]), (e - b[1]) / (b[3] - b[1]), (g - b[1]) / (b[3] - b[1]))]
        out.append({"shape": shape, "box": [round(v, 4) for v in ((x0 - mx) * k, (x1 - mx) * k, max(0, (floor - y1) * k), (floor - y0) * k, (t0 - mz) * k, (t1 - mz) * k)],
                    "f": r(f, x0, x1, y0, y1), "s": r(s, s0, s1, y0, y1), "t": r(t, x0, x1, t0, t1)})
    models[name] = out
for sheet, (cols, rows, names, tall) in GRIDS.items():
    W, H = load(sheet, "color").size; cw, ch = W / cols, H / rows
    for i, n in enumerate(names):
        if n[0] == "-": continue
        c, r = i % cols, i // cols; y0, y1 = r * ch, (r + 1) * ch
        if sheet in ("small_standing", "chairs", "more/wheelchair", "turret"):      # these stand on their lower edge: nothing below, nothing above
            q = np.where((np.abs(np.asarray(load(sheet, "color")).astype(int)[round(y0):round(y1), round(c * cw):round((c + 1) * cw)] - [255, 0, 255]).max(2) >= 60).any(1))[0]; y0, y1 = y0 + q[0], y0 + q[-1] + 1
        pieces[n] = (sheet, (c * cw, y0, (c + 1) * cw, y1), round(tall * cw / ch), round(tall * (y1 - y0) / ch))
# shelves, the tallest first
x = y = PAD; shelf = 0; at = {}
for n in sorted(pieces, key=lambda n: (-pieces[n][3], n)):
    w, h = pieces[n][2:]
    if x + w + PAD > WIDTH: x, y, shelf = PAD, y + shelf + 2 * PAD, 0
    at[n] = (x, y, w, h); x += w + 2 * PAD; shelf = max(shelf, h)
HEIGHT = 1 << int(np.ceil(np.log2(y + shelf + PAD)))
C, N, E, M = np.zeros((HEIGHT, WIDTH, 4)), np.full((HEIGHT, WIDTH, 3), (128., 128., 255.)), np.zeros((HEIGHT, WIDTH, 3)), np.full((HEIGHT, WIDTH, 3), (0., 184., 30.))
for n, (px, py, w, h) in at.items():
    for whole, part in zip((C, N, E, M), cut(pieces[n][0], pieces[n][1], w, h, n.startswith("blood"), ROUND.get(n, ""))):
        whole[py - PAD:py + h + PAD, px - PAD:px + w + PAD] = np.pad(part, ((PAD, PAD), (PAD, PAD), (0, 0)), "edge")
# (the wheel on top of the fuel tank is a body of its own in the game: furniture.ts)
px, py = at["fueltank_t"][:2]
for whole in (C, N): t = whole[py + 14:py + 54, px:]; t[:, 43:80] = np.median(np.concatenate([t[:, 36:43], t[:, 80:87]], 1), 1)[:, None]
os.makedirs(OUT, exist_ok=True)
for n, a in (("color", C), ("normal", N), ("glow", E), ("surface", M)):
    im = Image.fromarray(a.clip(0, 255).astype("uint8"))
    if n in ("color", "glow", "surface"): im = im.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE) if n != "color" else im
    im.save(f"{OUT}/{n}.png", optimize=True)
num = lambda o: json.dumps(o, separators=(", ", ": "))
open("src/view3d/atlas.ts", "w").write('/** Made by tools/atlas.py: where each picture is in public/art, in pixels, and what the furniture is made of (in tiles; front, side and top say which part of a view shows it). */\nexport interface Part { shape: string; box: number[]; f: number[]; s: number[]; t: number[] }\n'
    + f"export const SIZE = [{WIDTH}, {HEIGHT}] as const;\nexport const AT: Record<string, readonly [x: number, y: number, w: number, h: number]> = {{\n" + "".join(f"\t{n}: {list(at[n])},\n" for n in sorted(at)) + "};\nexport const MODEL: Record<string, Part[]> = {\n"
    + "".join(f"\t{n}: [\n" + "".join(f"\t\t{num(p)},\n" for p in ps) + "\t],\n" for n, ps in models.items()) + "};\n")
print(WIDTH, HEIGHT, len(at), [(n, os.path.getsize(f"{OUT}/{n}.png") // 1024) for n in ("color", "normal", "glow", "surface")])
