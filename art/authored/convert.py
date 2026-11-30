import json, re
from PIL import Image
from parts import PAL, GLOW_KEYS
loc = json.load(open('frames.json'))
TOK = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
out = {}
for cn in ('nam', 'nu'):
    im = Image.open(f'export/{cn}.png').convert('RGBA'); js = json.load(open(f'export/{cn}.json'))
    pal = sorted(set(v.lower() for v in PAL[cn].values()))
    assert len(pal) <= len(TOK)
    rev = {tuple(int(h[i:i+2], 16) for i in (1, 3, 5)): k for k, h in enumerate(pal)}
    glow = sorted({pal.index(PAL[cn][c].lower()) for c in GLOW_KEYS if c in PAL[cn]})
    fr = js['frames']; tags = {}; hands = {}
    ltags = {t['name']: t for t in loc['chars'][cn]['tags']}
    for t in js['meta']['frameTags']:
        seq = []
        for i in range(t['from'], t['to'] + 1):
            f = fr[str(i)]['frame']; cells = []
            for y in range(64):
                for x in range(52):
                    p = im.getpixel((f['x'] + x, f['y'] + y))
                    cells.append('.' if p[3] < 128 else TOK[rev[p[:3]]])
            # verify against locally authored rows
            lr = ''.join(ltags[t['name']]['frames'][i - t['from']])
            lr = ''.join('.' if c == '.' else TOK[pal.index(PAL[cn][c].lower())] for c in lr)
            assert lr == ''.join(cells), (cn, t['name'], i)
            s = ''.join(cells)
            seq.append(''.join((str(len(m.group(0))) if len(m.group(0)) > 1 else '') + m.group(1) for m in re.finditer(r'(.)\1*', s)))
        tags[t['name']] = seq
        if t['name'].startswith('ride_'): hands[t['name']] = ltags[t['name']]['hands']
    out['hero_' + cn] = {'pal': pal, 'glow': glow, 'tags': tags, 'hands': hands}
src = ('/** Hand-drawn hero sprites authored pixel by pixel in AssetStudio (no AI), exported as aseprite sheets and\n'
       ' * run-length encoded: `<count><token>`, token a-zA-Z = palette index, `.` = transparent. 52x64 per frame. */\n'
       'export interface AuthoredSheet { pal: string[]; glow: number[]; tags: Record<string, string[]>; hands: Record<string, [number, number][]> }\n'
       'export const AUTHORED_HEROES: Record<string, AuthoredSheet> = ' + json.dumps(out, separators=(',', ':')) + ';\n')
open('/home/ubuntu/repos/linh-thu-ky-dam/src/art/authoredData.ts', 'w').write(src)
print(len(src), 'bytes; export matches local art')
