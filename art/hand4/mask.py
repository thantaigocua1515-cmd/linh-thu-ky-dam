from PIL import Image, ImageDraw
def inpoly(x, y, pts):
    c = False; n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]; x2, y2 = pts[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c
def load(f):
    im = Image.open(f).convert('RGBA'); px = {}
    for y in range(im.size[1]):
        for x in range(im.size[0]):
            p = im.getpixel((x, y))
            if p[3] > 0: px[(x, y)] = '#%02x%02x%02x' % p[:3]
    return px
def take(px, pts):
    return {k: v for k, v in px.items() if inpoly(k[0] + 0.5, k[1] + 0.5, pts)}
def overlay(f, polys, out, box=None, sc=12):
    im = Image.open(f).convert('RGBA'); w, h = im.size
    bg = Image.new('RGBA', (w, h), (200, 200, 210, 255)); bg.alpha_composite(im)
    o = bg.resize((w * sc, h * sc), Image.NEAREST); d = ImageDraw.Draw(o)
    cols = [(255, 0, 0), (0, 200, 255), (0, 255, 0), (255, 0, 255), (255, 200, 0)]
    for i, p in enumerate(polys):
        d.polygon([(x * sc, y * sc) for x, y in p], outline=cols[i % 5], width=2)
    for i in range(0, w, 5): d.line([(i * sc, 0), (i * sc, h * sc)], fill=(255, 255, 255, 90))
    for j in range(0, h, 5): d.line([(0, j * sc), (w * sc, j * sc)], fill=(255, 255, 255, 90))
    if box: o = o.crop(tuple(v * sc for v in box))
    o.save(out)
