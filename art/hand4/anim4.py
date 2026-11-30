import math, json
from PIL import Image
from rig4 import *

W = H = 64
TALIS = ["kkk", "kyk", "yry", "yyy", "yry", "kkk"]
GLOW1 = ["..w..", ".cyc.", "wyWyw", ".cyc.", "..w.."]
GLOW2 = ["....w....", "....y....", "..c.y.c..", "...cWc...", "wyyWWWyyw", "...cWc...", "..c.y.c..", "....y....", "....w...."]
SC = {'k': '#3a1a12', 'y': '#f2d28b', 'r': '#c8323c', 'w': '#ffe27a', 'c': '#7ef0c8', 'W': '#ffffff'}
GLOWSET = {'#ffe27a', '#7ef0c8', '#ffffff', '#fff1a8'}
def stamp(rows, cx, cy, out):
    h = len(rows); w = len(rows[0])
    for j, r in enumerate(rows):
        for i, ch in enumerate(r):
            if ch != '.': out[(int(round(cx)) - w // 2 + i, int(round(cy)) - h // 2 + j)] = SC[ch]
    return out

PANTS = {'nam': ['#000000', '#434b5f', '#2d2d41', '#1b172b'], 'nu': ['#030205', '#e69581', '#cf6c6b', '#c45d5b']}
HAND = {('nam', 'e'): (31, 45), ('nu', 'e'): (36, 43), ('nam', 's'): ((16, 43), (46, 43)), ('nam', 'n'): ((16, 43), (45, 43)),
        ('nu', 's'): ((14, 42), (46, 42)), ('nu', 'n'): ((11, 45), (50, 45))}

_cache = {}
def refpart(cn, v):
    k = (cn, v)
    if k in _cache: return _cache[k]
    r = Ref(cn, v); p = r.p; d = {}
    if v == 'e':
        arm = take(r.px, p['arm']); low = take(r.px, p['legs' if cn == 'nam' else 'feet'])
        body = minus(minus(r.px, arm), low)
        if cn == 'nu':
            filled = fill_holes(body, arm, +1)
            for k in arm:
                x, y = k
                if k not in body and any((x - i, y) in body for i in range(1, 15)) and (any((x + i, y) in body for i in range(1, 15)) or (x, y + 1) in body or (x, y + 2) in body):
                    x, y = k; filled[k] = '#9e2e68' if x % 4 == 0 else '#c54a76' if x % 4 == 2 and y < 52 else '#b23a6d'
            for _ in range(3):
                for k in arm:
                    x, y = k
                    if k not in filled and (((x, y - 1) in filled and ((x, y + 1) in filled or (x, y + 2) in filled)) or ((x - 1, y) in filled and (x + 1, y) in filled)):
                        filled[k] = '#9e2e68' if x % 4 == 0 else '#b23a6d'
            DK = ('#000000', '#030205')
            for k in arm:
                x, y = k
                if filled.get(k) in DK and filled.get((x, y - 1), DK[0]) not in DK and filled.get((x, y + 1), DK[0]) not in DK:
                    filled[k] = '#9e2e68' if x % 4 == 0 else '#b23a6d'
            body = filled
        else: body = fill_holes(body, arm, +1)
        d.update(arm=arm, body=body, flap=take(body, p['flap']))
        if cn == 'nam':
            ax, ay = 30, 57
            boot = {(x - ax, y - ay): c for (x, y), c in r.px.items() if 57 <= y <= 62 and 27 <= x <= 37 and not (x >= 33 and y <= 58)}
        else:
            ax, ay = 31, 58
            boot = {(x - ax, y - ay): c for (x, y), c in r.px.items() if 58 <= y <= 62 and 27 <= x <= 36}
        d['boot'] = boot
    else:
        aL = take(r.px, p['armL']); aR = take(r.px, p['armR'])
        lL = take(r.px, p['legL']); lR = take(r.px, p['legR'])
        body = minus(r.px, {**aL, **aR, **lL, **lR})
        body = fill_holes(body, aL, +1); body = fill_holes(body, aR, -1)
        d.update(armL=aL, armR=aR, legL=lL, legR=lR, body=body)
    _cache[k] = (r, d); return r, d

def flutter(body, flap, dy, cut):
    if not dy: return body
    tail = {k: c for k, c in flap.items() if k[0] < cut}
    return comp(minus(body, tail), move(tail, 0, dy))

def clip(px): return {k: c for k, c in px.items() if 0 <= k[0] < W and 0 <= k[1] < H}

def leg_side(cn, hip, foot, boot, darkf=1.0, l1=4.2, l2=4.6, bend=1):
    px = {}; ramp = PANTS[cn] if darkf == 1 else [PANTS[cn][0]] + [shadec(c, darkf) for c in PANTS[cn][1:]]
    knee = ik(hip, foot, l1, l2, bend)
    stroke(px, hip, knee, ramp); stroke(px, knee, foot, ramp)
    b = {(x + int(round(foot[0])), y + int(round(foot[1]))): (c if darkf == 1 or c in OUT else shadec(c, darkf)) for (x, y), c in boot.items()}
    return comp(px, b)

def side(cn, P, ride=False, far_only=False):
    r, d = refpart(cn, 'e'); b = P.get('bob', 0)
    hipy = r.p['hip']; hand0 = HAND[(cn, 'e')]
    body = flutter(d['body'], d['flap'], P.get('fl', 0), 20 if cn == 'nam' else 16)
    arm, (hand,) = rot(d['arm'], r.p['sh'], P.get('a', 0), [hand0])
    glow = {}
    if ride:
        if cn == 'nam':
            up = {k: c for k, c in body.items() if k[1] <= hipy}
        else:
            up = {k: c for k, c in body.items() if k[1] < hipy}
            sk = {k: c for k, c in body.items() if k[1] >= hipy}
            drape = {}
            for y in range(hipy, hipy + 9):
                for x in range(16, 50):
                    ys = hipy + (y - hipy) * 1.25; xs = x - (y - hipy) * 1.05
                    c = sk.get((int(xs), int(ys)))
                    if c: drape[(x, y)] = c
            up = comp(drape, up)
        hip = (31, hipy + 1); kb = P.get('kb', 0)
        near = leg_side(cn, hip, (hip[0] + 5, hip[1] + 6 + kb), d['boot'], l1=4.5, l2=4.5, bend=-1)
        far = leg_side(cn, (hip[0] - 2, hip[1]), (hip[0] + 3, hip[1] + 6 + kb), d['boot'], 0.62, l1=4.5, l2=4.5, bend=-1)
        if far_only: return clip(move(outline(far), 0, b)), (0, 0), {}
        if cn == 'nu': near = {k: c for k, c in near.items() if k[1] >= hipy + 5}
        px = comp(near, up, arm) if cn == 'nam' else comp(up, near, arm)
    else:
        hip = (31, hipy + 1); hipf = (29, hipy + 1); g = hipy + 8 if cn == 'nam' else 58
        nf, ff = P.get('nf', (2, 0)), P.get('ff', (-2, 0))
        if cn == 'nam':
            far = leg_side(cn, hipf, (hipf[0] + ff[0], g - ff[1] - b), d['boot'], 0.62)
            near = leg_side(cn, hip, (hip[0] + nf[0], g - nf[1] - b), d['boot'])
        else:
            far = leg_side(cn, (29, 52), (29 + ff[0], g - ff[1] - b), d['boot'], 0.62, 3, 3.5)
            near = leg_side(cn, (31, 52), (31 + nf[0], g - nf[1] - b), d['boot'], 1, 3, 3.5)
        px = comp(far, near, body, arm)
    if P.get('talis'): stamp(TALIS, hand[0] + 1, hand[1], px)
    if P.get('glow'):
        gx = hand[0] + P.get('gx', 2); stamp(GLOW1 if P['glow'] == 1 else GLOW2, gx, hand[1], glow)
    px = outline(px); px.update(glow)
    return clip(move(px, 0, b)), (round(hand[0]), round(hand[1] + b)), {k: 1 for k in move(glow, 0, b)}

def front(cn, P, back=False):
    v = 'n' if back else 's'; r, d = refpart(cn, v); b = P.get('bob', 0); p = r.p
    hL, hR = HAND[(cn, v)]
    aL, (hL,) = rot(d['armL'], p['shL'], P.get('aL', 0), [hL]); aR, (hR,) = rot(d['armR'], p['shR'], P.get('aR', 0), [hR])
    aL = move(aL, 0, P.get('dL', 0)); aR = move(aR, 0, P.get('dR', 0))
    lL = move(d['legL'], 0, -P.get('lL', 0) - b); lR = move(d['legR'], 0, -P.get('lR', 0) - b)
    px = comp(lL, lR, d['body'], aL, aR); glow = {}
    hand = hR if P.get('use', 'R') == 'R' else hL
    if P.get('talis'): stamp(TALIS, hand[0], hand[1], px)
    if P.get('glow'): stamp(GLOW1 if P['glow'] == 1 else GLOW2, hand[0], hand[1] - 1, glow)
    px = outline(px); px.update(glow)
    return clip(move(px, 0, b)), (round(hand[0]), round(hand[1] + b)), {k: 1 for k in move(glow, 0, b)}

def stance(ph, A=4.0, lift=2.4):
    if ph < 0.5: return (A - 4 * A * ph, 0)
    u = (ph - 0.5) / 0.5; e = u * u * (3 - 2 * u)
    return (-A + 2 * A * e, lift * math.sin(math.pi * u))

def poses():
    T = {}
    T['idle_side'] = [dict(bob=bb, fl=f) for bb, f in ((0, 0), (0, 1), (1, 1), (1, 0))]
    T['walk_side'] = []
    for i in range(8):
        t = i / 8; nf = stance(t); ff = stance((t + 0.5) % 1)
        T['walk_side'].append(dict(nf=nf, ff=ff, bob=round(0.5 + 0.5 * math.cos(4 * math.pi * t)), a=-14 * nf[0] / 4, fl=(i // 2) % 2))
    T['atk_side'] = [dict(a=55, talis=1, nf=(3, 0), ff=(-3, 0)), dict(a=135, talis=1, bob=1, nf=(3, 0), ff=(-3, 0), fl=1),
                     dict(a=-95, talis=1, glow=1, nf=(4, 0), ff=(-4, 0), gx=3), dict(a=-95, glow=2, nf=(4, 0), ff=(-4, 0), gx=5, fl=1),
                     dict(a=-45, nf=(3, 0), ff=(-3, 0)), dict(a=-10)]
    T['idle_front'] = [dict(bob=bb) for bb in (0, 0, 1, 1)]
    T['walk_front'] = []
    for i in range(8):
        s = math.sin(2 * math.pi * i / 8)
        T['walk_front'].append(dict(lL=round(max(0, 2 * s)), lR=round(max(0, -2 * s)), bob=round(0.5 + 0.5 * math.cos(4 * math.pi * i / 8)),
                                    dL=round(-s), dR=round(s)))
    T['atk_front'] = [dict(aR=-60, talis=1), dict(aR=-140, talis=1, bob=1), dict(aR=-150, talis=1, glow=1, bob=1),
                      dict(aR=-35, glow=2), dict(aR=-20), dict()]
    T['ride_idle'] = [dict(bob=bb, a=-50, kb=0) for bb in (0, 0, 1, 1)]
    T['ride_move'] = [dict(bob=bb, a=-55, kb=k, fl=i % 2) for i, (bb, k) in enumerate(((0, 0), (1, 1), (0, 0), (-1, -1)))]
    return T

def build(cn):
    T = poses(); tags = []
    if cn == 'nu':
        T['atk_side'] = [dict(a=35, talis=1, nf=(2, 0), ff=(-2, 0)), dict(a=70, talis=1, bob=1, fl=1), dict(a=-70, talis=1, glow=1, gx=3),
                         dict(a=-70, glow=2, gx=5, fl=1), dict(a=-35), dict(a=-8)]
        for p in T['ride_idle'] + T['ride_move']: p['a'] = -40
    for v in ('side', 'front', 'back'):
        for a in ('idle', 'walk', 'atk'):
            ps = T[f'{a}_{"side" if v == "side" else "front"}']
            if v == 'side': fr = [side(cn, p) for p in ps]
            else:
                if v == 'back': ps = [{('aL' if k == 'aR' else k): (-val if k == 'aR' else val) for k, val in p.items()} | ({'use': 'L'} if 'aR' in p else {}) for p in ps]
                fr = [front(cn, p, v == 'back') for p in ps]
            tags.append((f'{a}_{v}', fr))
    for m in ('idle', 'move'):
        tags.append((f'ride_{m}', [side(cn, p, ride=True) for p in T[f'ride_{m}']]))
        tags.append((f'ridefar_{m}', [side(cn, p, ride=True, far_only=True) for p in T[f'ride_{m}']]))
    return tags

def zoom(cn, tags, sc=6):
    d = dict(tags); rows = ['idle_side', 'walk_side', 'atk_side', 'ride_idle', 'ride_move']
    im = Image.new('RGBA', (W * 8 * sc, H * sc * len(rows)), (46, 40, 64, 255))
    for r_, t in enumerate(rows):
        for i, f in enumerate(d[t]):
            if t.startswith('ride'): im.alpha_composite(img(d['ridefar' + t[4:]][i][0], sc), (i * W * sc, r_ * H * sc))
            im.alpha_composite(img(f[0], sc), (i * W * sc, r_ * H * sc))
    im.save(f'zoom_{cn}.png')

def img(px, sc=1):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for (x, y), c in px.items(): im.putpixel((x, y), tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) + (255,))
    return im.resize((W * sc, H * sc), Image.NEAREST) if sc != 1 else im

if __name__ == '__main__':
    BG = (46, 40, 64, 255); sc = 4; data = {}
    for cn in ('nam', 'nu'):
        tags = build(cn); zoom(cn, tags)
        sheet = Image.new('RGBA', (W * 8 * sc, H * sc * len(tags)), BG)
        for r_, (t, fr) in enumerate(tags):
            for i, f in enumerate(fr): sheet.alpha_composite(img(f[0], sc), (i * W * sc, r_ * H * sc))
        sheet.save(f'sheet_{cn}.png')
        d = dict(tags); frames = []
        for row in [('walk_side', 'walk_front', 'walk_back', 'ride_move'), ('idle_side', 'idle_front', 'idle_back', 'ride_idle'), ('atk_side', 'atk_front', 'atk_back', 'ride_move')]:
            n = max(len(d[t]) for t in row)
            for rep in range(2):
                for i in range(n):
                    im = Image.new('RGBA', (W * 4 * sc, H * sc), BG)
                    for j, t in enumerate(row):
                        if t.startswith('ride'): im.alpha_composite(img(d['ridefar' + t[4:]][i % 4][0], sc), (j * W * sc, 0))
                        im.alpha_composite(img(d[t][i % len(d[t])][0], sc), (j * W * sc, 0))
                    frames.append(im.convert('RGB'))
        frames[0].save(f'anim_{cn}.gif', save_all=True, append_images=frames[1:], duration=110, loop=0)
        data[cn] = [{'name': t, 'frames': [{'px': {f'{x},{y}': c for (x, y), c in f[0].items()}, 'hand': list(f[1]), 'glow': [list(k) for k in f[2]]} for f in fr]} for t, fr in tags]
        print(cn, sum(len(fr) for _, fr in tags))
    st = Image.new('RGBA', (W * 4 * 5, H * 2 * 5), BG)
    for j, cn in enumerate(('nam', 'nu')):
        d = dict(build(cn))
        for i, t in enumerate(('idle_front', 'idle_side', 'idle_back', 'ride_idle')):
            if t == 'ride_idle': st.alpha_composite(img(d['ridefar_idle'][0][0], 5), (i * W * 5, j * H * 5))
            st.alpha_composite(img(d[t][0][0], 5), (i * W * 5, j * H * 5))
    st.save('still.png')
    json.dump({'w': W, 'h': H, 'chars': data}, open('frames.json', 'w'))
