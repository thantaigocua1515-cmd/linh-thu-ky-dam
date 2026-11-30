"""PixelLab-template rig: parts cut from the reference pixels, re-posed with RotSprite and hand-placed pixel limbs."""
import math
from mask import load, take
from parts4 import P, FILES

OUT = {'#000000', '#040305', '#0d0a14', '#030205', '#010101'}
def dark(c):
    r, g, b = (int(c[i:i + 2], 16) for i in (1, 3, 5)); return lum(c) < 14
def lum(c):
    r, g, b = (int(c[i:i + 2], 16) for i in (1, 3, 5)); return 0.3 * r + 0.59 * g + 0.11 * b
def shadec(c, k):
    r, g, b = (int(c[i:i + 2], 16) for i in (1, 3, 5))
    return '#%02x%02x%02x' % (int(r * k), int(g * k * 0.95), int(b * k * 1.05) if b * k * 1.05 < 255 else 255)

def scale2x(g, w, h):
    o = {}
    for y in range(h):
        for x in range(w):
            E = g.get((x, y)); B = g.get((x, y - 1)); D = g.get((x - 1, y)); F = g.get((x + 1, y)); H = g.get((x, y + 1))
            if B != H and D != F:
                e0 = D if D == B else E; e1 = F if B == F else E; e2 = D if D == H else E; e3 = F if H == F else E
            else: e0 = e1 = e2 = e3 = E
            for (dx, dy), v in (((0, 0), e0), ((1, 0), e1), ((0, 1), e2), ((1, 1), e3)):
                if v is not None: o[(2 * x + dx, 2 * y + dy)] = v
    return o, w * 2, h * 2

def rot(sp, piv, ang, extra=()):
    """RotSprite: 8x Scale2x, nearest rotate about pivot, sample back. Returns sprite + rotated extra points."""
    if not sp: return {}, [piv for _ in extra]
    xs = [k[0] for k in sp]; ys = [k[1] for k in sp]; x0, y0 = min(xs) - 1, min(ys) - 1
    w, h = max(xs) - x0 + 2, max(ys) - y0 + 2
    g = {(x - x0, y - y0): c for (x, y), c in sp.items()}
    for _ in range(3): g, w, h = scale2x(g, w, h)
    a = math.radians(ang); ca, sa = math.cos(a), math.sin(a); px, py = piv
    R = int(math.hypot(w, h) / 8) + 2
    out = {}
    for ty in range(int(py) - R - h // 8, int(py) + R + h // 8):
        for tx in range(int(px) - R - w // 8, int(px) + R + w // 8):
            dx, dy = tx + 0.5 - px, ty + 0.5 - py
            sx = ca * dx + sa * dy + px; sy = -sa * dx + ca * dy + py
            c = g.get((int(math.floor((sx - x0) * 8)), int(math.floor((sy - y0) * 8))))
            if c: out[(tx, ty)] = c
    pts = []
    for (ex, ey) in extra:
        dx, dy = ex - px, ey - py; pts.append((px + ca * dx - sa * dy, py + sa * dx + ca * dy))
    return out, pts

def move(sp, dx, dy): return {(x + dx, y + dy): c for (x, y), c in sp.items()}
def minus(a, b): return {k: v for k, v in a.items() if k not in b}

def fill_holes(body, hole, dirx):
    """Repaint pixels uncovered by a removed limb: continue the torso colour from the side the torso lies on."""
    out = dict(body)
    for (x, y) in sorted(hole):
        L = any((x - i, y) in body for i in range(1, 15)); Rr = any((x + i, y) in body for i in range(1, 15))
        if not (L and Rr): continue
        for i in range(1, 16):
            c = body.get((x + dirx * i, y))
            if c and not dark(c): out[(x, y)] = c; break
            c = body.get((x - dirx * i, y))
            if c and not dark(c) and i > 2: out[(x, y)] = c; break
    return out

def outline(px, col='#000000'):
    add = {}
    for (x, y), c in px.items():
        if c in OUT: continue
        for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            q = (x + d[0], y + d[1])
            if q not in px: add[q] = col
    px.update(add); return px

def comp(*layers):
    o = {}
    for l in layers: o.update(l)
    return o

def stroke(px, a, b, ramp, w=5):
    """Hard-edged limb segment, banded across its width (outline | dark | mid | light | outline)."""
    (ax, ay), (bx, by) = a, b; vx, vy = bx - ax, by - ay; L2 = vx * vx + vy * vy or 1e-6
    for y in range(int(min(ay, by)) - 3, int(max(ay, by)) + 4):
        for x in range(int(min(ax, bx)) - 3, int(max(ax, bx)) + 4):
            cx, cy = x + 0.5, y + 0.5
            t = max(0, min(1, ((cx - ax) * vx + (cy - ay) * vy) / L2))
            qx, qy = ax + vx * t - cx, ay + vy * t - cy
            n = math.hypot(vx, vy) or 1
            s = (qx * vy - qy * vx) / n   # signed offset across limb
            if abs(s) > w / 2 or math.hypot(qx, qy) > w / 2 + 0.2: continue
            k = s / (w / 2)
            c = ramp[0] if abs(k) > 0.62 else ramp[1] if k > 0.2 else ramp[2] if k > -0.25 else ramp[3]
            if (x, y) not in px or px[(x, y)] in OUT or c not in OUT: px[(x, y)] = c

def ik(h, f, l1, l2, bend):
    dx, dy = f[0] - h[0], f[1] - h[1]; d = min(math.hypot(dx, dy), l1 + l2 - 0.01) or 0.01
    a = math.atan2(dy, dx); c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d); c = max(-1, min(1, c))
    k = a - bend * math.acos(c)
    return (h[0] + l1 * math.cos(k), h[1] + l1 * math.sin(k))

class Ref:
    def __init__(s, cn, v):
        s.cn, s.v = cn, v; s.px = load(FILES[(cn, v)]); s.p = P[(cn, v)]
