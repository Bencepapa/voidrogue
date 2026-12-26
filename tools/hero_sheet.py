"""Makes the hero's picture sheet: the engine's survivor, and four walking rows more. He has none of his own, so his legs come from
the infected crewman, who wears the same trousers. Run in the project's folder: python3 tools/hero_sheet.py"""
from PIL import Image
W, H = 160, 128
A = "engine/public/actors/"
def cell(im, row, col): return im.crop((col * W, row * H, col * W + W, row * H + H))
def box(im):
    # (a few loose specks of the neighbours do not count)
    a = im.getchannel("A").point(lambda v: 255 if v > 90 else 0); rows = [y for y in range(H) if a.crop((0, y, W, y + 1)).histogram()[255] > 5]
    top, low = rows[0], rows[-1]
    while low - top > 20 and any(y not in rows for y in range(top, top + 6)): top += 1
    c = a.crop((0, top, W, low + 1)).getbbox(); return c[0], top, c[2], low + 1
who, legs = [Image.open(A + n + "/diffuse.png").convert("RGBA") for n in ("survivor1", "zombie1")]
sheets = {}
for kind in ("diffuse", "normal"):
    s, z = [Image.open(A + n + f"/{kind}.png").convert("RGBA") for n in ("survivor1", "zombie1")]
    out = Image.new("RGBA", (5 * W, 9 * H)); out.paste(s, (0, 0))
    for r, zr in enumerate((1, 0, 2)):
        for c in range(5):
            up, down = cell(who, 1, c), cell(legs, zr, c); ub, db = box(up), box(down)
            cut, hip = round(ub[1] + (ub[3] - ub[1]) * 0.51), round(db[1] + (db[3] - db[1]) * 0.5)
            k = (ub[3] - cut) / (db[3] - hip)
            def middle(im, y):  # where the body is at that height
                xs = [x for x in range(W) for yy in range(y - 2, y + 2) if im.getpixel((x, yy))[3] > 90]; xs.sort(); return xs[len(xs) // 2]
            part = cell(z, zr, c).crop((0, hip, W, db[3])); part = part.resize((round(W * k), ub[3] - cut + 2), Image.NEAREST)
            mask = down.crop((0, hip, W, db[3])).resize(part.size, Image.NEAREST).getchannel("A").point(lambda v: 255 if v > 90 else 0)
            # (his arms hang lower than the cut: only what is near the middle belongs to the legs)
            mid = middle(down, hip + 3)
            m = mask.load()
            for y in range(mask.height):
                reach = (13 + 26 * y / mask.height) * k
                for x in range(mask.width):
                    if abs(x - mid * k) > reach: m[x, y] = 0
            # one piece only, no specks round it
            seen, best = set(), set()
            for y in range(mask.height):
                for x in range(mask.width):
                    if not m[x, y] or (x, y) in seen: continue
                    piece, todo = set(), [(x, y)]; seen.add((x, y))
                    while todo:
                        a, b = todo.pop(); piece.add((a, b))
                        for q in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
                            if 0 <= q[0] < mask.width and 0 <= q[1] < mask.height and m[q] and q not in seen: seen.add(q); todo.append(q)
                    if len(piece) > len(best): best = piece
            px = part.load()
            for y in range(mask.height):
                for x in range(mask.width):
                    if (x, y) not in best: m[x, y] = 0
                    # (the blood of the other one: made cloth again)
                    elif kind == "diffuse" and px[x, y][0] > 60 and px[x, y][0] > 2.1 * px[x, y][1]: v = px[x, y][0]; px[x, y] = (int(v * .42), int(v * .37), int(v * .3), 255)
            one = Image.new("RGBA", (W, H)); one.paste(part, (round(middle(up, cut) - mid * k), cut - 2), mask)
            top = cell(s, 1, c); tm = up.getchannel("A").point(lambda v: 255 if v > 90 else 0); tm.paste(0, (0, cut, W, H)); one.paste(top, (0, 0), tm)
            out.paste(one, (c * W, (6 + r) * H))
    out.save(f"public/actors/hero1/{kind}.png"); sheets[kind] = out
