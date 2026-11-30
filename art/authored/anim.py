"""Poses the hand-drawn parts into frames (52x64). Limbs are drawn pixel by pixel as short tapered strokes."""
import math, json
from PIL import Image
from parts import CHARS, PAL, TALIS, GLOW, GLOW_BIG, GLOW_KEYS
W, H = 52, 64
GROUND = 61
SEAT = (26, 45)  # pelvis pixel used when riding

class Cv:
    def __init__(s): s.px = {}
    def put(s, x, y, c):
        x, y = int(x), int(y)
        if 0 <= x < W and 0 <= y < H: s.px[(x, y)] = c
    def stamp(s, o):
        s.px.update(o.px); return s

def grid(rows, ox, oy, flip=False, fix=()):
    p = Cv(); w = max(len(r) for r in rows)
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c not in '. ': p.put(ox + ((w - 1 - x) if flip else x), oy + y, c)
    for (x, y, c) in fix: p.put(ox + x, oy + y, c)
    return p

def outline(p, col='O'):
    q = Cv(); q.px = dict(p.px)
    for (x, y) in list(p.px):
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (x + dx, y + dy) not in p.px: q.put(x + dx, y + dy, col)
    return q

def stroke(p, a, b, w0, w1, c, cs=None, side=1):
    (x0, y0), (x1, y1) = a, b
    n = int(max(abs(x1 - x0), abs(y1 - y0), 1) * 3)
    dx, dy = x1 - x0, y1 - y0; L = math.hypot(dx, dy) or 1; nx, ny = -dy / L, dx / L
    for i in range(n + 1):
        t = i / n; cx = x0 + dx * t; cy = y0 + dy * t; r = (w0 + (w1 - w0) * t) / 2
        for yy in range(int(cy - r - 1), int(cy + r + 2)):
            for xx in range(int(cx - r - 1), int(cx + r + 2)):
                ex, ey = xx + 0.5 - cx, yy + 0.5 - cy
                if ex * ex + ey * ey <= r * r + 0.1:
                    shade = cs and (ex * nx + ey * ny) * side > r * 0.3
                    if (xx, yy) in p.px and p.px[(xx, yy)] == cs and not shade: continue
                    p.put(xx, yy, cs if shade else c)

def ik(hip, foot, l1, l2, bend):
    hx, hy = hip; fx, fy = foot; dx, dy = fx - hx, fy - hy
    d = min(math.hypot(dx, dy), l1 + l2 - 0.01) or 0.01
    a = math.atan2(dy, dx); c = max(-1, min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
    k = a - bend * math.acos(c)
    return (hx + l1 * math.cos(k), hy + l1 * math.sin(k))

# ---------------- limbs ----------------
def leg_side(hip, foot, near, ch):
    p = Cv(); knee = ik(hip, foot, 8.5, 8.5, -1)
    pc, ps = ('w', 'v') if near else ('v', 'o_')
    if ps == 'o_': ps = None
    stroke(p, hip, knee, 4.6, 4, pc, ps)
    stroke(p, knee, (foot[0], foot[1] - 1.5), 4, 3.4, pc, ps)
    fx, fy = round(foot[0]), round(foot[1])
    bc, bs = ('b', 'B') if near else ('B', 'B')
    for x in range(fx - 2, fx + 3):
        p.put(x, fy, bs); p.put(x, fy - 1, bc)
    for x in range(fx - 2, fx + 2): p.put(x, fy - 2, bc)
    for x in range(fx - 2, fx + 1): p.put(x, fy - 3, bc)
    p.put(fx + 2, fy - 1, bs)
    return outline(p)

def leg_front(hip, foot, ch, back=False):
    p = Cv(); fx, fy = foot
    knee = ((hip[0] + fx) / 2, (hip[1] + fy) / 2)
    stroke(p, hip, knee, 4.6, 4.2, 'w', 'v')
    stroke(p, knee, (fx, fy - 2), 4.2, 3.8, 'w', 'v')
    x0, y0 = round(fx), round(fy)
    for x in range(x0 - 2, x0 + 2):
        p.put(x, y0, 'B'); p.put(x, y0 - 1, 'b'); p.put(x, y0 - 2, 'b'); p.put(x, y0 - 3, 'b')
    if not back: p.put(x0 - 1, y0 - 2, 'n')
    return outline(p)

def arm(sh, el, hand, near, ch, wide=False):
    p = Cv()
    c, s = ('l', 't') if near else ('t', 'T')
    if wide:
        stroke(p, sh, el, 4.4, 4.6, c, s)
        stroke(p, el, hand, 4.8, 5.6, c, s)
    else:
        stroke(p, sh, el, 4.2, 3.8, c, s)
        stroke(p, el, hand, 3.8, 3.4, c, s)
    hx, hy = hand; vx, vy = hx - el[0], hy - el[1]; L = math.hypot(vx, vy) or 1
    cx, cy = hx - vx / L * 1.2, hy - vy / L * 1.2
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            if abs(dx) + abs(dy) <= 1: p.put(round(cx) + dx, round(cy) + dy, 'w' if wide else 'g')
    sk = 's' if near else 'S'
    tx, ty = round(hx + vx / L * 1.2), round(hy + vy / L * 1.2)
    for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)): p.put(tx + dx - (vx < 0), ty + dy - (vy < -2), sk)
    return outline(p), (tx, ty)

