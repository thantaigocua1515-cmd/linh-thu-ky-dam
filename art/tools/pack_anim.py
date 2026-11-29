#!/usr/bin/env python3
"""Pack Meowa animated webp outputs into horizontal frame strips + manifest for the runtime loader."""
import json, pathlib
from PIL import Image
OUT = pathlib.Path('../public/sprites/anim'); OUT.mkdir(parents=True, exist_ok=True)
man = {}
for d in sorted(pathlib.Path('meowa/anim').iterdir()):
    src = next(iter(sorted(d.glob('00_*.webp'))), None)
    if not src: continue
    im = Image.open(src); fr = []
    for i in range(im.n_frames):
        im.seek(i); f = im.convert('RGBA')
        a = f.getchannel('A').point(lambda v: 255 if v > 24 else 0); f.putalpha(a)
        fr.append(f)
    box = [min(f.getbbox()[0] for f in fr), min(f.getbbox()[1] for f in fr), max(f.getbbox()[2] for f in fr), max(f.getbbox()[3] for f in fr)]
    p = 3; w, h = box[2] - box[0] + 2 * p, box[3] - box[1] + 2 * p
    strip = Image.new('RGBA', (w * len(fr), h))
    for i, f in enumerate(fr): strip.paste(f.crop(tuple(box)), (i * w + p, p))
    key = d.name.replace('hero_nam_', 'hero_nam/').replace('hero_nu_', 'hero_nu/')
    name = d.name + '.png'; strip.save(OUT / name, optimize=True)
    man[key] = {'file': name, 'frames': len(fr), 'w': w, 'h': h}
(OUT / 'manifest.json').write_text(json.dumps(man, indent=1))
print(len(man), 'anims', list(man))