# ---------------- body assemblies ----------------
def side_frame(cn, P, ride=False):
    C = CHARS[cn]; nu = cn == 'nu'
    c = Cv(); bob = P.get('bob', 0); lean = P.get('lean', 0); bx = 24 + P.get('dx', 0)
    ty = 27 + bob
    hip = (bx + 5 + lean * 0.3, 44 + bob)
    tx = bx + lean
    sh_n, sh_f = (tx + 6, ty + 4), (tx + 4, ty + 4)
    if nu:
        c.stamp(outline(grid(C['hair_side'][P.get('fl', 0)], tx - 3 + P.get('hx', 0), ty - 6)))
        c.stamp(outline(grid(C['ribbon_tail'][P.get('fl', 0)], tx - 3, ty + 10)))
    else:
        c.stamp(outline(grid(C['scarf_tail'][P.get('fl', 0)], tx - 9, ty + 1)))
    if not ride or P.get('farArm', True):
        fa = P['farm']
        a, _ = arm(sh_f, (sh_f[0] + fa[0][0], sh_f[1] + fa[0][1]), (sh_f[0] + fa[1][0], sh_f[1] + fa[1][1]), False, cn, nu)
        c.stamp(a)
    if not ride:
        fl, nl = P['fleg'], P['nleg']
        c.stamp(leg_side((hip[0] - 1, hip[1]), (hip[0] + fl[0], GROUND - fl[1]), False, cn))
        c.stamp(leg_side((hip[0] + 1, hip[1]), (hip[0] + nl[0], GROUND - nl[1]), True, cn))
    body = Cv()
    sk = C['skirt_side'][P.get('sk', 0)]
    if ride:
        # robe drapes over the thigh: shift lower rows forward
        sk = [r for r in sk[:3]] + ['TTttttttttttll', 'GGgggggggggggg']
    body.stamp(grid(sk, tx, ty + 12)).stamp(grid(C['torso_side'], tx, ty))
    if not nu: body.stamp(grid(C['bag_side'], tx - 1, ty + 11))
    c.stamp(outline(body))
    if ride:
        # near thigh forward along the saddle, shin hanging down, boot pointing forward
        legc = Cv(); k = (hip[0] + 9, hip[1] + 1 + P.get('kb', 0)); f = (k[0] + 1, k[1] + 9)
        stroke(legc, (hip[0] + 1, hip[1] - 1), k, 5, 4.4, 'w', 'v'); stroke(legc, k, f, 4.2, 3.6, 'w', 'v')
        fx, fy = round(f[0]), round(f[1])
        for x in range(fx - 2, fx + 3): legc.put(x, fy, 'B'); legc.put(x, fy - 1, 'b')
        for x in range(fx - 2, fx + 2): legc.put(x, fy - 2, 'b')
        c.stamp(outline(legc))
        c.stamp(outline(grid(['TTttttl', 'TTtttll', 'Gggggg.'], tx + 6, ty + 14)))
    c.stamp(outline(grid(C['head_side'], tx - 6 + P.get('hx', 0), ty - 18 + P.get('hy', 0))))
    na = P['narm']
    a, hand = arm(sh_n, (sh_n[0] + na[0][0], sh_n[1] + na[0][1]), (sh_n[0] + na[1][0], sh_n[1] + na[1][1]), True, cn, nu)
    c.stamp(a)
    fx_(c, P, hand)
    return c, hand

def fx_(c, P, hand):
    if P.get('talis'): c.stamp(grid(TALIS, hand[0] + 1 + P.get('tx', 0), hand[1] - 4 + P.get('ty', 0)))
    if P.get('glow'):
        g = GLOW_BIG if P['glow'] == 2 else GLOW
        c.stamp(grid(g, hand[0] + 2 + P.get('gx', 0) - len(g) // 2 + 2, hand[1] - len(g) // 2 + P.get('gy', 0)))

def front_frame(cn, P, back=False):
    C = CHARS[cn]; nu = cn == 'nu'; v = 'back' if back else 'front'
    c = Cv(); bob = P.get('bob', 0); bx = 26; ty = 27 + bob
    if nu and not back:
        hb = C['hair_back'][P.get('fl', 0) % 2]
        c.stamp(outline(grid(hb, bx - 8, ty - 4)))
    for sd, key in ((-1, 'lleg'), (1, 'rleg')):
        lx, ll = P[key]
        c.stamp(leg_front((bx + sd * 3.2, 44 + bob), (bx + sd * 3.6 + lx, GROUND - ll), cn, back))
    arms = []
    for sd, key in ((-1, 'larm'), (1, 'rarm')):
        e, h = P[key]
        sh = (bx + sd * 7.5, ty + 4)
        arms.append(arm(sh, (sh[0] + sd * e[0], sh[1] + e[1]), (sh[0] + sd * h[0], sh[1] + h[1]), True, cn, nu))
    if back:
        for a, _ in arms: c.stamp(a)
    body = Cv()
    sk = C['skirt_' + v][P.get('sk', 0)]
    body.stamp(grid(sk, bx - len(sk[0]) // 2, ty + 12)).stamp(grid(C['torso_' + v], bx - 8, ty))
    c.stamp(outline(body))
    if back and not nu: c.stamp(outline(grid(C['scarf_back'][P.get('fl', 0)], bx - 1, ty + 4)))
    hd = C['head_' + v]
    c.stamp(outline(grid(hd, bx - 9, ty - len(hd) + 1 + P.get('hy', 0), fix=C.get('head_' + v + '_fix', ()))))
    if nu and back:
        c.stamp(outline(grid(C['hair_back'][P.get('fl', 0) % 2], bx - 8, ty - 1 + P.get('hy', 0))))
    if nu and not back:
        for sd in (-1, 1):
            c.stamp(outline(grid(C['hair_front_strands'], bx + (-9 if sd < 0 else 7), ty - 4, flip=sd > 0)))
    hand = arms[1][1]
    if not back:
        for a, _ in arms: c.stamp(a)
    fx_(c, P, hand)
    return c, hand

# ---------------- poses ----------------
def side_walk():
    plant = [6, 3, 0, -3]; swing = [-6, -3, 1, 4]; lift = [0, 3, 4, 1]; bob = [0, 1, 0, -1]
    out = []
    for i in range(8):
        k = i % 4; a = (plant[k], 0); b = (swing[k], lift[k])
        nl, fl = (a, b) if i < 4 else (b, a)
        s = nl[0] / 6
        out.append(dict(nleg=nl, fleg=fl, bob=bob[k], narm=((-2.5 * s, 5), (-5 * s + 1, 10)), farm=((2.5 * s, 5), (5 * s, 10)), fl=i % 3, sk=1 if k in (0, 3) else 0))
    return out
def side_idle():
    return [dict(nleg=(3, 0), fleg=(-3, 0), bob=b, narm=((0.5, 5), (1.5, 10)), farm=((-0.5, 5), (-1, 10)), fl=i % 3) for i, b in enumerate([0, 0, 1, 1])]
def side_atk():
    return [
        dict(nleg=(5, 0), fleg=(-5, 0), lean=-1, sk=2, narm=((-4, 1), (-6, -3)), farm=((3, 4), (6, 5)), fl=0, talis=1),
        dict(nleg=(6, 0), fleg=(-6, 0), bob=1, lean=-2, sk=2, narm=((-3, -3), (-4, -9)), farm=((3, 3), (7, 3)), fl=1, talis=1, hx=-1),
        dict(nleg=(8, 0), fleg=(-7, 0), bob=1, lean=2, dx=1, sk=2, narm=((5, 0), (11, -1)), farm=((-2, 4), (-5, 7)), fl=2, talis=1, glow=1, hx=1),
        dict(nleg=(8, 0), fleg=(-7, 0), bob=1, lean=2, dx=1, sk=2, narm=((5, 0), (11, -1)), farm=((-2, 4), (-5, 7)), fl=0, glow=2, gx=4, hx=1),
        dict(nleg=(7, 0), fleg=(-6, 0), lean=1, sk=1, narm=((4, 3), (7, 6)), farm=((-1, 5), (-2, 9)), fl=1),
        dict(nleg=(4, 0), fleg=(-4, 0), sk=0, narm=((1, 5), (2, 10)), farm=((0, 5), (-1, 10)), fl=2),
    ]
def front_idle():
    return [dict(lleg=(0, 0), rleg=(0, 0), bob=b, larm=((0.8, 5), (1.4, 10)), rarm=((0.8, 5), (1.4, 10)), fl=i % 3) for i, b in enumerate([0, 0, 1, 1])]
def front_walk():
    lift = [0, 2, 3, 1, 0, 0, 0, 0]; bob = [0, -1, -1, 0, 0, -1, -1, 0]
    out = []
    for i in range(8):
        l, r = lift[i], lift[(i + 4) % 8]; sw = math.sin(i / 8 * math.pi * 2)
        out.append(dict(lleg=(0, l), rleg=(0, r), bob=bob[i], sk=1 if i % 4 in (1, 2) else 0,
                        larm=((0.8, 5 - sw), (1.6, 10 - 2 * sw)), rarm=((0.8, 5 + sw), (1.6, 10 + 2 * sw)), fl=i % 3))
    return out
def front_atk(back=False):
    up = -1 if back else 1
    return [
        dict(lleg=(-1, 0), rleg=(1, 0), larm=((1, 5), (2, 10)), rarm=((2, 3), (3, -1)), fl=0, talis=1, tx=-2),
        dict(lleg=(-1, 0), rleg=(1, 0), bob=1, larm=((1, 5), (2, 9)), rarm=((1, -2), (0, -9)), fl=1, talis=1, tx=-2),
        dict(lleg=(-2, 0), rleg=(2, 0), bob=1, sk=1, larm=((2, 4), (4, 7)), rarm=((-1, 4), (-4, 7)), fl=2, talis=1, tx=-2, glow=1, gx=-4),
        dict(lleg=(-2, 0), rleg=(2, 0), bob=1, sk=1, larm=((2, 4), (4, 7)), rarm=((-1, 4), (-4, 7)), fl=0, glow=2, gx=-4, gy=-2),
        dict(lleg=(-1, 0), rleg=(1, 0), larm=((1, 5), (2, 9)), rarm=((1, 5), (1, 9)), fl=1),
        dict(lleg=(0, 0), rleg=(0, 0), larm=((0.8, 5), (1.4, 10)), rarm=((0.8, 5), (1.4, 10)), fl=2),
    ]
def ride(move):
    out = []
    for i in range(4):
        b = [0, 1, 0, -1][i] if move else [0, 0, 1, 1][i]
        out.append(dict(bob=b, lean=1 if move else 0, narm=((3, 5), (8, 8)), farm=((3, 5), (7, 8)), fl=(i % 3) if move else i % 2, kb=b * 0.5))
    return out

def far_leg(P):
    c = Cv(); hip = (24 + 5 + P.get('lean', 0) * 0.3, 44 + P.get('bob', 0))
    k = (hip[0] + 8, hip[1] + 1 + P.get('kb', 0)); f = (k[0] + 1, k[1] + 9)
    stroke(c, (hip[0], hip[1] - 1), k, 4.6, 4, 'v'); stroke(c, k, f, 4, 3.4, 'v')
    fx, fy = round(f[0]), round(f[1])
    for x in range(fx - 2, fx + 3): c.put(x, fy, 'B'); c.put(x, fy - 1, 'B')
    for x in range(fx - 2, fx + 2): c.put(x, fy - 2, 'B')
    return outline(c)

def build(cn):
    tags = []
    for v in ('side', 'front', 'back'):
        if v == 'side':
            sets = [('idle', side_idle()), ('walk', side_walk()), ('atk', side_atk())]
            fn = lambda P: side_frame(cn, P)
        else:
            sets = [('idle', front_idle()), ('walk', front_walk()), ('atk', front_atk(v == 'back'))]
            fn = (lambda b: (lambda P: front_frame(cn, P, b)))(v == 'back')
        for m, ps in sets:
            tags.append((f'{m}_{v}', [fn(P) for P in ps]))
    for m in ('idle', 'move'):
        ps = ride(m == 'move')
        tags.append((f'ride_{m}', [side_frame(cn, P, ride=True) for P in ps]))
        tags.append((f'ridefar_{m}', [(far_leg(P), (0, 0)) for P in ps]))
    return tags

def rgb(cn, c):
    h = PAL[cn][c]; return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def img(cn, cv, scale=1, bg=None):
    im = Image.new('RGBA', (W, H), bg or (0, 0, 0, 0))
    for (x, y), v in cv.px.items(): im.putpixel((x, y), rgb(cn, v) + (255,))
    return im.resize((W * scale, H * scale), Image.NEAREST)
def rows_of(cv):
    g = [['.'] * W for _ in range(H)]
    for (x, y), v in cv.px.items(): g[y][x] = v
    return [''.join(r) for r in g]

if __name__ == '__main__':
    import sys
    sc = 4; out = {}
    for cn in ('nam', 'nu'):
        tags = build(cn)
        sheet = Image.new('RGBA', (W * 8 * sc, H * sc * len(tags)), (40, 34, 58, 255))
        for r, (t, fr) in enumerate(tags):
            for i, (cv, _) in enumerate(fr):
                sheet.alpha_composite(img(cn, cv, sc), (i * W * sc, r * H * sc))
        sheet.save(f'prev_{cn}.png')
        out[cn] = {'palette': PAL[cn], 'tags': [{'name': t, 'frames': [rows_of(cv) for cv, _ in fr], 'hands': [list(h) for _, h in fr]} for t, fr in tags]}
    json.dump({'seat': SEAT, 'chars': out}, open('frames.json', 'w'))
    print('done')
